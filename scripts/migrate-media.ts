import type { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'
import { migrateMedia } from '../server/media/media-migration'
import { readMediaConfig } from '../server/media/oss-config'
import { openExistingMediaDatabase } from '../server/media/media-database'

const args = process.argv.slice(2)
if (args.some(value => !['--apply', '--dry-run'].includes(value)) || args.includes('--apply') && args.includes('--dry-run')) {
  console.error('用法：npm run media:migrate -- [--dry-run | --apply]'); process.exit(1)
}
let db: DatabaseSync | undefined
try {
  const apply = args.includes('--apply')
  if (apply && readMediaConfig().provider !== 'oss') throw new Error('请先配置 JOURNAL_MEDIA_PROVIDER=oss 和两个 Bucket')
  const directory = resolve(process.env.JOURNAL_DATA_DIR || 'data')
  db = await openExistingMediaDatabase(resolve(directory, 'journal.sqlite'), apply)
  const report = await migrateMedia({ db, root: resolve(process.env.JOURNAL_MEDIA_DIR || 'storage'), apply, backupDirectory: resolve(directory, 'backups') })
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', ...report }, null, 2))
  if (report.failed || report.missing) process.exitCode = 1
} catch (error) {
  console.error(error instanceof Error && !error.message.includes('credential') ? error.message : '迁移失败，请检查配置和角色权限')
  process.exitCode = 1
} finally { db?.close() }
