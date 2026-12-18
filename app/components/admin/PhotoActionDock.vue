<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { onPageActive } from '~/utils/active-page'

const origin = ref<HTMLElement>()
const bar = ref<HTMLElement>()
const docked = ref(false)

onPageActive(() => {
  const home = origin.value!
  const tools = bar.value!
  const header = document.querySelector<HTMLElement>('.admin-header')!
  const desktop = window.matchMedia('(min-width: 901px)')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  let boundary = Infinity
  let target = false
  let motion: Animation | undefined
  let active = true

  // Move the same form, including its selection and focus. The placeholder
  // keeps the grid stationary and prevents scroll anchoring feedback.
  async function place(inHeader: boolean, animate: boolean) {
    const focus = document.activeElement
    const restore = focus instanceof HTMLElement && tools.contains(focus)
    if (inHeader) home.style.height = tools.getBoundingClientRect().height + 'px'
    docked.value = inHeader
    await nextTick()
    if (!active || target !== inHeader) return
    if (!inHeader) home.style.removeProperty('height')
    if (restore) focus.focus({ preventScroll: true })
    if (animate) {
      motion = tools.animate([
        { opacity: 0, transform: `translateY(${inHeader ? 16 : -16}px) scale(.975)` },
        { opacity: 1, transform: 'none' }
      ], { duration: 235, easing: 'cubic-bezier(.2,.75,.25,1)' })
    }
  }

  function update(animate: boolean) {
    // A short dead band prevents a wheel's rebound from toggling twice.
    const next = window.scrollY >= boundary - (target ? 12 : 0)
    if (target === next) return
    target = next
    if (docked.value === next) {
      // The scroll direction changed before the exit finished.
      if (animate && !reduced.matches) motion?.reverse()
      else motion?.cancel()
      return
    }
    motion?.cancel()
    if (!animate || reduced.matches || Math.abs(window.scrollY - boundary) > 110) {
      void place(next, animate && !reduced.matches)
      return
    }
    const exit = tools.animate([
      { opacity: 1, transform: 'none' },
      { opacity: 0, transform: `translateY(${next ? -10 : 10}px) scale(.98)` }
    ], { duration: 95, easing: 'ease-in', fill: 'forwards' })
    motion = exit
    exit.onfinish = () => {
      if (motion !== exit || !active || target !== next) return
      exit.cancel()
      void place(next, true)
    }
  }

  // Read layout only when dimensions change, never on every scroll frame.
  function measure() {
    boundary = desktop.matches
      ? window.scrollY + home.getBoundingClientRect().top - header.offsetHeight - 12
      : Infinity
    update(false)
  }
  const scroll = () => update(true)
  const resize = new ResizeObserver(measure)
  resize.observe(header)
  resize.observe(home.parentElement!)
  desktop.addEventListener('change', measure)
  window.addEventListener('scroll', scroll, { passive: true })
  measure()
  return () => {
    active = false
    resize.disconnect()
    desktop.removeEventListener('change', measure)
    window.removeEventListener('scroll', scroll)
    motion?.cancel()
    docked.value = false
    home.style.removeProperty('height')
  }
})
</script>

<template>
  <div ref="origin" class="library-dock">
    <Teleport to="#admin-photo-tools" :disabled="!docked">
      <div ref="bar" class="photo-action-bar"><slot /></div>
    </Teleport>
  </div>
</template>

<style scoped>
.library-dock { margin-bottom: 1rem; }
.photo-action-bar { width: 100%; min-width: 0; }
@media (max-width: 900px) {
  .library-dock { position: sticky; top: max(.5rem, env(safe-area-inset-top)); z-index: 20; }
}
</style>
