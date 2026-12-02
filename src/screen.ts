// Blow on It: the television picture (spec sections 3 and 4). A 240 x 180 buffer: shapes drawn at 120 x 90 and
// doubled, text drawn with the system font at 12 px and cut to pure on or off. All five title screens are original:
// no existing game's title, characters or music. Column i of the picture (8 px wide) is garbled while contact i is
// dirty: its 8 px tiles are swapped for tiles from elsewhere with the palette rotated, 12 times a second.
import { N, type Out } from './model'
import { CAN_FILTER, blurCopy, ctx2d, makeCanvas, rng, type Rect } from './geom'

export const PW = 240
export const PH = 180
export const TILE = 8
export type Game = 1 | 2 | 3 | 4 | 5
export type Lang = 'zh' | 'en'

const FONT = 'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", sans-serif'

/** text cut to pure on or off: drawn into its own canvas, every pixel's alpha thresholded */
function bitText(w: number, h: number, items: { s: string; x: number; y: number; c: string; align?: CanvasTextAlign; bold?: boolean; size?: number }[]): HTMLCanvasElement {
  const c = makeCanvas(w, h)
  const g = ctx2d(c)
  g.textBaseline = 'top'
  for (const it of items) {
    g.font = `${it.bold ? '700 ' : ''}${it.size ?? 12}px ${FONT}`
    g.textAlign = it.align ?? 'left'
    g.fillStyle = it.c
    g.fillText(it.s, it.x, it.y)
  }
  const im = g.getImageData(0, 0, w, h)
  const d = im.data
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] > 100) {
      // undo the premultiplied fade at the edge: full colour
      d[i] = 255
    } else d[i] = 0
  }
  g.putImageData(im, 0, 0)
  return c
}

/** a text layer with a 1 px hard shadow (art px) */
function shadowed(g: CanvasRenderingContext2D, t: HTMLCanvasElement, sh: HTMLCanvasElement, dx = 1, dy = 1) {
  g.drawImage(sh, dx, dy)
  g.drawImage(t, 0, 0)
}

const TITLES: Record<Game, Record<Lang, string>> = {
  1: { zh: '64 合 1', en: '64 IN 1' },
  2: { zh: '下班大作战', en: 'CLOCK OUT!' },
  3: { zh: '学习卡', en: 'TYPING TUTOR' },
  4: { zh: '选择存档', en: 'SELECT FILE' },
  5: { zh: '下班大作战 2', en: 'CLOCK OUT! 2' },
}

