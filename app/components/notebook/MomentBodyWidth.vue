<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const card = ref<HTMLDivElement>()
const width = ref(0)
let observer: ResizeObserver | undefined
onMounted(() => {
  if (!card.value || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => { if (entry?.contentRect.width) width.value = entry.contentRect.width })
  observer.observe(card.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <div>
    <!-- One measurement serves all previews in the slot. Keep its containing block the same as About. -->
    <Teleport to="body">
      <div class="moment-measure" aria-hidden="true"><div ref="card" class="moment-measure__card" /></div>
    </Teleport>
    <slot :width="width" />
  </div>
</template>
