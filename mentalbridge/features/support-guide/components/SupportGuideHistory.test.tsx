import { http, HttpResponse } from 'msw'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { mockServer } from '@/tests/mocks/server'
import type { SupportGuide } from '../api/support-guide-contract'
import SupportGuideHistory from './SupportGuideHistory'

function guide(
  id: string,
  generatedAt: string,
  levels: readonly [string, string],
  overrides: Partial<SupportGuide> = {},
): SupportGuide {
  return {
    supportGuideId: `30000000-0000-4000-8000-00000000000${id}`,
    guideVersion: 1,
    guidePolicyVersion: 'mb-support-guide-capstone-v1',
    supportEvaluationId: '40000000-0000-4000-8000-000000000001',
    generatedAt,
    guideType: 'ONE_TIME_SUPPORT_GUIDE',
    explanation: { code: 'STANDARD', text: `Ý nghĩa của gợi ý ${id}.` },
    safety: {
      status: 'NEGATIVE_SAFETY_SCREEN',
      reasonCode: 'PHQ9_ITEM9_NEGATIVE',
      policyVersion: 'v1',
      guidanceCode: 'STANDARD_SAFETY_REMINDER',
      guidance: 'Hãy tìm hỗ trợ trực tiếp khi cần.',
    },
    resourceResolution: {
      status: 'AVAILABLE',
      policyVersion: 'v1',
      resolvedAt: generatedAt,
    },
    resources: [
      {
        resourceId: `50000000-0000-4000-8000-00000000000${id}`,
        contentVersion: '1',
        publicationId: `60000000-0000-4000-8000-00000000000${id}`,
        domain: 'ANXIETY_SYMPTOMS',
        role: 'PRIMARY',
        category: 'BREATHING',
        title: `Hít thở ${id}`,
        summary: 'Bài hít thở ngắn.',
        externalUrl: 'https://example.org/breathing',
      },
    ],
    provenance: {
      supportEvaluationPolicyVersion: 'v1',
      assessmentResults: [
        {
          assessmentId: '70000000-0000-4000-8000-000000000001',
          instrument: 'PHQ9',
          questionnaireVersion: '1',
          scoringVersion: '1',
          screeningLevel: levels[0],
        },
        {
          assessmentId: '70000000-0000-4000-8000-000000000002',
          instrument: 'GAD7',
          questionnaireVersion: '1',
          scoringVersion: '1',
          screeningLevel: levels[1],
        },
      ],
    },
    phrasing: { source: 'CARE_APPROVED_STANDARD', status: 'STANDARD' },
    ...overrides,
  }
}

const newest = guide('3', '2026-11-20T03:00:00Z', ['MILD', 'MILD'])
const older = guide('2', '2026-10-10T03:00:00Z', ['MODERATE', 'MILD'], {
  safety: {
    status: 'POSITIVE_SAFETY_SCREEN',
    reasonCode: 'PHQ9_ITEM9_POSITIVE',
    policyVersion: 'v1',
    guidanceCode: 'POSITIVE',
    guidance: 'Hãy gọi đường dây hỗ trợ ngay.',
  },
})
const oldest = guide('1', '2026-09-01T03:00:00Z', ['MINIMAL', 'MILD'])

function serve(pages: Record<string, Record<string, unknown>> | number) {
  mockServer.use(
    http.get('/api/care/support-guides', ({ request }) => {
      if (typeof pages === 'number')
        return HttpResponse.json({ code: 'X' }, { status: pages })
      const cursor = new URL(request.url).searchParams.get('cursor') ?? ''
      return HttpResponse.json(pages[cursor])
    }),
  )
}

