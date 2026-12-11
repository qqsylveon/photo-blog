<script setup lang="ts">
import type { AdminCategory, AdminPhoto } from '../../../shared/types/admin'
import { useAdminPhotoPublication } from '~/composables/useAdminPhotoPublication'
import { adminPhotoLibraryKey, useAdminPhotoUploads } from '~/composables/useAdminPhotoUploads'
import PhotoDropzone from '~/components/admin/PhotoDropzone.vue'

defineOptions({ name: 'AdminPhotoLibrary' })
definePageMeta({ layout: 'admin', middleware: 'admin', keepalive: true, scrollToTop: false })
const { data: photos, pending: loadPending, error: loadError, refresh } = await useFetch<AdminPhoto[]>('/api/admin/photos', { key: adminPhotoLibraryKey, lazy: true })
const { data: categories } = await useFetch<AdminCategory[]>('/api/admin/categories', { key: 'photo-category-options', lazy: true })
const { uploads, uploading, completedIds, run } = useAdminPhotoUploads()
const { publication, publish } = useAdminPhotoPublication()
const selected = ref<string[]>([]), busy = ref(false), error = ref(''), message = ref(''), bulkCategory = ref('')
const dropzone = ref<InstanceType<typeof PhotoDropzone> | null>(null)
const library = ref<HTMLFieldSetElement | null>(null)
const dragId = ref<string | null>(null)
const statusFilters = [
  { value: 'all', label: '全部' },
  { value: 'draft', label: '草稿' },
  { value: 'published', label: '已发布' },
] as const
const statLabels = [
  { value: 'all', label: '张照片' },
  { value: 'published', label: '已发布' },
  { value: 'draft', label: '草稿' },
] as const
type StatusFilter = typeof statusFilters[number]['value']
const filter = ref<StatusFilter>('all')
const stats = computed(() => {
  if (!photos.value || loadPending.value || loadError.value) return null
  return {
    all: photos.value.length,
    draft: photos.value.filter(photo => photo.status === 'draft').length,
    published: photos.value.filter(photo => photo.status === 'published').length,
  }
})
const visiblePhotos = computed(() => (photos.value ?? []).filter(photo => filter.value === 'all' || photo.status === filter.value))
const selectable = computed(() => visiblePhotos.value.filter(photo => photo.processingStatus === 'ready').map(photo => photo.id))
const visibleSelection = computed(() => selected.value.filter(id => selectable.value.includes(id)))
const allSelected = computed(() => selectable.value.length > 0 && selectable.value.length === visibleSelection.value.length)
const restricted = computed(() => busy.value || uploading.value || loadPending.value || Boolean(loadError.value))

onBeforeRouteLeave(to => {
  // A single-photo edit ends the previous batch, including auto-selected uploads.
  if (to.path.startsWith('/admin/photos/')) selected.value = []
})

