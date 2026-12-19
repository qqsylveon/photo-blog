import { onPageActive } from '~/utils/active-page'

export const thumbnailLimit = 3

// Native lazy loading alone can start several screens of requests at once.
// Leave connections for foreground actions and retain loaded images on KeepAlive.
export function useThumbnailQueue(lookahead = 240) {
  const waiting = new Map<Element, { image: HTMLImageElement, src: string }>()
  const nearby = new Map<Element, number>()
  const running = new Set<HTMLImageElement>()
  let observer: IntersectionObserver | undefined
  let active = false

  function pump() {
    if (!active || document.hidden || !nearby.size || running.size >= thumbnailLimit) return
    // Prioritize the new viewport after jumps or direction changes. Only rank
    // pending, nearby images when a slot opens, never on each scroll frame.
    let candidates: Iterable<Element> = nearby.keys()
    if (observer && nearby.size > thumbnailLimit - running.size) {
      const center = window.scrollY + window.innerHeight / 2
      const distance = (target: Element) => Math.abs(nearby.get(target)! - center)
      candidates = Array.from(candidates).sort((a, b) => distance(a) - distance(b))
    }
    for (const target of candidates) {
      if (running.size >= thumbnailLimit) break
      const request = waiting.get(target)
      nearby.delete(target)
      if (!request) continue
      waiting.delete(target)
      observer?.unobserve(target)
      running.add(request.image)
      request.image.src = request.src
    }
  }

  function observe(target: Element) {
    if (observer) observer.observe(target)
    else nearby.set(target, 0)
  }

  onPageActive(() => {
    active = true
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(entries => {
        const top = window.scrollY
        for (const entry of entries) {
          if (entry.isIntersecting && waiting.has(entry.target)) {
            const rect = entry.boundingClientRect
            nearby.set(entry.target, top + rect.top + rect.height / 2)
          } else nearby.delete(entry.target)
        }
        pump()
      }, { rootMargin: `${lookahead}px 0px` })
    }
    for (const target of waiting.keys()) observe(target)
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
    // Offscreen descendants of a content-visibility card can have no box.
    // The card itself retains its position, even before its image is painted.
    const target = image.closest('[data-admin-photo-id]') ?? image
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
      waiting.set(target, { image, src })
      if (active) {
        observe(target)
        pump()
      }
    }
    return () => {
      waiting.delete(target)
      nearby.delete(target)
      observer?.unobserve(target)
      finish()
    }
  }
}
