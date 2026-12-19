<script setup lang="ts">
import type { ObjectDirective } from 'vue'
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import type { AdminCategory, AdminPhoto } from '../../../shared/types/admin'
import { defaultGalleryOrder, orderGalleryPhotos, type GalleryOrder } from '#shared/gallery-order'
import { thumbnailSrc } from '#shared/media'
import { announceGalleryOrder, cameraLabel } from '~/utils/gallery'
import { thumbnailLimit, useThumbnailQueue } from '~/composables/useThumbnailQueue'
import { useLikeUpdates } from '~/composables/useLikeUpdates'
import { useAdminPhotoPublication } from '~/composables/useAdminPhotoPublication'
import { adminPhotoLibraryKey, useAdminPhotoUploads } from '~/composables/useAdminPhotoUploads'
import PhotoDropzone from '~/components/admin/PhotoDropzone.vue'
import PhotoActionDock from '~/components/admin/PhotoActionDock.vue'
import PhotoRemovalDialog from '~/components/admin/PhotoRemovalDialog.vue'
import JournalFilters from '~/components/admin/JournalFilters.vue'

defineOptions({ name: 'AdminPhotoLibrary' })
definePageMeta({ layout: 'admin', middleware: 'admin', keepalive: true, scrollToTop: false })
const { data: photos, pending: loadPending, error: loadError, refresh } = await useFetch<AdminPhoto[]>('/api/admin/photos', { key: adminPhotoLibraryKey, lazy: true })
useLikeUpdates('photo', (id, { likeCount }) => {
  if (photos.value) photos.value = photos.value.map(photo => photo.id === id ? { ...photo, likeCount } : photo)
})
const { data: categories } = await useFetch<AdminCategory[]>('/api/admin/categories', { key: 'photo-category-options', lazy: true })
const categoryBySlug = computed(() => new Map(categories.value?.map(row => [row.slug, row])))
const { data: orderData, error: orderError, refresh: reloadOrder } = await useFetch<{ galleryOrder: GalleryOrder }>('/api/admin/settings/gallery-order', { lazy: true })
// Give the next two rows time to load without raising network concurrency.
const thumbnails = useThumbnailQueue(880)
const initialThumbnails = import.meta.server || useNuxtApp().isHydrating ? thumbnailLimit : 0

// Wait for the real row height (wrapped titles and tags vary) before skipping
// offscreen card contents. A single observer serves the whole library.
// Mobile WebKit can miss scroll-to-image and visibility callbacks inside a
// skipped card. Keep the normal touch layout and the same lazy-load queue.
const skipOffscreen = import.meta.client && CSS.supports('content-visibility', 'auto')
  && window.matchMedia('(hover: hover) and (pointer: fine)').matches
let cardSizes: ResizeObserver | undefined
const vMeasureCard: ObjectDirective<HTMLElement> = {
  mounted(card) {
    if (!skipOffscreen) return
    cardSizes ??= new ResizeObserver(entries => {
      for (const { target, contentRect } of entries) {
        if (!contentRect.height || !(target instanceof HTMLElement)) continue
        const size = `auto ${contentRect.height}px`
        if (target.style.containIntrinsicBlockSize === size) continue
        target.style.containIntrinsicBlockSize = size
        target.style.contentVisibility = 'auto'
      }
    })
    cardSizes.observe(card)
  },
  unmounted(card) { cardSizes?.unobserve(card) }
}
onBeforeUnmount(() => cardSizes?.disconnect())

