import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPondScene } from '../../app/utils/ambient-pond'
import { createLeafSprite } from '../../app/utils/ambient-pond-art'

function canvasRecorder() {
  const paths: Array<Array<[number, number]>> = []
  class RecordedPath {
    private readonly points: Array<[number, number]> = []

    constructor() { paths.push(this.points) }
    moveTo(x: number, y: number) { this.points.push([x, y]) }
    lineTo(x: number, y: number) { this.points.push([x, y]) }
    quadraticCurveTo(_cx: number, _cy: number, x: number, y: number) { this.points.push([x, y]) }
    closePath() {}
  }
  const gradient = () => ({ addColorStop() {} })
  let x = 0, y = 0
  const poses: Array<[number, number]> = []
  const leafPositions: Array<[number, number]> = []
  const ellipse = vi.fn()
  const ctx = {
    createImageData: (width: number, height: number) => ({ data: new Uint8ClampedArray(width * height * 4) }),
    createRadialGradient: gradient, createLinearGradient: gradient,
    save() { poses.push([x, y]) },
    restore() { [x, y] = poses.pop()! },
    translate(dx: number, dy: number) { x += dx; y += dy },
    scale() {}, rotate() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    bezierCurveTo() {}, quadraticCurveTo() {}, arc() {}, ellipse, clip() {}, fill() {}, stroke() {},
    fillRect() {}, strokeRect() {}, putImageData() {},
    drawImage(image: HTMLCanvasElement) {
      if (image.width === 240 && image.height === 180) leafPositions.push([x, y])
    }
  }
  vi.stubGlobal('Path2D', RecordedPath)
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => ctx }) })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, paths, leafPositions, ellipse }
}

afterEach(() => vi.unstubAllGlobals())

describe('pond plants at the water surface', () => {
  it('gives every lotus leaf a gently irregular full rim around its central stalk', () => {
    const { paths } = canvasRecorder()
    for (let variant = 0; variant < 3; variant++) createLeafSprite(variant)
    expect(paths).toHaveLength(3)
    for (const points of paths) {
      const radii = points.map(([x, y]) => Math.hypot(x, y))
      expect(Math.min(...radii)).toBeGreaterThan(80)
      expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(3)
      const angles = points.map(([x, y]) => (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2))
      expect(new Set(angles.map(angle => Math.floor(angle * 12 / (Math.PI * 2)))).size).toBe(12)
    }
  })

  it('reveals local ripples with their residents and keeps the floating leaves near their anchors', () => {
    const { ctx, leafPositions, ellipse } = canvasRecorder()
    const pond = createPondScene(ctx)
    pond.resize(1400, 900)
    ellipse.mockClear()
    pond.draw(0, 0)
    const brokenArcs = () => ellipse.mock.calls.filter(([, , , , , start, end]) => end - start < Math.PI * 2)
    expect(brokenArcs()).toHaveLength(0)
    leafPositions.length = 0
    ellipse.mockClear()
    pond.draw(0)
    const initial = leafPositions.splice(0)
    expect(initial).toHaveLength(8)
    expect(brokenArcs().length).toBeGreaterThanOrEqual(initial.length * 2)
    pond.draw(3400)
    const travel = initial.map(([x, y], index) => Math.hypot(x - leafPositions[index]![0], y - leafPositions[index]![1]))
    expect(Math.max(...travel)).toBeGreaterThan(2)
    expect(Math.max(...travel)).toBeLessThan(20)
    expect(travel.every(distance => distance > 0)).toBe(true)
  })
})
