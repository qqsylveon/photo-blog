// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { nextTick, onBeforeUnmount, onMounted, ref, computed, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ViewPreference from '../../app/components/admin/ViewPreference.vue'
import { excludeLocalViews, initializeAdminViewPreference } from '../../app/utils/view-preference'
import MomentCard from '../../app/components/notebook/MomentCard.vue'
import PhotoLightbox from '../../app/components/gallery/PhotoLightbox.vue'
import { createFixtureContentRepository } from '../../server/repositories/fixture-content-repository'

beforeEach(() => {
  vi.useFakeTimers()
  for (const [name, value] of Object.entries({ ref, computed, watch, onBeforeUnmount, onMounted })) vi.stubGlobal(name, value)
  vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ total: 21 }))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

it('remembers the browser switch and skips both view requests without changing displayed totals', async () => {
  const context = (await createFixtureContentRepository().getPhotoContext('winter-1'))!
  expect(excludeLocalViews()).toBe(false)
  initializeAdminViewPreference()
  expect(excludeLocalViews()).toBe(true)
  const settings = mount(ViewPreference)
  await nextTick()
  expect(settings.get('button').attributes('aria-checked')).toBe('true')
  settings.unmount()
  const toggle = mount(ViewPreference)
  await nextTick()
  expect(toggle.get('button').attributes('aria-checked')).toBe('true')

  const viewer = mount(PhotoLightbox, {
    props: { open: true, context }, global: { stubs: { Teleport: true } }
  })
  const image = viewer.get('img[data-lightbox-photo-id]')
  Object.defineProperties(image.element, { complete: { value: true }, naturalWidth: { value: 640 } })
  await image.trigger('load')
  expect(viewer.get('.photo-lightbox__views').text()).toContain(context.photo.viewCount + ' 次查看')
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private handler: (entries: { isIntersecting: boolean; target: Element }[]) => void) {}
    observe(target: Element) { this.handler([{ isIntersecting: true, target }]) }
    unobserve() {}
    disconnect() {}
  })
  const moment = mount(MomentCard, {
    props: { readable: true, author: '作者', post: { id: 'one', title: '测试', body: '今天', publishedAt: '2026-10-30T01:00:00Z',
      updatedAt: '', topic: 'life', topicLabel: '生活', images: [], viewCount: 12, likeCount: 0, liked: false } },
    global: { stubs: { NotebookCardOrnament: true, UiAuthorAvatar: true, UiProgressiveImage: true } }
  })
  await vi.advanceTimersByTimeAsync(1200)
  expect(moment.get('[data-post-views]').text()).toContain('12 次浏览')
  expect($fetch).not.toHaveBeenCalled()

  await toggle.get('button').trigger('click')
  initializeAdminViewPreference()
  expect(excludeLocalViews()).toBe(false)
  await image.trigger('load')
  await moment.setProps({ readable: false })
  await moment.setProps({ readable: true })
  await vi.advanceTimersByTimeAsync(1200)
  expect($fetch).toHaveBeenCalledWith('/api/public/photos/winter-1/view', { method: 'POST' })
  expect($fetch).toHaveBeenCalledWith('/api/public/posts/one/view', { method: 'POST' })
  moment.unmount()
  viewer.unmount()
  toggle.unmount()
})

it('does not claim views are excluded if browser storage rejects writes', async () => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => { throw new Error('storage blocked') }
  })
  const toggle = mount(ViewPreference)
  await toggle.get('button').trigger('click')
  expect(toggle.get('button').attributes('aria-checked')).toBe('false')
  expect(toggle.get('[role="alert"]').text()).toContain('保存')
  toggle.unmount()
})
