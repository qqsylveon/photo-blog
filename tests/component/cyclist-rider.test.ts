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

it('renders the pelican by default with each webbed foot at the corresponding bicycle pedal', () => {
  const wrapper = mount(CyclistTransition, { props: { snapshot, running: false } })
  try {
    expect(wrapper.attributes('data-ride-variant')).toBe('pelican')
    expect(wrapper.find('.pelican-body #pelican-pouch').exists()).toBe(true)
    expect(wrapper.find('.pelican-bicycle .crank').exists()).toBe(true)
    expect(wrapper.get('.rider-upper--near .foot').attributes('transform')).toBe('translate(254.88 182.72)')
    expect(wrapper.get('.rider-upper--far .foot').attributes('transform')).toBe('translate(209.12 182.72)')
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
