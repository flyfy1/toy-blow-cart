// Blow on It: the set view, baked once per size. A dim room lit by the television: faded wallpaper, a wood-veneer
// cabinet, a 14-inch set with a lace cover, and a generic 8-bit console of yellowed plastic with its controller.
// No logos and no brand names anywhere; the console is like the ten clones everyone's cousin had and none in
// particular. The screen is left dark: the tube draws it every frame.
import { CAB_EDGE, CAB_TOP, CAN_FILTER, CON, LAMP, POWER, RESET, SCREEN, SLOT, TV, type View, clamp, ctx2d, hex, makeCanvas, mix, rng, rrect, smooth, valueNoise } from './geom'
import { glassPath } from './screen'

type RGB = [number, number, number]
const OFF_WHITE = hex('#E6DFCB')
const YELLOWED = hex('#D9C98F')

/**
 * Per-pixel material: every pixel already drawn on `c` (its alpha kept) gets the colour `f` gives for its design
 * position and the red / green / blue weights of the mask colour drawn there (three regions in one pass).
 */
export function materialize(c: HTMLCanvasElement, x0: number, y0: number, R: number, f: (x: number, y: number, w: RGB, n: number) => RGB) {
  const g = ctx2d(c)
  const im = g.getImageData(0, 0, c.width, c.height)
  const d = im.data
  const W = c.width
  const rnd = rng(77)
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]
    if (!a) continue
    // the mask was drawn premultiplied by coverage; undo it to get the region weights
    const k = 255 / a
    const w: RGB = [(d[i] * k) / 255, (d[i + 1] * k) / 255, (d[i + 2] * k) / 255]
    const p = i / 4
    const col = f(x0 + (p % W) / R, y0 + Math.floor(p / W) / R, w, rnd() - 0.5)
    d[i] = clamp(col[0], 0, 255)
    d[i + 1] = clamp(col[1], 0, 255)
    d[i + 2] = clamp(col[2], 0, 255)
  }
  g.putImageData(im, 0, 0)
}

/** grain over a whole baked canvas: matt surfaces, never flat colour */
function grain(c: HTMLCanvasElement, amt: number, seed: number) {
  const g = ctx2d(c)
  const im = g.getImageData(0, 0, c.width, c.height)
  const d = im.data
  const r = rng(seed)
  for (let i = 0; i < d.length; i += 4) {
    const v = (r() - 0.5) * amt
    d[i] += v
    d[i + 1] += v
    d[i + 2] += v
  }
  g.putImageData(im, 0, 0)
}

/** the yellowed plastic: off-white gone uneven yellow; `y` 0 is as new, 1 is #D9C98F (a little past it in blotches) */
const plastic = (y: number, shade: number, n: number): RGB => {
  const c = mix(OFF_WHITE, YELLOWED, y)
  // shade keeps the warmth (a shadowed face of yellowed ABS goes khaki, not grey)
  return [c[0] * Math.min(1.02, shade * 1.03) + n * 7, c[1] * shade + n * 7, c[2] * Math.pow(shade, 1.35) + n * 6]
}

// ---------------------------------------------------------------- console
/** the top face outline (a trapezoid seen from a little above, rounded) */
function topFace(g: CanvasRenderingContext2D) {
  const { x0, x1, back, edge, inset } = CON
  const r = 7
  g.beginPath()
  g.moveTo(x0 + inset + r, back)
  g.lineTo(x1 - inset - r, back)
  g.quadraticCurveTo(x1 - inset, back, x1 - inset + 1.2, back + r * 0.8)
  g.lineTo(x1, edge - 2)
  g.quadraticCurveTo(x1, edge, x1 - 2, edge)
  g.lineTo(x0 + 2, edge)
  g.quadraticCurveTo(x0, edge, x0, edge - 2)
  g.lineTo(x0 + inset - 1.2, back + r * 0.8)
  g.quadraticCurveTo(x0 + inset, back, x0 + inset + r, back)
  g.closePath()
}
function frontFace(g: CanvasRenderingContext2D) {
  const { x0, x1, edge, bottom } = CON
  const r = 7
  g.beginPath()
  g.moveTo(x0, edge - 0.5)
  g.lineTo(x1, edge - 0.5)
  g.lineTo(x1, bottom - r)
  g.quadraticCurveTo(x1, bottom, x1 - r, bottom)
  g.lineTo(x0 + r, bottom)
  g.quadraticCurveTo(x0, bottom, x0, bottom - r)
  g.closePath()
}
/** where a sticker once was: a cleaner rectangle on the top face, back right */
const STICKER = { x0: 222, x1: 278, y0: 435, y1: 449 }
const stickerPath = (g: CanvasRenderingContext2D) => {
  // on the top face, so its sides lean with the face
  const k = (y: number) => (y - CON.back) * 0.14
  g.beginPath()
  g.moveTo(STICKER.x0 - k(STICKER.y0), STICKER.y0)
  g.lineTo(STICKER.x1 + k(STICKER.y0), STICKER.y0)
  g.lineTo(STICKER.x1 + k(STICKER.y1), STICKER.y1)
  g.lineTo(STICKER.x0 - k(STICKER.y1), STICKER.y1)
  g.closePath()
}

