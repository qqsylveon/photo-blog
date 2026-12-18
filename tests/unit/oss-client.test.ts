import { describe, expect, it, vi } from 'vitest'
import { readMediaConfig } from '../../server/media/oss-config'
import { createOssStorage } from '../../server/media/oss-client'
import type { OssMediaConfig } from '../../server/media/oss-config'

const state = vi.hoisted(() => ({ options: [] as any[], credentialConfig: null as any, calls: 0, objects: new Map<string, Buffer>(), fail: false }))
vi.mock('@alicloud/credentials', () => {
  class Config { constructor(value: any) { Object.assign(this, value); state.credentialConfig = value } }
  class Client { async getCredential() { state.calls++; return { accessKeyId: `test-${state.calls}`, accessKeySecret: 'synthetic-secret', securityToken: 'synthetic-token' } } }
  return { default: { default: Client }, Config }
})
vi.mock('ali-oss', () => ({ default: class {
  constructor(readonly options: any) { state.options.push(options) }
  async put(key: string, body: Buffer) { if (state.fail) throw new Error('synthetic-secret'); state.objects.set(`${this.options.bucket}:${key}`, Buffer.from(body)) }
  async get(key: string) { const content = state.objects.get(`${this.options.bucket}:${key}`); if (!content) throw { code: 'NoSuchKey' }; return { content } }
  async delete(key: string) { state.objects.delete(`${this.options.bucket}:${key}`) }
} }))

describe('role-based OSS transport', () => {
  it('uses IMDSv2, V4 signing and fresh temporary credentials, and sanitizes storage errors', async () => {
    const config = readMediaConfig({ JOURNAL_MEDIA_PROVIDER: 'oss', JOURNAL_OSS_PUBLIC_BUCKET: 'test-public', JOURNAL_OSS_PRIVATE_BUCKET: 'test-private', JOURNAL_CDN_BASE_URL: 'https://img.example.com', JOURNAL_OSS_ROLE_NAME: 'PhotoBlogEcsRole' }) as OssMediaConfig
    const storage = await createOssStorage(config)
    expect(state.credentialConfig).toMatchObject({ type: 'ecs_ram_role', roleName: 'PhotoBlogEcsRole', disableIMDSv1: true })
    expect(state.options).toHaveLength(2)
    expect(state.options[0]).toMatchObject({ authorizationV4: true, endpoint: 'https://oss-cn-hangzhou-internal.aliyuncs.com', refreshSTSTokenInterval: 0 })
    const first = state.options[0].accessKeyId
    expect((await state.options[0].refreshSTSToken()).accessKeyId).not.toBe(first)
    await storage.put('private', 'test', Buffer.from('photo'), 'image/webp', 'private, no-store')
    expect((await storage.get('private', 'test')).toString()).toBe('photo')
    await storage.delete('private', 'test')
    await expect(storage.get('private', 'test')).rejects.toThrow('图片不存在')
    state.fail = true
    await expect(storage.put('public', 'test', Buffer.from('photo'), 'image/webp', 'public')).rejects.toThrow('图片存储暂不可用')
  })
})
