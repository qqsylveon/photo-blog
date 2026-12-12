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

function embeddedTiff(metadata: Metadata) {
  const embedded = metadata.exif
  if (!embedded?.length) return
  // Sharp locates the EXIF item in the image container. Exifr expects its TIFF header.
  return embedded.subarray(0, exifHeader.length).equals(exifHeader) ? embedded.subarray(exifHeader.length) : embedded
}

// Only explicit imports look up the administrative area. Do not retain GPS
// fields in EXIF, include them in a response, or send them to a map service.
export async function extractPhotoRegion(input: Buffer, metadata: Metadata) {
  const gps = await exifr.gps(embeddedTiff(metadata) ?? input).catch(() => undefined)
  if (!gps || !Number.isFinite(gps.latitude) || !Number.isFinite(gps.longitude)
    || Math.abs(gps.latitude) > 90 || Math.abs(gps.longitude) > 180) return
  const { reverse } = await import('@geotoolcn/core')
  const { locationName } = await import('../../app/assets/regions/china-regions')
  const region = reverse(gps.latitude, gps.longitude)
  for (const level of [region.district, region.city, region.province]) {
    if (!level) continue
    const name = locationName(level.code)
    if (name) return name
  }
}

export async function extractPhotoExif(input: Buffer, metadata: Metadata) {
  const tiff = embeddedTiff(metadata)
  const parse = async (buffer: Buffer) => sanitizeExif(
    await exifr.parse(buffer, { reviveValues: false, gps: false, pick: exifFields }).catch(() => undefined) ?? {}
  )
  if (tiff) {
    const exif = await parse(tiff)
    if (Object.keys(exif).length) return exif
  }
  return parse(input)
}
