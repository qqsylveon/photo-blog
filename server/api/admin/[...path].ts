import { randomUUID } from 'node:crypto'
import { z, ZodError } from 'zod'
import { getJournalStore } from '../../db/journal-store'
import { hashPassword, verifyPassword } from '../../auth/password'
import { createSessionToken, revokeSession } from '../../auth/session'
import { limitRequests, localSetupAllowed } from '../../auth/request-policy'
import { cleanupLocalAsset, processMediaPhoto, readOriginal } from '../../media/cloud-media'
import { updateGalleryPhotos } from '../../media/gallery-publication'
import { libraryPhoto } from '../../media/public-gallery-image'
import { serializeMediaMutation } from '../../media/media-mutation'
import { MediaStorageError } from '../../media/object-storage'
import { photoHash, DuplicatePhotoError } from '../../media/photo-identity'
import { getNotebookStore } from '../../utils/notebook'
import { createProfileAvatar, normalizeProfileAvatar } from '../../media/profile-avatar'
import { MAX_PHOTO_BYTES, PHOTO_FORMATS } from '../../../shared/media'
import { readPhotoUpload } from '../../media/read-photo-upload'
import type { AdminPhoto, PhotoPublicationEvent } from '../../../shared/types/admin'

let processing = false
const loginSchema = z.object({ username: z.string().trim().min(1).max(60), password: z.string().min(1).max(128) })

function libraryPhotos(photos: AdminPhoto[]) {
  const counts = getJournalStore().photoLikes(photos.map(photo => photo.id))
  return photos.map(photo => ({ ...libraryPhoto(photo), likeCount: counts.get(photo.id)?.likeCount ?? 0 }))
}

function adminError(error: unknown) {
  if (error instanceof DuplicatePhotoError) return createError({ statusCode: 409, statusMessage: error.message, data: { duplicate: true, existingPhoto: error.existingPhoto } })
  if (error instanceof ZodError) return createError({ statusCode: 400, statusMessage: '填写内容格式不正确', data: error.flatten() })
  if (error instanceof MediaStorageError) return createError({ statusCode: 503, statusMessage: error.message })
  if (error && typeof error === 'object' && 'statusCode' in error) return error as ReturnType<typeof createError>
  const message = error instanceof Error ? error.message : '操作失败'
  return createError({ statusCode: 400, statusMessage: message.includes('UNIQUE') ? '照片或分类已存在' : message.slice(0, 180) })
}

