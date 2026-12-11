<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { MAX_PHOTO_BYTES, PHOTO_ACCEPT } from '#shared/media'
import type { PublicExif } from '~/types/content'
import PhotoLocationPicker from '../../../components/admin/PhotoLocationPicker.vue'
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
const busy = ref(false), error = ref(''), message = ref('')
const importingExif = ref(false)
const captureDate = useTemplateRef<HTMLInputElement>('captureDate')
async function importExif(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file || busy.value || !photo.value) return
  error.value = ''; message.value = ''
  if (file.size > MAX_PHOTO_BYTES) {
    error.value = '单张照片最大40MB'
    return
  }
  busy.value = true; importingExif.value = true
  try {
    const result = await $fetch<{ exif: PublicExif }>('/api/admin/photos/' + id + '/exif', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    })
    photo.value.exif = result.exif
    await refreshNuxtData(adminPhotoLibraryKey)
    message.value = '拍摄信息已更新'
  } catch (cause) {
    error.value = (cause as { data?: { statusMessage?: string } }).data?.statusMessage || '导入拍摄信息失败，请重试'
  } finally {
    busy.value = false; importingExif.value = false
  }
}
async function save(status?: 'published' | 'draft') {
  if (busy.value||loadPending.value||loadError.value||!photo.value) return
  const current = photo.value
  const dateChanged = current.capturedOn !== savedCapturedOn
  const dateInput = captureDate.value
  if (dateInput && (dateChanged || dateInput.validity.badInput) && !dateInput.reportValidity()) return
  busy.value = true; error.value = ''; message.value = ''
  try {
    photo.value = await $fetch<AdminPhoto>('/api/admin/photos/' + id, { method: 'PATCH', body: {
      title: current.title, note: current.note, caption: current.caption,
      ...(dateChanged ? { capturedOn: current.capturedOn } : {}),
      ...(current.location !== savedLocation ? { location: current.location } : {}),
      categorySlugs: current.categorySlugs, ...(current.image ? { alt: current.image.alt } : {}), ...(status ? { status } : {})
    } })
    savedLocation = photo.value.location
    savedCapturedOn = photo.value.capturedOn
    await refreshNuxtData([adminPhotoLibraryKey, 'admin-settings'])
    message.value = status === 'published' ? '这张照片已发布' : status === 'draft' ? '这张照片已撤回' : '照片已保存'
  } catch (cause: any) { error.value = cause.data?.statusMessage || '保存失败，请重试' }
  finally { busy.value = false }
}
useAdminFeedback(message,error)
</script>
<template>
  <section>
    <NuxtLink class="admin-back" to="/admin">← 所有照片</NuxtLink>
    <UiSkeleton v-if="loadPending" variant="form" label="正在加载照片信息" :count="2"/>
    <UiEmptyState v-else-if="loadError||!photo" art="error" title="这张照片暂未加载。" description="重新加载试试，或返回照片列表查看。"><button class="admin-secondary" @click="refresh()">重新加载照片信息</button></UiEmptyState>
    <template v-else>
    <div class="admin-heading"><div><p class="admin-kicker">{{ photo.status === 'published' ? '已发布的照片' : '照片草稿' }}</p><h1>编辑照片</h1></div><div class="admin-row-actions"><button class="admin-secondary" :disabled="busy" @click="save()">保存照片</button><button v-if="photo.status === 'published'" class="admin-secondary" :disabled="busy" @click="save('draft')">撤回照片</button><button v-else class="admin-primary" :disabled="busy || photo.processingStatus !== 'ready'" @click="save('published')">发布照片</button></div></div>
    <p v-if="error" role="alert" class="admin-error">{{ error }}</p>
    <div class="admin-single-photo">
      <figure class="admin-photo-preview">
        <img v-if="photo.image" :src="photo.image.src" :alt="photo.image.alt"><p v-else class="admin-error">{{ photo.error || '照片尚未处理完成' }}</p>
        <GalleryExifPanel :exif="photo.exif" />
        <fieldset v-if="photo.image" class="photo-exif-import" :disabled="busy">
          <label class="admin-secondary photo-exif-picker">
            {{ importingExif ? '正在读取拍摄信息…' : '从原图导入 EXIF' }}
            <input type="file" aria-label="从原图导入 EXIF" :accept="PHOTO_ACCEPT" @change="importExif">
          </label>
          <small>选择这张照片的原始文件，补充拍摄参数。现有照片和手填内容会保留。</small>
        </fieldset>
      </figure>
      <fieldset class="admin-form" :disabled="busy">
        <label>照片标题<input v-model="photo.title" maxlength="120" placeholder="可留空"></label>
        <div class="photo-when-where">
          <label class="photo-date">拍摄日期
            <input ref="captureDate" v-model="photo.capturedOn" type="date" required max="9999-12-31">
          </label>
          <PhotoLocationPicker v-model="photo.location" />
        </div>
        <label>简短随笔<textarea v-model="photo.note" rows="4" maxlength="1500" placeholder="只为这张照片写几句话，也可以留白。" /></label>
        <label>照片说明（仅后台）<input v-model="photo.caption" maxlength="300"></label>
        <div v-if="photo.image" class="photo-alt-field">
          <label>替代文本
            <input v-model="photo.image.alt" maxlength="300" aria-describedby="photo-alt-help" placeholder="例如：手里捧着一台黑色相机">
          </label>
          <small id="photo-alt-help">供读屏软件描述照片。未填照片标题时，前台会用这段文字作为标题。想在详情页展示随笔，请填写「简短随笔」。</small>
        </div>
        <fieldset><legend>分类</legend><label v-for="category in categories?.filter(item => item.active)" :key="category.slug" class="admin-check"><input v-model="photo.categorySlugs" type="checkbox" :value="category.slug"><UiCategoryLabel :name="category.name"/></label></fieldset>
      </fieldset>
    </div>
    </template>
  </section>
</template>

<style scoped>
.photo-exif-import {
  display: grid;
  justify-items: start;
  gap: .5rem;
  border: 0;
  margin: 1rem 0 0;
  padding: 0;
  color: var(--color-muted);
}

.photo-exif-picker {
  position: relative;
  cursor: pointer;
}

.photo-exif-picker:focus-within {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}

.photo-exif-picker input {
  position: absolute;
  inset: 0;
  width: 100%;
  opacity: 0;
  cursor: inherit;
}

.photo-exif-import:disabled .photo-exif-picker {
  opacity: .65;
  cursor: wait;
}

.photo-alt-field {
  display: grid;
  gap: .45rem;
}

.photo-when-where {
  --photo-picker-height: 52px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 12px 1rem;
}

.photo-date {
  min-width: 0;
}

.photo-date input[type="date"] {
  min-width: 0;
  min-height: var(--photo-picker-height);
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
  .photo-when-where {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
