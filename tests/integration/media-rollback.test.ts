import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { JournalStore } from '../../server/db/journal-store'
import { NotebookStore } from '../../server/db/notebook-store'
import { processOssPhoto } from '../../server/media/cloud-media'
import { updateGalleryPhotos } from '../../server/media/gallery-publication'
import { rollbackMedia } from '../../server/media/media-rollback'
import { openExistingMediaDatabase } from '../../server/media/media-database'
import { MemoryObjectStorage } from '../helpers/object-storage'

const roots: string[] = [], stores: JournalStore[] = []
afterEach(async () => { stores.splice(0).forEach(store => store.db.close()); for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'journal-rollback-')); roots.push(root)
  const store = new JournalStore(join(root, 'journal.sqlite'), false); stores.push(store)
  const notebook = new NotebookStore(store.db), storage = new MemoryObjectStorage()
  const original = await sharp({ create: { width: 100, height: 80, channels: 3, background: '#758577' } }).jpeg().toBuffer()
  const asset = await processOssPhoto(original, randomUUID(), 'new.jpg', storage, root)
  const photo = store.createPhoto(asset)
  await updateGalleryPhotos(store, [photo.id], { status: 'published', title: '迁移后新写的标题' }, storage)
  store.recordView(photo.id, 'new-visitor')
  const postAsset = await processOssPhoto(original, randomUUID(), 'post.jpg', storage, root)
  notebook.addAsset(postAsset)
  const post = notebook.savePost(null, { title: '', body: '新增的私密内容', topic: 'life', status: 'published', visibility: 'private', imageIds: [postAsset.id] })
  for (const id of [photo.id, postAsset.id]) {
    await rm(join(root, 'private', `${id}.original`), { force: true })
    await rm(join(root, 'public', id), { recursive: true, force: true })
  }
  return { root, store, notebook, storage, original, photo, postAsset, post }
}
describe('cloud-to-local rollback without losing current content', () => {
  it('refuses to create a database at an incorrect data path', async () => {
    const root = await mkdtemp(join(tmpdir(), 'journal-missing-db-')); roots.push(root)
    const path = join(root, 'missing.sqlite')
    await expect(openExistingMediaDatabase(path, true)).rejects.toThrow()
    await expect(stat(path)).rejects.toThrow()
  })
  it('previews without downloading files, deleting objects or altering current records', async () => {
    const { root, store, storage, photo } = await setup()
    const count = storage.objects.size
    const result = await rollbackMedia({ db: store.db, root, storage })
    expect(result).toMatchObject({ planned: 2, restored: 0, publicObjects: 3 })
    expect(storage.objects.size).toBe(count)
    expect(store.getPhoto(photo.id)!.cloud).toBeTruthy()
    await expect(stat(join(root, 'private', `${photo.id}.original`))).rejects.toThrow()
  })
  it('restores missing local originals, removes old CDN origin keys and preserves newer text/views/posts', async () => {
    const { root, store, notebook, storage, original, photo, postAsset, post } = await setup()
    const result = await rollbackMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })
    expect(result).toMatchObject({ restored: 2, publicObjects: 3 })
    expect(result.backupPath).toBeTruthy()
    expect(store.getPhoto(photo.id)!).toMatchObject({ title: '迁移后新写的标题', status: 'published' })
    expect(store.getPhoto(photo.id)!.cloud).toBeUndefined()
    expect(notebook.getAsset(postAsset.id)!.cloud).toBeUndefined()
    expect(notebook.getPost(post.id)!).toMatchObject({ body: '新增的私密内容', visibility: 'private' })
    expect(store.viewTotal(photo.id)).toBe(1)
    expect((await readFile(join(root, 'private', `${photo.id}.original`))).equals(original)).toBe(true)
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(0)
    expect([...storage.objects.keys()].filter(key => key.startsWith('private:'))).toHaveLength(8)
    expect(store.db.prepare('SELECT count(*) AS n FROM media_cleanup').get()).toMatchObject({ n: 0 })
    expect(await rollbackMedia({ db: store.db, root, storage, apply: true })).toMatchObject({ restored: 0, planned: 0 })
  })
  it('keeps cloud metadata when cleanup fails and can resume without restoring an old database', async () => {
    const { root, store, storage, photo } = await setup()
    storage.failDelete = true
    await expect(rollbackMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })).rejects.toThrow()
    expect(store.getPhoto(photo.id)!.cloud).toBeTruthy()
    storage.failDelete = false
    expect(await rollbackMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })).toMatchObject({ restored: 2 })
  })
  it('does not touch local/cloud media or records if the pre-rollback backup fails', async () => {
    const { root, store, storage, photo } = await setup()
    const blocked = join(root, 'not-a-directory'); await writeFile(blocked, 'file')
    const count = storage.objects.size
    await expect(rollbackMedia({ db: store.db, root, storage, apply: true, backupDirectory: blocked })).rejects.toThrow()
    expect(storage.objects.size).toBe(count)
    expect(store.getPhoto(photo.id)!.cloud).toBeTruthy()
    await expect(stat(join(root, 'private', `${photo.id}.original`))).rejects.toThrow()
  })
})
