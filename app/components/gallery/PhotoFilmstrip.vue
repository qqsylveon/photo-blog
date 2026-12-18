<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { GalleryPhoto } from '~/types/content'
import { thumbnailSrc } from '#shared/media'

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

function observePhotos() {
  observer?.disconnect()
  const strip = rail.value!
  reveal(true)
  // Native lazy loading alone can fetch thumbnails several screens away.
  const load = (img: HTMLImageElement) => { img.src = img.dataset.src! }
  const images = strip.querySelectorAll<HTMLImageElement>('img:not([src])')
  if (typeof IntersectionObserver === 'undefined') return images.forEach(load)
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      load(entry.target as HTMLImageElement)
      observer?.unobserve(entry.target)
    }
  }, { root: strip, rootMargin: '0px 128px' })
  images.forEach(img => observer!.observe(img))
}
onMounted(observePhotos)
watch(() => props.photos, observePhotos, { flush: 'post' })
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
      <img :key="item.image.src" :data-src="thumbnailSrc(item.image)"
        alt="" draggable="false" decoding="async" fetchpriority="low">
    </button>
  </nav>
</template>

<style scoped>
.photo-filmstrip {
  position: relative;
  display: flex;
  align-items: center;
  gap: clamp(.7rem, .95vw, 1rem);
  --inset: clamp(.6rem, 1.1vw, 1.35rem);
  justify-self: center;
  width: max-content;
  max-width: calc(100% - 2 * var(--inset));
  min-width: 0;
  margin-bottom: max(.8rem, env(safe-area-inset-bottom));
  padding: .85rem 1.1rem;
  border: 1px solid var(--color-line);
  border-radius: 1.6rem;
  background:
    linear-gradient(110deg, #89baa51a, transparent 50%, #e2b67514),
    color-mix(in srgb, var(--color-surface) 85%, transparent);
  box-shadow: inset 0 1px 1px var(--glass-edge), 0 5px 18px #132f2610;
  overflow: auto hidden;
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
  border-radius: .95rem;
  background: var(--color-line);
  box-shadow: 0 0 0 1px var(--color-line);
  opacity: .74;
  overflow: hidden;
  cursor: pointer;
}
button:first-child { margin-inline-start: auto; }
button:last-child { margin-inline-end: auto; }
button:hover, button:focus-visible, button[aria-current] { opacity: 1; }
button[aria-current] {
  box-shadow: 0 0 0 3px var(--color-surface), 0 0 0 5px var(--color-accent), 0 4px 14px #12291d38;
}
button:focus-visible { outline: 2px solid var(--color-text); outline-offset: 5px; }
img { display: block; width: 100%; height: 100%; object-fit: cover; }
@media (prefers-reduced-motion: no-preference) {
  button { transition: opacity .2s, box-shadow .2s, transform .25s ease; }
  button:hover { transform: translateY(-2px); }
}
@media (max-width: 720px) {
  .photo-filmstrip { padding: .7rem .8rem; gap: .8rem; border-radius: 1.3rem; margin-bottom: .6rem; }
  button { width: 3.25rem; border-radius: .78rem; }
}
</style>
