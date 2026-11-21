export type OssMediaConfig = { provider: 'oss'; publicBucket: string; privateBucket: string; region: string; endpoint: string; cdnBaseUrl: string; roleName: string }
export type MediaConfig = { provider: 'local' } | OssMediaConfig

export function readMediaConfig(env: Record<string, string | undefined> = process.env): MediaConfig {
  const provider = env.JOURNAL_MEDIA_PROVIDER || 'local'
  if (provider === 'local') return { provider }
  if (provider !== 'oss') throw new Error('JOURNAL_MEDIA_PROVIDER 必须为 local 或 oss')
  const publicBucket = env.JOURNAL_OSS_PUBLIC_BUCKET || '', privateBucket = env.JOURNAL_OSS_PRIVATE_BUCKET || ''
  const bucket = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/
  if (!bucket.test(publicBucket) || !bucket.test(privateBucket) || publicBucket === privateBucket) throw new Error('请配置两个不同的 OSS 展示和私有 Bucket')
  const region = env.JOURNAL_OSS_REGION || 'oss-cn-hangzhou'
  if (!/^oss-cn-[a-z0-9-]+$/.test(region)) throw new Error('OSS 地域配置不正确')
  const roleName = env.JOURNAL_OSS_ROLE_NAME || ''
  if (!/^[A-Za-z0-9.@_-]{1,64}$/.test(roleName)) throw new Error('请配置 ECS 实例角色名称')
  let url: URL
  try { url = new URL(env.JOURNAL_CDN_BASE_URL || '') } catch { throw new Error('请配置 HTTPS 图片 CDN 域名') }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('CDN 配置必须为不带路径和参数的 HTTPS 域名')
  const internal = env.JOURNAL_OSS_INTERNAL || 'true'
  if (!['true', 'false'].includes(internal)) throw new Error('JOURNAL_OSS_INTERNAL 必须为 true 或 false')
  return { provider, publicBucket, privateBucket, region, roleName, endpoint: `https://${region}${internal === 'true' ? '-internal' : ''}.aliyuncs.com`, cdnBaseUrl: url.origin }
}
