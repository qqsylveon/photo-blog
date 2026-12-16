import { onPageActive } from '~/utils/active-page'

export const thumbnailLimit = 3

// Native lazy loading alone can start several screens of requests at once.
// Leave connections for foreground actions and retain loaded images on KeepAlive.
export function useThumbnailQueue() {
  const waiting = new Map<HTMLImageElement, string>()
  const nearby = new Set<HTMLImageElement>()
  const running = new Set<HTMLImageElement>()
  let observer: IntersectionObserver | undefined
  let active = false

  function pump() {
    if (!active || document.hidden) return
    for (const image of nearby) {
      if (running.size >= thumbnailLimit) break
      const src = waiting.get(image)
      nearby.delete(image)
      if (!src) continue
      waiting.delete(image)
      observer?.unobserve(image)
      running.add(image)
      image.src = src
    }
  }

  function observe(image: HTMLImageElement) {
    if (observer) observer.observe(image)
    else nearby.add(image)
  }

  onPageActive(() => {
    active = true
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const image = entry.target as HTMLImageElement
          if (entry.isIntersecting && waiting.has(image)) nearby.add(image)
          else nearby.delete(image)
        }
        pump()
      }, { rootMargin: '240px 0px' })
    }
    waiting.forEach((_src, image) => observe(image))
    document.addEventListener('visibilitychange', pump)
    pump()
    return () => {
      active = false
      observer?.disconnect()
      nearby.clear()
      document.removeEventListener('visibilitychange', pump)
    }
  })

  return (image: HTMLImageElement, src: string) => {
    function finish(event?: Event) {
      if (event && !running.has(image)) return
      image.removeEventListener('load', finish)
      image.removeEventListener('error', finish)
      if (running.delete(image)) pump()
    }
    image.addEventListener('load', finish)
    image.addEventListener('error', finish)
    // The first thumbnails in the server HTML may be loading (or already
    // cached) before hydration. Count them without assigning their URLs again.
    if (image.hasAttribute('src')) {
      running.add(image)
      if (image.complete) finish()
    } else {
      waiting.set(image, src)
      if (active) {
        observe(image)
        pump()
      }
    }
    return () => {
      waiting.delete(image)
      nearby.delete(image)
      observer?.unobserve(image)
      finish()
    }
  }
}
