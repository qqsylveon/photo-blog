import { getNotebookStore } from '../../../utils/notebook'
import { getVisitor } from '../../../auth/visitor'
export default defineEventHandler(event => {
  const { cursor } = getQuery(event)
  if (cursor !== undefined && typeof cursor !== 'string') throw createError({ statusCode: 400, statusMessage: '分页参数无效' })
  const visitor = getVisitor(event)
  try { return getNotebookStore().listPublicPosts(cursor, undefined, visitor) } catch { throw createError({ statusCode: 400, statusMessage: '分页参数无效' }) }
})
