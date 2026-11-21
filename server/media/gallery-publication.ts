import { randomUUID } from 'node:crypto'
import type { JournalStore } from '../db/journal-store'
import { DISPLAY_WIDTHS } from '../../shared/media'
import { privateDerivativeKey, publicDerivativeKey } from './media-keys'
import { getObjectStorage } from './oss-client'
import type { ObjectStorage } from './object-storage'
import { beginPublicationStaging, drainMediaCleanup } from './media-cleanup'
import type { PhotoAsset } from '../../shared/types/admin'
import { MediaStorageError } from './object-storage'

export async function stageGalleryPublication(asset: PhotoAsset, publication: string, storage: ObjectStorage) {
  if (!asset.cloud || !asset.image || asset.processingStatus !== 'ready') throw new Error('照片处理完成后才能发布')
  for (const width of DISPLAY_WIDTHS) {
    const bytes = await storage.get('private', privateDerivativeKey(asset.id, asset.cloud.version, width))
    const key = publicDerivativeKey(asset.id, publication, width)
    await storage.put('public', key, bytes, 'image/webp', 'public, max-age=60, must-revalidate')
    if (!(await storage.get('public', key)).equals(bytes)) throw new MediaStorageError()
  }
}

export async function updateGalleryPhotos(store: JournalStore, ids: string[], changes: unknown, storage?: ObjectStorage) {
  const publications = new Map<string, string>()
  const releases: (() => void)[] = []
  let transport = storage
  try {
    if (changes && typeof changes === 'object' && 'status' in changes && changes.status === 'published') {
      for (const id of new Set(ids)) {
        const photo = store.getPhoto(id)
        if (!photo?.cloud || photo.status === 'published' && photo.cloud.publication) continue
        if (photo.status === 'deleted' || photo.processingStatus !== 'ready') throw new Error('照片处理完成后才能发布')
        transport ||= await getObjectStorage()
        const publication = randomUUID()
        publications.set(id, publication)
        releases.push(beginPublicationStaging(store.db, id, publication))
        await stageGalleryPublication(photo, publication, transport)
      }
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
