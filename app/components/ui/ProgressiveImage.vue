<script setup lang="ts">
import { onMounted, ref, watch, nextTick } from 'vue'
import type { useThumbnailQueue } from '~/composables/useThumbnailQueue'
import Icon from './Icon.vue'
const props = withDefaults(defineProps<{
  src: string
  alt: string
  srcset?: string
  sizes?: string
  width?: number
  height?: number
  loading?: 'lazy' | 'eager'
  queue?: ReturnType<typeof useThumbnailQueue>
}>(), { loading: 'lazy' })
const image = ref<HTMLImageElement | null>(null)
const state = ref<'loading' | 'ready' | 'error'>('loading')
// Keep this decision for the life of the card, including after a reorder.
const inlineSource = !props.queue || props.loading === 'eager'
function checkCache() {
  if (image.value?.hasAttribute('src') && image.value.complete) {
    state.value = image.value.naturalWidth > 0 ? 'ready' : 'error'
  }
}
watch(image, (element, _, cleanup) => {
  if (element && props.queue) cleanup(props.queue(element, props.src))
})
watch(() => props.src, async () => {
  state.value = 'loading'
  await nextTick()
  checkCache()
})
onMounted(checkCache)
</script>
<template>
  <span class="progressive-image" :data-image-state="state">
    <img ref="image" :key="queue ? src : undefined" :src="inlineSource ? src : undefined"
      :srcset="srcset || undefined" :sizes="sizes" :alt="alt" :width="width" :height="height"
      :loading="queue ? 'eager' : loading" :fetchpriority="queue ? 'low' : undefined"
      decoding="async" draggable="false" @load="state='ready'" @error="state='error'">
    <span v-if="state==='loading'" class="image-placeholder" aria-hidden="true"></span>
    <span v-else-if="state==='error'" class="image-fallback" aria-hidden="true"><Icon name="image"/><span>图片暂未加载</span></span>
  </span>
</template>