describe('SupportGuideHistory', () => {
  it('renders rows with the newest tagged, level pills and actions', async () => {
    serve({
      '': { items: [newest, older], nextCursor: null, hasMore: false },
    })
    render(<SupportGuideHistory />)
    expect(
      await screen.findByRole('heading', { name: 'Lịch sử gợi ý hỗ trợ' }),
    ).toBeVisible()
    expect(await screen.findByText('2 bản gợi ý')).toBeVisible()
    const rows = screen.getAllByRole('listitem').filter((li) => li.tagName)
    const first = rows.find((row) =>
      row.textContent?.includes('Gợi ý hiện tại'),
    )!
    expect(first).toHaveTextContent('PHQ-9: Nhẹ')
    expect(
      within(first).queryByRole('button', {
        name: 'So sánh với gợi ý hiện tại',
      }),
    ).toBeNull()
    const second = rows.find((row) =>
      row.textContent?.includes('Ý nghĩa của gợi ý 2'),
    )!
    expect(second).toHaveTextContent('PHQ-9: Trung bình')
    expect(
      within(second).getByRole('link', { name: /Mở lại hướng dẫn này/ }),
    ).toHaveAttribute(
      'href',
      `/support-guides/${older.supportGuideId}?from=screening-history`,
    )
    expect(
      screen.getByRole('link', { name: /Quay lại gợi ý hiện tại/ }),
    ).toHaveAttribute('href', '/support-guides')
  })

  it('filters to safety-flagged guides only when one exists', async () => {
    const user = userEvent.setup()
    serve({
      '': { items: [newest, older], nextCursor: null, hasMore: false },
    })
    render(<SupportGuideHistory />)
    await user.click(
      await screen.findByRole('button', { name: 'Cần chú ý an toàn' }),
    )
    expect(screen.queryByText('Ý nghĩa của gợi ý 3.')).toBeNull()
    expect(screen.getByText('Ý nghĩa của gợi ý 2.')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Tất cả' }))
    expect(screen.getByText('Ý nghĩa của gợi ý 3.')).toBeVisible()
  })

  it('hides the filter when nothing is flagged', async () => {
    serve({ '': { items: [newest, oldest], nextCursor: null, hasMore: false } })
    render(<SupportGuideHistory />)
    await screen.findByText('2 bản gợi ý')
    expect(screen.queryByRole('group', { name: 'Lọc gợi ý' })).toBeNull()
  })

  it('opens the drawer with safety guidance and closes it with the close button', async () => {
    const user = userEvent.setup()
    serve({
      '': { items: [newest, older], nextCursor: null, hasMore: false },
    })
    render(<SupportGuideHistory />)
    const open = await screen.findByRole('button', {
      name: /^Xem gợi ý ngày 10\/10\/2026/,
    })
    await user.click(open)
    const drawer = await screen.findByRole('dialog', {
      name: /Gợi ý ngày 10\/10\/2026/,
    })
    expect(
      within(drawer).getByText('Hãy gọi đường dây hỗ trợ ngay.'),
    ).toBeVisible()
    expect(
      within(drawer).getByText('Kết quả sàng lọc dùng cho gợi ý'),
    ).toBeVisible()
    expect(within(drawer).getByText('Ý nghĩa kết hợp')).toBeVisible()
    expect(within(drawer).getByText('Hít thở 2')).toBeVisible()
    expect(within(drawer).queryByText('So với gợi ý hiện tại')).toBeNull()
    await user.click(within(drawer).getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(open).toHaveFocus()
  })

  it('compare shows factual level changes against the newest guide', async () => {
    const user = userEvent.setup()
    serve({
      '': { items: [newest, older], nextCursor: null, hasMore: false },
    })
    render(<SupportGuideHistory />)
    await user.click(
      await screen.findByRole('button', { name: 'So sánh với gợi ý hiện tại' }),
    )
    const drawer = await screen.findByRole('dialog')
    expect(within(drawer).getByText('PHQ-9: Trung bình → Nhẹ')).toBeVisible()
    expect(within(drawer).getByText('GAD-7: Nhẹ (không đổi)')).toBeVisible()
  })

  it('loads more with the cursor', async () => {
    const user = userEvent.setup()
    serve({
      '': { items: [newest], nextCursor: 'c2', hasMore: true },
      c2: { items: [oldest], nextCursor: null, hasMore: false },
    })
    render(<SupportGuideHistory />)
    await user.click(await screen.findByRole('button', { name: 'Xem thêm' }))
    expect(await screen.findByText('Ý nghĩa của gợi ý 1.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).toBeNull()
  })

  it('shows the empty state', async () => {
    serve({ '': { items: [], nextCursor: null, hasMore: false } })
    render(<SupportGuideHistory />)
    expect(await screen.findByText('Chưa có gợi ý nào trước đây')).toBeVisible()
  })

  it('shows an error and retries', async () => {
    const user = userEvent.setup()
    serve(503)
    render(<SupportGuideHistory />)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa tải được lịch sử gợi ý',
    )
    serve({ '': { items: [newest], nextCursor: null, hasMore: false } })
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('1 bản gợi ý')).toBeVisible()
  })
})
