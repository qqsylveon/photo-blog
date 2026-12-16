// A proxy switch can break existing requests without changing navigator.onLine.
// Retry nearby failures, then wait for a real signal before trying another round.
const delays = [650, 2000, 5000]

export function watchFailedImage(image: HTMLImageElement, attempt: number, retry: (restart: boolean) => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let nearby = typeof IntersectionObserver === 'undefined'
  let wasOutside = false

  function schedule(restart = false) {
    clearTimeout(timer)
    if (!nearby || document.hidden || navigator.onLine === false) return
    const delay = restart ? 0 : delays[attempt]
    if (delay === undefined) return
    timer = setTimeout(() => retry(restart), delay + Math.random() * 180)
  }

  const resume = () => schedule(true)
  const observer = nearby ? undefined : new IntersectionObserver(entries => {
    for (const entry of entries) {
      nearby = entry.isIntersecting
      if (!nearby) wasOutside = true
      schedule(wasOutside)
    }
  }, { rootMargin: '200px 0px' })
  observer?.observe(image)
  window.addEventListener('online', resume)
  window.addEventListener('focus', resume)
  document.addEventListener('visibilitychange', resume)
  schedule()
  return () => {
    clearTimeout(timer)
    observer?.disconnect()
    window.removeEventListener('online', resume)
    window.removeEventListener('focus', resume)
    document.removeEventListener('visibilitychange', resume)
  }
}
