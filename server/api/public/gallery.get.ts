import { parseGalleryQuery, GalleryQueryError } from '../../../shared/schemas/public-query'
import { getContentRepository } from '../../repositories'
import { withPhotoLikes } from '../../services/photo-likes'

export default defineEventHandler(async (event) => {
  try {
    const query = parseGalleryQuery(getQuery(event))
    const page = await getContentRepository().listGallery(query)
    return { ...page, items: withPhotoLikes(event, page.items) }
  } catch (error) {
    if (error instanceof GalleryQueryError) {
      throw createError({ statusCode: 400, statusMessage: error.message })
    }
    throw error
  }
})
