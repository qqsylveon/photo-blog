import type { OssMediaConfig } from './oss-config'
import { readMediaConfig } from './oss-config'
import { MediaNotFoundError, MediaStorageError, type ObjectStorage, type StorageScope } from './object-storage'

export async function createOssStorage(config: OssMediaConfig): Promise<ObjectStorage> {
  const [{ default: OSS }, credentialsModule] = await Promise.all([import('ali-oss'), import('@alicloud/credentials')])
  // Both packages are CommonJS; Node and the Nitro bundle can expose the default differently.
  const Credential = credentialsModule.default as unknown as { default?: typeof credentialsModule.default; Config: typeof credentialsModule.Config }
  const CredentialClient = Credential.default || credentialsModule.default
  const credential = new CredentialClient(new credentialsModule.Config({ type: 'ecs_ram_role', roleName: config.roleName, disableIMDSv1: true }))
  const tokens = async () => {
    const value = await credential.getCredential()
    if (!value.accessKeyId || !value.accessKeySecret || !value.securityToken) throw new MediaStorageError()
    return { accessKeyId: value.accessKeyId, accessKeySecret: value.accessKeySecret, stsToken: value.securityToken }
  }
  const initial = await tokens()
  const clients = {
    private: new OSS({ ...initial, region: config.region, endpoint: config.endpoint, bucket: config.privateBucket, authorizationV4: true, timeout: 120_000, refreshSTSTokenInterval: 0, refreshSTSToken: tokens }),
    public: new OSS({ ...initial, region: config.region, endpoint: config.endpoint, bucket: config.publicBucket, authorizationV4: true, timeout: 120_000, refreshSTSTokenInterval: 0, refreshSTSToken: tokens })
  }
  async function request<T>(scope: StorageScope, action: (client: typeof clients.private) => Promise<T>): Promise<T> {
    try { return await action(clients[scope]) }
    catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'NoSuchKey') throw new MediaNotFoundError()
      throw new MediaStorageError()
    }
  }
  return {
    async put(scope, key, body, contentType, cacheControl) { await request(scope, client => client.put(key, body, { headers: { 'Content-Type': contentType, 'Cache-Control': cacheControl } })) },
    async get(scope, key) { return request(scope, async client => Buffer.from((await client.get(key)).content)) },
    async delete(scope, key) { await request(scope, client => client.delete(key)) }
  }
}

let cached: { key: string; value: Promise<ObjectStorage> } | undefined
export async function getObjectStorage(): Promise<ObjectStorage> {
  const config = readMediaConfig()
  if (config.provider !== 'oss') throw new MediaStorageError()
  const key = JSON.stringify(config)
  if (!cached || cached.key !== key) {
    const value = createOssStorage(config).catch(() => { if (cached?.value === value) cached = undefined; throw new MediaStorageError() })
    cached = { key, value }
  }
  return cached.value
}
