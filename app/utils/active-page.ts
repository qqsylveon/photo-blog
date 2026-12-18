import { onActivated, onBeforeUnmount, onDeactivated, onMounted } from 'vue'

// Async Nuxt pages can finish mounting after KeepAlive's initial activation.
// Start once on either hook, then release listeners while the page is detached.
export function onPageActive(start: () => () => void) {
  let cleanup: (() => void) | undefined
  const activate = () => { cleanup ??= start() }
  const deactivate = () => {
    cleanup?.()
    cleanup = undefined
  }
  onMounted(activate)
  onActivated(activate)
  onDeactivated(deactivate)
  onBeforeUnmount(deactivate)
}
