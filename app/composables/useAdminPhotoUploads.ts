import { inject, onScopeDispose, provide, ref, type InjectionKey } from 'vue'
import { MAX_PHOTO_BYTES } from '#shared/media'
import type { AdminPhoto } from '../../shared/types/admin'

export const adminPhotoLibraryKey = 'admin-photo-library'

type ExistingPhoto = Pick<AdminPhoto, 'id' | 'title' | 'status'>
type UploadItem = {
  file: File
  state: '等待上传' | '上传中' | '处理中' | '完成' | '已存在' | '失败'
  progress: number
  error?: string
  existingPhoto?: ExistingPhoto
}

class PhotoUploadError extends Error {
  constructor(message: string, readonly existingPhoto?: ExistingPhoto) {
    super(message)
  }
}

function uploadPhoto(item: UploadItem, signal: AbortSignal) {
  if (item.file.size > MAX_PHOTO_BYTES) return Promise.reject(new Error('单张照片最大40MB'))

  return new Promise<AdminPhoto>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/admin/photos')
    xhr.responseType = 'json'
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(item.file.name))
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) item.progress = Math.round(event.loaded / event.total * 100)
    }
    xhr.upload.onload = () => { item.state = '处理中' }
    xhr.onerror = () => reject(new Error('网络中断，请重新上传'))
    xhr.onabort = () => reject(new Error('上传已取消'))
    xhr.onload = () => {
      const response = xhr.response as (AdminPhoto & { statusMessage?: string; data?: { existingPhoto?: ExistingPhoto } }) | null
      if (xhr.status >= 200 && xhr.status < 300 && response?.id) resolve(response)
      else reject(new PhotoUploadError(response?.statusMessage || '上传失败，请重试', response?.data?.existingPhoto))
    }
    const abort = () => xhr.abort()
    signal.addEventListener('abort', abort, { once: true })
    xhr.onloadend = () => signal.removeEventListener('abort', abort)
    xhr.send(item.file)
  })
}

function createAdminPhotoUploads() {
  const app = useNuxtApp()
  const notices = useAdminNotice()
  const uploads = ref<UploadItem[]>([])
  const uploading = ref(false)
  const completedIds = ref<string[]>([])
  const controller = new AbortController()
  const { signal } = controller
  onScopeDispose(() => controller.abort())

  // The layout outlives the page, including when it is absent during a transfer.
  async function refreshLibrary() {
    if (!signal.aborted) await app.runWithContext(() => refreshNuxtData(adminPhotoLibraryKey)).catch(() => {})
  }

  async function run(files: File[]) {
    if (uploading.value || signal.aborted || !files.length) return
    uploading.value = true
    completedIds.value = []
    uploads.value = files.map(file => ({ file, state: '等待上传', progress: 0 }))
    const newIds: string[] = []
    try {
      for (const item of uploads.value) {
        if (signal.aborted) return
        item.state = '上传中'
        try {
          const photo = await uploadPhoto(item, signal)
          newIds.push(photo.id)
          item.state = '完成'
        } catch (error) {
          item.existingPhoto = error instanceof PhotoUploadError ? error.existingPhoto : undefined
          item.state = item.existingPhoto ? '已存在' : '失败'
          item.error = error instanceof Error ? error.message : '上传失败'
        }
        await refreshLibrary()
      }
      if (signal.aborted) return

      if (newIds.length) {
        const photos = await $fetch<AdminPhoto[]>('/api/admin/photos', { signal })
        const added = new Set(newIds)
        const ids = [...newIds, ...photos.filter(photo => !added.has(photo.id)).map(photo => photo.id)]
        await $fetch('/api/admin/photos/order', { method: 'PUT', body: { ids }, signal })
      }
      const duplicates = uploads.value.filter(item => item.existingPhoto).length
      const failures = uploads.value.filter(item => item.state === '失败').length
      notices.show([
        newIds.length ? `已上传 ${newIds.length} 张独立照片。选择发布后会出现在摄影集中。` : '',
        duplicates ? `已跳过 ${duplicates} 张重复照片。` : '',
        failures ? `${failures} 张上传失败，请查看下方原因。` : '',
      ].filter(Boolean).join(' '), failures && !newIds.length && !duplicates ? 'error' : 'success')
    } catch (error) {
      if (!signal.aborted) {
        const message = (error as { data?: { statusMessage?: string } }).data?.statusMessage
        notices.show(message || '照片已保留，请刷新后检查顺序', 'error')
      }
    } finally {
      await refreshLibrary()
      completedIds.value = newIds
      uploading.value = false
    }
  }

  return { uploads, uploading, completedIds, run }
}

const adminPhotoUploads: InjectionKey<ReturnType<typeof createAdminPhotoUploads>> = Symbol('admin-photo-uploads')

export function provideAdminPhotoUploads() {
  provide(adminPhotoUploads, createAdminPhotoUploads())
}

export function useAdminPhotoUploads() {
  const queue = inject(adminPhotoUploads)
  if (!queue) throw new Error('照片上传队列需要在后台布局内使用')
  return queue
}
