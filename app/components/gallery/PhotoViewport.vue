<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { GalleryPhoto } from '~/types/content'

defineProps<{ photo: GalleryPhoto }>()
const emit = defineEmits<{ load: [event: Event]; previous: []; next: [] }>()
const frame = ref<HTMLElement | null>(null)
const image = ref<HTMLImageElement | null>(null)
const zoom = ref(1)
const x = ref(0), y = ref(0)
const dragging = ref(false)
const maximum = 2
const doubleClickZoom = 1.5
let pointer: { id: number; startX: number; startY: number; left: number; top: number } | undefined
let observer: ResizeObserver | undefined

function panTo(left: number, top: number) {
  if (!frame.value || !image.value) return
  const limit = (offset: number, size: number, viewport: number) => {
    const edge = Math.max(0, (size * zoom.value - viewport) / 2)
    return Math.max(-edge, Math.min(edge, offset))
  }
  x.value = limit(left, image.value.offsetWidth, frame.value.clientWidth)
  y.value = limit(top, image.value.offsetHeight, frame.value.clientHeight)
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

onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(() => panTo(x.value, y.value))
  observer.observe(frame.value!)
  observer.observe(image.value!)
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
    <!-- Keep the fitted image size stable while the transform changes. -->
    <img ref="image" :src="photo.image.src" :srcset="photo.image.srcset"
      sizes="(max-width: 720px) 100vw, 72vw"
      :width="photo.image.width" :height="photo.image.height"
      :alt="photo.image.alt" :data-lightbox-photo-id="photo.id"
      :style="{ transform: `translate3d(${x}px,${y}px,0) scale(${zoom})` }"
      draggable="false" @load="emit('load', $event)">
    <figcaption v-if="zoom > 1" class="photo-zoom-status" aria-live="polite">
      {{ Math.round(zoom * 100) }}%<span> · 按住拖动</span>
    </figcaption>
    <figcaption v-else class="photo-zoom-hint">双击或滚轮缩放</figcaption>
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
}
img {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  cursor: zoom-in;
  transition: transform 150ms ease-out;
}
.is-zoomed { touch-action: none; }
.is-zoomed img { cursor: grab; }
.is-dragging img { transition: none; cursor: grabbing; }
.is-dragging figcaption { opacity: 0; }
figcaption {
  position: absolute;
  bottom: 1rem;
  padding: 0.35rem 0.75rem;
  border-radius: 2rem;
  background: rgb(15 25 21 / 66%);
  color: white;
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}
.photo-zoom-hint { animation: hide-zoom-hint 350ms ease-out 2.4s forwards; }
@keyframes hide-zoom-hint { to { opacity: 0; } }
@media (hover: none) {
  .photo-zoom-hint, .photo-zoom-status span { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  img { transition: none; }
  .photo-zoom-hint { display: none; }
}
</style>
