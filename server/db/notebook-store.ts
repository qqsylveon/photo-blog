import type { DatabaseSync } from 'node:sqlite'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import { defaultSiteCopy, homeQuoteSizes, postTopics } from '../../shared/notebook'
import { MAX_POST_BODY, postDocumentSchema, postDocumentText } from '../../shared/post-document'
import { aboutRideVariants, type AdminPost, type PostLike, type PostPage, type PublicPost, type SiteCopy } from '../../shared/types/notebook'
import type { PhotoAsset } from '../../shared/types/admin'

const text = (max: number) => z.string().trim().max(max)
const copySchema = z.object({
  homeQuote: text(400).min(1),
  homeQuoteSize: z.literal(homeQuoteSizes),
  homeLinkLabel: text(24).min(1),
  aboutTitle: text(40).min(1),
  aboutRideVariant: z.enum(aboutRideVariants),
  aboutStatement: text(200),
  aboutBody: text(4000),
  authorName: text(40).min(1),
  authorTagline: text(160),
  authorAvatar: z.string().max(65536).regex(/^(?:|data:image\/webp;base64,[A-Za-z0-9+/]+={0,2})$/),
}).partial().strict()
const postSchema = z.strictObject({
  title: text(120), body: text(MAX_POST_BODY), bodyDoc: postDocumentSchema.optional(), topic: text(80).min(1),
  imageIds: z.array(z.string().uuid()).max(9).refine(ids => new Set(ids).size === ids.length),
  status: z.enum(['draft', 'published']), visibility: z.enum(['public', 'private'])
}).transform(post => {
  const body = post.bodyDoc ? postDocumentText(post.bodyDoc) : post.body
  return { ...post, body, bodyDoc: body ? post.bodyDoc : undefined }
}).refine(post => post.body.length <= MAX_POST_BODY, { message: '正文最多 10000 字' })
  .refine(post => Boolean(post.body || post.imageIds.length), { message: '请填写正文或添加图片' })
type PostRow = { payload: string; total: number; like_count: number; liked: number }
const likeVisitor = (visitor: string) => createHash('sha256').update('post-like:' + visitor).digest('hex')
// Both lookups use the (post_id, visitor_hash) key. Counts are never editable post content.
const postSelect = `SELECT p.payload, coalesce(v.total,0) AS total,
  (SELECT count(*) FROM post_likes WHERE post_id=p.id) AS like_count,
  EXISTS(SELECT 1 FROM post_likes WHERE post_id=p.id AND visitor_hash=?) AS liked
  FROM posts p LEFT JOIN post_view_totals v ON v.post_id=p.id`

