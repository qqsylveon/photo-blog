import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { JournalStore } from '../../server/db/journal-store'
import { NotebookStore } from '../../server/db/notebook-store'
import { processLocalPhoto } from '../../server/media/local-media-provider'
import { migrateMedia } from '../../server/media/media-migration'
import { MemoryObjectStorage } from '../helpers/object-storage'

const roots: string[] = [], stores: JournalStore[] = []
afterEach(async () => { stores.splice(0).forEach(store => store.db.close()); for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'journal-migration-')); roots.push(root)
  const store = new JournalStore(join(root, 'journal.sqlite'), false); stores.push(store)
  const notebook = new NotebookStore(store.db), storage = new MemoryObjectStorage()
  const original = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#758577' } }).jpeg().toBuffer()
  const asset = await processLocalPhoto(original, randomUUID(), 'old.jpg', root)
  const photo = store.createPhoto(asset)
  store.updatePhoto(photo.id, { status: 'published', title: '保留标题' })
  store.recordView(photo.id, 'visitor')
  const postAsset = await processLocalPhoto(original, randomUUID(), 'moment.jpg', root)
  notebook.addAsset(postAsset)
  const post = notebook.savePost(null, { title: '', body: 'private', topic: 'life', status: 'published', visibility: 'private', imageIds: [postAsset.id] })
  return { root, store, notebook, storage, original, photo: store.getPhoto(photo.id)!, postAsset, post }
}
describe('safe local-to-OSS migration', () => {
  it('refuses unsupported or blank databases instead of reporting a successful empty migration', async () => {
    const root = await mkdtemp(join(tmpdir(), 'journal-migration-legacy-')); roots.push(root)
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('CREATE TABLE stories(id TEXT PRIMARY KEY)')
      await expect(migrateMedia({ db, root, apply: true, storage: new MemoryObjectStorage() })).rejects.toThrow('数据库')
    } finally { db.close() }
  })
  it('rejects the actual legacy photos table even though it already has id and payload columns', async () => {
    const root = await mkdtemp(join(tmpdir(), 'journal-real-legacy-')); roots.push(root)
    const db = new DatabaseSync(':memory:')
    try {
      db.exec('CREATE TABLE photos(id TEXT PRIMARY KEY,story_id TEXT,position INTEGER,payload TEXT)')
      await expect(migrateMedia({ db, root })).rejects.toThrow('数据库')
    } finally { db.close() }
  })
  it('does not mark public gallery media migrated when display-bucket readback differs', async () => {
    const { root, store, storage, photo } = await setup()
    const get = storage.get.bind(storage)
    storage.get = async (scope, key) => scope === 'public' ? Buffer.from('corrupt') : get(scope, key)
    const result = await migrateMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })
    expect(result.failed).toBe(1)
    expect(store.getPhoto(photo.id)!.cloud).toBeUndefined()
  })
  it('skips remote seed entries without treating their non-UUID labels as corrupt local files', async () => {
    const { root, store, storage } = await setup()
    store.db.prepare('INSERT INTO photos(id,position,payload) VALUES(?,?,?)').run('sample-photo', 99, JSON.stringify({ id: 'sample-photo', status: 'published', processingStatus: 'ready', image: { src: 'https://example.invalid/sample.jpg' } }))
    const result = await migrateMedia({ db: store.db, root, storage })
    expect(result).toMatchObject({ failed: 0, skipped: 1, planned: 2 })
    expect(storage.writes).toBe(0)
  })
  it('defaults to a dry run that does not modify records, create a backup or touch OSS', async () => {
    const { root, store, storage } = await setup()
    const before = store.db.prepare('SELECT payload FROM photos').all()
    const result = await migrateMedia({ db: store.db, root, storage, backupDirectory: join(root, 'backups') })
    expect(result).toMatchObject({ planned: 2, migrated: 0, failed: 0 })
    expect(result.backupPath).toBeUndefined()
    expect(store.db.prepare('SELECT payload FROM photos').all()).toEqual(before)
    expect(storage.objects.size).toBe(0)
  })
  it('backs up, verifies files and preserves metadata/views while keeping notebook files outside CDN', async () => {
    const { root, store, notebook, storage, original, photo, postAsset, post } = await setup()
    const result = await migrateMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })
    expect(result).toMatchObject({ migrated: 2, failed: 0 })
    const backup = new DatabaseSync(result.backupPath!, { readOnly: true })
    try { expect(JSON.parse((backup.prepare('SELECT payload FROM photos WHERE id=?').get(photo.id) as {payload:string}).payload).cloud).toBeUndefined() } finally { backup.close() }
    const current = store.getPhoto(photo.id)!
    expect(current).toMatchObject({ id: photo.id, title: photo.title, status: 'published', updatedAt: photo.updatedAt, publishedAt: photo.publishedAt })
    expect(current.cloud!.publication).toBeTruthy()
    expect(store.viewTotal(photo.id)).toBe(1)
    expect(notebook.getAsset(postAsset.id)!.cloud).toMatchObject({ provider: 'oss' })
    expect(notebook.getAsset(postAsset.id)!.cloud!.publication).toBeUndefined()
    expect(notebook.getPost(post.id)!.visibility).toBe('private')
    expect([...storage.objects.keys()].filter(key => key.startsWith('public:'))).toHaveLength(3)
    expect((await readFile(join(root, 'private', photo.originalKey!))).equals(original)).toBe(true)
    const writes = storage.writes
    expect(await migrateMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })).toMatchObject({ migrated: 0, failed: 0, planned: 0 })
    expect(storage.writes).toBe(writes)
  })
  it('performs no cloud writes if the consistent backup cannot be created', async () => {
    const { root, store, storage } = await setup()
    const blocked = join(root, 'not-a-directory'); await writeFile(blocked, 'file')
    await expect(migrateMedia({ db: store.db, root, storage, apply: true, backupDirectory: blocked })).rejects.toThrow()
    expect(storage.writes).toBe(0)
    expect(store.listPhotos()[0]!.cloud).toBeUndefined()
  })
  it('reports missing local files and leaves their records intact', async () => {
    const { root, store, storage, photo } = await setup()
    await rm(join(root, 'public', photo.id, '1280.webp'))
    const result = await migrateMedia({ db: store.db, root, storage })
    expect(result).toMatchObject({ planned: 1, missing: 1 })
    expect(store.getPhoto(photo.id)!.cloud).toBeUndefined()
    expect(storage.writes).toBe(0)
  })
  it('does not mark a record migrated after a failed upload', async () => {
    const { root, store, storage, photo } = await setup()
    storage.failWriteAt = 2
    const result = await migrateMedia({ db: store.db, root, storage, apply: true, backupDirectory: join(root, 'backups') })
    expect(result.failed).toBe(1)
    expect(store.getPhoto(photo.id)!.cloud).toBeUndefined()
  })
})
