import { DISPLAY_WIDTHS } from '../../shared/media'
import type { PhotoAsset } from '../../shared/types/admin'
import { publicDerivativeKey } from './media-keys'
import { readMediaConfig } from './oss-config'

export function publicGalleryImage(asset: PhotoAsset) {
  if (!asset.image) throw new Error('图片尚未处理完成')
  if (!asset.cloud?.publication) return asset.image
  const config = readMediaConfig()
  if (config.provider !== 'oss') return asset.image
  const url = (width: typeof DISPLAY_WIDTHS[number]) => `${config.cdnBaseUrl}/${publicDerivativeKey(asset.id, asset.cloud!.publication!, width)}`
  return { ...asset.image, src: url(1280), srcset: [...new Map(DISPLAY_WIDTHS.map(width => { const actual = Math.min(width, asset.image!.width); return [actual, `${url(width)} ${actual}w`] })).values()].join(', ') }
}
