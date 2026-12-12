// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { computed, h, reactive, ref, shallowRef, Suspense, watch, type Component } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Settings from '../../app/pages/admin/settings.vue'
import Categories from '../../app/pages/admin/categories.vue'
import UiCategoryLabel from '../../app/components/ui/CategoryLabel.vue'
import UiProgressiveImage from '../../app/components/ui/ProgressiveImage.vue'
import { defaultSiteCopy } from '../../shared/notebook'
import type { AdminCategory } from '../../shared/types/admin'

async function openPage(page: Component) {
  const wrapper = mount({ render: () => h(Suspense, null, { default: () => h(page) }) }, {
    attachTo: document.body,
    global: {
      components: { UiCategoryLabel, UiProgressiveImage },
      stubs: { UiIcon: true, UiEmptyState: true, UiSkeleton: true, NotebookCardOrnament: true }
    }
  })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  for (const [name, value] of Object.entries({ computed, reactive, ref, watch })) vi.stubGlobal(name, value)
  vi.stubGlobal('definePageMeta', () => {})
  vi.stubGlobal('useAdminFeedback', () => {})
  vi.stubGlobal('refreshNuxtData', async () => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

it('previews the unsaved homepage copy and scale, then marks the returned copy as saved', async () => {
  vi.stubGlobal('useFetch', async (url: string) => ({
    data: shallowRef(url.endsWith('/site-content') ? { ...defaultSiteCopy } : { photos: [], featuredPhotoIds: [] }),
    pending: ref(false), error: ref(null)
  }))
  vi.stubGlobal('$fetch', async (_url: string, { body }: { body: typeof defaultSiteCopy }) => ({ ...body }))
  const page = await openPage(Settings)
  await page.get('textarea[maxlength="400"]').setValue('五月的风\n吹过水面')
  await page.get('select').setValue('120')
  await page.get('input[maxlength="24"]').setValue('翻开相册')
  const preview = page.get('[aria-label="首页预览"]')
  expect(preview.get('blockquote').text()).toBe('五月的风\n吹过水面')
  expect(preview.get('blockquote').element.style.getPropertyValue('--home-quote-scale')).toBe('1.2')
  expect(preview.text()).toContain('翻开相册')
  expect(page.text()).toContain('有未保存的修改')
  await page.get('.admin-copy-editor').trigger('submit')
  await flushPromises()
  expect(page.text()).not.toContain('有未保存的修改')
  page.unmount()
})

describe('editing photo categories', () => {
  let saved: AdminCategory[]
  beforeEach(() => {
    saved = [
      { slug: 'river', name: '沿河', position: 0, active: true },
      { slug: 'bike', name: '骑车 🚴🏻‍♂️', position: 1, active: true }
    ]
    const data = shallowRef(structuredClone(saved))
    vi.stubGlobal('useFetch', async () => ({
      data, pending: ref(false), error: ref(null),
      refresh: async () => { data.value = structuredClone(saved) }
    }))
    vi.stubGlobal('$fetch', async (_url: string, { body }: { body: AdminCategory }) => {
      saved = saved.filter(item => item.slug !== body.slug).concat({ ...body })
      return { ...body }
    })
  })

  it('previews the public order and visibility of edited labels and focuses the selected name', async () => {
    const page = await openPage(Categories)
    const [river, bike] = page.findAll('.admin-category-row')
    await river!.get('input[type="number"]').setValue('3')
    await river!.get('input[maxlength="40"]').setValue('晚风 🌸')
    const preview = page.get('[aria-label="摄影集分类预览"]')
    expect(preview.findAll('button').map(button => button.text())).toEqual(['骑车 🚴🏻‍♂️', '晚风 🌸'])
    await preview.get('button').trigger('click')
    expect(document.activeElement).toBe(bike!.get('input[maxlength="40"]').element)
    await bike!.get('input[type="checkbox"]').setValue(false)
    expect(preview.text()).not.toContain('骑车')
    expect(preview.text()).toContain('晚风 🌸')
    page.unmount()
  })

  it('keeps other edits local when saving one category and refreshing the list', async () => {
    const page = await openPage(Categories)
    const [river, bike] = page.findAll('.admin-category-row')
    await river!.get('input[maxlength="40"]').setValue('河边')
    await bike!.get('input[maxlength="40"]').setValue('晨骑')
    await river!.trigger('submit')
    await flushPromises()
    expect(saved.find(item => item.slug === 'river')?.name).toBe('河边')
    expect(saved.find(item => item.slug === 'bike')?.name).toBe('骑车 🚴🏻‍♂️')
    expect(bike!.get<HTMLInputElement>('input[maxlength="40"]').element.value).toBe('晨骑')
    page.unmount()
  })

  it('prevents a new category from overwriting an existing slug', async () => {
    const page = await openPage(Categories)
    const form = page.get('.admin-category-new')
    await form.get('input[maxlength="40"]').setValue('池塘')
    await form.get('input[maxlength="80"]').setValue('river')
    await form.trigger('submit')
    await flushPromises()
    expect(saved.find(item => item.slug === 'river')?.name).toBe('沿河')
    expect(form.text()).toContain('已使用')
    page.unmount()
  })

  it('appends new categories after the saved order without applying a draft position', async () => {
    const page = await openPage(Categories)
    await page.get('.admin-category-row input[type="number"]').setValue('42')
    const form = page.get('.admin-category-new')
    await form.get('input[maxlength="40"]').setValue('路上 🚴🏻‍♂️')
    await form.get('input[maxlength="80"]').setValue('on-the-road')
    expect(form.text()).toContain('路上 🚴🏻‍♂️')
    await form.trigger('submit')
    await flushPromises()
    expect(saved.at(-1)).toEqual({ slug: 'on-the-road', name: '路上 🚴🏻‍♂️', active: true, position: 2 })
    expect(page.get<HTMLInputElement>('.admin-category-row input[type="number"]').element.value).toBe('42')
    expect(form.get<HTMLInputElement>('input[maxlength="80"]').element.value).toBe('')
    page.unmount()
  })
})
