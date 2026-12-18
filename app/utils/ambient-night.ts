import { ambientReveal } from './ambient-arrival'

const tau = Math.PI * 2
const trailLifetime = 1750
const glintLifetime = 1750
const lastGlintDelay = 240
// Limit how often new stars are born, never how many can finish fading.
const trailInterval = 8
type TimedPoint = { x: number, y: number, born: number }

const noise = (seed: number) => {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return value - Math.floor(value)
}

// Alternate stronger glints with smaller ones. Each carries a few flecks that
// peel away in different directions. Keep their shapes stable between frames.
const sparkPatterns = Array.from({ length: 30 }, (_, i) => {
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
        delay, life: trailLifetime - delay
      }
    })
  }
})

// The primer renders the first 64 stars using these same coordinates and radii.
export const nightStars = Array.from({ length: 360 }, (_, i) => {
  const radius = .55 + noise(i + 1001) ** 3 * 2.1
  const phase = noise(i + 1501) * tau
  return {
    x: noise(i + 1), y: noise(i + 501), radius, phase, warm: i % 9 === 0,
    speed: .68 + radius * .86 + noise(i + 4501) * .34, waveOrigin: Math.sin(phase),
    frequency: .00068 + noise(i) * .00067, delay: 100 + noise(i + 4001) * 450
  }
})

const band = (x: number) => .76 - .78 * x - .085 * Math.sin(4.4 * x)
const dust = Array.from({ length: 680 }, (_, i) => {
  const x = noise(i + 2001)
  const scatter = noise(i + 6201) + noise(i + 7201) + noise(i + 8201) - 1.5
  return {
    x, y: i % 4 ? band(x) + scatter * .16 : noise(i + 2501),
    opacity: .16 + noise(i + 3001) * .36, radius: .4 + noise(i + 3501) * .66
  }
})

type StarCloud = { portrait: boolean, haze: HTMLCanvasElement, wisps: HTMLCanvasElement }

// Build in small batches so a first visit never has to generate every octave
// and shade every pixel in the same animation frame.
function* createStarCloud(portrait: boolean): Generator<void, StarCloud> {
  const w = portrait ? 192 : 384, h = portrait ? 384 : 240
  function layer() {
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const ctx = canvas.getContext('2d')!, image = ctx.createImageData(w, h)
    return { pixels: image.data, finish() { ctx.putImageData(image, 0, 0); return canvas } }
  }
  const haze = layer(), wisps = layer()
  const field = new Float32Array(w * h)
  for (const size of [48, 24, 12, 6, 3, 1]) {
    const columns = Math.ceil(w / size) + 1
    const samples = new Float32Array(columns * (Math.ceil(h / size) + 1))
    for (let i = 0; i < samples.length; i++) {
      samples[i] = noise(i + size * 391) - .5
      if (i % 8192 === 8191) yield
    }
    const blend = Float32Array.from({ length: size }, (_, i) => ambientReveal(i, 0, size))
    const weight = (size / 48) ** .35
    for (let y = 0; y < h; y++) {
      const row = Math.floor(y / size) * columns, v = blend[y % size]!
      for (let x = 0; x < w; x++) {
        const i = row + Math.floor(x / size), u = blend[x % size]!
        const a = samples[i]! * (1 - u) + samples[i + 1]! * u
        const b = samples[i + columns]! * (1 - u) + samples[i + columns + 1]! * u
        field[y * w + x]! += weight * (a * (1 - v) + b * v)
      }
      if (y % 24 === 23) yield
    }
  }
  const falloff = (distance: number) => Math.exp(-distance * distance)
  for (let i = 0; i < field.length; i++) {
    const x = i % w / w, y = Math.floor(i / w) / h
    const gas = field[i]!, fold = field[field.length - 1 - i]!
    const distance = y - band(x), d = distance + fold * .088
    const width = .15 + .05 * Math.sin(13 * x + fold)
    const veil = falloff(d / (width * 1.65))
    const rift = falloff((d + gas * .048 + .026 * Math.sin(x * 19)) / .038)
    const rim = falloff((d - .064 - .045 * gas) / .052)
    const density = Math.max(0, .66 + gas + fold * .3)
    const filament = (falloff(d / width) + .52 * rim) * density * (1 - .84 * rift)
    const brightness = skyBrightness(x, y, 1, 1)
    // The blue outskirts show through the rifts between the brighter wisps.
    const glow = falloff((distance + fold * .03) / (width * 1.22)) * brightness
    const violet = ambientReveal(x + fold * .32 + d * .7, .08, .76)
    const pearl = ambientReveal(filament, .9, .85)
    const p = i * 4, alpha = 92 + 36 * veil
    haze.pixels[p] = 9 + 9 * veil + (3 + 5 * violet) * glow
    haze.pixels[p + 1] = 20 + 9 * veil + (8 - 3 * violet) * glow
    haze.pixels[p + 2] = 32 + 26 * veil + (11 + 4 * violet) * glow
    haze.pixels[p + 3] = alpha
    wisps.pixels[p] = 53 + 58 * violet + 48 * pearl
    wisps.pixels[p + 1] = 126 - 32 * violet + 24 * pearl
    wisps.pixels[p + 2] = 170 + 48 * violet
    wisps.pixels[p + 3] = alpha * .42 * Math.min(1.45, filament) * brightness
    if (i % 4096 === 4095) yield
  }
  return { portrait, haze: haze.finish(), wisps: wisps.finish() }
}

