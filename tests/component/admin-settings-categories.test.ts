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
    vi.stubGlobal('$fetch', vi.fn(async (url: string, { body }: { body: AdminCategory | AdminCategory[] }) => {
      if (Array.isArray(body)) {
        expect(url).toBe('/api/admin/categories/bulk')
        saved = body.map((item, position) => ({ ...item, position }))
        return structuredClone(saved)
      }
      saved = saved.filter(item => item.slug !== body.slug).concat({ ...body })
      return { ...body }
    }))
  })

  it('previews the public order and visibility of edited labels and focuses the selected name', async () => {
    const page = await openPage(Categories)
    const [river, bike] = page.findAll('.admin-category-row')
    expect(page.find('input[type="number"]').exists()).toBe(false)
    await river!.get('.category-grip').trigger('keydown', { key: 'ArrowDown' })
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

  it('saves names, visibility and the new order together only on submit', async () => {
    const page = await openPage(Categories)
    const [river, bike] = page.findAll('.admin-category-row')
    await river!.get('input[maxlength="40"]').setValue('河边')
    await bike!.get('input[maxlength="40"]').setValue('晨骑')
    await river!.get('input[type="checkbox"]').setValue(false)
    await bike!.get('.category-grip').trigger('keydown', { key: 'ArrowUp' })
    expect($fetch).not.toHaveBeenCalled()
    await page.get('.admin-category-list').trigger('submit')
    await flushPromises()
    expect($fetch).toHaveBeenCalledTimes(1)
    expect(saved).toEqual([
      { slug: 'bike', name: '晨骑', active: true, position: 0 },
      { slug: 'river', name: '河边', active: false, position: 1 }
    ])
    expect(page.get('.admin-category-list button[type="submit"]').attributes('disabled')).toBeDefined()
    page.unmount()
  })

  it('keeps the reordered draft available to retry after a failed save', async () => {
    const page = await openPage(Categories)
    vi.mocked($fetch).mockRejectedValueOnce(new Error('network error'))
    await page.get('.category-grip').trigger('keydown', { key: 'ArrowDown' })
    await page.get('.admin-category-list').trigger('submit')
    await flushPromises()
    expect(saved[0]?.slug).toBe('river')
    expect(page.get('.row-slug').text()).toBe('bike')
    await page.get('.admin-category-list').trigger('submit')
    await flushPromises()
    expect(saved[0]?.slug).toBe('bike')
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
    await page.get('.category-grip').trigger('keydown', { key: 'ArrowDown' })
    const form = page.get('.admin-category-new')
    await form.get('input[maxlength="40"]').setValue('路上 🚴🏻‍♂️')
    await form.get('input[maxlength="80"]').setValue('on-the-road')
    expect(form.text()).toContain('路上 🚴🏻‍♂️')
    await form.trigger('submit')
    await flushPromises()
    expect(saved.at(-1)).toEqual({ slug: 'on-the-road', name: '路上 🚴🏻‍♂️', active: true, position: 2 })
    expect(page.findAll('.row-slug').map(label => label.text())).toEqual(['bike', 'river', 'on-the-road'])
    expect(form.get<HTMLInputElement>('input[maxlength="80"]').element.value).toBe('')
    page.unmount()
  })
})
