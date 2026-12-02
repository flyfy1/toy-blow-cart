// Blow on It: the microphone (spec section 3), a lazy chunk loaded only when the player taps 「用嘴吹」 (and the pill
// shows only with ?mic=1 until it has been checked on a real iPhone and Android phone). Nothing is recorded, stored or
// sent: the signal goes into two analysers and nowhere else, never to the output. Blowing on a microphone is loud,
// low and steady: s comes from the 50 to 500 Hz energy, and only while the energy above 2 kHz is under half of it
// (speech and claps fail that).
import { audio } from './engine/AudioEngine'

export interface Mic {
  /** the blowing strength now, 0..1 */
  level(): number
  stop(): void
}

const rms = (a: Float32Array<ArrayBuffer>) => {
  let s = 0
  for (let i = 0; i < a.length; i++) s += a[i] * a[i]
  return Math.sqrt(s / a.length)
}

/** ?mic=fake: a scripted level, two sweeps' worth (1.4 s of breath, 0.6 s rest, 1.4 s, then quiet) */
function fakeMic(): Mic {
  const t0 = performance.now()
  return {
    level() {
      const t = (performance.now() - t0) / 1000
      return (t > 0.3 && t < 1.7) || (t > 2.3 && t < 3.7) ? 1 : 0
    },
    stop() {},
  }
}

export async function openMic(fake: boolean): Promise<Mic> {
  if (fake) return fakeMic()
  audio.unlock()
  const ctx = audio.ctx
  if (!ctx || !navigator.mediaDevices?.getUserMedia) throw new Error('no mic')
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  const src = ctx.createMediaStreamSource(stream)
  // the low band (50 to 500 Hz) and the high band (over 2 kHz), each into its own analyser of 1,024 points
  const hp = ctx.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 50
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = 500
  const hi = ctx.createBiquadFilter()
  hi.type = 'highpass'
  hi.frequency.value = 2000
  const aLow = ctx.createAnalyser()
  aLow.fftSize = 1024
  const aHigh = ctx.createAnalyser()
  aHigh.fftSize = 1024
  src.connect(hp).connect(lp).connect(aLow)
  src.connect(hi).connect(aHigh)
  const bl = new Float32Array(aLow.fftSize)
  const bh = new Float32Array(aHigh.fftSize)
  let stopped = false
  return {
    level() {
      if (stopped) return 0
      aLow.getFloatTimeDomainData(bl)
      aHigh.getFloatTimeDomainData(bh)
      const e = rms(bl)
      if (rms(bh) >= e / 2) return 0
      return Math.max(0, Math.min(1, (e - 0.08) / 0.25))
    },
    stop() {
      if (stopped) return
      stopped = true
      src.disconnect()
      for (const tr of stream.getTracks()) tr.stop()
    },
  }
}
