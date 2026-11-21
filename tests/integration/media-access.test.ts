import { afterEach, describe, expect, it, vi } from 'vitest'
import { randomUUID } from 'node:crypto'
import { JournalStore } from '../../server/db/journal-store'
import { NotebookStore } from '../../server/db/notebook-store'
import { resolveMediaRequest } from '../../server/media/media-access'
import { updateGalleryPhotos } from '../../server/media/gallery-publication'
import { privateDerivativeKey } from '../../server/media/media-keys'
import { MemoryObjectStorage } from '../helpers/object-storage'
import type { PhotoAsset } from '../../shared/types/admin'

const stores: JournalStore[] = []
afterEach(() => { stores.splice(0).forEach(store => store.db.close()); vi.unstubAllEnvs() })
function setup() {
  for (const [key, value] of Object.entries({ JOURNAL_MEDIA_PROVIDER: 'oss', JOURNAL_OSS_PUBLIC_BUCKET: 'qqsylveon-photo-blog', JOURNAL_OSS_PRIVATE_BUCKET: 'qqsylveon-photo-blog-private', JOURNAL_CDN_BASE_URL: 'https://img.qqsylveon.love', JOURNAL_OSS_ROLE_NAME: 'PhotoBlogEcsRole' })) vi.stubEnv(key, value)
  const store = new JournalStore(':memory:', false); stores.push(store)
  const notebook = new NotebookStore(store.db), storage = new MemoryObjectStorage(), id = randomUUID(), version = 'b'.repeat(64)
  const asset: PhotoAsset = { id, processingStatus: 'ready', exif: {}, cloud: { provider: 'oss', version }, image: { src: `/media/${id}/1280.webp`, srcset: '', width: 100, height: 80, alt: 'test' } }
  for (const width of [640, 1280, 1920] as const) storage.objects.set(`private:${privateDerivativeKey(id, version, width)}`, Buffer.from(`webp-${width}`))
  const request = (admin = false, variant = '1280.webp') => resolveMediaRequest({ id, variant, admin, store, notebook, storage })
  return { store, notebook, storage, asset, request }
}
describe('media permissions across local and OSS storage', () => {
  it('checks draft permissions before touching private storage and never accepts originals or traversal', async () => {
    const { store, asset, request } = setup()
    store.createPhoto(asset)
    await expect(request()).rejects.toThrow('图片不存在')
    expect(await request(true)).toMatchObject({ kind: 'body', body: Buffer.from('webp-1280'), cacheControl: 'private, no-store' })
    for (const variant of ['original', `${asset.id}.original`, '../1280.webp', '640.webp?other=1']) await expect(request(true, variant)).rejects.toThrow('图片不存在')
  })
  it('redirects anonymous gallery reads to CDN only while the photo is published', async () => {
    const { store, storage, asset, request } = setup()
    store.createPhoto(asset)
    await updateGalleryPhotos(store, [asset.id], { status: 'published' }, storage)
    expect(await request()).toMatchObject({ kind: 'redirect', url: store.publicPhotos()[0]!.image.src, cacheControl: 'private, no-store' })
    expect(await request(true)).toMatchObject({ kind: 'body', body: Buffer.from('webp-1280') })
    await updateGalleryPhotos(store, [asset.id], { status: 'draft' }, storage)
    await expect(request()).rejects.toThrow('图片不存在')
  })
  it('keeps public notebook images private and immediately rejects anonymous requests after switching to private', async () => {
    const { notebook, storage, asset, request } = setup()
    notebook.addAsset(asset)
    const input = { title: '', body: 'moment', topic: 'life', status: 'published', visibility: 'public', imageIds: [asset.id] }
    const post = notebook.savePost(null, input)
    expect(await request()).toMatchObject({ kind: 'body', cacheControl: 'private, no-store', body: Buffer.from('webp-1280') })
    expect(JSON.stringify(notebook.publicPost(post.id))).not.toMatch(/aliyuncs|img\.qqsylveon|original|"cloud"/)
    notebook.savePost(post.id, { ...input, visibility: 'private' })
    await expect(request()).rejects.toThrow('图片不存在')
    expect([...storage.objects.keys()].some(key => key.startsWith('public:'))).toBe(false)
  })
})
