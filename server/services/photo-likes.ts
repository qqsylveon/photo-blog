import type { H3Event } from 'h3'
import type { GalleryPhoto } from '../../app/types/content'
import { getVisitor } from '../auth/visitor'
import { getJournalStore } from '../db/journal-store'

// Only decorate public responses. A visitor's state must never enter stored
// hero/settings data or be shared with a different browser.
export function withPhotoLikes(event: H3Event, photos: GalleryPhoto[]) {
  const likes = getJournalStore().photoLikes(photos.map(photo => photo.id), getVisitor(event))
  return photos.map(photo => ({ ...photo, ...(likes.get(photo.id) ?? { likeCount: 0, liked: false }) }))
}
