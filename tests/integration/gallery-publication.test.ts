import { afterEach, describe, expect, it, vi } from 'vitest'
import { randomUUID, createHash } from 'node:crypto'
import { JournalStore } from '../../server/db/journal-store'
import { updateGalleryPhotos } from '../../server/media/gallery-publication'
import { drainMediaCleanup } from '../../server/media/media-cleanup'
import { privateDerivativeKey, publicDerivativeKey } from '../../server/media/media-keys'
import { MemoryObjectStorage } from '../helpers/object-storage'
import type { PhotoAsset } from '../../shared/types/admin'
import type { StorageScope } from '../../server/media/object-storage'

const stores: JournalStore[] = []
afterEach(() => { stores.splice(0).forEach(store => store.db.close()); vi.unstubAllEnvs() })
function setup() {
  for (const [key, value] of Object.entries({ JOURNAL_MEDIA_PROVIDER: 'oss', JOURNAL_OSS_PUBLIC_BUCKET: 'qqsylveon-photo-blog', JOURNAL_OSS_PRIVATE_BUCKET: 'qqsylveon-photo-blog-private', JOURNAL_CDN_BASE_URL: 'https://img.qqsylveon.love', JOURNAL_OSS_ROLE_NAME: 'PhotoBlogEcsRole' })) vi.stubEnv(key, value)
  const store = new JournalStore(':memory:', false); stores.push(store)
  const storage = new MemoryObjectStorage()
  function add() {
    const id = randomUUID(), version = createHash('sha256').update(id).digest('hex')
    const asset: PhotoAsset = { id, processingStatus: 'ready', originalKey: `${id}.original`, contentHash: version, exif: {}, cloud: { provider: 'oss', version }, image: { src: `/media/${id}/1280.webp`, srcset: `/media/${id}/640.webp 640w, /media/${id}/1280.webp 900w`, width: 900, height: 600, alt: 'test' } }
    for (const width of [640, 1280, 1920] as const) storage.objects.set(`private:${privateDerivativeKey(id, version, width)}`, Buffer.from(`display-${width}`))
    return store.createPhoto(asset)
  }
  return { store, storage, add }
}
describe('private-first gallery publication', () => {
  it('reports actual per-photo preparation, including completed copies and skipped photos, before committing', async () => {
    const { store, storage, add } = setup(), published = add(), draft = add()
    await updateGalleryPhotos(store, [published.id], { status: 'published' }, storage)
    const onProgress = vi.fn(event => {
      expect(store.getPhoto(draft.id)!.status).toBe('draft')
      if (event.type === 'preparing' && event.copied === 1) {
        const newFiles = [...storage.objects.keys()].filter(key => key.startsWith(`public:gallery/${draft.id}/`))
        expect(newFiles).toHaveLength(1)
      }
    })
    await updateGalleryPhotos(store, [published.id, draft.id], { status: 'published' }, storage, onProgress)
    expect(onProgress.mock.calls.map(([event]) => event)).toEqual([
      { type: 'skipped', id: published.id },
      { type: 'preparing', id: draft.id, copied: 0, total: 3 },
      { type: 'preparing', id: draft.id, copied: 1, total: 3 },
      { type: 'preparing', id: draft.id, copied: 2, total: 3 },
      { type: 'preparing', id: draft.id, copied: 3, total: 3 },
      { type: 'ready', id: draft.id },
      { type: 'committing' },
    ])
    expect(store.getPhoto(draft.id)!.status).toBe('published')
  })
  it('durably records cleanup intent before public writes and protects live staging from the cleanup worker', async () => {
    const { store, storage, add } = setup(), photo = add()
    const put = storage.put.bind(storage)
    storage.put = async (scope: StorageScope, key: string, body: Buffer) => {
      if (scope === 'public') {
        expect(store.db.prepare('SELECT count(*) AS n FROM media_cleanup').get()).toMatchObject({ n: 3 })
        await drainMediaCleanup(store.db, storage)
      }
      await put(scope, key, body)
    }
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(3)
    expect(store.db.prepare('SELECT count(*) AS n FROM media_cleanup').get()).toMatchObject({ n: 0 })
  })
  it('continues deleting other withdrawn files after one key permanently fails', async () => {
    const { store, storage, add } = setup(), photo = add()
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    storage.failDelete = true
    await updateGalleryPhotos(store, [photo.id], { status: 'draft' }, storage)
    storage.failDelete = false
    const blocked = (store.db.prepare('SELECT object_key FROM media_cleanup ORDER BY rowid LIMIT 1').get() as {object_key:string}).object_key
    const remove = storage.delete.bind(storage)
    storage.delete = async (scope, key) => { if (key === blocked) throw new Error('permanent denial'); await remove(scope, key) }
    await drainMediaCleanup(store.db, storage)
    expect(store.db.prepare('SELECT count(*) AS n FROM media_cleanup').get()).toMatchObject({ n: 1 })
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(1)
  })
  it('does not delete a publication committed after a cleanup worker took its snapshot', async () => {
    const { store, storage, add } = setup(), photo = add()
    const oldKey = publicDerivativeKey(randomUUID(), randomUUID(), 640)
    store.db.prepare('INSERT INTO media_cleanup VALUES(?)').run(oldKey)
    storage.objects.set(`public:${oldKey}`, Buffer.from('old'))
    let unblock!: () => void, paused!: () => void
    const gate = new Promise<void>(resolve => { unblock = resolve })
    const started = new Promise<void>(resolve => { paused = resolve })
    let firstDelete = true, worker: Promise<void> | undefined
    const remove = storage.delete.bind(storage), put = storage.put.bind(storage)
    storage.delete = async (scope, key) => {
      if (key === oldKey && firstDelete) { firstDelete = false; paused(); await gate }
      await remove(scope, key)
    }
    storage.put = async (scope: StorageScope, key: string, body: Buffer) => {
      if (scope === 'public' && !worker) { worker = drainMediaCleanup(store.db, storage); await started }
      await put(scope, key, body)
    }
    try {
      await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    } finally { unblock() }
    await worker
    expect(store.publicPhotos()).toHaveLength(1)
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(3)
  })
  it('does not publish a derivative when the display-bucket readback is corrupt', async () => {
    const { store, storage, add } = setup(), photo = add()
    const get = storage.get.bind(storage)
    storage.get = async (scope, key) => scope === 'public' ? Buffer.from('corrupt') : get(scope, key)
    await expect(updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)).rejects.toThrow()
    expect(store.getPhoto(photo.id)!.status).toBe('draft')
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(0)
  })
  it('publishes only derivatives under CDN URLs and leaves admin previews private', async () => {
    const { store, storage, add } = setup(), photo = add()
    expect(store.publicPhotos()).toEqual([])
    expect([...storage.objects.keys()].some(key => key.startsWith('public:'))).toBe(false)
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    const current = store.getPhoto(photo.id)!
    expect(current.image!.src).toBe(`/media/${photo.id}/1280.webp`)
    const visible = store.publicPhotos()[0]!
    expect(visible.image.src).toBe(`https://img.qqsylveon.love/${publicDerivativeKey(photo.id, current.cloud!.publication!, 1280)}`)
    expect(visible.image.srcset).toContain('640w')
    expect(JSON.stringify(visible)).not.toMatch(/original|aliyuncs|"cloud"/)
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(3)
    const writes = storage.writes
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    expect(storage.writes).toBe(writes)
  })
  it('withdraws origin objects and republishes under fresh URLs without reviving old ones', async () => {
    const { store, storage, add } = setup(), photo = add()
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    const old = store.publicPhotos()[0]!.image.src
    await updateGalleryPhotos(store, [photo.id], { status: 'draft' }, storage)
    expect(store.publicPhotos()).toHaveLength(0)
    expect(store.getPhoto(photo.id)!.cloud!.publication).toBeUndefined()
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(0)
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    expect(store.publicPhotos()[0]!.image.src).not.toBe(old)
  })
  it('keeps a batch in draft and removes prepared public objects after a partial upload failure', async () => {
    const { store, storage, add } = setup(), a = add(), b = add()
    storage.failWriteAt = 5
    await expect(updateGalleryPhotos(store, [a.id, b.id], { status: 'published' }, storage)).rejects.toThrow()
    expect(store.listPhotos().every(photo => photo.status === 'draft' && !photo.cloud?.publication)).toBe(true)
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(0)
  })
  it('persists pending deletions across failed cleanup and retries idempotently', async () => {
    const { store, storage, add } = setup(), photo = add()
    await updateGalleryPhotos(store, [photo.id], { status: 'published' }, storage)
    storage.failDelete = true
    await updateGalleryPhotos(store, [photo.id], { status: 'deleted' }, storage)
    expect(store.publicPhotos()).toHaveLength(0)
    expect(store.db.prepare('SELECT count(*) AS n FROM media_cleanup').get()).toMatchObject({ n: 3 })
    storage.failDelete = false
    await drainMediaCleanup(store.db, storage)
    await drainMediaCleanup(store.db, storage)
    expect(store.db.prepare('SELECT count(*) AS n FROM media_cleanup').get()).toMatchObject({ n: 0 })
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(0)
  })
  it('rejects malformed changes without changing visibility or retaining unreferenced public files', async () => {
    const { store, storage, add } = setup(), photo = add()
    await expect(updateGalleryPhotos(store, [photo.id], { status: 'published', categorySlugs: ['unknown'] }, storage)).rejects.toThrow()
    expect(store.getPhoto(photo.id)!.status).toBe('draft')
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(0)
  })
})
