<script setup lang="ts">
import { ref, watch } from 'vue'
import { onPageActive } from '../../utils/active-page'
import type { Category } from '~/types/content'
import CategoryLabel from '../ui/CategoryLabel.vue'

const props = defineProps<{
  categories: Category[]
  activeCategory?: string
}>()

const origin = ref<HTMLElement | null>(null)
const dock = ref<HTMLElement | null>(null)
const docked = ref(false)
let stickyTop = 0

onPageActive(() => {
  const marker = origin.value
  const bar = dock.value
  const header = bar?.closest('.site-shell')?.querySelector(':scope > .site-header')
  if (!marker || !bar || !header) return () => {}

  let positionObserver: IntersectionObserver | undefined
  const measure = () => {
    bar.style.setProperty('--gallery-header-height', `${header.getBoundingClientRect().height}px`)
    const top = Number.parseFloat(getComputedStyle(bar).top)
    if (positionObserver && top === stickyTop) return
    // Keep the last state on re-entry until scroll restoration is complete.
    if (positionObserver || !stickyTop) docked.value = marker.getBoundingClientRect().bottom < top
    stickyTop = top
    positionObserver?.disconnect()
    positionObserver = new IntersectionObserver(([entry]) => {
      if (entry) docked.value = !entry.isIntersecting && entry.boundingClientRect.bottom <= top
    }, { rootMargin: `-${top}px 0px 0px 0px` })
    positionObserver.observe(marker)
  }

  const headerObserver = new ResizeObserver(measure)
  headerObserver.observe(header)
  measure()
  return () => {
    headerObserver.disconnect()
    positionObserver?.disconnect()
  }
})

watch(() => props.activeCategory, () => {
  if (!docked.value || !origin.value) return
  // Return to the first matching photo while keeping the category controls in reach.
  const top = window.scrollY + origin.value.getBoundingClientRect().bottom - stickyTop
  window.scrollTo({ top, behavior: 'instant' })
})
</script>

<template>
  <div ref="origin" class="gallery-category-origin" aria-hidden="true" />
  <div ref="dock" class="gallery-category-dock" :data-docked="docked">
    <div class="gallery-category-panel">
      <nav class="category-filter" aria-label="摄影集分类" data-lenis-prevent-horizontal>
        <NuxtLink
          data-category="all"
          :to="{ path: '/gallery' }"
          :aria-current="!activeCategory ? 'page' : undefined"
        >
          全部
        </NuxtLink>
        <NuxtLink
          v-for="category in categories"
          :key="category.slug"
          :data-category="category.slug"
          :to="{ path: '/gallery', query: { category: category.slug } }"
          :aria-current="activeCategory === category.slug ? 'page' : undefined"
        >
          <CategoryLabel :name="category.name" />
        </NuxtLink>
      </nav>
    </div>
  </div>
</template>
