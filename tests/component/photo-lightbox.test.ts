// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ExifPanel from '../../app/components/gallery/ExifPanel.vue'
import PhotoLightbox from '../../app/components/gallery/PhotoLightbox.vue'
import { createFixtureContentRepository } from '../../server/repositories/fixture-content-repository'

describe('photo lightbox', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    document.body.style.overflow = ''
  })

  it('renders only the approved EXIF labels', () => {
    const wrapper = mount(ExifPanel, {
      props: {
        exif: {
          camera: 'FUJIFILM X-T5', lens: 'XF 35mm', focalLengthMm: 35,
          aperture: 2, shutter: '1/500', iso: 160, capturedAt: '2025-12-16',
          gpsLatitude: 30.25, serialNumber: 'SECRET'
        } as never
      }
    })

    expect(wrapper.text()).toContain('相机')
    expect(wrapper.text()).toContain('镜头')
    expect(wrapper.text()).toContain('焦距')
    expect(wrapper.text()).toContain('光圈')
    expect(wrapper.text()).toContain('快门')
    expect(wrapper.text()).toContain('ISO')
    expect(wrapper.text()).toContain('拍摄时间')
    expect(wrapper.text()).not.toContain('GPS')
    expect(wrapper.text()).not.toContain('SECRET')
    expect(wrapper.findAll('dt svg[aria-hidden="true"]')).toHaveLength(7)
  })

  it('collapses duplicate camera makes only at the start of the displayed name', async () => {
    const exif = { camera: 'Canon Canon EOS R7' }
    const wrapper = mount(ExifPanel, { props: { exif } })
    expect(wrapper.get('dd').text()).toBe('Canon EOS R7')
    expect(exif.camera).toBe('Canon Canon EOS R7')
    await wrapper.setProps({ exif: { camera: 'SONY ILCE-7M4' } })
    expect(wrapper.get('dd').text()).toBe('SONY ILCE-7M4')
    await wrapper.setProps({ exif: {} })
    expect(wrapper.find('dl').exists()).toBe(false)
  })

  it('formats fractional focal lengths and apertures without EXIF float artifacts', () => {
    const wrapper = mount(ExifPanel, { props: { exif: { focalLengthMm: 6.764999865652793, aperture: 1.7799999713880652 } } })
    expect(wrapper.findAll('dd').map(field => field.text())).toEqual(['6.765 mm', 'f/1.78'])
  })

  it.each([
    ['2026-08-19T04:37:12Z', '2026-08-19 12:37'],
    ['2026-08-18T19:05:00.000Z', '2026-08-19 03:05'],
    ['2026-08-19T12:37:12+08:00', '2026-08-19 12:37'],
    ['2026-08-19T12:37:12+02:00', '2026-08-19 12:37'],
    ['2026-08-19T12:37:12', '2026-08-19 12:37'],
    ['2026-08-19', '2026-08-19']
  ])('displays camera capture time correctly for %s', (capturedAt, expected) => {
    const wrapper = mount(ExifPanel, { props: { exif: { capturedAt } } })
    expect(wrapper.get('dd').text()).toBe(expected)
  })

  it('shows only the public note as the photo description', async () => {
    const context = (await createFixtureContentRepository().getPhotoContext('winter-1'))!
    const photo = { ...context.photo, note: '照片的公开随笔', caption: '仅管理员可见的说明' }
    const wrapper = mount(PhotoLightbox, {
      props: { open: true, context: { ...context, photo } },
      global: { stubs: { Teleport: true } }
    })

    try {
      expect(wrapper.get('h2').text()).toBe('山风越过枯草。')
      expect(wrapper.get('img').attributes('alt')).toBe('冬日山坡上被侧光照亮的枯草')
      expect(wrapper.text()).toContain('照片的公开随笔')
      expect(wrapper.text()).not.toContain('仅管理员可见的说明')
      await wrapper.setProps({ context: { ...context, photo: { ...photo, note: '' } } })
      expect(wrapper.text()).not.toContain('照片的公开随笔')
      expect(wrapper.text()).not.toContain('仅管理员可见的说明')
    } finally {
      wrapper.unmount()
    }
  })

  it('navigates within siblings, locks the page, closes on Escape, and restores focus', async () => {
    const context = await createFixtureContentRepository().getPhotoContext('winter-2')
    const trigger = document.createElement('button')
    trigger.textContent = 'trigger'
    document.body.append(trigger)
    trigger.focus()

    const wrapper = mount(PhotoLightbox, {
      attachTo: document.body,
      props: { open: true, context },
      global: {
        stubs: {
          Teleport: true,
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
        }
      }
    })

    expect(document.body.style.overflow).toBe('hidden')
    expect(wrapper.findAll('a')).toHaveLength(0)
    await wrapper.get('[data-action="next"]').trigger('click')
    expect(wrapper.emitted('navigate')?.[0]).toEqual(['winter-3'])

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)

    await wrapper.setProps({ open: false })
    await nextTick()
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(trigger)
  })

  it('restores the click position without using the document smooth scroll', async () => {
    const context = await createFixtureContentRepository().getPhotoContext('winter-2')
    const restore = vi.spyOn(window, 'scrollTo')
    const wrapper = mount(PhotoLightbox, {
      props: { open: true, context, originScrollY: 3200 },
      global: { stubs: { Teleport: true } }
    })
    try {
      await wrapper.setProps({ open: false })
      expect(restore).toHaveBeenLastCalledWith({ left: 0, top: 3200, behavior: 'instant' })
    } finally {
      wrapper.unmount()
      restore.mockRestore()
    }
  })
})
