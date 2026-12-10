import { randomUUID } from 'node:crypto'
import type { JournalStore } from '../db/journal-store'
import { DISPLAY_WIDTHS } from '../../shared/media'
import { privateDerivativeKey, publicDerivativeKey } from './media-keys'
import { getObjectStorage } from './oss-client'
import type { ObjectStorage } from './object-storage'
import { beginPublicationStaging, drainMediaCleanup } from './media-cleanup'
import type { PhotoAsset, PhotoPublicationProgress } from '../../shared/types/admin'
import { MediaStorageError } from './object-storage'

export async function stageGalleryPublication(asset: PhotoAsset, publication: string, storage: ObjectStorage, onCopied?: (count: number) => void) {
  if (!asset.cloud || !asset.image || asset.processingStatus !== 'ready') throw new Error('照片处理完成后才能发布')
  for (const [index, width] of DISPLAY_WIDTHS.entries()) {
    const bytes = await storage.get('private', privateDerivativeKey(asset.id, asset.cloud.version, width))
    const key = publicDerivativeKey(asset.id, publication, width)
    await storage.put('public', key, bytes, 'image/webp', 'public, max-age=60, must-revalidate')
    if (!(await storage.get('public', key)).equals(bytes)) throw new MediaStorageError()
    onCopied?.(index + 1)
  }
}

export async function updateGalleryPhotos(
  store: JournalStore,
  ids: string[],
  changes: unknown,
  storage?: ObjectStorage,
  onProgress?: (progress: PhotoPublicationProgress) => void
) {
  const publications = new Map<string, string>()
  const releases: (() => void)[] = []
  let transport = storage
  try {
    const publishing = changes && typeof changes === 'object' && 'status' in changes && changes.status === 'published'
    if (publishing) {
      for (const id of new Set(ids)) {
        const photo = store.getPhoto(id)
        if (!photo || photo.status === 'deleted') throw new Error('照片不存在')
        if (photo.processingStatus !== 'ready' || !photo.image) throw new Error('照片处理完成后才能发布')
        if (photo.status === 'published' && (!photo.cloud || photo.cloud.publication)) {
          onProgress?.({ type: 'skipped', id })
          continue
        }
        if (photo.cloud) {
          const reportCopies = (copied: number) => onProgress?.({ type: 'preparing', id, copied, total: DISPLAY_WIDTHS.length })
          reportCopies(0)
          transport ||= await getObjectStorage()
          const publication = randomUUID()
          publications.set(id, publication)
          releases.push(beginPublicationStaging(store.db, id, publication))
          await stageGalleryPublication(photo, publication, transport, reportCopies)
        }
        onProgress?.({ type: 'ready', id })
      }
      onProgress?.({ type: 'committing' })
    }
    const result = store.updatePhotos(ids, changes, publications)
    await drainMediaCleanup(store.db, transport).catch(() => {})
    return result
  } catch (error) {
    for (const release of releases) release()
    await drainMediaCleanup(store.db, transport).catch(() => {})
    throw error
  } finally { for (const release of releases) release() }
}
