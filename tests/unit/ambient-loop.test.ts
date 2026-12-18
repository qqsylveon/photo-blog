import { expect, it, vi } from 'vitest'
import { createAmbientLoop } from '../../app/utils/ambient-loop'

it('resumes on the displayed frame and keeps input and repaint timestamps on that same clock', () => {
  let tick!: FrameRequestCallback
  const draw = vi.fn()
  const loop = createAmbientLoop(draw, callback => { tick = callback; return 1 }, () => {})
  loop.paint(1000)
  loop.start()
  tick(1040)
  const before = draw.mock.lastCall![0]
  loop.stop()
  const stale = tick
  loop.paint(61040)
  expect(draw.mock.lastCall![0]).toBe(before)
  loop.start()
  stale(62000)
  tick(61035) // rAF timestamps can predate a synchronous visibilitychange paint.
  expect(draw).toHaveBeenCalledTimes(3)
  expect(loop.timeAt(61052)).toBe(before + 12)
  tick(61080)
  expect(draw.mock.lastCall![0]).toBe(before + 40)
  loop.paint(61090)
  expect(draw.mock.lastCall![0]).toBe(before + 50)
})

it('bounds unannounced frame gaps without slowing the following frames', () => {
  let tick!: FrameRequestCallback
  const draw = vi.fn()
  const loop = createAmbientLoop(draw, callback => { tick = callback; return 1 }, () => {})
  loop.start()
  tick(100)
  const first = draw.mock.lastCall![0]
  tick(90100)
  const next = draw.mock.lastCall![0]
  expect(next - first).toBeGreaterThan(0)
  expect(next - first).toBeLessThanOrEqual(70)
  tick(90140)
  expect(draw.mock.lastCall![0]).toBe(next + 40)
})

it('caps drawing frequency, cancels work when paused and cannot restart after disposal', () => {
  const callbacks = new Map<number, FrameRequestCallback>(); let key = 0
  const draw = vi.fn(), cancel = vi.fn((id: number) => callbacks.delete(id))
  const loop = createAmbientLoop(draw, callback => { callbacks.set(++key, callback); return key }, cancel)
  const frame = (time: number) => { const current = [...callbacks.values()]; callbacks.clear(); current.forEach(callback => callback(time)) }
  loop.start(); loop.start()
  expect(callbacks.size).toBe(1)
  frame(0); frame(16.7); frame(33.3)
  expect(draw).toHaveBeenCalledTimes(2)
  const stale = [...callbacks.values()][0]!
  loop.stop(); stale(90)
  expect(callbacks.size).toBe(0)
  expect(draw).toHaveBeenCalledTimes(2)
  loop.start(); frame(110)
  expect(draw).toHaveBeenCalledTimes(3)
  loop.dispose(); loop.start(); frame(160)
  expect(callbacks.size).toBe(0)
  expect(draw).toHaveBeenCalledTimes(3)
})
