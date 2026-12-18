<script setup lang="ts">
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import { onBeforeUnmount, shallowReactive } from 'vue'
import type { Category, GalleryPage, GalleryPhoto, PhotoContext } from '~/types/content'
import { galleryOrderKey, mergeGalleryItems } from '~/utils/gallery'
import { useLikeUpdates } from '~/composables/useLikeUpdates'
import type { LikeState } from '#shared/types/like'

definePageMeta({ keepalive: true, scrollToTop: false })
const route = useRoute()
const pageSize = 24
// A photo may be in several cached grids and the current filmstrip. Keep one
// overlay per ID so a slow detail response cannot undo a confirmed click.
const likes = shallowReactive(new Map<string, LikeState>())
const updateLike = useLikeUpdates('photo', (id, state) => likes.set(id, state))
const request = import.meta.server ? useRequestFetch() : $fetch
const activeCategory = computed(() => typeof route.query.category === 'string' ? route.query.category || undefined : undefined)
const lightbox = usePhotoLightbox((id, signal) => $fetch<PhotoContext>(`/api/public/photos/${encodeURIComponent(id)}`, {
  query: { category: activeCategory.value }, signal
}))
const lightboxOpen = lightbox.isOpen
const lightboxContext = lightbox.context
const lightboxOriginScrollY = lightbox.originScrollY
const galleryReady = ref(false)
const categories = shallowRef<Category[]>([])
const fetchPage = (category?: string, cursor?: string) => request<GalleryPage>('/api/public/gallery', {
  query: { category, cursor, limit: pageSize }
})

// Nuxt owns the initial SSR/hydration request. Later category visits use the
// same page instance, so keep their grids and in-flight requests here too.
const initialCategory = activeCategory.value
const { data, error } = await useAsyncData(
  `gallery:${initialCategory ?? ''}`,
  () => fetchPage(initialCategory),
  { lazy: true }
)

function createFeed(category?: string) {
  return shallowReactive({
    category, photos: [] as GalleryPhoto[], nextCursor: null as string | null,
    pending: true, loadError: false, loadingMore: false, moreError: ''
  })
}
type Feed = ReturnType<typeof createFeed>
const initial = createFeed(initialCategory)
const feeds = new Map<string | undefined, Feed>([[initialCategory, initial]])
const feed = shallowRef(initial)
const gridPhotos = computed(() => feed.value.photos.map(photo => {
  const state = likes.get(photo.id)
  return state ? { ...photo, ...state } : photo
}))

function receiveFirstPage(target: Feed, page: GalleryPage) {
  if (target === feed.value) categories.value = page.categories
  // A deep-linked photo can supply the grid before the first page arrives.
  if (!target.photos.length) {
    target.photos = mergeGalleryItems([], page.items)
    target.nextCursor = page.nextCursor
  }
  target.pending = false
  target.loadError = false
}

watch([data, error], ([page, failure]) => {
  if (page) receiveFirstPage(initial, page)
  else if (failure) {
    initial.pending = false
    initial.loadError = true
  }
}, { immediate: true })

async function loadFirstPage(target: Feed) {
  target.pending = true
  try {
    receiveFirstPage(target, await fetchPage(target.category))
  } catch {
    target.pending = false
    target.loadError = true
  }
}

watch(activeCategory, category => {
  lightbox.reset()
  const cached = feeds.get(category)
  if (cached) {
    feed.value = cached
    return
  }
  feed.value = createFeed(category)
  feeds.set(category, feed.value)
  void loadFirstPage(feed.value)
}, { flush: 'sync' })

// The detail response already contains the ordered public metadata. Extend
// the grid behind the viewer only as far as the last page the visitor reached.
watch(lightboxContext, context => {
  const target = feed.value
  if (!context || target.photos.some(photo => photo.id === context.photo.id)) return
  const end = Math.ceil((context.index + 1) / pageSize) * pageSize
  target.loadingMore = false
  target.moreError = ''
  target.photos = mergeGalleryItems(target.photos, context.siblings.slice(0, end))
  target.nextCursor = context.siblings.length > end ? context.siblings[end - 1]!.id : null
})

// Sorting in a second tab invalidates every category cursor. Keep the current
// grid visible until the new first page arrives and never reorder an open viewer.
const orderRevision = ref(0)
let appliedRevision = 0
function orderChanged(event: StorageEvent) {
  if (event.key === galleryOrderKey) orderRevision.value++
}
watch([orderRevision, lightboxOpen, activeCategory], async ([revision, open, category], _, cleanup) => {
  if (open || revision === appliedRevision) return
  let stale = false
  cleanup(() => { stale = true })
  try {
    const page = await fetchPage(category)
    if (stale) return
    const next = createFeed(category)
    feeds.clear()
    feeds.set(category, next)
    feed.value = next
    receiveFirstPage(next, page)
    appliedRevision = revision
  } catch { /* Keep the last usable grid during a connection failure. */ }
})

onMounted(() => {
  galleryReady.value = true
  window.addEventListener('storage', orderChanged)
})
onBeforeUnmount(() => window.removeEventListener('storage', orderChanged))

async function loadMore() {
  const target = feed.value
  const cursor = target.nextCursor
  if (!cursor || target.loadingMore) return
  target.loadingMore = true
  target.moreError = ''
  try {
    const page = await fetchPage(target.category, cursor)
    // The filmstrip may already have advanced past this cursor.
    if (target.nextCursor !== cursor) return
    target.photos = mergeGalleryItems(target.photos, page.items)
    target.nextCursor = page.nextCursor === cursor ? null : page.nextCursor
  } catch {
    if (target.nextCursor !== cursor) return
    target.moreError = '照片没有加载出来，可以再试一次。'
  }
  target.loadingMore = false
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
        <h1>摄影集<JournalDoodle kind="film" /></h1>
      </div>
      <p>每一张照片，都留着一段可以重返的日常。选择一个主题，或只是向下慢慢观看。</p>
    </header>

    <GalleryCategoryFilter
      :categories="categories"
      :active-category="activeCategory"
    />

    <UiSkeleton v-if="feed.pending && !feed.photos.length" variant="gallery" label="正在加载照片" :count="6"/>
    <UiEmptyState v-else-if="feed.loadError && !feed.photos.length" art="error" title="照片暂时没有加载出来。" description="连接可能有些慢，重新加载即可继续观看。"><button class="admin-secondary" @click="loadFirstPage(feed)">重新加载照片</button></UiEmptyState>
    <GalleryGrid
      v-else
      :items="gridPhotos"
      :filtered="Boolean(activeCategory)"
      :interactive="galleryReady"
      @select="lightbox.openPhoto($event, gridPhotos)"
    />

    <UiSkeleton v-if="feed.loadingMore" variant="gallery" label="正在加载更多照片" :count="3"/>
    <div v-if="feed.nextCursor" class="gallery-more">
      <p v-if="feed.moreError" role="alert">{{ feed.moreError }}</p>
      <button type="button" :disabled="feed.loadingMore" @click="loadMore">
        {{ feed.loadingMore ? '正在加载…' : '加载更多' }}
      </button>
    </div>

    <UiBackToTop v-if="!lightboxOpen" />
    <GalleryPhotoLightbox
      :open="lightboxOpen"
      :context="lightboxContext"
      :origin-scroll-y="lightboxOriginScrollY"
      :like-state="lightboxContext ? likes.get(lightboxContext.photo.id) : undefined"
      :confirm-like="updateLike"
      @close="lightbox.closePhoto"
      @navigate="lightbox.navigatePhoto"
    />
  </div>
</template>