// Keep the middle of the page quieter behind the home quote.
function skyBrightness(x: number, y: number, width: number, height: number) {
  const distance = Math.max(Math.abs(x / width - .5) / .39, Math.abs(y / height - .5) / .27)
  return .54 + .46 * ambientReveal(distance, .3, .7)
}

// Rasterize the two light profiles on small software surfaces. The viewport
// stays accelerated and only composites sprites, even on the first meteor.
function createStarLight(warm: boolean) {
  const glow = document.createElement('canvas'), tail = document.createElement('canvas')
  glow.width = glow.height = 96
  tail.width = 320; tail.height = 2
  const g = glow.getContext('2d', { willReadFrequently: true })!
  const radial = g.createRadialGradient(48, 48, 0, 48, 48, 48)
  radial.addColorStop(0, warm ? '#fff3c9' : '#f1faff')
  radial.addColorStop(.24, warm ? 'rgba(255,200,110,.36)' : 'rgba(168,213,255,.36)')
  radial.addColorStop(1, warm ? 'rgba(255,181,90,0)' : 'rgba(144,198,255,0)')
  g.fillStyle = radial
  g.fillRect(0, 0, glow.width, glow.height)
  const t = tail.getContext('2d', { willReadFrequently: true })!
  const fade = t.createLinearGradient(0, 0, tail.width, 0)
  fade.addColorStop(0, warm ? '#fff3d4' : '#e0f3ff')
  fade.addColorStop(.27, warm ? 'rgba(255,205,143,.55)' : 'rgba(151,203,239,.55)')
  fade.addColorStop(1, warm ? 'rgba(255,205,143,0)' : 'rgba(151,203,239,0)')
  t.fillStyle = fade
  t.fillRect(0, 0, tail.width, tail.height)
  return { glow, tail }
}