/** the art layer (120 x 90) of each title screen: also printed on its cartridge's label */
export function bakeArt(game: Game): HTMLCanvasElement {
  const a = makeCanvas(120, 90)
  const g = ctx2d(a)
  const R = rng(40 + game)
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  if (game === 1) {
    px(0, 0, 120, 90, '#1A2A98')
    px(0, 0, 120, 18, '#0E1662')
    px(2, 20, 116, 1, '#4C66E0')
    px(2, 87, 116, 1, '#4C66E0')
    // little stars in the header band
    for (const [x, y] of [[6, 4], [112, 11], [16, 13], [103, 3]]) {
      px(x, y + 1, 3, 1, '#F8D838')
      px(x + 1, y, 1, 3, '#F8D838')
    }
  } else if (game === 2) {
    const bands = ['#2A1850', '#46205C', '#6C2862', '#98325A', '#C4444A', '#E2653C', '#F2913C', '#F8B54A']
    for (let i = 0; i < bands.length; i++) {
      px(0, i * 8, 120, 8, bands[i])
      // dithered seam into the next band
      if (i < bands.length - 1) for (let x = (i % 2); x < 120; x += 2) px(x, i * 8 + 7, 1, 1, bands[i + 1])
    }
    // the sun, cut by the horizon lines
    g.fillStyle = '#FFE07A'
    g.beginPath()
    g.arc(60, 62, 15, Math.PI, 0)
    g.fill()
    for (const y of [52, 56, 59]) px(40, y, 40, 1 + (y > 55 ? 1 : 0), '#F2913C')
    // the city: blocks with lit windows
    let x = 0
    while (x < 120) {
      const w = 7 + Math.floor(R() * 10)
      const top = 44 + Math.floor(R() * 22)
      px(x, top, w, 90 - top, '#170B28')
      for (let wy = top + 3; wy < 76; wy += 4) for (let wx = x + 2; wx < x + w - 1; wx += 3) if (R() < 0.42) px(wx, wy, 1, 2, R() < 0.8 ? '#FFC94A' : '#FF8A5A')
      x += w + (R() < 0.3 ? 1 : 0)
    }
    px(0, 78, 120, 12, '#0B0616')
    for (let rx = 2; rx < 120; rx += 10) px(rx, 84, 5, 1, '#5C4A78')
  } else if (game === 3) {
    px(0, 0, 120, 90, '#A6A6A2')
    px(0, 0, 120, 13, '#1E3A9E')
    px(0, 13, 120, 1, '#0E1E5E')
    // the menu panel
    px(16, 18, 88, 40, '#C9C9C4')
    px(16, 18, 88, 1, '#E8E8E4')
    px(16, 57, 88, 1, '#6A6A66')
    px(18, 20, 84, 11, '#1E3A9E')
    // a keyboard at the bottom
    px(8, 63, 104, 24, '#5A5A58')
    px(8, 63, 104, 1, '#8A8A86')
    for (let r = 0; r < 4; r++) for (let k = 0; k < 13 - (r === 3 ? 4 : 0); k++) px(11 + k * 7.6 + (r % 2) * 3, 66 + r * 5, r === 3 && k === 4 ? 30 : 6, 4, '#D2D2CC')
  } else if (game === 4) {
    px(0, 0, 120, 90, '#0A0A16')
    for (let i = 0; i < 3; i++) {
      const y = 16 + i * 24
      px(8, y, 104, 21, '#FFFFFF')
      px(9, y + 1, 102, 19, i === 2 ? '#2A1A3A' : '#1A1A44')
      // a small original crest: a star in a ring
      g.fillStyle = i === 2 ? '#8A8A9A' : '#F8D838'
      g.beginPath()
      for (let k = 0; k < 10; k++) {
        const r = k % 2 ? 2.2 : 5
        const an = -Math.PI / 2 + (k * Math.PI) / 5
        g.lineTo(20 + Math.cos(an) * r, y + 10.5 + Math.sin(an) * r)
      }
      g.fill()
      // a plain progress bar: the cousin's full, yours barely started
      px(32, y + 15, 72, 3, '#30305A')
      px(32, y + 15, i === 2 ? 3 : 72, 3, i === 2 ? '#8A8A9A' : '#58C8E8')
    }
  } else {
    px(0, 0, 120, 90, '#0C1458')
    // a cartridge with a crack through it
    px(50, 18, 20, 26, '#E2B93B')
    px(52, 20, 16, 12, '#F3ECDA')
    px(53, 22, 14, 6, '#5A78C8')
    px(50, 44, 20, 3, '#1F6B3A')
    for (let k = 0; k < 6; k++) px(51 + k * 3, 45, 2, 2, '#C9A24A')
    g.strokeStyle = '#0C1458'
    g.lineWidth = 1.2
    g.beginPath()
    g.moveTo(63, 17)
    g.lineTo(59, 26)
    g.lineTo(64, 31)
    g.lineTo(58, 41)
    g.lineTo(61, 47)
    g.stroke()
  }
  return a
}

