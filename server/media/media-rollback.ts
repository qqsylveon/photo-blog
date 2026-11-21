import type { DatabaseSync } from 'node:sqlite'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { DISPLAY_WIDTHS } from '../../shared/media'
import type { PhotoAsset } from '../../shared/types/admin'
import { assertMediaId, privateOriginalKey, privateDerivativeKey, publicDerivativeKey } from './media-keys'
import { assertMediaSchema, createMediaBackup } from './media-database'
import { photoHash } from './photo-identity'
import { getObjectStorage } from './oss-client'
import { MediaNotFoundError, type ObjectStorage } from './object-storage'

type RollbackOptions = { db: DatabaseSync; root: string; apply?: boolean; storage?: ObjectStorage; backupDirectory?: string }
type Entry = { table: 'photos' | 'post_assets'; id: string; payload: string; asset: PhotoAsset }

async function saveVerifiedLocal(path: string, bytes: Buffer) {
  try {
    const existing = await readFile(path)
    if (!existing.equals(bytes)) throw new Error('本地存在不同版本的图片，请先备份并核对冲突文件')
  } catch (error) {
    if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'ENOENT') throw error
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, bytes, { flag: 'wx' })
  }
}

export async function rollbackMedia({ db, root, apply = false, storage, backupDirectory = join(root, '..', 'data', 'backups') }: RollbackOptions) {
  assertMediaSchema(db)
  const entries: Entry[] = [], keys = new Set<string>()
  for (const table of ['photos', 'post_assets'] as const) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) continue
    for (const row of db.prepare(`SELECT id,payload FROM ${table}`).all() as { id: string; payload: string }[]) {
      const asset = JSON.parse(row.payload) as PhotoAsset
      if (!asset.cloud) continue
      assertMediaId(row.id)
      if (asset.id !== row.id || asset.cloud.provider !== 'oss' || asset.originalKey !== `${row.id}.original`) throw new Error('云端图片记录不完整，请先核对数据库')
      privateOriginalKey(row.id, asset.cloud.version)
      entries.push({ ...row, table, asset })
      if (asset.cloud.publication) for (const width of DISPLAY_WIDTHS) keys.add(publicDerivativeKey(row.id, asset.cloud.publication, width))
    }
  }
  const hasQueue = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_cleanup'").get())
  if (hasQueue) for (const row of db.prepare('SELECT object_key FROM media_cleanup').all() as {object_key:string}[]) {
    if (!/^gallery\/[a-f0-9-]{36}\/[a-f0-9-]{36}\/(640|1280|1920)\.webp$/.test(row.object_key)) throw new Error('存在未知清理任务，请先核对数据库')
    keys.add(row.object_key)
  }
  const report: { planned: number; restored: number; publicObjects: number; backupPath?: string } = { planned: entries.length, restored: 0, publicObjects: keys.size }
  if (!apply || !entries.length && !keys.size) return report
  report.backupPath = await createMediaBackup(db, backupDirectory, 'local')
  const transport = storage || await getObjectStorage()
  // Restore all current media before deleting any origin object or switching any record.
  // This preserves new uploads/text/views instead of restoring a stale pre-migration DB.
  for (const { id, asset } of entries) {
    const version = asset.cloud!.version
    const original = await transport.get('private', privateOriginalKey(id, version))
    if (photoHash(original) !== version) throw new Error('原图回读校验失败，回退未完成')
    await saveVerifiedLocal(join(root, 'private', `${id}.original`), original)
    for (const width of DISPLAY_WIDTHS) {
      const bytes = await transport.get('private', privateDerivativeKey(id, version, width))
      await saveVerifiedLocal(join(root, 'public', id, `${width}.webp`), bytes)
    }
  }
  for (const key of keys) {
    await transport.delete('public', key)
    try {
      await transport.get('public', key)
      throw new Error('展示桶对象删除后仍可读取，回退未完成')
    } catch (error) { if (!(error instanceof MediaNotFoundError)) throw error }
  }
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const entry of entries) {
      const { cloud: _cloud, ...local } = entry.asset
      const changed = db.prepare(`UPDATE ${entry.table} SET payload=? WHERE id=? AND payload=?`).run(JSON.stringify(local), entry.id, entry.payload)
      if (changed.changes !== 1) throw new Error('数据库已变化，请停止网站后重试')
    }
    if (hasQueue) for (const key of keys) db.prepare('DELETE FROM media_cleanup WHERE object_key=?').run(key)
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
  report.restored = entries.length
  return report
}
