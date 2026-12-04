import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AiConsentSection from './AiConsentSection'

const decision = (consentType: string, policyVersion: string, n: number) => ({
  decisionId: `10000000-0000-4000-8000-00000000000${String(n)}`,
  consentType,
  policyVersion,
  granted: true,
  decidedAt: '2026-12-01T00:00:00Z',
})
const notice = (consentType: string, version: string) => ({
  consentType,
  version,
  locale: 'vi-VN',
  title: 'Thông báo',
  content: `Nội dung ${consentType}`,
  capstoneOnly: true,
})

let posted: unknown[] = []

function serve(decisions: unknown[]) {
  posted = []
  vi.stubGlobal(
    'fetch',
    vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      const path = String(url)
      if (path === '/api/care/consent-decisions') {
        posted.push(JSON.parse(String(init?.body)))
        return Promise.resolve(new Response('{}', { status: 201 }))
      }
      if (path === '/api/care/consents')
        return Promise.resolve(Response.json({ decisions }))
      if (path === '/api/care/ai-processing-disclosure')
        return Promise.resolve(
          Response.json(notice('AI_PROCESSING', 'ai-processing-capstone-v2')),
        )
      if (path === '/api/care/ai-context-processing-disclosure')
        return Promise.resolve(
          Response.json(
            notice(
              'AI_CONTEXT_PROCESSING',
              'ai-context-processing-capstone-v1',
            ),
          ),
        )
      return Promise.resolve(new Response(null, { status: 404 }))
    }),
  )
}

describe('AiConsentSection', () => {
  beforeEach(() => window.history.replaceState(null, '', '/profile'))
  afterEach(() => vi.unstubAllGlobals())

  it('switches the chat level on, and asks for it before the context level with a visible reason', async () => {
    serve([])
    const user = userEvent.setup()
    render(<AiConsentSection />)

    const chat = await screen.findByRole('switch', {
      name: 'AI trò chuyện',
    })
    const context = screen.getByRole('switch', { name: 'AI dùng bối cảnh' })
    expect(context).toHaveAttribute('aria-disabled', 'true')
    expect(context).toHaveAccessibleDescription(
      'Bật “AI trò chuyện” trước, rồi mới bật được mục này.',
    )

    await user.click(context)
    expect(posted).toEqual([])
    await user.click(chat)
    await waitFor(() => expect(chat).toHaveAttribute('aria-checked', 'true'))
    expect(posted).toEqual([
      {
        consentType: 'AI_PROCESSING',
        policyVersion: 'ai-processing-capstone-v2',
        granted: true,
      },
    ])
    expect(context).not.toHaveAttribute('aria-disabled')
  })

  it('withdraws the context level with granted: false', async () => {
    serve([
      decision('AI_PROCESSING', 'ai-processing-capstone-v2', 1),
      decision('AI_CONTEXT_PROCESSING', 'ai-context-processing-capstone-v1', 2),
    ])
    const user = userEvent.setup()
    render(<AiConsentSection />)

    const context = await screen.findByRole('switch', {
      name: 'AI dùng bối cảnh',
    })
    expect(context).toHaveAttribute('aria-checked', 'true')
    await user.click(context)
    await waitFor(() =>
      expect(context).toHaveAttribute('aria-checked', 'false'),
    )
    expect(posted).toEqual([
      {
        consentType: 'AI_CONTEXT_PROCESSING',
        policyVersion: 'ai-context-processing-capstone-v1',
        granted: false,
      },
    ])
  })

  it('offers the way back only to a same-site path when opened from another page', async () => {
    serve([])
    window.history.replaceState(
      null,
      '',
      '/profile?returnTo=%2Fai-companion#ai-consent',
    )
    const { unmount } = render(<AiConsentSection />)
    expect(
      await screen.findByRole('link', { name: 'Quay lại chỗ đang làm' }),
    ).toHaveAttribute('href', '/ai-companion')
    expect(
      screen.getByRole('region', { name: 'Mầm được dùng AI đến đâu' }),
    ).toHaveFocus()
    unmount()

    window.history.replaceState(
      null,
      '',
      '/profile?returnTo=%2F%2Fevil.example#ai-consent',
    )
    render(<AiConsentSection />)
    await screen.findByRole('switch', { name: 'AI trò chuyện' })
    expect(
      screen.queryByRole('link', { name: 'Quay lại chỗ đang làm' }),
    ).toBeNull()
  })
})
