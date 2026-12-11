import { nextTick, onScopeDispose } from 'vue'

// Keep the offsets for the lifetime of this layout only. In particular leaving
// the authenticated workspace discards its positions together with its pages.
export function usePagePositions() {
  if (import.meta.server) return
  const router = useRouter()
  const app = useNuxtApp()
  const positions = new Map<string, { top: number; panels: number[] }>()
  const panels = () => document.querySelectorAll<HTMLElement>('#main-content [data-native-scroll]')
  let destination: string | undefined

  const offRoute = router.afterEach((to, from, failure) => {
    if (failure || to.path === from.path) return
    if (from.meta.keepalive) {
      positions.set(from.path, {
        top: window.scrollY,
        panels: Array.from(panels(), panel => panel.scrollTop)
      })
    }
    destination = to.meta.keepalive ? to.path : undefined
  })

  const offFinish = app.hook('page:finish', async () => {
    // The layout switches between document scrolling and the desktop notebook
    // during this Vue update. Restore after layout, before the next paint.
    await nextTick()
    if (!destination || router.currentRoute.value.path !== destination) return
    const position = positions.get(destination)
    destination = undefined
    window.scrollTo({ top: position?.top ?? 0, behavior: 'instant' })
    panels().forEach((panel, i) => { panel.scrollTop = position?.panels[i] ?? 0 })
  })

  onScopeDispose(() => { offRoute(); offFinish() })
}
