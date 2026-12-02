// Blow on It / 吹卡带: the contact model (spec section 3). Thirty gold contacts, each with dust d in 0..1. A breath is
// a jet centred on contact position x with strength s; each frame every contact loses dust by
// d <- d * exp(-3.2 * k * s * g * dt), g = exp(-(i - x)^2 / 18), k = 0.3 under the hair. The screen's column i is
// garbled while contact i is dirty (d > 0.22). Pure and deterministic, so the unit test and the game run the same code.

export const N = 30
export const DIRTY = 0.22
/** a touch breath: full strength for 1.15 s, falling to 0 over the last 0.25 s */
export const BREATH = 1.4
export const BREATH_FALL = 0.25
/** breathing in between breaths: nothing happens */
export const INHALE = 0.5
export const WET = 0.45
/** moisture added per second of breath, and dried per second */
export const WET_ADD = 0.1
export const WET_DRY = 0.05
export const STEP = 1 / 60

export type Dust = 'light' | 'medium' | 'heavy' | 'hair'
export type Out = 'loose' | 'clean' | 'wet' | 'light' | 'garbled' | 'blank'

export const fract = (v: number) => v - Math.floor(v)
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** the spec's hash: fract(sin(i * 127.1 + s * 311.7) * 43758.5453) */
export const h = (i: number, s: number) => fract(Math.sin(i * 127.1 + s * 311.7) * 43758.5453)

export const DUST: Record<Dust, { base: number; v: number; seed: number }> = {
  light: { base: 0.5, v: 0.12, seed: 1 },
  medium: { base: 0.7, v: 0.12, seed: 2 },
  heavy: { base: 0.9, v: 0.08, seed: 3 },
  hair: { base: 0.7, v: 0.12, seed: 4 },
}

export function initDust(kind: Dust, seed = DUST[kind].seed): Float64Array {
  const { base, v } = DUST[kind]
  const d = new Float64Array(N)
  for (let i = 0; i < N; i++) d[i] = clamp(base + (h(i, seed) - 0.5) * 2 * v, 0, 1)
  return d
}

/** strength of a touch breath t seconds in */
export const touchS = (t: number) => clamp((BREATH - t) / BREATH_FALL, 0, 1)

export class Contacts {
  d: Float64Array
  /** the first contact under the hair (three in a row), or -1 */
  hair: number
  m = 0
  /** the dust each contact started with (the drawing shows how much of it is gone) */
  d0: Float64Array
  constructor(d: Float64Array, hair = -1) {
    this.d = d
    this.d0 = Float64Array.from(d)
    this.hair = hair
  }
  static of(kind: Dust, hair = 11) {
    return new Contacts(initDust(kind), kind === 'hair' ? hair : -1)
  }
  underHair(i: number) {
    return this.hair >= 0 && i >= this.hair && i < this.hair + 3
  }
  /** one step of the jet; returns the dust removed (sum over contacts), for the specks */
  blow(x: number, s: number, dt: number, out?: Float64Array): number {
    let gone = 0
    if (s <= 0) return 0
    for (let i = 0; i < N; i++) {
      const g = Math.exp(-((i - x) ** 2) / 18)
      if (g < 1e-4) {
        if (out) out[i] = 0
        continue
      }
      const k = this.underHair(i) ? 0.3 : 1
      const before = this.d[i]
      this.d[i] = before * Math.exp(-3.2 * k * s * g * dt)
      const r = before - this.d[i]
      if (out) out[i] = r
      gone += r
    }
    this.m += WET_ADD * dt
    return gone
  }
  dry(dt: number) {
    this.m = Math.max(0, this.m - WET_DRY * dt)
  }
  dirty(i: number) {
    return this.d[i] > DIRTY
  }
  /** b: the dirty contacts */
  count() {
    let b = 0
    for (let i = 0; i < N; i++) if (this.d[i] > DIRTY) b++
    return b
  }
  /** the result at switch-on */
  result(seated: boolean): Out {
    return resultOf(seated, this.count(), this.m)
  }
}

export function resultOf(seated: boolean, b: number, m: number): Out {
  if (!seated) return 'loose'
  if (b === 0) return m > WET ? 'wet' : 'clean'
  if (b <= 4) return 'light'
  if (b <= 12) return 'garbled'
  return 'blank'
}

/** a scripted breath: x as a function of t (0..1.4 s), stepped at 60 a second through the same code as the game */
export function breathe(c: Contacts, x: (t: number) => number, dur = BREATH, dt = STEP) {
  const n = Math.round(dur / dt)
  for (let j = 0; j < n; j++) {
    const t = j * dt
    c.blow(x(t), touchS(t), dt)
  }
}

/** the paths of the table: sweeps out and back, and holds */
export const sweepOut = (t: number) => -2 + (34 * t) / BREATH
export const sweepBack = (t: number) => 32 - (34 * t) / BREATH
export const hold = (x: number) => () => x
/** the n-th sweep of a series (0: out, 1: back, 2: out …) */
export const sweep = (n: number) => (n % 2 ? sweepBack : sweepOut)
