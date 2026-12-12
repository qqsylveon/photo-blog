// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import Lenis from 'lenis'
import { computed, defineComponent, h, nextTick, onMounted, reactive, ref, shallowRef, Suspense, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'

import CategoryFilter from '../../app/components/gallery/CategoryFilter.vue'
import GalleryGrid from '../../app/components/gallery/GalleryGrid.vue'
import { usePagePositions } from '../../app/composables/usePagePositions'
import { usePhotoLightbox } from '../../app/composables/usePhotoLightbox'
import Gallery from '../../app/pages/gallery.vue'
import type { GalleryPage, PhotoContext } from '../../app/types/content'
import { mergeGalleryItems } from '../../app/utils/gallery'
import { pageScrollLockKey } from '../../app/utils/page-scroll-lock'
import { createFixtureContentRepository } from '../../server/repositories/fixture-content-repository'

const NuxtLinkStub = defineComponent({
  props: { to: { type: [String, Object], required: true } },
  template: '<a :data-query="typeof to === `object` ? to.query?.category ?? `` : ``"><slot /></a>'
})

describe('gallery category continuity', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('restores category offsets despite ongoing scroll and ignores photo-only history entries', async ({ onTestFinished }) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: ['/', '/gallery'].map(path => ({ path, component: {}, meta: { keepalive: true } }))
    })
    await router.push('/gallery')
    let finish!: () => Promise<void>
    vi.stubGlobal('useRouter', () => router)
    vi.stubGlobal('useNuxtApp', () => ({
      hook: (_name: string, callback: typeof finish) => { finish = callback; return () => {} }
    }))
    const scrollTo = vi.spyOn(window, 'scrollTo')
    const motion = new Lenis({ autoResize: false })
    vi.spyOn(motion, 'limit', 'get').mockReturnValue(3000)
    onTestFinished(() => motion.destroy())
    const wrapper = mount(defineComponent({ setup() { usePagePositions(); return () => h('div') } }), {
      global: { provide: { [pageScrollLockKey]: (locked: boolean) => locked ? motion.stop() : motion.start() } }
    })
    window.scrollTo({ top: 1875 })
    await router.push('/gallery?category=nature')
    window.scrollTo({ top: 927 })
    motion.resize()
    motion.scrollTo(0)
    await router.push('/gallery')
    await nextTick()
    motion.raf(100)
    motion.raf(116)
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 1875, behavior: 'instant' })
    scrollTo.mockClear()
    await router.push('/gallery?photo=winter-1')
    await nextTick()
    expect(scrollTo).not.toHaveBeenCalled()
    await router.push('/')
    await finish()
    await router.push('/gallery?category=nature')
    await finish()
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 927, behavior: 'instant' })
    wrapper.unmount()
  })

  async function openGallery(
    first: GalleryPage,
    fetchPage: (category?: string, cursor?: string) => Promise<GalleryPage>,
    fetchPhoto?: () => Promise<PhotoContext>
  ) {
    const route = reactive<{ query: { category?: string } }>({ query: {} })
    let lightbox!: ReturnType<typeof usePhotoLightbox>
    const globals = {
      computed, ref, shallowRef, watch, onMounted,
      definePageMeta: () => {}, useSeoMeta: () => {}, useRoute: () => route,
      usePhotoLightbox: (load: Parameters<typeof usePhotoLightbox>[0]) => (lightbox = usePhotoLightbox(load)),
      useAsyncData: () => ({ data: shallowRef(first), error: ref(null) }),
      $fetch: (path: string, { query }: { query: { category?: string; cursor?: string } }) =>
        path.startsWith('/api/public/photos/') ? fetchPhoto?.() : fetchPage(query.category, query.cursor)
    }
    for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value)
    const wrapper = mount(defineComponent({ render: () => h(Suspense, () => h(Gallery)) }), {
      global: {
        components: { GalleryGrid },
        stubs: { GalleryCategoryFilter: true, GalleryPhotoLightbox: true, UiSkeleton: true, UiEmptyState: true, NuxtLink: NuxtLinkStub }
      }
    })
    await flushPromises()
    const select = async (category?: string) => {
      route.query.category = category
      await nextTick()
    }
    const ids = () => wrapper.findAll('[data-photo-id]').map(card => card.attributes('data-photo-id'))
    return { wrapper, select, ids, lightbox }
  }

  it('pairs the gallery title with a decorative roll of film', async () => {
    const first = await createFixtureContentRepository().listGallery({ limit: 1 })
    const { wrapper } = await openGallery(first, async () => first)
    const title = wrapper.get('.gallery-heading h1')
    expect(title.text()).toBe('摄影集')
    expect(title.get('[data-doodle="film"]').attributes('aria-hidden')).toBe('true')
    wrapper.unmount()
  })

  it('renders every previously loaded page on the first update and resumes from its own cursor', async () => {
    const first = await createFixtureContentRepository().listGallery({ limit: 1 })
    const [one, two, three, other] = (await createFixtureContentRepository().listGallery({ limit: 4 })).items
    const calls: Array<[string | undefined, string | undefined]> = []
    const { wrapper, select, ids } = await openGallery(first, async (category, cursor) => {
      calls.push([category, cursor])
      if (category) return { ...first, items: [other!], nextCursor: null }
      return cursor === one!.id
        ? { ...first, items: [one!, two!], nextCursor: two!.id }
        : { ...first, items: [three!], nextCursor: null }
    })
    await wrapper.get('.gallery-more button').trigger('click')
    await flushPromises()
    await select('nature')
    await flushPromises()
    expect(ids()).toEqual([other!.id])
    await select()
    expect(ids()).toEqual([one!.id, two!.id])
    await wrapper.get('.gallery-more button').trigger('click')
    await flushPromises()
    await select('nature')
    expect(ids()).toEqual([other!.id])
    await select()
    expect(ids()).toEqual([one!.id, two!.id, three!.id])
    expect(calls).toEqual([[undefined, one!.id], ['nature', undefined], [undefined, two!.id]])
    wrapper.unmount()
  })

  it('keeps a single pending request with its category and isolates late responses', async () => {
    const first = await createFixtureContentRepository().listGallery({ limit: 1 })
    const nature = await createFixtureContentRepository().listGallery({ category: 'nature', limit: 2 })
    let resolve!: (page: GalleryPage) => void
    const delayed = new Promise<GalleryPage>(done => { resolve = done })
    const fetchPage = vi.fn(() => delayed)
    const { wrapper, select, ids } = await openGallery(first, fetchPage)
    await select('nature')
    await select()
    await select('nature')
    await select()
    resolve(nature)
    await flushPromises()
    expect(ids()).toEqual(['winter-1'])
    await select('nature')
    expect(ids()).toEqual(['winter-1', 'winter-2'])
    expect(fetchPage).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('retains pages reached through the filmstrip even when an earlier load-more response arrives later', async () => {
    const repo = createFixtureContentRepository()
    const first = await repo.listGallery({ limit: 1 })
    const last = (await repo.getPhotoContext('winter-3'))!
    let resolve!: (page: GalleryPage) => void
    const delayed = new Promise<GalleryPage>(done => { resolve = done })
    const { wrapper, select, ids, lightbox } = await openGallery(first, async category =>
      category ? { ...first, items: [], nextCursor: null } : delayed, async () => (await repo.getPhotoContext('winter-1'))!)
    await wrapper.get('.gallery-more button').trigger('click')
    await wrapper.get('[data-photo-id="winter-1"]').trigger('click')
    await flushPromises()
    lightbox.navigatePhoto('winter-3')
    await nextTick()
    lightbox.closePhoto()
    await select('nature')
    resolve({ ...first, items: [last.siblings[1]!], nextCursor: 'obsolete' })
    await flushPromises()
    expect(ids()).toEqual([])
    await select()
    expect(ids()).toEqual(last.siblings.map(photo => photo.id))
    expect(wrapper.find('.gallery-more').exists()).toBe(false)
    wrapper.unmount()
  })

  it('opens immediately and keeps the chosen photo when the rest of the filmstrip arrives', async () => {
    const repo = createFixtureContentRepository()
    const first = await repo.listGallery({ limit: 2 })
    let resolve!: (context: PhotoContext) => void
    const delayed = new Promise<PhotoContext>(done => { resolve = done })
    const { wrapper, lightbox } = await openGallery(first, async () => first, () => delayed)
    await wrapper.get('[data-photo-id="winter-1"]').trigger('click')
    expect(lightbox.context.value?.photo.id).toBe('winter-1')
    expect(lightbox.loading.value).toBe(true)
    lightbox.navigatePhoto('winter-2')
    resolve((await repo.getPhotoContext('winter-1'))!)
    await flushPromises()
    expect(lightbox.context.value?.photo.id).toBe('winter-2')
    expect(lightbox.context.value?.index).toBe(1)
    expect(lightbox.context.value?.siblings).toHaveLength(5)
    lightbox.closePhoto()
    wrapper.unmount()
  })

  it('keeps the grid photos usable when the optional full context fails', async () => {
    const first = await createFixtureContentRepository().listGallery({ limit: 2 })
    const { wrapper, lightbox } = await openGallery(first, async () => first, async () => { throw new Error('offline') })
    await wrapper.get('[data-photo-id="winter-1"]').trigger('click')
    await flushPromises()
    expect(lightbox.isOpen.value).toBe(true)
    expect(lightbox.loading.value).toBe(false)
    lightbox.navigatePhoto('winter-2')
    expect(lightbox.context.value?.photo.id).toBe('winter-2')
    wrapper.unmount()
  })

  it('does not open a delayed photo after leaving and returning to its category', async () => {
    const repo = createFixtureContentRepository()
    const first = await repo.listGallery({ limit: 1 })
    let resolve!: (context: PhotoContext) => void
    const delayed = new Promise<PhotoContext>(done => { resolve = done })
    const { wrapper, select, lightbox } = await openGallery(first, async () => first, () => delayed)
    await wrapper.get('[data-photo-id="winter-1"]').trigger('click')
    expect(lightbox.loading.value).toBe(true)
    await select('nature')
    await select()
    resolve((await repo.getPhotoContext('winter-1'))!)
    await flushPromises()
    expect(lightbox.isOpen.value).toBe(false)
    wrapper.unmount()
  })
})

