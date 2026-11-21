import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { DISPLAY_WIDTHS, type DisplayWidth } from '../../shared/media'
import type { PhotoAsset } from '../../shared/types/admin'
import { mediaRoot, processLocalPhoto } from './local-media-provider'
import { readMediaConfig } from './oss-config'
import { getObjectStorage } from './oss-client'
import type { ObjectStorage } from './object-storage'
import { assertMediaId, privateOriginalKey, privateDerivativeKey } from './media-keys'
import { photoHash } from './photo-identity'

export async function uploadLocalAsset(asset: PhotoAsset, storage: ObjectStorage, root = mediaRoot()): Promise<PhotoAsset> {
  assertMediaId(asset.id)
  if (asset.originalKey !== `${asset.id}.original` || !asset.image || asset.processingStatus !== 'ready') throw new Error('缺少可迁移的图片文件')
  const original = await readFile(join(root, 'private', asset.originalKey))
  const version = photoHash(original)
  if (asset.contentHash && version !== asset.contentHash) throw new Error('原始文件校验失败')
  const derivatives = await Promise.all(DISPLAY_WIDTHS.map(width => readFile(join(root, 'public', asset.id, `${width}.webp`))))
  await storage.put('private', privateOriginalKey(asset.id, version), original, 'application/octet-stream', 'private, no-store')
  for (const [index, width] of DISPLAY_WIDTHS.entries()) await storage.put('private', privateDerivativeKey(asset.id, version, width), derivatives[index]!, 'image/webp', 'private, no-store')
  return { ...asset, contentHash: version, cloud: { provider: 'oss', version } }
}

export async function cleanupLocalAsset(asset: PhotoAsset, root = mediaRoot()) {
  if (!asset.cloud) return
  assertMediaId(asset.id)
  const id = asset.id
  // These paths are generated from a validated ID and belong only to this upload.
  // A disk cleanup failure must not turn an already durable cloud upload into a failed record.
  await Promise.allSettled([rm(join(root, 'private', `${id}.original`), { force: true }), rm(join(root, 'public', id), { recursive: true, force: true })])
}

export async function processOssPhoto(input: Buffer, id: string, filename: string, storage: ObjectStorage, root = mediaRoot()) {
  return uploadLocalAsset(await processLocalPhoto(input, id, filename, root), storage, root)
}

export async function processMediaPhoto(input: Buffer, id: string, filename: string) {
  const config = readMediaConfig()
  const local = await processLocalPhoto(input, id, filename)
  return config.provider === 'oss' ? uploadLocalAsset(local, await getObjectStorage()) : local
}

export async function readOriginal(asset: PhotoAsset, storage?: ObjectStorage, root = mediaRoot()): Promise<Buffer> {
  assertMediaId(asset.id)
  if (asset.cloud) return (storage || await getObjectStorage()).get('private', privateOriginalKey(asset.id, asset.cloud.version))
  if (asset.originalKey !== `${asset.id}.original`) throw new Error('没有可重试的原始文件，请重新选择照片')
  return readFile(join(root, 'private', asset.originalKey))
}

export async function readDerivative(asset: PhotoAsset, width: DisplayWidth, storage?: ObjectStorage, root = mediaRoot()): Promise<Buffer> {
  assertMediaId(asset.id)
  if (!DISPLAY_WIDTHS.includes(width)) throw new Error('无效图片尺寸')
  return asset.cloud
    ? (storage || await getObjectStorage()).get('private', privateDerivativeKey(asset.id, asset.cloud.version, width))
    : readFile(join(root, 'public', asset.id, `${width}.webp`))
}
