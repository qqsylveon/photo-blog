import { readLikeRequest } from '../../../../auth/like-request'
import { getNotebookStore } from '../../../../utils/notebook'

export default defineEventHandler(async event => {
  const { id, visitor, liked } = await readLikeRequest(event, 'post')
  const result = getNotebookStore().setPostLike(id, visitor, liked)
  if (!result) throw createError({ statusCode: 404, message: '动态不存在' })
  return result
})
