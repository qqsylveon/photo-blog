<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, watch, type PropType } from 'vue'

import type { PhotoContext } from '~/types/content'
import { pageScrollLockKey } from '~/utils/page-scroll-lock'
import ExifPanel from './ExifPanel.vue'
import PhotoFilmstrip from './PhotoFilmstrip.vue'
import PhotoViewport from './PhotoViewport.vue'

const props = defineProps({
  open: { type: Boolean, required: true },
  context: { type: Object as PropType<PhotoContext | null>, default: null },
  originScrollY: { type: Number as PropType<number | null>, default: null }
})
const emit = defineEmits<{ close: []; navigate: [photoId: string] }>()
const setPageScrollLocked = inject(pageScrollLockKey, () => {})

const dialog = ref<HTMLElement | null>(null)
const closeButton = ref<HTMLButtonElement | null>(null)
const displayedViews = ref(0)
let countedPhoto: string | null = null
const viewport = ref<InstanceType<typeof PhotoViewport> | null>(null)
let originalId: string | undefined
let lastId: string | undefined
async function recordVisiblePhoto(event?: Event) {
  if (typeof window === 'undefined' || !props.open || !props.context) return
  const image = event?.target instanceof HTMLImageElement ? event.target : dialog.value?.querySelector('figure img') as HTMLImageElement | undefined
  const id = props.context?.photo.id
  if (!props.open || !id || !image || !image.complete || !image.naturalWidth || document.visibilityState === 'hidden' || countedPhoto === id || typeof $fetch === 'undefined') return
  if (image.dataset.lightboxPhotoId !== id) return
  countedPhoto = id
  try { const result = await $fetch<{ total: number }>(`/api/public/photos/${id}/view`, { method: 'POST' }); if (props.context?.photo.id === id) displayedViews.value = result.total } catch { /* Viewing is independent of the optional counter. */ }
}
let previousFocus: HTMLElement | null = null
let previousOverflow = ''
let previousPosition = ''
let previousTop = ''
let previousWidth = ''
let previousScrollY: number | null = null
let stopOpenWatch: (() => void) | undefined

const previousId = computed(() => {
  if (!props.context?.siblings.length) return null
  const index = (props.context.index - 1 + props.context.siblings.length) % props.context.siblings.length
  return props.context.siblings[index]?.id ?? null
})

const nextId = computed(() => {
  if (!props.context?.siblings.length) return null
  const index = (props.context.index + 1) % props.context.siblings.length
  return props.context.siblings[index]?.id ?? null
})

const navigate = (photoId: string | null) => {
  if (photoId && photoId !== props.context?.photo.id) emit('navigate', photoId)
}

const focusableElements = () => Array.from(
  dialog.value?.querySelectorAll<HTMLElement>(':is(button, a[href], [tabindex]):not([disabled]):not([tabindex="-1"])') ?? []
)

const onKeydown = (event: KeyboardEvent) => {
  if (!props.open) return
  if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
    return
  }
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    navigate(nextId.value)
    return
  }
  if (event.key === 'ArrowLeft') {
    event.preventDefault()
    navigate(previousId.value)
    return
  }
  if (!event.ctrlKey && !event.metaKey && !event.altKey) {
    if (event.key === '+' || event.key === '=') viewport.value?.zoomIn()
    if (event.key === '-') viewport.value?.zoomOut()
    if (event.key === '0') viewport.value?.reset()
  }
  if (event.key !== 'Tab') return

  const focusable = focusableElements()
  if (!focusable.length) return
  const first = focusable[0]!
  const last = focusable.at(-1)!
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

