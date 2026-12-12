import pelicanArtwork from '~/assets/artwork/pelican-rider.svg?raw'
import type { AboutRideVariant } from '#shared/types/notebook'
import { cyclingFrame, legPose, pelicanLegPose, PELICAN_BIKE_INSET, PELICAN_BIKE_SCALE, type Point } from './cycling-geometry'

type Side = 'near' | 'far'

function segment(start: Point, end: Point) {
  return `M${start.x} ${start.y}L${end.x} ${end.y}`
}

function between(start: Point, end: Point, fraction: number) {
  return { x: start.x + (end.x - start.x) * fraction, y: start.y + (end.y - start.y) * fraction }
}

function attachPelican(svg: SVGSVGElement, farRider: Element) {
  const bicycle = document.createElementNS(svg.namespaceURI, 'g')
  bicycle.setAttribute('class', 'pelican-bicycle')
  bicycle.setAttribute('transform', `translate(${PELICAN_BIKE_INSET} ${PELICAN_BIKE_INSET}) scale(${PELICAN_BIKE_SCALE})`)
  bicycle.append(...svg.querySelectorAll('.wheel, .bike-frame, .saddle, .crank'))
  svg.insertBefore(bicycle, farRider)

  const bodyArtwork = new DOMParser().parseFromString(pelicanArtwork, 'image/svg+xml').documentElement
  const body = document.createElementNS(svg.namespaceURI, 'g')
  body.setAttribute('class', 'pelican-body')
  body.append(...bodyArtwork.children)
  const originalRider = svg.querySelector('.rider--body')!
  const nearLeg = originalRider.querySelector('.rider-upper--near')!
  originalRider.replaceWith(body, nearLeg)
}

function cyclistLeg(rig: Element, side: Side) {
  rig.removeAttribute('class')
  rig.innerHTML = '<path class="thigh" fill="none" stroke="#d38b64" stroke-width="14" stroke-linecap="round"/><path class="shorts" fill="none" stroke="#18221e" stroke-width="20" stroke-linecap="round"/><path class="calf" fill="none" stroke="#d38b64" stroke-width="12" stroke-linecap="round"/><g class="foot"><path d="M7 -15L7 -6" stroke="#e7e1d5" stroke-width="10" stroke-linecap="round"/><path d="M-14 -6Q-17 -2 -15 0H15Q20 0 16 -4L6 -9Z" fill="#f0e8d9"/><path d="M-15 0H16" stroke="#68766c" stroke-width="2"/></g>'
  const thigh = rig.querySelector('.thigh')!, shorts = rig.querySelector('.shorts')!
  const calf = rig.querySelector('.calf')!, foot = rig.querySelector('.foot')!
  const hip = side === 'near' ? { x: 276, y: 71 } : { x: 272, y: 69 }

  return (pedal: Point) => {
    const { knee, ankle } = legPose(hip, pedal)
    thigh.setAttribute('d', segment(hip, knee))
    shorts.setAttribute('d', segment(hip, between(hip, knee, .6)))
    calf.setAttribute('d', segment(knee, ankle))
    foot.setAttribute('transform', `translate(${pedal.x} ${pedal.y})`)
  }
}

