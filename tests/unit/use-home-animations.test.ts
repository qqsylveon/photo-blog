// @vitest-environment happy-dom

import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'

const motion = vi.hoisted(() => ({
  context: vi.fn(),
  registerPlugin: vi.fn(),
  timeline: vi.fn(),
  from: vi.fn(),
  revert: vi.fn(),
  scrollTriggerPlugin: { name: 'ScrollTrigger' }
}))

vi.mock('gsap', () => ({
  gsap: {
    context: motion.context,
    registerPlugin: motion.registerPlugin,
    timeline: motion.timeline,
    from: motion.from
  }
}))

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: motion.scrollTriggerPlugin
}))

import { useHomeAnimations } from '../../app/composables/useHomeAnimations'

const Harness = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    useHomeAnimations(root)
    return { root }
  },
  template: `
    <main ref="root">
      <section data-home-motion="gallery-invitation">
        <span data-home-motion="gallery-character">字</span>
        <div data-home-motion="gallery-copy" />
      </section>
    </main>
  `
})

async function openHome() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: Harness }, { path: '/about', component: { render: () => h('article') } }]
  })
  await router.push('/')
  const wrapper = mount(RouterView, { global: { plugins: [router] } })
  await flushPromises()
  return { router, wrapper }
}

describe('useHomeAnimations', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    motion.context.mockReset()
    motion.registerPlugin.mockReset()
    motion.timeline.mockReset()
    motion.from.mockReset()
    motion.revert.mockReset()
  })

  it('does not create a GSAP context or timeline when reduced motion is requested', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    const { wrapper } = await openHome()

    expect(motion.context).not.toHaveBeenCalled()
    expect(motion.registerPlugin).not.toHaveBeenCalled()
    expect(motion.timeline).not.toHaveBeenCalled()
    expect(wrapper.get('[data-home-motion="gallery-invitation"]').isVisible()).toBe(true)
    wrapper.unmount()
  })

  it('registers reversible timelines so sections animate again on return', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
    motion.context.mockImplementation((callback: () => void, _root: HTMLElement) => {
      callback()
      return { revert: motion.revert }
    })
    motion.timeline.mockReturnValue({ from: vi.fn().mockReturnThis(), to: vi.fn().mockReturnThis() })

    const { wrapper } = await openHome()

    expect(motion.registerPlugin).toHaveBeenCalledOnce()
    expect(motion.registerPlugin).toHaveBeenCalledWith(motion.scrollTriggerPlugin)
    expect(motion.context).toHaveBeenCalledOnce()
    const scrollTimelines = [...motion.timeline.mock.calls.map(([options]) => options), ...motion.from.mock.calls.map(([, options]) => options)]
      .filter(options => options?.scrollTrigger)

    expect(scrollTimelines).toHaveLength(1)
    for (const options of scrollTimelines) {
      expect(options.scrollTrigger).toMatchObject({
        start: 'top 78%',
        toggleActions: 'play reverse play reverse'
      })
      expect(options.scrollTrigger.trigger).toBeInstanceOf(HTMLElement)
    }

    wrapper.unmount()
    expect(motion.revert).toHaveBeenCalledOnce()
  })

  it('pauses an unfinished quote as navigation begins and resumes it if navigation is cancelled', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const invitation = {
      from: vi.fn().mockReturnThis(), progress: () => .4, paused: () => false,
      pause: vi.fn(), resume: vi.fn(), scrollTrigger: { disable: vi.fn(), enable: vi.fn() }
    }
    motion.context.mockImplementation(callback => { callback(); return { revert: motion.revert } })
    motion.timeline.mockReturnValue(invitation)
    const { router, wrapper } = await openHome()
    router.beforeResolve(() => {
      expect(invitation.pause).toHaveBeenCalledOnce()
      expect(wrapper.get('main').attributes()).toHaveProperty('data-home-handoff')
      return false
    })
    await router.push('/about')
    expect(router.currentRoute.value.path).toBe('/')
    expect(invitation.resume).toHaveBeenCalledOnce()
    expect(wrapper.get('main').attributes()).not.toHaveProperty('data-home-handoff')
    wrapper.unmount()
  })
})
