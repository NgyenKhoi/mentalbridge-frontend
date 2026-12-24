import { describe, expect, it } from 'vitest'

import { speechLevel } from './media'
import { phraseGesture, phrasePose, smoothLevel } from './voice-mam-motion'

describe('voice Mầm motion', () => {
  it('alternates talking poses across phrases and nods every third phrase', () => {
    expect([1, 2, 3, 4].map((p) => phrasePose(p, 'neutral', false))).toEqual([
      'speaking',
      'explaining',
      'speaking',
      'explaining',
    ])
    expect([1, 2, 3, 6].map((p) => phraseGesture(p, 'neutral'))).toEqual([
      null,
      null,
      'nod',
      'nod',
    ])
  })

  it('opens a comfort reply with a hug, then stays gentle and still', () => {
    expect(phrasePose(1, 'comfort', true)).toBe('sit_hug')
    expect(phrasePose(1, 'comfort', false)).toBe('gentle')
    expect(phrasePose(4, 'comfort', false)).toBe('gentle')
    expect(phraseGesture(3, 'comfort')).toBeNull()
  })

  it('rises fast and falls slowly so the body follows syllables without trembling', () => {
    expect(smoothLevel(0, 1)).toBe(0.5)
    expect(smoothLevel(1, 0)).toBeCloseTo(0.85)
  })

  it('reads silence as 0 and loud speech as at most 1', () => {
    expect(speechLevel(new Float32Array(256))).toBe(0)
    expect(speechLevel(new Float32Array(256).fill(0.5))).toBe(1)
    expect(speechLevel(new Float32Array(256).fill(0.05))).toBeCloseTo(0.3)
  })
})
