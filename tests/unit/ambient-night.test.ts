import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createNightScene, nightStars } from '../../app/utils/ambient-night'

const putImageData = vi.fn()
const lightGradient = vi.fn(() => ({ addColorStop() {} }))
beforeEach(() => {
  putImageData.mockClear()
  lightGradient.mockClear()
  // Give texture generation one uninterrupted slice unless a test models slow frames.
  vi.spyOn(performance, 'now').mockReturnValue(0)
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({
    createRadialGradient: lightGradient, createLinearGradient: lightGradient, fillRect() {},
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData
  }) }) })
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

// Record only the primitives needed to compare successive frames.
function sky() {
  const circles: number[][] = []
  const layers: { x: number, y: number, width: number, height: number, alpha: number }[] = []
  const curves: { x: number, y: number, alpha: number }[] = []
  let trails = 0
  const context = {
    globalAlpha: 1, save() {}, restore() {}, beginPath() {}, fill() {}, moveTo() {}, lineTo() {}, translate() {}, rotate() {},
    drawImage(image: HTMLCanvasElement, x: number, y: number, width: number, height: number) {
      if (image.width === image.height) circles.push([x + width / 2, y + height / 2, width / 2, this.globalAlpha])
      else if (height <= 2) trails++
      else layers.push({ x, y, width, height, alpha: this.globalAlpha })
    },
    quadraticCurveTo(_cx: number, _cy: number, x: number, y: number) { curves.push({ x, y, alpha: this.globalAlpha }) },
    arc(x: number, y: number, radius: number) { circles.push([x, y, radius, this.globalAlpha]) }
  }
  const scene = createNightScene(context as unknown as CanvasRenderingContext2D)
  function frame(elapsed: number, width = 1440) {
    circles.length = curves.length = layers.length = trails = 0
    scene.draw(50000 + elapsed, width, 900, elapsed)
    const star = circles.find(circle => circle[2] === nightStars[0]!.radius)!
    const glints = []
    for (let i = 0; i < curves.length; i += 4) {
      const right = curves[i]!, left = curves[i + 2]!
      glints.push({ x: (right.x + left.x) / 2, y: right.y, alpha: right.alpha, height: curves[i + 1]!.y - right.y })
    }
    return { x: star[0]!, y: star[1]!, trails, curves: curves.length, brightness: curves[0]?.alpha, glints, circles: circles.slice(), layers: layers.slice() }
  }
  return { ...scene, frame }
}

it('reuses the warm and cool glow and tail textures across motion, clicks and theme changes', () => {
  const { frame, interact, reset } = sky()
  frame(0)
  interact(40, 70, 50030)
  interact(95, 120, 50100, false)
  frame(225)
  frame(1850)
  reset()
  frame(1950)
  expect(lightGradient).toHaveBeenCalledTimes(4)
})

it('keeps the primer aligned for the crossfade, then drifts smoothly on the scene clock', () => {
  const { frame } = sky()
  const start = frame(0)
  expect(start.x).toBeCloseTo(nightStars[0]!.x * 1440)
  expect(start.y).toBeCloseTo(nightStars[0]!.y * 900)
  expect(frame(900).x).toBeCloseTo(start.x)
  const later = frame(9000)
  expect(start.x - later.x).toBeGreaterThan(66)
  expect(start.x - later.x).toBeLessThan(80)
  expect(Math.abs(frame(9050).x - later.x)).toBeLessThan(.6)
  expect(frame(9000)).toEqual(later)
  expect(putImageData).toHaveBeenCalledTimes(2)
})

it('develops a soft haze before bringing the filaments into focus, reusing both textures', () => {
  const { frame, reset } = sky()
  expect(frame(0).layers).toHaveLength(0)
  const haze = frame(180).layers
  expect(haze).toHaveLength(1)
  expect(haze[0]!.alpha).toBeGreaterThan(0)
  const midway = frame(900).layers
  expect(midway).toHaveLength(2)
  expect(midway[0]!.alpha).toBeGreaterThan(midway[1]!.alpha)
  expect(midway[1]!.alpha).toBeGreaterThan(0)
  const settled = frame(2700).layers
  expect(settled.map(layer => layer.alpha)).toEqual([1, 1])
  expect(midway[1]!.width).toBeGreaterThan(settled[1]!.width)
  reset()
  expect(frame(900).layers).toEqual(midway)
  expect(putImageData).toHaveBeenCalledTimes(2)
})

