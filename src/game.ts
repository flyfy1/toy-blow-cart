// Blow on It / 吹卡带: an old television, a console gone yellow, and a cartridge that will not start. Take it out,
// blow across its contacts, push it back in all the way, switch on. The screen's garbled columns are the dirty
// contacts, so the picture says where to blow. 「好了。原理不明。」
import { CART_BLOW, CART_SET, CON, DESIGN_H, DESIGN_W, LAMP, POWER, RESET, SCREEN, SLOT, TV, type View, clamp, contactX, ctx2d, easeInOut, jetX, lerp, makeCanvas, blurCopy } from './geom'
import { BREATH, Contacts, type Dust, INHALE, N, type Out, STEP, touchS, sweepOut, sweep, hold } from './model'
import { type CartSprite, bakeCartBlow, bakeCartSlot, drawContacts } from './cart'
import { bakeSet } from './scene'
import { type Game, type Lang, Tube, bakeTitle } from './screen'
import { runLoop, setupCanvas } from './engine/juice'
import { live } from './share'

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
  dispose(): void
}

type Speck = { x: number; y: number; vx: number; vy: number; life: number; max: number; s: number }

export function startGame(canvas: HTMLCanvasElement, hooks: GameHooks, opts: { lang: Lang; cousin: string; named: string }): GameApi {
  const view: View = { s: 1, ox: 0, oy: 0, w: 0, h: 0, dpr: 1, desktop: false }
  /** the blow view's vertical offset (desktop centres each view on its own subject) */
  let oyBlow = 0
  const dprCap = (DEV || SHOT) && Q.get('dpr') ? Number(Q.get('dpr')) : 2
  let R = 2
  let setBg: HTMLCanvasElement | null = null
  let blowBg: HTMLCanvasElement | null = null
  const tube = new Tube()
  tube.reduced = REDUCED

  // ---------- state ----------
  let order: Game[] = [1, 2, 3, 4, 5]
  let cur = 0
  const game = () => order[cur]
  let carts = new Map<Game, Contacts>()
  const contacts = () => {
    const gm = game()
    let c = carts.get(gm)
    if (!c) carts.set(gm, (c = Contacts.of(DUST_OF[gm])))
    return c
  }
  const sprites = new Map<string, CartSprite>()
  const titles = new Map<string, HTMLCanvasElement>()
  const marker = (gm: Game) => (gm === 4 ? opts.cousin : gm === 1 ? opts.named : '')
  const sprite = (kind: 'slot' | 'blow', gm: Game) => {
    const k = `${kind}${gm}`
    let s = sprites.get(k)
    if (!s) {
      s = kind === 'slot' ? bakeCartSlot(R * CART_SET.w / (CART_BLOW.x1 - CART_BLOW.x0), gm, opts.lang, marker(gm)) : bakeCartBlow(R, gm, opts.lang, marker(gm))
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
  let breaths = 0
  let fixed = 0
  // the breath
  let fingerDown = false
  let fingerX = 195
  let breathT = -1
  let inhaleT = 0
  let jet = 14.5
  let jetS = 0
  const specks: Speck[] = []
  const spawnAcc = new Float64Array(N)
  const removed = new Float64Array(N)
  let frozenNow = -1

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
        oyBlow = s.h / 2 - 485 * view.s
      } else {
        view.s = Math.min(s.w / DESIGN_W, s.h / DESIGN_H)
        view.ox = (s.w - DESIGN_W * view.s) / 2
        view.oy = (s.h - DESIGN_H * view.s) / 2
        oyBlow = view.oy
      }
      R = Math.min(dprCap, view.s * view.dpr)
      setBg = bakeSet(view, view.desktop)
      blowBg = null
      sprites.clear()
    },
    dprCap,
  )
  const g = stage.ctx

  /** the set view as drawn now, blurred and darkened to 35%: the blow view's background */
  function bakeBlowBg(now: number) {
    const c = makeCanvas(canvas.width, canvas.height)
    const bg = ctx2d(c)
    drawSet(bg, now, false)
    const b = blurCopy(c, 7 * view.dpr * view.s, 0.5)
    const out = makeCanvas(canvas.width, canvas.height)
    const og = ctx2d(out)
    og.drawImage(b, 0, 0, out.width, out.height)
    og.fillStyle = 'rgba(0,0,0,0.65)'
    og.fillRect(0, 0, out.width, out.height)
    blowBg = out
  }

  const T = (gc: CanvasRenderingContext2D, oy = view.oy) => gc.setTransform(view.s * view.dpr, 0, 0, view.s * view.dpr, view.ox * view.dpr, oy * view.dpr)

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
    if (withCart && z < 1) drawSlotCart(gc)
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
  }

  function drawSlotCart(gc: CanvasRenderingContext2D) {
    const sp = sprite('slot', game())
    const k = CART_SET.w / (CART_BLOW.x1 - CART_BLOW.x0)
    const top = SLOT.y - CART_SET.show - lift
    // its shadow falls toward us, on the red panel
    gc.fillStyle = 'rgba(10,4,4,0.35)'
    gc.fillRect(SLOT.x - CART_SET.w / 2 + 2, SLOT.y + 3, CART_SET.w - 4, 4)
    gc.save()
    gc.beginPath()
    gc.rect(SLOT.x - 80, top - 20, 160, SLOT.y + 1 - (top - 20))
    gc.clip()
    gc.drawImage(sp.c, SLOT.x - CART_SET.w / 2 + sp.x0 * k, top + sp.y0 * k, sp.w * k, sp.h * k)
    // dimmer at the bottom where it goes into the dark slot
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
    T(gc, lerp(view.oy, oyBlow, a))
    const sp = sprite('blow', game())
    // the cartridge comes up out of the slot and toward us
    const k = lerp(0.55, 1, easeInOut(a))
    const cx = 195
    const cy = lerp(SLOT.y - 60, 485, easeInOut(a))
    gc.translate(cx, cy)
    gc.scale(k, k)
    gc.translate(-195, -485)
    gc.drawImage(sp.c, sp.x0, sp.y0, sp.w, sp.h)
    const c = contacts()
    drawContacts(gc, c.d, c.d0, c.hair, c.m, 300 + game())
    gc.globalAlpha = 1
    // the breath: a faint warm haze over the jet, and the dust it lifts
    if (jetS > 0.01 && breathT >= 0) {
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
      const k = 225 / Math.max(1, mr, mg, mb)
      const cr = 185 * 0.4 + mr * k * 0.6
      const cg = 178 * 0.4 + mg * k * 0.6
      const cb = 163 * 0.4 + mb * k * 0.6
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
  }

  // ---------- the model in time ----------
  function stepBreath(dt: number, now: number) {
    const c = contacts()
    if (vname !== 'blow' || z < 1) {
      breathT = -1
      jetS = 0
    } else if (breathT >= 0) {
      breathT += dt
      const s = touchS(breathT)
      jet = clamp(jetX(fingerX), -3, N + 2)
      jetS = s
      c.blow(jet, s, dt, removed)
      spawn(dt)
      if (breathT >= BREATH) {
        breathT = -1
        inhaleT = INHALE
        jetS = 0
      }
    } else {
      jetS = 0
      if (inhaleT > 0) {
        inhaleT -= dt
        if (inhaleT <= 0 && fingerDown) startBreath()
      }
    }
    if (breathT < 0) c.dry(dt)
    void now
  }

  function startBreath() {
    breathT = 0
    breaths++
    hooks.onCount(breaths, fixed)
  }

  function spawn(dt: number) {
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
    void dt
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

  function step(dt: number, now: number) {
    if (zAt > -1e8) {
      const t = clamp((now - zAt) / (REDUCED ? 1 : ZOOM_MS), 0, 1)
      z = lerp(zFrom, vname === 'blow' ? 1 : 0, easeInOut(t))
      if (t >= 1) zAt = -1e9
    }
    stepBreath(dt, now)
    stepSpecks(dt)
    render(now)
  }

  // ---------- views, power ----------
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

  /** the set stays on while the cartridge is out (its last picture lights the dust); a tap on the switch after the
   *  cartridge went back in is a fresh boot */
  function takeOut(now = performance.now()) {
    moved = true
    seated = false
    lift = PULL
    goView('blow', now)
  }

  function putBack(now = performance.now()) {
    fingerDown = false
    breathT = -1
    lift = LOOSE_LIFT
    seated = false
    goView('set', now)
  }

  /** the cartridge has been out since the last boot */
  let moved = false
  /** a tap on the slide switch: on; off; or, if the cartridge was out since the last boot, off and straight on again */
  function tapPower(now: number) {
    if (!power) return switchPower(true, now)
    if (moved) {
      switchPower(false, now)
      return switchPower(true, now + 160)
    }
    switchPower(false, now)
  }

  function switchPower(on: boolean, now = performance.now()) {
    power = on
    if (on) {
      moved = false
      const c = contacts()
      result = c.result(seated)
      tube.onAt = now
      if (result === 'loose') tube.setMode('loose')
      else {
        tube.setPicture(title(game()))
        tube.setMode(result === 'clean' ? 'clean' : result, Array.from(c.d, (d) => d > 0.22))
        if (result === 'wet') tube.wetAt = now
      }
    } else {
      tube.offAt = now
      result = null
    }
  }

  // ---------- input ----------
  const toDesign = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect()
    const oy = lerp(view.oy, oyBlow, z)
    return { x: (e.clientX - r.left - view.ox) / view.s, y: (e.clientY - r.top - oy) / view.s }
  }
  let press: null | { id: number; x: number; y: number; at: number; kind: 'cart' | 'blow' | 'back'; lift0: number; lastY: number; lastT: number; v: number; bottomAt: number } = null
  let touched = false

  function onDown(e: PointerEvent) {
    if (press || zAt > -1e8) return
    const p = toDesign(e)
    if (!touched) {
      touched = true
      hooks.onFirst()
    }
    const now = performance.now()
    if (vname === 'set') {
      const top = SLOT.y - CART_SET.show - lift
      if (p.x > SLOT.x - CART_SET.w / 2 - 10 && p.x < SLOT.x + CART_SET.w / 2 + 10 && p.y > top - 14 && p.y < SLOT.y + 6) {
        press = { id: e.pointerId, x: p.x, y: p.y, at: now, kind: 'cart', lift0: lift, lastY: p.y, lastT: now, v: 0, bottomAt: -1 }
        canvas.setPointerCapture?.(e.pointerId)
        return
      }
      if (Math.abs(p.x - POWER.x) < 20 && Math.abs(p.y - POWER.y) < 14) return tapPower(now)
      if (Math.abs(p.x - RESET.x) < 14 && Math.abs(p.y - RESET.y) < 13) return hooks.onLine('blow_reset')
      if (p.x > TV.x0 && p.x < TV.x1 && p.y > TV.y0 && p.y < TV.y1 && power) {
        tube.rollUntil = now + 400
        return
      }
      return
    }
    if (p.x > CART_BLOW.x0 && p.x < CART_BLOW.x1 && p.y > CART_BLOW.body0 && p.y < CART_BLOW.y1) {
      press = { id: e.pointerId, x: p.x, y: p.y, at: now, kind: 'blow', lift0: 0, lastY: p.y, lastT: now, v: 0, bottomAt: -1 }
      fingerDown = true
      fingerX = p.x
      canvas.setPointerCapture?.(e.pointerId)
    }
  }

  function onMove(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return
    const p = toDesign(e)
    const now = performance.now()
    const dy = p.y - press.y
    const dx = p.x - press.x
    if (press.kind === 'cart') {
      const was = lift
      lift = clamp(press.lift0 - dy, 0, PULL)
      const dt = Math.max(1, now - press.lastT) / 1000
      press.v = (press.lastY - p.y) / dt
      press.lastY = p.y
      press.lastT = now
      if (lift >= PULL) {
        press = null
        return takeOut(now)
      }
      // pushing in: the last 12 px resist; it seats if it arrived fast, or if the finger is still pressing 0.15 s later
      if (lift <= 0 && was > 0 && !seated) {
        if (-press.v > 400 * 1) seat()
        else press.bottomAt = now
      }
      if (lift > 0) {
        seated = false
        press.bottomAt = -1
      }
      return
    }
    if (press.kind === 'blow') {
      fingerX = p.x
      if (dy > 24 && dy > 2 * Math.abs(dx)) {
        press = null
        return putBack(now)
      }
      if (breathT < 0 && inhaleT <= 0 && now - press.at >= 120 && dy < 12 && press.lift0 === 0) {
        press.lift0 = 1
        startBreath()
      }
    }
  }

  function seat() {
    seated = true
    lift = 0
  }

  function onUp(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return
    if (press.kind === 'cart' && !seated && lift < RESIST) lift = Math.max(lift, 2.5)
    press = null
    fingerDown = false
  }

  /** the 120 ms rule and the 0.15 s hold, checked each frame */
  function pollPress(now: number) {
    if (!press) return
    if (press.kind === 'blow' && press.lift0 === 0 && breathT < 0 && inhaleT <= 0 && now - press.at >= 120) {
      press.lift0 = 1
      startBreath()
    }
    if (press.kind === 'cart' && press.bottomAt > 0 && lift <= 0 && now - press.bottomAt >= 150) seat()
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
        spawn(STEP)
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
    for (let i = 0; i < N; i++) c.d[i] = list.includes(i) ? 0.55 : 0.04 + 0.08 * ((i * 7) % 5) / 5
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
    if (name === 'set') {
      useGame(gq)
      switchPower(true, now)
      at(Number(Q.get('ms') ?? 2600))
    } else if (name === 'out' || name === 'breath' || name === 'hair') {
      useGame(name === 'hair' ? 4 : gq)
      if (name === 'hair') sweeps(2)
      const stop = Q.get('stop')
      if (stop) {
        // one sweep out that stopped at contact `stop`
        scriptBreath(sweepOut, ((Number(stop) + 2) * BREATH) / 34)
      }
      if (name === 'breath') {
        // the usual loop: one sweep, a boot that came up garbled (it lights the room), out again, and the second
        // sweep caught as the jet passes contact 15
        scriptBreath(sweepOut)
        switchPower(true, now - 5000)
        scriptBreath(sweep(1), (17 * BREATH) / 34, true)
        breathT = (17 * BREATH) / 34
        jet = 15
      }
      if (Q.get('hold')) scriptBreath(hold(Number(Q.get('hold'))))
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
    } else if (name === 'clean' || name === 'off') {
      useGame(gq)
      sweeps(DUST_OF[gq] === 'heavy' ? 3 : 2)
      if (DUST_OF[gq] === 'hair') scriptBreath(hold(12))
      contacts().m = 0.2
      fixed = 1
      hooks.onCount(breaths, fixed)
      switchPower(true, now)
      if (name === 'off') {
        switchPower(false, now + 2000)
        at(2000 + Number(Q.get('ms') ?? 200))
      } else {
        at(1500)
        hooks.onLine('blow_l1', {}, 1e9)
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
      get: () => ({ vname, z, lift, seated, power, result, breaths, d: Array.from(contacts().d), m: contacts().m }),
      out: () => takeOut(),
      back: () => putBack(),
      push: () => seat(),
      power: (on: boolean) => switchPower(on),
      garble: (list: number[]) => setDirty(list),
      /** dev: hold a finger at design x (or sweep with a moving x) */
      finger: (x: number, down: boolean) => {
        fingerX = x
        fingerDown = down
        if (down && breathT < 0 && inhaleT <= 0) startBreath()
      },
      game: (gm: Game) => useGame(gm),
    }

  if (SHOT) void runShot(SHOT)
  else {
    hooks.onCount(0, 0)
    switchPower(true, performance.now() + 600)
    requestAnimationFrame(() => hooks.onReady())
    // bake the close-up cartridge while nobody is touching, so taking it out does not stall on it
    const idle = (f: () => void, ms: number) => {
      const go = () => (press ? window.setTimeout(go, 300) : f())
      window.setTimeout(go, ms)
    }
    idle(() => void sprite('blow', game()), 900)
  }

  return {
    putBack: () => putBack(),
    dispose() {
      stopLoop()
      disposeCanvas()
      canvas.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    },
  }
}

export { CON }
