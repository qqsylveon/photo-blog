import type { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'
import { rollbackMedia } from '../server/media/media-rollback'
import { openExistingMediaDatabase } from '../server/media/media-database'
import { readMediaConfig } from '../server/media/oss-config'

const args = process.argv.slice(2)
if (args.some(value => !['--apply', '--dry-run'].includes(value)) || args.includes('--apply') && args.includes('--dry-run')) {
  console.error('用法：npm run media:rollback -- [--dry-run | --apply]'); process.exit(1)
}
let db: DatabaseSync | undefined
try {
  const apply = args.includes('--apply')
  if (apply && readMediaConfig().provider !== 'oss') throw new Error('回退期间须保留 OSS 配置，以便下载原图并清理旧 CDN 源文件')
  const directory = resolve(process.env.JOURNAL_DATA_DIR || 'data')
  db = await openExistingMediaDatabase(resolve(directory, 'journal.sqlite'), apply)
  const report = await rollbackMedia({ db, root: resolve(process.env.JOURNAL_MEDIA_DIR || 'storage'), apply, backupDirectory: resolve(directory, 'backups') })
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'dry-run', ...report }, null, 2))
  if (apply) console.log('回退完成。将 JOURNAL_MEDIA_PROVIDER 改为 local 后再启动网站；OSS 私有原图仍保留。')
} catch (error) {
  console.error(error instanceof Error ? error.message : '回退失败')
  console.error('回退未完成，请保持网站停止状态，修复后重新执行；不要恢复旧数据库覆盖新增内容。')
  process.exitCode = 1
} finally { db?.close() }
