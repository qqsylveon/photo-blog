import { ABOUT_CRANK_CYCLES, ABOUT_RIDE_MS } from './route-motion-timing'

export type Point = { x: number; y: number }

export const PELICAN_BIKE_SCALE = .88
export const PELICAN_BIKE_INSET = 232 * (1 - PELICAN_BIKE_SCALE)

function bentJoint(hip: Point, ankle: Point, thigh: number, calf: number, direction: 1 | -1) {
  const dx = ankle.x - hip.x, dy = ankle.y - hip.y
  const distance = Math.hypot(dx, dy)
  const along = (thigh * thigh - calf * calf + distance * distance) / (2 * distance)
  const bend = direction * Math.sqrt(Math.max(0, thigh * thigh - along * along))
  return { x: hip.x + (dx * along - dy * bend) / distance, y: hip.y + (dy * along + dx * bend) / distance }
}

export function legPose(hip: Point, pedal: Point) {
  const ankle = { x: pedal.x + 7, y: pedal.y - 8 }
  return { hip, ankle, pedal, knee: bentJoint(hip, ankle, 64, 74, 1) }
}

export function pelicanLegPose(side: 'near' | 'far', bicyclePedal: Point) {
  const hip = side === 'near' ? { x: 280, y: 98 } : { x: 273, y: 96 }
  const pedal = {
    x: PELICAN_BIKE_INSET + bicyclePedal.x * PELICAN_BIKE_SCALE,
    y: PELICAN_BIKE_INSET + bicyclePedal.y * PELICAN_BIKE_SCALE
  }
  const ankle = { x: pedal.x + 7, y: pedal.y - 6 }
  return { hip, ankle, pedal, knee: bentJoint(hip, ankle, 52, 62, -1) }
}

export function cyclingFrame(width: number, spriteWidth: number, elapsed: number, duration = ABOUT_RIDE_MS) {
  const travel = Math.min(1, Math.max(0, elapsed / duration))
  const start = width + spriteWidth * .42 + 24, end = -spriteWidth * .58 - 24
  const seam = start + (end - start) * travel
  const angle = -2 * Math.PI * travel * ABOUT_CRANK_CYCLES
  return { travel, seam, x: seam - spriteWidth * .42, angle, fold: Math.min(width * .14, 180) * Math.sin(Math.PI * travel), finished: travel >= 1, near: { x: 232 + 26 * Math.cos(angle), y: 176 + 26 * Math.sin(angle) }, far: { x: 232 - 26 * Math.cos(angle), y: 176 - 26 * Math.sin(angle) } }
}
