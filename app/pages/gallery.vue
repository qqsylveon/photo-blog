<script setup lang="ts">
import type { GalleryPage, GalleryPhoto, PhotoContext } from '~/types/content'
import { mergeGalleryItems } from '~/utils/gallery'

definePageMeta({ keepalive: true, scrollToTop: false })
const route = useRoute()
const pageSize = 24
const activeCategory = computed(() => typeof route.query.category === 'string' ? route.query.category : undefined)
const lightbox = usePhotoLightbox(id => $fetch<PhotoContext>(`/api/public/photos/${encodeURIComponent(id)}`, {
  query: { category: activeCategory.value }
}))
const lightboxOpen = lightbox.isOpen
const lightboxContext = lightbox.context
const lightboxOriginScrollY = lightbox.originScrollY
const galleryReady = ref(false)
const requestKey = computed(() => `gallery:${activeCategory.value ?? 'all'}`)

const { data, pending, error: loadError, refresh } = await useAsyncData(
  requestKey,
  () => $fetch<GalleryPage>('/api/public/gallery', {
    query: { category: activeCategory.value, limit: pageSize }
  }),
  { lazy: true }
)

const photos = shallowRef<GalleryPhoto[]>(mergeGalleryItems([], data.value?.items ?? []))
const hasPhotos = computed(() => photos.value.length > 0)
const nextCursor = ref(data.value?.nextCursor ?? null)
const loadingMore = ref(false)
const moreError=ref('')
const categories=ref(data.value?.categories??[])
let generation=0
watch(activeCategory,()=>{
  generation++
  photos.value=[]
  nextCursor.value=null
  loadingMore.value=false
  moreError.value=''
}, { flush: 'sync' })

watch(data, (page) => {
  photos.value = mergeGalleryItems([], page?.items ?? [])
  nextCursor.value = page?.nextCursor ?? null
  if(page)categories.value=page.categories
})

// The detail response already contains the ordered public metadata. Extend
// the grid behind the viewer only as far as the last page the visitor reached.
watch([lightboxContext, data], ([context]) => {
  if (!context || photos.value.some(photo => photo.id === context.photo.id)) return
  const end = Math.ceil((context.index + 1) / pageSize) * pageSize
  generation++
  loadingMore.value = false
  moreError.value = ''
  photos.value = mergeGalleryItems(photos.value, context.siblings.slice(0, end))
  nextCursor.value = context.siblings.length > end ? context.siblings[end - 1]!.id : null
})

onMounted(() => {
  galleryReady.value = true
})

const loadMore = async () => {
  if (!nextCursor.value || loadingMore.value) return
  loadingMore.value = true
  moreError.value=''
  const currentGeneration=generation,category=activeCategory.value,cursor=nextCursor.value
  try {
    const page = await $fetch<GalleryPage>('/api/public/gallery', {
      query: {
        ...(category ? { category } : {}),
        cursor,
        limit: pageSize
      }
    })
    if(currentGeneration!==generation)return
    photos.value = mergeGalleryItems(photos.value, page.items)
    nextCursor.value = page.nextCursor === cursor ? null : page.nextCursor
  } catch {
    if(currentGeneration===generation)moreError.value='照片没有加载出来，可以再试一次。'
  } finally {
    if(currentGeneration===generation)loadingMore.value = false
  }
}

useSeoMeta({
  title: '摄影集 — PHOTO JOURNAL',
  description: '按主题浏览全部公开照片。'
})
</script>

<template>
  <div class="gallery-page">
    <header class="gallery-heading">
      <div>
        <p class="eyebrow">THE ARCHIVE</p>
        <h1>摄影集</h1>
      </div>
      <p>每一张照片，都留着一段可以重返的日常。选择一个主题，或只是向下慢慢观看。</p>
    </header>

    <GalleryCategoryFilter
      :categories="categories"
      :active-category="activeCategory"
    />

    <UiSkeleton v-if="pending && !hasPhotos" variant="gallery" label="正在加载照片" :count="6"/>
    <UiEmptyState v-else-if="loadError && !hasPhotos" art="error" title="照片暂时没有加载出来。" description="连接可能有些慢，重新加载即可继续观看。"><button class="admin-secondary" @click="refresh()">重新加载照片</button></UiEmptyState>
    <GalleryGrid
      v-else
      :items="photos"
      :filtered="Boolean(activeCategory)"
      :interactive="galleryReady"
      @select="lightbox.openPhoto"
    />

    <UiSkeleton v-if="loadingMore" variant="gallery" label="正在加载更多照片" :count="3"/>
    <div v-if="nextCursor" class="gallery-more">
      <p v-if="moreError" role="alert">{{ moreError }}</p>
      <button type="button" :disabled="loadingMore" @click="loadMore">
        {{ loadingMore ? '正在加载…' : '加载更多' }}
      </button>
    </div>

    <GalleryPhotoLightbox
      :open="lightboxOpen"
      :context="lightboxContext"
      :origin-scroll-y="lightboxOriginScrollY"
      @close="lightbox.closePhoto"
      @navigate="lightbox.navigatePhoto"
    />
  </div>
</template>
