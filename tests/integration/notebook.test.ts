import { afterEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { NotebookStore } from '../../server/db/notebook-store'
import { defaultSiteCopy } from '../../shared/notebook'

const databases: DatabaseSync[] = []
const setup = () => { const db = new DatabaseSync(':memory:'); databases.push(db); return new NotebookStore(db) }
afterEach(() => databases.splice(0).forEach(db => db.close()))
const draft = { title: '', body: '一段日常', topic: 'life', imageIds: [], status: 'draft', visibility: 'public' }
const asset = (id: string) => ({ id, processingStatus: 'ready' as const, exif: {}, originalKey: id + '.original', image: { src: `/media/${id}/1280.webp`, srcset: '', width: 100, height: 100, alt: '配图' } })

describe('notebook copy and independent posts', () => {
  it('persists the selected author identity without accepting unsafe avatar sources', () => {
    const store = setup()
    const avatar = 'data:image/webp;base64,UklGRgAAAABXRUJQ'
    store.saveCopy({ authorName: '路上的人', authorAvatar: avatar })
    expect(new NotebookStore(store.db).getCopy()).toMatchObject({ authorName: '路上的人', authorAvatar: avatar })
    expect(() => store.saveCopy({ authorAvatar: 'javascript:alert(1)' })).toThrow()
    expect(() => store.saveCopy({ authorAvatar: 'data:image/svg+xml,<svg/>' })).toThrow()
  })
  it('persists custom topics, deduplicates labels and exposes their labels only with public posts', () => {
    const store = setup()
    const topic = store.addTopic({ label: '  路边观察  ' })
    expect(store.addTopic({ label: '路边观察' }).id).toBe(topic.id)
    expect(store.addTopic({ label: '生活片刻' }).id).toBe('life')
    expect(new NotebookStore(store.db).listTopics()[topic.id]).toBe('路边观察')
    const visible = store.savePost(null, { ...draft, topic: topic.id, status: 'published' })
    expect(store.publicPost(visible.id)).toMatchObject({ topic: topic.id, topicLabel: '路边观察' })
    expect(() => store.savePost(null, { ...draft, topic: 'unknown-topic' })).toThrow()
    expect(() => store.addTopic({ label: ' ' })).toThrow()
  })
  it('uses existing copy as defaults, persists edits, and rejects blank or unexpected fields', () => {
    const store = setup()
    expect(store.getCopy()).toEqual(defaultSiteCopy)
    expect(store.saveCopy({ homeQuote: '第一行\n第二行', authorName: '作者' }).homeQuote).toBe('第一行\n第二行')
    expect(new NotebookStore(store.db).getCopy().authorName).toBe('作者')
    expect(() => store.saveCopy({ homeQuote: '' })).toThrow()
    expect(() => store.saveCopy({ administrator: 'secret' })).toThrow()
  })
  it('defaults existing homepage copy to the original font size and persists an allowed scale', () => {
    const store = setup()
    store.db.prepare('INSERT INTO site_copy VALUES(1,?)').run(JSON.stringify({ homeQuote: '原有引言' }))

    expect(store.getCopy()).toMatchObject({ homeQuote: '原有引言', homeQuoteSize: 100 })
    store.saveCopy({ homeQuoteSize: 115 })
    expect(new NotebookStore(store.db).getCopy()).toMatchObject({ homeQuote: '原有引言', homeQuoteSize: 115 })
    for (const size of [79, 103, 125, '115']) {
      expect(() => store.saveCopy({ homeQuoteSize: size })).toThrow()
    }
    expect(store.getCopy().homeQuoteSize).toBe(115)
  })
  it('defaults missing ride settings to 1.3 seconds and preserves each saved choice', () => {
    const store = setup()
    store.db.prepare('INSERT INTO site_copy VALUES(1,?)').run(JSON.stringify({ aboutTitle: '我的介绍' }))

    expect(store.getCopy().aboutRideVariant).toBe('pelican-fast')
    for (const aboutRideVariant of ['pelican', 'cyclist', 'pelican-fast']) {
      store.saveCopy({ aboutRideVariant })
      expect(new NotebookStore(store.db).getCopy()).toMatchObject({ aboutTitle: '我的介绍', aboutRideVariant })
    }
    expect(() => store.saveCopy({ aboutRideVariant: 'unknown' })).toThrow()
  })
  it('exposes only published public posts and projects no private fields or original keys', () => {
    const store = setup()
    store.savePost(null, draft)
    const hidden = store.savePost(null, { ...draft, status: 'published', visibility: 'private', body: '仅我可见' })
    const visible = store.savePost(null, { ...draft, status: 'published', body: '大家能看见' })
    expect(store.listPublicPosts().items.map(post => post.id)).toEqual([visible.id])
    expect(store.publicPost(hidden.id)).toBeNull()
    expect(store.listAdminPosts()).toHaveLength(3)
    expect(store.listPublicPosts().items[0]).not.toHaveProperty('visibility')
    store.savePost(visible.id, { ...draft, status: 'published', visibility: 'private' })
    expect(store.publicPost(visible.id)).toBeNull()
  })
  it('enforces media association and revokes access when a post or image is removed', () => {
    const store = setup()
    store.addAsset(asset('11111111-1111-4111-8111-111111111111'))
    const id = '11111111-1111-4111-8111-111111111111'
    expect(store.isPublicAsset(id)).toBe(false)
    const post = store.savePost(null, { ...draft, imageIds: [id], status: 'published' })
    expect(store.isPublicAsset(id)).toBe(true)
    expect(JSON.stringify(store.publicPost(post.id))).not.toContain('originalKey')
    expect(() => store.savePost(null, { ...draft, imageIds: [id] })).toThrow()
    expect(() => store.savePost(post.id, { ...draft, imageIds: ['missing'] })).toThrow()
    expect(store.isPublicAsset(id)).toBe(true)
    store.savePost(post.id, { ...draft, status: 'published', imageIds: [], body: '改为纯文字' })
    expect(store.isPublicAsset(id)).toBe(false)
    store.savePost(post.id, { ...draft, status: 'published', imageIds: [id] })
    store.deletePost(post.id)
    expect(store.isPublicAsset(id)).toBe(false)
    expect(store.listPublicPosts().items).toEqual([])
  })
  it('paginates stably without repeating tied dates or including private posts', () => {
    const store = setup()
    for (let i = 0; i < 6; i++) store.savePost(null, { ...draft, status: 'published', body: String(i) })
    const first = store.listPublicPosts(undefined, 2)
    const second = store.listPublicPosts(first.nextCursor!, 2)
    const third = store.listPublicPosts(second.nextCursor!, 2)
    expect(new Set([...first.items, ...second.items, ...third.items].map(post => post.id)).size).toBe(6)
    expect(third.nextCursor).toBeNull()
    expect(() => store.listPublicPosts('not-a-valid-cursor')).toThrow()
  })
  it('counts one visible public visit per visitor/post/day and rejects nonpublic visits', () => {
    const store = setup()
    const post = store.savePost(null, { ...draft, status: 'published' })
    expect(store.recordView(post.id, 'visitor', 1000)).toEqual({ total: 1, counted: true })
    expect(store.recordView(post.id, 'visitor', 2000)).toEqual({ total: 1, counted: false })
    expect(store.recordView(post.id, 'another', 2000).total).toBe(2)
    expect(store.recordView(post.id, 'visitor', 86401001).total).toBe(3)
    store.savePost(post.id, { ...draft, status: 'published', visibility: 'private' })
    expect(() => store.recordView(post.id, 'stranger')).toThrow()
    expect(store.getPost(post.id)?.viewCount).toBe(3)
  })
  it('keeps one like per visitor and post across retries, edits and store restarts', () => {
    const store = setup()
    const published = { ...draft, status: 'published' }
    const first = store.savePost(null, published), other = store.savePost(null, published)
    expect(first.likeCount).toBe(0)
    const desktop = 'desktop-cookie', phone = 'phone-cookie'
    for (let i = 0; i < 3; i++) expect(store.setPostLike(first.id, desktop, true)).toEqual({ liked: true, likeCount: 1 })
    expect(store.setPostLike(first.id, phone, false)).toEqual({ liked: false, likeCount: 1 })
    expect(store.publicPost(first.id, phone)).toMatchObject({ liked: false, likeCount: 1 })
    expect(store.setPostLike(first.id, phone, true)).toEqual({ liked: true, likeCount: 2 })
    expect(store.savePost(first.id, { ...published, body: '更新文字' })).toMatchObject({ likeCount: 2, viewCount: 0 })
    expect(() => store.savePost(first.id, { ...published, likeCount: 50 })).toThrow()
    const reopened = new NotebookStore(store.db)
    const feed = reopened.listPublicPosts(undefined, 10, desktop)
    expect(feed.items.find(post => post.id === first.id)).toMatchObject({ liked: true, likeCount: 2 })
    expect(feed.items.find(post => post.id === other.id)).toMatchObject({ liked: false, likeCount: 0 })
    expect(JSON.stringify(feed)).not.toMatch(/cookie|visitor_hash/)
    expect(JSON.stringify(store.db.prepare('SELECT * FROM post_likes').all())).not.toContain('cookie')
    expect(reopened.publicPost(first.id, 'new-cookie')).toMatchObject({ liked: false, likeCount: 2 })
    for (let i = 0; i < 2; i++) expect(reopened.setPostLike(first.id, desktop, false)).toEqual({ liked: false, likeCount: 1 })
    expect(reopened.publicPost(first.id, phone)).toMatchObject({ liked: true, likeCount: 1 })
    expect(reopened.listAdminPosts().find(post => post.id === first.id)).toMatchObject({ likeCount: 1 })
    expect(reopened.listLikeCounts()).toEqual({ [first.id]: 1 })
  })
  it('rejects reactions on hidden posts, restores likes on republish and removes them on deletion', () => {
    const store = setup(), published = { ...draft, status: 'published' }
    const { id } = store.savePost(null, draft)
    expect(store.setPostLike(id, 'one', true)).toBeNull()
    store.savePost(id, published)
    store.setPostLike(id, 'one', true)
    store.savePost(id, { ...published, visibility: 'private' })
    expect(store.setPostLike(id, 'one', false)).toBeNull()
    expect(store.setPostLike(id, 'two', true)).toBeNull()
    store.savePost(id, published)
    expect(store.publicPost(id, 'one')).toMatchObject({ liked: true, likeCount: 1 })
    store.deletePost(id)
    expect(store.setPostLike(id, 'one', true)).toBeNull()
    expect(store.db.prepare('SELECT * FROM post_likes').all()).toHaveLength(0)
  })
  it('rejects empty content, excess images and bad visibility and does not rewrite photo tables', () => {
    const store = setup()
    expect(() => store.savePost(null, { ...draft, body: '' })).toThrow()
    expect(() => store.savePost(null, { ...draft, imageIds: Array(10).fill('a') })).toThrow()
    expect(() => store.savePost(null, { ...draft, visibility: 'friends' })).toThrow()
    expect(store.db.prepare("SELECT name FROM sqlite_master WHERE name='photos'").get()).toBeUndefined()
  })
  it('stores structured formatting and uses the original emoji in public and plain-text views', () => {
    const store = setup()
    const bodyDoc = {
      type: 'doc', content: [
        { type: 'heading', attrs: { level: 2 }, content: [
          { type: 'text', text: '春日骑行 🚴🏻‍♂️', marks: [{ type: 'bold' }] }
        ] },
        { type: 'paragraph', content: [{ type: 'text', text: '沿途见花 🌸' }, { type: 'hardBreak' }, { type: 'text', text: '带上相机 📷' }] }
      ]
    }
    const saved = store.savePost(null, { ...draft, body: '', bodyDoc, status: 'published' })
    const publicPost = new NotebookStore(store.db).publicPost(saved.id)
    expect(publicPost).toMatchObject({ body: '春日骑行 🚴🏻‍♂️\n沿途见花 🌸\n带上相机 📷', bodyDoc })
    expect(store.getPost(store.savePost(null, draft).id)).not.toHaveProperty('bodyDoc')
  })
  it('validates rich text document types, attributes, and total text length before saving', () => {
    const store = setup()
    const textNode = { type: 'text', text: 'a' }
    const content = (...nodes: unknown[]) => ({ type: 'doc', content: nodes })
    for (const bodyDoc of [
      content({ type: 'image', attrs: { src: 'https://example.invalid/image.png' } }),
      content({ type: 'paragraph', attrs: { class: 'outside-allowlist' }, content: [textNode] }),
      content({ type: 'paragraph', content: [{ ...textNode, marks: [{ type: 'link' }] }] }),
      content({ type: 'paragraph', content: [{ type: 'text', text: 'a'.repeat(5001) }, { type: 'text', text: '中'.repeat(5000) }] }),
      content({ type: 'paragraph', content: [{ type: 'text', text: '  ' }] })
    ]) {
      expect(() => store.savePost(null, { ...draft, bodyDoc })).toThrow()
    }
    expect(store.listAdminPosts()).toEqual([])
  })
})