function setFilter(value: StatusFilter) {
  if (filter.value === value) return
  filter.value = value
  selected.value = []
  dragId.value = null
}
function selectAll() { selected.value = allSelected.value ? [] : [...selectable.value] }
function toggleCard(photo: AdminPhoto, event: MouseEvent) {
  if (restricted.value || photo.processingStatus !== 'ready' || dragId.value) return
  if (event.target instanceof Element && event.target.closest('button, a, label, input')) return
  selected.value = selected.value.includes(photo.id)
    ? selected.value.filter(id => id !== photo.id)
    : [...selected.value, photo.id]
}
watch(uploading, active => {
  if (active || !completedIds.value.length) return
  if (filter.value === 'published') setFilter('draft')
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
async function apply(changes: Record<string, unknown>, ids = visibleSelection.value) {
  if (restricted.value || !ids.length) return
  if (changes.status === 'deleted' && !window.confirm('移除选中的照片？原始文件仍会保留。')) return
  busy.value = true; error.value = ''; message.value = ''
  try {
    await $fetch('/api/admin/photos/bulk', { method: 'POST', body: { ids, changes } })
    message.value = '已更新 ' + ids.length + ' 张照片'
    if (changes.status === 'deleted') selected.value = selected.value.filter(id => !ids.includes(id))
    await Promise.all([refresh(), refreshNuxtData('admin-settings')])
    selected.value = visibleSelection.value
  } catch (cause: any) { error.value = cause.data?.statusMessage || '操作失败，请刷新后重试' }
  finally { busy.value = false }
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
  if (restricted.value || !photos.value || to < 0 || to >= visiblePhotos.value.length || from === to) return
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
  if (event.target !== event.currentTarget || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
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
    <div class="admin-heading"><div><p class="admin-kicker">我的影像档案</p><h1>照片管理</h1><p class="admin-description">每张照片独立整理。一次可以上传多张，随后分别编辑或多选发布。</p></div></div>
    <p v-if="error" role="alert" class="admin-error">{{ error }}</p>
    <div class="admin-stats" role="group" aria-label="照片统计" :aria-busy="loadPending">
      <span v-for="stat in statLabels" :key="stat.value" class="admin-photo-stat">
        <strong v-if="stats">{{ stats[stat.value] }}</strong>
        <span v-else-if="loadError" class="admin-count-unavailable" aria-label="暂不可用">—</span>
        <span v-else class="skeleton-block admin-count-placeholder" aria-hidden="true"></span>
        {{ stat.label }}
      </span>
    </div>
    <PhotoDropzone ref="dropzone" :uploading="uploading" :busy="busy" @files="uploadFiles" />
    <ul v-if="uploads.length" class="admin-upload-list" aria-label="照片上传队列"><li v-for="(item,index) in uploads" :key="index"><span>{{ item.file.name }}</span><span>{{ item.state }} {{ item.progress ? item.progress + '%' : '' }}</span><small v-if="item.error">{{ item.error }}</small><NuxtLink v-if="item.existingPhoto" :to="'/admin/photos/' + item.existingPhoto.id">查看已有照片：{{ item.existingPhoto.title }}（{{ item.existingPhoto.status === 'published' ? '已发布' : '草稿' }}）</NuxtLink><button v-if="item.state === '失败' && !uploading" class="admin-quiet" :disabled="busy" @click="uploadFiles([item.file])">重新上传</button></li></ul>
    <div class="admin-status-filter" role="group" aria-label="按发布状态筛选">
      <button v-for="option in statusFilters" :key="option.value" type="button" :disabled="busy" :aria-pressed="filter === option.value" @click="setFilter(option.value)">
        {{ option.label }}
      </button>
    </div>
    <fieldset class="admin-library-controls" :disabled="restricted">
      <label class="admin-check"><input type="checkbox" :checked="allSelected" :disabled="!selectable.length" @change="selectAll">全选可用照片</label><span class="admin-meta">已选 {{ visibleSelection.length }} 张</span>
      <button class="admin-primary" :disabled="!visibleSelection.length" @click="publishSelected">发布所选</button><button class="admin-secondary" :disabled="!visibleSelection.length" @click="apply({ status: 'draft' })">撤回所选</button>
      <label class="admin-bulk-category">统一分类<select v-model="bulkCategory"><option value="">选择分类</option><option v-for="category in categories?.filter(item => item.active)" :key="category.slug" :value="category.slug">{{ category.name }}</option></select></label>
      <button class="admin-secondary" :disabled="!visibleSelection.length || !bulkCategory" @click="apply({ categorySlugs: [bulkCategory] })">应用所选分类</button><button class="admin-quiet" :disabled="!visibleSelection.length" @click="apply({ status: 'deleted' })">移除所选</button>
    </fieldset>
    <AdminPhotoPublicationProgress v-if="publication" :batch="publication" @dismiss="publication = null" />
    <p v-if="visiblePhotos.length" id="photo-sort-help" class="admin-meta">拖动卡片调整当前列表的顺序，松开后自动保存。<span class="admin-sort-instructions">也可以聚焦卡片后，按向上或向下方向键调整前后顺序。</span></p>
    <UiSkeleton v-if="!photos && !loadError" variant="gallery" label="正在加载照片档案" :count="6"/>
    <UiEmptyState v-else-if="loadError" art="error" title="照片档案暂未加载。" description="照片仍然保留着，重新连接后即可继续整理。"><button class="admin-secondary" @click="refresh()">重新加载照片档案</button></UiEmptyState>
    <fieldset v-else-if="visiblePhotos.length" ref="library" class="admin-photo-grid admin-photo-library" :disabled="restricted" :aria-busy="busy || uploading">
      <article
        v-for="(photo, index) in visiblePhotos"
        :key="photo.id"
        class="admin-photo-card"
        :data-selected="selected.includes(photo.id)"
        :data-selectable="!restricted && photo.processingStatus === 'ready'"
        :data-dragging="dragId === photo.id"
        :data-admin-photo-id="photo.id"
        tabindex="0"
        :aria-labelledby="'admin-photo-title-' + photo.id"
        aria-describedby="photo-sort-help"
        :draggable="!restricted"
        @click="toggleCard(photo, $event)"
        @keydown="moveFromKeyboard($event, index)"
        @dragstart="dragId = photo.id"
        @dragend="dragId = null"
        @dragover.prevent
        @drop.prevent="drop(index)"
      >
        <UiProgressiveImage v-if="photo.image" :src="photo.image.src" :alt="photo.image.alt" :width="photo.image.width" :height="photo.image.height"/>
        <div v-else class="admin-photo-failed">{{ photo.error || '图片处理失败' }}<button class="admin-secondary" @click="retry(photo.id)">重试处理</button></div>
        <div class="admin-photo-fields">
          <label class="admin-check"><input v-model="selected" type="checkbox" :value="photo.id" :disabled="photo.processingStatus !== 'ready'" :aria-label="'选择照片：' + (photo.title || photo.id)"><span class="admin-selection-label">{{ selected.includes(photo.id) ? '已选择' : '选择' }}</span><span class="admin-photo-status" :data-status="photo.status">{{ photo.status === 'published' ? '已发布' : '草稿' }}</span></label>
          <h2 :id="'admin-photo-title-' + photo.id">{{ photo.title || '未命名照片' }}</h2><p class="admin-meta">{{ photo.capturedOn }}<span v-if="photo.location"> · {{ photo.location }}</span></p>
          <div v-if="photo.image && photo.image.width > 0 && photo.image.height > 0" class="admin-photo-dimensions">
            <span class="admin-photo-dimensions__frame" aria-hidden="true" :data-orientation="photoOrientation(photo.image)" />
            <span>{{ photo.image.width }} × {{ photo.image.height }} px</span>
            <span class="admin-photo-dimensions__orientation">{{ photoOrientation(photo.image) }}</span>
          </div>
          <div class="admin-row-actions"><button class="admin-secondary" @click="navigateTo('/admin/photos/' + photo.id)"><UiIcon name="edit"/>编辑</button><a v-if="photo.status === 'published'" :href="'/gallery?photo=' + photo.id" target="_blank" rel="noopener" class="admin-action-link"><UiIcon name="eye"/>查看</a><button class="admin-quiet" @click="apply({status:'deleted'},[photo.id])"><UiIcon name="trash"/>移除</button></div>
        </div>
      </article>
    </fieldset>
    <UiEmptyState v-else-if="photos?.length" class="admin-empty" art="photos"
      :title="filter === 'draft' ? '还没有草稿。' : '还没有已发布照片。'"
      :description="filter === 'draft' ? '新上传的照片会先保存在草稿。' : '可以在草稿中选择照片发布。'">
      <button type="button" class="admin-secondary" @click="setFilter('all')">查看全部照片</button>
    </UiEmptyState>
    <UiEmptyState v-else class="admin-empty" art="photos" title="从第一张照片开始。" description="一次选择多张照片，上传后就能慢慢整理。"><button type="button" class="admin-primary" :disabled="uploading || busy" @click="dropzone?.open()"><UiIcon name="upload"/>选择照片</button></UiEmptyState>
  </section>
</template>

<style scoped>
.admin-photo-stat {
  display: inline-flex;
  align-items: center;
  gap: .45rem;
  white-space: nowrap;
}
.admin-photo-stat strong { margin-right: 0; }
.admin-count-placeholder,
.admin-count-unavailable {
  flex: 0 0 1.45rem;
  height: 1.5rem;
}
.admin-status-filter {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 4px;
  margin-top: 1.5rem;
  border: 1px solid var(--color-line);
  border-radius: 15px;
  background: var(--glass-fill);
}
.admin-status-filter button {
  min-height: 40px;
  padding: 7px 16px;
  border: 1px solid transparent;
  border-radius: 11px;
  color: var(--color-muted);
  background: transparent;
  cursor: pointer;
}
.admin-status-filter button:hover,
.admin-status-filter button[aria-pressed='true'] {
  color: var(--color-text);
}
.admin-status-filter button[aria-pressed='true'] {
  border-color: var(--color-line);
  background: var(--color-surface);
  box-shadow: inset 0 1px 0 var(--glass-edge);
  font-weight: 600;
}
.admin-status-filter button:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.admin-library-controls { margin-top: .8rem; }
.admin-photo-card[data-selectable='true'] { cursor: pointer; }
.admin-photo-dimensions {
  display: inline-flex;
  align-items: center;
  justify-self: start;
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
@media (max-width: 600px) {
  .admin-stats {
    gap: .65rem 1rem;
    flex-wrap: wrap;
  }
  .admin-photo-stat { font-size: .875rem; }
  .admin-photo-stat strong { font-size: 1.55rem; }
  .admin-status-filter button { min-height: 44px; }
}
</style>