export class NotebookStore {
  constructor(readonly db: DatabaseSync) {
    db.exec(`
      CREATE TABLE IF NOT EXISTS site_copy(id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS post_topics(id TEXT PRIMARY KEY,label TEXT NOT NULL UNIQUE COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY,status TEXT NOT NULL,visibility TEXT NOT NULL,published_at TEXT NOT NULL,payload TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS posts_public_feed ON posts(status,visibility,published_at DESC,id DESC);
      CREATE TABLE IF NOT EXISTS post_assets(id TEXT PRIMARY KEY,post_id TEXT,payload TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS post_assets_parent ON post_assets(post_id);
      CREATE TABLE IF NOT EXISTS post_view_totals(post_id TEXT PRIMARY KEY,total INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS post_view_dedup(key TEXT PRIMARY KEY,expires_at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS post_view_expiry ON post_view_dedup(expires_at);
      CREATE TABLE IF NOT EXISTS post_likes(
        post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
        visitor_hash TEXT NOT NULL,
        PRIMARY KEY(post_id,visitor_hash)
      ) WITHOUT ROWID;
    `)
  }
  private transaction<T>(action: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const value = action(); this.db.exec('COMMIT'); return value } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  getCopy(): SiteCopy {
    const row = this.db.prepare('SELECT payload FROM site_copy WHERE id=1').get() as { payload: string } | undefined
    return { ...defaultSiteCopy, ...(row ? JSON.parse(row.payload) : {}) }
  }
  saveCopy(input: unknown): SiteCopy {
    const change = copySchema.parse(input)
    return this.transaction(() => {
      const copy = { ...this.getCopy(), ...change }
      this.db.prepare('INSERT INTO site_copy VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(JSON.stringify(copy))
      return copy
    })
  }
  listTopics(): Record<string,string> {
    const rows = this.db.prepare('SELECT id,label FROM post_topics ORDER BY rowid').all() as {id:string;label:string}[]
    return { ...postTopics, ...Object.fromEntries(rows.map(row => [row.id,row.label])) }
  }
  addTopic(input: unknown) {
    const {label: raw} = z.object({label:text(24).min(1)}).strict().parse(input)
    const label = raw.normalize('NFKC').replace(/\s+/g,' ')
    return this.transaction(() => {
      const entries = Object.entries(this.listTopics())
      const existing = entries.find(([,value]) => value.toLowerCase() === label.toLowerCase())
      if (existing) return {id:existing[0],label:existing[1]}
      if (entries.length >= 100) throw new Error('话题最多100个')
      const id = randomUUID()
      this.db.prepare('INSERT INTO post_topics VALUES(?,?)').run(id,label)
      return {id,label}
    })
  }
  addAsset(asset: PhotoAsset) {
    if (asset.processingStatus !== 'ready' || !asset.image) throw new Error('图片尚未处理完成')
    this.db.prepare('INSERT INTO post_assets(id,payload) VALUES(?,?)').run(asset.id, JSON.stringify(asset))
    return { id: asset.id, image: asset.image }
  }
  getAsset(id: string): (PhotoAsset & { postId: string | null }) | null {
    const row = this.db.prepare('SELECT payload,post_id FROM post_assets WHERE id=?').get(id) as { payload: string; post_id: string | null } | undefined
    return row ? { ...JSON.parse(row.payload), postId: row.post_id } : null
  }
  isPublicAsset(id: string): boolean {
    return Boolean(this.db.prepare("SELECT 1 FROM post_assets a JOIN posts p ON p.id=a.post_id WHERE a.id=? AND p.status='published' AND p.visibility='public'").get(id))
  }
  private readPost(row: PostRow): AdminPost {
    const post = JSON.parse(row.payload) as AdminPost
    post.images = post.imageIds.map(id => this.getAsset(id)).filter((asset): asset is NonNullable<typeof asset> => Boolean(asset?.image)).map(asset => ({ id: asset.id, image: asset.image! }))
    post.viewCount = row.total
    post.likeCount = row.like_count
    post.topicLabel = this.listTopics()[post.topic] || post.topic
    return post
  }
  getPost(id: string): AdminPost | null {
    const row = this.db.prepare(`${postSelect} WHERE p.id=? AND p.status!='deleted'`).get(null, id) as PostRow | undefined
    return row ? this.readPost(row) : null
  }
  listAdminPosts(): AdminPost[] {
    const rows = this.db.prepare(`${postSelect} WHERE p.status!='deleted' ORDER BY json_extract(p.payload,'$.createdAt') DESC,p.id DESC`).all(null) as PostRow[]
    return rows.map(row => this.readPost(row))
  }
  listLikeCounts(): Record<string, number> {
    const rows = this.db.prepare('SELECT post_id,count(*) AS total FROM post_likes GROUP BY post_id').all() as { post_id: string; total: number }[]
    return Object.fromEntries(rows.map(row => [row.post_id, row.total]))
  }
  savePost(id: string | null, input: unknown): AdminPost {
    const change = postSchema.parse(input)
    return this.transaction(() => {
      if (!Object.hasOwn(this.listTopics(), change.topic)) throw new Error('请选择已有话题，或先添加新话题')
      const existing = id ? this.getPost(id) : null
      if (id && !existing) throw new Error('动态不存在')
      const key = id || randomUUID(), now = new Date().toISOString()
      for (const assetId of change.imageIds) {
        const asset = this.getAsset(assetId)
        if (!asset || !asset.image || (asset.postId && asset.postId !== key)) throw new Error('图片不存在或已用于另一条动态')
      }
      const post = { ...change, id: key, createdAt: existing?.createdAt ?? now, updatedAt: now, publishedAt: existing?.publishedAt || (change.status === 'published' ? now : '') }
      this.db.prepare('INSERT INTO posts VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,visibility=excluded.visibility,published_at=excluded.published_at,payload=excluded.payload').run(key, post.status, post.visibility, post.publishedAt, JSON.stringify(post))
      this.db.prepare('UPDATE post_assets SET post_id=NULL WHERE post_id=?').run(key)
      for (const assetId of change.imageIds) this.db.prepare('UPDATE post_assets SET post_id=? WHERE id=?').run(key, assetId)
      return this.getPost(key)!
    })
  }
  deletePost(id: string) {
    return this.transaction(() => {
      const deleted = this.db.prepare("UPDATE posts SET status='deleted' WHERE id=? AND status!='deleted'").run(id)
      if (!deleted.changes) throw new Error('动态不存在')
      this.db.prepare('DELETE FROM post_likes WHERE post_id=?').run(id)
      return { ok: true }
    })
  }
  private project(row: PostRow): PublicPost {
    const { id, title, body, bodyDoc, topic, topicLabel, images, publishedAt, updatedAt, viewCount, likeCount } = this.readPost(row)
    return { id, title, body, ...(bodyDoc ? { bodyDoc } : {}), topic, topicLabel, images, publishedAt, updatedAt, viewCount, likeCount, liked: Boolean(row.liked) }
  }
  publicPost(id: string, visitor?: string): PublicPost | null {
    const row = this.db.prepare(`${postSelect} WHERE p.id=? AND p.status='published' AND p.visibility='public'`)
      .get(visitor ? likeVisitor(visitor) : null, id) as PostRow | undefined
    return row ? this.project(row) : null
  }
  listPublicPosts(cursor?: string, limit = 10, visitor?: string): PostPage {
    const size = z.number().int().min(1).max(20).parse(limit)
    let date = '', id = ''
    if (cursor) {
      if (cursor.length > 250) throw new Error('分页参数无效')
      try { [date, id] = z.tuple([z.string().datetime(), z.string().uuid()]).parse(JSON.parse(Buffer.from(cursor, 'base64url').toString())) } catch { throw new Error('分页参数无效') }
    }
    const rows = this.db.prepare(`${postSelect} WHERE p.status='published' AND p.visibility='public'
      AND (?='' OR p.published_at<? OR (p.published_at=? AND p.id<?)) ORDER BY p.published_at DESC,p.id DESC LIMIT ?`)
      .all(visitor ? likeVisitor(visitor) : null, date, date, date, id, size + 1) as PostRow[]
    const items = rows.slice(0, size).map(row => this.project(row))
    const last = items.at(-1)
    return { items, nextCursor: rows.length > size && last ? Buffer.from(JSON.stringify([last.publishedAt, last.id])).toString('base64url') : null }
  }
  setPostLike(id: string, visitor: string, liked: boolean): PostLike | null {
    return this.transaction(() => {
      const available = this.db.prepare("SELECT 1 FROM posts WHERE id=? AND status='published' AND visibility='public'").get(id)
      if (!available) return null
      const key = likeVisitor(visitor)
      if (liked) this.db.prepare('INSERT OR IGNORE INTO post_likes(post_id,visitor_hash) VALUES(?,?)').run(id, key)
      else this.db.prepare('DELETE FROM post_likes WHERE post_id=? AND visitor_hash=?').run(id, key)
      const row = this.db.prepare('SELECT count(*) AS total FROM post_likes WHERE post_id=?').get(id) as { total: number }
      return { likeCount: row.total, liked }
    })
  }
  recordView(id: string, visitor: string, now = Date.now()) {
    return this.transaction(() => {
      const post = this.publicPost(id)
      if (!post) throw new Error('动态不存在')
      const key = createHash('sha256').update(visitor + ':' + id).digest('hex')
      this.db.prepare('DELETE FROM post_view_dedup WHERE expires_at<=?').run(now)
      const counted = Boolean(this.db.prepare('INSERT OR IGNORE INTO post_view_dedup VALUES(?,?)').run(key, now + 86400000).changes)
      if (counted) this.db.prepare('INSERT INTO post_view_totals VALUES(?,1) ON CONFLICT(post_id) DO UPDATE SET total=total+1').run(id)
      return { total: this.getPost(id)!.viewCount, counted }
    })
  }
}
