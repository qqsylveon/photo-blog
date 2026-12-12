import { ambientReveal } from './ambient-arrival'

const tau = Math.PI * 2
const trailLifetime = 1750
const glintLifetime = 1750
const lastGlintDelay = 240
const maxTrailStars = 30
type TimedPoint = { x: number, y: number, born: number }

const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

// Alternate stronger glints with smaller ones. Each carries a few flecks that
// peel away in different directions. Keep their shapes stable between frames.
const sparkPatterns = Array.from({ length: maxTrailStars }, (_, i) => {
  const bright = i % 3 === 0
  return {
    size: bright ? 11 + 4 * noise(i + 20) : 3.5 + 4 * noise(i + 24),
    warm: bright ? i % 2 === 0 : noise(i + 40) < .28,
    offset: bright ? 0 : (noise(i + 53) - .5) * 13,
    flecks: Array.from({ length: 3 }, (_, j) => {
      const seed = 3 * i + j
      const angle = (j / 3 + noise(i + 90) + noise(seed + 115) * .2) * tau
      const spread = 10 + 21 * noise(seed + 240)
      const delay = j * 22
      return {
        dx: Math.cos(angle) * spread, dy: Math.sin(angle) * spread,
        size: .7 + noise(seed + 370) * 1.05, warm: noise(seed + 510) < .45,
        delay, life: trailLifetime - delay - noise(seed + 620) * 430
      }
    })
  }
})

// The primer renders the first 64 stars using these same coordinates and radii.
export const nightStars = Array.from({ length: 280 }, (_, i) => {
  const radius = .55 + noise(i + 1001) ** 3 * 2.1
  const phase = noise(i + 1501) * tau
  return {
    x: noise(i + 1), y: noise(i + 501), radius, phase, warm: i % 9 === 0,
    speed: .68 + radius * .86 + noise(i + 4501) * .34, waveOrigin: Math.sin(phase),
    frequency: .00035 + noise(i) * .0004, delay: 100 + noise(i + 4001) * 450
  }
})

const dust = Array.from({ length: 90 }, (_, i) => {
  const x = noise(i + 2001)
  return { x, y: x * .46 + noise(i + 2501) * .22, opacity: .07 + noise(i + 3001) * .09, radius: .4 + noise(i + 3501) * .7 }
})

// Keep the middle of the page quieter behind the home quote.
function skyBrightness(x: number, y: number, width: number, height: number) {
  const distance = Math.max(Math.abs(x / width - .5) / .39, Math.abs(y / height - .5) / .27)
  return .54 + .46 * ambientReveal(distance, .3, .7)
}

