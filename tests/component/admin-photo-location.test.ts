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
  image: { src: '/photo.jpg', srcset: '', alt: '旧街上的行人', width: 120, height: 80 },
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

async function editLocation(location = '') {
  vi.stubGlobal('useRequestFetch', () => () => Promise.resolve({ ...original, location }))
  const editor = bootEditor()
  await flushPromises()
  await vi.waitFor(() => expect(editor.findAll('select')).toHaveLength(3))
  return editor
}

function address(editor: Editor) {
  const label = editor.findAll('label').find(item => item.text().includes('具体地址'))!
  return label.get<HTMLInputElement>('input')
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
    vi.stubGlobal('refreshNuxtData', async () => {})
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
    const editor = await editLocation(original.location)
    expect(address(editor).element.value).toBe(original.location)

    expect(editor.get<HTMLInputElement>('input[type="date"]').element.value).toBe('2026-08-19')
    expect(editor.findAll('label').some(label => label.text() === '照片说明（仅后台）')).toBe(true)
    await editor.get('input[type="date"]').setValue('2026-09-10')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body).toMatchObject({ capturedOn: '2026-09-10', caption: '说明' })
    expect(sendPatch.mock.lastCall?.[1].body).not.toHaveProperty('location')
    expect(address(editor).element.value).toBe(original.location)
    editor.unmount()
  })

  it('keeps the existing image description accessible without editing or submitting it', async () => {
    const editor = bootEditor()
    await flushPromises()
    expect(editor.text()).not.toContain('替代文本')
    expect(editor.get('img').attributes('alt')).toBe('旧街上的行人')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch).toHaveBeenCalledTimes(1)
    expect(sendPatch.mock.lastCall?.[1].body).not.toHaveProperty('alt')
    editor.unmount()
  })

  it('distinguishes saving a photo from changing its publication status while requests are pending', async () => {
    const editor = await editLocation()
    const save = button(editor, '保存照片')
    const publish = button(editor, '发布照片')
    let release!: () => void
    const delay = () => new Promise<void>(resolve => { release = resolve })
    sendPatch.mockImplementationOnce(async () => { await delay(); return original })
    await save.trigger('click')
    expect(save.text()).toBe('保存中…')
    expect(save.attributes('aria-busy')).toBe('true')
    expect(publish.attributes('disabled')).toBeDefined()
    release()
    await flushPromises()
    expect(save.text()).toBe('保存照片')
    expect(save.attributes('disabled')).toBeUndefined()

    sendPatch.mockImplementationOnce(async () => { await delay(); return { ...original, status: 'published' } })
    await publish.trigger('click')
    expect(save.text()).toBe('保存照片')
    expect(save.attributes('aria-busy')).toBe('false')
    expect(save.attributes('disabled')).toBeDefined()
    release()
    await flushPromises()
    expect(button(editor, '撤回照片').attributes('disabled')).toBeUndefined()
    editor.unmount()
  })

  it('applies a district and offers it as a recent choice on the next visit', async () => {
    const editor = await editLocation()
    await choose(editor, '省级行政区', '浙江省')
    await choose(editor, '市级行政区', '杭州市')
    await choose(editor, '区县', '西湖区')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    const location = '浙江省 杭州市 西湖区'
    expect(sendPatch.mock.lastCall?.[1].body.location).toBe(location)
    editor.unmount()

    const nextEditor = await editLocation()
    await button(nextEditor, location).trigger('click')
    expect(locationSelect(nextEditor, '区县').element.value).toBe('330106')
    expect(address(nextEditor).element.value).toBe('')
    nextEditor.unmount()
  })

  it('restores the old hierarchy and saves a specific address without putting it in browser history', async () => {
    const editor = await editLocation('浙江省 杭州市 西湖区')
    expect(locationSelect(editor, '省级行政区').element.value).toBe('330000')
    expect(locationSelect(editor, '市级行政区').element.value).toBe('330100')
    expect(locationSelect(editor, '区县').element.value).toBe('330106')
    expect(address(editor).element.value).toBe('')
    expect(address(editor).element.maxLength).toBe(110)
    await address(editor).setValue('  动物园 南门  ')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body.location).toBe('浙江省杭州市西湖区 动物园 南门')
    expect(localStorage.getItem('photo-journal:recent-photo-regions')).toBe('["330106"]')
    editor.unmount()
  })

  it('restores a multi-word address, resets dependent selects, and clears the whole location', async () => {
    const editor = await editLocation('浙江省杭州市西湖区 动物园 南门')
    expect(locationSelect(editor, '区县').element.value).toBe('330106')
    expect(address(editor).element.value).toBe('动物园 南门')
    await choose(editor, '省级行政区', '江苏省')
    expect(locationSelect(editor, '市级行政区').element.value).toBe('')
    expect(locationSelect(editor, '区县').element.value).toBe('')
    expect(address(editor).element.value).toBe('动物园 南门')
    await button(editor, '清除地点').trigger('click')
    expect(address(editor).element.value).toBe('')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body.location).toBe('')
    editor.unmount()
  })

  it('does not guess a region from the start of a free-form place name', async () => {
    const editor = await editLocation('浙江省博物馆 西湖边')
    expect(locationSelect(editor, '省级行政区').element.value).toBe('')
    expect(address(editor).element.value).toBe('浙江省博物馆 西湖边')
    await address(editor).setValue('浙江省博物馆 孤山馆区')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body.location).toBe('浙江省博物馆 孤山馆区')
    editor.unmount()
  })

  it('keeps the full address editable if adding a region exceeds the location limit', async () => {
    const editor = await editLocation()
    await address(editor).setValue('甲'.repeat(120))
    await choose(editor, '省级行政区', '浙江省')
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch).not.toHaveBeenCalled()
    expect(address(editor).element.value).toHaveLength(120)
    await address(editor).setValue('甲'.repeat(116))
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body.location).toHaveLength(120)
    editor.unmount()
  })

  it.each([
    ['北京市', '朝阳区'],
    ['海南省', '琼海市']
  ])('offers %s direct districts without adding a fictitious city', async (province, district) => {
    const editor = await editLocation()
    await choose(editor, '省级行政区', province)
    await choose(editor, '区县', district)
    await button(editor, '保存照片').trigger('click')
    await flushPromises()
    expect(sendPatch.mock.lastCall?.[1].body.location).toBe(province + ' ' + district)
    editor.unmount()
  })
})
