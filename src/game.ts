// Blow on It / 吹卡带: an old television, a console gone yellow, and a cartridge that will not start. Take it out,
// blow across its contacts, push it back in all the way, switch on. The screen's garbled columns are the dirty
// contacts, so the picture says where to blow. 「好了。原理不明。」
import { CART_BLOW, CART_SET, DESIGN_H, DESIGN_W, LAMP, POWER, RESET, SCREEN, SLOT, TV, type View, blurCopy, clamp, contactX, ctx2d, easeInOut, jetX, lerp, makeCanvas } from './geom'
import { BREATH, Contacts, type Dust, INHALE, N, type Out, STEP, hold, initDust, sweep, sweepOut, touchS } from './model'
import { type CartSprite, bakeCartBlow, bakeCartSlot, drawContacts } from './cart'
import { bakeSet } from './scene'
import { type Game, type Lang, Tube, bakeTitle } from './screen'
import { haptic, runLoop, setupCanvas } from './engine/juice'
import { live, offer, peakEvery, sharePeak } from './share'
import { act, track } from './analytics'
import { sound } from './sound'
import type { Mic } from './mic'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const DEV = import.meta.env.DEV

// ?seed=<n> makes every random choice repeatable (dev, and the gate stills)
if (Q.has('seed') && (DEV || SHOT)) {
  let a = Number(Q.get('seed')) >>> 0 || 1
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const DUST_OF: Record<Game, Dust> = { 1: 'light', 2: 'medium', 3: 'heavy', 4: 'hair', 5: 'medium' }
/** the zoom between the views (ms) */
const ZOOM_MS = 280
/** the drag that takes the cartridge out / puts it back (design px) */
const PULL = 60
/** the last stretch of the slot resists */
const RESIST = 12
/** a cartridge put back sits this high until pushed */
const LOOSE_LIFT = 12
/** the blow view sits this much higher than the set view (design px): the cartridge fills the frame */
const BLOW_UP = 64
/** the ball of dust on the cabinet, beside the console (design px) */
const DUSTBALL = { x: 326, y: 574 }

export type ViewName = 'set' | 'blow'
export interface GameHooks {
  onCount(breaths: number, fixed: number): void
  onLine(key: string | null, vars?: Record<string, string | number>, ms?: number): void
  onView(v: ViewName): void
  onReady(): void
  onFirst(): void
}
export interface GameApi {
  putBack(): void
  /** the marker on cartridge 1's label (the typed name, or a lender's) */
  setNamed(marker: string): void
  /** the microphone on (a Mic) or off (null) */
  setMic(m: Mic | null): void
  dispose(): void
}

type Speck = { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number }

export function startGame(canvas: HTMLCanvasElement, hooks: GameHooks, opts: { lang: Lang; cousin: string; named: string }): GameApi {
  const view: View = { s: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1, desktop: false }
  /** the blow view's vertical offset */
  let oyBlow = 0
  const dprCap = (DEV || SHOT) && Q.get('dpr') ? Number(Q.get('dpr')) : 2
  let R = 2
  let setBg: HTMLCanvasElement | null = null
  let blowBg: HTMLCanvasElement | null = null
  const tube = new Tube()
  tube.reduced = REDUCED

  // ---------- the cartridges ----------
  let order: Game[] = [1, 2, 3, 4, 5]
  let cur = 0
  let round = 0
  /** dust kind per cartridge this round (reassigned each round; the hair stays on the cousin's, on other contacts) */
  let dustOf: Record<Game, Dust> = { ...DUST_OF }
  let hairAt = 11
  const game = () => order[cur]
  let carts = new Map<Game, Contacts>()
  const contacts = () => {
    const gm = game()
    let c = carts.get(gm)
    if (!c) {
      const kind = dustOf[gm]
      // round 0 uses the spec's generator exactly; later rounds vary the seed
      const d = round === 0 ? initDust(kind) : initDust(kind, 10 + round * 7 + gm)
      c = new Contacts(d, kind === 'hair' ? hairAt : -1)
      carts.set(gm, c)
    }
    return c
  }
  const sprites = new Map<string, CartSprite>()
  const titles = new Map<string, HTMLCanvasElement>()
  const marker = (gm: Game) => (gm === 4 ? opts.cousin : gm === 1 ? opts.named : '')
  const sprite = (kind: 'slot' | 'blow', gm: Game) => {
    const k = `${kind}${gm}`
    let s = sprites.get(k)
    if (!s) {
      s = kind === 'slot' ? bakeCartSlot((R * CART_SET.w) / (CART_BLOW.x1 - CART_BLOW.x0), gm, opts.lang, marker(gm)) : bakeCartBlow(R, gm, opts.lang, marker(gm))
      sprites.set(k, s)
    }
    return s
  }
  const title = (gm: Game) => {
    const k = `${gm}${opts.lang}`
    let t = titles.get(k)
    if (!t) titles.set(k, (t = bakeTitle(gm, opts.lang)))
    return t
  }

  // ---------- state ----------
  let vname: ViewName = 'set'
  /** 0 the set view, 1 the blow view */
  let z = 0
  let zFrom = 0
  let zAt = -1e9
  /** how far the cartridge stands out of the slot (design px): 0 seated */
  let lift = 0
  let seated = true
  let power = false
  let result: Out | null = null
  /** this cartridge has booted clean (taking it out brings the next one) */
  let cartFixed = false
  /** Mum switched the set off: the next switch-on starts a new round */
  let mumOff = false
  /** the cartridge has been out since the last boot */
  let moved = false
  // counts (this visit)
  let breaths = 0
  let breathsOut = 0
  let fixed = 0
  let fixedRound = 0
  let boots = 0
  let slaps = 0
  let slapsBoot = 0
  let dizzyN = 0
  let cleanN = 0
  let micUsed = false
  // the breath
  let fingerDown = false
  let fingerX = 195
  let breathT = -1
  let inhaleT = 0
  let jet = 14.5
  let jetS = 0
  let breathGone = 0
  let breathStarts: number[] = []
  let swimUntil = -1e9
  let mic: Mic | null = null
  let micOn = false
  let micX = -2
  let micDir = 1
  const specks: Speck[] = []
  const spawnAcc = new Float64Array(N)
  const removed = new Float64Array(N)
  let frozenNow = -1
  // the dust ball (from the first breath on) and its roll
  let rollAt = -1e9
  let ballX = 0
  // lines: a queue, each key once per visit
  const said = new Set<string>()
  const lineQ: { key: string; vars: Record<string, string | number>; ms: number }[] = []
  let lineUntil = 0
  const say = (key: string, vars: Record<string, string | number> = {}, ms = 3400) => {
    if (SHOT || said.has(key)) return
    said.add(key)
    lineQ.push({ key, vars, ms })
  }
  const timers: number[] = []
  const later = (ms: number, f: () => void) => timers.push(window.setTimeout(f, ms))

  const { stage, dispose: disposeCanvas } = setupCanvas(
    canvas,
    (s) => {
      view.w = s.w
      view.h = s.h
      view.dpr = s.dpr
      view.desktop = s.w > s.h * 1.1
      if (view.desktop) {
        view.s = Math.min(1.5, s.h / 600, s.w / 640)
        view.ox = (s.w - DESIGN_W * view.s) / 2
        view.oy = s.h / 2 - 352 * view.s
        oyBlow = s.h / 2 - 470 * view.s
      } else {
        view.s = Math.min(s.w / DESIGN_W, s.h / DESIGN_H)
        view.ox = (s.w - DESIGN_W * view.s) / 2
        view.oy = (s.h - DESIGN_H * view.s) / 2
        oyBlow = view.oy - BLOW_UP * view.s
      }
      if (SHOT === 'og' && s.w > s.h) {
        // the 1200 x 630 share picture: the set on the right, the name on the left (App)
        view.desktop = false
        view.s = s.h / 560
        view.ox = s.w * 0.7 - 195 * view.s
        view.oy = s.h / 2 - 345 * view.s
      }
      R = Math.min(dprCap, view.s * view.dpr)
      setBg = bakeSet(view, view.desktop)
      blowBg = null
      sprites.clear()
    },
    dprCap,
  )
  const g = stage.ctx

  /** the set view as drawn now, blurred and darkened: the blow view's background */
  function bakeBlowBg(now: number) {
    const c = makeCanvas(canvas.width, canvas.height)
    const bg = ctx2d(c)
    drawSet(bg, now, false)
    const b = blurCopy(c, 7 * view.dpr * view.s, 0.5)
    const out = makeCanvas(canvas.width, canvas.height)
    const og = ctx2d(out)
    og.drawImage(b, 0, 0, out.width, out.height)
    og.fillStyle = 'rgba(0,0,0,0.6)'
    og.fillRect(0, 0, out.width, out.height)
    blowBg = out
  }

  const T = (gc: CanvasRenderingContext2D, oy = view.oy) => gc.setTransform(view.s * view.dpr, 0, 0, view.s * view.dpr, view.ox * view.dpr, oy * view.dpr)
  /** design px to CSS px in the set view (for the portal bubbles) */
  const css = (x: number, y: number) => [view.ox + x * view.s, view.oy + y * view.s] as const

  // ---------- drawing ----------
  function drawSet(gc: CanvasRenderingContext2D, now: number, withCart = true) {
    gc.setTransform(1, 0, 0, 1, 0, 0)
    gc.drawImage(setBg!, 0, 0)
    T(gc)
    // the room is lit by the picture
    const pw = tube.power(now) * tube.lum
    if (pw > 0.01) {
      const [r, gg, b] = tube.mean
      gc.save()
      gc.globalCompositeOperation = 'lighter'
      const pool = gc.createRadialGradient(176, 330, 20, 176, 380, 330)
      pool.addColorStop(0, `rgba(${r | 0},${gg | 0},${b | 0},${0.16 * pw})`)
      pool.addColorStop(1, `rgba(${r | 0},${gg | 0},${b | 0},0)`)
      gc.fillStyle = pool
      gc.fillRect(-200, TV.y0 - 40, 790, 520)
      gc.restore()
    }
    tube.draw(gc, now, SCREEN, view.dpr * view.s)
    if (withCart && z < 1 && (vname === 'set' || z < 0.5)) drawSlotCart(gc)
    // the power slider and the lamp
    const kx = POWER.x + (power ? 6 : -6)
    gc.fillStyle = 'rgba(0,0,0,0.4)'
    gc.fillRect(kx - 6, POWER.y - 3.5, 13, 8)
    gc.fillStyle = '#4A4845'
    gc.fillRect(kx - 6.5, POWER.y - 4.5, 13, 8)
    gc.fillStyle = 'rgba(255,255,255,0.16)'
    gc.fillRect(kx - 6.5, POWER.y - 4.5, 13, 0.8)
    for (let k = -2; k <= 2; k++) {
      gc.fillStyle = 'rgba(0,0,0,0.35)'
      gc.fillRect(kx + k * 2.2 - 0.4, POWER.y - 2.5, 0.8, 4.5)
    }
    gc.beginPath()
    gc.arc(LAMP.x, LAMP.y, 2.4, 0, Math.PI * 2)
    gc.fillStyle = power ? '#FF3A2A' : '#4A1612'
    gc.fill()
    if (power) {
      const lg = gc.createRadialGradient(LAMP.x, LAMP.y, 0, LAMP.x, LAMP.y, 10)
      lg.addColorStop(0, 'rgba(255,60,40,0.5)')
      lg.addColorStop(1, 'rgba(255,60,40,0)')
      gc.fillStyle = lg
      gc.fillRect(LAMP.x - 10, LAMP.y - 10, 20, 20)
    }
    if (breaths > 0 || SHOT === 'dust') drawDustBall(gc, now)
  }

  /** a ball of dust and fluff: grey, soft, a hair or two */
  function drawDustBall(gc: CanvasRenderingContext2D, now: number) {
    const t = clamp((now - rollAt) / 500, 0, 1)
    const k = REDUCED ? 1 : t
    const x = DUSTBALL.x + ballX - 9 * (1 - easeInOut(k))
    const rot = (x - DUSTBALL.x) * 0.12
    gc.save()
    gc.translate(x, DUSTBALL.y)
    gc.fillStyle = 'rgba(0,0,0,0.35)'
    gc.beginPath()
    gc.ellipse(1, 6, 9, 2.4, 0, 0, Math.PI * 2)
    gc.fill()
    gc.rotate(rot)
    const gr = gc.createRadialGradient(-2, -2, 1, 0, 0, 8)
    gr.addColorStop(0, 'rgba(176,170,158,0.95)')
    gr.addColorStop(0.7, 'rgba(130,124,114,0.8)')
    gr.addColorStop(1, 'rgba(120,114,104,0)')
    gc.fillStyle = gr
    gc.beginPath()
    gc.arc(0, 0, 8, 0, Math.PI * 2)
    gc.fill()
    gc.strokeStyle = 'rgba(190,184,172,0.55)'
    gc.lineWidth = 0.5
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      gc.beginPath()
      gc.moveTo(Math.cos(a) * 5, Math.sin(a) * 5)
      gc.lineTo(Math.cos(a + 0.3) * 9.5, Math.sin(a + 0.3) * 9)
      gc.stroke()
    }
    gc.strokeStyle = 'rgba(30,24,20,0.7)'
    gc.lineWidth = 0.45
    gc.beginPath()
    gc.moveTo(-6, 2)
    gc.quadraticCurveTo(0, -7, 9, -1)
    gc.stroke()
    gc.restore()
  }

  function drawSlotCart(gc: CanvasRenderingContext2D) {
    const sp = sprite('slot', game())
    const k = CART_SET.w / (CART_BLOW.x1 - CART_BLOW.x0)
    const top = SLOT.y - CART_SET.show - lift
    // its shadow falls toward us, on the plate
    gc.fillStyle = 'rgba(6,4,4,0.35)'
    gc.fillRect(SLOT.x - CART_SET.w / 2 + 2, SLOT.y + 3, CART_SET.w - 4, 4)
    gc.save()
    gc.beginPath()
    gc.rect(SLOT.x - 80, top - 20, 160, SLOT.y + 1 - (top - 20))
    gc.clip()
    gc.drawImage(sp.c, SLOT.x - CART_SET.w / 2 + sp.x0 * k, top + sp.y0 * k, sp.w * k, sp.h * k)
    const sg = gc.createLinearGradient(0, SLOT.y - 10, 0, SLOT.y + 1)
    sg.addColorStop(0, 'rgba(8,4,2,0)')
    sg.addColorStop(1, 'rgba(8,4,2,0.55)')
    gc.fillStyle = sg
    gc.fillRect(SLOT.x - CART_SET.w / 2, SLOT.y - 10, CART_SET.w, 11)
    gc.restore()
  }

  function drawBlow(gc: CanvasRenderingContext2D, now: number, a: number) {
    gc.setTransform(1, 0, 0, 1, 0, 0)
    if (!blowBg) bakeBlowBg(now)
    gc.globalAlpha = a
    gc.drawImage(blowBg!, 0, 0)
    // the screen behind still glows through the blur
    const pw = tube.power(now) * tube.lum
    if (pw > 0.01) {
      T(gc)
      const [r, gg, b] = tube.mean
      gc.globalCompositeOperation = 'lighter'
      const gl = gc.createRadialGradient(176, 211, 10, 176, 230, 230)
      gl.addColorStop(0, `rgba(${r | 0},${gg | 0},${b | 0},${0.22 * pw * a})`)
      gl.addColorStop(1, `rgba(${r | 0},${gg | 0},${b | 0},0)`)
      gc.fillStyle = gl
      gc.fillRect(-60, 0, 510, 480)
      gc.globalCompositeOperation = 'source-over'
    }
    T(gc, lerp(view.oy, oyBlow, a))
    const sp = sprite('blow', game())
    // the cartridge comes up out of the slot and toward us
    const k = lerp(0.55, 1, easeInOut(a))
    const cy = lerp(SLOT.y - 60 + BLOW_UP * (1 - a), 485, easeInOut(a))
    gc.translate(195, cy)
    gc.scale(k, k)
    gc.translate(-195, -485)
    gc.drawImage(sp.c, sp.x0, sp.y0, sp.w, sp.h)
    const c = contacts()
    drawContacts(gc, c.d, c.d0, c.hair, c.m, 300 + game() + round * 17)
    gc.globalAlpha = 1
    // the breath: a faint haze over the jet, and the dust it lifts
    if (jetS > 0.01) {
      const x = contactX(jet)
      const hz = gc.createRadialGradient(x, CART_BLOW.board0 + 8, 2, x, CART_BLOW.board0 + 2, 46)
      hz.addColorStop(0, `rgba(235,238,240,${0.13 * jetS})`)
      hz.addColorStop(1, 'rgba(235,238,240,0)')
      gc.fillStyle = hz
      gc.fillRect(x - 50, CART_BLOW.board0 - 46, 100, 100)
    }
    if (specks.length) {
      // lit by the television behind: tinted with the picture's mean colour, brought up to a lit level
      const [mr, mg, mb] = tube.lum > 0.02 ? tube.mean : [150, 150, 160]
      const kk = 225 / Math.max(1, mr, mg, mb)
      const cr = 185 * 0.4 + mr * kk * 0.6
      const cg = 178 * 0.4 + mg * kk * 0.6
      const cb = 163 * 0.4 + mb * kk * 0.6
      for (const p of specks) {
        const t = p.life / p.max
        const s = p.s * (0.35 + 0.65 * t)
        gc.fillStyle = `rgba(${Math.min(255, cr) | 0},${Math.min(255, cg) | 0},${Math.min(255, cb) | 0},${Math.min(1, t * 1.4) * 0.9})`
        gc.fillRect(p.x - s / 2, p.y - s / 2, s, s)
      }
    }
  }

  function render(now: number) {
    tube.compose(now)
    if (z < 1) drawSet(g, now)
    if (z > 0) drawBlow(g, now, z)
    // dizzy: the picture swims (the canvas itself moves; nothing is redrawn for it)
    if (now < swimUntil && !REDUCED) {
      const t = now / 1000
      const k = Math.min(1, (swimUntil - now) / 600)
      canvas.style.transform = `translate(${Math.sin(t * 2.3) * 7 * k}px, ${Math.sin(t * 1.7) * 5 * k}px) rotate(${Math.sin(t * 1.9) * 1.1 * k}deg) scale(${1 + 0.02 * k})`
    } else if (canvas.style.transform) canvas.style.transform = ''
  }

  // ---------- the model in time ----------
  function canBreathe(now: number) {
    return vname === 'blow' && z >= 1 && now >= swimUntil
  }

  function stepBreath(dt: number, now: number) {
    const c = contacts()
    if (!canBreathe(now)) {
      if (breathT >= 0) endBreath(now)
      jetS = 0
    } else if (micOn && mic) {
      // the microphone: s is the blowing; x is the finger, or sweeps by itself at 24 contacts a second
      const s = mic.level()
      if (fingerDown) jet = clamp(jetX(fingerX), -3, N + 2)
      else {
        micX += micDir * 24 * dt
        if (micX > N + 1) micDir = -1
        if (micX < -2) micDir = 1
        jet = micX
      }
      if (s > 0) {
        if (breathT < 0) startBreath(now)
        if (breathT >= 0) {
          breathT += dt
          jetS = s
          breathGone += c.blow(jet, s, dt, removed)
          spawn()
        }
      } else if (breathT >= 0) endBreath(now)
    } else if (breathT >= 0) {
      breathT += dt
      const s = touchS(breathT)
      jet = clamp(jetX(fingerX), -3, N + 2)
      jetS = s
      breathGone += c.blow(jet, s, dt, removed)
      spawn()
      if (breathT >= BREATH) {
        endBreath(now)
        inhaleT = INHALE
        if (fingerDown) sound.inhale()
      }
    } else {
      jetS = 0
      if (inhaleT > 0) {
        inhaleT -= dt
        if (inhaleT <= 0 && fingerDown) startBreath(now)
      }
    }
    if (breathT < 0) c.dry(dt)
    sound.breath(micOn ? 0 : jetS)
  }

  function startBreath(now: number) {
    if (!canBreathe(now)) return
    // six breaths within 12 s: dizzy
    breathStarts = breathStarts.filter((t) => now - t < 12000)
    breathStarts.push(now)
    if (breathStarts.length >= 6) {
      breathStarts = []
      swimUntil = now + 2000
      dizzyN++
      breathT = -1
      jetS = 0
      if (!SHOT) {
        say('blow_l6')
        track('dizzy', { n: dizzyN })
      }
      return
    }
    breathT = 0
    breathGone = 0
    breaths++
    breathsOut++
    hooks.onCount(breaths, fixed)
  }

  function endBreath(_now: number) {
    if (breathT < 0) return
    breathT = -1
    jetS = 0
    if (breathGone > 0.001 && !SHOT) act('breath')
  }

  function spawn() {
    for (let i = 0; i < N; i++) {
      spawnAcc[i] += removed[i] * 28
      while (spawnAcc[i] >= 1) {
        spawnAcc[i] -= 1
        if (specks.length >= 120) specks.shift()
        const x = contactX(i) + (Math.random() - 0.5) * 7
        const away = Math.sign(i - jet) || (Math.random() < 0.5 ? -1 : 1)
        specks.push({
          x,
          y: 333 + Math.random() * 22,
          vx: away * (18 + Math.random() * 60) + (Math.random() - 0.5) * 20,
          vy: -(40 + Math.random() * 90),
          life: 0.8 * (0.6 + Math.random() * 0.4),
          max: 0.8,
          s: 1.8 + Math.random() * 2.6,
        })
      }
    }
  }

  function stepSpecks(dt: number) {
    let j = 0
    for (let i = 0; i < specks.length; i++) {
      const p = specks[i]
      p.life -= dt
      if (p.life <= 0) continue
      p.vx *= Math.pow(0.9, dt * 60 * 0.2)
      p.vy -= 14 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      specks[j++] = p
    }
    specks.length = j
  }

  function pumpLines(now: number) {
    if (now < lineUntil || !lineQ.length) return
    const l = lineQ.shift()!
    hooks.onLine(l.key, l.vars, l.ms)
    lineUntil = now + l.ms + 150
  }

  function step(dt: number, now: number) {
    if (zAt > -1e8) {
      const t = clamp((now - zAt) / (REDUCED ? 1 : ZOOM_MS), 0, 1)
      z = lerp(zFrom, vname === 'blow' ? 1 : 0, easeInOut(t))
      if (t >= 1) zAt = -1e9
    }
    stepBreath(dt, now)
    stepSpecks(dt)
    pumpLines(now)
    render(now)
  }

  // ---------- views, cartridges, power ----------
  function goView(v: ViewName, now = performance.now()) {
    if (v === vname) return
    vname = v
    zFrom = z
    zAt = now
    if (v === 'blow') {
      blowBg = null
      bakeBlowBg(now)
    }
    hooks.onView(v)
  }

  /** a new round after Mum: the cartridges in a new order, the dust reassigned, the hair on other contacts */
  function newRound() {
    round++
    mumOff = false
    fixedRound = 0
    const games: Game[] = [1, 2, 3, 4, 5]
    for (let i = games.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[games[i], games[j]] = [games[j], games[i]]
    }
    order = games
    cur = 0
    const kinds: Dust[] = ['light', 'medium', 'heavy', 'medium']
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
    }
    dustOf = { 1: kinds[0], 2: kinds[1], 3: kinds[2], 4: 'hair', 5: kinds[3] }
    let h = hairAt
    while (Math.abs(h - hairAt) < 5) h = 2 + Math.floor(Math.random() * 25)
    hairAt = h
    carts = new Map()
    cartFixed = false
    seated = true
    lift = 0
  }

  /** the set stays on while the cartridge is out (its last picture lights the dust); a tap on the switch after the
   *  cartridge went back in is a fresh boot */
  function takeOut(now = performance.now()) {
    if (mumOff) newRound()
    else if (cartFixed) {
      // a fixed cartridge goes back in the box; the next one comes out
      cur = (cur + 1) % order.length
      cartFixed = false
    }
    moved = true
    seated = false
    lift = PULL
    breathsOut = 0
    if (!SHOT) {
      sound.out()
      if (game() === 3) say('blow_l8', {}, 4200)
    }
    goView('blow', now)
  }

  function putBack(now = performance.now()) {
    if (breathT >= 0) endBreath(now)
    fingerDown = false
    press = null
    lift = LOOSE_LIFT
    seated = false
    goView('set', now)
  }

  function seat() {
    if (seated) return
    seated = true
    lift = 0
    if (!SHOT) {
      sound.seated()
      haptic(12)
    }
  }

  /** a tap on the slide switch: on; off; or, if the cartridge was out since the last boot, off and straight on */
  function tapPower(now: number) {
    if (!SHOT) {
      sound.power()
      haptic(6)
    }
    if (mumOff) {
      newRound()
      return switchPower(true, now + 120)
    }
    if (!power) return switchPower(true, now)
    if (moved) {
      switchPower(false, now)
      return switchPower(true, now + 160)
    }
    switchPower(false, now)
  }

  function switchPower(on: boolean, now = performance.now()) {
    power = on
    if (!on) {
      tube.offAt = now
      result = null
      if (!SHOT) sound.tvOff()
      return
    }
    moved = false
    slapsBoot = 0
    const c = contacts()
    result = c.result(seated)
    tube.onAt = now
    if (result === 'loose') tube.setMode('loose')
    else {
      tube.setPicture(title(game()))
      tube.setMode(result, Array.from(c.d, (d) => d > 0.22))
      if (result === 'wet') tube.wetAt = now
    }
    if (SHOT) return
    boots++
    act('boot')
    track('boot', { out: result, breaths: breathsOut, cart: game(), n: boots })
    hooks.onCount(breaths, fixed)
    const wait = Math.max(0, now - performance.now())
    later(wait, () => sound.tvOn())
    if (result === 'loose') say('blow_l3')
    else if (result === 'light' || result === 'garbled') {
      later(wait + 200, () => sound.garbled())
      if (breathsOut > 0 || breaths > 0) say('blow_l2', {}, 3800)
    } else if (result === 'wet') {
      say('blow_l4', {}, 3200)
      const at = tube.onAt
      later(wait + 3000, () => {
        // it dried: the same boot, now clean
        if (power && tube.onAt === at && result === 'wet') {
          result = 'clean'
          tube.setMode('clean')
          clean(false)
        }
      })
    } else if (result === 'clean') later(wait + 480, () => clean(false))
  }

  /** the picture came up clean (a boot, a wet one dried, or Dad's slap) */
  function clean(slapped: boolean) {
    if (cartFixed) return
    cartFixed = true
    fixed++
    fixedRound++
    cleanN++
    sound.clean()
    haptic(20)
    hooks.onCount(breaths, fixed)
    const gm = game()
    if (slapped) say('blow_l11')
    else say('blow_l1')
    if (gm === 1) say('blow_l7')
    if (gm === 4) say('blow_l9')
    if (gm === 5) say('blow_l10')
    if (fixed === 3) say('blow_l12', {}, 4200)
    // the card: the set view 0.5 s after the clean picture, focused on the screen
    const at = tube.onAt
    later(500, () => {
      if (!power || tube.onAt !== at) return
      const snap = snapshot()
      const peak = { snap, data: { b: breaths, c: fixed, s: slaps } }
      if (cleanN === 1 || gm === 4 || gm === 5) sharePeak('blow', peak)
      else peakEvery('blow', cleanN, peak)
    })
    // the fifth of a round: Mum switches the set off
    if (fixedRound >= 5) {
      later(4200, () => {
        if (!power) return
        say('blow_l13', {}, 3600)
        later(600, () => {
          switchPower(false)
          mumOff = true
          track('tv_off', { carts: fixed })
        })
      })
    }
  }

  function slap(now: number) {
    slaps++
    if (!SHOT) {
      sound.slap()
      haptic(15)
      act('slap')
    }
    let fixedNow = 0
    if (power && tube.mode !== 'off') {
      if (!REDUCED) tube.rollUntil = now + 400
      if (result === 'light') {
        slapsBoot++
        if (slapsBoot === 3) {
          // Dad's method: the third slap clears the garbled columns
          fixedNow = 1
          result = 'clean'
          tube.setMode('clean')
          later(420, () => clean(true))
        }
      }
    }
    if (SHOT) return
    track('slap', { fixed: fixedNow })
    // the portal to smash: only slaps after the third of the visit, so it never covers line 11
    if (slaps > 3) offer('blow', 'tv', () => (vname === 'set' ? css(195, TV.y1 + 4) : null), 450)
  }

  // ---------- input ----------
  const toDesign = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect()
    const oy = lerp(view.oy, oyBlow, z)
    return { x: (e.clientX - r.left - view.ox) / view.s, y: (e.clientY - r.top - oy) / view.s }
  }
  let press: null | { id: number; x: number; y: number; at: number; kind: 'cart' | 'blow'; seated0: boolean; lift0: number; started: boolean; lastY: number; lastT: number; v: number; bottomAt: number; maxLift: number } = null
  let touched = false
  let mouse = { x: -1, y: -1 }

  const onCart = (p: { x: number; y: number }) => p.x > CART_BLOW.x0 && p.x < CART_BLOW.x1 && p.y > CART_BLOW.body0 - 10 && p.y < CART_BLOW.y1

  function onDown(e: PointerEvent) {
    if (press || zAt > -1e8) return
    const p = toDesign(e)
    sound.unlock()
    if (!touched) {
      touched = true
      hooks.onFirst()
    }
    const now = performance.now()
    const base = { id: e.pointerId, x: p.x, y: p.y, at: now, seated0: seated, lift0: lift, started: false, lastY: p.y, lastT: now, v: 0, bottomAt: -1, maxLift: lift }
    if (vname === 'set') {
      const top = SLOT.y - CART_SET.show - lift
      if (p.x > SLOT.x - CART_SET.w / 2 - 12 && p.x < SLOT.x + CART_SET.w / 2 + 12 && p.y > top - 16 && p.y < SLOT.y + 8) {
        press = { ...base, kind: 'cart' }
        canvas.setPointerCapture?.(e.pointerId)
        return
      }
      if (Math.abs(p.x - POWER.x) < 22 && Math.abs(p.y - POWER.y) < 16) return tapPower(now)
      if (Math.abs(p.x - RESET.x) < 16 && Math.abs(p.y - RESET.y) < 15) {
        sound.reset()
        return say('blow_reset')
      }
      if (breaths > 0 && Math.hypot(p.x - (DUSTBALL.x + ballX), p.y - DUSTBALL.y) < 20) {
        // the ball of dust rolls a little; a second tap can offer the hole next door
        ballX = clamp(ballX + 9, -30, 40)
        rollAt = now
        sound.roll()
        return offer('blow', 'dust', () => (vname === 'set' ? css(DUSTBALL.x + ballX, DUSTBALL.y - 10) : null), 500)
      }
      if (p.x > TV.x0 && p.x < TV.x1 && p.y > TV.y0 - 10 && p.y < TV.y1) return slap(now)
      return
    }
    if (onCart(p)) {
      press = { ...base, kind: 'blow' }
      fingerDown = true
      fingerX = p.x
      canvas.setPointerCapture?.(e.pointerId)
    }
  }

  function onMove(e: PointerEvent) {
    if (e.pointerType === 'mouse') mouse = toDesign(e)
    if (!press || e.pointerId !== press.id) return
    const p = toDesign(e)
    const now = performance.now()
    const dy = p.y - press.y
    const dx = p.x - press.x
    if (press.kind === 'cart') {
      const was = lift
      lift = clamp(press.lift0 - dy, 0, PULL)
      press.maxLift = Math.max(press.maxLift, lift)
      const dt = Math.max(1, now - press.lastT) / 1000
      press.v = (press.lastY - p.y) / dt
      press.lastY = p.y
      press.lastT = now
      if (lift >= PULL) {
        press = null
        return takeOut(now)
      }
      // a seated cartridge stays seated through a small wobble
      if (press.seated0 && press.maxLift < 3) {
        lift = 0
        return
      }
      if (lift > 0) {
        seated = false
        press.bottomAt = -1
      }
      // pushing in: the last 12 px resist; it seats if it arrived fast, or if the finger is still pressing 0.15 s later
      if (lift <= 0 && was > 0 && !seated) {
        if (-press.v > 400) seat()
        else press.bottomAt = now
      }
      return
    }
    fingerX = p.x
    if (dy > 24 && dy > 2 * Math.abs(dx)) return putBack(now)
    if (!press.started && now - press.at >= 120 && dy < 12) {
      press.started = true
      if (breathT < 0 && inhaleT <= 0 && !micOn) startBreath(now)
    }
  }

  function onUp(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return
    if (press.kind === 'cart') {
      if (press.seated0 && press.maxLift < 3) lift = 0
      else if (!seated) {
        // let go part way: it settles on the slot's spring, not in
        lift = lift > RESIST ? LOOSE_LIFT : Math.max(lift, 2.5)
      }
    }
    press = null
    fingerDown = false
  }

  /** the 120 ms rule and the 0.15 s hold, checked each frame */
  function pollPress(now: number) {
    if (!press) return
    if (press.kind === 'blow' && !press.started && now - press.at >= 120) {
      press.started = true
      if (breathT < 0 && inhaleT <= 0 && !micOn) startBreath(now)
    }
    if (press.kind === 'cart' && press.bottomAt > 0 && lift <= 0 && now - press.bottomAt >= 150) seat()
  }

  // desktop: the space bar with the pointer over the cartridge is a breath
  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || vname !== 'blow' || (e.target as HTMLElement)?.tagName === 'INPUT') return
    e.preventDefault()
    if (e.type === 'keydown') {
      if (e.repeat || !onCart(mouse)) return
      sound.unlock()
      fingerDown = true
      fingerX = mouse.x
      if (breathT < 0 && inhaleT <= 0 && !micOn) startBreath(performance.now())
    } else fingerDown = false
  }

  /** dev: the cost of each frame (ms, CPU side) */
  const frameMs: number[] = []
  const stopLoop = runLoop((dt, now) => {
    if (frozenNow >= 0) return
    const t0 = DEV ? performance.now() : 0
    pollPress(now)
    step(dt, now)
    if (DEV && frameMs.length < 20000) frameMs.push(performance.now() - t0)
  })

  canvas.addEventListener('pointerdown', onDown)
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
  window.addEventListener('keydown', onKey)
  window.addEventListener('keyup', onKey)

  // ---------- scripted states (the stills, and dev) ----------
  /** a scripted breath through the game's own step, at 60 a second, specks included */
  function scriptBreath(x: (t: number) => number, until = BREATH, specksToo = false) {
    const c = contacts()
    const n = Math.round(until / STEP)
    for (let j = 0; j < n; j++) {
      const t = j * STEP
      jet = x(t)
      jetS = touchS(t)
      c.blow(jet, jetS, STEP, removed)
      if (specksToo) {
        stepSpecks(STEP)
        spawn()
      }
    }
    breaths++
  }
  const sweeps = (n: number) => {
    for (let k = 0; k < n; k++) scriptBreath(sweep(k))
  }

  function useGame(gm: Game) {
    order = [gm, ...([1, 2, 3, 4, 5] as Game[]).filter((x) => x !== gm)]
    cur = 0
  }
  function setDirty(list: number[]) {
    const c = contacts()
    for (let i = 0; i < N; i++) c.d[i] = list.includes(i) ? 0.55 : 0.04 + (0.08 * ((i * 7) % 5)) / 5
  }
  function instantBlow() {
    vname = 'blow'
    z = 1
    hooks.onView('blow')
  }

  /** the share card's picture: the set and the console, from the canvas as drawn */
  function snapshot(): HTMLCanvasElement {
    const d = view.dpr
    const x0 = Math.round((view.ox + 22 * view.s) * d)
    const y0 = Math.round((view.oy + 78 * view.s) * d)
    const w = Math.round(346 * view.s * d)
    const h = Math.round(470 * view.s * d)
    const c = makeCanvas(w, h)
    ctx2d(c).drawImage(canvas, x0, y0, w, h, 0, 0, w, h)
    return c
  }

  async function runShot(name: string) {
    const now = performance.now()
    const at = (ms: number) => (frozenNow = now + ms)
    const gq = Number(Q.get('game') || 1) as Game
    if (name === 'set' || name === 'dust') {
      useGame(gq)
      switchPower(true, now)
      at(Number(Q.get('ms') ?? 2600))
    } else if (name === 'out' || name === 'breath' || name === 'hair') {
      useGame(name === 'hair' ? 4 : gq)
      if (name === 'hair') sweeps(2)
      const stop = Q.get('stop')
      if (stop) scriptBreath(sweepOut, ((Number(stop) + 2) * BREATH) / 34)
      if (name === 'breath') {
        // the usual loop: one sweep, a boot that came up garbled (it lights the room), out again, and the second
        // sweep caught as the jet passes contact 15
        scriptBreath(sweepOut)
        switchPower(true, now - 5000)
        scriptBreath(sweep(1), (17 * BREATH) / 34, true)
        breathT = (17 * BREATH) / 34
        jet = 15
        jetS = 1
      }
      if (Q.get('hold')) scriptBreath(hold(Number(Q.get('hold'))))
      if (Q.has('on')) switchPower(true, now - 5000)
      hooks.onCount(breaths, 0)
      instantBlow()
      at(0)
    } else if (name === 'light' || name === 'garbled') {
      useGame(Q.has('game') ? gq : 2)
      setDirty(name === 'light' ? [3, 4, 5] : [0, 1, 2, 3, 13, 14, 15, 27, 28])
      breaths = 3
      hooks.onCount(breaths, 0)
      switchPower(true, now)
      at(Number(Q.get('ms') ?? 1500))
    } else if (name === 'clean' || name === 'off' || name === 'og') {
      useGame(name === 'og' ? 2 : gq)
      sweeps(DUST_OF[game()] === 'heavy' ? 3 : 2)
      if (DUST_OF[game()] === 'hair') scriptBreath(hold(12))
      contacts().m = 0.2
      fixed = 1
      hooks.onCount(breaths, fixed)
      switchPower(true, now)
      if (name === 'off') {
        switchPower(false, now + 2000)
        at(2000 + Number(Q.get('ms') ?? 200))
      } else {
        at(1500)
        if (name === 'clean') hooks.onLine('blow_l1', {}, 1e9)
      }
    } else if (name === 'card') {
      // the share card's picture: the set view 0.5 s after a clean switch-on (cartridge 1, two sweeps)
      useGame(1)
      sweeps(2)
      fixed = 1
      switchPower(true, now)
      at(500)
      render(frozenNow)
      const snap = snapshot()
      const data = { b: breaths, c: fixed, s: 0 }
      live.snap = () => snap
      live.data = () => data
    } else if (name === 'wet') {
      useGame(gq)
      sweeps(2)
      contacts().m = 0.55
      switchPower(true, now)
      at(Number(Q.get('ms') ?? 1200))
    } else if (name === 'loose') {
      useGame(gq)
      seated = false
      lift = 2.5
      switchPower(true, now)
      at(1500)
    }
    render(frozenNow)
    requestAnimationFrame(() => requestAnimationFrame(() => hooks.onReady()))
  }

  if (DEV)
    (window as unknown as { __blow: unknown }).__blow = {
      frameMs,
      get: () => ({ vname, z, lift, seated, power, result, breaths, fixed, boots, slaps, mumOff, game: game(), round, d: Array.from(contacts().d), m: contacts().m }),
      out: () => takeOut(),
      back: () => putBack(),
      push: () => seat(),
      power: (on: boolean) => switchPower(on),
      tap: () => tapPower(performance.now()),
      garble: (list: number[]) => setDirty(list),
      finger: (x: number, down: boolean) => {
        fingerX = x
        fingerDown = down
        if (down && breathT < 0 && inhaleT <= 0) startBreath(performance.now())
      },
      /** dev: clean the cartridge now (as if blown) */
      wipe: () => contacts().d.fill(0.02),
      slap: () => slap(performance.now()),
      game: (gm: Game) => useGame(gm),
    }

  if (SHOT) void runShot(SHOT)
  else {
    hooks.onCount(0, 0)
    // the set is on when you arrive: grey, a slow bar rolling down it
    switchPowerQuiet(performance.now() + 600)
    requestAnimationFrame(() => hooks.onReady())
    // bake the close-up cartridge and the audio while nobody is touching, so the first take-out does not stall
    const idle = (f: () => void, ms: number) => {
      const go = () => (press ? window.setTimeout(go, 300) : f())
      window.setTimeout(go, ms)
    }
    idle(() => sound.prewarm(), 500)
    idle(() => void sprite('blow', game()), 900)
  }

  /** the first switch-on, before anyone has touched anything: not a boot of the player's */
  function switchPowerQuiet(at: number) {
    power = true
    const c = contacts()
    result = c.result(true)
    tube.onAt = at
    tube.setPicture(title(game()))
    tube.setMode(result, Array.from(c.d, (d) => d > 0.22))
  }

  // session_blow: on leaving, once per new count
  let sentSession = ''
  const onVis = () => {
    if (document.visibilityState !== 'hidden' || SHOT) return
    if (micOn) api.setMic(null)
    const key = `${breaths}/${boots}`
    if ((breaths || boots) && key !== sentSession) {
      sentSession = key
      track('session_blow', { breaths, boots, fixed, mic: micUsed ? 1 : 0 })
    }
  }
  document.addEventListener('visibilitychange', onVis)

  const api: GameApi = {
    putBack: () => putBack(),
    setNamed(m: string) {
      opts.named = m
      sprites.delete('slot1')
      sprites.delete('blow1')
    },
    setMic(m: Mic | null) {
      if (mic && mic !== m) mic.stop()
      mic = m
      micOn = !!m
      if (m) micUsed = true
      if (breathT >= 0) endBreath(performance.now())
    },
    dispose() {
      stopLoop()
      disposeCanvas()
      timers.forEach((t) => clearTimeout(t))
      sound.stop()
      mic?.stop()
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      document.removeEventListener('visibilitychange', onVis)
    },
  }
  return api
}
