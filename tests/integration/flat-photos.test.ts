import { afterEach, describe, expect, it, vi } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { JournalStore } from '../../server/db/journal-store'
import { createSqliteContentRepository } from '../../server/repositories/sqlite-content-repository'
import { getHomePageModel } from '../../server/services/public-content-service'

const stores: JournalStore[] = [], directories: string[] = []
afterEach(() => { vi.useRealTimers(); for (const store of stores.splice(0)) store.db.close(); for (const path of directories.splice(0)) rmSync(path, { recursive: true, force: true }) })
const store = () => { const db = new JournalStore(':memory:', false); stores.push(db); return db }
const asset = (id: string) => ({ id, processingStatus: 'ready' as const, originalKey: `${id}.original`, image: { src: `/media/${id}/1280.webp`, srcset: '', width: 800, height: 1200, alt: id }, exif: { camera: 'SONY', capturedAt: '2026-08-19T12:37:12+08:00' } })

describe('independent photos', () => {
  it('commits the complete category order without changing photo tags or partially saving invalid lists', () => {
    const db = store()
    db.createPhoto(asset('a'))
    db.updatePhoto('a', { categorySlugs: ['nature'] })
    const rows = db.listCategories().reverse()
    rows[0]!.name = '新分类名'
    rows[1]!.active = false
    const saved = db.saveCategories(rows)
    expect(saved).toEqual(rows.map((row, position) => ({ ...row, position })))
    expect(db.listCategories()).toEqual(saved)
    expect(db.getPhoto('a')?.categorySlugs).toEqual(['nature'])
    rows[0]!.name = '不应保存'
    expect(() => db.saveCategories(rows.slice(0, -1))).toThrow()
    expect(() => db.saveCategories([...rows.slice(0, -1), rows[0]])).toThrow()
    expect(() => db.saveCategories([...rows.slice(0, -1), { ...rows.at(-1), slug: 'unknown' }])).toThrow()
    expect(() => db.saveCategories([...rows.slice(0, -1), { ...rows.at(-1), name: ' ' }])).toThrow()
    expect(db.listCategories()).toEqual(saved)
  })

  it('adds a category once to each selected photo without losing existing tags', () => {
    const db = store()
    db.createPhoto(asset('a'))
    db.createPhoto(asset('b'))
    db.updatePhoto('a', { categorySlugs: ['nature'] })
    db.updatePhotos(['a', 'b'], { addCategorySlug: 'portrait' })
    db.updatePhotos(['a', 'b'], { addCategorySlug: 'portrait' })
    expect(db.getPhoto('a')?.categorySlugs).toEqual(['nature', 'portrait'])
    expect(db.getPhoto('b')?.categorySlugs).toEqual(['portrait'])
    expect(() => db.updatePhotos(['a', 'b'], { addCategorySlug: 'unknown' })).toThrow()
    expect(() => db.updatePhotos(['a'], { addCategorySlug: 'nature', categorySlugs: [] })).toThrow()
    db.updatePhotos(['a', 'b'], { categorySlugs: ['nature'] })
    expect(db.getPhoto('a')?.categorySlugs).toEqual(['nature'])
  })

  it('keeps hearts per published photo and browser, independent of photo edits and views', () => {
    const db = store()
    db.createPhoto(asset('a'))
    db.createPhoto(asset('b'))
    expect(db.setPhotoLike('a', 'one', true)).toBeNull()
    expect(db.setPhotoLike('missing', 'one', true)).toBeNull()
    db.updatePhotos(['a', 'b'], { status: 'published' })
    for (let i = 0; i < 3; i++) expect(db.setPhotoLike('a', 'one', true)).toEqual({ liked: true, likeCount: 1 })
    expect(db.setPhotoLike('a', 'two', false)).toEqual({ liked: false, likeCount: 1 })
    expect(db.setPhotoLike('a', 'two', true)).toEqual({ liked: true, likeCount: 2 })
    db.updatePhoto('a', { title: '新标题' })
    expect(db.photoLikes(['a', 'b'], 'one').get('a')).toEqual({ liked: true, likeCount: 2 })
    expect(db.photoLikes(['a'], 'three').get('a')).toEqual({ liked: false, likeCount: 2 })
    expect(db.photoLikes(['b'], 'one').size).toBe(0)
    expect(db.setPhotoLike('a', 'one', false)).toEqual({ liked: false, likeCount: 1 })
    expect(db.photoLikes(['a'], 'two').get('a')).toEqual({ liked: true, likeCount: 1 })
    expect(db.viewTotal('a')).toBe(0)
    expect(db.getPhoto('a')).not.toHaveProperty('likeCount')
    db.updatePhoto('a', { status: 'draft' })
    expect(db.setPhotoLike('a', 'two', false)).toBeNull()
    db.updatePhoto('a', { status: 'deleted' })
    expect(db.setPhotoLike('a', 'two', true)).toBeNull()
    expect(db.photoLikes(['a']).size).toBe(0)
  })

  it('syncs only identified EXIF fields and keeps an address within the same district', () => {
    const db = store()
    db.createPhoto(asset('a'))
    db.updatePhoto('a', { capturedOn: '2026-12-09', location: '浙江省杭州市西湖区 动物园', status: 'published' })
    db.updatePhotoExif('a', { iso: 100 })
    expect(db.getPhoto('a')).toMatchObject({ capturedOn: '2026-12-09', location: '浙江省杭州市西湖区 动物园' })
    db.updatePhotoExif('a', { capturedAt: '2025-02-28T16:52:00+08:00' }, '浙江省 杭州市 西湖区')
    expect(db.publicPhotos()[0]).toMatchObject({
      capturedOn: '2025-02-28', location: '浙江省杭州市西湖区 动物园', exif: { camera: 'SONY', iso: 100 }
    })
    db.updatePhotoExif('a', {}, '浙江省 杭州市 滨江区')
    expect(db.publicPhotos()[0]).toMatchObject({ capturedOn: '2025-02-28', location: '浙江省 杭州市 滨江区' })
  })

  it('orders every category before pagination and uses the same order in the viewer', async () => {
    const db = store()
    const repo = createSqliteContentRepository(db)
    for (const [id, date, categorySlugs] of [
      ['morning', '2026-10-19T09:00:01+08:00', ['nature', 'portrait']],
      ['night', '2026-10-18T19:00:00Z', ['nature']],
      ['later', '2026-10-19T09:00:02+08:00', ['nature']],
      ['same', '2026-10-19T09:00:02+08:00', ['nature']],
      ['edited', '2026-11-01T08:00:00', ['portrait']],
      ['undetailed', '', ['nature', 'portrait']]
    ] as const) {
      db.createPhoto({ ...asset(id), exif: date ? { capturedAt: date } : {} })
      db.updatePhoto(id, { status: 'published', categorySlugs })
    }
    db.updatePhoto('edited', { capturedOn: '2026-09-30' })
    db.updatePhoto('undetailed', { capturedOn: '2026-10-18' })
    const manual = ['morning', 'edited', 'same', 'later', 'night', 'undetailed']
    db.reorderPhotos(manual)
    expect(db.getSettings().galleryOrder).toBe('newest')
    const check = async (category: string | undefined, ids: string[]) => {
      const first = await repo.listGallery({ category, limit: 2 })
      const rest = await repo.listGallery({ category, cursor: first.nextCursor!, limit: 20 })
      expect([...first.items, ...rest.items].map(p => p.id)).toEqual(ids)
      expect(rest.nextCursor).toBeNull()
      const detail = await repo.getPhotoContext(ids[2]!, category)
      expect(detail?.index).toBe(2)
      expect(detail?.siblings.map(p => p.id)).toEqual(ids)
    }
    await check(undefined, ['same', 'later', 'morning', 'night', 'undetailed', 'edited'])
    await check('nature', ['same', 'later', 'morning', 'night', 'undetailed'])
    await check('portrait', ['morning', 'undetailed', 'edited'])
    db.updateSettings({ galleryOrder: 'oldest' })
    db.updateSettings({ featuredPhotoIds: ['later', 'edited'] })
    expect(() => db.updateSettings({ galleryOrder: 'publish-date' })).toThrow()
    await check(undefined, ['edited', 'undetailed', 'night', 'morning', 'same', 'later'])
    await check('nature', ['undetailed', 'night', 'morning', 'same', 'later'])
    await check('portrait', ['edited', 'undetailed', 'morning'])
    db.updateSettings({ galleryOrder: 'manual' })
    await check(undefined, manual)
    expect(db.featuredPhotos(4).map(p => p.id)).toEqual(['later', 'edited'])
  })

  it('keeps the category name verbatim when saving and publishing a photo with emoji', async () => {
    const db = store()
    const category = { slug: 'portraits', name: '酷酷的 🚴🏻‍♂️ 🚲 📷 🌸' }
    db.saveCategory({ ...category, active: true, position: 1 })
    db.createPhoto(asset('a'))
    db.updatePhoto('a', { categorySlugs: [category.slug], status: 'published' })

    const gallery = await createSqliteContentRepository(db).listGallery({ category: category.slug, limit: 10 })
    expect(gallery.categories).toContainEqual(category)
    expect(gallery.items[0]?.categories).toEqual([category])
  })
  it('retains individual metadata and alt text when regenerating a photo asset', () => {
    const db = store(); db.createPhoto(asset('a'))
    db.updatePhoto('a', { title: '原有标题', caption: '原有说明', alt: '手动填写的替代文本', categorySlugs: ['nature'] })
    db.replaceAsset('a', asset('a'))
    expect(db.getPhoto('a')).toMatchObject({ title: '原有标题', caption: '原有说明', categorySlugs: ['nature'], image: { alt: '手动填写的替代文本' } })
  })
  it('supports more than one upload selection worth of independent photos', () => {
    const db = store(); for (let index = 0; index < 105; index++) db.createPhoto(asset('photo-' + index))
    expect(db.listPhotos()).toHaveLength(105)
  })
  it('follows latest publication independently of manual gallery order', () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-10-27T00:00:00Z'))
    const db = store(); db.createPhoto(asset('a')); db.createPhoto(asset('b'))
    db.updatePhoto('a', { status: 'published' }); vi.advanceTimersByTime(1000); db.updatePhoto('b', { status: 'published' })
    db.reorderPhotos(['a', 'b']); db.updateSettings({ heroMode: 'latest' })
    expect(db.publicPhotos()[0]?.id).toBe('a'); expect(db.publicSettings().heroPhoto?.id).toBe('b')
  })
  it('persists independent metadata after reopening SQLite', () => {
    const directory = mkdtempSync(join(tmpdir(), 'journal-flat-persist-')); directories.push(directory)
    const path = join(directory, 'journal.sqlite'), initial = new JournalStore(path, false)
    initial.createPhoto(asset('saved')); initial.updatePhoto('saved', { note: '保留这段文字', status: 'published' }); initial.db.close()
    const reopened = new JournalStore(path, true); stores.push(reopened)
    expect(reopened.listPhotos()).toHaveLength(1); expect(reopened.publicPhotos()[0]).toMatchObject({ id: 'saved', note: '保留这段文字' })
  })
  it('publishes the photo note while keeping the stored caption private', async () => {
    const db = store()
    db.createPhoto(asset('a'))
    db.updatePhoto('a', { title: '照片标题', note: '给访客的随笔', caption: '仅管理员可见的说明', alt: '图片替代文本', status: 'published' })
    db.updateSettings({ heroPhotoId: 'a', featuredPhotoIds: ['a'] })

    const repository = createSqliteContentRepository(db)
    const gallery = await repository.listGallery({ limit: 10 })
    const detail = await repository.getPhotoContext('a')
    const home = await getHomePageModel(repository)
    expect(db.getPhoto('a')?.caption).toBe('仅管理员可见的说明')
    expect(gallery.items[0]).toMatchObject({ title: '照片标题', image: { alt: '图片替代文本' } })
    for (const photo of [gallery.items[0], detail?.photo, detail?.siblings[0], home.photos[0], home.settings.heroPhoto, home.settings.lastValidHeroPhoto]) {
      expect(photo).toMatchObject({ id: 'a', note: '给访客的随笔' })
      expect(photo).not.toHaveProperty('caption')
    }
  })
  it('publishes and withdraws individual photos without affecting another upload', () => {
    const db = store(); db.createPhoto(asset('a')); db.createPhoto(asset('b'))
    expect(db.publicPhotos()).toEqual([])
    db.updatePhoto('a', { title: '单张照片', categorySlugs: ['nature'], status: 'published' })
    expect(db.publicPhotos().map(photo => photo.id)).toEqual(['a'])
    expect(db.getPhoto('b')?.status).toBe('draft')
    expect(db.publicPhotos()[0]).toMatchObject({ title: '单张照片', categories: [{ slug: 'nature', name: '自然' }] })
    expect(JSON.stringify(db.publicPhotos())).not.toMatch(/originalKey|storyId|coverPhotoId/)
    db.updatePhoto('a', { status: 'draft' }); expect(db.publicPhotos()).toEqual([])
  })
  it('reorders the complete flat list and rejects stale or duplicated IDs atomically', () => {
    const db = store(); for (const id of ['a', 'b', 'c']) db.createPhoto(asset(id))
    db.reorderPhotos(['a', 'c', 'b'])
    expect(db.listPhotos().map(photo => photo.id)).toEqual(['a', 'c', 'b'])
    expect(() => db.reorderPhotos(['a', 'a', 'b'])).toThrow()
    expect(() => db.reorderPhotos(['a', 'b'])).toThrow()
    expect(db.listPhotos().map(photo => photo.id)).toEqual(['a', 'c', 'b'])
  })
  it('validates bulk publication atomically and preserves metadata when retrying processing', () => {
    const db = store(); db.createPhoto(asset('a')); db.createPhoto({ id: 'b', processingStatus: 'failed', exif: {}, error: 'failed' })
    expect(() => db.updatePhotos(['a', 'b'], { status: 'published' })).toThrow()
    expect(db.getPhoto('a')?.status).toBe('draft')
    db.updatePhoto('b', { title: '保留的标题', note: '随笔', categorySlugs: ['nature'] })
    db.replaceAsset('b', asset('b'))
    expect(db.getPhoto('b')).toMatchObject({ title: '保留的标题', note: '随笔', categorySlugs: ['nature'], processingStatus: 'ready' })
    db.updatePhotos(['a', 'b'], { status: 'published' }); expect(db.publicPhotos()).toHaveLength(2)
    db.updatePhoto('a', { status: 'deleted' }); expect(db.publicPhotos().map(photo => photo.id)).toEqual(['b'])
  })
  it('selects an independent homepage photo and never retains withdrawn metadata', () => {
    const db = store(); db.createPhoto(asset('a')); db.createPhoto(asset('b')); db.updatePhotos(['a', 'b'], { status: 'published' })
    db.updateSettings({ heroMode: 'manual', heroPhotoId: 'a' }); expect(db.publicSettings().heroPhoto?.id).toBe('a')
    db.updatePhoto('a', { status: 'draft' }); expect(db.publicSettings().heroPhoto?.id).toBe('b')
    db.updatePhoto('b', { status: 'draft' }); expect(db.publicSettings().heroPhoto).toBeNull()
  })
  it('keeps photo counters and draft isolation with 24-hour deduplication', () => {
    const db = store(); db.createPhoto(asset('a')); expect(() => db.recordView('a', 'visitor', 1000)).toThrow()
    db.updatePhoto('a', { status: 'published' }); expect(db.recordView('a', 'visitor', 1000)).toEqual({ total: 1, counted: true })
    expect(db.recordView('a', 'visitor', 1001)).toEqual({ total: 1, counted: false })
    expect(db.recordView('a', 'visitor', 86401001)).toEqual({ total: 2, counted: true })
  })
})