it('spreads a slow first bake over frames and never flashes the completed texture at full opacity', () => {
  const { frame } = sky()
  let wall = 0
  vi.mocked(performance.now).mockImplementation(() => wall += 10)
  const early = frame(40)
  expect(early.layers).toHaveLength(0)
  expect(early.circles.length).toBeGreaterThan(0)
  expect(frame(1540).layers).toHaveLength(0)
  vi.mocked(performance.now).mockReturnValue(wall)
  const first = frame(1580).layers
  expect(first).toHaveLength(1)
  expect(first[0]!.alpha).toBeLessThan(.02)
  expect(frame(4300).layers.map(layer => layer.alpha)).toEqual([1, 1])
  expect(putImageData).toHaveBeenCalledTimes(2)
})

it.each([390, 1440])('floats both cloud layers independently without exposing edges at %ipx', width => {
  const { frame } = sky()
  const a = frame(3000, width).layers, b = frame(6000, width).layers
  const travel = b.map(({ y, height }, i) => (y - a[i]!.y) + (height - a[i]!.height) / 2)
  expect(Math.abs(travel[1]!)).toBeGreaterThan(2)
  expect(Math.abs(travel[1]! - travel[0]!)).toBeGreaterThan(1)
  for (let time = 3000; time < 94000; time += 1850) {
    for (const layer of frame(time, width).layers) {
      expect(layer.x).toBeLessThanOrEqual(0)
      expect(layer.y).toBeLessThanOrEqual(0)
      expect(layer.x + layer.width).toBeGreaterThanOrEqual(width)
      expect(layer.y + layer.height).toBeGreaterThanOrEqual(900)
    }
  }
  expect(putImageData).toHaveBeenCalledTimes(2)
})

it.each([390, 1440])('leaves pauses between showers and sometimes pairs meteors at %ipx', width => {
  const { frame } = sky()
  expect(frame(0, width).trails).toBe(0)
  const counts = Array.from({ length: 240 }, (_, i) => frame(1000 + i * 100, width).trails)
  expect(counts).toContain(0)
  expect(counts).toContain(1)
  expect(counts).toContain(2)
  expect(Math.max(...counts)).toBeLessThanOrEqual(3)
})

it('fades out each click, caps simultaneous flashes, and clears them on reset', () => {
  const { frame, interact, reset } = sky()
  expect(frame(0).curves).toBe(0)
  interact(325, 410, 50000)
  const peak = frame(180)
  expect(peak.curves).toBeGreaterThanOrEqual(4)
  const fading = frame(900), lingering = frame(1400)
  expect(fading.brightness).toBeLessThan(peak.brightness!)
  expect(lingering.glints[0]!.x).toBeCloseTo(325)
  expect(lingering.brightness).toBeGreaterThan(.1)
  expect(lingering.brightness).toBeLessThan(fading.brightness!)
  expect(frame(2000).curves).toBe(0)
  for (let i = 0; i < 50; i++) interact(20 + i, 40, 52500)
  expect(frame(2680).curves).toBeLessThanOrEqual(peak.curves * 8)
  reset()
  expect(frame(2700).curves).toBe(0)
})

