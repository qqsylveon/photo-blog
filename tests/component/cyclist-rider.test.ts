// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import CyclistTransition from '../../app/components/site/CyclistTransition.vue'

const snapshot = { html: '', scrollY: 0 }

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1)
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  { variant: undefined, duration: 1300 },
  { variant: 'pelican', duration: 1700 }
] as const)('keeps the feet on the pedals and finishes the pelican ride at $duration ms', ({ variant, duration }) => {
  let tick!: FrameRequestCallback
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1 })
  vi.spyOn(performance, 'now').mockReturnValue(0)
  const animate = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ cancel() {} } as Animation))
  const wrapper = mount(CyclistTransition, { props: { snapshot, running: true, variant } })
  try {
    expect(wrapper.attributes('data-ride-variant')).toBe(variant ?? 'pelican-fast')
    expect(wrapper.find('.pelican-body #pelican-pouch').exists()).toBe(true)
    expect(wrapper.find('.pelican-bicycle .crank').exists()).toBe(true)
    expect(wrapper.get('.rider-upper--near .foot').attributes('transform')).toBe('translate(254.88 182.72)')
    expect(wrapper.get('.rider-upper--far .foot').attributes('transform')).toBe('translate(209.12 182.72)')
    const rider = wrapper.get<HTMLElement>('.cycling-rider').element
    expect(animate).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ duration }))
    tick(duration - 1)
    expect(rider.style.visibility).toBe('visible')
    tick(duration)
    expect(rider.style.visibility).toBe('hidden')
  } finally {
    wrapper.unmount()
  }
})

it('keeps the original rider artwork when the cyclist variant is selected', () => {
  const wrapper = mount(CyclistTransition, { props: { snapshot, running: false, variant: 'cyclist' } })
  try {
    expect(wrapper.attributes('data-ride-variant')).toBe('cyclist')
    expect(wrapper.find('.rider--body .helmet-shell').exists()).toBe(true)
    expect(wrapper.find('.pelican-body').exists()).toBe(false)
    expect(wrapper.find('.pelican-bicycle').exists()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})
