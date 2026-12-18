import type { DatabaseSync } from 'node:sqlite'
import { DISPLAY_WIDTHS } from '../../shared/media'
import { publicDerivativeKey } from './media-keys'
import { getObjectStorage } from './oss-client'
import type { ObjectStorage } from './object-storage'

const activeKeys = new Set<string>()

export function beginPublicationStaging(db: DatabaseSync, id: string, publication: string) {
  const keys = DISPLAY_WIDTHS.map(width => publicDerivativeKey(id, publication, width))
  for (const key of keys) activeKeys.add(key)
  const release = () => { for (const key of keys) activeKeys.delete(key) }
  try { queuePublicationCleanup(db, id, publication) }
  catch (error) { release(); throw error }
  return release
}

// Call inside the transaction that makes the publication visible. On rollback,
// the intent remains in SQLite and a restarted worker can clean staged objects.
export function clearPublicationStaging(db: DatabaseSync, id: string, publication: string) {
  for (const width of DISPLAY_WIDTHS) db.prepare('DELETE FROM media_cleanup WHERE object_key=?').run(publicDerivativeKey(id, publication, width))
}

export function queuePublicationCleanup(db: DatabaseSync, id: string, publication: string) {
  const insert = db.prepare('INSERT OR IGNORE INTO media_cleanup(object_key) VALUES(?)')
  for (const width of DISPLAY_WIDTHS) insert.run(publicDerivativeKey(id, publication, width))
}

export async function drainMediaCleanup(db: DatabaseSync, storage?: ObjectStorage) {
  const rows = db.prepare('SELECT object_key FROM media_cleanup ORDER BY rowid LIMIT 100').all() as { object_key: string }[]
  if (!rows.length) return
  const transport = storage || await getObjectStorage()
  for (const { object_key: key } of rows) {
    if (activeKeys.has(key) || !db.prepare('SELECT 1 FROM media_cleanup WHERE object_key=?').get(key)) continue
    try {
      // Cleanup is deliberately restricted to generated gallery derivatives.
      if (!/^gallery\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(640|1280|1920)\.webp$/.test(key)) throw new Error('无效清理任务')
      await transport.delete('public', key)
      db.prepare('DELETE FROM media_cleanup WHERE object_key=?').run(key)
    } catch {
      // Rotate a failing item behind the others, including items outside this batch.
      db.prepare('UPDATE media_cleanup SET rowid=(SELECT coalesce(max(rowid),0)+1 FROM media_cleanup) WHERE object_key=?').run(key)
    }
  }
}
