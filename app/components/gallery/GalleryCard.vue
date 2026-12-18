<script setup lang="ts">
import { computed } from 'vue'

import type { GalleryPhoto } from '~/types/content'
import { gridSrcset } from '~/utils/gallery'
import Icon from '../ui/Icon.vue'
import ProgressiveImage from '../ui/ProgressiveImage.vue'

const props = withDefaults(defineProps<{ photo: GalleryPhoto; interactive?: boolean }>(), {
  interactive: true
})
const emit = defineEmits<{ select: [photoId: string] }>()
const cardRatio = computed(() => `${props.photo.image.width} / ${props.photo.image.height}`)
const cardSrcset = computed(() => gridSrcset(props.photo.image.srcset))
</script>

<template>
  <button
    class="gallery-card"
    type="button"
    :disabled="!interactive"
    :data-photo-id="photo.id"
    :style="{ aspectRatio: cardRatio }"
    :aria-label="`查看照片：${photo.image.alt}`"
    :aria-description="`${photo.viewCount} 次查看，${photo.likeCount ?? 0} 个赞`"
    @click="emit('select', photo.id)"
  >
    <ProgressiveImage
      :src="photo.image.src"
      :srcset="cardSrcset"
      sizes="(max-width: 720px) 94vw, (max-width: 1100px) 48vw, 32vw"
      :width="photo.image.width"
      :height="photo.image.height"
      :alt="photo.image.alt"
      loading="lazy"
    />
    <span class="gallery-card__caption">
      <span>{{ photo.title || photo.image.alt }}</span>
      <span class="gallery-card__stats">
        {{ photo.viewCount }} 次查看
        <span data-photo-likes :class="{ 'is-liked': photo.liked }"><Icon name="heart"/>{{ photo.likeCount ?? 0 }} 赞</span>
      </span>
    </span>
  </button>
</template>
