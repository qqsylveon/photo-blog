import { randomUUID } from 'node:crypto'
import { readMediaConfig } from '../server/media/oss-config'
import { getObjectStorage } from '../server/media/oss-client'
import type { StorageScope } from '../server/media/object-storage'

try {
  const config = readMediaConfig()
  if (config.provider !== 'oss') throw new Error('请先配置 JOURNAL_MEDIA_PROVIDER=oss')
  const storage = await getObjectStorage()
  for (const scope of ['private', 'public'] as StorageScope[]) {
    const key = `checks/${randomUUID()}.txt`, body = Buffer.from('photo-blog-oss-check')
    try {
      await storage.put(scope, key, body, 'text/plain', 'private, no-store')
      if (!(await storage.get(scope, key)).equals(body)) throw new Error('文件回读校验失败')
      const bucket = scope === 'private' ? config.privateBucket : config.publicBucket
      const response = await fetch(`https://${bucket}.${config.region}.aliyuncs.com/${key}`, { signal: AbortSignal.timeout(15_000), redirect: 'error' })
      await response.body?.cancel()
      if (response.status !== 403) throw new Error('Bucket 的匿名访问未返回 403，请确认私有权限和公共访问设置')
      console.log(`${scope}: 上传、回读和匿名访问保护检查通过`)
    } finally { await storage.delete(scope, key) }
  }
  console.log('两个 Bucket 的角色访问及临时文件清理均通过。')
} catch (error) {
  console.error(error instanceof Error && !error.message.includes('credential') ? error.message : 'OSS 检查失败，请检查角色、地域和网络')
  process.exitCode = 1
}
