import { getJournalStore } from '../../../../db/journal-store'
import { limitRequests } from '../../../../auth/request-policy'
import { readPhotoUpload } from '../../../../media/read-photo-upload'
import { extractPhotoExif, extractPhotoRegion, readPhotoMetadata } from '../../../../media/photo-source'
import { serializeMediaMutation } from '../../../../media/media-mutation'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'no-store')
  limitRequests(event, 'photo-exif', 40)
  const id = getRouterParam(event, 'id') ?? ''
  const store = getJournalStore()
  const input = await readPhotoUpload(event)
  return serializeMediaMutation(async () => {
    const photo = store.getPhoto(id)
    if (!photo || photo.status === 'deleted') throw createError({ statusCode: 404, statusMessage: '照片不存在' })
    const metadata = await readPhotoMetadata(input).catch(() => {
      throw createError({ statusCode: 422, statusMessage: '无法读取文件，请选择这张照片的静态原图' })
    })
    const [exif, region] = await Promise.all([extractPhotoExif(input, metadata), extractPhotoRegion(input, metadata)])
    if (!Object.keys(exif).length && !region) {
      throw createError({ statusCode: 422, statusMessage: '这份文件没有可导入的拍摄参数，请选择保留 EXIF 的原图' })
    }
    return store.updatePhotoExif(id, exif, region)
  })
})
