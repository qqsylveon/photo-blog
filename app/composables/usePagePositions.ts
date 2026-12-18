import { inject, nextTick, onScopeDispose } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'
import { pageScrollLockKey } from '~/utils/page-scroll-lock'

function positionKey({ path, query }: RouteLocationNormalized) {
  return path === '/gallery' && typeof query.category === 'string' && query.category
    ? path + '?category=' + encodeURIComponent(query.category)
    : path
}

// On the first visit, keep the category bar in reach and show the first row.
function firstCategoryTop() {
  const marker = document.querySelector('#main-content .gallery-category-origin')
  const dock = document.querySelector('#main-content .gallery-category-dock')
  if (!marker || !dock) return window.scrollY
  const inset = Number.parseFloat(getComputedStyle(dock).top)
  return window.scrollY + Math.min(0, marker.getBoundingClientRect().bottom - inset)
}

// Keep the offsets for the lifetime of this layout only. In particular leaving
// the authenticated workspace discards its positions together with its pages.
export function usePagePositions() {
  if (import.meta.server) return
  const router = useRouter()
  const app = useNuxtApp()
  const setPageScrollLocked = inject(pageScrollLockKey)
  const positions = new Map<string, { top: number; panels: number[] }>()
  const panels = () => document.querySelectorAll<HTMLElement>('#main-content [data-native-scroll]')
  let destination: string | undefined

  // Stop the wheel animation before an async guard can let another frame run.
  // The old feed still has its full height at this point.
  const offStart = router.beforeEach((to, from) => {
    if ((from.path !== '/gallery' && !from.path.startsWith('/admin')) || positionKey(to) === positionKey(from)) return
    if (document.documentElement.classList.contains('lenis-smooth')) {
      setPageScrollLocked?.(true)
      setPageScrollLocked?.(false)
    }
  })

  const offRoute = router.afterEach(async (to, from, failure) => {
    const previous = positionKey(from)
    const next = positionKey(to)
    if (failure || previous === next) return
    if (from.meta.keepalive) {
      positions.set(previous, {
        top: window.scrollY,
        panels: Array.from(panels(), panel => panel.scrollTop)
      })
    }
    if (to.path === from.path) {
      // A category change reuses the page. Restore after Vue replaces the
      // grid, without waiting for a page:finish hook or another frame.
      destination = undefined
      const top = positions.get(next)?.top ?? firstCategoryTop()
      await nextTick()
      if (positionKey(router.currentRoute.value) !== next) return
      window.scrollTo({ top, behavior: 'instant' })
      return
    }
    destination = to.meta.keepalive ? next : undefined
  })

  const offFinish = app.hook('page:finish', async () => {
    // The layout switches between document scrolling and the desktop notebook
    // during this Vue update. Restore after layout, before the next paint.
    await nextTick()
    if (!destination || positionKey(router.currentRoute.value) !== destination) return
    const position = positions.get(destination)
    destination = undefined
    window.scrollTo({ top: position?.top ?? 0, behavior: 'instant' })
    panels().forEach((panel, i) => { panel.scrollTop = position?.panels[i] ?? 0 })
  })

  onScopeDispose(() => { offStart(); offRoute(); offFinish() })
}
