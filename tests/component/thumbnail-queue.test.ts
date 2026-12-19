// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { useThumbnailQueue } from '../../app/composables/useThumbnailQueue'

afterEach(() => vi.unstubAllGlobals())

it('prioritizes visible thumbnails after a fast jump without starting more than three requests', () => {
  let report!: (entries: Partial<IntersectionObserverEntry>[]) => void
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: typeof report) { report = cb }
    observe() {}
    unobserve() {}
    disconnect() {}
  })
  const page = mount({ setup: () => ({ enqueue: useThumbnailQueue() }), template: '<div />' })
  try {
    const cards = Array.from({ length: 6 }, (_, i) => {
      const card = document.createElement('article')
      card.dataset.adminPhotoId = String(i)
      return card
    })
    const images = cards.map((card, i) => {
      const image = document.createElement('img')
      card.append(image)
      page.vm.enqueue(image, '/photo-' + i + '.webp')
      return image
    })
    // The browser reports the overscan area first when jumping down the list.
    report([-500, -200, 0, 100, 200, window.innerHeight + 600].map((top, i) => ({
      target: cards[i]!, isIntersecting: true, boundingClientRect: new DOMRect(0, top, 200, 100)
    })))
    const started = () => images.flatMap((img, i) => img.hasAttribute('src') ? [i] : [])
    expect(started()).toEqual([2, 3, 4])
    report([{ target: cards[1]!, isIntersecting: false }])
    images[3]!.dispatchEvent(new Event('load'))
    expect(started()).toEqual([0, 2, 3, 4])
  } finally {
    page.unmount()
  }
})
