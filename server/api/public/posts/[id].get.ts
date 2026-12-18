import { getNotebookStore } from '../../../utils/notebook'
import { getVisitor } from '../../../auth/visitor'
export default defineEventHandler(event => {
  const post = getNotebookStore().publicPost(getRouterParam(event, 'id') || '', getVisitor(event))
  if (!post) throw createError({ statusCode: 404, statusMessage: '动态不存在' })
  return post
})