/** tiny moulded marks under a switch: lettering too small to read */
function moulded(g: CanvasRenderingContext2D, x: number, y: number, n: number, R: () => number) {
  for (let i = 0; i < n; i++) {
    const w = 0.9 + R() * 1.4
    g.fillStyle = 'rgba(70,58,30,0.42)'
    g.fillRect(x + i * 2.7, y, w, 1.5)
    g.fillStyle = 'rgba(255,250,232,0.35)'
    g.fillRect(x + i * 2.7, y + 1.5, w, 0.5)
  }
}

export function bakeConsole(R: number): { c: HTMLCanvasElement; x0: number; y0: number } {
  const X0 = 70
  const Y0 = 418
  const c = makeCanvas(250 * R, 122 * R)
  const g = ctx2d(c)
  g.setTransform(R, 0, 0, R, -X0 * R, -Y0 * R)
  // the material mask: top face red, front face green, the sticker's rectangle blue
  g.fillStyle = '#FF0000'
  topFace(g)
  g.fill()
  g.fillStyle = '#00FF00'
  frontFace(g)
  g.fill()
  g.save()
  topFace(g)
  g.clip()
  g.fillStyle = '#0000FF'
  stickerPath(g)
  g.fill()
  g.restore()
  const n1 = valueNoise(11)
  const n2 = valueNoise(12)
  materialize(c, X0, Y0, R, (x, y, w, n) => {
    // blotches: low-frequency noise pushed toward its ends, so the yellowing comes in patches with soft edges
    const big = smooth(0.25, 0.75, n1(x / 30, y / 16))
    const fine = n2(x / 7, y / 6)
    const s = w[0] + w[1] + w[2] || 1
    // the top face took the sun: most yellow, more at the back; blotchy
    const back = 1 - clamp((y - CON.back) / (CON.edge - CON.back), 0, 1)
    const yT = 0.55 + 0.75 * big + 0.16 * (fine - 0.5) + 0.2 * back
    // the front face less; the sticker's rectangle hardly at all
    const yF = 0.2 + 0.55 * big + 0.12 * (fine - 0.5)
    const yS = 0.06 + 0.1 * fine
    const yy = (w[0] * yT + w[1] * yF + w[2] * yS) / s
    const shT = 1.0 - 0.05 * (1 - back)
    const shF = 0.84 - 0.1 * clamp((y - CON.edge) / (CON.bottom - CON.edge), 0, 1)
    const sh = (w[0] * shT + w[1] * shF + w[2] * shT) / s
    return plastic(Math.min(1.4, yy), sh, n)
  })
  const Rn = rng(31)
  // adhesive left round the sticker's edge
  g.save()
  topFace(g)
  g.clip()
  g.strokeStyle = 'rgba(120,104,64,0.13)'
  g.lineWidth = 0.5
  stickerPath(g)
  g.stroke()
  for (let i = 0; i < 18; i++) {
    g.fillStyle = `rgba(110,96,60,${0.08 + Rn() * 0.1})`
    const t = Rn()
    const side = Rn() < 0.5
    const x = side ? STICKER.x0 + t * (STICKER.x1 - STICKER.x0) : Rn() < 0.5 ? STICKER.x0 - 1 : STICKER.x1 - 1
    const y = side ? (Rn() < 0.5 ? STICKER.y0 : STICKER.y1) - 0.6 : STICKER.y0 + t * (STICKER.y1 - STICKER.y0)
    g.fillRect(x, y, 0.8 + Rn() * 2.2, 0.6 + Rn() * 0.8)
  }
  g.restore()
  // the top face: soft darkening at its ends (it curves away)
  const tf = g.createLinearGradient(CON.x0, 0, CON.x1, 0)
  tf.addColorStop(0, 'rgba(40,30,10,0.22)')
  tf.addColorStop(0.08, 'rgba(40,30,10,0)')
  tf.addColorStop(0.92, 'rgba(40,30,10,0)')
  tf.addColorStop(1, 'rgba(40,30,10,0.26)')
  g.fillStyle = tf
  g.fillRect(CON.x0, CON.back, CON.x1 - CON.x0, CON.edge - CON.back)
  // back edge: a thin shadow line where the face turns down behind
  g.fillStyle = 'rgba(60,46,20,0.35)'
  g.fillRect(CON.x0 + CON.inset + 5, CON.back, CON.x1 - CON.x0 - 2 * CON.inset - 10, 0.8)

  // vents moulded into the top face, back left: parallel slits that lean with the face
  for (let i = 0; i < 9; i++) {
    const x = 104 + i * 4.4
    g.strokeStyle = 'rgba(28,22,12,0.82)'
    g.lineWidth = 1.7
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(x, 434.5)
    g.lineTo(x - 1.6, 443.5)
    g.stroke()
    g.strokeStyle = 'rgba(255,250,232,0.4)'
    g.lineWidth = 0.6
    g.beginPath()
    g.moveTo(x + 1.15, 435.2)
    g.lineTo(x - 0.45, 444.2)
    g.stroke()
  }
  // the charcoal plate round the slot (a generic clone's, no famous console's red)
  g.beginPath()
  g.moveTo(141, 440)
  g.lineTo(249, 440)
  g.lineTo(254, 467)
  g.lineTo(136, 467)
  g.closePath()
  const rp = g.createLinearGradient(0, 440, 0, 467)
  rp.addColorStop(0, '#2E2C2B')
  rp.addColorStop(1, '#3A3836')
  g.fillStyle = rp
  g.fill()
  g.strokeStyle = 'rgba(10,9,8,0.6)'
  g.lineWidth = 0.8
  g.stroke()
  g.strokeStyle = 'rgba(235,230,220,0.16)'
  g.lineWidth = 0.6
  g.beginPath()
  g.moveTo(136.6, 466.4)
  g.lineTo(253.4, 466.4)
  g.stroke()
  // the slot
  rrect(g, SLOT.x - SLOT.w / 2, SLOT.y - 5, SLOT.w, 10, 2)
  g.fillStyle = '#0D0A09'
  g.fill()
  g.fillStyle = 'rgba(235,230,220,0.14)'
  g.fillRect(SLOT.x - SLOT.w / 2 + 2, SLOT.y + 4.4, SLOT.w - 4, 0.7)
  // fine scratches near the slot
  for (let i = 0; i < 30; i++) {
    const x = 128 + Rn() * 136
    const y = 436 + Rn() * 40
    if (x > 136 && x < 254 && y > 440 && y < 467) continue
    const a = (Rn() - 0.5) * 0.9
    const L = 3 + Rn() * 11
    g.strokeStyle = Rn() < 0.6 ? 'rgba(255,252,240,0.4)' : 'rgba(90,70,30,0.25)'
    g.lineWidth = 0.35 + Rn() * 0.3
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L)
    g.stroke()
  }
  // power switch track (the slider is drawn live) and its lettering
  rrect(g, POWER.x - 16, POWER.y - 6, 32, 12, 3)
  g.fillStyle = '#2C2A28'
  g.fill()
  g.strokeStyle = 'rgba(255,250,232,0.35)'
  g.lineWidth = 0.6
  g.stroke()
  moulded(g, POWER.x - 9, POWER.y + 9, 6, Rn)
  // reset button
  rrect(g, RESET.x - 9, RESET.y - 7, 18, 14, 2.5)
  g.fillStyle = 'rgba(30,24,14,0.5)'
  g.fill()
  rrect(g, RESET.x - 8, RESET.y - 7.5, 16, 12.5, 2.2)
  const rb = g.createLinearGradient(0, RESET.y - 7, 0, RESET.y + 5)
  rb.addColorStop(0, '#5A5855')
  rb.addColorStop(1, '#3E3C3A')
  g.fillStyle = rb
  g.fill()
  moulded(g, RESET.x - 7, RESET.y + 9, 5, Rn)
  // the front top edge: the one soft highlight
  g.save()
  frontFace(g)
  topFace(g)
  g.clip()
  g.strokeStyle = 'rgba(255,252,238,0.16)'
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(CON.x0 + 4, CON.edge)
  g.lineTo(CON.x1 - 4, CON.edge)
  g.stroke()
  g.strokeStyle = 'rgba(255,252,240,0.5)'
  g.lineWidth = 1.3
  g.beginPath()
  g.moveTo(CON.x0 + 5, CON.edge + 0.2)
  g.lineTo(CON.x1 - 5, CON.edge + 0.2)
  g.stroke()
  g.restore()
  // front face: a moulded groove, the vents, the controller ports
  g.save()
  frontFace(g)
  g.clip()
  g.fillStyle = 'rgba(60,48,24,0.38)'
  g.fillRect(CON.x0, 487, CON.x1 - CON.x0, 1)
  g.fillStyle = 'rgba(255,250,232,0.24)'
  g.fillRect(CON.x0, 488, CON.x1 - CON.x0, 0.7)
  for (let i = 0; i < 5; i++) {
    const y = 494 + i * 5
    rrect(g, 236, y, 58, 2.4, 1.2)
    g.fillStyle = 'rgba(24,18,10,0.82)'
    g.fill()
    g.fillStyle = 'rgba(255,248,226,0.24)'
    g.fillRect(237, y + 2.6, 56, 0.7)
  }
  for (const px of [130, 160]) {
    rrect(g, px, 495, 22, 13, 3.5)
    g.fillStyle = 'rgba(255,250,232,0.22)'
    g.fill()
    rrect(g, px, 494.4, 22, 12.4, 3.5)
    g.fillStyle = '#2A2521'
    g.fill()
    rrect(g, px + 4, 498, 14, 5.5, 1.5)
    g.fillStyle = '#100D0B'
    g.fill()
  }
  // the bottom: in its own shadow
  const fb = g.createLinearGradient(0, CON.bottom - 9, 0, CON.bottom)
  fb.addColorStop(0, 'rgba(30,20,8,0)')
  fb.addColorStop(1, 'rgba(30,20,8,0.32)')
  g.fillStyle = fb
  g.fillRect(CON.x0, CON.bottom - 9, CON.x1 - CON.x0, 9)
  g.restore()
  // the lamp's socket (the lamp itself is live)
  g.beginPath()
  g.arc(LAMP.x, LAMP.y, 3.3, 0, Math.PI * 2)
  g.fillStyle = 'rgba(30,22,12,0.55)'
  g.fill()
  moulded(g, LAMP.x - 4, LAMP.y + 6, 3, Rn)
  // grime in the corners of the top face and round the red panel
  g.save()
  topFace(g)
  g.clip()
  for (let i = 0; i < 90; i++) {
    const t = Rn()
    const x = t < 0.5 ? 136 + Rn() * 118 : CON.x0 + 10 + Rn() * 200
    const y = t < 0.5 ? (Rn() < 0.5 ? 439 + Rn() * 2 : 466 + Rn() * 2) : CON.back + 1 + Rn() * 3
    g.fillStyle = `rgba(90,74,44,${0.1 + Rn() * 0.16})`
    g.fillRect(x, y, 0.6 + Rn() * 1.6, 0.5 + Rn() * 0.8)
  }
  g.restore()
  return { c, x0: X0, y0: Y0 }
}