export default defineEventHandler(async event => {
  const path = (getRouterParam(event, 'path') || '').split('/').filter(Boolean)
  const method = event.method, store = getJournalStore()
  setHeader(event, 'Cache-Control', 'no-store')
  const execute = async () => {
  try {
    if (path[0] === 'site-content') {
      if (method === 'GET') return getNotebookStore().getCopy()
      if (method === 'PUT') {
        const body = await readBody(event)
        if (body && Object.hasOwn(body,'authorAvatar')) body.authorAvatar = await normalizeProfileAvatar(body.authorAvatar)
        return getNotebookStore().saveCopy(body)
      }
    }
    if (path[0] === 'post-topics' && path.length === 1) {
      if (method === 'GET') return getNotebookStore().listTopics()
      if (method === 'POST') { limitRequests(event,'post-topic',30); return getNotebookStore().addTopic(await readBody(event)) }
    }
    if (path[0] === 'profile-avatar' && path.length === 1 && method === 'POST') {
      limitRequests(event,'avatar',15)
      if (processing) throw createError({statusCode:429,statusMessage:'正在处理图片，请稍后重试'})
      if (Number(getHeader(event,'content-length')) > 5*1024*1024) throw createError({statusCode:413,statusMessage:'头像图片最大5MB'})
      processing = true
      try {
        const chunks:Buffer[]=[]; let size=0
        for await (const chunk of event.node.req) {
          const part=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk); size+=part.length
          if(size>5*1024*1024) throw createError({statusCode:413,statusMessage:'头像图片最大5MB'})
          chunks.push(part)
        }
        return {avatar:await createProfileAvatar(Buffer.concat(chunks))}
      } finally {processing=false}
    }
    if (path[0] === 'post-likes' && path.length === 1 && method === 'GET') return getNotebookStore().listLikeCounts()
    if (path[0] === 'posts') {
      const notebook = getNotebookStore(), id = path[1]
      if (!id && method === 'GET') return notebook.listAdminPosts()
      if (!id && method === 'POST') return notebook.savePost(null, await readBody(event))
      if (id && path.length === 2) {
        if (!notebook.getPost(id)) throw createError({ statusCode: 404, statusMessage: '动态不存在' })
        if (method === 'GET') return notebook.getPost(id)
        if (method === 'PUT') return notebook.savePost(id, await readBody(event))
        if (method === 'DELETE') return notebook.deletePost(id)
      }
    }
    if (path[0] === 'post-media' && path.length === 1 && method === 'POST') {
      limitRequests(event, 'post-upload', 40)
      if (processing) throw createError({ statusCode: 429, statusMessage: '正在处理图片，请稍后重试' })
      if (Number(getHeader(event, 'content-length')) > MAX_PHOTO_BYTES) throw createError({ statusCode: 413, statusMessage: '图片最大40MB' })
      processing = true
      try {
        const chunks: Buffer[] = []; let size = 0
        for await (const chunk of event.node.req) {
          const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
          size += part.length
          if (size > MAX_PHOTO_BYTES) throw createError({ statusCode: 413, statusMessage: '图片最大40MB' })
          chunks.push(part)
        }
        const filename = decodeURIComponent(getHeader(event, 'x-file-name') || '配图.jpg').slice(0, 300)
        const asset = await processMediaPhoto(Buffer.concat(chunks), randomUUID(), filename)
        const result = getNotebookStore().addAsset(asset)
        await cleanupLocalAsset(asset)
        return result
      } finally { processing = false }
    }
    if (path[0] === 'auth') {
      const initialized = Boolean(store.db.prepare('SELECT id FROM admins LIMIT 1').get())
      if (path[1] === 'state' && method === 'GET') return { initialized, canSetup: !initialized && localSetupAllowed(event) }
      if (['login', 'setup'].includes(path[1] || '') && method === 'POST') {
        limitRequests(event, 'login', 10, 15 * 60000)
        const { username, password } = loginSchema.parse(await readBody(event))
        if (path[1] === 'setup') {
          if (initialized || !localSetupAllowed(event)) throw createError({ statusCode: 403, statusMessage: '管理员初始化已关闭' })
          const encoded = await hashPassword(password)
          store.transaction(() => {
            if (store.db.prepare('SELECT id FROM admins LIMIT 1').get()) throw createError({ statusCode: 409, statusMessage: '管理员已创建' })
            store.db.prepare('INSERT INTO admins VALUES(?,?,?)').run(randomUUID(), username, encoded)
          })
        }
        const admin = store.db.prepare('SELECT * FROM admins WHERE username=?').get(username) as { id: string; username: string; password_hash: string } | undefined
        if (!admin || !await verifyPassword(admin.password_hash, password)) throw createError({ statusCode: 401, statusMessage: '用户名或密码错误' })
        revokeSession(store, getCookie(event, 'journal_admin'))
        setCookie(event, 'journal_admin', createSessionToken(store, admin.id), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 7 * 86400, path: '/' })
        return { username: admin.username }
      }
      if (path[1] === 'me' && method === 'GET') return event.context.admin
      if (path[1] === 'logout' && method === 'POST') { revokeSession(store, getCookie(event, 'journal_admin')); deleteCookie(event, 'journal_admin', { path: '/' }); return { ok: true } }
    }
    if (path[0] === 'photos') {
      const id = path[1]
      if (!id && method === 'GET') return libraryPhotos(store.listPhotos())
      if (id === 'bulk' && method === 'POST') {
        const idsSchema = z.array(z.string().trim().min(1).max(100)).min(1).max(1000).refine(ids => new Set(ids).size === ids.length)
        const body = z.object({ ids: idsSchema, changes: z.record(z.string(), z.unknown()) }).strict().parse(await readBody(event))
        const alreadyPublished = body.changes.status === 'published' ? body.ids.filter(id => store.getPhoto(id)?.status === 'published').length : 0
        if (body.changes.status === 'published' && Object.keys(body.changes).length === 1 && getHeader(event, 'accept') === 'application/x-ndjson') {
          const response = event.node.res
          const report = (message: PhotoPublicationEvent) => {
            if (!response.destroyed) response.write(JSON.stringify(message) + '\n')
          }
          setHeader(event, 'Content-Type', 'application/x-ndjson; charset=utf-8')
          setHeader(event, 'Cache-Control', 'no-store, no-transform')
          setHeader(event, 'X-Accel-Buffering', 'no')
          response.flushHeaders()
          const heartbeat = setInterval(() => {
            if (!response.destroyed) response.write('\n')
          }, 15_000)
          try {
            await updateGalleryPhotos(store, body.ids, body.changes, undefined, report)
            report({ type: 'done', alreadyPublished })
          } catch (error) {
            report({ type: 'failed', message: adminError(error).statusMessage || '发布失败，请稍后重试' })
          } finally {
            // A closed client connection does not interrupt the serialized mutation.
            clearInterval(heartbeat)
            response.end()
          }
          return
        }
        return { photos: await updateGalleryPhotos(store, body.ids, body.changes), alreadyPublished }
      }
      if (id === 'order' && method === 'PUT') {
        const body = z.object({ ids: z.array(z.string()).max(100000) }).strict().parse(await readBody(event))
        return libraryPhotos(store.reorderPhotos(body.ids))
      }
      if (id && path.length === 2) {
        const photo = store.getPhoto(id)
        if (!photo || photo.status === 'deleted') throw createError({ statusCode: 404 })
        if (method === 'GET') return libraryPhoto(photo)
        if (method === 'PATCH') return libraryPhoto((await updateGalleryPhotos(store, [id], await readBody(event)))[0]!)
        if (method === 'DELETE') return (await updateGalleryPhotos(store, [id], { status: 'deleted' }))[0]
      }
      if (method === 'POST' && (!id || (path.length === 3 && path[2] === 'retry'))) {
        limitRequests(event, 'upload', 100)
        const existing = id ? store.getPhoto(id) : null
        if (id && (!existing || existing.status === 'deleted')) throw createError({ statusCode: 404 })
        if (processing) throw createError({ statusCode: 429, statusMessage: '正在处理上一张照片，请稍后重试' })
        processing = true
        const photoId = id || randomUUID()
        let filename = 'photo.jpg'
        try {
          let data: Buffer
          if (existing) {
            data = await readOriginal(existing)
            filename = existing.image?.alt || filename
          } else {
            data = await readPhotoUpload(event)
            filename = decodeURIComponent(getHeader(event, 'x-file-name') || filename).slice(0, 300)
          }
          const duplicate = store.findDuplicate(photoHash(data), existing?.id)
          if (duplicate) throw new DuplicatePhotoError(duplicate)
          const asset = await processMediaPhoto(data, photoId, filename)
          const result = existing ? store.replaceAsset(photoId, asset) : store.createPhoto(asset)
          await cleanupLocalAsset(asset)
          return result
        } catch (error) {
          if (!existing && !(error && typeof error === 'object' && 'statusCode' in error)) {
            const failed = store.createPhoto({ id: photoId, processingStatus: 'failed', originalKey: photoId + '.original', exif: {}, error: `图片处理失败，请重试或重新选择 ${PHOTO_FORMATS} 照片` })
            store.updatePhoto(failed.id, { title: filename.replace(/\.[^.]+$/, '').slice(0, 120) })
          }
          throw error
        } finally { processing = false }
      }
    }
    if (path[0] === 'categories') {
      if (method === 'GET') return store.listCategories()
      if (method === 'PUT' && path[1] === 'bulk') return store.saveCategories(await readBody(event))
      if (method === 'PUT') return store.saveCategory(await readBody(event))
    }
    if (path[0] === 'settings') {
      if (method === 'GET' && path[1] === 'gallery-order') return { galleryOrder: store.getSettings().galleryOrder }
      if (method === 'GET') return { ...store.getSettings(), photos: store.publicPhotos() }
      if (method === 'PUT') return store.updateSettings(await readBody(event))
    }
    throw createError({ statusCode: 404, statusMessage: '接口不存在' })
  } catch (error) {
    throw adminError(error)
  }
  }
  return method !== 'GET' && ['photos', 'posts', 'post-media', 'profile-avatar'].includes(path[0] || '') ? serializeMediaMutation(execute) : execute()
})
