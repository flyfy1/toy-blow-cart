// Blow on It: the design space and small helpers. Design px are CSS px on a 390 x 844 phone, seen from the front and
// a little above. The television is the light: everything else is dim and lit from it.

export const DESIGN_W = 390
export const DESIGN_H = 844

export type Rect = { x0: number; y0: number; x1: number; y1: number }
/** the 14-inch set and its screen */
export const TV: Rect = { x0: 35, y0: 96, x1: 355, y1: 380 }
export const SCREEN: Rect = { x0: 60, y0: 124, x1: 292, y1: 298 }
/** the cabinet: its top from the wall back to its front edge, then the front face */
export const CAB_TOP = 372
export const CAB_EDGE = 606
/** the console: back edge of the top face, the front top edge, the bottom */
export const CON = { x0: 85, x1: 305, back: 430, edge: 478, bottom: 524, inset: 9 }
/** the slot on the console's top face (centre and opening) */
export const SLOT = { x: 195, y: 452, w: 98 }
/** the cartridge standing in the slot: 90 px wide, 50 px showing */
export const CART_SET = { w: 90, show: 50 }
/** power switch, reset button, lamp (design px, top face / front face) */
export const POWER = { x: 122, y: 452 }
export const RESET = { x: 268, y: 452 }
export const LAMP = { x: 108, y: 496 }
/** the cartridge in the blow view */
export const CART_BLOW = { x0: 45, x1: 345, board0: 330, body0: 372, y1: 640 }
export const BOARD = { x0: 60, x1: 330 }
export const PITCH = 9
export const CONTACT_W = 6
export const CONTACT_Y0 = 334
export const CONTACT_Y1 = 368
/** contact i's centre (design x) and the jet position under a finger at design x */
export const contactX = (i: number) => BOARD.x0 + PITCH * i + PITCH / 2
export const jetX = (fx: number) => (fx - contactX(0)) / PITCH

export interface View {
  /** design px to CSS px */
  s: number
  ox: number
  oy: number
  w: number
  h: number
  dpr: number
  desktop: boolean
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
export const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
export const easeOut = (t: number) => 1 - (1 - t) ** 3

/** Small seeded RNG so baked textures are the same on every load. */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let x = a
    x = Math.imul(x ^ (x >>> 15), x | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}

/** smooth value noise in 0..1 (lattice hash, smoothstep between), for uneven yellowing and grime */
export function valueNoise(seed: number) {
  const hsh = (x: number, y: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  return (x: number, y: number) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const fx = x - xi
    const fy = y - yi
    const u = fx * fx * (3 - 2 * fx)
    const v = fy * fy * (3 - 2 * fy)
    const a = hsh(xi, yi)
    const b = hsh(xi + 1, yi)
    const c = hsh(xi, yi + 1)
    const d = hsh(xi + 1, yi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
  }
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  return c
}

export const ctx2d = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: false })!

/** Canvas `filter` (blur, brightness) is missing in older Safari: there a setter is ignored, so check it sticks. */
export const CAN_FILTER = (() => {
  if (new URLSearchParams(location.search).has('nofilter')) return false
  if (typeof CanvasRenderingContext2D === 'undefined' || !('filter' in CanvasRenderingContext2D.prototype)) return false
  try {
    const g = document.createElement('canvas').getContext('2d')!
    g.filter = 'blur(2px)'
    return g.filter === 'blur(2px)'
  } catch {
    return false
  }
})()

/** A blurred copy of `src` (blur in src px): through `filter` where there is one, else by shrinking and stretching. */
export function blurCopy(src: HTMLCanvasElement, px: number, scale = 1): HTMLCanvasElement {
  const w = Math.max(1, Math.round(src.width * scale))
  const h = Math.max(1, Math.round(src.height * scale))
  const out = makeCanvas(w, h)
  const g = ctx2d(out)
  if (CAN_FILTER) {
    g.filter = `blur(${px * scale}px)`
    g.drawImage(src, 0, 0, w, h)
    return out
  }
  const k = Math.max(2, px)
  const tiny = makeCanvas(src.width / k, src.height / k)
  const tg = ctx2d(tiny)
  tg.imageSmoothingQuality = 'high'
  tg.drawImage(src, 0, 0, tiny.width, tiny.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(tiny, 0, 0, w, h)
  return out
}

/** a rounded rectangle path */
export function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + q, y)
  g.arcTo(x + w, y, x + w, y + h, q)
  g.arcTo(x + w, y + h, x, y + h, q)
  g.arcTo(x, y + h, x, y, q)
  g.arcTo(x, y, x + w, y, q)
  g.closePath()
}

export const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
export const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
export const rgb = (c: [number, number, number], a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`