// ---------------------------------------------------------------- the room
function wall(g: CanvasRenderingContext2D, L: number, Rt: number, T: number) {
  g.fillStyle = '#1E1A1B'
  g.fillRect(L, T, Rt - L, CAB_TOP - T + 2)
  // faded wallpaper: broad stripes and a small lozenge between them
  for (let x = Math.floor(L / 28) * 28; x < Rt; x += 28) {
    g.fillStyle = 'rgba(255,236,206,0.035)'
    g.fillRect(x + 4, T, 9, CAB_TOP - T)
    g.fillStyle = 'rgba(255,236,206,0.018)'
    g.fillRect(x + 15, T, 1.2, CAB_TOP - T)
    for (let y = Math.floor(T / 34) * 34 + ((x / 28) % 2 ? 17 : 0); y < CAB_TOP; y += 34) {
      g.fillStyle = 'rgba(255,230,196,0.045)'
      g.beginPath()
      g.moveTo(x + 22, y - 4)
      g.lineTo(x + 25.5, y)
      g.lineTo(x + 22, y + 4)
      g.lineTo(x + 18.5, y)
      g.closePath()
      g.fill()
    }
  }
  // the paper has faded in sheets: wide soft bands
  const n = valueNoise(3)
  for (let x = Math.floor(L / 12) * 12; x < Rt; x += 12) {
    g.fillStyle = `rgba(0,0,0,${n(x / 140, 0.5) * 0.12})`
    g.fillRect(x, T, 12, CAB_TOP - T)
  }
  // skirting shadow where the wall meets the cabinet
  const sk = g.createLinearGradient(0, CAB_TOP - 26, 0, CAB_TOP)
  sk.addColorStop(0, 'rgba(0,0,0,0)')
  sk.addColorStop(1, 'rgba(0,0,0,0.4)')
  g.fillStyle = sk
  g.fillRect(L, CAB_TOP - 26, Rt - L, 26)
}