const activate = async () => {
  previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
  previousOverflow = document.body.style.overflow
  previousPosition = document.body.style.position
  previousTop = document.body.style.top
  previousWidth = document.body.style.width
  lastId = props.context?.photo.id
  originalId = props.originScrollY == null ? undefined : lastId
  previousScrollY = props.originScrollY ?? window.scrollY
  document.body.style.overflow = 'hidden'
  document.body.style.position = 'fixed'
  document.body.style.top = `-${previousScrollY}px`
  document.body.style.width = '100%'
  setPageScrollLocked(true)
  window.addEventListener('keydown', onKeydown)
  await nextTick()
  closeButton.value?.focus({ preventScroll: true })
}

const deactivate = () => {
  if (previousScrollY === null) return
  window.removeEventListener('keydown', onKeydown)
  document.body.style.overflow = previousOverflow
  document.body.style.position = previousPosition
  document.body.style.top = previousTop
  document.body.style.width = previousWidth
  setPageScrollLocked(false)
  // With no navigation, retain the exact click position. Otherwise put the
  // final photo in the visible region below the fixed header and category bar.
  const card = lastId && lastId !== originalId
    ? document.querySelector<HTMLElement>(`.gallery-card[data-photo-id="${CSS.escape(lastId)}"]`)
    : null
  let top = previousScrollY
  if (card) {
    const rect = card.getBoundingClientRect()
    const header = document.querySelector('.site-header')?.getBoundingClientRect().height ?? 0
    const filter = document.querySelector('.gallery-category-dock')?.getBoundingClientRect().height ?? 0
    top = window.scrollY + rect.top + rect.height / 2 - (window.innerHeight + header + filter) / 2
  }
  window.scrollTo({ left: 0, top, behavior: 'instant' })
  previousScrollY = null
  const focus = card ?? previousFocus
  focus?.focus({ preventScroll: true })
  previousFocus = null
}

onMounted(() => {
  document.addEventListener('visibilitychange', recordVisiblePhoto)
  stopOpenWatch = watch(
    () => props.open,
    isOpen => isOpen ? activate() : deactivate(),
    { immediate: true }
  )
})

watch(() => props.context?.photo.id, async () => {
  displayedViews.value = props.context?.photo.viewCount ?? 0
  countedPhoto = null
  if (props.context) lastId = props.context.photo.id
  await nextTick()
  void recordVisiblePhoto()
}, { immediate: true })

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', recordVisiblePhoto)
  stopOpenWatch?.()
  if (props.open) deactivate()
})
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && context"
      ref="dialog"
      class="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="照片详情"
      :data-active-photo-id="context.photo.id"
    >
      <button ref="closeButton" class="photo-lightbox__close" type="button" data-action="close" @click="emit('close')">
        关闭 <span aria-hidden="true">×</span>
      </button>

      <div class="photo-lightbox__media">
        <div class="photo-lightbox__stage">
          <PhotoViewport ref="viewport" :key="context.photo.id" :photo="context.photo"
            @load="recordVisiblePhoto" @previous="navigate(previousId)" @next="navigate(nextId)" />
          <template v-if="context.siblings.length > 1">
            <button type="button" class="photo-lightbox__nav is-previous" data-action="previous" aria-label="上一张" @click="navigate(previousId)">←</button>
            <button type="button" class="photo-lightbox__nav is-next" data-action="next" aria-label="下一张" @click="navigate(nextId)">→</button>
          </template>
        </div>
        <PhotoFilmstrip :photos="context.siblings" :index="context.index" @select="navigate" />
      </div>

      <aside class="photo-lightbox__details">
        <div>
          <p class="eyebrow">{{ String(context.index + 1).padStart(2, '0') }} / {{ String(context.siblings.length).padStart(2, '0') }}</p>
          <h2>{{ context.photo.title || context.photo.image.alt || '照片' }}</h2>
          <p v-if="context.photo.note" class="photo-lightbox__note">{{ context.photo.note }}</p>
        </div>
        <ExifPanel :exif="context.photo.exif" />
        <p class="photo-lightbox__views">{{ displayedViews }} 次查看</p>
      </aside>
    </div>
  </Teleport>
</template>
