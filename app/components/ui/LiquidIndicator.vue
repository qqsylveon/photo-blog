<script setup lang="ts">
import { ref, watch } from 'vue'
import { onPageActive } from '../../utils/active-page'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ index: number }>()
const lens = ref<HTMLElement>()
const tether = ref<HTMLElement>()
let place: ((animate: boolean) => void) | undefined
watch(() => props.index, () => place?.(true), { flush: 'post' })

onPageActive(() => {
  const glass = lens.value
  const tail = tether.value
  const rail = glass?.parentElement
  if (!glass || !rail || !tail) return () => {}

  let previous = -1
  let signature = ''
  let motion: Animation | undefined
  let recoil: Animation | undefined
  const choices = () => Array.from(rail.children).filter(n => n.matches('button,a'))
  const measure = (animate = false) => {
    const target = choices()[props.index]
    if (!target) {
      glass.hidden = true
      previous = -1
      signature = ''
      return
    }
    const rect = target.getBoundingClientRect()
    if (!rect.width) return
    const track = rail.getBoundingClientRect()
    const x = rect.left - track.left - rail.clientLeft + rail.scrollLeft
    const y = rect.top - track.top - rail.clientTop + rail.scrollTop
    const next = [props.index, x, y, rect.width, rect.height].join(':')
    if (signature === next) return
    signature = next

    // Read the current, possibly mid-flight lens before interrupting its motion.
    const old = glass.getBoundingClientRect()
    const move = animate && previous >= 0 && old.width > 0 && !!glass.animate
      && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const adjacent = Math.abs(previous - props.index) === 1 && Math.abs(old.top - rect.top) < 2
    previous = props.index
    motion?.cancel()
    recoil?.cancel()
    glass.hidden = false
    const end = `translate3d(${x}px,${y}px,0)`
    Object.assign(glass.style, { width: rect.width+'px', height: rect.height+'px', transform: end })
    glass.dataset.motion = move ? adjacent ? 'stretch' : 'direct' : 'still'

    if (rail.scrollWidth > rail.clientWidth && (rect.left < track.left || rect.right > track.right)) {
      rail.scrollTo({ left: x + (rect.width - rail.clientWidth) / 2, behavior: move ? 'smooth' : 'instant' })
    }
    if (!move) return

    const start = x + old.left - rect.left
    const deltaY = old.top - rect.top
    const delta = x + rect.width/2 - start - old.width/2
    const at = (progress: number, extra = 0, height = 1) => {
      const width = old.width + (rect.width - old.width) * progress + extra
      const left = start + (old.width - width)/2 + delta * progress
      return `translate3d(${left}px,${y + deltaY * (1 - progress)}px,0) scale(${width / rect.width},${height})`
    }
    if (!adjacent) {
      motion = glass.animate([{ transform: at(0) }, { transform: end }], { duration: 310, easing: 'cubic-bezier(.2,.8,.2,1)' })
      return
    }

    // The leading edge starts first. A narrowing neck releases as the lens
    // accelerates, then independently snaps back into the old selection.
    const pull = Math.min(32, Math.abs(delta) * .34)
    const direction = Math.sign(delta)
    const anchor = start + old.width/2 - direction * old.width * .22
    const stretch = (length: number, height: number) =>
      `translate3d(${anchor}px,${y}px,0) scale(${direction * length}, ${height})`
    tail.style.height = rect.height+'px'
    tail.style.width = Math.abs(delta)*.67+'px'
    recoil = tail.animate([
      { transform: stretch(.15,.72), opacity: 0 },
      { transform: stretch(.55,.76), opacity: 1, offset: .28 },
      { transform: stretch(1,.54), opacity: 1, offset: .68 },
      { transform: stretch(.2,.36), opacity: .66, offset: .84 },
      { transform: stretch(.02,.04), opacity: 0 },
    ], { duration: 324, easing: 'linear' })
    motion = glass.animate([
      { transform: at(0), easing: 'ease-in' },
      { transform: at(.16,pull,.94), offset: .24, easing: 'cubic-bezier(.44,0,.65,1)' },
      { transform: at(.64,pull*.77,.87), offset: .46, easing: 'cubic-bezier(.18,.72,.32,1)' },
      { transform: at(1.024,-2,1.035), offset: .76, easing: 'ease-in-out' },
      { transform: end }
    ], { duration: 485 })
  }
  place = measure
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null
  const observe = () => {
    observer?.disconnect()
    observer?.observe(rail)
    choices().forEach(choice => observer?.observe(choice))
    measure()
  }
  const contents = new MutationObserver(observe)
  contents.observe(rail, { childList: true })
  observe()
  return () => {
    place = undefined
    contents.disconnect()
    observer?.disconnect()
    motion?.cancel()
    recoil?.cancel()
  }
})
</script>

<template>
  <span ref="tether" class="liquid-tether" aria-hidden="true">
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" width="100%" height="100%">
      <path d="M0 20C0 3 14 0 27 7C52 22 71 16 100 1V39C71 24 52 18 27 33C14 40 0 37 0 20Z"/>
    </svg>
  </span>
  <span ref="lens" v-bind="$attrs" class="liquid-glass" aria-hidden="true" />
</template>

<style>
.liquid-tether, .liquid-glass {
  position:absolute; left:0; top:0; z-index:0; pointer-events:none;
  transform-origin:left center;
}
/* An idle SVG must not give the rail a scrollable intrinsic height. */
.liquid-tether svg { display:block; }
.liquid-tether { width:0; height:0; overflow:clip; opacity:0; fill:color-mix(in srgb, var(--color-elevated) 80%, transparent); stroke:var(--glass-edge); }
.liquid-glass {
  border-radius:999px;
  border:1px solid color-mix(in srgb,var(--color-text) 15%,var(--glass-edge));
  background:linear-gradient(155deg,rgba(255,255,255,.84),rgba(255,255,255,.15) 48%,rgba(255,255,255,.5)),color-mix(in srgb,var(--color-surface) 64%,transparent);
  box-shadow:inset 0 1px 1px #fff,inset 0 -2px 3px #36645219,0 2px 6px #18352c14;
}
.liquid-glass::after {
  content:""; position:absolute; inset:1px 12% 48%; border-radius:80%;
  background:linear-gradient(163deg,var(--glass-edge),transparent 56%);
}
:root[data-theme=dark] .liquid-glass {
  background:linear-gradient(145deg,#c8f1de42,#b8dec316 53%,#dcf2df29), #32473e9c;
  border-color:rgba(210,240,222,.42);
  box-shadow:inset 0 1px 1px #f1fff742,inset 0 -2px 3px #08171338,0 2px 5px #04100d26;
}
@media (prefers-reduced-transparency:reduce),(prefers-contrast:more) {
  .liquid-glass { background:var(--color-elevated); border-color:var(--color-muted); }
}
</style>
