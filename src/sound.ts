// Blow on It's sound (spec section 6), all synthesised with the shared AudioEngine. The breath is one continuous
// voice (noise through two band-passes, its gain following s, a slow 9 Hz flutter); everything else is one-shots.
// While the microphone is on, the toy's own breath is not played.
import { audio } from './engine/AudioEngine'

const quiet = () => document.hidden

type Voice = { g: GainNode; stop: () => void }
let voice: Voice | null = null

/** the breath voice, made on first use (the context exists once unlocked) */
function breathVoice(): Voice | null {
  const ctx = audio.ctx
  if (!ctx || ctx.state !== 'running') return null
  if (voice) return voice
  const len = ctx.sampleRate * 2
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const low = ctx.createBiquadFilter()
  low.type = 'bandpass'
  low.frequency.value = 400
  low.Q.value = 0.6
  const high = ctx.createBiquadFilter()
  high.type = 'bandpass'
  high.frequency.value = 2500
  high.Q.value = 0.6
  const highG = ctx.createGain()
  highG.gain.value = 0.2
  const g = ctx.createGain()
  g.gain.value = 0
  // the flutter: 15 % at 9 Hz on the voice's gain
  const flutter = ctx.createGain()
  flutter.gain.value = 1
  const lfo = ctx.createOscillator()
  lfo.frequency.value = 9
  const lfoG = ctx.createGain()
  lfoG.gain.value = 0.15
  lfo.connect(lfoG).connect(flutter.gain)
  src.connect(low).connect(g)
  src.connect(high).connect(highG).connect(g)
  g.connect(flutter).connect(ctx.destination)
  src.start()
  lfo.start()
  voice = {
    g,
    stop() {
      try {
        src.stop()
        lfo.stop()
      } catch {
        /* already stopped */
      }
    },
  }
  return voice
}

export const sound = {
  unlock() {
    audio.unlock()
  },
  prewarm() {
    audio.prewarm()
  },
  /** the touch breath's level, every frame (0 silences it) */
  breath(s: number) {
    const v = s > 0.001 || voice ? breathVoice() : null
    if (!v) return
    const t = audio.ctx!.currentTime
    v.g.gain.setTargetAtTime(quiet() ? 0 : 0.12 * s, t, 0.03)
  },
  /** breathing in: the same air at 900 Hz, quiet and rising */
  inhale() {
    if (quiet()) return
    audio.noise({ dur: 0.48, gain: 0.02, filter: 'bandpass', freq: 700, freqEnd: 1100, q: 0.7, attack: 0.4 })
  },
  out() {
    if (quiet()) return
    audio.noise({ dur: 0.08, gain: 0.08, filter: 'bandpass', freq: 1200, q: 1.2, attack: 0.004 })
    audio.tone({ freq: 160, type: 'sine', dur: 0.07, gain: 0.2, attack: 0.003, delay: 0.08 })
  },
  seated() {
    if (quiet()) return
    audio.noise({ dur: 0.006, gain: 0.08, filter: 'highpass', freq: 3000, q: 0.7, attack: 0.001 })
    audio.tone({ freq: 140, type: 'sine', dur: 0.03, gain: 0.22, attack: 0.002 })
    audio.tone({ freq: 210, type: 'sine', dur: 0.03, gain: 0.2, attack: 0.002, delay: 0.04 })
  },
  power() {
    if (quiet()) return
    audio.noise({ dur: 0.004, gain: 0.09, filter: 'highpass', freq: 3500, q: 0.7, attack: 0.001 })
    audio.tone({ freq: 90, type: 'sine', dur: 0.06, gain: 0.22, attack: 0.003 })
  },
  tvOn() {
    if (quiet()) return
    audio.tone({ freq: 60, freqEnd: 120, type: 'sine', dur: 0.2, gain: 0.04, attack: 0.02 })
  },
  /** the garbled picture: square waves at 60 and 117 Hz cut into pieces 12 times a second, for `sec` */
  garbled(sec = 1.2) {
    if (quiet()) return
    const n = Math.round(sec * 12)
    for (let i = 0; i < n; i++) {
      if (Math.random() < 0.3) continue
      const d = i / 12
      audio.tone({ freq: 60, type: 'square', dur: 0.05, gain: 0.03, attack: 0.002, delay: d })
      audio.tone({ freq: 117, type: 'square', dur: 0.05, gain: 0.03 * 0.8, attack: 0.002, delay: d })
    }
  },
  /** clean: an original four-note rise, C5 E5 G5 C6, 70 ms each */
  clean() {
    if (quiet()) return
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => audio.tone({ freq: f, type: 'square', dur: 0.07, gain: 0.05, attack: 0.003, delay: i * 0.075 }))
  },
  slap() {
    if (quiet()) return
    audio.tone({ freq: 110, type: 'sine', dur: 0.08, gain: 0.3, attack: 0.002 })
    audio.noise({ dur: 0.04, gain: 0.06, filter: 'bandpass', freq: 3000, q: 1.5, attack: 0.002, delay: 0.01 })
  },
  reset() {
    if (quiet()) return
    audio.noise({ dur: 0.005, gain: 0.07, filter: 'highpass', freq: 3000, q: 0.7, attack: 0.001 })
    audio.tone({ freq: 240, type: 'triangle', dur: 0.03, gain: 0.08, attack: 0.002 })
  },
  tvOff() {
    if (quiet()) return
    audio.tone({ freq: 200, freqEnd: 40, type: 'sine', dur: 0.3, gain: 0.06, attack: 0.01 })
  },
  /** the dust ball rolls: a soft brush */
  roll() {
    if (quiet()) return
    audio.noise({ dur: 0.16, gain: 0.025, filter: 'bandpass', freq: 1800, q: 0.8, attack: 0.04 })
  },
  stop() {
    voice?.stop()
    voice = null
  },
}
