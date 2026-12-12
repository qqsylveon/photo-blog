function sprite(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx) paint(ctx)
  return canvas
}

const TAU = Math.PI * 2

export function createWaterShadowSprite() {
  return sprite(96, 96, ctx => {
    const shadow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
    shadow.addColorStop(0, 'rgba(40,79,70,.84)')
    shadow.addColorStop(.46, 'rgba(45,85,77,.55)')
    shadow.addColorStop(.77, 'rgba(49,88,84,.19)')
    shadow.addColorStop(1, 'rgba(49,88,84,0)')
    ctx.fillStyle = shadow
    ctx.fillRect(0, 0, 96, 96)
  })
}

export function createLeafSprite(variant = 0) {
  return sprite(240, 180, ctx => {
    ctx.translate(120, 90)
    ctx.scale(1, .73)
    const rim = (angle: number) => 92 + 3.1 * Math.sin(angle * 3 + variant * 1.6)
      + 1.6 * Math.sin(angle * 7 - variant * .8) + .6 * Math.cos(angle * 13)
    const leaf = new Path2D()
    for (let i = 0; i < 120; i++) {
      const angle = i / 120 * TAU, radius = rim(angle)
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius
      if (i === 0) leaf.moveTo(x, y)
      else leaf.lineTo(x, y)
    }
    leaf.closePath()

    const fill = ctx.createLinearGradient(-66, -74, 47, 92)
    fill.addColorStop(0, '#b9cea2')
    fill.addColorStop(.4, variant === 1 ? '#8fb5a0' : '#98b885')
    fill.addColorStop(1, '#4e7f68')
    ctx.fillStyle = fill
    ctx.fill(leaf)
    ctx.save()
    ctx.clip(leaf)
    const cup = ctx.createRadialGradient(0, 0, 2, -9, -5, 76)
    cup.addColorStop(0, 'rgba(64,104,76,.6)')
    cup.addColorStop(.54, 'rgba(82,122,86,.14)')
    cup.addColorStop(1, 'rgba(225,240,191,.13)')
    ctx.fillStyle = cup
    ctx.fillRect(-100, -100, 200, 200)
    for (let i = 0; i < 18; i++) {
      const angle = i / 18 * TAU + variant * .1 + Math.sin(i * 2.7) * .05, radius = rim(angle)
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(x * .25 - y * .04, y * .25 + x * .04, x * .67 - y * .04, y * .67 + x * .04, x, y)
      ctx.strokeStyle = 'rgba(49,104,75,.31)'
      ctx.lineWidth = 1.45
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-.75, -.7)
      ctx.bezierCurveTo(x * .25 - y * .04, y * .25 + x * .04, x * .67 - y * .04, y * .67 + x * .04, x - .7, y - .7)
      ctx.strokeStyle = 'rgba(228,240,193,.57)'
      ctx.lineWidth = .72
      ctx.stroke()
      ctx.beginPath()
      for (const fraction of [.34, .58, .76]) for (const side of [-1, 1]) {
        const fork = angle + side * .15, end = radius * (fraction + .15)
        ctx.moveTo(x * fraction - y * .025, y * fraction + x * .025)
        ctx.quadraticCurveTo(Math.cos(fork) * end * .89, Math.sin(fork) * end * .89, Math.cos(fork) * end, Math.sin(fork) * end)
      }
      ctx.strokeStyle = 'rgba(221,237,187,.46)'
      ctx.lineWidth = .45
      ctx.stroke()
    }
    ctx.restore()

    ctx.strokeStyle = 'rgba(55,106,82,.83)'
    ctx.lineWidth = 1.6
    ctx.stroke(leaf)
    // Catch light on the raised part of the rim where the leaf curves upward.
    ctx.beginPath()
    for (let i = 0; i <= 38; i++) {
      const angle = 3.16 + i / 38 * 1.97, radius = rim(angle) - 1.7
      const x = Math.cos(angle) * radius, y = Math.sin(angle) * radius
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.strokeStyle = 'rgba(225,241,194,.74)'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.beginPath()
    ctx.ellipse(0, 0, 3.2, 2.7, .3, 0, TAU)
    ctx.fillStyle = '#bdd3a1'
    ctx.fill()
    for (const [x, y, radius] of [[-30, -29, 3.8], [22, 41, 2.6], [-19, 51, 1.8]] as const) {
      const drop = ctx.createRadialGradient(x - radius * .3, y - radius * .4, .3, x, y, radius)
      drop.addColorStop(0, 'rgba(255,255,250,.95)')
      drop.addColorStop(.5, 'rgba(224,244,222,.5)')
      drop.addColorStop(1, 'rgba(45,100,81,.6)')
      ctx.fillStyle = drop
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, TAU)
      ctx.fill()
    }
  })
}

