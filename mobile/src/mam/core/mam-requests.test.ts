// Ported from mentalbridge/features/mam/mam-requests.test.ts; keep in sync.

import { runMamRequest } from './mam-requests'
import { MAM_FALLBACK_TEXT } from './mam-targets'

const fallback = { text: MAM_FALLBACK_TEXT.EXPLAIN }

describe('runMamRequest', () => {
  afterEach(() => {
    jest.useRealTimers()
  })

  it('returns a validated answer', async () => {
    const result = await runMamRequest(
      'EXPLAIN',
      async () => ({ text: '  Một câu ngắn.  ', focusKind: 'home.next-step' }),
      new AbortController().signal,
    )
    expect(result).toEqual({
      status: 'succeeded',
      answer: { text: 'Một câu ngắn.', focusKind: 'home.next-step' },
    })
  })

  it.each([
    null,
    { text: '' },
    { text: 42 },
    { text: 'x'.repeat(601) },
    { text: 'ok', focusKind: 'https://evil.example' },
    { text: 'ok', href: 'https://evil.example/resources/abc' },
    { text: 'ok', href: '//evil.example' },
    { text: 'ok', href: '/support-plan/abc' },
    { text: 'ok', href: 42 },
    { text: 'ok', focusLabel: 'x'.repeat(41) },
    { text: 'ok', focusLabel: 42 },
  ])('falls back to the template for invalid answer %j', async (value) => {
    const result = await runMamRequest(
      'EXPLAIN',
      async () => value,
      new AbortController().signal,
    )
    expect(result).toEqual({
      status: 'failed',
      reason: 'invalid',
      answer: fallback,
    })
  })

  describe('answer flags and focus label', () => {
    const answerFor = async (value: unknown) =>
      (
        (await runMamRequest(
          'EXPLAIN',
          async () => value,
          new AbortController().signal,
        )) as { status: 'succeeded'; answer: Record<string, unknown> }
      ).answer

    it('keeps a true generated flag for the AI note', async () => {
      expect(await answerFor({ text: 'Giải thích.', generated: true })).toEqual(
        { text: 'Giải thích.', generated: true },
      )
    })

    it('passes only a true generated flag', async () => {
      expect(await answerFor({ text: 'Mẫu.', generated: 'yes' })).toEqual({
        text: 'Mẫu.',
      })
    })

    it('keeps the label of a focus target', async () => {
      expect(
        await answerFor({
          text: 'Việc tiếp theo.',
          focusKind: 'support-plan.focus',
          focusLabel: 'Đến việc này',
        }),
      ).toEqual({
        text: 'Việc tiếp theo.',
        focusKind: 'support-plan.focus',
        focusLabel: 'Đến việc này',
      })
    })
  })

  it('keeps an in-app Resource detail link', async () => {
    const href = '/resources/9b2c-41aa?from=resources&date=2026-10-27'
    const result = await runMamRequest(
      'EXPLAIN',
      async () => ({ text: 'Bài đọc.', href }),
      new AbortController().signal,
    )
    expect(result).toEqual({
      status: 'succeeded',
      answer: { text: 'Bài đọc.', href },
    })
  })

  it('falls back when the source fails', async () => {
    const result = await runMamRequest(
      'EXPLAIN',
      async () => {
        throw new Error('quota')
      },
      new AbortController().signal,
    )
    expect(result).toEqual({
      status: 'failed',
      reason: 'unavailable',
      answer: fallback,
    })
  })

  it('times out, aborts the source and uses the template', async () => {
    jest.useFakeTimers()
    let sourceSignal: AbortSignal | undefined
    const pending = runMamRequest(
      'WHERE_TO_START',
      (signal) => {
        sourceSignal = signal
        return new Promise(() => {})
      },
      new AbortController().signal,
      1000,
    )
    await jest.advanceTimersByTimeAsync(1000)
    await expect(pending).resolves.toEqual({
      status: 'failed',
      reason: 'timeout',
      answer: { text: MAM_FALLBACK_TEXT.WHERE_TO_START },
    })
    expect(sourceSignal?.aborted).toBe(true)
  })

  it('discards a late answer after the caller aborts', async () => {
    const controller = new AbortController()
    let finish: (value: unknown) => void = () => {}
    const pending = runMamRequest(
      'EXPLAIN',
      () => new Promise((resolve) => (finish = resolve)),
      controller.signal,
    )
    controller.abort()
    finish({ text: 'Câu trả lời muộn' })
    await expect(pending).resolves.toEqual({ status: 'aborted' })
  })
})