function cabinet(g: CanvasRenderingContext2D, L: number, Rt: number, B: number) {
  // the top: wood veneer, grain running across
  g.fillStyle = '#7A5A3C'
  g.fillRect(L, CAB_TOP, Rt - L, CAB_EDGE - CAB_TOP)
  const R = rng(21)
  const nz = valueNoise(22)
  for (let i = 0; i < 150; i++) {
    const y0 = CAB_TOP + R() * (CAB_EDGE - CAB_TOP)
    const dark = R() < 0.62
    g.strokeStyle = dark ? `rgba(48,28,12,${0.08 + R() * 0.16})` : `rgba(255,214,160,${0.04 + R() * 0.07})`
    g.lineWidth = 0.4 + R() * 1.6
    g.beginPath()
    const ph = R() * 10
    const amp = 0.6 + R() * 2.2
    for (let x = L; x <= Rt; x += 8) {
      const y = y0 + Math.sin(x / (60 + 40 * nz(i, 0.3)) + ph) * amp + (nz(x / 90, i) - 0.5) * 3
      if (x === L) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
  }
  // the top is further away at the back: a little darker there
  const tg = g.createLinearGradient(0, CAB_TOP, 0, CAB_EDGE)
  tg.addColorStop(0, 'rgba(20,10,4,0.35)')
  tg.addColorStop(1, 'rgba(20,10,4,0)')
  g.fillStyle = tg
  g.fillRect(L, CAB_TOP, Rt - L, CAB_EDGE - CAB_TOP)
  // the front edge: a rounded lip
  g.fillStyle = '#8E6B48'
  g.fillRect(L, CAB_EDGE, Rt - L, 7)
  g.fillStyle = 'rgba(255,226,180,0.28)'
  g.fillRect(L, CAB_EDGE + 0.5, Rt - L, 1)
  // the front: darker veneer, a drawer and two doors
  g.fillStyle = '#4C3423'
  g.fillRect(L, CAB_EDGE + 7, Rt - L, B - CAB_EDGE)
  for (let i = 0; i < 80; i++) {
    const x0 = L + R() * (Rt - L)
    g.strokeStyle = `rgba(20,10,4,${0.08 + R() * 0.14})`
    g.lineWidth = 0.5 + R()
    g.beginPath()
    g.moveTo(x0, CAB_EDGE + 8)
    g.bezierCurveTo(x0 + (R() - 0.5) * 8, CAB_EDGE + 100, x0 + (R() - 0.5) * 8, B - 100, x0 + (R() - 0.5) * 6, B)
    g.stroke()
  }
  const gap = (x0: number, y0: number, x1: number, y1: number) => {
    g.fillStyle = 'rgba(10,5,2,0.8)'
    g.fillRect(x0, y0, x1 - x0, y1 - y0)
  }
  gap(L, 690, Rt, 692.5)
  for (let x = 195 - 1200; x < Rt; x += 390) {
    if (x + 390 < L) continue
    gap(x - 1, 692, x + 1.5, B)
    gap(x + 194, 615, x + 196.5, 690)
  }
  for (let x = 195 - 1170; x < Rt; x += 195) {
    if (x < L - 20) continue
    // drawer pulls: small round knobs, brass gone dull
    for (const [kx, ky] of [[x - 22, 652], [x + 22, 740]] as [number, number][]) {
      g.beginPath()
      g.arc(kx, ky, 4.2, 0, Math.PI * 2)
      g.fillStyle = '#6A5634'
      g.fill()
      g.beginPath()
      g.arc(kx - 1.2, ky - 1.3, 1.6, 0, Math.PI * 2)
      g.fillStyle = 'rgba(255,230,170,0.3)'
      g.fill()
    }
  }
}

function softShadow(g: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, a: number) {
  g.save()
  g.translate(cx, cy)
  g.scale(1, ry / rx)
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx)
  gr.addColorStop(0, `rgba(10,5,2,${a})`)
  gr.addColorStop(0.6, `rgba(10,5,2,${a * 0.6})`)
  gr.addColorStop(1, 'rgba(10,5,2,0)')
  g.fillStyle = gr
  g.fillRect(-rx, -rx, rx * 2, rx * 2)
  g.restore()
}

