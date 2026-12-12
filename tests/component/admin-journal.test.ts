// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { computed, h, onDeactivated, ref, Suspense, toRaw, watch, type Component } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import PhotoEdit from '../../app/pages/admin/photos/[id].vue'
import PostList from '../../app/pages/admin/posts/index.vue'

async function renderPage(page: Component) {
  const wrapper = mount({ render: () => h(Suspense, null, { default: () => h(page) }) }, {
    global: {
      stubs: {
        NuxtLink: true, GalleryExifPanel: true, UiIcon: true, UiCategoryLabel: true,
        UiEmptyState: true, UiSkeleton: true,
      },
    },
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  for (const [name, value] of Object.entries({ computed, ref, onDeactivated, toRaw, watch })) vi.stubGlobal(name, value)
  vi.stubGlobal('definePageMeta', () => {})
  vi.stubGlobal('useAdminFeedback', () => {})
  vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({}))
})
afterEach(() => vi.unstubAllGlobals())

it('treats unpublished posts as drafts regardless of their planned audience', async () => {
  const base = { body: '正文', topic: 'life', images: [], viewCount: 0, likeCount: 0 }
  const posts = [
    { ...base, id: '1', title: '仅自己看', status: 'published', visibility: 'private' },
    { ...base, id: '2', title: '公开的', status: 'published', visibility: 'public' },
    { ...base, id: '3', title: '待发布', status: 'draft', visibility: 'public' },
    { ...base, id: '4', title: '待保存', status: 'draft', visibility: 'private' },
  ]
  vi.stubGlobal('useFetch', async () => ({ data: ref(posts), pending: ref(false), error: ref(null) }))
  const page = await renderPage(PostList)
  const select = async (label: string) => {
    const filter = page.get(`button[aria-label="${label}"]`)
    await filter.trigger('click')
    expect(filter.attributes('aria-pressed')).toBe('true')
    return page.findAll('article h2').map(title => title.text())
  }
  expect(await select('公开')).toEqual(['公开的'])
  expect(await select('私密')).toEqual(['仅自己看'])
  expect(await select('草稿')).toEqual(['待发布', '待保存'])
  expect(await select('全部')).toHaveLength(4)
  page.unmount()
})

it('keeps rich formatting and explicit line breaks in a draft card', async () => {
  const base = { topic: 'life', images: [], viewCount: 0, likeCount: 0, status: 'draft', visibility: 'public' }
  const text = '👨‍👩‍👧‍👦' + '雨'.repeat(150) + '👩🏽‍💻'
  const posts = [{
    ...base, id: '1', title: '春日', body: '第一行\n' + text,
    bodyDoc: { type: 'doc', content: [{ type: 'blockquote', content: [{ type: 'paragraph', content: [
      { type: 'text', text: '第一行', marks: [{ type: 'bold' }] },
      { type: 'hardBreak' },
      { type: 'text', text, marks: [{ type: 'italic' }] },
    ] }] }] },
  }]
  vi.stubGlobal('useFetch', async () => ({ data: ref(posts), pending: ref(false), error: ref(null) }))
  const page = await renderPage(PostList)
  expect(page.get('article h2').text()).toBe('春日')
  expect(page.get('article blockquote strong').text()).toBe('第一行')
  expect(page.get('article blockquote br').exists()).toBe(true)
  expect(page.get('article blockquote em').text()).toBe(text)
  page.unmount()
})

it('renders an untitled legacy post as one intact plain-text body', async () => {
  const body = '第一行\n' + '花'.repeat(31) + '👨‍👩‍👧‍👦' + '雨'.repeat(110) + '👩🏽‍💻'
  const posts = [{ id: '1', title: '', body, topic: 'life', images: [], viewCount: 0, likeCount: 0, status: 'published', visibility: 'public' }]
  vi.stubGlobal('useFetch', async () => ({ data: ref(posts), pending: ref(false), error: ref(null) }))
  const page = await renderPage(PostList)
  expect(page.find('article h2').exists()).toBe(false)
  expect(page.get('article p.moment-body').element.textContent).toBe(body)
  page.unmount()
})

it('previews the gallery title fallback and keeps the backstage note out of the photo caption', async () => {
  const photo = {
    id: 'a', status: 'draft', title: '', note: '', caption: '内部记录', exif: {}, categorySlugs: [],
    capturedOn: '2026-12-07', location: '西湖', image: { src: '/asset.jpg', alt: '湖岸', width: 600, height: 400 },
  }
  vi.stubGlobal('useRoute', () => ({ params: { id: photo.id } }))
  vi.stubGlobal('useRequestFetch', () => async () => photo)
  vi.stubGlobal('useAsyncData', async () => ({ data: ref(photo), pending: ref(false), error: ref(null) }))
  vi.stubGlobal('useFetch', async () => ({ data: ref([]) }))
  const page = await renderPage(PhotoEdit)
  const caption = page.get('figure figcaption')
  expect(caption.text()).toContain('湖岸')
  expect(caption.text()).not.toContain('内部记录')
  await page.get('input[maxlength="120"]').setValue('傍晚的湖')
  expect(caption.text()).toContain('傍晚的湖')
  expect(caption.text()).not.toContain('湖岸')
  page.unmount()
})