export function createLotusBudSprite() {
  return sprite(100, 160, ctx => {
    lotusStem(ctx, 49, 83, 45, 153)
    const blush = ctx.createLinearGradient(35, 30, 61, 90)
    blush.addColorStop(0, '#cb83aa')
    blush.addColorStop(.46, '#edc9dc')
    blush.addColorStop(.79, '#e5bfd1')
    blush.addColorStop(1, '#a88790')
    ctx.beginPath()
    ctx.moveTo(55, 24)
    ctx.bezierCurveTo(50, 37, 30, 45, 33, 66)
    ctx.bezierCurveTo(33, 80, 42, 88, 49, 89)
    ctx.bezierCurveTo(58, 88, 71, 74, 68, 60)
    ctx.bezierCurveTo(67, 44, 57, 34, 55, 24)
    ctx.fillStyle = blush
    ctx.fill()
    ctx.strokeStyle = 'rgba(156,88,127,.55)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(54, 30)
    ctx.bezierCurveTo(52, 45, 36, 70, 49, 87)
    ctx.moveTo(55, 37)
    ctx.quadraticCurveTo(66, 67, 50, 86)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(49, 91)
    ctx.quadraticCurveTo(36, 88, 34, 70)
    ctx.quadraticCurveTo(41, 82, 50, 85)
    ctx.quadraticCurveTo(60, 82, 65, 72)
    ctx.quadraticCurveTo(63, 85, 49, 91)
    ctx.fillStyle = '#879a72'
    ctx.fill()
  })
}

function lotusStem(ctx: CanvasRenderingContext2D, x: number, y: number, endX: number, endY: number) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.bezierCurveTo(x - 8, y + 13, endX - 2, endY - 18, endX, endY)
  ctx.strokeStyle = '#658765'
  ctx.lineWidth = 3.4
  ctx.stroke()
  ctx.strokeStyle = 'rgba(192,208,155,.64)'
  ctx.lineWidth = 1.1
  ctx.stroke()
}

export function createLotusSprite() {
  return sprite(150, 150, ctx => {
    ctx.translate(75, 105)
    lotusStem(ctx, 0, -2, -3, 43)
    const petal = (angle: number, length: number, width: number, bend: number, front: boolean) => {
      ctx.save()
      ctx.rotate(angle)
      const gradient = ctx.createLinearGradient(bend - width * .4, -length, width * .6, 0)
      gradient.addColorStop(0, front ? '#d887ac' : '#c788ab')
      gradient.addColorStop(.37, front ? '#f7e1e6' : '#ebbbd0')
      gradient.addColorStop(.69, front ? '#f3d6e0' : '#efd0dd')
      gradient.addColorStop(1, '#ad7292')
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.bezierCurveTo(-width * .88, -length * .23, -width + bend * .4, -length * .6, bend, -length)
      ctx.bezierCurveTo(width * .58 + bend, -length * .77, width * 1.08, -length * .3, 0, 0)
      ctx.fillStyle = gradient
      ctx.fill()
      ctx.strokeStyle = 'rgba(149,80,119,.48)'
      ctx.lineWidth = .72
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(-width * .16, -length * .23)
      ctx.quadraticCurveTo(-width * .46, -length * .5, bend * .85, -length * .94)
      ctx.strokeStyle = 'rgba(255,245,242,.68)'
      ctx.stroke()
      ctx.restore()
    }
    for (const [angle, length, width, bend] of [
      [-1.43, 56, 22, -6], [1.43, 58, 23, 4], [-.89, 66, 20, -5], [.84, 68, 21, 4],
      [-.43, 76, 20, -4], [.32, 82, 16, 5], [-.1, 75, 15, 3]
    ] as const) petal(angle, length, width, bend, false)
    for (const [angle, length, width, bend] of [
      [-1.36, 52, 22, -6], [1.34, 54, 20, 5], [-.72, 60, 19, -2], [.67, 56, 20, 8]
    ] as const) petal(angle, length, width, bend, true)

    // The lotus receptacle and surrounding stamens sit inside the front petals.
    ctx.fillStyle = '#bca267'
    ctx.beginPath()
    ctx.moveTo(-12, -23)
    ctx.quadraticCurveTo(-9, -10, -3, -8)
    ctx.quadraticCurveTo(8, -8, 12, -23)
    ctx.fill()
    ctx.fillStyle = '#e3c77e'
    ctx.beginPath()
    ctx.ellipse(0, -23, 12, 5, -.08, 0, TAU)
    ctx.fill()
    ctx.fillStyle = '#9e905e'
    for (const [x, y] of [[-6, -24], [0, -25], [6, -24], [-3, -21], [3, -21]] as const) {
      ctx.beginPath()
      ctx.ellipse(x, y, 1.25, .67, 0, 0, TAU)
      ctx.fill()
    }
    ctx.strokeStyle = '#c6a566'
    ctx.lineWidth = 1.5
    for (let i = 0; i < 9; i++) {
      const x = -13 + i * 3.2, spread = x * .3
      ctx.beginPath()
      ctx.moveTo(x, -10)
      ctx.quadraticCurveTo(x + spread, -15, x + spread, -18 + Math.sin(i * 2.6) * 2)
      ctx.stroke()
    }
    for (const [angle, length, width, bend] of [
      [-1.45, 39, 17, -4], [1.56, 42, 18, 4], [-1.16, 29, 15, -6], [.94, 28, 16, 4], [-.46, 19, 14, 1]
    ] as const) petal(angle, length, width, bend, true)
  })
}

