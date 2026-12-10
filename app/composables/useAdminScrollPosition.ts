import { onMounted, onScopeDispose, type Ref } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'

function changesAdminPage(to: RouteLocationNormalized, from: RouteLocationNormalized) {
  return to.meta.layout === 'admin' && from.meta.layout === 'admin' && to.path !== from.path
}

export function useAdminScrollPosition(main: Readonly<Ref<HTMLElement | null>>) {
  const router = useRouter()
  const nuxtApp = useNuxtApp()
  const positions = new Map<string, number>()
  let pending: { path: string; top: number } | undefined
  let observer: MutationObserver | undefined
  let dispose: (() => void) | undefined

  function clearRestoration() {
    observer?.disconnect()
    observer = undefined
    pending = undefined
  }

  onMounted(() => {
    const stopBefore = router.beforeEach((to, from) => {
      if (!changesAdminPage(to, from)) return
      if (pending?.path !== from.path) positions.set(from.path, window.scrollY)
      to.meta.scrollToTop = false
    })

    const stopAfter = router.afterEach((to, from, failure) => {
      if (failure || !changesAdminPage(to, from)) return
      clearRestoration()
      pending = { path: to.path, top: positions.get(to.path) ?? 0 }
    })

    const stopFinish = nuxtApp.hook('page:finish', () => {
      const content = main.value
      const visit = pending
      if (!content || !visit || visit.path !== router.currentRoute.value.path) return

      // Lazy lists can finish rendering after the route has mounted.
      const stillLoading = () => visit.top > 0 && Array.from(content.querySelectorAll('[data-skeleton]'))
        .some(skeleton => skeleton.getClientRects().length > 0)
      const restore = () => {
        if (pending !== visit || stillLoading()) return
        clearRestoration()
        window.scrollTo({ top: visit.top, behavior: 'instant' })
      }

      if (stillLoading() && !observer) {
        window.scrollTo({ top: 0, behavior: 'instant' })
        observer = new MutationObserver(restore)
        observer.observe(content, { childList: true, subtree: true })
      }
      restore()
    })

    const cancelOnScroll = () => {
      if (observer && window.scrollY > 0) clearRestoration()
    }
    window.addEventListener('scroll', cancelOnScroll, { passive: true })

    dispose = () => {
      stopBefore()
      stopAfter()
      stopFinish()
      clearRestoration()
      window.removeEventListener('scroll', cancelOnScroll)
    }
  })

  onScopeDispose(() => dispose?.())
}
