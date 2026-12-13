// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { expect, it, vi } from 'vitest'
import AmbientBackground from '../../app/components/site/AmbientBackground.vue'

const renderer = vi.hoisted(() => ({
  resize: vi.fn(), draw: vi.fn(), setTheme: vi.fn(), interact: vi.fn()
}))
vi.mock('../../app/utils/ambient-renderer', () => ({ createAmbientRenderer: () => renderer }))

it('samples primary mouse movement and keeps night clicks limited to active empty space', async () => {
  const enabled = ref(true)
  const media = Object.assign(new EventTarget(), { matches: false })
  const globals = { ref, onBeforeUnmount, onMounted, watch, nextTick, matchMedia: () => media,
    useAmbientPreference: () => ({ enabled }), requestAnimationFrame: () => 1, cancelAnimationFrame: () => {} }
  for (const [key, value] of Object.entries(globals)) vi.stubGlobal(key, value)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({} as CanvasRenderingContext2D)
  document.documentElement.dataset.theme = 'dark'
  const blank = document.createElement('section')
  blank.innerHTML = '<button><span>Control</span></button><h1>Title</h1><p>Body</p><a href="#">Link</a>'
  document.body.append(blank)
  const click = (target: Element = blank, button = 0) => target.dispatchEvent(new MouseEvent('click', {
    bubbles: true, button, detail: 1, clientX: 215, clientY: 127
  }))
  const move = (pointerType = 'mouse', isPrimary = true, type = 'pointermove') => blank.dispatchEvent(new PointerEvent(type, {
    bubbles: true, pointerType, isPrimary, clientX: 210, clientY: 125
  }))
  const wrapper = mount(AmbientBackground, { global: { stubs: { SiteAmbientPrimer: true } } })
  try {
    await nextTick()
    move('touch')
    move('pen')
    move('mouse', false)
    move('mouse', true, 'pointerdown')
    click(blank, 2)
    for (const element of blank.querySelectorAll('span,h1,p,a')) click(element)
    expect(renderer.interact).not.toHaveBeenCalled()
    move()
    expect(renderer.interact).toHaveBeenCalledExactlyOnceWith(210, 125, expect.any(Number), false)
    click()
    expect(renderer.interact).toHaveBeenLastCalledWith(215, 127, expect.any(Number), true)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    const lastVisibleTime = renderer.draw.mock.lastCall![0]
    renderer.draw.mockClear()
    renderer.resize.mockClear()
    renderer.setTheme.mockClear()
    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(new Event('resize'))
    await nextTick()
    expect(wrapper.get('canvas').attributes('data-running')).toBe('false')
    expect(wrapper.get('canvas').attributes('data-presented')).toBe('true')
    expect(renderer.resize).not.toHaveBeenCalled()
    expect(renderer.draw).not.toHaveBeenCalled()
    click()
    move()
    const clock = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 60000)
    hidden.mockReturnValue(false)
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()
    expect(renderer.draw).toHaveBeenCalledExactlyOnceWith(lastVisibleTime)
    clock.mockRestore()
    expect(renderer.setTheme).not.toHaveBeenCalled()
    expect(wrapper.get('canvas').attributes('data-running')).toBe('true')
    media.matches = true
    media.dispatchEvent(new Event('change'))
    click()
    move()
    media.matches = false
    media.dispatchEvent(new Event('change'))
    enabled.value = false
    await nextTick()
    click()
    move()
    enabled.value = true
    await nextTick()
    const dialog = document.createElement('dialog')
    dialog.open = true
    blank.append(dialog)
    await vi.waitFor(() => expect(wrapper.get('canvas').attributes('data-running')).toBe('false'))
    expect(wrapper.get('canvas').attributes('data-presented')).toBe('true')
    click()
    move()
    dialog.remove()
    await vi.waitFor(() => expect(wrapper.get('canvas').attributes('data-running')).toBe('true'))
    document.documentElement.dataset.theme = 'light'
    await vi.waitFor(() => expect(wrapper.get('canvas').attributes('data-scene')).toBe('pond'))
    click()
    expect(renderer.interact).toHaveBeenCalledTimes(2)
    blank.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 15, clientY: 25 }))
    expect(renderer.interact).toHaveBeenLastCalledWith(15, 25, expect.any(Number), false)
    document.documentElement.dataset.theme = 'dark'
    await vi.waitFor(() => expect(wrapper.get('canvas').attributes('data-scene')).toBe('night'))
  } finally {
    wrapper.unmount()
    click()
    move()
    blank.remove()
    delete document.documentElement.dataset.theme
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  }
  expect(renderer.interact).toHaveBeenCalledTimes(3)
})
