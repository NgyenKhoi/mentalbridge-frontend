// Ported from mentalbridge/features/mam/mam-party-sound.ts; keep in sync.
// The party's sound (owner 2026-12-02: "du dương nhẹ nhàng"): each confetti burst is a soft pop and a rising run of
// bells on a D major pentatonic scale, a little higher each time, through a short dark echo. Web Audio is missing on
// mobile, so the same melody is rendered once into a small mono WAV (22.05 kHz) in the cache folder and played with
// expo-audio. `stop` fades it out in 250 ms and frees it.
import type * as AudioModule from 'expo-audio'
import type * as FileSystemModule from 'expo-file-system'

import { PARTY_CONFETTI } from './core/mam-party'

const RATE = 22_050
const PENTATONIC = [74, 76, 78, 81, 83, 86, 88, 90, 93] // D5 E5 F#5 A5 B5 D6 E6 F#6 A6
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12)
const MASTER = 0.9
const FADE_MS = 250
const TAIL_S = 3.5
const FILE_NAME = 'mam-party-v1.wav'

export type PartySound = Readonly<{ stop: () => void }>

/** The party as 16-bit PCM samples. Pure, so a test can check the length and that it is not silent. */
export function renderPartySamples(): Int16Array {
  const end = Math.max(...PARTY_CONFETTI.map((c) => c.at)) / 1000 + TAIL_S
  const length = Math.floor(end * RATE)
  const dry = new Float32Array(length)
  const wet = new Float32Array(length)
  // The popper: a short, soft, low puff of noise through a one-pole low-pass (about 700 Hz).
  const pop = (at: number) => {
    const start = Math.floor(at * RATE)
    const n = Math.floor(0.22 * RATE)
    const k = 1 - Math.exp((-2 * Math.PI * 700) / RATE)
    let low = 0
    for (let i = 0; i < n && start + i < length; i += 1) {
      low += k * (Math.random() * 2 - 1 - low)
      const t = i / RATE
      const envelope = t < 0.012 ? t / 0.012 : Math.exp(-(t - 0.012) * 22)
      dry[start + i] = (dry[start + i] ?? 0) + low * envelope * 0.12 * 3
    }
  }
  // A soft bell: a sine and a quiet, slightly sharp octave under a 15 ms attack and an exponential decay.
  const bell = (at: number, freq: number, seconds: number, gain: number) => {
    const start = Math.floor(at * RATE)
    const n = Math.floor((seconds + 0.05) * RATE)
    for (let i = 0; i < n && start + i < length; i += 1) {
      const t = i / RATE
      const envelope =
        t < 0.015 ? t / 0.015 : Math.exp((-(t - 0.015) * 7) / seconds)
      const tone =
        Math.sin(2 * Math.PI * freq * t) +
        0.22 * Math.sin(2 * Math.PI * freq * 2.01 * t)
      const value = tone * envelope * gain
      dry[start + i] = (dry[start + i] ?? 0) + value
      wet[start + i] = (wet[start + i] ?? 0) + value * 0.35
    }
  }
  PARTY_CONFETTI.forEach((burst, index) => {
    const at = burst.at / 1000
    pop(at)
    // A rising run, one step higher each burst.
    const base = Math.min(index, PENTATONIC.length - 4)
    for (let k = 0; k < 4; k += 1)
      bell(at + 0.04 + k * 0.1, hz(PENTATONIC[base + k] ?? 74), 1.4, 0.07)
  })
  // A short, dark echo: 0.23 s delay, feedback 0.32, one-pole low-pass (about 2.4 kHz), mixed under the dry sound.
  const delay = Math.floor(0.23 * RATE)
  const echo = new Float32Array(length)
  const lp = 1 - Math.exp((-2 * Math.PI * 2400) / RATE)
  let dark = 0
  for (let i = 0; i < length; i += 1) {
    const back = i >= delay ? (echo[i - delay] ?? 0) : 0
    dark += lp * ((wet[i] ?? 0) + back * 0.32 - dark)
    echo[i] = dark
  }
  const attack = Math.floor(0.2 * RATE)
  const out = new Int16Array(length)
  for (let i = 0; i < length; i += 1) {
    const ramp = i < attack ? i / attack : 1
    const mixed = ((dry[i] ?? 0) + (echo[i] ?? 0)) * MASTER * ramp
    out[i] = Math.round(Math.max(-1, Math.min(1, mixed)) * 32767 * 0.8)
  }
  return out
}

/** A 44-byte RIFF header and the samples, little-endian mono PCM16. */
export function wavBytes(samples: Int16Array): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)
  const text = (at: number, value: string) =>
    [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, RATE, true)
  view.setUint32(28, RATE * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  samples.forEach((sample, i) => view.setInt16(44 + i * 2, sample, true))
  return bytes
}

let ready: Promise<string | null> | null = null
// The file is rendered once per install; a failure is remembered for this run (the party stays silent).
function partyFileUri() {
  ready ??= (async () => {
    try {
      // The native modules are absent in some builds and in Jest: the party is then silent.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const files: typeof FileSystemModule = require('expo-file-system')
      const { File, Paths } = files
      const file = new File(Paths.cache, FILE_NAME)
      if (!file.exists) {
        file.create()
        file.write(wavBytes(renderPartySamples()))
      }
      return file.uri
    } catch {
      return null
    }
  })()
  return ready
}

/** Plays the party's sound from now; null where audio is missing. Call `stop` when she is home or it is cut short. */
export async function playPartySound(): Promise<PartySound | null> {
  const uri = await partyFileUri()
  if (!uri) return null
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createAudioPlayer }: typeof AudioModule = require('expo-audio')
    const player = createAudioPlayer({ uri })
    player.volume = 1
    player.play()
    let closed = false
    const close = () => {
      if (closed) return
      closed = true
      try {
        player.remove()
      } catch {
        // Already released.
      }
    }
    const timer = setTimeout(
      close,
      (Math.max(...PARTY_CONFETTI.map((c) => c.at)) / 1000 + TAIL_S) * 1000,
    )
    return {
      stop() {
        if (closed) return
        clearTimeout(timer)
        const steps = 5
        let step = 0
        const fade = setInterval(() => {
          step += 1
          try {
            player.volume = Math.max(0, 1 - step / steps)
          } catch {
            // Released meanwhile.
          }
          if (step >= steps) {
            clearInterval(fade)
            close()
          }
        }, FADE_MS / steps)
      },
    }
  } catch {
    return null
  }
}
