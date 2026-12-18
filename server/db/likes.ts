import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { LikeKind, LikeState } from '../../shared/types/like'

export const likeVisitor = (kind: LikeKind, visitor: string) =>
  createHash('sha256').update(kind + '-like:' + visitor).digest('hex')

// The caller checks publication and writes within the same transaction.
export function writeLike(db: DatabaseSync, kind: LikeKind, id: string, visitor: string, liked: boolean): LikeState {
  const [table, column] = kind === 'photo' ? ['photo_likes', 'photo_id'] : ['post_likes', 'post_id']
  const key = likeVisitor(kind, visitor)
  if (liked) db.prepare(`INSERT OR IGNORE INTO ${table}(${column},visitor_hash) VALUES(?,?)`).run(id, key)
  else db.prepare(`DELETE FROM ${table} WHERE ${column}=? AND visitor_hash=?`).run(id, key)
  const row = db.prepare(`SELECT count(*) AS total FROM ${table} WHERE ${column}=?`).get(id) as { total: number }
  return { likeCount: row.total, liked }
}