describe('gallery page components', () => {
  it('builds shareable category links and marks the active category', () => {
    const wrapper = mount(CategoryFilter, {
      props: {
        categories: [{ slug: 'nature', name: '自然' }, { slug: 'portrait', name: '人像' }],
        activeCategory: 'nature'
      },
      global: { stubs: { NuxtLink: NuxtLinkStub } }
    })

    expect(wrapper.get('[data-category="nature"]').attributes('data-query')).toBe('nature')
    expect(wrapper.get('[data-category="nature"]').attributes('aria-current')).toBe('page')
    expect(wrapper.get('[data-category="all"]').attributes('data-query')).toBe('')
  })

  it('shows an accessible empty state for a category with no photos', () => {
    const wrapper = mount(GalleryGrid, { props: { items: [] }, global: { stubs: { NuxtLink: NuxtLinkStub } } })

    expect(wrapper.get('[role="status"]').text()).toContain('暂时没有照片')
  })

  it('preserves image ratio and omits the largest lightbox source', async () => {
    const item = (await createFixtureContentRepository().listGallery({ limit: 1 })).items[0]!
    const wrapper = mount(GalleryGrid, { props: { items: [item] }, global: { stubs: { NuxtLink: NuxtLinkStub } } })
    const card = wrapper.get('[data-photo-id="winter-1"]')
    const image = card.get('img')

    expect(card.attributes('style')).toContain(`aspect-ratio: ${item.image.width} / ${item.image.height}`)
    expect(image.attributes('loading')).toBe('lazy')
    expect(image.attributes('srcset')).not.toContain('1920w')
  })

  it('appends a page without duplicating an item already displayed', async () => {
    const page = await createFixtureContentRepository().listGallery({ limit: 3 })

    const merged = mergeGalleryItems(page.items.slice(0, 2), [...page.items.slice(1), page.items[2]!])

    expect(merged.map(photo => photo.id)).toEqual(['winter-1', 'winter-2', 'winter-3'])
  })
})