function pelicanLeg(rig: Element, side: Side) {
  const nearer = side === 'near'
  rig.setAttribute('stroke-linecap', 'round')
  rig.innerHTML = `
    <path class="leg-outline" fill="none" stroke="${nearer ? '#936847' : '#795743'}" stroke-width="${nearer ? 8.1 : 6.7}"/>
    <path class="thigh" fill="none" stroke="${nearer ? '#d3a37b' : '#b78662'}" stroke-width="${nearer ? 5.9 : 4.9}"/>
    <path class="calf" fill="none" stroke="${nearer ? '#c48a5b' : '#aa7450'}" stroke-width="${nearer ? 5.4 : 4.7}"/>
    <path class="hip-feather" fill="none" stroke="${nearer ? '#c8d5c6' : '#a6b8a9'}" stroke-width="${nearer ? 11 : 9}"/>
    <path class="hock-highlight" fill="none" stroke="${nearer ? '#edbf91' : '#c8966d'}" stroke-width="1.55"/>
    <path class="leg-scales" fill="none" stroke="#8e6247" stroke-width=".85"/>
    <g class="foot">
      <path d="M8-7C11-7 13-4 12-1Q10 1 6 1L-12 1Q-17 0-17-2L-10-3L-15-6Q-16-8-13-7L-5-4L-9-8Q-10-10-7-9L2-6Z" fill="${nearer ? '#e2ad77' : '#ba875e'}" stroke="#906347" stroke-width="1.1"/>
      <path d="M-13-5L-4-2 5-3" fill="none" stroke="${nearer ? '#f1c592' : '#d5a377'}" stroke-width="1.15"/>
      <path d="M-11-1H-2L5-3" fill="none" stroke="#a6744d" stroke-width=".8"/>
    </g>`
  const outline = rig.querySelector('.leg-outline')!, thigh = rig.querySelector('.thigh')!, calf = rig.querySelector('.calf')!
  const feather = rig.querySelector('.hip-feather')!, highlight = rig.querySelector('.hock-highlight')!
  const scales = rig.querySelector('.leg-scales')!, foot = rig.querySelector('.foot')!
  const scalePositions = [.69, .77, .85]

  return (bicyclePedal: Point) => {
    const { hip, knee: hock, ankle, pedal } = pelicanLegPose(side, bicyclePedal)
    const upper = segment(hip, hock)
    outline.setAttribute('d', `${upper}L${ankle.x} ${ankle.y}`)
    thigh.setAttribute('d', upper)
    calf.setAttribute('d', segment(hock, ankle))
    feather.setAttribute('d', segment(hip, between(hip, hock, .31)))
    highlight.setAttribute('d', `M${hock.x - 1.4} ${hock.y - 1.8}l2 2`)
    scales.setAttribute('d', scalePositions.map(fraction => {
      const point = between(hock, ankle, fraction)
      return `M${point.x - 1.5} ${point.y - .65}l2 1.3`
    }).join(''))
    foot.setAttribute('transform', `translate(${pedal.x} ${pedal.y})`)
  }
}

export function createCyclingSprite(svg: SVGSVGElement, variant: AboutRideVariant) {
  const crank = svg.querySelector('.crank')!
  const farRider = svg.querySelector('.rider--far')!
  svg.insertBefore(crank, farRider)
  crank.innerHTML = '<circle cx="232" cy="176" r="12" stroke-width="5"/><path class="crank-arms" stroke-width="5"/><path class="pedal-near" stroke="#334038" stroke-width="4"/><path class="pedal-far" stroke="#334038" stroke-width="4"/>'
  const isPelican = variant !== 'cyclist'
  if (isPelican) attachPelican(svg, farRider)

  const makeLeg = isPelican ? pelicanLeg : cyclistLeg
  const legs = (['near', 'far'] as const).map(side => ({
    side,
    draw: makeLeg(svg.querySelector(`.rider-upper--${side}`)!, side),
    pedalPath: crank.querySelector(`.pedal-${side}`)!
  }))
  const arms = crank.querySelector('.crank-arms')!
  const wheels = [...svg.querySelectorAll<SVGElement>('.wheel')]

  return (frame: ReturnType<typeof cyclingFrame>) => {
    arms.setAttribute('d', segment(frame.far, frame.near))
    for (const { side, draw, pedalPath } of legs) {
      const pedal = frame[side]
      draw(pedal)
      pedalPath.setAttribute('d', `M${pedal.x - 10} ${pedal.y + 2}h20`)
    }
    wheels.forEach(wheel => { wheel.style.transform = `rotate(${frame.angle * 180 / Math.PI}deg)` })
  }
}
