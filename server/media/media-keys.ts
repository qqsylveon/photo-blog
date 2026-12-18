import { DISPLAY_WIDTHS, type DisplayWidth } from '../../shared/media'

export function assertMediaId(id: string) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) throw new Error('无效图片编号')
}
function assertVersion(version: string) {
  if (!/^[a-f0-9]{64}$/.test(version)) throw new Error('无效图片版本')
}
function assertWidth(width: DisplayWidth) {
  if (!DISPLAY_WIDTHS.includes(width)) throw new Error('无效图片尺寸')
}
export function privateOriginalKey(id: string, version: string) {
  assertMediaId(id); assertVersion(version)
  return `originals/${id}/${version}.original`
}
export function privateDerivativeKey(id: string, version: string, width: DisplayWidth) {
  assertMediaId(id); assertVersion(version); assertWidth(width)
  return `derivatives/${id}/${version}/${width}.webp`
}
export function publicDerivativeKey(id: string, publication: string, width: DisplayWidth) {
  assertMediaId(id); assertMediaId(publication); assertWidth(width)
  return `gallery/${id}/${publication}/${width}.webp`
}
