// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { Suspense, h, ref, toRaw, watch } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PhotoEdit from '../../app/pages/admin/photos/[id].vue'
import type { AdminPhoto } from '../../shared/types/admin'

const original: AdminPhoto = {
  id: 'photo',
  title: '原题',
  capturedOn: '2026-08-19',
  location: ' 西湖边 · 旧街 ',
  note: '',
  caption: '说明',
  categorySlugs: [],
  exif: {},
  processingStatus: 'ready',
  status: 'draft',
  position: 0,
  updatedAt: ''
}

function bootEditor() {
  return mount({ render: () => h(Suspense, null, { default: () => h(PhotoEdit) }) }, {
    attachTo: document.body,
    global: {
      stubs: { GalleryExifPanel: true, NuxtLink: true, UiCategoryLabel: true, UiEmptyState: true, UiSkeleton: true }
    }
  })
}

type Editor = ReturnType<typeof bootEditor>

function button(editor: Editor, caption: string) {
  return editor.findAll('button').find(control => control.text() === caption)!
}

function locationToggle(editor: Editor) {
  return editor.get<HTMLButtonElement>('button[aria-expanded]')
}

async function openLocation(editor: Editor) {
  await locationToggle(editor).trigger('click')
  await vi.waitFor(() => expect(editor.find('select').exists()).toBe(true))
}

function locationSelect(editor: Editor, name: string) {
  const label = editor.findAll('label').find(item => item.element.firstElementChild?.textContent === name)!
  return label.get<HTMLSelectElement>('select')
}

async function choose(editor: Editor, name: string, value: string) {
  const select = locationSelect(editor, name)
  const option = select.findAll<HTMLOptionElement>('option').find(item => item.text() === value)!
  await select.setValue(option.element.value)
}

describe('admin photo edit location', () => {
  const sendPatch = vi.fn((_url: string, { body }: { body: Partial<AdminPhoto> }) => Promise.resolve({ ...original, ...body }))

  beforeEach(() => {
    vi.stubGlobal('definePageMeta', () => {})
    vi.stubGlobal('useRoute', () => ({ params: { id: original.id } }))
    vi.stubGlobal('useRequestFetch', () => () => Promise.resolve(original))
    vi.stubGlobal('useAsyncData', async (_key: string, load: () => Promise<AdminPhoto>) => ({
      data: ref(await load()),
      pending: ref(false),
      error: ref(null)
    }))
    vi.stubGlobal('useFetch', async () => ({ data: ref([]) }))
    vi.stubGlobal('useAdminFeedback', () => {})
    vi.stubGlobal('ref', ref)
    vi.stubGlobal('toRaw', toRaw)
    vi.stubGlobal('watch', watch)
    vi.stubGlobal('$fetch', sendPatch.mockClear())
  })

  afterEach(() => {
    localStorage.clear()
    vi.unstubAllGlobals()
    document.body.innerHTML = ''
  })

  it('saves an unrelated edit on a photo with a legacy date the browser cannot display', async () => {
    const legacy = { ...original, capturedOn: '2026-02-30' }
    vi.stubGlobal('useRequestFetch', () => () => Promise.resolve(legacy))
    const editor = bootEditor()
    await flushPromises()

    expect(editor.get<HTMLInputElement>('input[type="date"]').element.value).toBe('')
    await editor.get('input[maxlength="120"]').setValue('改过的标题')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()

    expect(sendPatch).toHaveBeenCalledTimes(1)
    expect(sendPatch.mock.lastCall?.[1].body).toMatchObject({ title: '改过的标题' })
    expect(sendPatch.mock.lastCall?.[1].body).not.toHaveProperty('capturedOn')
    editor.unmount()
  })

  it('blocks saving when an existing capture date has been cleared', async () => {
    const editor = bootEditor()
    await flushPromises()
    await editor.get('input[type="date"]').setValue('')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()

    expect(sendPatch).not.toHaveBeenCalled()
    editor.unmount()
  })

  it('omits an untouched legacy location when saving other fields', async () => {
    const editor = bootEditor()
    await flushPromises()

    expect(locationToggle(editor).element.textContent?.trimEnd()).toContain('西湖边 · 旧街')
    await openLocation(editor)
    await choose(editor, '省级行政区', '浙江省')
    await locationSelect(editor, '省级行政区').trigger('keydown', { key: 'Escape' })
    expect(document.activeElement).toBe(locationToggle(editor).element)
    expect(locationToggle(editor).attributes('aria-expanded')).toBe('false')

    expect(editor.get<HTMLInputElement>('input[type="date"]').element.value).toBe('2026-08-19')
    expect(editor.findAll('label').some(label => label.text() === '照片说明（仅后台）')).toBe(true)
    await editor.get('input[type="date"]').setValue('2026-09-10')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body).toMatchObject({ capturedOn: '2026-09-10', caption: '说明' })
    expect(sendPatch.mock.lastCall?.[1].body).not.toHaveProperty('location')
    expect(locationToggle(editor).text()).toContain('西湖边 · 旧街')
    editor.unmount()
  })

  it('applies a district and offers it as a recent choice on the next visit', async () => {
    const editor = bootEditor()
    await flushPromises()
    await openLocation(editor)
    await choose(editor, '省级行政区', '浙江省')
    await choose(editor, '市级行政区', '杭州市')
    await choose(editor, '区县', '西湖区')
    await button(editor, '使用地点').trigger('click')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    const location = '浙江省 杭州市 西湖区'
    expect(sendPatch.mock.lastCall?.[1].body.location).toBe(location)
    editor.unmount()

    const nextEditor = bootEditor()
    await flushPromises()
    await openLocation(nextEditor)
    await button(nextEditor, location).trigger('click')
    expect(locationToggle(nextEditor).text()).toBe(location)
    nextEditor.unmount()
  })

  it.each([
    ['北京市', '朝阳区'],
    ['海南省', '琼海市']
  ])('offers %s direct districts without adding a fictitious city', async (province, district) => {
    const editor = bootEditor()
    await flushPromises()
    await openLocation(editor)
    await choose(editor, '省级行政区', province)
    await choose(editor, '区县', district)
    await button(editor, '使用地点').trigger('click')
    expect(locationToggle(editor).text()).toBe(province + ' ' + district)
    editor.unmount()
  })
})
