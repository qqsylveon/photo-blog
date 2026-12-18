import { ref } from 'vue'
import type { AdminPhoto, PhotoPublicationEvent, PhotoPublicationProgress } from '#shared/types/admin'

type Item = {
  id: string
  title: string
  status: 'waiting' | 'preparing' | 'ready' | 'skipped' | 'published'
  copied: number
  variants: number
}

export type AdminPhotoPublication = {
  items: Item[]
  phase: 'waiting' | 'preparing' | 'committing' | 'done' | 'failed' | 'unconfirmed'
  current: Item | null
  message: string
}

async function publishWithProgress(ids: string[], report: (event: PhotoPublicationProgress) => void) {
  const response = await fetch('/api/admin/photos/bulk', {
    method: 'POST',
    headers: { Accept: 'application/x-ndjson', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids, changes: { status: 'published' } }),
  })
  if (!response.ok && response.status < 500) {
    const failure = await response.json().catch(() => null) as { statusMessage?: string } | null
    return { type: 'failed', message: failure?.statusMessage || '发布请求未提交，请稍后重试' } as const
  }
  if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) throw new Error('发布状态未知')

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  try {
    while (true) {
      const part = await reader.read()
      if (part.done) throw new Error('发布状态未知')
      const lines = (pending + part.value).split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) {
        if (!line) continue
        const event = JSON.parse(line) as PhotoPublicationEvent
        if (event.type === 'done' || event.type === 'failed') return event
        report(event)
      }
    }
  } finally { reader.releaseLock() }
}

export function useAdminPhotoPublication() {
  const publication = ref<AdminPhotoPublication | null>(null)

  async function publish(photos: Pick<AdminPhoto, 'id' | 'title'>[]) {
    publication.value = {
      items: photos.map(({ id, title }) => ({ id, title: title || '未命名照片', status: 'waiting', copied: 0, variants: 0 })),
      phase: 'waiting', current: null, message: '',
    }
    const batch = publication.value
    try {
      const result = await publishWithProgress(photos.map(photo => photo.id), event => {
        if (event.type === 'committing') {
          batch.phase = 'committing'
          batch.current = null
          return
        }
        const item = batch.items.find(item => item.id === event.id)
        if (!item) return
        item.status = event.type
        batch.phase = 'preparing'
        if (event.type === 'preparing') {
          item.copied = event.copied
          item.variants = event.total
          batch.current = item
        } else { batch.current = null }
      })
      if (result.type === 'failed') {
        batch.phase = 'failed'
        batch.message = result.message
        return
      }
      for (const item of batch.items) if (item.status !== 'skipped') item.status = 'published'
      batch.phase = 'done'
      return result.alreadyPublished
    } catch {
      batch.phase = 'unconfirmed'
      batch.message = '连接中断，发布结果暂未确认。请刷新列表核对照片状态。'
    }
  }

  return { publication, publish }
}
