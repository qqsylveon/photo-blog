<script setup lang="ts">
import JournalDoodle from '~/components/ui/JournalDoodle.vue'
import { useTemplateRef } from 'vue'
import { MAX_PHOTO_BYTES, PHOTO_ACCEPT } from '#shared/media'
import type { PublicExif } from '~/types/content'
import PhotoLocationPicker from '../../../components/admin/PhotoLocationPicker.vue'
import Icon from '../../../components/ui/Icon.vue'
import { adminPhotoLibraryKey } from '~/composables/useAdminPhotoUploads'
import type { AdminCategory, AdminPhoto } from '../../../../shared/types/admin'
definePageMeta({ layout: 'admin', middleware: 'admin' })
const id = String(useRoute().params.id), request = useRequestFetch()
const { data: record,pending:loadPending,error:loadError,refresh } = await useAsyncData('edit-photo-' + id, () => request<AdminPhoto>('/api/admin/photos/' + id),{lazy:true})
const photo = ref<AdminPhoto|null>(record.value?structuredClone(toRaw(record.value)):null)
let savedLocation = photo.value?.location
let savedCapturedOn = photo.value?.capturedOn
watch(record, value => {
  if (value) {
    photo.value = structuredClone(toRaw(value))
    savedLocation = value.location
    savedCapturedOn = value.capturedOn
  }
})
const { data: categories } = await useFetch<AdminCategory[]>('/api/admin/categories',{lazy:true})
const pendingAction = ref<'save' | 'published' | 'draft' | 'exif' | null>(null)
const error = ref(''), message = ref('')
const captureDate = useTemplateRef<HTMLInputElement>('captureDate')
const locationPicker = useTemplateRef<InstanceType<typeof PhotoLocationPicker>>('locationPicker')
async function importExif(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || pendingAction.value || !photo.value) return
  error.value = ''; message.value = ''
  if (file.size > MAX_PHOTO_BYTES) {
    error.value = '单张照片最大40MB'
    return
  }
  pendingAction.value = 'exif'
  try {
    const result = await $fetch<{ exif: PublicExif; capturedOn?: string; location?: string }>('/api/admin/photos/' + id + '/exif', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    })
    photo.value.exif = result.exif
    if (result.capturedOn) savedCapturedOn = photo.value.capturedOn = result.capturedOn
    if (result.location) savedLocation = photo.value.location = result.location
    await refreshNuxtData([adminPhotoLibraryKey, 'admin-settings'])
    const missing = [!result.capturedOn && '日期', !result.location && '地点'].filter(Boolean)
    message.value = missing.length ? '拍摄信息已更新，未识别到的' + missing.join('、') + '保持不变' : '拍摄信息已更新，日期和地点已同步'
  } catch (cause) {
    error.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage || '导入拍摄信息失败，请重试'
  } finally {
    pendingAction.value = null
  }
}
async function save(status?: 'published' | 'draft') {
  if (pendingAction.value || loadPending.value || loadError.value || !photo.value) return
  const current = photo.value
  const dateChanged = current.capturedOn !== savedCapturedOn
  const locationChanged = current.location !== savedLocation
  const dateInput = captureDate.value
  if (dateInput && (dateChanged || dateInput.validity.badInput) && !dateInput.reportValidity()) return
  if (locationChanged && locationPicker.value && !locationPicker.value.reportValidity()) return
  pendingAction.value = status ?? 'save'
  error.value = ''; message.value = ''
  try {
    photo.value = await $fetch<AdminPhoto>('/api/admin/photos/' + id, { method: 'PATCH', body: {
      title: current.title, note: current.note, caption: current.caption,
      ...(dateChanged ? { capturedOn: current.capturedOn } : {}),
      ...(locationChanged ? { location: current.location } : {}),
      categorySlugs: current.categorySlugs, ...(status ? { status } : {})
    } })
    if (locationChanged) locationPicker.value?.rememberRegion()
    savedLocation = photo.value.location
    savedCapturedOn = photo.value.capturedOn
    await refreshNuxtData([adminPhotoLibraryKey, 'admin-settings'])
    message.value = status === 'published' ? '这张照片已发布' : status === 'draft' ? '这张照片已撤回' : '照片已保存'
  } catch (cause: any) { error.value = cause.data?.statusMessage || '保存失败，请重试' }
  finally { pendingAction.value = null }
}
useAdminFeedback(message,error)
</script>
<template>
  <section>
    <NuxtLink class="admin-back" to="/admin">← 所有照片</NuxtLink>
    <UiSkeleton v-if="loadPending" variant="form" label="正在加载照片信息" :count="2"/>
    <UiEmptyState v-else-if="loadError || !photo" art="error" title="这张照片暂未加载。" description="重新加载试试，或返回照片列表查看。">
      <button class="admin-secondary" @click="refresh()">重新加载照片信息</button>
    </UiEmptyState>
    <template v-else>
      <div class="admin-heading">
        <div><h1>编辑照片<JournalDoodle kind="kitten" /></h1></div>
        <div class="admin-row-actions">
          <button class="admin-primary photo-save" :disabled="!!pendingAction" :aria-busy="pendingAction === 'save'" @click="save()">
            <Icon name="save"/>{{ pendingAction === 'save' ? '保存中…' : '保存照片' }}
          </button>
          <button v-if="photo.status === 'published'" class="admin-secondary" :disabled="!!pendingAction" @click="save('draft')">撤回照片</button>
          <button v-else class="admin-secondary" :disabled="!!pendingAction || photo.processingStatus !== 'ready'" @click="save('published')">发布照片</button>
        </div>
      </div>
      <p v-if="error" role="alert" class="admin-error">{{ error }}</p>
      <div class="admin-single-photo">
        <div class="photo-source">
          <figure class="admin-photo-preview">
            <div v-if="photo.image" class="photo-print">
              <img :src="photo.image.src" :width="photo.image.width" :height="photo.image.height" :alt="photo.image.alt || photo.title || '照片'">
            </div>
            <p v-else class="admin-error">{{ photo.error || '照片尚未处理完成' }}</p>
            <figcaption>
              <div>
                <strong>{{ photo.title || photo.image?.alt || '照片' }}</strong>
                <span v-if="photo.capturedOn || photo.location" class="admin-meta">{{ [photo.capturedOn, photo.location].filter(Boolean).join(' · ') }}</span>
              </div>
              <span class="admin-photo-status" :data-status="photo.status">{{ photo.status === 'published' ? '已发布的照片' : '照片草稿' }}</span>
            </figcaption>
          </figure>
          <section class="photo-camera">
            <h2><Icon name="camera"/>拍摄参数 <span v-if="photo.image" class="admin-meta">{{ photo.image.width }} × {{ photo.image.height }} px</span></h2>
            <GalleryExifPanel :exif="photo.exif" />
            <fieldset v-if="photo.image" class="photo-exif-import" :disabled="!!pendingAction">
              <label class="admin-secondary photo-exif-picker">
                <Icon name="upload"/>{{ pendingAction === 'exif' ? '正在读取拍摄信息…' : '从原图导入 EXIF' }}
                <input type="file" aria-label="从原图导入 EXIF" :accept="PHOTO_ACCEPT" @change="importExif">
              </label>
              <small>导入会直接更新拍摄参数、日期和可识别的省市区。已发布照片的地点也会公开，不展示经纬度。</small>
            </fieldset>
          </section>
        </div>
        <fieldset class="admin-form" :disabled="!!pendingAction" aria-label="照片信息">
          <section class="photo-story">
            <h2><Icon name="edit"/>照片故事</h2>
            <div class="photo-title-date">
              <label class="photo-title">照片标题<input v-model="photo.title" maxlength="120" placeholder="给照片起名，可留空"></label>
              <label class="photo-date">拍摄日期
                <input ref="captureDate" v-model="photo.capturedOn" type="date" required max="9999-12-31">
              </label>
            </div>
            <PhotoLocationPicker ref="locationPicker" v-model="photo.location" />
            <div class="photo-note">
              <label>简短随笔<textarea v-model="photo.note" rows="3" maxlength="1500" placeholder="只为这张照片写几句话，也可以留白。" /></label>
              <small aria-hidden="true">{{ photo.note?.length || 0 }} / 1500</small>
            </div>
          </section>
          <section class="photo-filing">
            <h2><Icon name="image"/>分类与备注</h2>
            <fieldset class="photo-categories">
              <legend>分类</legend>
              <div>
                <label v-for="category in categories?.filter(item => item.active)" :key="category.slug" class="admin-check">
                  <input v-model="photo.categorySlugs" type="checkbox" :value="category.slug">
                  <UiCategoryLabel :name="category.name"/>
                </label>
                <NuxtLink v-if="categories && !categories.some(item => item.active)" to="/admin/categories" class="admin-action-link">
                  <Icon name="plus"/>管理分类
                </NuxtLink>
              </div>
            </fieldset>
            <label>照片说明（仅后台）<input v-model="photo.caption" maxlength="300" placeholder="给自己留个备注"></label>
          </section>
        </fieldset>
      </div>
    </template>
  </section>
