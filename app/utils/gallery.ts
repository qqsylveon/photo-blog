import type { GalleryPhoto } from '~/types/content'

export const galleryOrderKey = 'photo-journal:gallery-order-changed'

export function announceGalleryOrder() {
  // Only send an invalidation. The public tab fetches its own published list.
  try { localStorage.setItem(galleryOrderKey, String(Date.now())) }
  catch { /* Saving on the server works even if local storage is disabled. */ }
}

// Some cameras include the make at the start of the model as well.
export const cameraLabel = (camera?: string) => camera?.trim().replace(/^(\S+)\s+\1(?=\s|$)/i, '$1')

export const mergeGalleryItems = (current: GalleryPhoto[], incoming: GalleryPhoto[]): GalleryPhoto[] => {
  const seen = new Set(current.map(photo => photo.id))
  const appended = incoming.filter(photo => {
    if (seen.has(photo.id)) return false
    seen.add(photo.id)
    return true
  })
  return [...current, ...appended]
}

// Compute both responsive layouts from image dimensions so SSR and hydration agree.
// Heights are expressed in column widths. Only the choice of column estimates the
// gutter; CSS resolves each actual gutter and percentage against the current grid.
function columnLayout(count: number) {
  const columns = Array.from({ length: count }, (_, index) => ({ index, height: 0, gaps: 0 }))
  const bottom = (column: typeof columns[number]) => column.height + column.gaps * 0.04
  return (ratio: number) => {
    const column = columns.reduce((a, b) => bottom(a) <= bottom(b) ? a : b)
    const style = {
      [`--column-${count}`]: column.index + 1,
      [`--offset-${count}`]: `calc(${column.height * 100}% + ${column.gaps} * var(--gallery-gap))`
    }
    column.height += ratio
    column.gaps++
    return style
  }
}

export function galleryPositions(items: GalleryPhoto[]) {
  const two = columnLayout(2), three = columnLayout(3)
  return items.map(({ image }) => {
    const ratio = image.height / image.width
    return { ...two(ratio), ...three(ratio) }
  })
}

export const gridSrcset = (srcset: string): string => srcset
  .split(',')
  .map(candidate => candidate.trim())
  .filter(candidate => {
    const match = candidate.match(/\s(\d+)w$/)
    return !match || Number(match[1]) <= 1280
  })
  .join(', ')
