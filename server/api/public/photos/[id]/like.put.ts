import { readLikeRequest } from '../../../../auth/like-request'
import { getJournalStore } from '../../../../db/journal-store'

export default defineEventHandler(async event => {
  const { id, visitor, liked } = await readLikeRequest(event, 'photo')
  const result = getJournalStore().setPhotoLike(id, visitor, liked)
  if (!result) throw createError({ statusCode: 404, message: '照片不存在' })
  return result
})
