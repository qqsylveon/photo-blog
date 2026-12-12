// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref, toRaw, watch } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import RichPostEditor from '../../app/components/notebook/RichPostEditor.vue'
import { plainPostDocument, postDocumentText, type PostDocument } from '../../shared/post-document'

beforeEach(() => {
  for (const [name, value] of Object.entries({ computed, ref, toRaw, watch })) vi.stubGlobal(name, value)
})
afterEach(() => vi.unstubAllGlobals())

it('inserts named faces alongside the existing shortcuts without changing mobile emoji', async () => {
  const mobile = '👩🏽‍💻 👨‍👩‍👧‍👦 🏳️‍🌈 ❤️‍🔥 🇨🇳 1️⃣'
  const wrapper = mount(RichPostEditor, {
    attachTo: document.body,
    props: { modelValue: plainPostDocument(mobile), disabled: false },
  })
  try {
    await flushPromises()
    await wrapper.get('[aria-controls="rich-post-emoji"]').trigger('click')
    for (const [name, symbol] of [['黑脸', '🌚'], ['苦笑', '😅'], ['笑哭', '😂'], ['苦涩', '🥲'], ['骑行', '🚴🏻‍♂️']]) {
      expect(wrapper.get(`button[aria-label="插入${name}"]`).text()).toBe(symbol)
    }
    await wrapper.get('button[aria-label="插入苦涩"]').trigger('click')
    const updates = wrapper.emitted<[PostDocument]>('update:modelValue')!
    const [draft] = updates.at(-1)!
    expect(postDocumentText(draft)).toBe('🥲' + mobile)
    await wrapper.setProps({ modelValue: draft })
    await wrapper.get('.rich-editor__modes button:last-child').trigger('click')
    expect(wrapper.get('.rich-editor__preview .moment-body').text()).toBe('🥲' + mobile)
  } finally {
    wrapper.unmount()
  }
})