function television(g: CanvasRenderingContext2D) {
  const R = rng(51)
  // the top face of the set, seen from a little above
  g.beginPath()
  g.moveTo(TV.x0 + 12, TV.y0 - 9)
  g.lineTo(TV.x1 - 12, TV.y0 - 9)
  g.lineTo(TV.x1 - 2, TV.y0 + 2)
  g.lineTo(TV.x0 + 2, TV.y0 + 2)
  g.closePath()
  g.fillStyle = '#38363A'
  g.fill()
  // the body
  rrect(g, TV.x0, TV.y0, TV.x1 - TV.x0, TV.y1 - TV.y0, 14)
  g.fillStyle = '#2B2A2C'
  g.fill()
  // lighter along its top edge
  const tg = g.createLinearGradient(0, TV.y0, 0, TV.y0 + 30)
  tg.addColorStop(0, 'rgba(255,255,255,0.13)')
  tg.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = tg
  rrect(g, TV.x0, TV.y0, TV.x1 - TV.x0, 30, 14)
  g.fill()
  // its sides turn away
  const sg = g.createLinearGradient(TV.x0, 0, TV.x1, 0)
  sg.addColorStop(0, 'rgba(255,255,255,0.05)')
  sg.addColorStop(0.04, 'rgba(255,255,255,0)')
  sg.addColorStop(0.97, 'rgba(0,0,0,0)')
  sg.addColorStop(1, 'rgba(0,0,0,0.3)')
  g.fillStyle = sg
  rrect(g, TV.x0, TV.y0, TV.x1 - TV.x0, TV.y1 - TV.y0, 14)
  g.fill()
  g.fillStyle = 'rgba(0,0,0,0.35)'
  g.fillRect(TV.x0 + 10, TV.y1 - 2, TV.x1 - TV.x0 - 20, 2)
  // the bezel round the screen, recessed
  rrect(g, SCREEN.x0 - 11, SCREEN.y0 - 11, SCREEN.x1 - SCREEN.x0 + 22, SCREEN.y1 - SCREEN.y0 + 22, 22)
  g.fillStyle = '#211F22'
  g.fill()
  const bz = g.createLinearGradient(0, SCREEN.y0 - 11, 0, SCREEN.y1 + 11)
  bz.addColorStop(0, 'rgba(0,0,0,0.45)')
  bz.addColorStop(0.15, 'rgba(0,0,0,0)')
  bz.addColorStop(0.9, 'rgba(255,255,255,0)')
  bz.addColorStop(1, 'rgba(255,255,255,0.06)')
  g.fillStyle = bz
  g.fill()
  // the glass's dark edge
  glassPath(g, SCREEN, -3)
  g.fillStyle = '#0B0B0D'
  g.fill()
  // under the screen: a thin moulded line, then a recessed strip of channel buttons
  g.fillStyle = 'rgba(0,0,0,0.5)'
  g.fillRect(SCREEN.x0 - 4, SCREEN.y1 + 22, SCREEN.x1 - SCREEN.x0 + 8, 1)
  g.fillStyle = 'rgba(255,255,255,0.06)'
  g.fillRect(SCREEN.x0 - 4, SCREEN.y1 + 23, SCREEN.x1 - SCREEN.x0 + 8, 0.7)
  rrect(g, SCREEN.x0 + 2, 336, 150, 20, 3)
  g.fillStyle = '#1C1B1D'
  g.fill()
  g.strokeStyle = 'rgba(255,255,255,0.07)'
  g.lineWidth = 0.7
  g.stroke()
  for (let k = 0; k < 8; k++) {
    const x = SCREEN.x0 + 8 + k * 17.5
    rrect(g, x, 340, 13, 12, 1.5)
    g.fillStyle = k === 2 ? '#3A383C' : '#2E2D30'
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.1)'
    g.fillRect(x + 1, 340.5, 11, 0.7)
    g.fillStyle = 'rgba(255,255,255,0.14)'
    g.fillRect(x + 5.5, 358.5, 2, 1.2)
  }
  // a little slide for the volume, and a dark earphone socket
  rrect(g, SCREEN.x0 + 166, 344, 50, 4, 2)
  g.fillStyle = '#121113'
  g.fill()
  rrect(g, SCREEN.x0 + 180, 341, 8, 10, 1.5)
  g.fillStyle = '#3A383C'
  g.fill()
  g.beginPath()
  g.arc(SCREEN.x0 + 224, 346, 2.6, 0, Math.PI * 2)
  g.fillStyle = '#0C0B0D'
  g.fill()
  // the panel to the right: two knobs and a grille of thin slits
  rrect(g, 303, 116, 42, 250, 6)
  g.fillStyle = '#262427'
  g.fill()
  g.strokeStyle = 'rgba(0,0,0,0.5)'
  g.lineWidth = 0.8
  g.stroke()
  const knob = (cx: number, cy: number, r: number, ang: number) => {
    softShadowRound(g, cx + 1, cy + 2.5, r + 3, 0.5)
    g.beginPath()
    g.arc(cx, cy, r, 0, Math.PI * 2)
    const kg = g.createRadialGradient(cx - r * 0.4, cy - r * 0.5, 1, cx, cy, r)
    kg.addColorStop(0, '#3C3A3E')
    kg.addColorStop(1, '#171618')
    g.fillStyle = kg
    g.fill()
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2
      g.strokeStyle = k % 2 ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.08)'
      g.lineWidth = 0.7
      g.beginPath()
      g.moveTo(cx + Math.cos(a) * (r - 2.2), cy + Math.sin(a) * (r - 2.2))
      g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      g.stroke()
    }
    g.beginPath()
    g.arc(cx, cy, r * 0.62, 0, Math.PI * 2)
    g.fillStyle = '#242225'
    g.fill()
    g.strokeStyle = 'rgba(230,226,214,0.55)'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(cx + Math.cos(ang) * r * 0.2, cy + Math.sin(ang) * r * 0.2)
    g.lineTo(cx + Math.cos(ang) * r * 0.58, cy + Math.sin(ang) * r * 0.58)
    g.stroke()
    // tick marks round it, moulded
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * 0.75 + (k / 8) * Math.PI * 1.5
      g.fillStyle = 'rgba(255,255,255,0.12)'
      g.fillRect(cx + Math.cos(a) * (r + 3.5) - 0.4, cy + Math.sin(a) * (r + 3.5) - 0.4, 0.9, 0.9)
    }
  }
  knob(324, 152, 13, -2.2)
  knob(324, 198, 10.5, -0.6)
  for (let y = 236; y < 344; y += 5) {
    rrect(g, 310, y, 28, 2, 1)
    g.fillStyle = '#0E0D0F'
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.06)'
    g.fillRect(311, y + 2.2, 26, 0.6)
  }
  rrect(g, 312, 350, 24, 9, 2)
  g.fillStyle = '#343236'
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.08)'
  g.fillRect(313, 350.6, 22, 0.7)
  // dust on the top edge and fingerprints of grime: the set is old too
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(200,196,186,${0.04 + R() * 0.08})`
    g.fillRect(TV.x0 + 8 + R() * (TV.x1 - TV.x0 - 16), TV.y0 - 7 + R() * 9, 0.6 + R() * 1.4, 0.5 + R() * 0.8)
  }
}

function softShadowRound(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, a: number) {
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r)
  gr.addColorStop(0, `rgba(0,0,0,${a})`)
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(cx - r, cy - r, r * 2, r * 2)
}

/** the lace cover: off-white, over the top of the set and 28 px down its front, a scalloped edge with holes */
function bakeLace(R: number) {
  const X0 = 64
  const X1 = 326
  const Y0 = TV.y0 - 12
  const c = makeCanvas((X1 - X0) * R, 56 * R)
  const g = ctx2d(c)
  g.setTransform(R, 0, 0, R, -X0 * R, -Y0 * R)
  const lx0 = 76
  const lx1 = 314
  const bottom = TV.y0 + 24
  // the part on top of the set (foreshortened) and the part hanging down
  g.beginPath()
  g.moveTo(lx0 + 8, TV.y0 - 8)
  g.lineTo(lx1 - 8, TV.y0 - 8)
  g.lineTo(lx1, TV.y0 + 1)
  g.lineTo(lx1, bottom)
  const sc = 9.9
  for (let x = lx1; x > lx0 + 0.1; x -= sc) g.arc(x - sc / 2, bottom, sc / 2, 0, Math.PI, false)
  g.lineTo(lx0, TV.y0 + 1)
  g.closePath()
  g.fillStyle = '#F4F0E6'
  g.fill()
  // the fold over the front edge
  g.fillStyle = 'rgba(120,110,90,0.25)'
  g.fillRect(lx0, TV.y0 + 0.5, lx1 - lx0, 1.5)
  g.fillStyle = 'rgba(255,255,255,0.4)'
  g.fillRect(lx0, TV.y0 - 1, lx1 - lx0, 0.8)
  // holes: a row of eyelets, a band of small diamonds, and a flower every 40 px; the scallops each have one
  g.globalCompositeOperation = 'destination-out'
  const hole = (x: number, y: number, r: number) => {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  for (let x = lx1 - sc / 2; x > lx0; x -= sc) hole(x, bottom + 1.4, 1.5)
  for (let x = lx0 + 6; x < lx1 - 4; x += 5) hole(x, TV.y0 + 6, 0.9)
  for (let x = lx0 + 7.5; x < lx1 - 4; x += 5) hole(x, bottom - 4, 0.9)
  for (let x = lx0 + 18; x < lx1 - 10; x += 40) {
    const cy = TV.y0 + 13
    hole(x, cy, 1.4)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2
      g.beginPath()
      g.ellipse(x + Math.cos(a) * 4.2, cy + Math.sin(a) * 3.4, 1.8, 0.9, a, 0, Math.PI * 2)
      g.fill()
    }
  }
  for (let x = lx0 + 38; x < lx1 - 10; x += 40)
    for (const dy of [-4, 4]) {
      g.beginPath()
      g.moveTo(x, TV.y0 + 13 + dy - 1.6)
      g.lineTo(x + 1.6, TV.y0 + 13 + dy)
      g.lineTo(x, TV.y0 + 13 + dy + 1.6)
      g.lineTo(x - 1.6, TV.y0 + 13 + dy)
      g.closePath()
      g.fill()
    }
  // on top: a net of tiny holes, foreshortened
  for (let y = TV.y0 - 6; y < TV.y0 - 1; y += 2.2) for (let x = lx0 + 12 + (y % 2) * 1.5; x < lx1 - 12; x += 3.2) hole(x, y, 0.5)
  g.globalCompositeOperation = 'source-over'
  // a soft fold or two in the cloth
  g.globalCompositeOperation = 'source-atop'
  for (const fx of [128, 205, 262]) {
    const fg = g.createLinearGradient(fx - 6, 0, fx + 6, 0)
    fg.addColorStop(0, 'rgba(110,100,80,0)')
    fg.addColorStop(0.5, 'rgba(110,100,80,0.14)')
    fg.addColorStop(1, 'rgba(110,100,80,0)')
    g.fillStyle = fg
    g.fillRect(fx - 6, TV.y0, 12, 30)
  }
  // the bottom is closer to the screen: faintly lit from below
  const lg = g.createLinearGradient(0, TV.y0, 0, bottom + 6)
  lg.addColorStop(0, 'rgba(0,0,0,0.2)')
  lg.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = lg
  g.fillRect(lx0, TV.y0 - 10, lx1 - lx0, 40)
  g.globalCompositeOperation = 'source-over'
  return { c, x0: X0, y0: Y0 }
}

/** the controller at the left front: round direction pad, two round buttons, on a curled cable */
function controller(g: CanvasRenderingContext2D, R: number) {
  // the curled cable from the controller to the first port
  const A = [70, 552]
  const C1 = [70, 528]
  const C2 = [118, 532]
  const B = [141, 509]
  const pt = (t: number) => {
    const u = 1 - t
    return [u * u * u * A[0] + 3 * u * u * t * C1[0] + 3 * u * t * t * C2[0] + t * t * t * B[0], u * u * u * A[1] + 3 * u * u * t * C1[1] + 3 * u * t * t * C2[1] + t * t * t * B[1]]
  }
  softShadow(g, 104, 540, 44, 8, 0.4)
  const coil = (w: number, col: string, dx: number, dy: number) => {
    g.strokeStyle = col
    g.lineWidth = w
    g.lineJoin = 'round'
    g.beginPath()
    const n = 360
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = pt(t)
      const q = pt(Math.min(1, t + 0.01))
      let tx = q[0] - p[0]
      let ty = q[1] - p[1]
      const L = Math.hypot(tx, ty) || 1
      tx /= L
      ty /= L
      // loops: a circle travelling along the path; flat near the ends
      const k = smooth(0, 0.08, t) * smooth(1, 0.9, t)
      const ph = t * Math.PI * 2 * 15
      const x = p[0] + (-ty * Math.sin(ph) * 4.2 + tx * Math.cos(ph) * 2.6) * k + dx
      const y = p[1] + (tx * Math.sin(ph) * 4.2 + ty * Math.cos(ph) * 2.6) * k + dy
      if (!i) g.moveTo(x, y)
      else g.lineTo(x, y)
    }
    g.stroke()
  }
  coil(1.8, '#1E1C1A', 0, 0)
  coil(0.5, 'rgba(255,250,235,0.16)', -0.4, -0.5)
  // the plug in the port
  rrect(g, B[0] - 8, B[1] - 5, 16, 8, 2)
  g.fillStyle = '#26231F'
  g.fill()
  // the controller body, lying flat, seen from a little above
  softShadow(g, 62, 580, 48, 10, 0.55)
  const X0 = 14
  const Y0 = 546
  const c = makeCanvas(98 * R, 44 * R)
  const cg = ctx2d(c)
  cg.setTransform(R, 0, 0, R, -X0 * R, -Y0 * R)
  rrect(cg, 18, 552, 90, 32, 12)
  cg.fillStyle = '#FF0000'
  cg.fill()
  rrect(cg, 18, 570, 90, 14, 10)
  cg.fillStyle = '#00FF00'
  cg.fill()
  const n1 = valueNoise(14)
  materialize(c, X0, Y0, R, (x, y, w, n) => {
    const s = w[0] + w[1] || 1
    const yy = (w[0] * (0.55 + 0.5 * n1(x / 20, y / 12)) + w[1] * (0.3 + 0.4 * n1(x / 20, y / 12))) / s
    const sh = (w[0] * 1 + w[1] * 0.78) / s
    return plastic(yy, sh, n)
  })
  cg.setTransform(R, 0, 0, R, -X0 * R, -Y0 * R)
  // the dark face plate
  rrect(cg, 25, 556, 76, 17, 5)
  cg.fillStyle = '#34312E'
  cg.fill()
  cg.strokeStyle = 'rgba(255,250,232,0.3)'
  cg.lineWidth = 0.6
  cg.stroke()
  // round direction pad with a cross moulded in it
  cg.beginPath()
  cg.ellipse(39, 564, 8.4, 6.2, 0, 0, Math.PI * 2)
  cg.fillStyle = '#1C1A19'
  cg.fill()
  cg.fillStyle = 'rgba(255,255,255,0.1)'
  cg.fillRect(32.5, 563.2, 13, 1.6)
  cg.fillRect(38.2, 558.6, 1.6, 10.8)
  cg.beginPath()
  cg.ellipse(38, 562, 5, 2.4, 0, Math.PI, 0)
  cg.strokeStyle = 'rgba(255,255,255,0.12)'
  cg.lineWidth = 0.6
  cg.stroke()
  // two small pills between
  for (const x of [57, 66]) {
    rrect(cg, x - 3.2, 565, 6.4, 2.6, 1.3)
    cg.fillStyle = '#5A5754'
    cg.fill()
  }
  // two round buttons
  for (const [x, y] of [[82, 566], [93, 562]]) {
    cg.beginPath()
    cg.ellipse(x, y, 4.6, 3.8, 0, 0, Math.PI * 2)
    cg.fillStyle = '#7E1A20'
    cg.fill()
    cg.beginPath()
    cg.ellipse(x - 0.8, y - 1.2, 2.2, 1.2, 0, 0, Math.PI * 2)
    cg.fillStyle = 'rgba(255,200,190,0.35)'
    cg.fill()
  }
  // the top edge highlight
  cg.strokeStyle = 'rgba(255,252,240,0.4)'
  cg.lineWidth = 0.8
  cg.beginPath()
  cg.moveTo(28, 552.6)
  cg.lineTo(98, 552.6)
  cg.stroke()
  g.drawImage(c, X0, Y0, 98, 44)
}

/** The whole set view without the screen's picture, the cartridge, the switch's slider or the lamp. */
export function bakeSet(view: View, desktop: boolean): HTMLCanvasElement {
  const R = view.s * view.dpr
  const c = makeCanvas(view.w * view.dpr, view.h * view.dpr)
  const g = ctx2d(c)
  g.setTransform(R, 0, 0, R, view.ox * view.dpr, view.oy * view.dpr)
  const L = -view.ox / view.s - 4
  const Rt = (view.w - view.ox) / view.s + 4
  const T = -view.oy / view.s - 4
  const B = (view.h - view.oy) / view.s + 4
  wall(g, L, Rt, T)
  cabinet(g, L, Rt, B)
  // shadows on the cabinet top: the set, the console
  const ts = g.createLinearGradient(0, CAB_TOP, 0, CAB_TOP + 26)
  ts.addColorStop(0, 'rgba(8,4,2,0.75)')
  ts.addColorStop(1, 'rgba(8,4,2,0)')
  g.fillStyle = ts
  g.fillRect(TV.x0 - 10, CAB_TOP, TV.x1 - TV.x0 + 20, 26)
  softShadow(g, 195, CON.bottom + 2, 128, 13, 0.7)
  television(g)
  const lace = bakeLace(R)
  // the lace's shadow on the set
  // (where canvas filter is missing the shadow is left out: unfiltered it would be a pale second lace)
  if (CAN_FILTER) {
    g.save()
    g.globalAlpha = 0.5
    g.filter = 'brightness(0) blur(1.5px)'
    g.drawImage(lace.c, lace.x0, lace.y0 + 2.2, lace.c.width / R, lace.c.height / R)
    g.restore()
  }
  g.drawImage(lace.c, lace.x0, lace.y0, lace.c.width / R, lace.c.height / R)
  controller(g, R)
  const con = bakeConsole(R)
  g.drawImage(con.c, con.x0, con.y0, con.c.width / R, con.c.height / R)
  // the room is dark: everything away from the set falls off
  g.save()
  const dk = g.createRadialGradient(195, 360, 70, 195, 380, desktop ? 700 : 520)
  dk.addColorStop(0, 'rgba(6,4,8,0.08)')
  dk.addColorStop(0.4, 'rgba(6,4,8,0.42)')
  dk.addColorStop(1, 'rgba(6,4,8,0.9)')
  g.fillStyle = dk
  g.fillRect(L, T, Rt - L, B - T)
  g.restore()
  grain(c, 7, 4)
  return c
}
