import { PARTY_CONFETTI } from './core/mam-party'
import { renderPartySamples, wavBytes } from './mam-party-sound'

describe('party sound', () => {
  const samples = renderPartySamples()

  it('lasts until the last burst plus the echo tail, and is audible but never clips', () => {
    const last = Math.max(...PARTY_CONFETTI.map((c) => c.at)) / 1000
    expect(samples.length / 22_050).toBeCloseTo(last + 3.5, 1)
    const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0)
    expect(peak).toBeGreaterThan(1000)
    expect(peak).toBeLessThan(32767)
  })

  it('wraps the samples in a mono 16-bit PCM wav header', () => {
    const bytes = wavBytes(new Int16Array([1, -2, 3]))
    const text = (at: number, n: number) =>
      String.fromCharCode(...bytes.slice(at, at + n))
    expect(text(0, 4)).toBe('RIFF')
    expect(text(8, 8)).toBe('WAVEfmt ')
    expect(text(36, 4)).toBe('data')
    expect(bytes.length).toBe(44 + 6)
    expect(new DataView(bytes.buffer).getInt16(46, true)).toBe(-2)
  })
})