export function createPavilionSprite() {
  return sprite(360, 240, ctx => {
    ctx.strokeStyle = '#6f8174'; ctx.lineWidth = 3
    for (const x of [88, 148, 212, 272]) { ctx.beginPath(); ctx.moveTo(x, 108); ctx.lineTo(x, 204); ctx.stroke() }
    ctx.fillStyle = '#71877b'
    ctx.beginPath(); ctx.moveTo(20, 114); ctx.quadraticCurveTo(98, 118, 180, 54); ctx.quadraticCurveTo(263, 118, 340, 114); ctx.quadraticCurveTo(299, 141, 265, 132); ctx.lineTo(95, 132); ctx.quadraticCurveTo(61, 141, 20, 114); ctx.fill()
    ctx.fillStyle = '#91a299'; ctx.beginPath(); ctx.moveTo(88, 72); ctx.quadraticCurveTo(139, 66, 180, 16); ctx.quadraticCurveTo(222, 66, 272, 72); ctx.quadraticCurveTo(230, 89, 180, 75); ctx.quadraticCurveTo(130, 89, 88, 72); ctx.fill()
    ctx.beginPath(); ctx.moveTo(180, 16); ctx.lineTo(180, 6); ctx.stroke()
    ctx.lineWidth = 1; ctx.strokeStyle = '#c5cbb4'
    for (let i = 0; i < 13; i++) { const x = 72 + i * 18; ctx.beginPath(); ctx.moveTo(180, 58); ctx.quadraticCurveTo(x, 114, x, 130); ctx.stroke() }
    ctx.strokeStyle = '#7e8974'; ctx.lineWidth = 2; ctx.strokeRect(78, 179, 204, 23)
    for (let x = 90; x < 280; x += 16) { ctx.beginPath(); ctx.moveTo(x, 180); ctx.lineTo(x, 201); ctx.stroke() }
    ctx.fillStyle = '#84917c'; ctx.fillRect(62, 205, 236, 6); ctx.fillRect(52, 216, 256, 5)
  })
}

