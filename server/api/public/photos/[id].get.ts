import { getContentRepository } from '../../../repositories'
import { withPhotoLikes } from '../../../services/photo-likes'

export default defineEventHandler(async (event) => {
  const photoId = getRouterParam(event, 'id')
  if (!photoId) throw createError({ statusCode: 400, statusMessage: '缺少照片 ID' })

  const { category } = getQuery(event)
  if (category !== undefined && typeof category !== 'string') {
    throw createError({ statusCode: 400, statusMessage: '分类参数无效' })
  }
  const context = await getContentRepository().getPhotoContext(photoId, category)
  if (!context) throw createError({ statusCode: 404, statusMessage: '照片不存在' })
  const siblings = withPhotoLikes(event, context.siblings)
  return { ...context, siblings, photo: siblings[context.index]! }
})
