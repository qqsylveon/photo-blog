<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { GalleryPhoto } from '~/types/content'

const props = defineProps<{ photos: GalleryPhoto[]; index: number }>()
const emit = defineEmits<{ select: [id: string] }>()
const rail = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | undefined

function reveal(initial = false) {
  const strip = rail.value
  const active = strip?.querySelector<HTMLButtonElement>('[aria-current="true"]')
  if (!strip || !active) return
  const left = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2
  const instant = initial || Math.abs(left - strip.scrollLeft) > strip.clientWidth ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  strip.scrollTo({ left, behavior: instant ? 'instant' : 'smooth' })
  if (strip.contains(document.activeElement)) active.focus({ preventScroll: true })
}

function scrollRail(event: WheelEvent) {
  const strip = rail.value
  if (!strip || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY) || strip.scrollWidth <= strip.clientWidth) return
  event.preventDefault()
  strip.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : 1)
}

onMounted(() => {
  const strip = rail.value!
  reveal(true)
  // Native lazy loading alone can fetch thumbnails several screens away.
  const load = (img: HTMLImageElement) => { img.src = img.dataset.src! }
  const images = strip.querySelectorAll('img')
  if (typeof IntersectionObserver === 'undefined') return images.forEach(load)
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      load(entry.target as HTMLImageElement)
      observer?.unobserve(entry.target)
    }
  }, { root: strip, rootMargin: '0px 128px' })
  images.forEach(img => observer!.observe(img))
})
watch(() => props.index, () => reveal(), { flush: 'post' })
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <nav ref="rail" class="photo-filmstrip" aria-label="照片缩略图" @wheel="scrollRail">
    <button
      v-for="(item, i) in photos" :key="item.id"
      type="button" :aria-current="i === index ? 'true' : undefined"
      :tabindex="i === index ? 0 : -1"
      :aria-label="`第 ${i + 1} 张，${item.title || item.image.alt || '照片'}`"
      @click="emit('select', item.id)"
    >
      <img :data-src="item.image.srcset?.split(',')[0]?.trim().split(/\s+/)[0] || item.image.src"
        alt="" draggable="false" decoding="async">
    </button>
  </nav>
</template>

<style scoped>
.photo-filmstrip {
  position: relative;
  display: flex;
  gap: clamp(0.55rem, 0.8vw, 0.875rem);
  padding: 0.875rem 1.25rem max(0.875rem, env(safe-area-inset-bottom));
  background: color-mix(in srgb, var(--color-surface) 62%, transparent);
  border-top: 1px solid var(--color-line);
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
}
.photo-filmstrip::-webkit-scrollbar { display: none; }
button {
  flex: none;
  width: clamp(3.5rem, 7.8dvh, 4.75rem);
  aspect-ratio: 1;
  padding: 0;
  border: 0;
  border-radius: 0.48rem;
  background: var(--color-line);
  opacity: 0.72;
  overflow: hidden;
  cursor: pointer;
  transition: opacity 150ms, box-shadow 150ms;
}
button:first-child { margin-inline-start: auto; }
button:last-child { margin-inline-end: auto; }
button:hover, button:focus-visible, button[aria-current] { opacity: 1; }
button[aria-current] { box-shadow: 0 0 0 2px var(--color-surface), 0 0 0 4px var(--color-text); }
button:focus-visible { outline: 2px solid var(--color-accent); outline-offset: 4px; }
img { display: block; width: 100%; height: 100%; object-fit: cover; }
@media (max-width: 720px) {
  .photo-filmstrip { padding: 0.75rem 0.875rem; gap: 0.65rem; }
  button { width: 3.25rem; }
}
</style>
