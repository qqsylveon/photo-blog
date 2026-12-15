import { onScopeDispose, readonly, ref, type Ref } from 'vue'
import { defaultSiteCopy } from '#shared/notebook'
import type { AboutRideVariant } from '#shared/types/notebook'
import { aboutRideDurationMs, ABOUT_RIDE_SETTLE_MS } from '~/utils/route-motion-timing'

export type CurtainPhase = 'idle' | 'preparing' | 'covering' | 'covered' | 'revealing'

type CurtainRoute = { path: string }
type CurtainHook = (to: CurtainRoute, from: CurtainRoute, failure?: unknown) => void | Promise<void>

interface CurtainRouter {
  beforeEach: (hook: CurtainHook) => () => void
  afterEach: (hook: CurtainHook) => () => void
  onError: (hook: (error: unknown, to: CurtainRoute, from: CurtainRoute) => void) => () => void
}

interface RouteCurtainTiming {
  nextFrame: () => Promise<void>
  wait: (duration: number) => Promise<void>
  reducedMotion: () => boolean
  snapshot?: () => { html: string; scrollY: number }
}

const defaultTiming: RouteCurtainTiming = {
  nextFrame: () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  wait: duration => new Promise(resolve => setTimeout(resolve, duration)),
  reducedMotion: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  snapshot: () => {
    const shell = document.querySelector<HTMLElement>('.site-shell')
    if (!shell) return { html: '', scrollY: 0 }
    const clone = shell.cloneNode(false) as HTMLElement
    // A fixed overlay can be a different width from the document on mobile WebKit.
    // Lock the original measure before the next page changes the viewport gutters.
    const bounds = shell.getBoundingClientRect()
    clone.style.width = bounds.width + 'px'
    clone.style.minHeight = bounds.height + 'px'
    // The scene mirrors the live atmosphere separately. Keep it and the curtain out of the DOM copy.
    shell.querySelectorAll(':scope > :is(.site-header, .site-main, .site-footer)').forEach(element => {
      clone.append(element.cloneNode(true))
    })
    clone.querySelectorAll('canvas, script, iframe').forEach(element => element.remove())
    // The clone has no IDs or running animations. Freeze the quote at its
    // current breathing offset instead of snapping back to its resting pose.
    const title = shell.querySelector('#gallery-invitation-title')
    const titleCopy = clone.querySelector<HTMLElement>('#gallery-invitation-title')
    if (title && titleCopy) {
      const style = getComputedStyle(title)
      titleCopy.style.transform = style.transform
      titleCopy.style.opacity = style.opacity
    }
    clone.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'))
    // Preserve the decoded candidate. A fresh lazy srcset can paint an empty tile
    // while Safari picks a source again for the transition layer.
    const images = clone.querySelectorAll<HTMLImageElement>('.gallery-card img')
    shell.querySelectorAll<HTMLImageElement>(':scope > .site-main .gallery-card img').forEach((image, i) => {
      const copy = images[i]
      if (!copy || !image.complete || !image.naturalWidth || !image.currentSrc) return
      const rect = image.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight) return
      copy.removeAttribute('srcset')
      copy.src = image.currentSrc
      copy.loading = 'eager'
      copy.decoding = 'sync'
    })
    return { html: clone.outerHTML, scrollY: window.scrollY }
  }
}

export const isCurtainTarget = (path: string): boolean => path === '/gallery' || path === '/about'

export const createRouteCurtainController = (
  router: CurtainRouter,
  timing: RouteCurtainTiming = defaultTiming,
  preferredAboutRide: () => AboutRideVariant = () => defaultSiteCopy.aboutRideVariant
) => {
  const state = ref<CurtainPhase>('idle')
  const target = ref<'gallery' | 'about' | null>(null)
  const snapshot = ref({ html: '', scrollY: 0 })
  const aboutRide = ref(defaultSiteCopy.aboutRideVariant)
  const aboutRideKey = ref(0)
  let disposed = false
  let generation = 0, pendingRoute: CurtainRoute | undefined
  const reset = () => {
    generation++
    pendingRoute = undefined
    state.value = 'idle'
    target.value = null
    snapshot.value = { html: '', scrollY: 0 }
  }

  const removeBefore = router.beforeEach((to, from) => {
    if (disposed) return
    if (to.path === from.path) return
    reset()
    if (!isCurtainTarget(to.path) || from.path.startsWith('/admin') || timing.reducedMotion()) return
    pendingRoute = to
    target.value = to.path === '/gallery' ? 'gallery' : 'about'
    if (target.value === 'about') {
      aboutRide.value = preferredAboutRide()
      aboutRideKey.value++
    }
    snapshot.value = target.value === 'about' ? timing.snapshot?.() ?? { html: '', scrollY: 0 } : { html: '', scrollY: 0 }
    // Signature artwork accompanies navigation; it never adds an artificial route delay.
    state.value = 'covered'
  })

  const removeAfter = router.afterEach(async (to, from, failure) => {
    if (disposed) return
    if (failure && to.path === from.path) { reset(); return }
    if (to !== pendingRoute || to.path === from.path) return
    if (failure) { reset(); return }
    pendingRoute = undefined
    const current = generation
    const duration = target.value === 'gallery' ? 1100 : aboutRideDurationMs(aboutRide.value) + ABOUT_RIDE_SETTLE_MS
    await timing.nextFrame()
    if (disposed || current !== generation) return
    state.value = 'revealing'
    await timing.wait(duration)
    if (!disposed && current === generation) reset()
  })
  const removeError = router.onError((_error, to) => { if (!disposed && to === pendingRoute) reset() })

  return {
    phase: readonly(state) as Readonly<Ref<CurtainPhase>>,
    target: readonly(target),
    snapshot: readonly(snapshot),
    aboutRide: readonly(aboutRide),
    aboutRideKey: readonly(aboutRideKey),
    dispose: () => {
      disposed = true
      reset()
      removeBefore()
      removeAfter()
      removeError()
    }
  }
}

export const useRouteCurtain = (preferredAboutRide?: () => AboutRideVariant) => {
  const serverPhase = readonly(ref<CurtainPhase>('idle')) as Readonly<Ref<CurtainPhase>>
  if (import.meta.server) return {
    phase: serverPhase,
    target: readonly(ref<'gallery' | 'about' | null>(null)),
    snapshot: readonly(ref({ html: '', scrollY: 0 })),
    aboutRide: readonly(ref(defaultSiteCopy.aboutRideVariant)),
    aboutRideKey: readonly(ref(0))
  }

  const controller = createRouteCurtainController(useRouter() as unknown as CurtainRouter, defaultTiming, preferredAboutRide)
  onScopeDispose(controller.dispose)

  return controller
}
