import type { PublicExif, PublicImage } from '../../app/types/content'
import type { GalleryOrder } from '../gallery-order'

export type PhotoAsset = {
  id: string
  processingStatus: 'ready' | 'failed'
  image?: PublicImage
  exif: PublicExif
  originalKey?: string
  contentHash?: string
  error?: string
  cloud?: { provider: 'oss'; version: string; publication?: string }
}
export type AdminPhoto = PhotoAsset & {
  likeCount?: number
  title: string
  capturedOn: string
  location: string
  note: string
  caption: string
  categorySlugs: string[]
  status: 'draft' | 'published' | 'deleted'
  position: number
  updatedAt: string
  publishedAt?: string
}
export type AdminCategory = { slug: string; name: string; active: boolean; position: number }
export type AdminSettings = { heroMode: 'manual' | 'latest'; heroPhotoId: string | null; featuredPhotoIds?: string[]; galleryOrder: GalleryOrder }
export type BulkPhotoResult = { photos: AdminPhoto[]; alreadyPublished: number }
export type PhotoPublicationProgress =
  | { type: 'preparing'; id: string; copied: number; total: number }
  | { type: 'ready' | 'skipped'; id: string }
  | { type: 'committing' }
export type PhotoPublicationEvent = PhotoPublicationProgress
  | { type: 'done'; alreadyPublished: number }
  | { type: 'failed'; message: string }
