import { computed, shallowRef } from 'vue'
import { onPageActive } from '../utils/active-page'

import type { GalleryPhoto, PhotoContext } from '~/types/content'

type FetchPhotoContext = (photoId: string, signal: AbortSignal) => Promise<PhotoContext>

function contextFor(siblings: GalleryPhoto[], id: string): PhotoContext | null {
  const index = siblings.findIndex(photo => photo.id === id)
  const photo = siblings[index]
  return photo ? { photo, index, siblings } : null
}

const photoUrl = (photoId?: string) => {
  const url = new URL(window.location.href)
  if (photoId) url.searchParams.set('photo', photoId)
  else url.searchParams.delete('photo')
  return `${url.pathname}${url.search}${url.hash}`
}

export const usePhotoLightbox = (fetchContext: FetchPhotoContext) => {
  const context = shallowRef<PhotoContext | null>(null)
  const loading = shallowRef(false)
  const originScrollY = shallowRef<number | null>(null)
  let pending: AbortController | undefined

  const load = async (photoId: string, hasPreview = false) => {
    pending?.abort()
    const request = new AbortController()
    pending = request
    loading.value = true
    try {
      const loaded = await fetchContext(photoId, request.signal)
      if (request.signal.aborted) return false
      // The visitor may already have moved through the visible photos.
      // Extend the strip without jumping back to the initially clicked one.
      const active = hasPreview && context.value?.photo.id
      context.value = active && active !== photoId
        ? contextFor(loaded.siblings, active) ?? context.value
        : loaded
      return true
    } catch {
      return false
    } finally {
      if (pending === request) {
        pending = undefined
        loading.value = false
      }
    }
  }

  const openPhoto = async (photoId: string, grid: GalleryPhoto[] = []) => {
    if (import.meta.client) originScrollY.value = window.scrollY
    const preview = contextFor(grid, photoId)
    if (preview) context.value = preview
    else if (!await load(photoId)) return
    if (import.meta.client) {
      // Without a prior router navigation the browser can save the fixed body's
      // zero offset and override the lightbox's own instant restoration on Back.
      history.scrollRestoration = 'manual'
      history.pushState({ photoId }, '', photoUrl(photoId))
    }
    if (preview) await load(photoId, true)
  }

  const navigatePhoto = (photoId: string) => {
    const current = context.value
    if (!current || current.photo.id === photoId) return
    const next = contextFor(current.siblings, photoId)
    if (!next) return
    context.value = next
    // Only opening from the grid owns a history entry. A shared URL can also
    // switch photos, but Close must keep the visitor on the gallery page.
    if (import.meta.client) {
      const state = history.state?.photoId ? { photoId } : history.state
      history.replaceState(state, '', photoUrl(photoId))
    }
  }

  const reset = () => {
    pending?.abort()
    pending = undefined
    loading.value = false
    context.value = null
    originScrollY.value = null
  }
  const closePhoto = () => {
    reset()
    if (!import.meta.client) return
    if (history.state?.photoId) history.back()
    else history.replaceState(history.state, '', photoUrl())
  }

  const nextPhoto = () => {
    if (!context.value?.siblings.length) return Promise.resolve()
    const index = (context.value.index + 1) % context.value.siblings.length
    return navigatePhoto(context.value.siblings[index]!.id)
  }

  const previousPhoto = () => {
    if (!context.value?.siblings.length) return Promise.resolve()
    const index = (context.value.index - 1 + context.value.siblings.length) % context.value.siblings.length
    return navigatePhoto(context.value.siblings[index]!.id)
  }

  const onPopState = () => {
    const photoId = new URL(window.location.href).searchParams.get('photo')
    if (photoId) void load(photoId)
    else reset()
  }

  onPageActive(() => {
    window.addEventListener('popstate', onPopState)
    const photoId = new URL(window.location.href).searchParams.get('photo')
    if (photoId) void load(photoId)
    return () => {
      window.removeEventListener('popstate', onPopState)
      reset()
    }
  })

  return {
    context,
    loading,
    originScrollY,
    isOpen: computed(() => context.value !== null),
    openPhoto,
    closePhoto,
    reset,
    navigatePhoto,
    nextPhoto,
    previousPhoto
  }
}
