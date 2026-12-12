<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PostDocument } from '#shared/post-document'
import PostRichBody from './PostRichBody'

const props = defineProps<{ body: string; document?: PostDocument; width: number }>()

const frame = ref<HTMLDivElement>()
const paper = ref<HTMLDivElement>()
const room = ref(0)
const height = ref(0)
const scale = computed(() => props.width && room.value ? Math.min(1, room.value / props.width) : 1)

// Scale the finished layout so glyphs keep their original line positions.
let observer: ResizeObserver | undefined
onMounted(() => {
  if (!frame.value || !paper.value || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (target === frame.value && contentRect.width) room.value = contentRect.width
      if (target === paper.value && contentRect.height) height.value = contentRect.height
    }
  })
  observer.observe(frame.value)
  observer.observe(paper.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div ref="frame" class="preview-fit" :style="{ height: scale < 1 && height ? height * scale + 'px' : undefined }">
    <div ref="paper" class="preview-paper"
      :style="{ width: width ? width + 'px' : '100%', transform: scale < 1 ? 'scale(' + scale + ')' : undefined }">
      <PostRichBody class="moment-body" :body="body" :document="document" />
    </div>
  </div>
</template>

<style scoped>
.preview-fit { display:flex; justify-content:center; align-items:start; min-width:0; overflow:clip; }
.preview-paper { flex:none; transform-origin:top center; }
.preview-paper .moment-body { margin:0; }
</style>