it('blooms into a bright star with a halo and drifting luminous specks, then clears', () => {
  const { frame, interact } = sky(), background = sky()
  expect(interact(100, 120, 50000, false)).toBe(true)
  expect(interact(102, 122, 50016, false)).toBe(false)
  const early = frame(12), peak = frame(105), fading = frame(450)
  const star = peak.glints[0]!
  expect(star.height).toBeGreaterThan(9)
  expect(star.alpha).toBeGreaterThan(.8)
  expect(star.alpha).toBeGreaterThan(early.brightness!)
  expect(fading.brightness!).toBeLessThan(star.alpha)
  const added = peak.circles.slice(background.frame(105).circles.length)
  expect(added.some(([, , radius]) => radius! > star.height)).toBe(true)
  const specks = (arcs: number[][]) => arcs.filter(([x, y, r]) =>
    r! < 2 && Math.hypot(x! - star.x, y! - star.y) > 2)
  expect(specks(added).length).toBeGreaterThanOrEqual(2)
  const later = specks(fading.circles.slice(background.frame(450).circles.length))
  expect(later.length).toBeGreaterThan(0)
  expect(later[0]!.slice(0, 2)).not.toEqual(specks(added)[0]!.slice(0, 2))
  expect(frame(1800)).toEqual(background.frame(1800))
})

it('lets the halos rise, expand and soften after a sweep stops and the sharp glints fade', () => {
  const { frame, interact } = sky(), background = sky()
  interact(100, 120, 50000, false)
  interact(244, 120, 50045, false)
  function haze(elapsed: number) {
    const stopped = frame(elapsed)
    expect(stopped.glints).toHaveLength(0)
    return stopped.circles.slice(background.frame(elapsed).circles.length)
      .filter(([, , radius]) => radius! > 2)
  }
  const early = haze(1000), late = haze(1200)
  expect(early.length).toBeGreaterThan(6)
  expect(late).toHaveLength(early.length)
  const [, y, radius, alpha] = early[0]!
  const [, laterY, laterRadius, laterAlpha] = late[0]!
  expect(laterY).toBeLessThan(y!)
  expect(laterRadius).toBeGreaterThan(radius!)
  expect(laterAlpha).toBeGreaterThan(.01)
  expect(laterAlpha).toBeLessThan(alpha!)
  expect(frame(1800)).toEqual(background.frame(1800))
})

it('fills gaps in a quick sweep without drawing a bridge after a pause', () => {
  const { frame, interact } = sky()
  interact(100, 120, 50000, false)
  interact(244, 120, 50045, false)
  const sweep = frame(145).glints
  expect(sweep.some(star => star.x > 120 && star.x < 222)).toBe(true)
  expect(sweep.some(star => star.x > 222)).toBe(true)
  interact(530, 120, 50400, false)
  const resumed = frame(490).glints
  expect(resumed.some(star => star.x > 270 && star.x < 510)).toBe(false)
  expect(resumed.some(star => star.x >= 520)).toBe(true)
})

it('gives the first stroke the same full lifetime during a rapid sweep as when the mouse stops', () => {
  const still = sky(), fast = sky(), background = sky()
  for (const scene of [still, fast]) scene.interact(50, 40, 50000, false)
  for (let i = 0; i < 160; i++) fast.interact(550 + (i % 8) * 90, 200, 50008 + i * 4, false)
  const firstStroke = (scene: ReturnType<typeof sky>, time: number) => {
    const frame = scene.frame(time)
    return frame.circles.slice(background.frame(time).circles.length).filter(([x]) => x! < 100)
  }
  for (const time of [650, 1000, 1450, 1749]) {
    const first = firstStroke(still, time)
    expect(first.length).toBeGreaterThan(0)
    expect(firstStroke(fast, time)).toEqual(first)
  }
  expect(firstStroke(fast, 1750)).toHaveLength(0)
  expect(fast.frame(1750).circles.length).toBeGreaterThan(background.frame(1750).circles.length)
  expect(fast.frame(2400)).toEqual(background.frame(2400))
})

it('limits birth rate on high-frequency pointers and clears the movement sample on reset', () => {
  const { frame, interact, reset } = sky()
  for (let i = 0; i < 800; i++) interact(30 + (i % 9) * 140, 40, 50000 + i, false)
  const sweep = frame(813)
  expect(sweep.glints).toHaveLength(100)
  expect(sweep.glints[0]!.alpha).toBeLessThan(sweep.glints.at(-1)!.alpha)
  reset()
  expect(frame(813)).toEqual(sky().frame(813))
  interact(465, 40, 50813, false)
  expect(frame(850).glints).toHaveLength(1)
})
