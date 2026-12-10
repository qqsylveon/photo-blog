import exifr from 'exifr'
import sharp, { type Metadata } from 'sharp'
import { MAX_PHOTO_BYTES, MAX_PHOTO_PIXELS, PHOTO_FORMATS } from '../../shared/media'
import { sanitizeExif } from './exif-policy'

const exifFields = ['Make', 'Model', 'LensModel', 'FocalLength', 'FNumber', 'ISO', 'ExposureTime', 'DateTimeOriginal', 'OffsetTimeOriginal', 'OffsetTime']
const exifHeader = Buffer.from('Exif\0\0')

export function isHeic(metadata: Metadata) {
  return metadata.format === 'heif' && metadata.compression === 'hevc'
}

export async function readPhotoMetadata(input: Buffer) {
  if (!input.length || input.length > MAX_PHOTO_BYTES) throw new Error('每张照片最大40MB')
  const metadata = await sharp(input, { limitInputPixels: MAX_PHOTO_PIXELS, animated: false }).metadata()
  if ((!['jpeg', 'png', 'webp'].includes(metadata.format ?? '') && !isHeic(metadata)) || !metadata.width || !metadata.height) {
    throw new Error(`仅支持 ${PHOTO_FORMATS} 静态照片`)
  }
  if ((metadata.pages ?? 1) > 1) throw new Error('请上传静态照片')
  if (metadata.width * metadata.height > MAX_PHOTO_PIXELS) throw new Error('每张照片最多5000万像素')
  return metadata
}

export async function extractPhotoExif(input: Buffer, metadata: Metadata) {
  const embedded = metadata.exif
  const parse = async (buffer: Buffer) => sanitizeExif(
    await exifr.parse(buffer, { reviveValues: false, gps: false, pick: exifFields }).catch(() => undefined) ?? {}
  )
  if (embedded?.length) {
    // Sharp locates the EXIF item in the image container. Exifr expects this block to start at its TIFF header.
    const tiff = embedded.subarray(0, exifHeader.length).equals(exifHeader) ? embedded.subarray(exifHeader.length) : embedded
    const exif = await parse(tiff)
    if (Object.keys(exif).length) return exif
  }
  return parse(input)
}
