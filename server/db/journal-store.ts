import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import { defaultGalleryOrder, galleryOrders, orderGalleryPhotos } from '../../shared/gallery-order'
import { cameraTime } from '../../shared/capture-time'
import { fixtureCategories, fixtureHeroPhotoId, fixturePhotos } from '../fixtures/content'
import { sanitizeExif } from '../media/exif-policy'
import { migrateFlatPhotos } from './migrate-flat-photos'
import { upgradePhotoMetadata } from './upgrade-photo-metadata'
import { DuplicatePhotoError } from '../media/photo-identity'
import { clearPublicationStaging, queuePublicationCleanup } from '../media/media-cleanup'
import { publicGalleryImage } from '../media/public-gallery-image'
import { assertMediaId } from '../media/media-keys'
import type { GalleryPhoto, PublicExif, PublicSettings } from '../../app/types/content'
import type { AdminCategory, AdminPhoto, AdminSettings, PhotoAsset } from '../../shared/types/admin'
import type { LikeState } from '../../shared/types/like'
import { likeVisitor, writeLike } from './likes'

const text = (max: number) => z.string().trim().max(max)
const categorySchema = z.object({
  slug: text(80).min(1).regex(/^[a-z0-9-]+$/), name: text(40).min(1), active: z.boolean(),
  position: z.number().int().min(0).max(1000)
})
const categoryListSchema = z.array(categorySchema.omit({ position: true })).max(1001)
const categorySlugsSchema = z.array(text(80)).max(20)
const updateSchema = z.object({
  title: text(120).optional(), capturedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => Number.isFinite(Date.parse(value))).optional(),
  location: text(120).optional(), note: text(1500).optional(), caption: text(300).optional(), alt: text(300).optional(),
  categorySlugs: categorySlugsSchema.optional(), addCategorySlug: text(80).min(1).optional(),
  status: z.enum(['draft', 'published', 'deleted']).optional()
}).strict()

