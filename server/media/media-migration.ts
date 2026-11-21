import type { DatabaseSync } from 'node:sqlite'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { DISPLAY_WIDTHS } from '../../shared/media'
import type { AdminPhoto, PhotoAsset } from '../../shared/types/admin'
import type { ObjectStorage } from './object-storage'
import { assertMediaId, privateDerivativeKey, privateOriginalKey } from './media-keys'
import { uploadLocalAsset } from './cloud-media'
import { photoHash } from './photo-identity'
import { stageGalleryPublication } from './gallery-publication'
import { beginPublicationStaging, clearPublicationStaging, drainMediaCleanup } from './media-cleanup'
import { getObjectStorage } from './oss-client'
import { assertMediaSchema, createMediaBackup } from './media-database'

type Entry = { table: 'photos' | 'post_assets'; id: string; payload: string; asset: PhotoAsset & Partial<AdminPhoto> }
type MigrationOptions = { db: DatabaseSync; root: string; apply?: boolean; storage?: ObjectStorage; backupDirectory?: string }
export type MigrationReport = { planned: number; migrated: number; skipped: number; missing: number; failed: number; backupPath?: string; details: { id: string; kind: string; result: string }[] }

async function verifyStoredAsset(asset: PhotoAsset, storage: ObjectStorage, root: string) {
  const version = asset.cloud!.version
  if (photoHash(await storage.get('private', privateOriginalKey(asset.id, version))) !== version) throw new Error('原图校验失败')
  for (const width of DISPLAY_WIDTHS) {
    const expected = await readFile(join(root, 'public', asset.id, `${width}.webp`))
    const stored = await storage.get('private', privateDerivativeKey(asset.id, version, width))
    if (photoHash(stored) !== photoHash(expected)) throw new Error('展示图校验失败')
  }
}

export async function migrateMedia({ db, root, apply = false, storage, backupDirectory = join(root, '..', 'data', 'backups') }: MigrationOptions): Promise<MigrationReport> {
  assertMediaSchema(db)
  const report: MigrationReport = { planned: 0, migrated: 0, skipped: 0, missing: 0, failed: 0, details: [] }
  const entries: Entry[] = []
  for (const table of ['photos', 'post_assets'] as const) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)) continue
    const rows = db.prepare(`SELECT id,payload FROM ${table} ORDER BY rowid`).all() as { id: string; payload: string }[]
    for (const row of rows) {
      try {
        const asset = JSON.parse(row.payload) as Entry['asset']
        if (asset.id !== row.id) throw new Error('图片编号不一致')
        if (asset.cloud || asset.status === 'deleted' || asset.processingStatus !== 'ready' || !asset.image || asset.originalKey !== `${row.id}.original`) {
          report.skipped++; report.details.push({ id: row.id, kind: table, result: 'skipped: cloud, seed, deleted or unprocessed' }); continue
        }
        assertMediaId(row.id)
        const files = [join(root, 'private', `${row.id}.original`), ...DISPLAY_WIDTHS.map(width => join(root, 'public', row.id, `${width}.webp`))]
        const available = await Promise.all(files.map(path => stat(path).then(value => value.isFile()).catch(() => false)))
        if (!available.every(Boolean)) {
          report.missing++; report.details.push({ id: row.id, kind: table, result: 'missing local files; left unchanged' }); continue
        }
        entries.push({ ...row, table, asset }); report.planned++
      } catch { report.failed++; report.details.push({ id: row.id, kind: table, result: 'invalid record; left unchanged' }) }
    }
  }
  if (!apply) {
    report.details.push(...entries.map(entry => ({ id: entry.id, kind: entry.table, result: 'would migrate' })))
    return report
  }
  if (!entries.length) return report
  report.backupPath = await createMediaBackup(db, backupDirectory, 'oss')
  // This schema change and all cloud mutations occur strictly after the backup.
  db.exec('CREATE TABLE IF NOT EXISTS media_cleanup(object_key TEXT PRIMARY KEY)')
  const transport = storage || await getObjectStorage()
  for (const entry of entries) {
    let publication: string | undefined
    let release: (() => void) | undefined
    try {
      const uploaded = await uploadLocalAsset(entry.asset, transport, root)
      await verifyStoredAsset(uploaded, transport, root)
      if (entry.table === 'photos' && entry.asset.status === 'published') {
        publication = randomUUID()
        release = beginPublicationStaging(db, entry.id, publication)
        await stageGalleryPublication(uploaded, publication, transport)
        uploaded.cloud!.publication = publication
      }
      const next = { ...entry.asset, ...uploaded }
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = db.prepare(`UPDATE ${entry.table} SET payload=? WHERE id=? AND payload=?`).run(JSON.stringify(next), entry.id, entry.payload)
        if (result.changes !== 1) throw new Error('记录已变化，请停止网站后重试')
        if (publication) clearPublicationStaging(db, entry.id, publication)
        db.exec('COMMIT')
      } catch (error) { db.exec('ROLLBACK'); throw error }
      report.migrated++
      report.details.push({ id: entry.id, kind: entry.table, result: 'migrated and verified' })
    } catch {
      report.failed++
      report.details.push({ id: entry.id, kind: entry.table, result: 'upload, verification or record update failed; left unchanged' })
    } finally { release?.() }
  }
  await drainMediaCleanup(db, transport).catch(() => {})
  return report
}
