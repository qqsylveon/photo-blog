import { fixtureCategories, fixtureHeroPhotoId, fixturePhotos } from '../fixtures/content'
import { orderGalleryPhotos } from '../../shared/gallery-order'
import { paginatePhotos, findPhotoContext } from './photo-query'
import type { ContentRepository } from './content-repository'
const publishedPhotos = () => orderGalleryPhotos(fixturePhotos.filter(photo => photo.status === 'published').map(({ status: _status, caption: _caption, ...photo }) => structuredClone(photo)))
export const createFixtureContentRepository = (): ContentRepository => ({
  async listHomePhotos(limit) { return publishedPhotos().slice(0, Math.max(0, Math.min(4, limit))) },
  async listGallery(input) { return paginatePhotos(publishedPhotos(), structuredClone(fixtureCategories), input) },
  async getPhotoContext(id, category) { return findPhotoContext(publishedPhotos(), id, category) },
  async getPublicSettings() {
    const heroPhoto = publishedPhotos().find(photo => photo.id === fixtureHeroPhotoId) ?? null
    return { heroMode: 'manual', heroPhoto, lastValidHeroPhoto: heroPhoto }
  }
})
