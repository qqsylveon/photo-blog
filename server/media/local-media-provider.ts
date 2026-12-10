import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { decodeHeic } from './heic-decoder'
import { extractPhotoExif, isHeic, readPhotoMetadata } from './photo-source'
import { photoHash } from './photo-identity'
import type { PhotoAsset } from '../../shared/types/admin'
import { MAX_PHOTO_PIXELS, DISPLAY_WIDTHS } from '../../shared/media'

sharp.concurrency(1)
sharp.cache({ memory: 24, files: 10, items: 30 })
export const mediaRoot = () => resolve(process.env.JOURNAL_MEDIA_DIR || 'storage')
export async function processLocalPhoto(input: Buffer, id: string, filename: string, root = mediaRoot()): Promise<PhotoAsset> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('无效照片编号')
  const metadata = await readPhotoMetadata(input)
  const exif = await extractPhotoExif(input, metadata)
  await mkdir(join(root, 'private'), { recursive: true })
  await writeFile(join(root, 'private', `${id}.original`), input)
  const decoded = isHeic(metadata) ? await decodeHeic(input) : undefined
  const source = decoded
    ? sharp(decoded.data, { raw: { width: decoded.width, height: decoded.height, channels: 4 }, limitInputPixels: MAX_PHOTO_PIXELS })
    : sharp(input, { limitInputPixels: MAX_PHOTO_PIXELS }).rotate()
  await mkdir(join(root, 'public', id), { recursive: true })
  const variants: string[] = []
  for (const width of DISPLAY_WIDTHS) {
    const { data, info } = await source.clone().resize({ width, withoutEnlargement: true }).webp({ quality: 83 }).toBuffer({ resolveWithObject: true })
    await writeFile(join(root, 'public', id, `${width}.webp`), data)
    variants.push(`/media/${id}/${width}.webp ${info.width}w`)
  }
  const { width, height } = decoded ?? metadata.autoOrient
  return { id, processingStatus: 'ready', contentHash: photoHash(input), originalKey: `${id}.original`, exif, image: { src: `/media/${id}/1280.webp`, srcset: [...new Map(variants.map(value => [value.split(' ').at(-1), value])).values()].join(', '), width, height, alt: filename.replace(/\.[^.]+$/, '').slice(0, 300) } }
}
