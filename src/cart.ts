// Blow on It: the cartridge. Yellow plastic (the colour of the multi-game cartridges), matt, scuffed pale at the
// corners, ribbed at the grip end, with a paper label whose corners lift and one is torn off. In the blow view the
// green board's edge is at the top with its 30 gold contacts, drawn live: dull gold under grey-beige fuzz whose cover
// is d, bright gold with a 1 px line once clean. No logos, no real game.
import { BOARD, CART_BLOW, CONTACT_W, CONTACT_Y0, CONTACT_Y1, clamp as clampN, contactX, ctx2d, hex, makeCanvas, mix, rgb, rng, rrect, smooth, valueNoise } from './geom'
import { materialize } from './scene'
import { N } from './model'
import { type Game, type Lang, bakeArt } from './screen'

const YELLOW = hex('#E2B93B')
const SCUFF = hex('#EBCB6A')
const W = CART_BLOW.x1 - CART_BLOW.x0
const BODY_H = CART_BLOW.y1 - CART_BLOW.body0

const LABEL_TITLE: Record<Game, Record<Lang, string>> = {
  1: { zh: '64 合 1', en: '64 in 1' },
  2: { zh: '下班大作战', en: 'CLOCK OUT!' },
  3: { zh: '学习卡', en: 'Typing Tutor' },
  4: { zh: '', en: '' },
  5: { zh: '下班大作战 2', en: 'CLOCK OUT! 2' },
}
const BAND: Record<Game, string> = { 1: '#2C47B8', 2: '#C8452E', 3: '#56616C', 4: '#1E2236', 5: '#6A2A84' }

/** the small printed picture on each label (96 x 40 px, doubled), from the game's own art */
function labelPicture(game: Game): HTMLCanvasElement {
  const c = makeCanvas(96, 40)
  const g = ctx2d(c)
  g.imageSmoothingEnabled = false
  if (game === 1) {
    // a multi-game label: a grid of tiny screens
    g.fillStyle = '#10165A'
    g.fillRect(0, 0, 96, 40)
    const cols = ['#E8384A', '#38A8E8', '#F8D838', '#48C860', '#F08838', '#B060E0', '#E8E8E8', '#38D8C0']
    const R = rng(8)
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 8; k++) {
        const x = 3 + k * 11.6
        const y = 3 + r * 12.4
        g.fillStyle = cols[(k + r * 3) % 8]
        g.fillRect(x, y, 10, 10)
        g.fillStyle = 'rgba(0,0,0,0.35)'
        for (let p = 0; p < 4; p++) g.fillRect(x + 1 + Math.floor(R() * 8), y + 2 + Math.floor(R() * 7), 2, 1)
      }
  } else {
    const art = bakeArt(game)
    // the lower half of each title screen's art is the picture
    const sy = game === 2 ? 36 : game === 3 ? 56 : game === 4 ? 14 : 12
    g.drawImage(art, 12, sy, 96, 40, 0, 0, 96, 40)
    if (game === 5) {
      g.fillStyle = 'rgba(60,10,90,0.3)'
      g.fillRect(0, 0, 96, 40)
    }
  }
  return c
}

/** label rectangle in body-local px (the body is 300 x 268; the board end at local y 0) */
const LBL = { x0: 40, y0: 32, x1: 260, y1: 182 }

/**
 * The cartridge body with its label, local px (0..300 x 0..268), the board end at the top. In the slot the body
 * stands the other way up (ribs at the top) with its label upright: `slot` draws it so.
 */
