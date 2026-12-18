import { createError, getHeader, type H3Event } from 'h3'
import { MAX_PHOTO_BYTES } from '../../shared/media'

export async function readPhotoUpload(event: H3Event) {
  const tooLarge = () => createError({ statusCode: 413, statusMessage: '照片最大40MB' })
  if (Number(getHeader(event, 'content-length')) > MAX_PHOTO_BYTES) throw tooLarge()
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of event.node.req) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += part.length
    if (size > MAX_PHOTO_BYTES) throw tooLarge()
    chunks.push(part)
  }
  return Buffer.concat(chunks, size)
}
