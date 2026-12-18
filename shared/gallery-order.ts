import { cameraTime } from './capture-time'

export const galleryOrders = ['newest', 'oldest', 'manual'] as const
export type GalleryOrder = typeof galleryOrders[number]
export const defaultGalleryOrder: GalleryOrder = 'newest'

type Capture = { capturedOn: string; exif: { capturedAt?: string } }

function captureKey(photo: Capture) {
  const raw = photo.exif?.capturedAt
  const local = cameraTime(raw)
  // A separately edited date wins. Legacy UTC uploads used the raw date
  // for capturedOn, which may be a day behind the displayed camera clock.
  const date = !photo.capturedOn || photo.capturedOn === raw?.slice(0, 10)
    ? local?.slice(0, 10) ?? photo.capturedOn
    : photo.capturedOn
  const clock = local?.match(/T(\d{2}:\d{2}(?::\d{2})?)/)?.[1] ?? '00:00'
  return date ? date + 'T' + (clock.length === 5 ? clock + ':00' : clock) : ''
}

export function orderGalleryPhotos<T extends Capture>(photos: T[], order: GalleryOrder = defaultGalleryOrder): T[] {
  if (order === 'manual') return photos
  // Both inputs arrive in saved position/id order. A stable sort preserves
  // that tie-breaker in either direction, including date-only photos.
  const direction = order === 'oldest' ? 1 : -1
  return photos.map(photo => ({ photo, key: captureKey(photo) }))
    .sort(({ key: a }, { key: b }) => {
      if (a === b) return 0
      if (!a || !b) return a ? -1 : 1
      return a < b ? -direction : direction
    })
    .map(entry => entry.photo)
}