export function createEgretSprite(){
  return sprite(220,260,ctx=>{
    ctx.translate(90,170);ctx.lineCap='round';ctx.lineJoin='round'
    // Long dark tarsi, visible hocks and three fine toes touching the water.
    ctx.strokeStyle='#64766b';ctx.lineWidth=2
    ctx.beginPath();ctx.moveTo(-1,13);ctx.lineTo(-5,37);ctx.lineTo(-4,64);ctx.moveTo(13,11);ctx.lineTo(20,35);ctx.lineTo(12,65);ctx.stroke()
    ctx.lineWidth=1.05;ctx.beginPath();ctx.moveTo(-4,64);ctx.lineTo(-13,68);ctx.moveTo(-4,64);ctx.lineTo(7,67);ctx.moveTo(-4,64);ctx.lineTo(-1,70);ctx.moveTo(12,65);ctx.lineTo(23,68);ctx.moveTo(12,65);ctx.lineTo(6,69);ctx.moveTo(12,65);ctx.lineTo(15,71);ctx.stroke()
    const feather=ctx.createLinearGradient(-18,-14,17,18)
    feather.addColorStop(0,'#fffff7');feather.addColorStop(.5,'#f3f7f0');feather.addColorStop(1,'#bccfc7')
    ctx.fillStyle=feather;ctx.strokeStyle='rgba(129,157,145,.55)';ctx.lineWidth=.7
    ctx.beginPath();ctx.moveTo(-32,4);ctx.bezierCurveTo(-21,-15,4,-18,21,-7);ctx.bezierCurveTo(36,8,15,23,-10,15);ctx.quadraticCurveTo(-28,17,-43,16);ctx.lineTo(-29,7);ctx.fill();ctx.stroke()
    ctx.beginPath();ctx.moveTo(-28,0);ctx.bezierCurveTo(-8,-13,17,-7,16,6);ctx.quadraticCurveTo(2,19,-29,11);ctx.fill();ctx.stroke()
    ctx.strokeStyle='rgba(155,177,165,.55)';ctx.lineWidth=.55
    for(let i=0;i<8;i++){ctx.beginPath();ctx.moveTo(-24+i*2,3+i*.6);ctx.quadraticCurveTo(-4+i*2,6+i*.8,6+i*1.8,12+i*.14);ctx.stroke()}
    // A real S-neck tapers from the breast to a small, alert head.
    const neck=()=>{ctx.beginPath();ctx.moveTo(19,2);ctx.bezierCurveTo(39,-20,37,-39,24,-52);ctx.bezierCurveTo(5,-70,15,-97,33,-93)}
    neck();ctx.strokeStyle='#b7cac0';ctx.lineWidth=9;ctx.stroke()
    neck();ctx.strokeStyle='#f7faf2';ctx.lineWidth=7;ctx.stroke()
    ctx.strokeStyle='rgba(139,165,150,.55)';ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(18,-6);ctx.bezierCurveTo(32,-28,30,-39,23,-48);ctx.stroke()
    ctx.fillStyle='#f8fbf4';ctx.beginPath();ctx.ellipse(36,-93,9,5.7,.08,0,Math.PI*2);ctx.fill()
    ctx.strokeStyle='#edf5ea';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(29,-96);ctx.quadraticCurveTo(20,-101,16,-99);ctx.moveTo(31,-97);ctx.quadraticCurveTo(23,-104,19,-103);ctx.stroke()
    const bill=ctx.createLinearGradient(42,-95,72,-91);bill.addColorStop(0,'#b6ad72');bill.addColorStop(.65,'#c9b477');bill.addColorStop(1,'#61776b')
    ctx.fillStyle=bill;ctx.beginPath();ctx.moveTo(42,-96);ctx.lineTo(75,-90);ctx.lineTo(43,-90);ctx.closePath();ctx.fill()
    ctx.strokeStyle='rgba(95,114,82,.65)';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(43,-93);ctx.lineTo(72,-90.5);ctx.stroke()
    ctx.fillStyle='#a3ad76';ctx.beginPath();ctx.ellipse(41,-95,3,2,0,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#364e45';ctx.beginPath();ctx.arc(39,-95,1.4,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f9fff7';ctx.beginPath();ctx.arc(39.4,-95.4,.4,0,Math.PI*2);ctx.fill()
    // Fine scapular plumes, not heavy parallel stripes.
    ctx.strokeStyle='rgba(247,252,241,.9)';ctx.lineWidth=.55
    for(let i=0;i<5;i++){ctx.beginPath();ctx.moveTo(-8,-6+i);ctx.bezierCurveTo(-20,1+i*2,-27,15+i,-40,20+i*.5);ctx.stroke()}
  })
}

export function drawEgret(ctx:CanvasRenderingContext2D,bird:HTMLCanvasElement,x:number,y:number,scale:number,time:number,visibility=1){
  if (visibility <= 0) return
  ctx.save();ctx.translate(x,y+70*scale);ctx.scale(scale,-scale*.34);ctx.globalAlpha=.08*visibility;ctx.drawImage(bird,-90,-240);ctx.restore()
  ctx.save();ctx.translate(x,y+70*scale);ctx.rotate(Math.sin(time*.00032)*.004);ctx.scale(scale,scale);ctx.globalAlpha=.73*visibility;ctx.drawImage(bird,-90,-240);ctx.restore()
  ctx.save();ctx.strokeStyle='rgba(104,148,135,.2)';ctx.globalAlpha=visibility;ctx.lineWidth=.7
  for(let i=0;i<2;i++){ctx.beginPath();ctx.ellipse(x+2*scale,y+71*scale,(26+i*12+Math.sin(time*.0006+i)*2)*scale,(4+i*3)*scale,0,0,Math.PI*2);ctx.stroke()}
  ctx.restore()
}
