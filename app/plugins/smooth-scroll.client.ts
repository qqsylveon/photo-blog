import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { pageScrollLockKey, pageScrollTopKey } from '~/utils/page-scroll-lock'

export default defineNuxtPlugin(nuxtApp => {
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
  let lenis: Lenis | undefined
  let locked = false
  // Browser scrollbar drags don't always send pointer events to the document.
  // A native position outside Lenis's rounding tolerance takes precedence.
  const syncNativeScroll = () => {
    if (locked || lenis?.isScrolling !== 'smooth') return
    if (Math.abs(lenis.actualScroll - lenis.animatedScroll) <= 1) return
    lenis.stop()
    lenis.start()
  }
  const configure = () => {
    lenis?.destroy(); lenis = undefined
    const library = location.pathname === '/admin' || location.pathname === '/admin/'
    if (!preference.matches) lenis = new Lenis({
      autoRaf: true, wheelMultiplier: .7, smoothWheel: true, anchors: true,
      // Match the initial wheel speed, then come to rest in a finite time.
      // Exponential damping left isolated 1px jumps even a second later.
      ...(library ? { duration: .46, easing: (t: number) => t * (2 - t) } : { lerp: .065 }),
      allowNestedScroll: !library && location.pathname.startsWith('/admin'),
      prevent: node => {
        // Lenis already walks the event path. Only the upload queue can scroll
        // inside the library, so avoid computed style reads on every card.
        if (library) return node.matches('dialog, .photo-lightbox, .route-curtain') ||
          document.body.style.position === 'fixed' ||
          (node.classList.contains('admin-upload-list') && node.scrollHeight > node.clientHeight)
        const native = node.closest<HTMLElement>('[data-native-scroll]')
        return Boolean(node.closest('.photo-lightbox, .route-curtain, dialog')) ||
          document.body.style.position === 'fixed' || Boolean(native && getComputedStyle(native).overflowY === 'auto')
      }
    })
    if (locked) lenis?.stop()
  }
  nuxtApp.vueApp.provide(pageScrollLockKey, (value: boolean) => {
    locked = value
    if (locked) lenis?.stop()
    else lenis?.start()
  })
  nuxtApp.vueApp.provide(pageScrollTopKey, () => {
    if (locked) return
    if (lenis) lenis.scrollTo(0, { duration: .65 })
    else window.scrollTo({ top: 0, behavior: preference.matches ? 'instant' : 'smooth' })
  })
  configure()
  window.addEventListener('scroll', syncNativeScroll, { passive: true })
  preference.addEventListener('change', configure)
  nuxtApp.hook('page:finish', () => { configure(); lenis?.resize() })
  if (import.meta.hot) import.meta.hot.dispose(() => {
    window.removeEventListener('scroll', syncNativeScroll)
    preference.removeEventListener('change', configure)
    lenis?.destroy()
  })
})
