import { getJournalStore } from '../../../db/journal-store'
import { findSession } from '../../../auth/session'
import { getNotebookStore } from '../../../utils/notebook'
import { resolveMediaRequest } from '../../../media/media-access'
import { MediaNotFoundError, MediaStorageError } from '../../../media/object-storage'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Vary', 'Cookie')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  const store = getJournalStore()
  try {
    const result = await resolveMediaRequest({
      id: getRouterParam(event, 'id') || '', variant: getRouterParam(event, 'variant') || '',
      admin: Boolean(findSession(store, getCookie(event, 'journal_admin'))),
      ifNoneMatch: getHeader(event, 'if-none-match'), store, notebook: getNotebookStore()
    })
    setHeader(event, 'Cache-Control', result.cacheControl)
    if (result.kind === 'redirect') return sendRedirect(event, result.url, 302)
    if (result.etag) setHeader(event, 'ETag', result.etag)
    if (result.kind === 'not-modified') return sendNoContent(event, 304)
    setHeader(event, 'Content-Type', 'image/webp')
    return result.body
  } catch (error) {
    if (error instanceof MediaNotFoundError) throw createError({ statusCode: 404, statusMessage: '图片不存在' })
    if (error instanceof MediaStorageError) throw createError({ statusCode: 503, statusMessage: error.message })
    throw createError({ statusCode: 503, statusMessage: '图片暂不可用，请稍后重试' })
  }
})