export function createNightScene(ctx: CanvasRenderingContext2D) {
  const flashes: TimedPoint[] = []
  const trail: (TimedPoint & { pattern: typeof sparkPatterns[number] })[] = []
  let lastTrailPoint: TimedPoint | undefined
  let patternIndex = 0

  function disc(x: number, y: number, radius: number, color: string | CanvasGradient) {
    ctx.fillStyle = color
    ctx.beginPath(); ctx.arc(x, y, radius, 0, tau); ctx.fill()
  }

  function halo(x: number, y: number, radius: number, warm: boolean) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, warm ? '#fff3c9' : '#f1faff')
    gradient.addColorStop(.24, warm ? 'rgba(255,200,110,.36)' : 'rgba(168,213,255,.36)')
    gradient.addColorStop(1, warm ? 'rgba(255,181,90,0)' : 'rgba(144,198,255,0)')
    disc(x, y, radius, gradient)
  }

  function drawStars(time: number, width: number, height: number, arrival: number) {
    // Ease into the drift only after the fixed SVG primer has dissolved.
    const drift = Math.max(0, arrival - 900) / 1000 * ambientReveal(arrival, 900, 1500) * 1.6
    const dustOpacity = ambientReveal(arrival, 80, 1300)
    const dustX = 14 * Math.sin(drift * .045), dustY = 7 * Math.sin(drift * .04)
    for (const mote of dust) {
      ctx.globalAlpha = dustOpacity * mote.opacity
      disc(mote.x * width - dustX, mote.y * height + dustY, mote.radius, '#9dbddd')
    }
    const count = Math.min(nightStars.length, Math.max(100, Math.round(width * height / 11500)))
    const span = width + 32
    for (let i = 0; i < count; i++) {
      const star = nightStars[i]!
      // Wrap beyond the edge so even the largest halo disappears before recycling.
      const left = star.x * width - (drift * star.speed) % span
      const x = left < -16 ? left + span : left
      const y = star.y * height + 7 * (Math.sin(drift * .085 + star.phase) - star.waveOrigin)
      const glow = .65 + .25 * Math.sin(time * star.frequency + star.phase)
      const opacity = glow * skyBrightness(x, y, width, height) * (i < 64 ? 1 : ambientReveal(arrival, star.delay, 1100))
      if (star.radius > 1.8) {
        ctx.globalAlpha = opacity * .43
        halo(x, y, star.radius * 5, star.warm)
        ctx.strokeStyle = star.warm ? '#ffe7b7' : '#dcecff'; ctx.lineWidth = .6
        ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4); ctx.stroke()
      }
      ctx.globalAlpha = opacity
      disc(x, y, star.radius, star.warm ? '#f5dcb3' : '#d5e8ff')
    }
  }

  function meteor(age: number, seed: number, width: number, height: number, companion = false) {
    const duration = (1250 + noise(seed + 2) * 520) * (companion ? .8 : 1)
    if (age <= 0 || age >= duration) return
    const progress = age / duration
    const angle = .41 + noise(seed + 4) * .31 + (companion ? .035 : 0)
    const startX = width * (.26 + noise(seed) * .79 - (companion ? .04 : 0))
    const startY = height * (.055 + noise(seed + 3) * .28) + (companion ? Math.min(56, height * .07) : 0)
    const distance = Math.min(startX, width * (.32 + noise(seed + 6) * .16), height * .75, 820) * (companion ? .76 : 1)
    const x = startX - distance * progress, y = startY + distance * progress * Math.tan(angle)
    const length = Math.min(distance * .58, 210 + noise(seed + 7) * 110) * (companion ? .72 : 1)
    const tx = x + Math.cos(angle) * length, ty = y - Math.sin(angle) * length
    const warm = companion || noise(seed + 5) > .8
    const tail = ctx.createLinearGradient(x, y, tx, ty)
    tail.addColorStop(0, warm ? '#fff3d4' : '#e0f3ff')
    tail.addColorStop(.27, warm ? 'rgba(255,205,143,.55)' : 'rgba(151,203,239,.55)')
    tail.addColorStop(1, warm ? 'rgba(255,205,143,0)' : 'rgba(151,203,239,0)')
    ctx.globalAlpha = Math.sin(Math.PI * progress) ** .8 * skyBrightness(x, y, width, height) * (companion ? .68 : .95)
    ctx.lineCap = 'round'; ctx.lineWidth = companion ? 1 : 1.55; ctx.strokeStyle = tail
    ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke()
    halo(x, y, companion ? 5 : 8, warm)
    disc(x, y, companion ? .9 : 1.35, '#fffef7')
  }

  function drawMeteors(arrival: number, width: number, height: number) {
    const clock = arrival - 950, interval = width < 720 ? 2700 : 1900
    const current = Math.floor(clock / interval)
    // Jitter the launches. Only the current and previous groups can still be visible.
    for (let group = Math.max(0, current - 1); group <= current; group++) {
      const seed = group * 13
      const age = clock - group * interval - noise(seed + 1) * 760
      meteor(age, seed, width, height)
      if (noise(seed + 8) < .24) meteor(age - 210 - noise(seed + 9) * 240, seed, width, height, true)
    }
  }

  function fourPointStar(x: number, y: number, h: number, color: string) {
    const w = h * .7, neck = h * .09
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x, y - h)
    ctx.quadraticCurveTo(x + neck, y - neck, x + w, y)
    ctx.quadraticCurveTo(x + neck, y + neck, x, y + h)
    ctx.quadraticCurveTo(x - neck, y + neck, x - w, y)
    ctx.quadraticCurveTo(x - neck, y - neck, x, y - h)
    ctx.fill()
  }

  function glint(x: number, y: number, age: number, size: number, warm: boolean) {
    if (age <= 0 || age >= glintLifetime) return
    const shine = ambientReveal(age, 0, 135) * (1 - ambientReveal(age, 260, glintLifetime - 260))
    shineStar(x, y, size, warm, shine)
  }

  function shineStar(x: number, y: number, size: number, warm: boolean, shine: number) {
    const h = size * (.24 + .76 * shine)
    ctx.globalAlpha = shine * .5
    halo(x, y, h * 1.5, warm)
    ctx.globalAlpha = shine
    fourPointStar(x, y, h, warm ? '#fff0bc' : '#d6efff')
    disc(x, y, h * .095, '#fffef9')
  }

  function drawFlashes(time: number) {
    while (flashes.length && time - flashes[0]!.born >= glintLifetime + lastGlintDelay) flashes.shift()
    for (const { x, y, born } of flashes) {
      const age = time - born, spread = 1 + .36 * ambientReveal(age, 0, glintLifetime)
      glint(x, y, age, 23, true)
      glint(x + 19 * spread, y - 13 * spread, age - 100, 8.5, false)
      glint(x - 14 * spread, y + 9 * spread, age - lastGlintDelay, 5.5, true)
    }
  }

  function tracePointer(x: number, y: number, time: number) {
    const last = lastTrailPoint
    const elapsed = last ? time - last.born : Infinity
    const distance = last ? Math.hypot(x - last.x, y - last.y) : 0
    // Sample by distance, including intermediate points on a fast sweep. A
    // pause or a jump across the window starts a fresh stroke at the cursor.
    if (last && distance < (elapsed > 90 ? 9 : 19)) return false
    const connected = last && elapsed < 160 && distance < 320
    if (!connected) patternIndex = 0
    const steps = connected ? Math.min(6, Math.max(1, Math.round(distance / 23))) : 1
    for (let i = 1; i <= steps; i++) {
      const pattern = sparkPatterns[patternIndex++ % sparkPatterns.length]!
      const f = i / steps
      if (trail.length >= maxTrailStars) trail.shift()
      trail.push({
        x: last ? last.x + (x - last.x) * f : x,
        y: last ? last.y + (y - last.y) * f : y,
        born: last ? last.born + (time - last.born) * f : time,
        pattern
      })
    }
    lastTrailPoint = { x, y, born: time }
    return true
  }

  function drawTrail(time: number) {
    while (trail.length && time - trail[0]!.born >= trailLifetime) trail.shift()
    for (let i = 0; i < trail.length; i++) {
      const { x, y, born, pattern } = trail[i]!
      const age = time - born
      if (age < 0) continue
      // On a fast swipe, taper the tail before the oldest samples are evicted.
      const taper = ambientReveal(maxTrailStars - trail.length + i + 1, 0, 10)
      const shine = taper * (.36 + .64 * ambientReveal(age, 0, 85)) * (1 - ambientReveal(age, 95, 840))
      if (shine > .01) shineStar(x, y + pattern.offset - age * .009, pattern.size, pattern.warm, shine)
      for (const fleck of pattern.flecks) {
        const fleckAge = age - fleck.delay
        const progress = fleckAge / fleck.life
        if (progress < 0 || progress >= 1) continue
        // Let the bright flecks peel away quickly, then lift and diffuse their
        // existing halos into mist as their pinpoints fade.
        const drift = 1 - (1 - progress) ** 5
        const px = x + fleck.dx * drift, py = y + fleck.dy * drift - 30 * progress * progress
        const glow = taper * ambientReveal(fleckAge, 0, 70) * (1 - ambientReveal(progress, .12, .88))
        const diffusion = ambientReveal(progress, .16, .84)
        const radius = fleck.size * (1 - .45 * progress)
        ctx.globalAlpha = glow * (.55 - .33 * ambientReveal(progress, .1, .48))
        halo(px, py, radius * 4.5 + 20 * diffusion, fleck.warm)
        ctx.globalAlpha = glow * .95 * (1 - diffusion)
        disc(px, py, radius, fleck.warm ? '#ffe3a0' : '#dbf4ff')
      }
    }
  }

  return {
    interact(x: number, y: number, time: number, force = true) {
      if (!force) return tracePointer(x, y, time)
      if (flashes.length >= 8) flashes.shift()
      flashes.push({ x, y, born: time })
      return true
    },
    reset() {
      flashes.length = 0
      trail.length = 0
      lastTrailPoint = undefined
      patternIndex = 0
    },
    draw(time: number, width: number, height: number, arrival = time) {
      if (!Number.isFinite(arrival)) arrival = time
      ctx.save()
      drawStars(time, width, height, arrival)
      drawMeteors(arrival, width, height)
      drawTrail(time)
      drawFlashes(time)
      ctx.restore()
    }
  }
}
