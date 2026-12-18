import { createError, getRouterParam, readBody, type H3Event } from 'h3'
import { z } from 'zod'
import type { LikeKind } from '../../shared/types/like'
import { limitRequests, requireSameOrigin } from './request-policy'
import { readVisitor } from './visitor'

const likeSchema = z.strictObject({ liked: z.boolean() })

export async function readLikeRequest(event: H3Event, kind: LikeKind) {
  requireSameOrigin(event)
  limitRequests(event, kind + '-likes', 120)
  // Only a read establishes a visitor. Otherwise a browser blocking cookies
  // would create a fresh, uncancellable like on each click.
  const visitor = readVisitor(event)
  if (!visitor) throw createError({ statusCode: 428, message: '请允许 Cookie 后刷新页面再试' })
  const input = likeSchema.safeParse(await readBody(event))
  if (!input.success) throw createError({ statusCode: 400, message: '点赞参数无效' })
  return { id: getRouterParam(event, 'id') || '', visitor, liked: input.data.liked }
}
