<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { thumbnailSrc } from '#shared/media'
import { onPageActive } from '~/utils/active-page'
import { watchFailedImage } from '~/utils/image-retry'
import type { useThumbnailQueue } from '~/composables/useThumbnailQueue'
import Icon from './Icon.vue'
const props = withDefaults(defineProps<{
  src: string
  alt: string
  srcset?: string
  fallbackSrc?: string
  sizes?: string
  width?: number
  height?: number
  loading?: 'lazy' | 'eager'
  showPlaceholder?: boolean
  queue?: ReturnType<typeof useThumbnailQueue>
}>(), { loading: 'lazy', showPlaceholder: true })
const image = ref<HTMLImageElement | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
const version = ref(0)
const alternate = ref('')
let attempts = 0
// Keep this decision for the life of the card, including after a reorder.
const inlineSource = !props.queue || props.loading === 'eager'
const sources = computed(() => {
  // WebKit may fire an error for a transient src="" before the queue starts.
  // Omit both attributes entirely until the queue owns the request.
  if (props.queue && (!inlineSource || version.value)) return {}
  if (alternate.value) return { src: alternate.value }
  return props.srcset ? { srcset: props.srcset, src: props.src } : { src: props.src }
})
function settle(event: Event) {
  if (event.target !== image.value || !image.value?.hasAttribute('src')) return
  state.value = event.type === 'load' ? 'ready' : 'error'
}
function retry(restart: boolean) {
  if (restart) attempts = 0
  attempts++
  // Keep the original URL cacheable. On the second retry use a different
  // derivative if this particular size is unavailable on the CDN.
  alternate.value = ''
  if (attempts === 2) {
    const failed = image.value?.currentSrc || image.value?.src
    const candidates = [props.fallbackSrc, thumbnailSrc(props), props.src]
    alternate.value = candidates.find(url => url && new URL(url, document.baseURI).href !== failed) || ''
  }
  state.value = 'loading'
  version.value++
}
watch(() => props.src, () => {
  attempts = 0
  alternate.value = ''
  state.value = 'loading'
})
watch(image, (element, _, cleanup) => {
  if (element && props.queue) cleanup(props.queue(element, alternate.value || props.src))
})
// Only the server-rendered element can finish before Vue attaches its listeners.
onMounted(() => {
  const element = image.value
  if (element?.hasAttribute('src') && element.complete) {
    state.value = element.naturalWidth > 0 ? 'ready' : 'error'
  }
})
onPageActive(() => {
  if (state.value === 'error') attempts = 0
  return watch([state, image], ([status, element], _, cleanup) => {
    if (status === 'error' && element) cleanup(watchFailedImage(element, attempts, retry))
  }, { immediate: true })
})
</script>
<template>
  <span class="progressive-image" :data-image-state="state">
    <img ref="image" :key="src + ':' + version" :sizes="sizes" :alt="alt" :width="width" :height="height"
      :loading="queue ? 'eager' : loading" :fetchpriority="queue ? 'low' : undefined"
      decoding="async" draggable="false" @load="settle" @error="settle" v-bind="sources">
    <span v-if="showPlaceholder && state==='loading'" class="image-placeholder" aria-hidden="true"></span>
    <span v-else-if="state==='error'" class="image-fallback" aria-hidden="true"><Icon name="image"/><span>图片暂未加载</span></span>
  </span>
</template>