/** a title screen at 240 x 180 */
export function bakeTitle(game: Game, lang: Lang, art = bakeArt(game)): HTMLCanvasElement {
  const p = makeCanvas(PW, PH)
  const g = ctx2d(p)
  g.imageSmoothingEnabled = false
  g.drawImage(art, 0, 0, PW, PH)
  // big title: 12 px text on the 120 x 90 layer, cut, then doubled
  const big = (s: string, y: number, c: string, sh: string, size = 12) => {
    const t = bitText(120, 90, [{ s, x: 60, y, c, align: 'center', bold: true, size }])
    const tsh = bitText(120, 90, [{ s, x: 60, y, c: sh, align: 'center', bold: true, size }])
    const l = makeCanvas(120, 90)
    const lg = ctx2d(l)
    shadowed(lg, t, tsh)
    g.drawImage(l, 0, 0, PW, PH)
  }
  const small = (items: { s: string; x: number; y: number; c: string; align?: CanvasTextAlign; bold?: boolean }[]) => g.drawImage(bitText(PW, PH, items), 0, 0)
  const T = TITLES[game][lang]
  if (game === 1) {
    big(T, 2, '#F8D838', '#7A1A10')
    const names = lang === 'zh' ? ['打工大冒险', '打工大冒险 2', '超级打工大冒险', '打工大冒险 TURBO'] : ['OFFICE QUEST', 'OFFICE QUEST 2', 'SUPER OFFICE QUEST', 'OFFICE QUEST TURBO']
    const rows = []
    for (let i = 0; i < 9; i++) rows.push({ s: `${String(i + 1).padStart(2, '0')}  ${names[i % 4]}`, x: 34, y: 46 + i * 14.4, c: i === 0 ? '#FFFFFF' : '#C8D4FF' })
    small([...rows, { s: '▶', x: 18, y: 46, c: '#FF5040' }])
  } else if (game === 2) {
    if (lang === 'zh') big(T, 9, '#FFE460', '#3A0A20')
    else big(T, 8, '#FFE460', '#3A0A20', 14)
    small([{ s: lang === 'zh' ? '按 START 开始' : 'PUSH START', x: 120, y: 160, c: '#FFFFFF', align: 'center', bold: true }])
  } else if (game === 3) {
    small([
      { s: T, x: 120, y: 6, c: '#FFFFFF', align: 'center', bold: true },
      { s: lang === 'zh' ? 'F1  打字练习' : 'F1  TYPING', x: 58, y: 45, c: '#FFFFFF', bold: true },
      { s: lang === 'zh' ? 'F2  BASIC' : 'F2  BASIC', x: 58, y: 70, c: '#1A1A1A', bold: true },
      { s: lang === 'zh' ? 'F3  音乐' : 'F3  MUSIC', x: 58, y: 92, c: '#1A1A1A', bold: true },
    ])
  } else if (game === 4) {
    const who = lang === 'zh' ? ['表哥', '表哥', '你'] : ['COUSIN', 'COUSIN', 'YOU']
    const lv = lang === 'zh' ? ['LV 99', 'LV 99', 'LV 2'] : ['LV99', 'LV99', 'LV2']
    small([
      { s: T, x: 120, y: 7, c: '#FFFFFF', align: 'center', bold: true },
      ...who.flatMap((w, i) => [
        { s: `${i + 1}  ${w}`, x: 60, y: 39 + i * 48, c: '#FFFFFF', bold: true },
        { s: lv[i], x: 214, y: 39 + i * 48, c: i === 2 ? '#B0B0C0' : '#F8D838', bold: true, align: 'right' as CanvasTextAlign },
      ]),
    ])
  } else {
    small([{ s: T, x: 120, y: 10, c: '#8A94D8', align: 'center', bold: true }])
    if (lang === 'zh') big('存档已损坏', 54, '#FFFFFF', '#000020')
    else big('SAVE DATA LOST', 55, '#FFFFFF', '#000020', 11)
  }
  return p
}

/** the picture with its channels rotated (the palette shift of a garbled column) */
function rotated(src: HTMLCanvasElement, k: 1 | 2): HTMLCanvasElement {
  const c = makeCanvas(src.width, src.height)
  const g = ctx2d(c)
  g.drawImage(src, 0, 0)
  const im = g.getImageData(0, 0, c.width, c.height)
  const d = im.data
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i]
    const gg = d[i + 1]
    const b = d[i + 2]
    if (k === 1) {
      d[i] = gg
      d[i + 1] = b
      d[i + 2] = r
    } else {
      d[i] = 255 - b
      d[i + 1] = r
      d[i + 2] = gg
    }
  }
  g.putImageData(im, 0, 0)
  return c
}

