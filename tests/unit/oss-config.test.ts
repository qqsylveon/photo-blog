import { describe, expect, it } from 'vitest'
import { readMediaConfig } from '../../server/media/oss-config'
import { privateDerivativeKey, publicDerivativeKey } from '../../server/media/media-keys'

const env = { JOURNAL_MEDIA_PROVIDER: 'oss', JOURNAL_OSS_PUBLIC_BUCKET: 'qqsylveon-photo-blog', JOURNAL_OSS_PRIVATE_BUCKET: 'qqsylveon-photo-blog-private', JOURNAL_CDN_BASE_URL: 'https://img.qqsylveon.love/', JOURNAL_OSS_ROLE_NAME: 'PhotoBlogEcsRole' }
describe('OSS configuration and bounded keys', () => {
  it('keeps development local and fails closed for incomplete or unsafe cloud configuration', () => {
    expect(readMediaConfig({})).toEqual({ provider: 'local' })
    expect(() => readMediaConfig({ JOURNAL_MEDIA_PROVIDER: 'unknown' })).toThrow()
    expect(() => readMediaConfig({ JOURNAL_MEDIA_PROVIDER: 'oss' })).toThrow()
    expect(() => readMediaConfig({ ...env, JOURNAL_OSS_PRIVATE_BUCKET: env.JOURNAL_OSS_PUBLIC_BUCKET })).toThrow()
    for (const value of ['http://img.example.com', 'https://user:password@img.example.com', 'https://img.example.com/a', 'https://img.example.com/?secret=1']) {
      expect(() => readMediaConfig({ ...env, JOURNAL_CDN_BASE_URL: value })).toThrow()
    }
  })
  it('uses the Hangzhou internal HTTPS endpoint and explicit ECS role without accepting access keys', () => {
    expect(readMediaConfig(env)).toMatchObject({ provider: 'oss', region: 'oss-cn-hangzhou', endpoint: 'https://oss-cn-hangzhou-internal.aliyuncs.com', cdnBaseUrl: 'https://img.qqsylveon.love', roleName: 'PhotoBlogEcsRole' })
    expect(readMediaConfig({ ...env, JOURNAL_OSS_INTERNAL: 'false' })).toMatchObject({ endpoint: 'https://oss-cn-hangzhou.aliyuncs.com' })
  })
  it('rejects traversal, unrecognized widths and forged publication keys', () => {
    const id = '11111111-1111-4111-8111-111111111111', version = 'a'.repeat(64)
    expect(privateDerivativeKey(id, version, 640)).toBe(`derivatives/${id}/${version}/640.webp`)
    expect(publicDerivativeKey(id, id, 1920)).toBe(`gallery/${id}/${id}/1920.webp`)
    expect(() => privateDerivativeKey('../secret', version, 640)).toThrow()
    expect(() => privateDerivativeKey(id, '../secret', 640)).toThrow()
    expect(() => privateDerivativeKey(id, version, 123 as 640)).toThrow()
    expect(() => publicDerivativeKey(id, '../secret', 640)).toThrow()
  })
})
