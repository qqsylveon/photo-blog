<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type ObjectDirective } from 'vue'
import { usePhotoFrames } from '~/composables/usePhotoFrames'
import type { GalleryPhoto } from '~/types/content'

const props = defineProps<{ photo: GalleryPhoto }>()
const emit = defineEmits<{ load: [event: Event]; previous: []; next: [] }>()
const frame = ref<HTMLElement | null>(null)
const { frames, selected, visible, loaded, failed } = usePhotoFrames(() => props.photo, frame, event => emit('load', event))
const zoom = ref(1)
const showZoomHint = ref(true)
const x = ref(0), y = ref(0)
const dragging = ref(false)
const transform = computed(() => `translate3d(${x.value}px,${y.value}px,0) scale(${zoom.value})`)
const maximum = 2
const doubleClickZoom = 1.5
let pointer: { id: number; startX: number; startY: number; left: number; top: number } | undefined
let observer: ResizeObserver | undefined

function panTo(left: number, top: number) {
  const image = selected.value.element
  if (!frame.value || !image) return
  const limit = (offset: number, size: number, viewport: number) => {
    const edge = Math.max(0, (size * zoom.value - viewport) / 2)
    return Math.max(-edge, Math.min(edge, offset))
  }
  x.value = limit(left, image.offsetWidth, frame.value.clientWidth)
  y.value = limit(top, image.offsetHeight, frame.value.clientHeight)
}

function zoomTo(value: number, event?: MouseEvent) {
  const bounds = frame.value?.getBoundingClientRect()
  const next = Math.max(1, Math.min(maximum, value))
  if (!bounds || next === zoom.value) return
  // Keep the point under the cursor still unless the photo reaches an edge.
  const dx = event ? event.clientX - bounds.left - bounds.width / 2 : 0
  const dy = event ? event.clientY - bounds.top - bounds.height / 2 : 0
  const ratio = next / zoom.value
  zoom.value = next
  panTo(dx + (x.value - dx) * ratio, dy + (y.value - dy) * ratio)
}

function wheel(event: WheelEvent) {
  if (event.ctrlKey || !event.deltaY) return
  event.preventDefault()
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1
  // Four typical 100px notches reach 150%, eight reach 200%.
  zoomTo(zoom.value - event.deltaY * unit / 800, event)
}

function press(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || (zoom.value === 1 && event.pointerType === 'mouse')) return
  pointer = { id: event.pointerId, startX: event.clientX, startY: event.clientY, left: x.value, top: y.value }
  frame.value?.setPointerCapture(event.pointerId)
}

function move(event: PointerEvent) {
  if (pointer?.id !== event.pointerId || zoom.value === 1) return
  dragging.value = true
  panTo(pointer.left + event.clientX - pointer.startX, pointer.top + event.clientY - pointer.startY)
}

function release(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  const dx = event.clientX - pointer.startX, dy = event.clientY - pointer.startY
  if (event.type === 'pointerup' && zoom.value === 1 && !dragging.value &&
      Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    if (dx < 0) emit('next')
    else emit('previous')
  }
  pointer = undefined
  dragging.value = false
}

// Copy only when a preview is needed. Drawing an existing card or filmstrip
// image also works for cross-origin and non-cacheable media without a refetch.
const vPreview: ObjectDirective<HTMLCanvasElement, HTMLImageElement> = {
  mounted(canvas, { value: source }) {
    const scale = Math.min(1, 1280 / Math.max(source.naturalWidth, source.naturalHeight))
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale))
    canvas.getContext('2d')?.drawImage(source, 0, 0, canvas.width, canvas.height)
  }
}

watch(selected, (_, previous) => {
  previous.transform = transform.value
  // Don't flash the introductory hint again on every completed download.
  if (previous.state === 'ready') showZoomHint.value = false
  pointer = undefined
  dragging.value = false
  zoom.value = 1
  x.value = y.value = 0
})

onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => panTo(x.value, y.value))
  observer.observe(frame.value!)
})
onBeforeUnmount(() => observer?.disconnect())
defineExpose({ zoomIn: () => zoomTo(zoom.value + 0.1), zoomOut: () => zoomTo(zoom.value - 0.1), reset: () => zoomTo(1) })
</script>

