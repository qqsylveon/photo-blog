import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import exifr from 'exifr'
import { sanitizeExif } from './exif-policy'
import { photoHash } from './photo-identity'
import type { PhotoAsset } from '../../shared/types/admin'
import { MAX_PHOTO_BYTES, MAX_PHOTO_PIXELS, DISPLAY_WIDTHS } from '../../shared/media'

sharp.concurrency(1)
sharp.cache({ memory: 24, files: 10, items: 30 })
export const mediaRoot = () => resolve(process.env.JOURNAL_MEDIA_DIR || 'storage')
export async function processLocalPhoto(input: Buffer, id: string, filename: string, root = mediaRoot()): Promise<PhotoAsset> {
  if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('无效照片编号')
  if (!input.length || input.length > MAX_PHOTO_BYTES) throw new Error('每张照片最大40MB')
  const metadata = await sharp(input, { limitInputPixels: MAX_PHOTO_PIXELS, animated: false }).metadata()
  if (!['jpeg', 'png', 'webp'].includes(metadata.format ?? '') || !metadata.width || !metadata.height) throw new Error('仅支持JPEG、PNG和WebP静态照片')
  if ((metadata.pages ?? 1) > 1) throw new Error('请上传静态照片')
  await mkdir(join(root, 'private'), { recursive: true })
  await writeFile(join(root, 'private', `${id}.original`), input)
  await mkdir(join(root, 'public', id), { recursive: true })
  const variants: string[] = []
  for (const width of DISPLAY_WIDTHS) {
    const { data, info } = await sharp(input, { limitInputPixels: MAX_PHOTO_PIXELS }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 83 }).toBuffer({ resolveWithObject: true })
    await writeFile(join(root, 'public', id, `${width}.webp`), data)
    variants.push(`/media/${id}/${width}.webp ${info.width}w`)
  }
  const exif = await exifr.parse(input, { reviveValues: false, pick: ['Make', 'Model', 'LensModel', 'FocalLength', 'FNumber', 'ISO', 'ExposureTime', 'DateTimeOriginal', 'OffsetTimeOriginal', 'OffsetTime'] }).catch(() => null)
  const rotated = (metadata.orientation ?? 1) >= 5
  return { id, processingStatus: 'ready', contentHash: photoHash(input), originalKey: `${id}.original`, exif: sanitizeExif(exif ?? {}), image: { src: `/media/${id}/1280.webp`, srcset: [...new Map(variants.map(value => [value.split(' ').at(-1), value])).values()].join(', '), width: rotated ? metadata.height : metadata.width, height: rotated ? metadata.width : metadata.height, alt: filename.replace(/\.[^.]+$/, '').slice(0, 300) } }
}
