import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { cleanupLocalAsset, processOssPhoto, processMediaPhoto, readOriginal, readDerivative } from '../../server/media/cloud-media'
import { JournalStore } from '../../server/db/journal-store'
import { privateOriginalKey, privateDerivativeKey } from '../../server/media/media-keys'
import { MemoryObjectStorage } from '../helpers/object-storage'

const roots: string[] = []
vi.mock('../../server/media/oss-client', () => ({ getObjectStorage: vi.fn(async () => { throw new Error('simulated role unavailable') }) }))
afterEach(async () => { vi.unstubAllEnvs(); for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'journal-oss-')); roots.push(root)
  const input = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#758577' } }).withExif({ IFD0: { Make: 'Test Camera' } }).jpeg().toBuffer()
  return { root, input, storage: new MemoryObjectStorage(), id: randomUUID() }
}
describe('backend Sharp processing and private OSS persistence', () => {
  it('retains a retryable local original even when ECS role initialization fails', async () => {
    const { root, input, id } = await setup()
    for (const [key, value] of Object.entries({ JOURNAL_MEDIA_PROVIDER: 'oss', JOURNAL_MEDIA_DIR: root, JOURNAL_OSS_PUBLIC_BUCKET: 'qqsylveon-photo-blog', JOURNAL_OSS_PRIVATE_BUCKET: 'qqsylveon-photo-blog-private', JOURNAL_CDN_BASE_URL: 'https://img.qqsylveon.love', JOURNAL_OSS_ROLE_NAME: 'PhotoBlogEcsRole' })) vi.stubEnv(key, value)
    await expect(processMediaPhoto(input, id, 'camera.jpg')).rejects.toThrow()
    expect((await readFile(join(root, 'private', `${id}.original`))).equals(input)).toBe(true)
  })
  it('stores exact original bytes and three stripped WebP derivatives, exposes only private preview routes', async () => {
    const { root, input, storage, id } = await setup()
    const asset = await processOssPhoto(input, id, 'camera.jpg', storage, root)
    expect(asset.cloud).toMatchObject({ provider: 'oss', version: asset.contentHash })
    expect(storage.objects.size).toBe(4)
    expect([...storage.objects.keys()].every(key => key.startsWith('private:'))).toBe(true)
    expect((await storage.get('private', privateOriginalKey(id, asset.cloud!.version))).equals(input)).toBe(true)
    const derivative = await storage.get('private', privateDerivativeKey(id, asset.cloud!.version, 1280))
    expect(await sharp(derivative).metadata()).toMatchObject({ format: 'webp', width: 900, height: 600 })
    expect((await sharp(derivative).metadata()).exif).toBeUndefined()
    expect(asset.image!.src).toBe(`/media/${id}/1280.webp`)
    expect(JSON.stringify(asset.image)).not.toMatch(/aliyuncs|original|img\.qqsylveon/)
    expect((await readOriginal(asset, storage, root)).equals(input)).toBe(true)
    expect((await readDerivative(asset, 1280, storage, root)).equals(derivative)).toBe(true)
    // The caller has not committed a database record yet; retry sources must remain.
    expect((await readFile(join(root, 'private', `${id}.original`))).equals(input)).toBe(true)
    expect((await stat(join(root, 'public', id))).isDirectory()).toBe(true)
    const store = new JournalStore(':memory:', false)
    try { store.createPhoto(asset); await cleanupLocalAsset(asset, root) } finally { store.db.close() }
    await expect(stat(join(root, 'private', `${id}.original`))).rejects.toThrow()
    expect((await readOriginal(asset, storage, root)).equals(input)).toBe(true)
  })
  it('preserves a retryable local original after partial cloud failure, and retry creates the same immutable keys', async () => {
    const { root, input, storage, id } = await setup()
    storage.failWriteAt = 3
    await expect(processOssPhoto(input, id, 'camera.jpg', storage, root)).rejects.toThrow()
    expect((await readFile(join(root, 'private', `${id}.original`))).equals(input)).toBe(true)
    storage.failWriteAt = Infinity
    const asset = await processOssPhoto(input, id, 'camera.jpg', storage, root)
    expect(storage.objects.size).toBe(4)
    expect(asset.processingStatus).toBe('ready')
  })
})
