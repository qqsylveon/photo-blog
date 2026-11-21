import { DatabaseSync } from 'node:sqlite'
import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

export function assertMediaSchema(db: DatabaseSync) {
  const columns = db.prepare('PRAGMA table_info(photos)').all() as { name: string }[]
  if (columns.some(column => column.name === 'story_id') || !['id', 'position', 'payload'].every(name => columns.some(column => column.name === name))) throw new Error('数据库不是当前照片模型，请确认数据目录，并先完成旧版数据库升级')
}

export async function openExistingMediaDatabase(path: string, writable: boolean) {
  if (!(await stat(path).catch(() => null))?.isFile()) throw new Error('数据库文件不存在，请确认 JOURNAL_DATA_DIR；不会自动创建空数据库')
  const db = new DatabaseSync(path, { readOnly: !writable })
  try { assertMediaSchema(db); return db } catch (error) { db.close(); throw error }
}

export async function createMediaBackup(db: DatabaseSync, directory: string, operation: 'oss' | 'local') {
  await mkdir(directory, { recursive: true })
  const path = join(directory, `journal-before-${operation}-${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID()}.sqlite`)
  db.prepare('VACUUM INTO ?').run(path)
  return path
}