export function createNightScene(ctx: CanvasRenderingContext2D) {
  let cloud: StarCloud | undefined
  let pending: { portrait: boolean, task: ReturnType<typeof createStarCloud> } | undefined
  let cloudStart = 0
  const flashes: TimedPoint[] = []
  const trail: (TimedPoint & { pattern: typeof sparkPatterns[number] })[] = []
  let lastTrailPoint: TimedPoint | undefined
  let patternIndex = 0
  let gold: ReturnType<typeof createStarLight> | undefined, blue: typeof gold
  function light(warm: boolean) {
    return warm ? (gold ??= createStarLight(true)) : (blue ??= createStarLight(false))
  }

  function disc(x: number, y: number, radius: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath(); ctx.arc(x, y, radius, 0, tau); ctx.fill()
  }

  function halo(x: number, y: number, radius: number, warm: boolean) {
    ctx.drawImage(light(warm).glow, x - radius, y - radius, radius * 2, radius * 2)
  }

  function drawCloud(width: number, height: number, elapsed: number) {
    if (elapsed <= 0) return
    const portrait = height > width
    if (cloud?.portrait !== portrait) {
      if (pending?.portrait !== portrait) pending = { portrait, task: createStarCloud(portrait) }
      const deadline = performance.now() + 5
      do {
        const step = pending.task.next()
        if (step.done) {
          cloud = step.value
          pending = undefined
          break
        }
      } while (performance.now() < deadline)
      // Stars can already shine. Start the haze at zero when its pixels are
      // ready, or keep the old sky on screen during a device rotation.
      if (!cloud) { cloudStart = elapsed; return }
    }
    const arrival = Math.max(0, elapsed - cloudStart)
    // Overscan both planes so the drift never reveals the edge of a texture.
    const t = arrival / 1000, padX = Math.min(32, width * .05), padY = Math.min(24, height * .045)
    const farX = -padX * (1 + .54 * Math.sin(t * .064))
    const farY = -padY * (1 + .50 * Math.sin(t * .092))
    ctx.globalAlpha = ambientReveal(arrival, 0, 1150)
    ctx.drawImage(cloud.haze, farX, farY, width + 2 * padX, height + 2 * padY)

    // The bright strands settle into focus, then lift and breathe very gently.
    const focus = ambientReveal(arrival, 220, 2050)
    if (!focus) return
    const swell = .014 * (1 - focus) + .0035 * (1 - Math.cos(t * .23))
    const w = width * (1 + swell) + 2 * padX, h = height * (1 + swell) + 2 * padY
    const x = (width - w) / 2 - padX * .9 * Math.sin(t * .092)
    const y = (height - h) / 2 - padY * .84 * Math.sin(t * .144)
    ctx.globalAlpha = focus
    ctx.drawImage(cloud.wisps, x, y, w, h)
    const dustOpacity = ambientReveal(arrival, 400, 1550)
    const grains = Math.min(dust.length, Math.max(165, Math.round(width * height / 2900)))
    for (let i = 0; i < grains; i++) {
      const mote = dust[i]!
      ctx.globalAlpha = dustOpacity * mote.opacity
      disc(mote.x * w + x, mote.y * h + y, mote.radius, '#b3d7f0')
    }
  }

  function drawStars(time: number, width: number, height: number, arrival: number) {
    // Ease into the drift only after the fixed SVG primer has dissolved.
    const seconds = Math.max(0, arrival - 900) / 1000
    const ramp = Math.min(1, seconds)
    const drift = 3.4 * (seconds - ramp + .5 * ramp * ramp)
    const count = Math.min(nightStars.length, Math.max(104, Math.round(width * height / 8400)))
    const span = width + 32
    for (let i = 0; i < count; i++) {
      const star = nightStars[i]!
      // Wrap beyond the edge so even the largest halo disappears before recycling.
      const left = star.x * width - (drift * star.speed) % span
      const x = left < -16 ? left + span : left
      const y = star.y * height + 10 * (Math.sin(drift * .06 + star.phase) - star.waveOrigin)
      const pulse = .5 + .5 * Math.sin(time * star.frequency + star.phase)
      const glow = .37 + .62 * pulse
      const opacity = glow * skyBrightness(x, y, width, height) * (i < 64 ? 1 : ambientReveal(arrival, star.delay, 1100))
      if (star.radius > 1.8) {
        ctx.globalAlpha = opacity * .57
        halo(x, y, star.radius * (4 + pulse * 2), star.warm)
        const ray = star.radius * (1.4 + 2.45 * pulse ** 5)
        ctx.globalAlpha = opacity * .82
        ctx.fillStyle = star.warm ? '#ffe7b7' : '#dcecff'
        ctx.beginPath()
        ctx.moveTo(x, y - ray); ctx.lineTo(x + 1, y - 1); ctx.lineTo(x + ray * .76, y)
        ctx.lineTo(x + 1, y + 1); ctx.lineTo(x, y + ray); ctx.lineTo(x - 1, y + 1)
        ctx.lineTo(x - ray * .76, y); ctx.lineTo(x - 1, y - 1); ctx.fill()
      }
      ctx.globalAlpha = opacity
      disc(x, y, star.radius, star.warm ? '#f5dcb3' : '#d5e8ff')
      if (star.radius > 1.8) disc(x, y, star.radius * .54, '#fffef8')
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
    const warm = companion || noise(seed + 5) > .8
    const thickness = companion ? 1 : 1.55
    ctx.globalAlpha = Math.sin(Math.PI * progress) ** .8 * skyBrightness(x, y, width, height) * (companion ? .68 : .95)
    ctx.save()
    ctx.translate(x, y); ctx.rotate(-angle)
    ctx.drawImage(light(warm).tail, 0, -thickness / 2, length, thickness)
    ctx.restore()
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
    if (last && (elapsed < trailInterval || distance < (elapsed > 90 ? 9 : 19))) return false
    const connected = last && elapsed < 160 && distance < 320
    if (!connected) patternIndex = 0
    const steps = connected ? Math.min(Math.floor(elapsed / trailInterval), Math.max(1, Math.round(distance / 23))) : 1
    for (let i = 1; i <= steps; i++) {
      const pattern = sparkPatterns[patternIndex++ % sparkPatterns.length]!
      const f = i / steps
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
    let expired = 0
    while (expired < trail.length && time - trail[expired]!.born >= trailLifetime) expired++
    if (expired) trail.splice(0, expired)
    for (const { x, y, born, pattern } of trail) {
      const age = time - born
      if (age < 0) continue
      const shine = (.36 + .64 * ambientReveal(age, 0, 85)) * (1 - ambientReveal(age, 95, 840))
      if (shine > .01) shineStar(x, y + pattern.offset - age * .009, pattern.size, pattern.warm, shine)
      for (const fleck of pattern.flecks) {
        const fleckAge = age - fleck.delay
        const progress = fleckAge / fleck.life
        if (progress < 0 || progress >= 1) continue
        // Let the bright flecks peel away quickly, then lift and diffuse their
        // existing halos into mist as their pinpoints fade.
        const drift = 1 - (1 - progress) ** 5
        const px = x + fleck.dx * drift, py = y + fleck.dy * drift - 30 * progress * progress
        const glow = ambientReveal(fleckAge, 0, 70) * (1 - ambientReveal(progress, .12, .88))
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
      cloudStart = 0
      flashes.length = 0
      trail.length = 0
      lastTrailPoint = undefined
      patternIndex = 0
    },
    draw(time: number, width: number, height: number, arrival = time) {
      if (!Number.isFinite(arrival)) arrival = time
      ctx.save()
      drawCloud(width, height, arrival)
      drawStars(time, width, height, arrival)
      drawMeteors(arrival, width, height)
      drawTrail(time)
      drawFlashes(time)
      ctx.restore()
    }
  }
}