function drawBody(g: CanvasRenderingContext2D, R: number, game: Game, lang: Lang, marker: string, slot: boolean, ox: number, oy: number) {
  // material pass on a scratch canvas: shell (red), the board-end shoulders (red too)
  const c = makeCanvas(W * R + 2, (BODY_H + 40) * R + 2)
  const cg = ctx2d(c)
  cg.setTransform(R, 0, 0, R, 0, 40 * R)
  rrect(cg, 0, 0, W, BODY_H, 16)
  cg.fillStyle = '#FF0000'
  cg.fill()
  if (!slot) {
    // shoulders either side of the board
    rrect(cg, 0, -34, 15, 50, 5)
    cg.fill()
    rrect(cg, W - 15, -34, 15, 50, 5)
    cg.fill()
  }
  const n1 = valueNoise(60 + game)
  const n2 = valueNoise(70 + game)
  materialize(c, 0, -40, R, (x, y, _w, n) => {
    // scuffed pale at the corners (and along the edges, less), patchily
    const corners: [number, number][] = [[0, 0], [W, 0], [0, BODY_H], [W, BODY_H]]
    let cd = 99
    for (const [cx, cy] of corners) cd = Math.min(cd, Math.hypot(x - cx, y - cy))
    const ed = Math.min(x, W - x, Math.abs(y - BODY_H), y < 0 ? 99 : y)
    const patch = n1(x / 6, y / 6)
    const sc = Math.max(smooth(30, 6, cd) * (0.45 + 0.8 * patch), smooth(5, 0.5, ed) * 0.55 * patch)
    const base = mix(YELLOW, SCUFF, Math.min(1, sc))
    // matt: light from the top left, a soft fall-off, a little mottling
    const sh = 1.04 - 0.1 * ((x / W) * 0.4 + (y / BODY_H) * 0.6) + (n2(x / 40, y / 40) - 0.5) * 0.06
    return [base[0] * sh + n * 9, base[1] * sh + n * 9, base[2] * sh + n * 7]
  })
  cg.setTransform(R, 0, 0, R, 0, 40 * R)
  // a bevel: lighter rim top left, darker bottom right
  cg.save()
  rrect(cg, 0, 0, W, BODY_H, 16)
  cg.clip()
  cg.strokeStyle = 'rgba(255,240,190,0.35)'
  cg.lineWidth = 2
  rrect(cg, 1.2, 1.2, W - 2.4, BODY_H - 2.4, 15)
  cg.stroke()
  const bg = cg.createLinearGradient(0, BODY_H - 14, 0, BODY_H)
  bg.addColorStop(0, 'rgba(90,60,0,0)')
  bg.addColorStop(1, 'rgba(90,60,0,0.25)')
  cg.fillStyle = bg
  cg.fillRect(0, BODY_H - 14, W, 14)
  // the ribbed grip at the far end from the board
  const ribY = slot ? 10 : BODY_H - 46
  for (let i = 0; i < 9; i++) {
    const y = ribY + i * 3.9
    rrect(cg, 26, y, W - 52, 1.6, 0.8)
    cg.fillStyle = 'rgba(255,238,180,0.55)'
    cg.fill()
    rrect(cg, 26, y + 1.6, W - 52, 1.4, 0.7)
    cg.fillStyle = 'rgba(110,72,4,0.42)'
    cg.fill()
  }
  // the label's shallow recess
  const lb = slot ? { ...LBL, y0: BODY_H - LBL.y1 + 6, y1: BODY_H - LBL.y0 + 6 } : LBL
  rrect(cg, lb.x0 - 7, lb.y0 - 7, lb.x1 - lb.x0 + 14, lb.y1 - lb.y0 + 14, 6)
  cg.strokeStyle = 'rgba(110,72,4,0.35)'
  cg.lineWidth = 1
  cg.stroke()
  cg.strokeStyle = 'rgba(255,240,190,0.3)'
  cg.lineWidth = 0.7
  rrect(cg, lb.x0 - 6, lb.y0 - 6, lb.x1 - lb.x0 + 14, lb.y1 - lb.y0 + 14, 6)
  cg.stroke()
  cg.restore()
  drawLabel(cg, lb, game, lang, marker)
  // dust in the corners and along the ribs
  const Rn = rng(90 + game)
  for (let i = 0; i < 260; i++) {
    const t = Rn()
    let x: number
    let y: number
    if (t < 0.4) {
      x = 26 + Rn() * (W - 52)
      y = ribY + Rn() * 36
    } else if (t < 0.7) {
      x = Rn() < 0.5 ? 2 + Rn() * 10 : W - 12 + Rn() * 10
      y = Rn() * BODY_H
    } else {
      x = Rn() * W
      y = Rn() < 0.5 ? 2 + Rn() * 8 : BODY_H - 10 + Rn() * 8
    }
    cg.fillStyle = `rgba(190,184,170,${0.18 + Rn() * 0.3})`
    cg.fillRect(x, y, 0.5 + Rn() * 1.3, 0.5 + Rn() * 1.1)
  }
  if (!slot) {
    // where the board goes into the shell: a dark gap
    cg.fillStyle = '#2E2008'
    cg.fillRect(13, -1.5, W - 26, 4)
    cg.fillStyle = 'rgba(255,240,190,0.4)'
    cg.fillRect(13, 2.6, W - 26, 0.8)
  }
  g.drawImage(c, ox, oy - 40, c.width / R, c.height / R)
}