const { uploads, uploading, completedIds, run } = useAdminPhotoUploads()
const { publication, publish } = useAdminPhotoPublication()
const selected = ref<string[]>([]), busy = ref(false), error = ref(''), message = ref(''), bulkCategory = ref('')
const keepCategories = ref(true)
const removal = shallowRef<AdminPhoto[]>([])
const removalError = ref('')
const dropzone = ref<InstanceType<typeof PhotoDropzone> | null>(null)
const library = ref<HTMLFieldSetElement | null>(null)
const dragId = ref<string | null>(null)
const statusFilters = [
  { value: 'published', label: '已发布' },
  { value: 'draft', label: '草稿' },
  { value: 'all', label: '全部' },
] as const
const statLabels = [
  { value: 'all', label: '张照片' },
  { value: 'published', label: '已发布' },
  { value: 'draft', label: '草稿' },
] as const
type StatusFilter = typeof statusFilters[number]['value']
const filter = ref<StatusFilter>('published')
const orderOptions = [
  { value: 'newest', label: '最近拍摄' },
  { value: 'oldest', label: '最早拍摄' },
  { value: 'manual', label: '手动排序' }
] as const
const order = computed(() => orderData.value?.galleryOrder ?? defaultGalleryOrder)
const manual = computed(() => order.value === 'manual')
const libraryPhotos = computed(() => orderGalleryPhotos(photos.value ?? [], order.value))
const camera = ref(''), location = ref(''), category = ref('')
const categoryCount = ref('')
const dateModes = [{ value: 'day', label: '单日' }, { value: 'range', label: '区间' }] as const
const dateMode = ref<'day' | 'range'>('day')
const start = ref(''), end = ref('')
const exifFilter = ref<'' | 'empty' | 'time' | 'camera' | 'exposure'>('')
const invalidDates = computed(() => dateMode.value === 'range' && !!end.value && start.value > end.value)
const narrowed = computed(() => Boolean(camera.value || location.value || category.value || categoryCount.value || start.value || end.value || exifFilter.value))
function matchesDate(photo: AdminPhoto) {
  // Match the date printed on the card, including manual corrections. Comparing
  // ISO calendar days as strings avoids shifting the date to another time zone.
  if (!start.value && !end.value) return true
  const day = photo.capturedOn
  if (!day || invalidDates.value) return false
  if (dateMode.value === 'day') return day === start.value
  return (!start.value || day >= start.value) && (!end.value || day <= end.value)
}
function matchesExif({ exif }: AdminPhoto) {
  switch (exifFilter.value) {
    case 'empty': return !exif || !Object.values(exif).some(Boolean)
    case 'time': return !exif?.capturedAt
    case 'camera': return !exif?.camera?.trim()
    case 'exposure': return !exif?.aperture || !exif.shutter || !exif.iso || !exif.focalLengthMm
    default: return true
  }
}
const modelOf = (photo: AdminPhoto) => cameraLabel(photo.exif?.camera) || ''
const placeOf = (photo: AdminPhoto) => photo.location?.trim() || ''
function uniqueValues(read: (photo: AdminPhoto) => string) {
  return [...new Set((photos.value ?? []).map(read).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}
const cameras = computed(() => uniqueValues(modelOf))
const locations = computed(() => uniqueValues(placeOf))
const countCategories = (photo: AdminPhoto) => new Set(photo.categorySlugs).size
const categoryCounts = computed(() => {
  // Keep zero and the selected count available after the last matching photo is filed.
  const counts = new Set((photos.value ?? []).map(countCategories))
  counts.add(0)
  if (categoryCount.value) counts.add(Number(categoryCount.value))
  return [...counts].sort((a, b) => a - b)
})
const usedCategories = computed(() => {
  const used = new Set(photos.value?.flatMap(photo => photo.categorySlugs ?? []))
  return categories.value?.filter(item => used.has(item.slug)) ?? []
})
const stats = computed(() => {
  if (!photos.value || loadError.value) return null
  return {
    all: photos.value.length,
    draft: photos.value.filter(photo => photo.status === 'draft').length,
    published: photos.value.filter(photo => photo.status === 'published').length,
  }
})
const visiblePhotos = computed(() => libraryPhotos.value.filter(photo =>
  (filter.value === 'all' || photo.status === filter.value) &&
  matchesDate(photo) && matchesExif(photo) &&
  (!camera.value || modelOf(photo) === camera.value) &&
  (!location.value || placeOf(photo) === location.value) &&
  (!categoryCount.value || countCategories(photo) === Number(categoryCount.value)) &&
  (!category.value || (category.value === '_none' ? !photo.categorySlugs?.length : photo.categorySlugs?.includes(category.value)))
))
const visibleIndex = computed(() => new Map(visiblePhotos.value.map((photo, index) => [photo.id, index])))
const selectable = computed(() => new Set(visiblePhotos.value.filter(photo => photo.processingStatus === 'ready').map(photo => photo.id)))
const selectedIds = computed(() => new Set(selected.value))
const visibleSelection = computed(() => selected.value.filter(id => selectable.value.has(id)))
const allSelected = computed(() => selectable.value.size > 0 && selectable.value.size === visibleSelection.value.length)
const restricted = computed(() => busy.value || uploading.value || loadPending.value || Boolean(loadError.value))

onBeforeRouteLeave(to => {
  removal.value = []
  // A single-photo edit ends the previous batch, including auto-selected uploads.
  if (to.path.startsWith('/admin/photos/')) selected.value = []
})

watch(dateMode, mode => { if (mode === 'day') end.value = '' }, { flush: 'sync' })
watch([filter, camera, location, category, categoryCount, dateMode, start, end, exifFilter], () => {
  selected.value = []
  keepCategories.value = true
  dragId.value = null
}, { flush: 'sync' })
function clearDetails() {
  camera.value = location.value = category.value = categoryCount.value = ''
  exifFilter.value = ''
  start.value = end.value = ''
  dateMode.value = 'day'
}
function clearFilters() {
  clearDetails()
  filter.value = 'all'
}
async function setOrder(galleryOrder: GalleryOrder) {
  if (!orderData.value || restricted.value || galleryOrder === order.value) return
  busy.value = true
  error.value = message.value = ''
  dragId.value = null
  try {
    await $fetch('/api/admin/settings', { method: 'PUT', body: { galleryOrder } })
    orderData.value = { galleryOrder }
    announceGalleryOrder()
    message.value = '排序已保存，适用于摄影集所有分类'
  } catch {
    error.value = '排序未保存，已保留原顺序，请重试。'
  } finally {
    busy.value = false
  }
}
function selectAll() { selected.value = allSelected.value ? [] : [...selectable.value] }
function toggleCard(photo: AdminPhoto, event?: MouseEvent) {
  if (restricted.value || photo.processingStatus !== 'ready' || dragId.value) return
  if (event?.target instanceof Element && event.target.closest('button, a, label, input')) return
  selected.value = selectedIds.value.has(photo.id)
    ? selected.value.filter(id => id !== photo.id)
    : [...selected.value, photo.id]
}
watch(uploading, active => {
  if (active || !completedIds.value.length) return
  clearDetails()
  if (filter.value === 'published') filter.value = 'draft'
  selected.value = completedIds.value
  completedIds.value = []
}, { immediate: true })

function uploadFiles(files: File[]) {
  if (uploading.value || busy.value || !files.length) return
  if (files.length > 100) { error.value = '一次最多上传100张，请分批选择'; return }
  error.value = ''
  message.value = ''
  selected.value = []
  void run(files)
}
function photoOrientation({ width, height }: NonNullable<AdminPhoto['image']>) {
  return width > height ? '横拍' : width < height ? '竖拍' : '方形'
}
function requestRemoval(event: MouseEvent, photo?: AdminPhoto) {
  if (restricted.value || removal.value.length) return
  // WebKit does not focus tapped buttons. Give the dialog a return target.
  const trigger = event.currentTarget as HTMLButtonElement
  trigger.focus({ preventScroll: true })
  removalError.value = ''
  // Keep the confirmation preview and the submitted IDs tied to the same selection.
  const ids = new Set(visibleSelection.value)
  removal.value = photo ? [photo] : visiblePhotos.value.filter(item => ids.has(item.id))
}
async function apply(changes: Record<string, unknown>) {
  const removing = changes.status === 'deleted'
  const ids = removing ? removal.value.map(item => item.id) : visibleSelection.value
  if (restricted.value || !ids.length) return
  busy.value = true; error.value = ''; message.value = ''
  removalError.value = ''
  try {
    await $fetch('/api/admin/photos/bulk', { method: 'POST', body: { ids, changes } })
    if (removing) {
      removal.value = []
      selected.value = selected.value.filter(id => !ids.includes(id))
    }
    message.value = (removing ? '已移除 ' : '已更新 ') + ids.length + ' 张照片'
    await Promise.all([refresh(), refreshNuxtData('admin-settings')])
    selected.value = visibleSelection.value
  } catch (cause: any) {
    if (removing && removal.value.length) removalError.value = cause.data?.statusMessage || '移除失败，请重试。'
    else error.value = cause.data?.statusMessage || '操作失败，请刷新后重试'
  } finally { busy.value = false }
}
async function publishSelected() {
  if (restricted.value || !visibleSelection.value.length) return
  const titles = new Map(visiblePhotos.value.map(photo => [photo.id, photo.title]))
  const items = visibleSelection.value.map(id => ({ id, title: titles.get(id) ?? '' }))
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const skipped = await publish(items)
    if (skipped === items.length) message.value = `所选 ${items.length} 张照片均已发布，已跳过重复发布。`
    else if (skipped !== undefined) {
      const published = `已发布 ${items.length - skipped} 张照片`
      message.value = skipped ? `${published}，已跳过 ${skipped} 张已发布照片。` : published
    }
    await Promise.all([refresh(), refreshNuxtData('admin-settings')])
    selected.value = visibleSelection.value
  } finally { busy.value = false }
}
async function retry(id: string) {
  if (busy.value || uploading.value) return
  busy.value = true; error.value = ''
  try { await $fetch('/api/admin/photos/' + id + '/retry', { method: 'POST' }); await refresh() }
  catch (cause: any) { error.value = cause.data?.statusMessage || '处理失败，请重新上传原始照片' }
  finally { busy.value = false }
}
async function move(from: number, to: number, keyboard = false) {
  if (!manual.value || restricted.value || !photos.value || to < 0 || to >= visiblePhotos.value.length || from === to) return
  const ordered = [...visiblePhotos.value], [photo] = ordered.splice(from, 1)
  if (!photo) return
  ordered.splice(to, 0, photo)
  const visibleIds = new Set(ordered.map(item => item.id))
  let index = 0
  const ids = photos.value.map(item => visibleIds.has(item.id) ? ordered[index++]!.id : item.id)
  busy.value = true; error.value = ''; message.value = ''
  let moved = false
  try {
    photos.value = await $fetch<AdminPhoto[]>('/api/admin/photos/order', { method: 'PUT', body: { ids } })
    announceGalleryOrder()
    message.value = '已将「' + (photo.title || '未命名照片') + '」移至第 ' + (to + 1) + ' 张，顺序已保存。'
    moved = true
  }
  catch (cause: any) { error.value = cause.data?.statusMessage || '排序失败，请刷新后重试' }
  finally { busy.value = false }
  if (moved && keyboard) {
    await nextTick()
    Array.from(library.value?.querySelectorAll<HTMLElement>('[data-admin-photo-id]') ?? []).find(element => element.dataset.adminPhotoId === photo.id)?.focus()
  }
}
function moveFromKeyboard(event: KeyboardEvent, index: number) {
  if (!manual.value || event.target !== event.currentTarget || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
  event.preventDefault()
  void move(index, index + (event.key === 'ArrowUp' ? -1 : 1), true)
}
function drop(index: number) {
  const from = visiblePhotos.value.findIndex(photo => photo.id === dragId.value)
  dragId.value = null
  if (from >= 0) void move(from, index)
}
useAdminFeedback(message,error)
</script>
<template>
  <section>
    <div class="admin-heading">
      <div>
        <h1>照片管理<JournalDoodle kind="camera" /></h1>
        <p class="admin-description">一次上传多张照片，逐张编辑，或选好后一同发布。</p>
      </div>
    </div>
    <p v-if="error" role="alert" class="admin-error">{{ error }}</p>
    <div class="library-intake">
      <PhotoDropzone ref="dropzone" :uploading="uploading" :busy="busy" @files="uploadFiles" />
      <div class="admin-stats" role="group" aria-label="照片统计" :aria-busy="loadPending">
        <span v-for="stat in statLabels" :key="stat.value" class="admin-photo-stat" :data-stat="stat.value">
          <strong v-if="stats">{{ stats[stat.value] }}</strong>
          <span v-else-if="loadError" class="admin-count-unavailable" aria-label="暂不可用">—</span>
          <span v-else class="skeleton-block admin-count-placeholder" aria-hidden="true"></span>
          <span>{{ stat.label }}</span>
        </span>
        <span class="library-meter" :class="{ 'has-photos': stats?.all }">
          <span v-if="stats?.all" :style="{ width: (100 * stats.published / stats.all) + '%' }"></span>
        </span>
      </div>
    </div>
    <ul v-if="uploads.length" class="admin-upload-list" aria-label="照片上传队列">
      <li v-for="(item, index) in uploads" :key="index">
        <span>{{ item.file.name }}</span>
        <span :data-state="item.state">{{ item.state }} {{ item.progress ? item.progress + '%' : '' }}</span>
        <small v-if="item.error">{{ item.error }}</small>
        <NuxtLink v-if="item.existingPhoto" :to="'/admin/photos/' + item.existingPhoto.id">
          查看已有照片：{{ item.existingPhoto.title }}（{{ item.existingPhoto.status === 'published' ? '已发布' : '草稿' }}）
        </NuxtLink>
        <button v-if="item.state === '失败' && !uploading" class="admin-quiet" :disabled="busy" @click="uploadFiles([item.file])">重新上传</button>
      </li>
    </ul>
    <div class="library-heading">
      <JournalFilters aria-label="按发布状态筛选" :options="statusFilters" v-model="filter" :disabled="busy"/>
      <div class="library-order">
        <span><UiIcon name="calendar" />摄影集排序<small>全部分类</small></span>
        <button v-if="orderError" class="admin-secondary" type="button" @click="reloadOrder()">重新加载排序</button>
        <JournalFilters v-else aria-label="摄影集排序" :options="orderOptions" :model-value="order"
          :disabled="!orderData || restricted" @update:model-value="setOrder"/>
      </div>
      <p v-if="manual && visiblePhotos.length" id="photo-sort-help" class="admin-meta">
        <svg viewBox="0 0 16 20" width="14" height="18" fill="currentColor" aria-hidden="true">
          <path d="M3 2h3v3H3zm7 0h3v3h-3zM3 9h3v3H3zm7 0h3v3h-3zM3 16h3v3H3zm7 0h3v3h-3z"/>
        </svg>
        拖动卡片调整顺序，松开后自动保存。
        <span class="admin-sort-instructions">也可以聚焦卡片后，按向上或向下方向键调整前后顺序。</span>
      </p>
    </div>
    <fieldset v-if="photos?.length" class="library-filters admin-form" aria-label="组合筛选照片" :disabled="busy">
      <label>
        <span><UiIcon name="camera"/>相机 / 手机</span>
        <select v-model="camera" aria-label="按相机或手机型号筛选">
          <option value="">全部型号</option>
          <option v-for="model in cameras" :key="model" :value="model">{{ model }}</option>
        </select>
      </label>
      <label>
        <span><UiIcon name="pin"/>拍摄地点</span>
        <select v-model="location" aria-label="按拍摄地点筛选">
          <option value="">全部地点</option>
          <option v-for="place in locations" :key="place" :value="place">{{ place }}</option>
        </select>
      </label>
      <label>
        <span><UiIcon name="image"/>照片分类</span>
        <select v-model="category" aria-label="按照片分类筛选">
          <option value="">全部分类</option>
          <option v-for="item in usedCategories" :key="item.slug" :value="item.slug">{{ item.name }}</option>
          <option value="_none">未分类</option>
        </select>
      </label>
      <label>
        <span><UiIcon name="layers"/>分类数量</span>
        <select v-model="categoryCount" aria-label="按分类数量筛选">
          <option value="">不限数量</option>
          <option v-for="count in categoryCounts" :key="count" :value="String(count)">{{ count }} 个</option>
        </select>
      </label>
      <label>
        <span><UiIcon name="aperture"/>EXIF 信息</span>
        <select v-model="exifFilter" aria-label="按 EXIF 信息筛选">
          <option value="">全部照片</option>
          <option value="empty">无 EXIF</option>
          <option value="time">缺拍摄时间</option>
          <option value="camera">缺相机型号</option>
          <option value="exposure">拍摄参数不全</option>
        </select>
      </label>
      <div class="library-date">
        <span><UiIcon name="calendar"/>拍摄日期</span>
        <JournalFilters aria-label="日期筛选方式" :options="dateModes" v-model="dateMode" :disabled="busy"/>
        <div class="library-dates">
          <input type="date" v-model="start" :aria-label="dateMode === 'day' ? '指定拍摄日期' : '开始日期'"
            :max="end || undefined" :aria-invalid="invalidDates">
          <template v-if="dateMode === 'range'">
            <span>至</span>
            <input type="date" v-model="end" aria-label="结束日期" :min="start || undefined" :aria-invalid="invalidDates">
          </template>
        </div>
      </div>
      <div class="library-results">
        <span aria-live="polite">找到 <strong>{{ visiblePhotos.length }}</strong> 张</span>
        <button class="admin-quiet" type="button" :disabled="!narrowed && filter === 'all'" @click="clearFilters">重置筛选</button>
      </div>
    </fieldset>
    <PhotoActionDock>
      <fieldset class="admin-library-controls" aria-label="批量操作" :disabled="restricted" :data-active="visibleSelection.length > 0">
        <div class="library-selection">
          <label class="admin-check">
            <input type="checkbox" aria-label="全选可用照片" :checked="allSelected" :indeterminate="visibleSelection.length > 0 && !allSelected" :disabled="!selectable.size" @change="selectAll">
            <span>全选<span class="selection-detail">可用照片</span></span>
          </label>
          <span class="admin-meta" aria-live="polite">已选 {{ visibleSelection.length }} 张</span>
        </div>
        <div class="library-filing">
          <label class="admin-bulk-category">
            <span class="admin-sort-instructions">统一分类</span>
            <select v-model="bulkCategory" aria-label="统一分类">
              <option value="">选择分类</option>
              <option v-for="category in categories?.filter(item => item.active)" :key="category.slug" :value="category.slug">{{ category.name }}</option>
            </select>
          </label>
          <label class="admin-check"><input v-model="keepCategories" type="checkbox">保留原分类</label>
          <button class="admin-secondary" :disabled="!visibleSelection.length || !bulkCategory"
            :aria-label="keepCategories ? '应用所选分类' : '替换原有分类'"
            @click="apply(keepCategories ? { addCategorySlug: bulkCategory } : { categorySlugs: [bulkCategory] })">
            <span>{{ keepCategories ? '应用' : '替换' }}<span class="action-detail">{{ keepCategories ? '所选分类' : '原有分类' }}</span></span>
          </button>
        </div>
        <div class="library-actions">
          <button type="button" class="admin-primary library-remove" aria-label="移除所选" aria-haspopup="dialog" :disabled="!visibleSelection.length" @click="requestRemoval($event)">
            <UiIcon name="trash"/><span>移除<span class="action-detail">所选</span></span>
          </button>
          <button class="admin-secondary" aria-label="撤回所选" :disabled="!visibleSelection.length" @click="apply({ status: 'draft' })">
            <span>撤回<span class="action-detail">所选</span></span>
          </button>
          <button class="admin-primary" aria-label="发布所选" :disabled="!visibleSelection.length" @click="publishSelected">
            <span>发布<span class="action-detail">所选</span></span>
          </button>
        </div>
      </fieldset>
    </PhotoActionDock>
    <AdminPhotoPublicationProgress v-if="publication" :batch="publication" @dismiss="publication = null" />
    <UiSkeleton v-if="!photos && !loadError" variant="gallery" label="正在加载照片档案" :count="6"/>
    <UiEmptyState v-else-if="loadError" art="error" title="照片档案暂未加载。" description="照片仍然保留着，重新连接后即可继续整理。"><button class="admin-secondary" @click="refresh()">重新加载照片档案</button></UiEmptyState>
    <!-- Keep decoded cards mounted across filters. Hidden cards are excluded
         from keyboard ordering and every bulk action via visibleIndex. -->
    <fieldset v-else-if="photos?.length" v-show="visiblePhotos.length" ref="library" class="admin-photo-grid admin-photo-library" :disabled="restricted" :aria-busy="busy || uploading">
      <div
        v-for="photo in libraryPhotos"
        v-show="visibleIndex.has(photo.id)"
        :key="photo.id"
        v-memo="[photo, visibleIndex.get(photo.id), selectedIds.has(photo.id), restricted, manual, dragId === photo.id, categoryBySlug]"
        class="photo-cell"
      >
        <article
          v-measure-card
          class="admin-photo-card"
          :data-selected="selectedIds.has(photo.id)"
          :data-selectable="!restricted && photo.processingStatus === 'ready'"
          :data-dragging="dragId === photo.id"
          :data-admin-photo-id="photo.id"
          tabindex="0"
          :aria-labelledby="'admin-photo-title-' + photo.id"
          :aria-describedby="manual ? 'photo-sort-help' : undefined"
          :draggable="manual && !restricted"
          @click="toggleCard(photo, $event)"
          @keydown="moveFromKeyboard($event, visibleIndex.get(photo.id)!)"
          @dragstart="dragId = photo.id"
          @dragend="dragId = null"
          @dragover.prevent
          @drop.prevent="drop(visibleIndex.get(photo.id)!)"
        >
          <UiProgressiveImage v-if="photo.image" :queue="thumbnails" :show-placeholder="false" :loading="(visibleIndex.get(photo.id) ?? Infinity) < initialThumbnails ? 'eager' : 'lazy'"
            :src="thumbnailSrc(photo.image)" :fallback-src="photo.image.src" :alt="photo.image.alt" :width="photo.image.width" :height="photo.image.height"/>
          <div v-else class="admin-photo-failed">
            {{ photo.error || '图片处理失败' }}
            <button class="admin-secondary" @click="retry(photo.id)">重试处理</button>
          </div>
          <label class="admin-check library-pick">
            <input type="checkbox" :checked="selectedIds.has(photo.id)" @change="toggleCard(photo)" :value="photo.id" :disabled="photo.processingStatus !== 'ready'" :aria-label="'选择照片：' + (photo.title || photo.id)">
            <span v-if="selectedIds.has(photo.id)" class="admin-selection-label">已选择</span>
          </label>
          <span class="admin-photo-status" :data-status="photo.status">{{ photo.status === 'published' ? '已发布' : '草稿' }}</span>
          <div class="admin-photo-fields">
            <div class="library-photo-heading">
              <h2 :id="'admin-photo-title-' + photo.id">{{ photo.title || '未命名照片' }}</h2>
              <span v-if="photo.status === 'published' || photo.likeCount" data-photo-likes><UiIcon name="heart"/>{{ photo.likeCount ?? 0 }} 赞</span>
            </div>
            <p v-if="photo.capturedOn || photo.location" class="admin-meta">{{ [photo.capturedOn, photo.location].filter(Boolean).join(' · ') }}</p>
            <div v-if="photo.image && photo.image.width > 0 && photo.image.height > 0" class="admin-photo-dimensions">
              <span class="admin-photo-dimensions__frame" aria-hidden="true" :data-orientation="photoOrientation(photo.image)" />
              <span>{{ photo.image.width }} × {{ photo.image.height }} px</span>
              <span class="admin-photo-dimensions__orientation">{{ photoOrientation(photo.image) }}</span>
            </div>
            <div class="photo-tags" role="group" aria-label="照片分类">
              <span v-for="tag in photo.categorySlugs" :key="tag" class="photo-tag" :data-disabled="categoryBySlug.get(tag)?.active === false">
                <UiCategoryLabel :name="categoryBySlug.get(tag)?.name || tag" />
                <span v-if="categoryBySlug.get(tag)?.active === false">（已停用）</span>
              </span>
              <span v-if="!photo.categorySlugs?.length" class="photo-tag unfiled">未分类</span>
            </div>
            <div class="admin-row-actions">
              <button class="admin-secondary" @click="navigateTo('/admin/photos/' + photo.id)"><UiIcon name="edit"/>编辑</button>
              <a v-if="photo.status === 'published'" :href="'/gallery?photo=' + photo.id" target="_blank" rel="noopener" class="admin-action-link"><UiIcon name="eye"/>查看</a>
              <button type="button" class="admin-quiet" aria-haspopup="dialog" @click.stop="requestRemoval($event, photo)"><UiIcon name="trash"/>移除</button>
            </div>
          </div>
        </article>
      </div>
    </fieldset>
    <UiEmptyState v-else class="admin-empty" art="photos" title="从第一张照片开始。" description="一次选择多张照片，上传后就能慢慢整理。"><button type="button" class="admin-primary" :disabled="uploading || busy" @click="dropzone?.open()"><UiIcon name="upload"/>选择照片</button></UiEmptyState>
    <PhotoRemovalDialog v-if="removal.length" :photos="removal" :busy="busy" :error="removalError"
      @cancel="removal = []" @confirm="apply({ status: 'deleted' })" />
    <p v-if="invalidDates" class="admin-error" role="alert">开始日期不能晚于结束日期</p>
    <UiEmptyState v-else-if="!loadError && photos?.length && !visiblePhotos.length && narrowed" class="admin-empty" art="photos"
      title="没有符合条件的照片。" description="试试放宽日期范围，或调整其他筛选条件。">
      <button type="button" class="admin-secondary" @click="clearFilters">清除所有筛选</button>
    </UiEmptyState>
    <UiEmptyState v-else-if="!loadError && photos?.length && !visiblePhotos.length" class="admin-empty" art="photos"
      :title="filter === 'draft' ? '还没有草稿。' : '还没有已发布照片。'"
      :description="filter === 'draft' ? '新上传的照片会先保存在草稿。' : '可以在草稿中选择照片发布。'">
      <button type="button" class="admin-secondary" @click="clearFilters">查看全部照片</button>
    </UiEmptyState>
    <UiBackToTop />
  </section>
</template>

<style scoped>
.library-intake {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(18rem, 1fr);
  gap: 1.2rem;
}
.library-intake .photo-dropzone { min-width: 0; gap: clamp(1rem, 2.7vw, 2.5rem); }
.library-intake :deep(.upload-action) { white-space: nowrap; }
.library-intake :deep(.upload-scene) { width: clamp(8rem, 13vw, 12rem); }
.admin-stats {
  --published: #75ac96;
  --draft: var(--journal-honey, #ebb96c);
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-content: center;
  gap: 1.15rem .5rem;
  margin: 0;
  padding: 1.35rem;
  border-radius: 1.6rem;
  background: var(--color-surface);
}
.admin-photo-stat {
  display: grid;
  justify-items: center;
  align-items: center;
  gap: .3rem;
  white-space: nowrap;
  font-size: .87rem;
}
.admin-photo-stat strong {
  margin: 0;
  font-size: clamp(1.6rem, 2.4vw, 2.1rem);
  font-weight: 550;
  line-height: 1.25;
}
.admin-photo-stat:not(:first-child) > span:last-child::before {
  content: '';
  display: inline-block;
  width: .5rem;
  height: .5rem;
  border-radius: 50%;
  margin-inline-end: .35rem;
  vertical-align: .1rem;
  background-color: var(--published);
}
.admin-photo-stat[data-stat="draft"] > span:last-child::before { background-color: var(--draft); }
.admin-count-placeholder, .admin-count-unavailable { width: 2rem; height: 2rem; }
.library-meter {
  display: flex;
  grid-column: 1 / -1;
  height: .55rem;
  margin-inline: .5rem;
  overflow: hidden;
  border-radius: 1rem;
  background-color: var(--color-line);
}
.library-meter.has-photos { background-color: var(--draft); }
.library-meter span { background-color: var(--published); }
.admin-upload-list {
  padding: .5rem 1.25rem;
  max-height: 15rem;
  overflow-y: auto;
  overflow-wrap: anywhere;
  font-size: .9rem;
  border: 1px solid var(--color-line);
  border-radius: 1rem;
  background: var(--glass-fill);
}
.admin-upload-list li:last-child { border: none; }
.admin-upload-list [data-state="完成"] { color: var(--ui-success); }
.admin-upload-list small, .admin-upload-list [data-state="失败"] { color: var(--ui-danger); }
.library-heading, .library-selection, .library-actions, .library-filing, #photo-sort-help {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: .6rem;
}
.library-heading { justify-content: space-between; margin: 1.5rem 0 .85rem; }
#photo-sort-help { flex-basis: 100%; margin: 0; font-size: .85rem; }
.library-order, .library-order > span, .library-filters label > span {
  display: flex;
  align-items: center;
  gap: .45rem;
}
.library-order { gap: .9rem; flex-wrap: wrap; font-size: .9rem; }
.library-order small { color: var(--color-muted); font-size: .8rem; }
.library-filters {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) repeat(3, minmax(0, 1fr));
  gap: 1rem;
  width: 100%;
  min-width: 0;
  margin: 0 0 .75rem;
  padding: 1rem 1.2rem;
  border: 1px solid var(--color-line);
  border-radius: 1.4rem;
  background: linear-gradient(115deg, #87b9a313, transparent 65%, #e9b67812), var(--color-surface);
}
.library-filters label, .library-filters select { min-width: 0; }
.library-filters label { gap: .4rem; }
.library-filters label > span { font-size: .86rem; font-weight: 550; }
.library-filters select { width: 100%; min-height: 2.7rem; text-overflow: ellipsis; }
.library-filters .ui-icon, .library-order .ui-icon { color: var(--color-accent); width: 1.1rem; height: 1.1rem; }
.library-date, .library-date > span, .library-dates, .library-results {
  display: flex; align-items: center; gap: .8rem; min-width: 0;
}
.library-date { grid-column: 1 / -2; flex-wrap: wrap; }
.library-date > span { gap: .45rem; font-size: .86rem; font-weight: 550; }
.library-date :deep(.admin-status-filter) { padding: .16rem; }
.library-date :deep(.admin-status-filter button) { min-height: 2.15rem; padding: .3rem .85rem; font-size: .88rem; }
.library-dates { gap: .55rem; color: var(--color-muted); font-size: .9rem; }
.library-filters .library-dates input[type="date"] {
  width: 11rem; min-width: 0; min-height: 2.7rem;
  padding: .48rem .7rem; border-radius: .95rem; font-size: .94rem;
  font-variant-numeric: tabular-nums;
}
.library-dates input::-webkit-calendar-picker-indicator { cursor: pointer; opacity: .72; }
.library-dates input[aria-invalid="true"] { border-color: var(--ui-danger); }
.library-results {
  flex-wrap: wrap; justify-content: flex-end; gap: .4rem;
  color: var(--color-muted); font-size: .88rem; font-variant-numeric: tabular-nums;
}
.library-results > * { white-space: nowrap; }
.library-results strong { font-size: 1rem; color: var(--color-text); }
.library-results button { font-size: .88rem; min-height: 2.7rem; }
/* Show cached pixels as soon as the browser paints them, even before hydration. */
.admin-photo-library :deep([data-image-state="loading"] img[src]) { opacity: 1; color: transparent; }
.admin-library-controls {
  background: var(--color-surface);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
  box-shadow: inset 0 1px 0 var(--glass-edge), 0 5px 18px color-mix(in srgb, var(--shadow-ink) 8%, transparent);
  justify-content: space-between;
  margin: 0;
  gap: .8rem;
  padding: .9rem 1.15rem;
  min-width: 0;
  border-radius: 1.4rem;
}
.admin-library-controls[data-active="true"] {
  background-color: color-mix(in srgb, #88c3a8 12%, var(--color-surface));
  border-color: color-mix(in srgb, #88c3a8 60%, var(--color-line));
}
.library-selection .admin-check { margin: 0; font-size: .93rem; }
.library-selection .admin-meta { min-width: 4.9rem; font-variant-numeric: tabular-nums; }
.library-selection input:indeterminate::before {
  content: '';
  position: absolute;
  top: 45%;
  inset-inline: 3px;
  height: 2px;
  background: var(--color-accent);
}
.library-filing { flex: 1; }
.library-filing .admin-check { margin: 0 .25rem; font-size: .9rem; white-space: nowrap; }
.admin-bulk-category select { width: 10rem; min-height: 2.75rem; }
.library-actions .library-remove {
  background: var(--ui-danger);
  border-color: var(--ui-danger);
  color: var(--color-elevated);
  touch-action: manipulation;
}
.library-actions .library-remove:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ui-danger) 88%, var(--color-text));
}
.admin-quiet[aria-haspopup="dialog"] { touch-action: manipulation; min-height: 44px; }
.admin-photo-library {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  margin-top: 1.2rem;
  min-width: 0;
}
/* Isolate thumbnail/hover repaints at the cell boundary. Leave room for the
   shadow, keyboard focus and selection ring when the grid stretches a row. */
.photo-cell { display: grid; grid-template-columns: minmax(0, 1fr); }
@supports (overflow-clip-margin: 12px) {
  .photo-cell { contain: paint; overflow-clip-margin: 12px; }
}
.admin-photo-card {
  contain: layout paint style;
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: .5rem;
  border-radius: 1.55rem;
  background: var(--color-surface);
  box-shadow: inset 0 1px 0 var(--glass-edge), var(--card-shadow);
  scroll-margin-top: var(--workspace-sticky);
}
.admin-photo-card > .progressive-image, .admin-photo-failed {
  aspect-ratio: 1.35;
  height: auto;
  border-radius: 1.1rem;
}
.admin-photo-card > .progressive-image { contain: strict; }
.admin-photo-card :deep(.progressive-image img) { position: absolute; inset: 0; width: 100%; height: 100%; transition: none; }
.admin-photo-failed {
  padding: 3.3rem 1rem 1rem;
  align-content: center;
  background: color-mix(in srgb, var(--ui-danger) 6%, var(--color-elevated));
  overflow-wrap: anywhere;
}
.library-pick, .admin-photo-card > .admin-photo-status {
  position: absolute;
  top: 1.05rem;
  margin: 0;
  box-shadow: 0 2px 8px #172c2226;
}
.library-pick {
  left: 1.05rem;
  padding: .35rem;
  background: var(--color-elevated);
  border-radius: .75rem;
}
.admin-photo-card > .admin-photo-status { right: 1.05rem; }
.library-pick .admin-selection-label { font-size: .78rem; padding-inline-end: .25rem; }
.admin-photo-fields { display: flex; flex-direction: column; flex: 1; gap: .45rem; padding: .85rem .55rem .25rem; border: 0; }
.admin-photo-fields .admin-meta { font-size: .84rem; overflow-wrap: anywhere; margin: 0; }
.photo-tags { display: flex; flex-wrap: wrap; gap: .35rem; }
.photo-tag {
  max-width: 100%;
  padding: .16rem .6rem;
  border-radius: 1rem;
  border: 1px solid color-mix(in srgb, var(--ui-success) 18%, transparent);
  color: var(--ui-success);
  background: color-mix(in srgb, var(--ui-success) 8%, transparent);
  font-size: .8rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.photo-tag.unfiled, .photo-tag[data-disabled="true"] {
  color: var(--color-muted);
  background: transparent;
  border: 1px dashed var(--color-line);
}
.library-photo-heading { display: flex; align-items: baseline; justify-content: space-between; gap: .45rem; }
.library-photo-heading h2 { min-width: 0; overflow-wrap: anywhere; }
.library-photo-heading [data-photo-likes] {
  display: inline-flex; align-items: center; gap: .25rem; white-space: nowrap;
  color: var(--color-muted); font-size: .82rem; font-variant-numeric: tabular-nums;
}
.library-photo-heading .ui-icon { width: 1rem; height: 1rem; fill: currentColor; color: color-mix(in srgb, var(--journal-blossom) 64%, var(--color-text)); }
.admin-photo-fields .admin-row-actions { margin-top: auto; padding-top: .5rem; gap: .3rem; }
.admin-photo-fields .admin-row-actions > * { gap: .35rem; padding-inline: .55rem; font-size: .88rem; transition: none; }
.admin-photo-fields .admin-row-actions > :hover:not(:disabled) { transform: none; }
.admin-photo-fields .admin-row-actions .admin-quiet { margin-left: auto; }
.admin-photo-card[data-selectable='true'] { cursor: pointer; }
.admin-photo-dimensions {
  display: inline-flex;
  align-items: center;
  align-self: start;
  flex-wrap: wrap;
  gap: .22rem .5rem;
  border: 1px solid var(--color-line);
  border-radius: 9px;
  padding: .26rem .5rem;
  color: var(--color-muted);
  background: color-mix(in srgb, var(--color-elevated) 55%, transparent);
  font-size: .78rem;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}
.admin-photo-dimensions__frame { width: 1em; height: .71em; border: 1px solid currentColor; border-radius: 2px; }
.admin-photo-dimensions__frame[data-orientation='竖拍'] { width: .71em; height: 1em; }
.admin-photo-dimensions__frame[data-orientation='方形'] { width: .83em; height: .83em; }
.admin-photo-dimensions__orientation { border-inline-start: 1px solid var(--color-line); padding-inline-start: .5rem; }

@media (max-width: 1060px) {
  .library-date { grid-column: 1 / -1; }
  .library-results { grid-column: 1 / -1; justify-content: space-between; }
  .library-intake { grid-template-columns: minmax(0, 1fr); gap: .8rem; }
  .admin-stats { padding: .9rem; gap: .65rem; }
  .admin-photo-stat { display: flex; flex-wrap: wrap; justify-content: center; gap: .4rem; }
  .library-meter { margin-inline: 1rem; height: .35rem; }
  .library-selection { width: 100%; justify-content: space-between; }
}
@media (min-width: 741px) and (max-width: 920px) {
  .library-filters { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .library-results { grid-area: 2 / 3; align-self: end; }
  .library-filing { flex-basis: 100%; }
  .admin-bulk-category { flex: 1; }
  .admin-bulk-category select { width: 100%; max-width: none; }
  .library-actions { margin-left: auto; }
}
@media (max-width: 740px) {
  .library-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; padding: .9rem; }
  .library-filters > label:last-of-type { grid-column: 1 / -1; }
  .library-date { justify-content: space-between; gap: .6rem; }
  .library-dates { width: 100%; gap: .4rem; }
  .library-filters .library-dates input[type="date"] { flex: 1; width: 0; padding: .35rem .45rem; font-size: .88rem; }
  .library-dates input::-webkit-date-and-time-value { text-align: left; min-height: 1.5em; }
  .library-order { width: 100%; justify-content: space-between; gap: .4rem; }
  .library-intake .photo-dropzone { display: grid; grid-template-columns: auto 1fr; gap: .65rem; padding: 1.25rem; }
  .library-intake :deep(.upload-scene) { width: clamp(4.5rem, 22vw, 8rem); }
  .library-intake :deep(.upload-copy) { text-align: left; }
  .library-intake :deep(.upload-action) { grid-column: 1 / -1; width: 100%; padding-block: .6rem; }
  .admin-library-controls {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: .55rem;
    padding: .75rem;
  }
  .library-selection { justify-content: start; gap: .5rem; }
  .library-selection .admin-meta { min-width: 0; }
  .library-actions { grid-column: 1 / -1; flex-wrap: nowrap; }
  .library-filing { display: contents; }
  .library-filing .admin-check { grid-area: 1 / 2; justify-self: end; margin: 0; }
  .admin-bulk-category { min-width: 0; }
  .admin-bulk-category select { width: 100%; min-width: 0; max-width: none; }
  .library-actions button { flex: 1; padding-inline: .3rem; }
}
@media (max-width: 600px) {
  .selection-detail { display: none; }
  .admin-stats { gap: .5rem; }
  .library-heading { margin-top: 1rem; justify-content: center; }
  .admin-photo-stat { flex-direction: column; }
  .library-actions { gap: .25rem; }
  .library-actions button { font-size: .85rem; }
  .library-meter { margin-inline: .5rem; }
}
@media (max-width: 380px) {
  .library-remove .ui-icon { display: none; }
  .library-filing button, .library-actions button { padding-inline: .25rem; font-size: .82rem; }
  .library-selection .admin-check, .library-filing .admin-check, .library-selection .admin-meta { font-size: .8rem; }
}
/* The available space is the gap between the navigation and theme controls,
   not the whole viewport. Keep every action directly accessible. */
@container photo-tools (min-width: 0px) {
  .admin-library-controls {
    flex-wrap: nowrap;
    gap: .75rem;
    max-width: 68rem;
    margin-inline: auto;
    padding: .45rem .65rem .45rem .95rem;
    border-radius: 1.25rem;
    box-shadow: inset 0 1px 0 var(--glass-edge);
    white-space: nowrap;
  }
  .library-selection, .library-filing, .library-actions { width: auto; flex-wrap: nowrap; gap: .5rem; }
  .library-selection .admin-meta { min-width: 0; }
  .library-filing { flex: 1 1 auto; min-width: 0; }
  .library-filing .admin-check { margin: 0; }
  .admin-bulk-category { flex: 1; min-width: 0; max-width: 12rem; }
  .admin-library-controls .admin-bulk-category select {
    width: 100%;
    min-width: 0;
    max-width: none;
    min-height: 2.4rem;
    padding-block: .25rem;
    border-radius: .8rem;
    font-size: .88rem;
    text-overflow: ellipsis;
  }
  .admin-library-controls button { min-height: 2.4rem; padding: .38rem .8rem; font-size: .88rem; }
  .admin-library-controls .admin-check { gap: .4rem; font-size: .87rem; }
}
@container photo-tools (max-width: 930px) {
  .selection-detail, .action-detail { display: none; }
  .admin-library-controls { gap: .55rem; padding-inline: .65rem; }
  .admin-library-controls button { padding-inline: .65rem; }
  .library-actions, .library-filing { gap: .35rem; }
}
@container photo-tools (max-width: 670px) {
  .library-remove .ui-icon { display: none; }
  .admin-library-controls button { padding-inline: .5rem; }
}
@container photo-tools (max-width: 599px) {
  .admin-library-controls {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: .25rem .5rem;
    padding: .2rem .5rem;
    border-radius: 1rem;
  }
  .library-actions { grid-area: 1 / 2; justify-self: end; margin: 0; }
  .library-filing { grid-area: 2 / 1 / 3 / -1; }
  .admin-bulk-category { max-width: none; }
  .admin-library-controls button, .admin-library-controls .admin-bulk-category select {
    height: 1.8rem;
    min-height: 0;
    font-size: .82rem;
    padding-block: 0;
  }
  .admin-library-controls .admin-meta, .admin-library-controls .admin-check { font-size: .8rem; }
}
@container photo-tools (max-width: 360px) {
  .admin-library-controls { gap: .25rem; }
  .admin-library-controls button { padding-inline: .45rem; }
  .library-actions, .library-selection { gap: .25rem; }
}
</style>