/** the palette-rotated copies of each title, made once */
const ALT = new WeakMap<HTMLCanvasElement, [HTMLCanvasElement, HTMLCanvasElement]>()
let meanC: HTMLCanvasElement | null = null
function meanOf(c: HTMLCanvasElement): [number, number, number] {
  const t = (meanC ??= makeCanvas(16, 12))
  const g = t.getContext('2d', { willReadFrequently: true })!
  g.drawImage(c, 0, 0, 16, 12)
  const d = g.getImageData(0, 0, 16, 12).data
  let r = 0
  let gg = 0
  let b = 0
  for (let i = 0; i < d.length; i += 4) {
    r += d[i]
    gg += d[i + 1]
    b += d[i + 2]
  }
  const n = d.length / 4
  return [r / n, gg / n, b / n]
}

export type Screen = Out | 'off'
const GREY: [number, number, number] = [150, 152, 158]

/** The tube: what is on the 240 x 180 buffer, and how it reaches the glass. */
export class Tube {
  buf = makeCanvas(PW, PH)
  private bg = ctx2d(this.buf)
  /** the half-size blurred copy added as glow */
  glow: HTMLCanvasElement = makeCanvas(60, 45)
  mean: [number, number, number] = [0, 0, 0]
  /** brightness of the picture 0..1 (for the room light) */
  lum = 0
  private pic: HTMLCanvasElement | null = null
  private alt: [HTMLCanvasElement, HTMLCanvasElement] | null = null
  private noise: HTMLCanvasElement[] = []
  private scan: HTMLCanvasElement
  private padC: HTMLCanvasElement | null = null
  private glowC: HTMLCanvasElement | null = null
  private vig: HTMLCanvasElement | null = null
  mode: Screen = 'off'
  dirty: boolean[] = new Array(N).fill(false)
  /** picture tick (12 a second) last composed, -1 forces */
  private tick = -1
  /** a seeded jumble for the garbled tiles, re-rolled each tick */
  private R = rng(9)
  /** power: when it was switched on / off (ms), and the slap roll until */
  onAt = -1e9
  offAt = -1e9
  wetAt = -1e9
  rollUntil = -1e9
  reduced = false
  constructor() {
    this.scan = makeCanvas(PW, PH)
    const g = ctx2d(this.scan)
    g.fillStyle = 'rgba(0,0,0,0.12)'
    for (let y = 1; y < PH; y += 2) g.fillRect(0, y, PW, 1)
    const R = rng(5)
    for (let k = 0; k < 3; k++) {
      const c = makeCanvas(PW, PH)
      const ng = ctx2d(c)
      const im = ng.createImageData(PW, PH)
      for (let i = 0; i < im.data.length; i += 4) {
        const v = R()
        if (v > 0.82) {
          const l = v > 0.95 ? 255 : 0
          im.data[i] = im.data[i + 1] = im.data[i + 2] = l
          im.data[i + 3] = 28
        }
      }
      ng.putImageData(im, 0, 0)
      this.noise.push(c)
    }
  }
  setPicture(p: HTMLCanvasElement) {
    this.pic = p
    let alt = ALT.get(p)
    if (!alt) ALT.set(p, (alt = [rotated(p, 1), rotated(p, 2)]))
    this.alt = alt
    this.tick = -1
  }
  setMode(m: Screen, dirty?: ArrayLike<boolean>) {
    this.mode = m
    if (dirty) for (let i = 0; i < N; i++) this.dirty[i] = !!dirty[i]
    this.tick = -1
  }
  /** is the buffer changing on its own (so it must be recomposed 12 times a second)? */
  live(now: number) {
    const m = this.mode
    return m === 'light' || m === 'garbled' || m === 'blank' || m === 'loose' || (m === 'wet' && now - this.wetAt < 3000) || now < this.rollUntil
  }
  /** compose the buffer for this 12 Hz tick; returns true if it changed */
  compose(now: number): boolean {
    const tk = Math.floor(now / (1000 / 12))
    if (tk === this.tick) return false
    if (this.tick >= 0 && !this.live(now)) return false
    this.tick = tk
    const g = this.bg
    const m = this.mode
    g.imageSmoothingEnabled = false
    if (m === 'off') {
      g.fillStyle = '#000'
      g.fillRect(0, 0, PW, PH)
    } else if (m === 'blank' || m === 'loose') {
      g.fillStyle = m === 'blank' ? '#9A9CA2' : '#8E9096'
      g.fillRect(0, 0, PW, PH)
      g.drawImage(this.noise[tk % 3], 0, 0)
      if (m === 'blank') {
        // the slow rolling bar: 24 px a second down the picture
        const y = ((now / 1000) * 24) % (PH + 60) - 30
        const gr = g.createLinearGradient(0, y - 22, 0, y + 22)
        gr.addColorStop(0, 'rgba(40,42,48,0)')
        gr.addColorStop(0.5, 'rgba(40,42,48,0.26)')
        gr.addColorStop(1, 'rgba(40,42,48,0)')
        g.fillStyle = gr
        g.fillRect(0, y - 22, PW, 44)
      }
    } else if (this.pic) {
      const P = this.pic
      const R = this.R
      if (m === 'wet' && now - this.wetAt < 3000) {
        // rippling: each 2 px row shifted on a travelling sine, fading out over the 3 s
        const k = 1 - (now - this.wetAt) / 3000
        g.fillStyle = '#000'
        g.fillRect(0, 0, PW, PH)
        for (let y = 0; y < PH; y += 2) {
          const dx = Math.round(Math.sin(y * 0.11 + now * 0.012) * 5 * k)
          g.drawImage(P, 0, y, PW, 2, dx, y, PW, 2)
        }
      } else g.drawImage(P, 0, 0)
      if (m === 'garbled') {
        // pieces of the picture in the wrong places: tile rows slid sideways by whole tiles
        for (let r = 0; r < PH / TILE; r++) {
          if (R() < 0.45) continue
          const sh = (Math.floor(R() * 7) - 3) * TILE
          const sy = Math.floor(R() * (PH / TILE)) * TILE
          g.drawImage(P, 0, sy, PW, TILE, sh, r * TILE, PW, TILE)
          g.drawImage(P, 0, sy, PW, TILE, sh + (sh > 0 ? -PW : PW), r * TILE, PW, TILE)
        }
      }
      if (m === 'light' || m === 'garbled') {
        const alt = this.alt!
        for (let i = 0; i < N; i++) {
          if (!this.dirty[i]) continue
          for (let r = 0; r < Math.ceil(PH / TILE); r++) {
            const src = R() < 0.6 ? alt[R() < 0.5 ? 0 : 1] : P
            const sx = Math.floor(R() * N) * TILE
            const sy = Math.floor(R() * (PH / TILE)) * TILE
            g.drawImage(src, sx, sy, TILE, TILE, i * TILE, r * TILE, TILE, TILE)
          }
          // a bright stripe now and then
          if (R() < 0.25) {
            g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.6)'
            g.fillRect(i * TILE + Math.floor(R() * 6), 0, 1 + Math.floor(R() * 2), PH)
          }
        }
      }
    }
    g.drawImage(this.scan, 0, 0)
    // glow and room light follow the picture
    // padded by a third on each side, so the blur fades out before the image's edge (no hard box on the bezel);
    // the canvases are kept and reused, nothing is allocated per tick where canvas filter exists
    const pad = (this.padC ??= makeCanvas(PW * 1.66, PH * 1.66))
    const pg = ctx2d(pad)
    pg.clearRect(0, 0, pad.width, pad.height)
    pg.drawImage(this.buf, PW * 0.33, PH * 0.33)
    if (CAN_FILTER) {
      const gc = (this.glowC ??= makeCanvas(pad.width / 4, pad.height / 4))
      const gg = ctx2d(gc)
      gg.clearRect(0, 0, gc.width, gc.height)
      gg.filter = 'blur(5.5px)'
      gg.drawImage(pad, 0, 0, gc.width, gc.height)
      gg.filter = 'none'
      this.glow = gc
    } else this.glow = blurCopy(pad, 22, 0.25)
    this.mean = m === 'off' ? [0, 0, 0] : m === 'blank' || m === 'loose' ? GREY : meanOf(this.buf)
    this.lum = m === 'off' ? 0 : (0.3 * this.mean[0] + 0.55 * this.mean[1] + 0.15 * this.mean[2]) / 255
    return true
  }

  /** 0..1, how much the tube is lit now (power animations) */
  power(now: number) {
    if (now >= this.offAt && this.offAt > this.onAt) return Math.max(0, 1 - (now - this.offAt) / 900)
    return now - this.onAt < 0 ? 0 : 1
  }

  /** draw the glass at r (design px, in the current transform) */
  draw(g: CanvasRenderingContext2D, now: number, r: Rect, dpr: number) {
    const w = r.x1 - r.x0
    const h = r.y1 - r.y0
    const cx = (r.x0 + r.x1) / 2
    const cy = (r.y0 + r.y1) / 2
    this.vig ??= this.bakeVignette(w, h, dpr)
    g.save()
    glassPath(g, r)
    g.clip()
    g.fillStyle = '#07080A'
    g.fillRect(r.x0, r.y0, w, h)
    const on = now - this.onAt
    const off = now - this.offAt
    const isOff = this.offAt > this.onAt
    g.imageSmoothingEnabled = true
    let glowK = 1
    if (!isOff && this.mode !== 'off') {
      if (this.reduced) {
        g.globalAlpha = Math.min(1, on / 300)
        this.drawPicture(g, r, now)
        g.globalAlpha = 1
        glowK = Math.min(1, on / 300)
      } else if (on < 180) {
        // a white line that opens to full height
        const k = Math.max(0.012, on / 180)
        const ph = h * k
        g.drawImage(this.buf, r.x0, cy - ph / 2, w, ph)
        g.globalCompositeOperation = 'lighter'
        g.fillStyle = `rgba(255,255,255,${0.9 * (1 - k * 0.6)})`
        g.fillRect(r.x0, cy - ph / 2, w, ph)
        g.globalCompositeOperation = 'source-over'
        glowK = k
      } else {
        this.drawPicture(g, r, now)
        if (on < 480) {
          g.globalCompositeOperation = 'lighter'
          g.fillStyle = `rgba(255,255,255,${0.32 * (1 - (on - 180) / 300)})`
          g.fillRect(r.x0, r.y0, w, h)
          g.globalCompositeOperation = 'source-over'
        }
      }
    } else if (isOff && off < 920) {
      glowK = 0
      if (this.reduced) {
        g.globalAlpha = Math.max(0, 1 - off / 400)
        this.drawPicture(g, r, now)
        g.globalAlpha = 1
      } else if (off < 110) {
        // the picture collapses to a line, going white
        const k = 1 - off / 110
        const ph = Math.max(1.5, h * k * k)
        g.drawImage(this.buf, r.x0, cy - ph / 2, w, ph)
        g.globalCompositeOperation = 'lighter'
        g.fillStyle = `rgba(255,255,255,${0.85 * (1 - k)})`
        g.fillRect(r.x0, cy - ph / 2, w, ph)
        g.globalCompositeOperation = 'source-over'
        glowK = k
      } else {
        // the line shrinks to a dot, which fades
        const t = off - 110
        const lw = t < 210 ? lerpN(w * 0.98, 3, (t / 210) ** 1.4) : 3
        const a = t < 210 ? 1 : Math.max(0, 1 - (t - 210) / 600)
        const lh = t < 210 ? 2.2 : 3
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(lw / 2, 8))
        gr.addColorStop(0, `rgba(255,255,255,${0.35 * a})`)
        gr.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = gr
        g.save()
        g.translate(cx, cy)
        g.scale(1, Math.min(1, 14 / Math.max(lw, 14)))
        g.translate(-cx, -cy)
        g.fillRect(cx - lw, cy - lw, lw * 2, lw * 2)
        g.restore()
        g.fillStyle = `rgba(255,255,255,${a})`
        g.beginPath()
        g.ellipse(cx, cy, lw / 2, lh / 2, 0, 0, Math.PI * 2)
        g.fill()
      }
    }
    // the tube's bulge: the outer tenth a little darker; and one broad streak of room light
    g.drawImage(this.vig, r.x0, r.y0, w, h)
    // a soft elliptical streak (radial gradient in a squashed, tilted frame: no hard edge)
    g.save()
    g.translate(r.x0 + w * 0.24, r.y0 + h * 0.17)
    g.rotate(-0.42)
    g.scale(1, 0.34)
    const st = g.createRadialGradient(0, 0, 0, 0, 0, w * 0.38)
    st.addColorStop(0, 'rgba(255,255,255,0.08)')
    st.addColorStop(0.55, 'rgba(255,255,255,0.05)')
    st.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = st
    g.fillRect(-w * 0.4, -w * 0.4, w * 0.8, w * 0.8)
    g.restore()
    g.restore()
    // glow spilling onto the bezel
    const pw = this.power(now) * glowK
    if (pw > 0.01 && this.mode !== 'off') {
      g.save()
      g.globalCompositeOperation = 'lighter'
      g.globalAlpha = 0.3 * pw
      g.drawImage(this.glow, r.x0 - w * 0.33, r.y0 - h * 0.33, w * 1.66, h * 1.66)
      g.restore()
    }
  }

  private drawPicture(g: CanvasRenderingContext2D, r: Rect, now: number) {
    const w = r.x1 - r.x0
    const h = r.y1 - r.y0
    if (now < this.rollUntil && !this.reduced) {
      // a slap: the picture jumps and rolls
      const k = (this.rollUntil - now) / 400
      const off = ((1 - k) * h * 1.3) % h
      const jx = Math.sin(now * 0.09) * 4 * k
      g.drawImage(this.buf, r.x0 + jx, r.y0 + off, w, h)
      g.drawImage(this.buf, r.x0 + jx, r.y0 + off - h, w, h)
      g.fillStyle = '#050505'
      g.fillRect(r.x0, r.y0 + off - 4, w, 5)
    } else g.drawImage(this.buf, r.x0, r.y0, w, h)
  }

  private bakeVignette(w: number, h: number, dpr: number) {
    const c = makeCanvas(w * dpr, h * dpr)
    const g = ctx2d(c)
    g.scale(dpr, dpr)
    const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.55)
    gr.addColorStop(0, 'rgba(0,0,0,0)')
    gr.addColorStop(0.6, 'rgba(0,0,0,0.12)')
    gr.addColorStop(1, 'rgba(0,0,0,0.5)')
    g.fillStyle = gr
    g.fillRect(0, 0, w, h)
    return c
  }
}

const lerpN = (a: number, b: number, t: number) => a + (b - a) * t

/** the glass: a rounded rectangle whose sides bulge a little (a tube, not a flat panel) */
export function glassPath(g: CanvasRenderingContext2D, r: Rect, inset = 0) {
  const x0 = r.x0 + inset
  const y0 = r.y0 + inset
  const x1 = r.x1 - inset
  const y1 = r.y1 - inset
  const q = 18
  const b = 3
  g.beginPath()
  g.moveTo(x0 + q, y0)
  g.quadraticCurveTo((x0 + x1) / 2, y0 - b, x1 - q, y0)
  g.quadraticCurveTo(x1, y0, x1, y0 + q)
  g.quadraticCurveTo(x1 + b, (y0 + y1) / 2, x1, y1 - q)
  g.quadraticCurveTo(x1, y1, x1 - q, y1)
  g.quadraticCurveTo((x0 + x1) / 2, y1 + b, x0 + q, y1)
  g.quadraticCurveTo(x0, y1, x0, y1 - q)
  g.quadraticCurveTo(x0 - b, (y0 + y1) / 2, x0, y0 + q)
  g.quadraticCurveTo(x0, y0, x0 + q, y0)
  g.closePath()
}