describe('legacy photo migration', () => {
  it('rolls back migration and closes the database when legacy content is malformed', () => {
    const directory = mkdtempSync(join(tmpdir(), 'journal-flat-rollback-')); directories.push(directory)
    const path = join(directory, 'journal.sqlite'), legacy = new DatabaseSync(path)
    legacy.exec('PRAGMA foreign_keys=ON; CREATE TABLE stories(id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE photos(id TEXT PRIMARY KEY,story_id TEXT REFERENCES stories(id),position INTEGER,payload TEXT);')
    legacy.prepare('INSERT INTO stories VALUES(?,?)').run('owner', '{}')
    legacy.prepare('INSERT INTO photos VALUES(?,?,?,?)').run('original-id', 'owner', 0, 'invalid-json')
    legacy.close()
    expect(() => new JournalStore(path, false)).toThrow()
    const original = new DatabaseSync(path)
    try {
      expect(original.prepare('SELECT id FROM photos').get()?.id).toBe('original-id')
      expect(original.prepare('PRAGMA table_info(photos)').all().some(column => column.name === 'story_id')).toBe(true)
      expect(original.prepare("SELECT name FROM sqlite_master WHERE name='stories'").get()).toBeDefined()
      expect(original.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok')
    } finally { original.close() }
    expect(readdirSync(join(directory, 'backups'))).toHaveLength(1)
  })
  it('backs up and flattens existing photos without changing IDs, EXIF, counters or administrator data', () => {
    const directory = mkdtempSync(join(tmpdir(), 'journal-flat-')); directories.push(directory)
    const path = join(directory, 'journal.sqlite'), legacy = new DatabaseSync(path)
    legacy.exec(`CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO metadata VALUES('initialized','1');
      CREATE TABLE stories(id TEXT PRIMARY KEY,slug TEXT,payload TEXT); CREATE TABLE photos(id TEXT PRIMARY KEY,story_id TEXT,position INTEGER,payload TEXT);
      CREATE TABLE settings(id INTEGER PRIMARY KEY,payload TEXT); CREATE TABLE categories(slug TEXT PRIMARY KEY,payload TEXT);
      CREATE TABLE admins(id TEXT PRIMARY KEY,username TEXT,password_hash TEXT); INSERT INTO admins VALUES('owner','owner','hash');
      CREATE TABLE photo_view_totals(photo_id TEXT PRIMARY KEY,total INTEGER); INSERT INTO photo_view_totals VALUES('old-a',7);`)
    legacy.prepare('INSERT INTO settings VALUES(1,?)').run(JSON.stringify({ heroMode: 'manual', heroPhotoId: 'old-a', lastValidHeroPhoto: null }))
    for (const [id, status] of [['published', 'published'], ['draft', 'draft'], ['deleted', 'deleted'], ['failed', 'published'], ['missing-cover', 'published']]) {
      legacy.prepare('INSERT INTO stories VALUES(?,?,?)').run(id, id, JSON.stringify({ id, coverPhotoId: id === 'published' ? 'old-a' : id === 'missing-cover' ? 'absent' : id, title: '原有标题', capturedOn: '2026-08-19', location: '旧街', note: '原有随笔', categorySlugs: ['nature'], status, updatedAt: '2026-10-27T00:00:00Z' }))
      const photo = asset(id === 'published' ? 'old-a' : id)
      legacy.prepare('INSERT INTO photos VALUES(?,?,?,?)').run(photo.id, id, 0, JSON.stringify({ ...photo, status: id === 'failed' ? 'failed' : 'ready', caption: '原有说明' }))
    }
    legacy.prepare('INSERT INTO photos VALUES(?,?,?,?)').run('hidden-ready', 'failed', 1, JSON.stringify({ ...asset('hidden-ready'), status: 'ready' }))
    legacy.close()
    const migrated = new JournalStore(path, false)
    stores.push(migrated)
    expect(migrated.getPhoto('old-a')).toMatchObject({ title: '原有标题', caption: '原有说明', note: '原有随笔', location: '旧街', status: 'published', originalKey: 'old-a.original', exif: { capturedAt: '2026-08-19T12:37:12+08:00' } })
    expect(migrated.publicPhotos().map(photo => photo.id)).toEqual(['old-a'])
    expect(migrated.getPhoto('failed')).toMatchObject({ processingStatus: 'failed', status: 'draft' })
    expect(migrated.getPhoto('hidden-ready')?.status).toBe('draft')
    expect(migrated.getPhoto('missing-cover')?.status).toBe('draft')
    expect(migrated.viewTotal('old-a')).toBe(7)
    expect(migrated.db.prepare('SELECT count(*) AS total FROM admins').get()?.total).toBe(1)
    expect(migrated.db.prepare("SELECT name FROM sqlite_master WHERE name='stories'").get()).toBeUndefined()
    expect(migrated.db.prepare('PRAGMA table_info(photos)').all().map(column => column.name)).not.toContain('story_id')
    expect(readdirSync(join(directory, 'backups'))).toHaveLength(1)
    stores.splice(stores.indexOf(migrated), 1); migrated.db.close()
    const reopened = new JournalStore(path, true); stores.push(reopened)
    expect(reopened.listPhotos()).toHaveLength(5)
    expect(reopened.publicSettings().heroPhoto?.id).toBe('old-a')
    expect(readdirSync(join(directory, 'backups'))).toHaveLength(1)
  })
})
