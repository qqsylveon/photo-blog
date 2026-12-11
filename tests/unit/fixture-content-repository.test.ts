import { describe, expect, it } from 'vitest'
import { createFixtureContentRepository } from '../../server/repositories/fixture-content-repository'
import { getHomePageModel } from '../../server/services/public-content-service'
describe('flat fixture repository', () => {
  it('returns independently published homepage photos', async () => {
    const photos = await createFixtureContentRepository().listHomePhotos(10)
    expect(photos.map(photo => photo.id)).toEqual(['winter-1', 'winter-2', 'winter-3', 'river-1'])
    expect(JSON.stringify(photos)).not.toMatch(/storyId|storySlug|coverPhotoId/)
  })
  it('returns public notes without captions in fixture gallery, detail and home responses', async () => {
    const repository = createFixtureContentRepository()
    const gallery = await repository.listGallery({ limit: 10 })
    const detail = await repository.getPhotoContext('winter-1')
    const home = await getHomePageModel(repository)

    for (const photo of [gallery.items[0], detail?.photo, detail?.siblings[0], home.photos[0], home.settings.heroPhoto, home.settings.lastValidHeroPhoto]) {
      expect(photo).toMatchObject({ id: 'winter-1', note: '光从云后落下来，山坡忽然有了呼吸。' })
      expect(photo).not.toHaveProperty('caption')
    }
  })
  it('paginates without repeating the cursor photo', async () => {
    const repository = createFixtureContentRepository()
    const first = await repository.listGallery({ limit: 2 }), next = await repository.listGallery({ cursor: first.nextCursor!, limit: 2 })
    expect(first.items.map(photo => photo.id)).toEqual(['winter-1', 'winter-2'])
    expect(next.items.map(photo => photo.id)).toEqual(['winter-3', 'river-1'])
  })
  it('filters each photo by its own categories', async () => {
    const page = await createFixtureContentRepository().listGallery({ category: 'nature', limit: 20 })
    expect(page.items.map(photo => photo.id)).toEqual(['winter-1', 'winter-2', 'winter-3'])
    expect(page.categories).toEqual([{ slug: 'portrait', name: '人像' }, { slug: 'nature', name: '自然' }])
  })
  it('keeps the viewer in the same public category and order as the grid', async () => {
    const repository = createFixtureContentRepository()
    const page = await repository.listGallery({ category: 'nature', limit: 24 })
    const context = await repository.getPhotoContext('winter-2', 'nature')
    expect(context?.siblings).toEqual(page.items)
    expect(context?.index).toBe(1)
    expect(await repository.getPhotoContext('river-1', 'nature')).toBeNull()
    expect(await repository.getPhotoContext('draft-1', 'nature')).toBeNull()
  })
  it('navigates the full gallery instead of stopping at a former batch boundary', async () => {
    const context = await createFixtureContentRepository().getPhotoContext('winter-3')
    expect(context?.siblings.map(photo => photo.id)).toEqual(['winter-1', 'winter-2', 'winter-3', 'river-1', 'river-2'])
    expect(context?.index).toBe(2)
    expect(Object.keys(context!.photo.exif).sort()).toEqual(['aperture', 'camera', 'capturedAt', 'focalLengthMm', 'iso', 'lens', 'shutter'])
  })
  it('does not expose draft or unknown photos', async () => {
    const repository = createFixtureContentRepository()
    expect(await repository.getPhotoContext('draft-1')).toBeNull()
    expect(await repository.getPhotoContext('missing')).toBeNull()
  })
})
