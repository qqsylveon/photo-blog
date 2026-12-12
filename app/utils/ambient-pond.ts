import { createWaterField, createRipplePool } from './ambient-water'
import { createLeafSprite, createLotusSprite, createLotusBudSprite, createPavilionSprite, createEgretSprite, createWaterShadowSprite, drawEgret } from './ambient-pond-art'
import {createShrimpSprite,drawShrimp} from './ambient-shrimp'
import {createPondSwimmers,type PondSwimmer} from './pond-swimmers'
import {ambientReveal} from './ambient-arrival'

const leafAnchors = [
  [.057, .32, 118], [.949, .29, 92], [.065, .52, 88], [.943, .53, 108],
  [.069, .725, 94], [.95, .752, 91], [.054, .941, 110], [.938, .917, 86]
] as const

export function createPondScene(ctx: CanvasRenderingContext2D) {
  const leaves=[0,1,2].map(createLeafSprite),lotus=createLotusSprite(),bud=createLotusBudSprite(),pavilion=createPavilionSprite(),egret=createEgretSprite(),shrimp=createShrimpSprite()
  const shadow = createWaterShadowSprite()
  const texture = document.createElement('canvas'), textureContext = texture.getContext('2d')!
  const rings = createRipplePool(48), swimmers = createPondSwimmers()
  let width = 1, height = 1, columns = 80, rows = 60, field = createWaterField(columns, rows)
  let pixels = textureContext.createImageData(columns, rows), lastInput = -Infinity, lastPoint: { x: number; y: number } | undefined, rainStep = -1
  let wash: CanvasGradient
  function resize(w: number, h: number) {
    width = w; height = h
    columns = Math.min(180, Math.max(72, Math.round(w / 12))); rows = Math.min(140, Math.max(60, Math.round(h / 12)))
    field = createWaterField(columns, rows); texture.width = columns; texture.height = rows
    pixels = textureContext.createImageData(columns, rows)
    wash = ctx.createLinearGradient(0, 0, w * .2, h)
    wash.addColorStop(0, 'rgba(205,224,218,.10)'); wash.addColorStop(.45, 'rgba(166,204,193,.16)'); wash.addColorStop(1, 'rgba(127,178,172,.21)')
    reset()
  }
  function reset() { rings.clear(); field.reset(); lastPoint = undefined; lastInput = -Infinity; rainStep = -1 }
  function interact(x: number, y: number, time: number, force = false) {
    if (![x, y, time].every(Number.isFinite) || x < 0 || x > width || y < 0 || y > height || (!force && time - lastInput < 40)) return false
    const distance = lastPoint ? Math.hypot(x - lastPoint.x, y - lastPoint.y) : 0
    if (!force && lastPoint && distance < 10) return false
    const steps = lastPoint ? Math.min(4, Math.max(1, Math.floor(distance / 25))) : 1
    for (let i = 1; i <= steps; i++) {
      const px = lastPoint ? lastPoint.x + (x - lastPoint.x) * i / steps : x
      const py = lastPoint ? lastPoint.y + (y - lastPoint.y) * i / steps : y
      field.disturb(px / width, py / height, force ? 5 : 2.4)
      rings.add(px / width, py / height, time, force ? 1.7 : .85)
    }
    lastPoint = { x, y }; lastInput = time
    return true
  }
  function water(time: number) {
    const rain = Math.floor(time / 290)
    if (rain !== rainStep) { rainStep = rain; field.disturb((Math.sin(rain * 2.71) + 1) * .48, (Math.sin(rain * 4.19) + 1) * .48, .65) }
    field.step()
    const values = field.values, data = pixels.data
    for (let y = 1; y < rows - 1; y++) {
      const current = y * .19 + time * .00065 + Math.sin(y * .23 + time * .00022)
      for (let x = 1; x < columns - 1; x++) {
        const i = y * columns + x, offset = i * 4
        const normal = (values[i - 1]! - values[i + 1]!) * .8 + (values[i - columns]! - values[i + columns]!) * 1.2
        const drift = Math.sin(x * .38 + current) * .13
        const reflection = Math.tanh(normal) * .24 + drift
        const highlight = Math.max(0, reflection) / .37
        data[offset] = 146 + highlight * 91; data[offset + 1] = 186 + highlight * 61; data[offset + 2] = 187 + highlight * 54
        data[offset + 3] = 9 + Math.abs(reflection) * 58
      }
    }
    textureContext.putImageData(pixels, 0, 0)
    ctx.fillStyle = wash; ctx.fillRect(0, 0, width, height)
    ctx.imageSmoothingEnabled = true; ctx.drawImage(texture, 0, 0, width, height)

    // Low-contrast, short stretches of reflected light leave the reading area quiet.
    for (const band of [0, 1]) {
      ctx.beginPath()
      for (let i = band; i < 22; i += 2) {
        const phase = time * .00027 + i * 1.7
        const x = ((i * .618 + .06) % 1) * width + Math.sin(phase) * 11
        const y = ((i * .397 + .15) % 1) * height + Math.sin(phase * .83) * 5
        const length = Math.min(142, width * (.052 + i % 4 * .021))
        ctx.moveTo(x, y)
        ctx.quadraticCurveTo(x + length * .43, y - 3.3 + Math.sin(phase) * 1.8, x + length, y + Math.sin(phase * 1.17) * 2)
      }
      ctx.strokeStyle = band ? 'rgba(100,151,146,.095)' : 'rgba(254,255,239,.25)'
      ctx.lineWidth = .8
      ctx.stroke()
    }
  }
  function surfaceArc(x: number, y: number, rx: number, ry: number, start: number, end: number, visibility: number) {
    if (visibility <= .005) return
    ctx.save()
    ctx.globalAlpha = visibility
    ctx.lineCap = 'round'
    ctx.lineWidth = .85
    ctx.strokeStyle = 'rgba(62,116,113,.52)'
    ctx.beginPath()
    ctx.ellipse(x, y + .65, rx, ry, 0, start, end)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(248,255,242,.91)'
    ctx.beginPath()
    ctx.ellipse(x, y - .45, rx, ry, 0, start + .07, end - .09)
    ctx.stroke()
    ctx.restore()
  }
  function depthShadow(x: number, y: number, rx: number, ry: number, opacity: number) {
    ctx.save()
    ctx.globalAlpha = opacity
    ctx.drawImage(shadow, x - rx, y - ry, rx * 2, ry * 2)
    ctx.restore()
  }
  function plant(time: number, arrival: number, index: number, scale: number) {
    const [anchorX, anchorY, span] = leafAnchors[index]!
    const leafVisibility = ambientReveal(arrival, 120 + index * 45, 900)
    if (leafVisibility <= 0) return
    const phase = time * .0003 + index * 2.13
    const bob = Math.sin(time * .00115 + index * 1.78)
    const x = width * anchorX + scale * (Math.sin(phase) * 6 + Math.sin(phase * 1.67) * 2.3)
    const y = height * anchorY + scale * (Math.sin(phase * .81) * 3.4 + bob * 1.8)
    const size = span * scale, pitch = 1 + bob * .043
    const tilt = Math.sin(phase * .72) * .053 + bob * .021
    depthShadow(x + 4 * scale, y + 4 * scale, size * .54, size * .39, .31 * leafVisibility)

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    surfaceArc(1, 1, size * .411, size * .302 * pitch, .06 + bob * .12, 2.49, .34 * leafVisibility)
    const ripple = (time / 5600 + index * .31) % 1
    surfaceArc(1, 2, size * (.433 + ripple * .15), size * (.315 + ripple * .055), .48, 2.82, Math.sin(ripple * Math.PI) ** 2 * .23 * leafVisibility)

    ctx.globalAlpha = .55 * leafVisibility
    const bladeHeight = size * .75 * pitch
    ctx.drawImage(leaves[index % leaves.length]!, -size * .5, -bladeHeight * .5, size, bladeHeight)
    const flowerVisibility = ambientReveal(arrival, 300 + index * 40, 900)
    ctx.rotate(Math.sin(phase * 1.4) * .034)
    if (index === 1 || index === 4 || index === 7) {
      const bloom = size * (index === 4 ? .76 : .69)
      ctx.globalAlpha = .72 * flowerVisibility
      ctx.drawImage(lotus, -bloom * (index === 4 ? .46 : .54), -bloom * 1.04, bloom, bloom)
    }
    if (index === 2) {
      ctx.globalAlpha = .69 * flowerVisibility
      ctx.drawImage(bud, -size * .15, -size * .66, size * .38, size * .64)
    }
    ctx.restore()
  }
  function swimmer(time: number, pose: PondSwimmer, visibility: number) {
    if (visibility <= 0) return
    const { x, y, angle, radius, index, speed } = pose
    const koiNearSurface = pose.kind === 'koi'
    const quietCenter = x > width * .22 && x < width * .78
    const contrast = visibility * (quietCenter ? .68 : 1)
    ctx.save()
    ctx.translate(x + radius * .12, y + radius * .14)
    ctx.rotate(angle)
    depthShadow(-radius * .11, 0, radius * (koiNearSurface ? 1.16 : 1.03), radius * .35, contrast * (koiNearSurface ? .22 : .16))
    ctx.restore()
    if (koiNearSurface) koi(time, index, pose, visibility)
    else drawShrimp(ctx, shrimp, time, index, width, height, pose, visibility)

    const strength = contrast * Math.min(speed / 24, 1)
    const phase = time / 1700 + index * .37
    const pulse = .5 + Math.sin(phase * Math.PI * 2) * .5
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    if (koiNearSurface) {
      surfaceArc(-radius * .56, 0, radius * .49, radius * .28, 2.45, 3.84, strength * (.18 + pulse * .13))
      surfaceArc(-radius * .68, 0, radius * (.59 + pulse * .11), radius * .36, 2.62, 3.65, strength * (1 - pulse) * .21)
    } else {
      // A deeper swimmer only disturbs a faint patch of light above its tail.
      surfaceArc(-radius * .36, -radius * .05, radius * .6, radius * .18, 2.38, 3.62, strength * (.08 + pulse * .065))
    }
    ctx.restore()
  }
  function ripples(time: number) {
    for (const ripple of rings.active(time)) {
      const age = time - ripple.born, x = ripple.x * width, y = ripple.y * height, fade = (1 - age / 3600) ** 1.7
      for (let i = 0; i < 3; i++) {
        const radius = age * .072 - i * 11
        if (radius < 1) continue
        ctx.beginPath(); ctx.ellipse(x, y, radius, radius * .57, -.1, 0, Math.PI * 2)
        ctx.strokeStyle = `rgba(70,126,138,${fade * .36 * ripple.strength})`; ctx.lineWidth = .9; ctx.stroke()
        ctx.beginPath(); ctx.ellipse(x, y - 1.2, radius + 1, radius * .57, -.1, Math.PI, Math.PI * 1.88)
        ctx.strokeStyle = `rgba(248,255,247,${fade * .74})`; ctx.lineWidth = 1; ctx.stroke()
      }
      if (age < 300) for (let i = 0; i < 5; i++) {
        const angle = i * Math.PI * .4, travel = age * .048 * ripple.strength
        const px = x + Math.cos(angle) * travel, py = y - Math.sin(angle) * travel * .8 - age * .025 + age * age * .00013
        ctx.beginPath(); ctx.ellipse(px, py, 1, 2.5, angle, 0, Math.PI * 2); ctx.fillStyle = `rgba(225,246,240,${(1 - age / 300) * .8})`; ctx.fill()
      }
    }
  }
  function koi(time: number, index: number,pose:PondSwimmer, visibility = 1) {
    const {x,y,angle}=pose
    const scale = width < 720 ? .7 : width > 1800 ? 1.2 : 1
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale); ctx.globalAlpha = .52 * visibility
    const wag = Math.sin(time * .005 + index) * 7
    ctx.beginPath(); ctx.moveTo(-26, 0); ctx.bezierCurveTo(-38, -9 + wag, -46, -13 + wag, -49, -10 + wag); ctx.lineTo(-43, wag); ctx.lineTo(-49, 10 + wag); ctx.quadraticCurveTo(-37, 13 + wag, -26, 0)
    ctx.fillStyle = index % 2 ? '#9bbab3' : '#d5b08c'; ctx.fill()
    const body = ctx.createLinearGradient(0, -11, 0, 11); body.addColorStop(0, '#75998d'); body.addColorStop(.35, index === 1 ? '#c5d0bc' : '#eadbc3'); body.addColorStop(1, '#98b5a6')
    ctx.beginPath(); ctx.moveTo(32, 0); ctx.bezierCurveTo(16, -14, -14, -14, -29, 0); ctx.bezierCurveTo(-14, 14, 16, 14, 32, 0); ctx.fillStyle = body; ctx.fill()
    ctx.fillStyle = index === 1 ? '#5e7f75' : '#c58864'
    for (const [px, py, size] of [[17, -3, 7], [-3, 1, 9], [-16, -2, 5]]) { ctx.beginPath(); ctx.ellipse(px!, py!, size!, 5, .25, 0, Math.PI * 2); ctx.fill() }
    ctx.fillStyle = 'rgba(148,185,174,.6)'
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.moveTo(9, side * 6); ctx.quadraticCurveTo(0, side * 23, -8, side * 16); ctx.lineTo(-4, side * 5); ctx.fill() }
    ctx.strokeStyle = 'rgba(246,251,227,.45)'; ctx.lineWidth = .5
    for (let i = 0; i < 7; i++) { ctx.beginPath(); ctx.arc(-18 + i * 5, -1, 4, -.8, .8); ctx.stroke() }
    ctx.beginPath(); ctx.arc(25, -4, 1.3, 0, Math.PI * 2); ctx.fillStyle = '#415f58'; ctx.fill(); ctx.restore()
  }
  function dragonfly(time: number, index: number, visibility = 1) {
    const t = time * .00035 + index * 3, x = width * (index ? .88 : .12) + Math.sin(t) * 26, y = height * (index ? .45 : .68) + Math.sin(t * 1.7) * 16
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * .8) * .3); ctx.globalAlpha = .5 * visibility
    for (const side of [-1, 1]) for (const direction of [-1, 1]) {
      ctx.save(); ctx.rotate(side * (.45 + Math.sin(time * .045) * .12)); ctx.beginPath(); ctx.ellipse(side * 14, direction * 4, 15, 3.4, side * .3, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(240,251,240,.7)'; ctx.fill(); ctx.strokeStyle = 'rgba(104,149,151,.6)'; ctx.lineWidth = .6; ctx.stroke(); ctx.restore()
    }
    ctx.strokeStyle = '#789e9e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 22); ctx.stroke()
    ctx.fillStyle = '#587f81'; ctx.beginPath(); ctx.ellipse(0, -6, 3.5, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore()
  }
  function draw(time: number, arrival = Infinity) {
    ctx.save(); water(time)
    const scale = width < 720 ? .65 : width > 1800 ? 1.25 : 1
    ctx.save(); ctx.globalAlpha = .23 * ambientReveal(arrival, 200, 1000); const pw = 165 * scale; ctx.drawImage(pavilion, width * .94 - pw * .5, height * .12, pw, pw * 2 / 3); ctx.restore()
    for (const pose of swimmers.sample(time, width, height)) swimmer(time, pose, ambientReveal(arrival, 480 + pose.index * 70, 1100))
    for (let i = 0; i < leafAnchors.length; i++) plant(time, arrival, i, scale)
    drawEgret(ctx,egret, width * .105, height * .83, scale, time, ambientReveal(arrival, 440, 1100))
    dragonfly(time, 0, ambientReveal(arrival,650,1100)); if (width > 720) dragonfly(time, 1, ambientReveal(arrival,770,1100))
    ripples(time)
    ctx.strokeStyle = `rgba(103,146,157,${.19 * ambientReveal(arrival,500,1200)})`; ctx.lineWidth = .8
    for (let i = 0; i < 42; i++) {
      const x = ((i * 117.37) % 997) / 997 * width, y = ((time * .10 + i * 71) % (height + 40)) - 20
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 13); ctx.stroke()
    }
    ctx.restore()
  }
  return { resize, interact, draw, reset }
}