<template>
  <figure
    ref="frame" class="photo-viewport" :class="{ 'is-zoomed': zoom > 1, 'is-dragging': dragging }"
    @wheel="wheel" @dblclick.prevent="zoomTo(zoom > 1 ? 1 : doubleClickZoom, $event)"
    @pointerdown="press" @pointermove="move" @pointerup="release" @pointercancel="release" @lostpointercapture="release"
  >
    <div v-for="item in frames" :key="item.key" class="photo-print"
      :ref="el => { item.element = el as HTMLElement | null }"
      :class="{ 'is-visible': visible === item }" :aria-hidden="item !== selected"
      :style="{ '--ratio': item.ratio, transform: item === selected ? transform : item.transform }">
      <img :key="item.attempt" :fetchpriority="item === selected ? 'high' : 'low'" decoding="async"
        :srcset="item.photo.image.srcset"
        sizes="(max-width: 720px) 100vw, 72vw"
        :src="item.photo.image.src"
        :width="item.photo.image.width" :height="item.photo.image.height"
        :alt="item === selected ? photo.image.alt : ''" :data-lightbox-photo-id="item === selected ? item.photo.id : undefined"
        :data-ready="item.state === 'ready'" draggable="false"
        @load="loaded(item, $event)" @error="failed(item)">
      <Transition name="preview">
        <canvas v-if="item.preview" v-preview="item.preview" aria-hidden="true" />
      </Transition>
    </div>
    <figcaption v-if="selected.state === 'loading'" class="photo-loading" role="status">正在加载高清照片…</figcaption>
    <figcaption v-else-if="selected.state === 'error'">
      高清照片加载失败
      <button type="button" @pointerdown.stop @dblclick.stop @click="selected.state = 'loading'; selected.attempt++">重试</button>
    </figcaption>
    <figcaption v-else-if="zoom > 1" class="photo-zoom-status" aria-live="polite">
      {{ Math.round(zoom * 100) }}%<span> · 按住拖动</span>
    </figcaption>
    <figcaption v-else-if="showZoomHint" class="photo-zoom-hint">双击或滚轮缩放</figcaption>
  </figure>
</template>

<style scoped>
.photo-viewport {
  position: relative;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  place-items: center;
  min-height: 0;
  min-width: 0;
  height: 100%;
  margin: 0;
  overflow: clip;
  user-select: none;
  touch-action: pan-y pinch-zoom;
  container-type: size;
  isolation: isolate;
}
.photo-print {
  --inset: clamp(9px, 1.4vmin, 14px);
  --rim: clamp(4px, .55vmin, 6px);
  --radius: clamp(13px, 2vmin, 24px);
  position: relative;
  grid-area: 1 / 1;
  width: min(calc(100% - 2 * var(--inset)), calc((100cqh - 2 * var(--inset)) * var(--ratio)));
  aspect-ratio: var(--ratio);
  border-radius: var(--radius);
  box-shadow: 0 6px 14px #0c211d2b, 0 1px 4px #0c211d1f;
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}
.photo-print.is-visible { opacity: 1; visibility: visible; pointer-events: auto; }
/* A slim satin mount follows the print, including portrait and panorama edges. */
.photo-print::before, .photo-print::after {
  content: "";
  position: absolute;
  pointer-events: none;
}
.photo-print::before {
  inset: calc(-1 * var(--rim));
  border: 1px solid color-mix(in srgb, var(--color-muted) 26%, transparent);
  border-radius: calc(var(--radius) + var(--rim));
  background:
    linear-gradient(130deg, #ffffff4a, transparent 36%, #eab56d24 80%, #fff6da3b),
    color-mix(in srgb, var(--color-elevated) 89%, var(--color-muted));
  box-shadow: inset 0 1px 1px #ffffff45, inset 0 -1px 1px #193c3221;
}
.photo-print::after {
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #132d2b38, 0 1px 0 #ffffff57;
}
img, canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  cursor: zoom-in;
}
img[data-ready="false"] { opacity: 0; }
canvas { pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  /* Add complementary opacities within the isolated viewport so the
     background never bleeds through the overlap halfway through a switch. */
  .photo-print {
    mix-blend-mode: plus-lighter;
    transition: transform 150ms ease-out;
  }
  .preview-leave-active { transition: opacity 180ms ease-out; }
  .preview-leave-to { opacity: 0; }
}
.is-zoomed { touch-action: none; }
.is-zoomed img { cursor: grab; }
.is-dragging .photo-print { transition: none; }
.is-dragging img { cursor: grabbing; }
.is-dragging figcaption { opacity: 0; }
figcaption {
  position: absolute;
  bottom: clamp(1.35rem, 3.2vmin, 2.1rem);
  padding: 0.35rem 0.75rem;
  border-radius: 2rem;
  background: rgb(15 25 21 / 70%);
  border: 1px solid #ffffff38;
  box-shadow: 0 2px 8px #0b151b1c, inset 0 1px 0 #ffffff14;
  color: white;
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.photo-zoom-hint { animation: show-loading 180ms ease-out 120ms backwards, hide-zoom-hint 350ms ease-out 2.4s forwards; }
.photo-loading { animation: show-loading 150ms ease-out 240ms backwards; }
figcaption button {
  pointer-events: auto; cursor: pointer; margin-inline-start: .5rem;
  background: #fff2; border: 1px solid #fff6; border-radius: 2rem; color: inherit; padding: .25rem .65rem;
}
@keyframes show-loading { from { opacity: 0; } }
@keyframes hide-zoom-hint { to { opacity: 0; } }
@media (hover: none) {
  .photo-zoom-hint, .photo-zoom-status span { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .photo-loading { animation: none; }
  .photo-zoom-hint { display: none; }
}
</style>