function drawLabel(g: CanvasRenderingContext2D, lb: { x0: number; y0: number; x1: number; y1: number }, game: Game, lang: Lang, marker: string) {
  const { x0, y0, x1, y1 } = lb
  const R = rng(120 + game)
  // the outline: the bottom left corner torn off (ragged), the top right corner lifting
  const lift = 17
  const path = () => {
    g.beginPath()
    g.moveTo(x0 + 2, y0)
    g.lineTo(x1 - lift, y0)
    g.lineTo(x1, y0 + lift)
    g.lineTo(x1, y1 - 2)
    g.lineTo(x0 + 26, y1)
    // the tear
    const steps = 9
    for (let i = 1; i < steps; i++) {
      const t = i / steps
      g.lineTo(x0 + 26 * (1 - t) + (R() - 0.5) * 2.4, y1 - 24 * t + (R() - 0.5) * 2.4)
    }
    g.lineTo(x0, y1 - 24)
    g.closePath()
  }
  // shadow of the paper's edge
  g.save()
  g.shadowColor = 'rgba(80,50,0,0.35)'
  g.shadowBlur = 2
  g.shadowOffsetY = 0.6
  path()
  g.fillStyle = '#F1EAD6'
  g.fill()
  g.restore()
  g.save()
  path()
  g.clip()
  // aged paper: mottled
  const n = valueNoise(130 + game)
  for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) {
    const v = n(x / 22, y / 22)
    g.fillStyle = `rgba(150,120,60,${v * 0.12})`
    g.fillRect(x, y, 3, 3)
  }
  // printed: a colour band, the picture in a frame, the title
  g.fillStyle = BAND[game]
  g.fillRect(x0, y0, x1 - x0, 16)
  g.fillStyle = 'rgba(255,255,255,0.5)'
  for (let x = x0 + 6; x < x1; x += 7) g.fillRect(x, y0 + 7, 3, 2)
  const pic = labelPicture(game)
  const px = x0 + 12
  const py = y0 + 22
  const pw = x1 - x0 - 24
  const ph = 82
  g.fillStyle = BAND[game]
  g.fillRect(px - 3, py - 3, pw + 6, ph + 6)
  g.imageSmoothingEnabled = false
  g.drawImage(pic, px, py, pw, ph)
  g.imageSmoothingEnabled = true
  const title = LABEL_TITLE[game][lang]
  if (title) {
    g.fillStyle = 'rgba(28,30,44,0.9)'
    g.font = `800 ${lang === 'zh' ? 21 : 19}px ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(title, (x0 + x1) / 2 + 6, py + ph + 22)
  }
  // grime: thumb smudges and a ring
  for (let i = 0; i < 6; i++) {
    const cx = x0 + R() * (x1 - x0)
    const cy = y0 + R() * (y1 - y0)
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 8 + R() * 14)
    gr.addColorStop(0, `rgba(90,70,40,${0.06 + R() * 0.08})`)
    gr.addColorStop(1, 'rgba(90,70,40,0)')
    g.fillStyle = gr
    g.fillRect(cx - 24, cy - 24, 48, 48)
  }
  // scratches through the print
  for (let i = 0; i < 14; i++) {
    const x = x0 + R() * (x1 - x0)
    const y = y0 + R() * (y1 - y0)
    g.strokeStyle = 'rgba(250,246,234,0.6)'
    g.lineWidth = 0.5
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (R() - 0.5) * 16, y + (R() - 0.5) * 5)
    g.stroke()
  }
  // the marker, across the label
  if (marker) {
    g.save()
    g.translate((x0 + x1) / 2 + 22, title ? y1 - 18 : py + ph + 26)
    g.rotate(-0.12)
    g.font = lang === 'zh' ? '700 27px "Kaiti SC", "STKaiti", "KaiTi", "BiauKai", "Hiragino Mincho ProN", serif' : '700 25px "Marker Felt", "Chalkboard SE", "Comic Sans MS", cursive'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = 'rgba(20,26,70,0.5)'
    g.fillText(marker, 0.7, 0.5)
    g.fillStyle = 'rgba(20,26,70,0.88)'
    g.fillText(marker, 0, 0)
    g.restore()
  }
  g.restore()
  // the lifting corner: the paper's back, folded up, with a shadow under it
  g.save()
  g.beginPath()
  g.moveTo(x1 - lift, y0)
  g.lineTo(x1, y0 + lift)
  g.lineTo(x1 - lift * 0.42, y0 + lift * 0.42 + 4.5)
  g.closePath()
  g.shadowColor = 'rgba(70,40,0,0.45)'
  g.shadowBlur = 3
  g.shadowOffsetY = 1.4
  g.fillStyle = '#E3D9C0'
  g.fill()
  g.restore()
  // paper fibres along the tear
  g.strokeStyle = 'rgba(248,244,232,0.85)'
  g.lineWidth = 0.4
  for (let i = 0; i < 10; i++) {
    const t = R()
    const x = x0 + 26 * (1 - t)
    const y = y1 - 24 * t
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x - 1.4 - R() * 1.6, y + 1.2 + R() * 1.4)
    g.stroke()
  }
}

export type CartSprite = { c: HTMLCanvasElement; x0: number; y0: number; w: number; h: number }

/** the blow view's cartridge: body, label and the bare green board (the contacts are live) */
export function bakeCartBlow(R: number, game: Game, lang: Lang, marker: string): CartSprite {
  const X0 = CART_BLOW.x0 - 16
  const Y0 = CART_BLOW.board0 - 10
  const w = W + 32
  const h = CART_BLOW.y1 - Y0 + 26
  const c = makeCanvas(w * R, h * R)
  const g = ctx2d(c)
  g.setTransform(R, 0, 0, R, -X0 * R, -Y0 * R)
  // its shadow on whatever is behind
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.55)'
  g.shadowBlur = 18 * R
  g.shadowOffsetY = 10 * R
  rrect(g, CART_BLOW.x0 + 4, CART_BLOW.body0 + 4, W - 8, BODY_H - 8, 16)
  g.fillStyle = '#000'
  g.fill()
  g.restore()
  // the board: green, its edge at the top, traces running down from each contact
  rrect(g, BOARD.x0, CART_BLOW.board0, BOARD.x1 - BOARD.x0, CART_BLOW.body0 - CART_BLOW.board0 + 6, 2)
  g.fillStyle = '#1F6B3A'
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.14)'
  g.fillRect(BOARD.x0 + 1, CART_BLOW.board0 + 0.5, BOARD.x1 - BOARD.x0 - 2, 1)
  g.fillStyle = 'rgba(0,0,0,0.25)'
  g.fillRect(BOARD.x0, CART_BLOW.board0 + 2, BOARD.x1 - BOARD.x0, 1)
  for (let i = 0; i < N; i++) {
    g.fillStyle = 'rgba(90,170,110,0.25)'
    g.fillRect(contactX(i) - 1, CONTACT_Y1, 2, CART_BLOW.body0 - CONTACT_Y1 + 2)
  }
  drawBody(g, R, game, lang, marker, false, CART_BLOW.x0, CART_BLOW.body0)
  return { c, x0: X0, y0: Y0, w, h }
}

/** the cartridge as it stands in the slot (body only, label upright), at full size local px; drawn at 0.3 */
export function bakeCartSlot(R: number, game: Game, lang: Lang, marker: string): CartSprite {
  const c = makeCanvas((W + 8) * R, (BODY_H + 8) * R)
  const g = ctx2d(c)
  g.setTransform(R, 0, 0, R, 4 * R, 4 * R)
  drawBody(g, R, game, lang, marker, true, 0, 0)
  return { c, x0: -4, y0: -4, w: W + 8, h: BODY_H + 8 }
}

// ---------------------------------------------------------------- live contacts
type Speck = { dx: number; dy: number; s: number; u: number; a: number }
const N_SPECK = 64
const SPECKS: Speck[][] = (() => {
  const R = rng(1234)
  const out: Speck[][] = []
  for (let i = 0; i < N; i++) {
    const L: Speck[] = []
    for (let k = 0; k < N_SPECK; k++) {
      // fuzz sits thicker toward the edge (the top)
      const t = Math.pow(R(), 1.7)
      L.push({ dx: (R() - 0.5) * 9, dy: CART_BLOW.board0 + 1 + t * (CONTACT_Y1 - CART_BLOW.board0 + 2), s: 0.45 + R() * R() * 1.4, u: R(), a: 0.35 + R() * 0.55 })
    }
    out.push(L)
  }
  return out
})()

const DULL = hex('#C9A24A')
const BRIGHT = hex('#F2D272')
const FUZZ = '185,178,163'
let fuzzGrad: HTMLCanvasElement | null = null

/** how much of contact i's starting dust is gone (0 untouched, 1 all of it) */
const gone = (d: number, d0: number) => (d0 > 0.001 ? clampN(1 - d / d0, 0, 1) : 1)
/** how bright contact i looks (0 dull, 1 bright): it follows the dust removed, so a pass is plainly a pass; a
 *  contact still over the screen's 0.22 never reaches full bright and keeps its grime cap (below) */
export const shine = (d: number, d0: number) => {
  const q = smooth(0.2, 0.56, gone(d, d0))
  return d > DIRTY ? Math.min(q, 0.8) : q
}
const DIRTY = 0.22

/** draw the 30 contacts with their dust, the hair, the wet beads (design px, blow view). Two cues: the fuzz and the
 *  dull gold go with the dust removed; a small dark grime cap at the tip marks every contact still over 0.22, so
 *  the capped contacts are exactly the garbled columns on the screen. */
export function drawContacts(g: CanvasRenderingContext2D, d: ArrayLike<number>, d0: ArrayLike<number>, hair: number, m: number, hairSeed: number) {
  fuzzGrad ??= (() => {
    const c = makeCanvas(1, 64)
    const fg = ctx2d(c)
    const gr = fg.createLinearGradient(0, 0, 0, 64)
    gr.addColorStop(0, `rgba(${FUZZ},1)`)
    gr.addColorStop(0.55, `rgba(${FUZZ},0.6)`)
    gr.addColorStop(1, `rgba(${FUZZ},0.15)`)
    fg.fillStyle = gr
    fg.fillRect(0, 0, 1, 64)
    return c
  })()
  const h = CONTACT_Y1 - CONTACT_Y0
  // dust on the bare board between contacts follows its neighbours
  for (let i = 0; i <= N; i++) {
    const a = Math.max(0, i - 1)
    const b = Math.min(N - 1, i)
    const dd = 1 - (smooth(0.15, 0.55, gone(d[a], d0[a])) + smooth(0.15, 0.55, gone(d[b], d0[b]))) / 2
    if (dd < 0.05) continue
    g.globalAlpha = Math.min(1, dd * 0.6)
    g.drawImage(fuzzGrad, contactX(i) - 4.5 - 1.5, CART_BLOW.board0 + 1, 3, h + 6)
  }
  g.globalAlpha = 1
  for (let i = 0; i < N; i++) {
    const x = contactX(i) - CONTACT_W / 2
    const p = gone(d[i], d0[i])
    const q = shine(d[i], d0[i])
    const col = mix(DULL, BRIGHT, q)
    // the pad: square at the bottom, rounded at the board's edge
    g.beginPath()
    g.moveTo(x, CONTACT_Y1)
    g.lineTo(x, CONTACT_Y0 + 2)
    g.quadraticCurveTo(x, CONTACT_Y0, x + 2, CONTACT_Y0)
    g.lineTo(x + CONTACT_W - 2, CONTACT_Y0)
    g.quadraticCurveTo(x + CONTACT_W, CONTACT_Y0, x + CONTACT_W, CONTACT_Y0 + 2)
    g.lineTo(x + CONTACT_W, CONTACT_Y1)
    g.closePath()
    g.fillStyle = rgb(col)
    g.fill()
    // tarnish: darker, browner where it is dirty
    if (q < 0.98) {
      g.fillStyle = `rgba(92,70,34,${0.3 * (1 - q)})`
      g.fill()
    }
    // the clean shine: a 1 px bright line down each one, and a warm edge
    if (q > 0.02) {
      g.fillStyle = `rgba(255,248,206,${0.95 * q})`
      g.fillRect(x + 1.3, CONTACT_Y0 + 2.5, 1, h - 4)
      g.fillStyle = `rgba(150,104,20,${0.5 * q})`
      g.fillRect(x + CONTACT_W - 1, CONTACT_Y0 + 1, 1, h - 1)
    }
    // the fuzz: a soft film, thicker toward the top, gone where the jet has been
    const f = 1 - smooth(0.15, 0.55, p)
    if (f > 0.01) {
      g.globalAlpha = Math.min(1, f * 1.05)
      g.drawImage(fuzzGrad, x - 1, CART_BLOW.board0 + 1, CONTACT_W + 2, h + 6)
      g.globalAlpha = 1
    }
    // still dirty (over 0.22): the grime that stays at the tip, dark and distinct
    if (d[i] > DIRTY && f < 0.6) {
      const k = 1 - f / 0.6
      g.fillStyle = `rgba(78,68,54,${0.85 * k})`
      g.fillRect(x - 0.3, CONTACT_Y0 - 0.5, CONTACT_W + 0.6, 5.5)
      g.fillStyle = `rgba(150,140,124,${0.7 * k})`
      g.fillRect(x + 0.5, CONTACT_Y0 + 5, CONTACT_W - 1, 1.6)
      g.fillStyle = `rgba(60,52,40,${0.5 * k})`
      g.fillRect(x + 1.5, CONTACT_Y0 + 6.6, 1.2, 1.2)
      g.fillRect(x + 3.6, CONTACT_Y0 + 7.2, 0.9, 0.9)
    }
  }
  // the specks: one path per tone (dark, mid, light), only those under the cover
  const tones = ['rgba(110,102,90,0.55)', `rgba(${FUZZ},0.75)`, 'rgba(206,200,188,0.6)']
  for (let tn = 0; tn < 3; tn++) {
    g.beginPath()
    for (let i = 0; i < N; i++) {
      const cover = 1 - smooth(0.1, 0.6, gone(d[i], d0[i]))
      const cx = contactX(i)
      for (const s of SPECKS[i]) {
        if (s.u >= cover) continue
        if (Math.floor(s.a * 30) % 3 !== tn) continue
        g.rect(cx + s.dx, s.dy, s.s, s.s * 0.8)
      }
    }
    g.fillStyle = tones[tn]
    g.fill()
  }
  // the hair: one fine dark curve lying across three contacts
  if (hair >= 0) {
    const R = rng(hairSeed)
    const xa = contactX(hair) - 9
    const xb = contactX(hair + 2) + 11
    const ya = 352 + R() * 6
    g.lineCap = 'round'
    g.strokeStyle = 'rgba(26,20,16,0.92)'
    g.lineWidth = 0.85
    g.beginPath()
    g.moveTo(xa, ya)
    g.bezierCurveTo(xa + 10, ya - 14, xb - 14, ya + 10, xb, ya - 9)
    g.bezierCurveTo(xb + 6, ya - 14, xb + 10, ya - 8, xb + 14, ya - 13)
    g.stroke()
    g.strokeStyle = 'rgba(255,240,220,0.25)'
    g.lineWidth = 0.35
    g.beginPath()
    g.moveTo(xa + 0.4, ya - 0.6)
    g.bezierCurveTo(xa + 10, ya - 14.6, xb - 14, ya + 9.4, xb, ya - 9.6)
    g.stroke()
  }
  // wet: small round beads, about 12 at m = 0.5
  // none until it is getting wet; about 12 at m = 0.5
  const beads = Math.round(clampN((m - 0.25) * 48, 0, 30))
  if (beads) {
    const R = rng(77)
    for (let k = 0; k < beads; k++) {
      const x = contactX(Math.floor(R() * N)) + (R() - 0.5) * 6
      const y = CONTACT_Y0 + 4 + R() * (h - 8)
      const r = 1.1 + R() * 1.3
      g.beginPath()
      g.arc(x, y, r, 0, Math.PI * 2)
      g.fillStyle = 'rgba(210,222,226,0.3)'
      g.fill()
      g.strokeStyle = 'rgba(40,30,10,0.35)'
      g.lineWidth = 0.4
      g.stroke()
      g.fillStyle = 'rgba(255,255,255,0.9)'
      g.fillRect(x - r * 0.45, y - r * 0.55, 0.8, 0.8)
    }
  }
}
