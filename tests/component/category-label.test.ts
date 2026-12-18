// @vitest-environment happy-dom

import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import CategoryLabel from '../../app/components/ui/CategoryLabel.vue'

describe('photo category labels', () => {
  it.each(['花开 🌸', '酷酷的 🚴🏻‍♂️', '骑行 🚲', '我的 📷', '🐱', '家人 👩🏽‍👧🏻', '风景 · 2026'])('renders %s exactly as saved', name => {
    const label = mount(CategoryLabel, { props: { name } })
    expect(label.text()).toBe(name)
    expect(label.find('svg, img').exists()).toBe(false)
  })
})
