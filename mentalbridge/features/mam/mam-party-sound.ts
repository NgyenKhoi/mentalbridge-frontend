// The party's sound (owner 2026-12-02: "du dương nhẹ nhàng"): each confetti burst is a soft pop and a rising run of
// bells on a D major pentatonic scale, a little higher each time so the party plays as a small melody. The runs are
// spread left and right, through a short dark echo. Synthesised with Web Audio (no asset) and scheduled at once on
// the audio clock; the host stops it (a 250 ms fade) when she is home or the party is cut short.

import { PARTY_CONFETTI } from './mam-party'

const PENTATONIC = [74, 76, 78, 81, 83, 86, 88, 90, 93] // D5 E5 F#5 A5 B5 D6 E6 F#6 A6
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
const MASTER = 0.9
const FADE_S = 0.25

export type PartySound = Readonly<{ stop: () => void }>

type AudioContextClass = typeof AudioContext

/**
 * Plays the party's sound from now; null where Web Audio is missing. `stop` fades it out in 250 ms and frees it.
 * `given` renders into a context the caller owns (an OfflineAudioContext for a recording); it is never closed here.
 */
export function playPartySound(given?: BaseAudioContext): PartySound | null {
  const Context: AudioContextClass | undefined =
    typeof window === 'undefined'
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioContextClass })
          .webkitAudioContext)
  if (!given && !Context) return null
  let owned: AudioContext | null = null
  try {
    owned = given ? null : new Context!()
    return schedule(given ?? owned!, owned)
  } catch {
    // A device that cannot set it up stays silent; a context opened on the way is released.
    void owned?.close().catch(() => {})
    return null
  }
}

function schedule(
  audio: BaseAudioContext,
  owned: AudioContext | null,
): PartySound {
  void owned?.resume().catch(() => {})
  const t0 = audio.currentTime + 0.05
  const master = audio.createGain()
  master.gain.setValueAtTime(0, t0)
  master.gain.linearRampToValueAtTime(MASTER, t0 + 0.2)
  const limiter = audio.createDynamicsCompressor()
  master.connect(limiter).connect(audio.destination)
  // A short, dark echo: the bells ring on softly instead of stopping dry.
  const echo = audio.createDelay(1)
  echo.delayTime.value = 0.23
  const feedback = audio.createGain()
  feedback.gain.value = 0.32
  const dark = audio.createBiquadFilter()
  dark.type = 'lowpass'
  dark.frequency.value = 2400
  echo.connect(dark).connect(feedback).connect(echo)
  dark.connect(master)
  const send = audio.createGain()
  send.gain.value = 0.35
  send.connect(echo)

  const output = (pan: number, gain: number) => {
    const level = audio.createGain()
    level.gain.value = gain
    const panner = audio.createStereoPanner?.()
    if (panner) {
      panner.pan.value = pan
      level.connect(panner)
      panner.connect(master)
      panner.connect(send)
    } else {
      level.connect(master)
      level.connect(send)
    }
    return level
  }
  const bell = (
    at: number,
    freq: number,
    length: number,
    gain: number,
    pan: number,
  ) => {
    const envelope = audio.createGain()
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.exponentialRampToValueAtTime(1, at + 0.015)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length)
    envelope.connect(output(pan, gain))
    // A sine and a quiet, slightly sharp octave: a soft bell, not a beep.
    for (const [ratio, level] of [
      [1, 1],
      [2.01, 0.22],
    ] as const) {
      const osc = audio.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = freq * ratio
      const g = audio.createGain()
      g.gain.value = level
      osc.connect(g).connect(envelope)
      osc.start(at)
      osc.stop(at + length + 0.05)
    }
  }
  const noise = audio.createBuffer(
    1,
    Math.floor(audio.sampleRate * 0.3),
    audio.sampleRate,
  )
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1
  // The confetti popper: a short, soft, low puff.
  const pop = (at: number) => {
    const source = audio.createBufferSource()
    source.buffer = noise
    const low = audio.createBiquadFilter()
    low.type = 'lowpass'
    low.frequency.value = 700
    const envelope = audio.createGain()
    envelope.gain.setValueAtTime(0.0001, at)
    envelope.gain.exponentialRampToValueAtTime(1, at + 0.012)
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.22)
    source.connect(low).connect(envelope).connect(output(0, 0.12))
    source.start(at)
    source.stop(at + 0.3)
  }

  PARTY_CONFETTI.forEach((confetti, i) => {
    const at = t0 + confetti.at / 1000
    pop(at)
    // A rising run, one step higher each burst, swinging from one side to the other.
    const base = Math.min(i, PENTATONIC.length - 4)
    const side = confetti.flip ? 1 : -1
    for (let k = 0; k < 4; k += 1)
      bell(
        at + 0.04 + k * 0.1,
        hz(PENTATONIC[base + k]),
        1.4,
        0.07,
        side * (0.6 - k * 0.4),
      )
  })

  const end = Math.max(...PARTY_CONFETTI.map((c) => c.at)) / 1000 + 3.5
  let closed = false
  const close = () => {
    if (closed) return
    closed = true
    void owned?.close().catch(() => {})
  }
  const timer = setTimeout(close, end * 1000)
  return {
    stop() {
      if (closed) return
      clearTimeout(timer)
      const now = audio.currentTime
      master.gain.cancelScheduledValues(now)
      master.gain.setValueAtTime(master.gain.value, now)
      master.gain.linearRampToValueAtTime(0, now + FADE_S)
      setTimeout(close, FADE_S * 1000 + 100)
    },
  }
}
