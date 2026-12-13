// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LikeButton from '../../app/components/ui/LikeButton.vue'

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
  const confirm = vi.fn()
  const wrapper = mount(LikeButton, { props: { kind: 'post', item: post, confirm } })
  const heart = wrapper.get('button')
  await heart.trigger('click')
  await heart.trigger('click')
  expect(send).toHaveBeenCalledOnce()
  expect(send).toHaveBeenCalledWith('/api/public/posts/one/like', expect.objectContaining({ method: 'PUT', body: { liked: true } }))
  expect(heart.text()).toBe('6 赞')
  expect(heart.attributes('aria-pressed')).toBe('true')
  expect(heart.attributes('aria-busy')).toBe('true')
  expect(wrapper.find('.like-merit').exists()).toBe(false)
  const result = { liked: true, likeCount: 8 }
  finish(result)
  await flushPromises()
  expect(confirm).toHaveBeenCalledExactlyOnceWith('one', result)
  await wrapper.setProps({ item: { ...post, ...result } })
  expect(heart.text()).toBe('8 赞')
  expect(heart.attributes('aria-busy')).toBe('false')
  expect(wrapper.get('.like-merit').text()).toBe('功德+1')
  await wrapper.get('.like-merit').trigger('animationend')
  expect(wrapper.find('.like-merit').exists()).toBe(false)
  wrapper.unmount()
})

it('reverts an unsuccessful unlike and explains when the browser needs cookies', async () => {
  vi.stubGlobal('$fetch', vi.fn().mockRejectedValue({ statusCode: 428 }))
  const post = { id: 'one', likeCount: 1, liked: true }
  const confirm = vi.fn()
  const wrapper = mount(LikeButton, { props: { kind: 'post', item: post, confirm } })
  const heart = wrapper.get('button')
  await heart.trigger('click')
  await flushPromises()
  expect($fetch).toHaveBeenCalledWith('/api/public/posts/one/like', expect.objectContaining({ body: { liked: false } }))
  expect(heart.text()).toBe('1 赞')
  expect(heart.attributes('aria-pressed')).toBe('true')
  expect(heart.attributes('aria-busy')).toBe('false')
  expect(wrapper.get('[role=alert]').text()).toContain('Cookie')
  expect(wrapper.find('.like-merit').exists()).toBe(false)
  expect(confirm).not.toHaveBeenCalled()
  wrapper.unmount()
})

it('cancels a photo like without a reward', async () => {
  vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ likeCount: 0, liked: false }))
  const confirm = vi.fn()
  const wrapper = mount(LikeButton, { props: { kind: 'photo', item: { id: 'a', likeCount: 1, liked: true }, confirm } })
  await wrapper.get('button').trigger('click')
  await flushPromises()
  expect($fetch).toHaveBeenCalledWith('/api/public/photos/a/like', expect.objectContaining({ body: { liked: false } }))
  expect(confirm).toHaveBeenCalledExactlyOnceWith('a', { likeCount: 0, liked: false })
  expect(wrapper.find('.like-merit').exists()).toBe(false)
  wrapper.unmount()
})
