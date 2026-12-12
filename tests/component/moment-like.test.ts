// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MomentLike from '../../app/components/notebook/MomentLike.vue'

beforeEach(() => {
  vi.stubGlobal('ref', ref)
  vi.stubGlobal('computed', computed)
})
afterEach(() => vi.unstubAllGlobals())

it('previews one click immediately, ignores repeat clicks and accepts the server total', async () => {
  let finish!: (value: unknown) => void
  const send = vi.fn(() => new Promise(resolve => { finish = resolve }))
  vi.stubGlobal('$fetch', send)
  const post = { id: 'one', likeCount: 5, liked: false }
  const wrapper = mount(MomentLike, { props: { post } })
  const heart = wrapper.get('button')
  await heart.trigger('click')
  await heart.trigger('click')
  expect(send).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledWith('/api/public/posts/one/like', expect.objectContaining({ method: 'PUT', body: { liked: true } }))
  expect(heart.text()).toBe('6 赞')
  expect(heart.attributes('aria-pressed')).toBe('true')
  expect(heart.attributes('aria-busy')).toBe('true')
  const result = { liked: true, likeCount: 8 }
  finish(result)
  await flushPromises()
  expect(wrapper.emitted('change')).toEqual([[result]])
  await wrapper.setProps({ post: { ...post, ...result } })
  expect(heart.text()).toBe('8 赞')
  expect(heart.attributes('aria-busy')).toBe('false')
  wrapper.unmount()
})

it('reverts an unsuccessful unlike and explains when the browser needs cookies', async () => {
  vi.stubGlobal('$fetch', vi.fn().mockRejectedValue({ statusCode: 428 }))
  const post = { id: 'one', likeCount: 1, liked: true }
  const wrapper = mount(MomentLike, { props: { post } })
  const heart = wrapper.get('button')
  await heart.trigger('click')
  await flushPromises()
  expect($fetch).toHaveBeenCalledWith('/api/public/posts/one/like', expect.objectContaining({ body: { liked: false } }))
  expect(heart.text()).toBe('1 赞')
  expect(heart.attributes('aria-pressed')).toBe('true')
  expect(heart.attributes('aria-busy')).toBe('false')
  expect(wrapper.get('[role=alert]').text()).toContain('Cookie')
  expect(wrapper.emitted('change')).toBeUndefined()
  wrapper.unmount()
})