</template>

<style scoped>
.photo-save {
  padding: .72rem 1.4rem;
  font-weight: 650;
  color: var(--color-elevated);
  border-color: color-mix(in srgb, var(--ui-success) 75%, var(--color-text));
  background: linear-gradient(155deg, #ffffff14, transparent 75%), var(--ui-success);
  box-shadow: inset 0 1px 0 #ffffff4a, 0 3px 0 color-mix(in srgb, var(--ui-success) 62%, #172f27), 0 6px 13px #142b232b;
}
.photo-save .ui-icon { width: 1.2rem; height: 1.2rem; }
.photo-save:hover:not(:disabled) {
  background: color-mix(in srgb, var(--ui-success) 72%, var(--color-text));
}
.photo-save[aria-busy="true"] { opacity: .8; cursor: wait; }
.admin-single-photo {
  --panel-padding: clamp(1rem, 2vw, 1.55rem);
  grid-template-columns: minmax(0, .94fr) minmax(0, 1.06fr);
  align-items: start;
  margin-top: 0;
  gap: clamp(1rem, 2.1vw, 1.75rem);
}
.photo-source {
  display: grid;
  min-width: 0;
  gap: 1rem;
}
@media (min-width: 901px) and (min-height: 660px) {
  .photo-source { position: sticky; top: var(--workspace-sticky, 102px); }
}
.admin-photo-preview, .photo-camera, .photo-story, .photo-filing {
  padding: var(--panel-padding);
  border: 1px solid var(--color-line);
  border-radius: 1.6rem;
  background: var(--color-surface);
  box-shadow: inset 0 1px 0 var(--glass-edge), var(--card-shadow);
}
.admin-photo-preview {
  padding: 1.5rem 1rem .75rem;
  background: var(--glass-fill);
}
.photo-print {
  --paper-edge: clamp(.7rem, 1vw, .95rem);
  position: relative;
  width: fit-content;
  max-width: 100%;
  margin-inline: auto;
  padding: max(.9rem, var(--paper-edge)) var(--paper-edge) calc(2.1 * var(--paper-edge));
  border: 1px solid #a8865e55;
  border-radius: calc(.72rem + var(--paper-edge));
  background: linear-gradient(145deg, #ffffff5c, transparent 65%), color-mix(in srgb, #fff8e8 86%, var(--color-elevated));
  box-shadow: inset 0 1px 0 #fff9, 0 2px 2px #5e402321, 0 9px 18px -5px color-mix(in srgb, var(--shadow-ink) 23%, transparent);
}
.photo-print::before {
  content: '';
  position: absolute;
  top: -.85rem;
  left: 50%;
  width: min(6.5rem, 55%);
  height: 1.4rem;
  transform: translateX(-50%) rotate(-4deg);
  clip-path: polygon(0 0,100% 0,98% 23%,100% 44%,98% 66%,100% 79%,98% 100%,0 100%,2% 76%,0 57%,2% 35%,0 21%,2% 11%);
  background: repeating-linear-gradient(120deg, transparent 0 .42rem, #fff6 .42rem .63rem), var(--journal-honey);
  box-shadow: inset 0 0 0 1px #b8763738;
  opacity: .84;
  pointer-events: none;
}
.photo-print img {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: min(47vh, 32rem);
  border-radius: .75rem;
  outline: 1px solid #58382033;
  outline-offset: -1px;
}
.admin-photo-preview figcaption {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: .5rem;
  padding: 1rem .6rem .35rem;
}
.admin-photo-preview figcaption > div { flex: 1 1 10rem; min-width: 0; display: grid; gap: .25rem; overflow-wrap: anywhere; }
.admin-photo-preview figcaption strong { font-size: 1.13rem; }
.admin-single-photo h2 {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .55rem;
  margin: 0;
  font-size: 1.08rem;
  font-weight: 650;
}
.admin-single-photo h2 .ui-icon {
  box-sizing: content-box;
  padding: .5rem;
  border-radius: .8rem;
  background: color-mix(in srgb, #7fbcab 22%, var(--color-surface));
}
.photo-story h2 .ui-icon { background: color-mix(in srgb, var(--journal-blossom, #df90a4) 23%, var(--color-surface)); }
.photo-filing h2 .ui-icon { background: color-mix(in srgb, var(--journal-honey, #e9b562) 23%, var(--color-surface)); }
.photo-camera { padding-block: 1rem; background: var(--glass-fill); }
.photo-camera h2 span { margin-left: auto; font-size: .8rem; font-weight: 450; }
.photo-camera :deep(.exif-panel) { grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr)); gap: .75rem 1rem; margin: 1rem 0 0; }
.photo-camera :deep(.exif-panel:empty) { display: none; }
.photo-camera :deep(.exif-panel dt) { font-size: .75rem; }
.photo-camera :deep(.exif-panel dd) { font-size: .86rem; overflow-wrap: anywhere; white-space: normal; }
.photo-exif-import {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .75rem 1rem;
  margin: .85rem 0 0;
  padding: 0;
  min-width: 0;
  border: 0;
}
.photo-exif-import small { color: var(--color-muted); line-height: 1.6; flex: 1 1 10rem; }
.photo-exif-picker { position: relative; cursor: pointer; }
.photo-exif-picker:focus-within { outline: 2px solid var(--color-accent); outline-offset: 3px; }
.photo-exif-picker input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: inherit; }
.photo-exif-import:disabled .photo-exif-picker { opacity: .65; cursor: wait; }
.admin-single-photo > .admin-form {
  padding: 0;
  min-width: 0;
  gap: 1rem;
  margin: 0;
  border: 0;
  background: none;
  box-shadow: none;
}
.photo-story, .photo-filing { display: grid; gap: 1rem; min-width: 0; }
.photo-title input[maxlength] { font-size: 1.15rem; font-weight: 550; }
.photo-note { position: relative; }
.photo-note small { position: absolute; top: .1rem; right: 0; font-variant-numeric: tabular-nums; }
.photo-note textarea {
  line-height: 2rem;
  padding-block: .65rem;
  background-image: repeating-linear-gradient(transparent 0 calc(2rem - 1px), var(--color-line) calc(2rem - 1px) 2rem);
  background-position: center .65rem;
  background-attachment: local;
}
.photo-filing .photo-categories {
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  box-shadow: none;
  backdrop-filter: none;
}
.photo-categories legend { padding: 0; margin-bottom: .5rem; font-weight: 500; }
.photo-categories > div { display: flex; flex-wrap: wrap; gap: .55rem; }
.photo-categories .admin-check {
  margin: 0;
  min-height: 2.6rem;
  max-width: 100%;
  padding: .4rem .85rem;
  border: 1px solid var(--color-line);
  border-radius: 1.75rem;
  overflow-wrap: anywhere;
  background: var(--color-elevated);
}
.photo-categories .admin-check:has(:checked) {
  background: color-mix(in srgb, #7fbcab 19%, var(--color-surface));
  border-color: color-mix(in srgb, var(--color-accent) 45%, var(--color-line));
}
@media (max-width: 900px) {
  .admin-heading {
    position: sticky;
    top: 0;
    z-index: 5;
    gap: .6rem;
    padding-block: .55rem;
    background: var(--color-bg);
    border-bottom: 1px solid var(--color-line);
  }
  .admin-single-photo { grid-template-columns: minmax(0, 1fr); }
  .photo-print img { max-height: 44vh; }
  .admin-single-photo :deep(:focus) { scroll-margin-top: 5rem; }
}
@media (max-width: 560px) {
  .admin-heading h1 { font-size: 1.25rem; margin: 0; }
  .admin-heading button { font-size: .875rem; padding-inline: .75rem; }
}
.photo-title-date {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(11rem, .7fr);
  align-items: start;
  gap: 12px 1rem;
}

.photo-title, .photo-date {
  min-width: 0;
}

.photo-title-date input {
  min-width: 0;
  min-height: 52px;
}

.photo-date input[type="date"] {
  font-variant-numeric: tabular-nums;
}

.photo-date input::-webkit-calendar-picker-indicator {
  margin: -.35rem -.35rem -.35rem 0;
  padding: .35rem;
  border-radius: 6px;
  cursor: pointer;
}

.photo-date input::-webkit-calendar-picker-indicator:hover {
  background-color: color-mix(in srgb, var(--color-accent) 12%, transparent);
}

@media (max-width: 560px) {
  .photo-title-date {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
