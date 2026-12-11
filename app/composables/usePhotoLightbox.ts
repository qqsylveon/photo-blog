import { computed, shallowRef } from 'vue'
import { onPageActive } from '../utils/active-page'

import type { PhotoContext } from '~/types/content'

type FetchPhotoContext = (photoId: string) => Promise<PhotoContext>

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
  let generation = 0

  const load = async (photoId: string) => {
    const requestGeneration = ++generation
    loading.value = true
    try {
      const loaded = await fetchContext(photoId)
      if (requestGeneration !== generation) return false
      context.value = loaded
      return true
    } catch {
      return false
    } finally {
      if (requestGeneration === generation) loading.value = false
    }
  }

  const openPhoto = async (photoId: string) => {
    if (import.meta.client) originScrollY.value = window.scrollY
    if (await load(photoId) && import.meta.client) {
      // Without a prior router navigation the browser can save the fixed body's
      // zero offset and override the lightbox's own instant restoration on Back.
      history.scrollRestoration = 'manual'
      history.pushState({ photoId }, '', photoUrl(photoId))
    }
  }

  const navigatePhoto = (photoId: string) => {
    const current = context.value
    if (!current || current.photo.id === photoId) return
    const index = current.siblings.findIndex(photo => photo.id === photoId)
    const photo = current.siblings[index]
    if (!photo) return
    context.value = { photo, index, siblings: current.siblings }
    // Only opening from the grid owns a history entry. A shared URL can also
    // switch photos, but Close must keep the visitor on the gallery page.
    if (import.meta.client) {
      const state = history.state?.photoId ? { photoId } : history.state
      history.replaceState(state, '', photoUrl(photoId))
    }
  }

  const closePhoto = () => {
    generation++
    loading.value = false
    context.value = null
    originScrollY.value = null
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
    else {
      generation++
      loading.value = false
      context.value = null
      originScrollY.value = null
    }
  }

  onPageActive(() => {
    window.addEventListener('popstate', onPopState)
    const photoId = new URL(window.location.href).searchParams.get('photo')
    if (photoId) void load(photoId)
    return () => {
      window.removeEventListener('popstate', onPopState)
      generation++
      loading.value = false
      context.value = null
      originScrollY.value = null
    }
  })

  return {
    context,
    loading,
    originScrollY,
    isOpen: computed(() => context.value !== null),
    openPhoto,
    closePhoto,
    navigatePhoto,
    nextPhoto,
    previousPhoto
  }
}
