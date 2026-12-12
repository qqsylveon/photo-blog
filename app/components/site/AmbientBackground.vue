<script setup lang="ts">
import { createAmbientLoop } from '~/utils/ambient-loop'
import { createAmbientRenderer } from '~/utils/ambient-renderer'
import { AMBIENT_READY } from '~/utils/home-entry'
const { enabled } = useAmbientPreference()
const canvas = ref<HTMLCanvasElement | null>(null), running = ref(false), presented = ref(false), scene = ref<'night' | 'pond'>('pond')
let cleanup = () => {}
onMounted(() => {
  const markReady = () => {
    if (!canvas.value || canvas.value.dataset.ambientReady === 'true') return
    canvas.value.dataset.ambientReady = 'true'
    window.dispatchEvent(new Event(AMBIENT_READY))
  }
  if (!canvas.value?.getContext('2d')) { markReady(); return }
  const renderer = createAmbientRenderer(canvas.value), loop = createAmbientLoop(renderer.draw)
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const sync = () => {
    const nextScene = document.documentElement.dataset.theme === 'dark' ? 'night' : 'pond'
    const changed = scene.value !== nextScene
    scene.value = nextScene
    if (changed) renderer.setTheme(nextScene)
    const blocked = Boolean(document.querySelector('.photo-lightbox, dialog[open]'))
    const show = enabled.value && !motion.matches
    const animate = show && !document.hidden && !blocked
    // Suspending the loop must not undo the handoff from the SSR primer.
    // Repaint at the current scene time before the first visible frame.
    if (show && (!presented.value || changed || (animate && !running.value))) {
      renderer.resize()
      renderer.draw(performance.now())
      presented.value = true
    }
    if (animate !== running.value) animate ? loop.start() : loop.stop()
    running.value = animate
    markReady()
  }
  const themeObserver = new MutationObserver(sync), overlayObserver = new MutationObserver(sync)
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  overlayObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'data-state'] })
  const stopWatch = watch(enabled, sync)
  const resize = () => {
    if (!running.value || document.hidden) return
    renderer.resize()
    // Resizing clears the bitmap; repaint before yielding to the scheduled loop.
    renderer.draw(performance.now())
  }
  const pointer = (event: PointerEvent) => {
    if (!running.value) return
    if (scene.value === 'night' && (event.type !== 'pointermove' || event.pointerType !== 'mouse' || !event.isPrimary)) return
    renderer.interact(event.clientX, event.clientY, performance.now(), event.type === 'pointerdown')
  }
  // A completed click avoids flashes while dragging or scrolling on touch screens.
  const glint = (event: MouseEvent) => {
    if (!running.value || scene.value !== 'night' || event.defaultPrevented || event.button !== 0 || !event.detail) return
    if (!(event.target instanceof Element) || event.target.closest(
      'a, button, input, textarea, select, label, summary, [contenteditable], [role="button"], [role="link"], dialog, .photo-lightbox, .route-curtain, img, video, article, p, h1, h2, h3, h4, h5, h6'
    )) return
    renderer.interact(event.clientX, event.clientY, performance.now(), true)
  }
  window.addEventListener('pointermove', pointer, { passive: true }); window.addEventListener('pointerdown', pointer, { passive: true })
  window.addEventListener('click', glint, { passive: true })
  window.addEventListener('resize', resize); document.addEventListener('visibilitychange', sync); motion.addEventListener('change', sync)
  sync()
  cleanup = () => {
    loop.dispose(); themeObserver.disconnect(); overlayObserver.disconnect(); stopWatch()
    window.removeEventListener('pointermove', pointer); window.removeEventListener('pointerdown', pointer)
    window.removeEventListener('click', glint); window.removeEventListener('resize', resize)
    document.removeEventListener('visibilitychange', sync); motion.removeEventListener('change', sync)
  }
})
onBeforeUnmount(() => cleanup())
</script>
<template>
  <SiteAmbientPrimer :ready="presented" :enabled="enabled" />
  <canvas ref="canvas" class="ambient-background" data-ambient-background :data-enabled="enabled" :data-running="running" :data-presented="presented" :data-scene="scene" aria-hidden="true"></canvas>
</template>
<style scoped>
.ambient-background { opacity:0; }
.ambient-background[data-enabled="false"] { visibility:hidden; }
.ambient-background[data-presented="true"] { animation:ambient-arrive 900ms cubic-bezier(.22,.61,.36,1) both; }
@keyframes ambient-arrive { from { opacity:0; } to { opacity:.85; } }
@media(prefers-reduced-motion:reduce) { .ambient-background { animation:none !important; opacity:0; } }
</style>