export class JournalStore {
  readonly db: DatabaseSync
  constructor(path: string, seed = true, originals?: string) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
    this.db = new DatabaseSync(path)
    try {
      this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
      migrateFlatPhotos(this.db, path)
      this.db.exec([
        'CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);',
        'CREATE TABLE IF NOT EXISTS photos(id TEXT PRIMARY KEY,position INTEGER NOT NULL,payload TEXT NOT NULL);',
        'CREATE TABLE IF NOT EXISTS media_cleanup(object_key TEXT PRIMARY KEY);',
        'CREATE TABLE IF NOT EXISTS categories(slug TEXT PRIMARY KEY,payload TEXT NOT NULL);',
        'CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL);',
        'CREATE TABLE IF NOT EXISTS admins(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL);',
        'CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,admin_id TEXT NOT NULL REFERENCES admins(id),expires_at INTEGER NOT NULL);',
        'CREATE TABLE IF NOT EXISTS photo_view_totals(photo_id TEXT PRIMARY KEY,total INTEGER NOT NULL DEFAULT 0);',
        'CREATE TABLE IF NOT EXISTS photo_view_dedup(key TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);',
        `CREATE TABLE IF NOT EXISTS photo_likes(
          photo_id TEXT NOT NULL REFERENCES photos(id) ON DELETE CASCADE,
          visitor_hash TEXT NOT NULL,
          PRIMARY KEY(photo_id,visitor_hash)
        ) WITHOUT ROWID;`,
        'CREATE INDEX IF NOT EXISTS view_expiry ON photo_view_dedup(expires_at);',
        "CREATE INDEX IF NOT EXISTS photo_content_hash ON photos(json_extract(payload,'$.contentHash'));"
      ].join('\n'))
      if (!this.db.prepare("SELECT 1 FROM metadata WHERE key='initialized'").get()) this.transaction(() => {
        this.db.prepare('INSERT INTO settings VALUES(1,?)').run(JSON.stringify({ heroMode: 'manual', heroPhotoId: seed ? fixtureHeroPhotoId : null, lastValidHeroPhoto: null }))
        for (const [position, category] of fixtureCategories.entries()) this.saveCategory({ ...category, active: true, position })
        if (seed) for (const [position, photo] of fixturePhotos.entries()) {
          const record: AdminPhoto = { id: photo.id, title: photo.title, capturedOn: photo.capturedOn, note: photo.note, location: photo.location, caption: photo.caption ?? '', categorySlugs: photo.categories.map(item => item.slug), image: photo.image, exif: sanitizeExif(photo.exif), processingStatus: 'ready', status: photo.status, position, updatedAt: photo.capturedOn + 'T00:00:00Z', ...(photo.status === 'published' ? { publishedAt: photo.capturedOn + 'T00:00:00Z' } : {}) }
          this.writePhoto(record)
        }
        this.db.prepare("INSERT INTO metadata VALUES('initialized','1')").run()
      })
      upgradePhotoMetadata(this.db, originals)
    } catch (error) { this.db.close(); throw error }
  }
  transaction<T>(action: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const value = action(); this.db.exec('COMMIT'); return value } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  private writePhoto(photo: AdminPhoto) {
    this.db.prepare('INSERT INTO photos VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET position=excluded.position,payload=excluded.payload').run(photo.id, photo.position, JSON.stringify(photo))
  }
  getPhoto(id: string): AdminPhoto | null {
    const row = this.db.prepare('SELECT payload FROM photos WHERE id=?').get(id) as { payload: string } | undefined
    return row ? JSON.parse(row.payload) : null
  }
  listPhotos(): AdminPhoto[] {
    return (this.db.prepare('SELECT payload FROM photos ORDER BY position,id').all() as { payload: string }[]).map(row => JSON.parse(row.payload) as AdminPhoto).filter(photo => photo.status !== 'deleted')
  }
  createPhoto(asset: PhotoAsset): AdminPhoto {
    return this.transaction(() => {
      if (this.getPhoto(asset.id)) throw new Error('照片已存在')
      const duplicate = asset.contentHash ? this.findDuplicate(asset.contentHash) : null
      if (duplicate) throw new DuplicatePhotoError(duplicate)
      const position = Number((this.db.prepare('SELECT coalesce(min(position),0)-1 AS position FROM photos').get() as { position: number }).position)
      const photo: AdminPhoto = { ...asset, title: (asset.image?.alt ?? '').slice(0, 120), capturedOn: cameraTime(asset.exif.capturedAt)?.slice(0, 10) ?? new Date().toISOString().slice(0, 10), location: '', note: '', caption: '', categorySlugs: [], status: 'draft', position, updatedAt: new Date().toISOString() }
      this.writePhoto(photo); return photo
    })
  }
  findDuplicate(hash: string, excludeId = '', publishedOnly = false): AdminPhoto | null {
    const row = this.db.prepare("SELECT payload FROM photos WHERE json_extract(payload,'$.contentHash')=? AND id!=? AND json_extract(payload,'$.status')!='deleted' AND json_extract(payload,'$.processingStatus')='ready' AND (?=0 OR json_extract(payload,'$.status')='published') ORDER BY position,id LIMIT 1").get(hash, excludeId, publishedOnly ? 1 : 0) as { payload: string } | undefined
    return row ? JSON.parse(row.payload) : null
  }
  private updateOne(id: string, input: unknown, publication?: string): AdminPhoto {
    const photo = this.getPhoto(id)
    if (!photo || photo.status === 'deleted') throw new Error('照片不存在')
    const { alt, addCategorySlug, ...change } = updateSchema.parse(input)
    if (addCategorySlug) {
      if (change.categorySlugs) throw new Error('不能同时追加和替换分类')
      change.categorySlugs = categorySlugsSchema.parse([...new Set([...photo.categorySlugs, addCategorySlug])])
    }
    if (change.categorySlugs?.length) {
      const existing = new Set(this.listCategories().map(category => category.slug))
      if (change.categorySlugs.some(slug => !existing.has(slug))) throw new Error('分类不存在')
    }
    if (change.status === 'published' && (photo.processingStatus !== 'ready' || !photo.image)) throw new Error('照片处理完成后才能发布')
    const wasPublished = photo.status === 'published'
    if (wasPublished && change.status === 'published' && Object.keys(change).length === 1 && alt === undefined && publication === undefined) return photo
    if (!wasPublished && change.status === 'published' && photo.contentHash) {
      const duplicate = this.findDuplicate(photo.contentHash, id, true)
      if (duplicate) throw new DuplicatePhotoError(duplicate, '已有相同照片发布，无需重复发布')
    }
    if (publication !== undefined) assertMediaId(publication)
    if (publication !== undefined) clearPublicationStaging(this.db, id, publication)
    const nextStatus = change.status ?? photo.status
    if (photo.cloud) {
      const oldPublication = photo.cloud.publication
      const nextPublication = nextStatus === 'published' ? publication ?? oldPublication : undefined
      if (nextStatus === 'published' && !nextPublication) throw new Error('展示图上传完成后才能发布')
      if (oldPublication && oldPublication !== nextPublication) queuePublicationCleanup(this.db, photo.id, oldPublication)
      photo.cloud = { provider: 'oss', version: photo.cloud.version, ...(nextPublication ? { publication: nextPublication } : {}) }
    }
    Object.assign(photo, change, { updatedAt: new Date().toISOString() })
    if (alt !== undefined && photo.image) photo.image.alt = alt
    if (photo.status === 'published' && !wasPublished) photo.publishedAt = photo.updatedAt
    if (nextStatus === 'deleted') this.db.prepare('DELETE FROM photo_likes WHERE photo_id=?').run(id)
    this.writePhoto(photo); return photo
  }
  updatePhoto(id: string, input: unknown): AdminPhoto { return this.transaction(() => this.updateOne(id, input)) }
  updatePhotoExif(id: string, exif: PublicExif, region?: string) {
    return this.transaction(() => {
      const photo = this.getPhoto(id)
      if (!photo || photo.status === 'deleted') throw new Error('照片不存在')
      const imported = sanitizeExif(exif)
      const capturedOn = cameraTime(imported.capturedAt)?.slice(0, 10)
      photo.exif = { ...sanitizeExif(photo.exif), ...imported }
      if (capturedOn) photo.capturedOn = capturedOn
      if (region && !photo.location.startsWith(region.replaceAll(' ', '') + ' ')) photo.location = region
      photo.updatedAt = new Date().toISOString()
      this.writePhoto(photo)
      return { exif: photo.exif, capturedOn, location: region ? photo.location : undefined }
    })
  }
  updatePhotos(ids: string[], input: unknown, publications = new Map<string, string>()): AdminPhoto[] {
    const selected = z.array(text(100).min(1)).min(1).max(1000).refine(ids => new Set(ids).size === ids.length).parse(ids)
    return this.transaction(() => selected.map(id => this.updateOne(id, input, publications.get(id))))
  }
  replaceAsset(id: string, asset: PhotoAsset): AdminPhoto {
    return this.transaction(() => {
      const photo = this.getPhoto(id)
      if (!photo || photo.status === 'deleted' || asset.id !== id) throw new Error('照片不存在')
      const duplicate = asset.contentHash ? this.findDuplicate(asset.contentHash, id) : null
      if (duplicate) throw new DuplicatePhotoError(duplicate)
      const result = { ...photo, ...asset, ...(asset.image ? { image: { ...asset.image, alt: photo.image?.alt ?? asset.image.alt } } : {}), updatedAt: new Date().toISOString() }
      if (photo.cloud?.publication && photo.cloud.publication !== asset.cloud?.publication) queuePublicationCleanup(this.db, photo.id, photo.cloud.publication)
      if (result.cloud && !result.cloud.publication) result.status = 'draft'
      if (asset.processingStatus === 'ready') delete result.error
      else result.status = 'draft'
      this.writePhoto(result); return result
    })
  }
  reorderPhotos(ids: string[]): AdminPhoto[] {
    return this.transaction(() => {
      const photos = this.listPhotos()
      if (ids.length !== photos.length || new Set(ids).size !== ids.length || ids.some(id => !photos.some(photo => photo.id === id))) throw new Error('照片顺序已变化，请刷新后重试')
      ids.forEach((id, position) => this.writePhoto({ ...photos.find(photo => photo.id === id)!, position }))
      return this.listPhotos()
    })
  }
  listCategories(): AdminCategory[] {
    return (this.db.prepare('SELECT payload FROM categories').all() as { payload: string }[]).map(row => JSON.parse(row.payload) as AdminCategory).sort((a, b) => a.position - b.position)
  }
  saveCategory(input: unknown): AdminCategory {
    const category = categorySchema.parse(input)
    this.db.prepare('INSERT INTO categories VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET payload=excluded.payload').run(category.slug, JSON.stringify(category))
    return category
  }
  saveCategories(input: unknown): AdminCategory[] {
    const rows = categoryListSchema.parse(input)
    return this.transaction(() => {
      const remaining = new Set(this.listCategories().map(row => row.slug))
      if (rows.length !== remaining.size || rows.some(row => !remaining.delete(row.slug))) {
        throw new Error('分类列表已变化，请刷新后重试')
      }
      return rows.map((row, position) => this.saveCategory({ ...row, position }))
    })
  }
  publicPhotos(): GalleryPhoto[] {
    const categories = this.listCategories().filter(category => category.active)
    // Read counters in the same query instead of blocking each gallery or
    // lightbox request on a separate SQLite statement for every photo.
    const rows = this.db.prepare(`
      SELECT p.payload, coalesce(v.total, 0) AS viewCount
      FROM photos p LEFT JOIN photo_view_totals v ON v.photo_id = p.id
      WHERE json_extract(p.payload, '$.status') = 'published'
        AND json_extract(p.payload, '$.processingStatus') = 'ready'
      ORDER BY p.position, p.id
    `).all() as { payload: string; viewCount: number }[]
    const photos: GalleryPhoto[] = []
    for (const row of rows) {
      const photo = JSON.parse(row.payload) as AdminPhoto
      if (!photo.image) continue
      photos.push({
        id: photo.id, title: photo.title, capturedOn: photo.capturedOn, location: photo.location, note: photo.note,
        categories: categories.filter(category => photo.categorySlugs.includes(category.slug)).map(({ slug, name }) => ({ slug, name })),
        image: publicGalleryImage(photo), exif: sanitizeExif(photo.exif), viewCount: row.viewCount
      })
    }
    return orderGalleryPhotos(photos, this.getSettings().galleryOrder)
  }
  getSettings(): AdminSettings & { lastValidHeroPhoto: GalleryPhoto | null } {
    const row = this.db.prepare('SELECT payload FROM settings WHERE id=1').get() as { payload: string }
    return { galleryOrder: defaultGalleryOrder, ...JSON.parse(row.payload) }
  }
  updateSettings(input: unknown) {
    const change = z.object({
      heroMode: z.enum(['manual', 'latest']).optional(),
      heroPhotoId: z.string().nullable().optional(),
      featuredPhotoIds: z.array(z.string()).max(6).refine(ids => new Set(ids).size === ids.length).optional(),
      galleryOrder: z.enum(galleryOrders).optional()
    }).strict().parse(input)
    return this.transaction(() => {
      const settings = { ...this.getSettings(), ...change }
      if ((change.heroMode !== undefined || change.heroPhotoId !== undefined) && settings.heroMode === 'manual' && settings.heroPhotoId && !this.publicPhotos().some(photo => photo.id === settings.heroPhotoId)) throw new Error('请选择已发布的照片作为首页主图')
      if (change.featuredPhotoIds?.some(id => !this.publicPhotos().some(photo => photo.id === id))) throw new Error('首页精选只能选择已发布的照片，请刷新后重新选择')
      this.db.prepare('UPDATE settings SET payload=? WHERE id=1').run(JSON.stringify(settings))
      return settings
    })
  }
  featuredPhotos(limit: number): GalleryPhoto[] {
    const photos = this.publicPhotos(), ids = this.getSettings().featuredPhotoIds ?? []
    const selected = ids.length ? ids.map(id => photos.find(photo => photo.id === id)).filter((photo): photo is GalleryPhoto => Boolean(photo)) : photos.slice(0, 4)
    return selected.slice(0, Math.max(0, Math.min(6, limit)))
  }
  publicSettings(): PublicSettings {
    const settings = this.getSettings(), photos = this.publicPhotos()
    const latest = this.listPhotos().filter(photo => photo.status === 'published' && photo.processingStatus === 'ready' && photo.image).sort((a, b) => (b.publishedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.updatedAt) || a.position - b.position)[0]
    const selected = settings.heroMode === 'latest' ? photos.find(photo => photo.id === latest?.id) : photos.find(photo => photo.id === settings.heroPhotoId)
    const heroPhoto = selected ?? photos.find(photo => photo.id === settings.lastValidHeroPhoto?.id) ?? photos[0] ?? null
    if (settings.lastValidHeroPhoto?.id !== heroPhoto?.id) this.db.prepare('UPDATE settings SET payload=? WHERE id=1').run(JSON.stringify({ ...settings, lastValidHeroPhoto: heroPhoto }))
    return { heroMode: settings.heroMode, heroPhoto, lastValidHeroPhoto: heroPhoto }
  }
  viewTotal(id: string): number { return (this.db.prepare('SELECT total FROM photo_view_totals WHERE photo_id=?').get(id) as { total: number } | undefined)?.total ?? 0 }
  photoLikes(ids: string[], visitor?: string): Map<string, LikeState> {
    // One indexed lookup for the whole page or filmstrip, including galleries
    // larger than SQLite's parameter limit. No likes are stored in the photo JSON.
    const rows = this.db.prepare(`
      SELECT photo_id, count(*) AS total, max(visitor_hash = ?) AS liked
      FROM photo_likes WHERE photo_id IN (SELECT value FROM json_each(?))
      GROUP BY photo_id
    `).all(visitor ? likeVisitor('photo', visitor) : null, JSON.stringify(ids)) as
      { photo_id: string; total: number; liked: number | null }[]
    return new Map(rows.map(row => [row.photo_id, { likeCount: row.total, liked: Boolean(row.liked) }]))
  }
  setPhotoLike(id: string, visitor: string, liked: boolean): LikeState | null {
    return this.transaction(() => {
      const photo = this.getPhoto(id)
      if (photo?.status !== 'published' || photo.processingStatus !== 'ready' || !photo.image) return null
      return writeLike(this.db, 'photo', id, visitor, liked)
    })
  }
  recordView(photoId: string, visitor: string, now = Date.now()) {
    const photo = this.getPhoto(photoId)
    if (photo?.status !== 'published' || photo.processingStatus !== 'ready' || !photo.image) throw new Error('照片不存在')
    const key = createHash('sha256').update(visitor + ':' + photoId).digest('hex')
    return this.transaction(() => {
      this.db.prepare('DELETE FROM photo_view_dedup WHERE expires_at<=?').run(now)
      const inserted = this.db.prepare('INSERT OR IGNORE INTO photo_view_dedup VALUES(?,?)').run(key, now + 86400000)
      if (inserted.changes) this.db.prepare('INSERT INTO photo_view_totals VALUES(?,1) ON CONFLICT(photo_id) DO UPDATE SET total=total+1').run(photoId)
      return { total: this.viewTotal(photoId), counted: Boolean(inserted.changes) }
    })
  }
}
let store: JournalStore | undefined
export const getJournalStore = () => store ??= new JournalStore(resolve(process.env.JOURNAL_DATA_DIR || 'data', 'journal.sqlite'), process.env.JOURNAL_SEED !== 'false', resolve(process.env.JOURNAL_MEDIA_DIR || 'storage', 'private'))
