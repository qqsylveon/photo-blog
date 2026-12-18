import { describe, expect, it } from 'vitest'
import { cyclingFrame, legPose, pelicanLegPose } from '../../app/utils/cycling-geometry'

it.each([[393,283],[2560,440]])('completes the slightly faster ride at2200ms and clears a%ipx viewport',(width,spriteWidth)=>{
  expect(cyclingFrame(width,spriteWidth,2199).finished).toBe(false)
  const frame=cyclingFrame(width,spriteWidth,2200)
  expect(frame.finished).toBe(true)
  expect(frame.x+spriteWidth).toBeLessThan(0)
})

describe('responsive cyclist exit and connected pedaling', () => {
  it.each([[320, 230], [390, 281], [530, 382], [768, 290], [1440, 432]])('fully exits a %ipx viewport', (width, spriteWidth) => {
    const frame = cyclingFrame(width, spriteWidth, 2800)
    expect(frame.x + spriteWidth).toBeLessThanOrEqual(-23.9)
    expect(frame.finished).toBe(true)
    expect(cyclingFrame(width, spriteWidth, 0).x).toBeGreaterThan(width)
  })
  it('preserves limb lengths throughout the entire pedal cycle', () => {
    for (let i = 0; i < 72; i++) {
      const frame = cyclingFrame(1000, 400, i * 650 / 72)
      const pose = legPose({ x: 276, y: 71 }, frame.near)
      expect(Math.hypot(pose.knee.x - pose.hip.x, pose.knee.y - pose.hip.y)).toBeCloseTo(64, 8)
      expect(Math.hypot(pose.ankle.x - pose.knee.x, pose.ankle.y - pose.knee.y)).toBeCloseTo(74, 8)
      expect(pose.ankle.x - frame.near.x).toBeCloseTo(7, 10)
    }
  })
})

describe('pelican pedal geometry', () => {
  it.each([1300, 1700])('finishes the %i ms ride at the same crank phase as the cyclist', duration => {
    expect(cyclingFrame(900, 350, duration - 1, duration).finished).toBe(false)
    const pelican = cyclingFrame(900, 350, duration, duration)
    const cyclist = cyclingFrame(900, 350, 2200)
    expect(pelican.finished).toBe(true)
    expect(pelican.x + 350).toBeLessThan(0)
    expect(pelican.angle / (-2 * Math.PI)).toBeCloseTo(2800 / 650, 10)
    expect(pelican.angle).toBeCloseTo(cyclist.angle, 10)
  })

  it('maps pedal contact from bicycle coordinates into the body coordinates', () => {
    const { near, far } = cyclingFrame(900, 350, 0, 1700)
    const frontFoot = pelicanLegPose('near', near)
    const backFoot = pelicanLegPose('far', far)
    expect(frontFoot.pedal.x).toBeCloseTo(254.88, 8)
    expect(backFoot.pedal.x).toBeCloseTo(209.12, 8)
    expect(frontFoot.pedal.y).toBeCloseTo(182.72, 8)
    expect(backFoot.pedal.y).toBeCloseTo(182.72, 8)
    expect(frontFoot.ankle.x).toBeCloseTo(261.88, 8)
    expect(frontFoot.ankle.y).toBeCloseTo(176.72, 8)
  })

  it.each(['near', 'far'] as const)('keeps the %s leg connected throughout the rear-bending cycle', side => {
    for (let step = 0; step < 72; step++) {
      const frame = cyclingFrame(900, 350, step * 1700 / 72, 1700)
      const { hip, knee, ankle } = pelicanLegPose(side, frame[side])
      const upperX = knee.x - hip.x
      const upperY = knee.y - hip.y
      expect(Math.hypot(upperX, upperY)).toBeCloseTo(52, 8)
      expect(Math.hypot(ankle.x - knee.x, ankle.y - knee.y)).toBeCloseTo(62, 8)
      expect((ankle.x - hip.x) * upperY - (ankle.y - hip.y) * upperX).toBeLessThan(0)
    }
  })
})
