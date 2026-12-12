import { z } from 'zod'
import { limitRequests, requireSameOrigin } from '../../../../auth/request-policy'
import { readVisitor } from '../../../../auth/visitor'
import { getNotebookStore } from '../../../../utils/notebook'

const likeSchema = z.strictObject({ liked: z.boolean() })

export default defineEventHandler(async event => {
  requireSameOrigin(event)
  limitRequests(event, 'post-likes', 120)
  // The document or feed establishes this cookie. A blocked cookie must not
  // create a fresh, uncancellable like on every click.
  const visitor = readVisitor(event)
  if (!visitor) throw createError({ statusCode: 428, message: '请允许 Cookie 后刷新页面再试' })
  const input = likeSchema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, message: '点赞参数无效' })
  const result = getNotebookStore().setPostLike(getRouterParam(event, 'id') || '', visitor, input.data.liked)
  if (!result) throw createError({ statusCode: 404, message: '动态不存在' })
  return result
})
