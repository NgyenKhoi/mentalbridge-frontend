import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { mockServer } from '@/tests/mocks/server'

import SafetyDirectoryFlow from './SafetyDirectoryFlow'

const URL_ = 'http://localhost/api/care/safety-directory'

function entry(
  id: string,
  type: 'FACILITY' | 'HOTLINE',
  name: string,
  phone: string,
  coverage: Record<string, unknown> = {
    level: 'PROVINCE',
    provinceCode: '01',
    provinceName: 'Hà Nội',
    districtCode: null,
    districtName: null,
  },
) {
  return {
    directoryEntryId: `123e4567-e89b-42d3-a456-42661417400${id}`,
    name,
    type,
    phone,
    address: type === 'FACILITY' ? 'Số 1 Phố Kiểm thử' : null,
    coverage: [coverage],
    sourceName: 'Nguồn kiểm thử',
    sourceReference: 'https://example.org/nguon',
    reviewedAt: '2026-09-01T00:00:00Z',
    verifiedAt: '2026-09-01T00:00:00Z',
  }
}

function payload(state: string, entries: unknown[] = []) {
  return {
    trigger: 'HELP_NOW',
    state,
    areaWording: 'Cơ sở trong khu vực đã chọn',
    safetyGuidance:
      'Nếu bạn cảm thấy mình không an toàn hoặc có nguy cơ gây hại cho bản thân, hãy chủ động liên hệ dịch vụ khẩn cấp hoặc cơ sở y tế phù hợp tại khu vực của bạn.',
    limitation:
      'MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám sát con người 24/7 và không tự động liên hệ bên thứ ba.',
    entries,
  }
}

const results = payload('RESULTS', [
  entry('1', 'FACILITY', 'Bệnh viện kiểm thử', '024 000 0000'),
  entry('2', 'HOTLINE', 'Đường dây kiểm thử', '0241111111'),
  entry('3', 'HOTLINE', 'Đường dây 111', '111', { level: 'NATIONWIDE' }),
  entry('4', 'HOTLINE', '115 từ thư mục', '115', { level: 'NATIONWIDE' }),
])

function serve(body: unknown, seen: unknown[] = [], status = 200) {
  mockServer.use(
    http.post(URL_, async ({ request }) => {
      seen.push(await request.json())
      return HttpResponse.json(body as never, { status })
    }),
  )
}

describe('SafetyDirectoryFlow', () => {
  it('shows the fixed national contacts and a lookup button that says why it is idle', () => {
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    const strip = screen.getByRole('region', { name: 'Đường dây toàn quốc' })
    expect(within(strip).getByText('112')).toBeInTheDocument()
    expect(within(strip).getByText('115')).toBeInTheDocument()
    expect(
      within(strip).getByRole('link', { name: /^Gọi Tổng đài khẩn cấp/ }),
    ).toHaveAttribute('href', 'tel:112')
    expect(
      screen.getByRole('heading', {
        name: 'Tìm nơi hỗ trợ theo khu vực',
        level: 1,
      }),
    ).toBeVisible()
    const search = screen.getByRole('button', { name: 'Tra cứu' })
    expect(search).toHaveAttribute('aria-disabled', 'true')
    expect(search).toHaveAccessibleDescription(
      'Hãy chọn một tỉnh/thành phố hoặc nhập khu vực để tra cứu.',
    )
  })

  it('looks enabled once an area is chosen and sends nothing before that', async () => {
    const seen: unknown[] = []
    serve(results, seen)
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Hãy chọn một tỉnh/thành phố hoặc nhập khu vực để tra cứu.',
    )
    expect(seen).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Hà Nội' }))
    expect(screen.getByRole('button', { name: 'Tra cứu' })).not.toHaveAttribute(
      'aria-disabled',
    )
  })

  it('looks up a province chip, splits nationwide from area entries and filters by type', async () => {
    const seen: unknown[] = []
    serve(results, seen)
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    await user.click(screen.getByRole('button', { name: 'Hà Nội' }))
    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Nơi hỗ trợ tại Hà Nội',
        level: 2,
      }),
    ).toBeVisible()
    expect(seen).toEqual([{ trigger: 'HELP_NOW', provinceCode: '01' }])
    expect(
      screen.getByText('2 kết quả · Cơ sở trong khu vực đã chọn'),
    ).toBeVisible()
    // Nationwide 111 joins the strip; the directory 115 duplicates the fixed one.
    const strip = screen.getByRole('region', { name: 'Đường dây toàn quốc' })
    expect(within(strip).getByText('Đường dây 111')).toBeVisible()
    expect(within(strip).queryByText('115 từ thư mục')).toBeNull()
    expect(screen.getByText('Bệnh viện kiểm thử')).toBeVisible()
    expect(screen.getAllByText(/Đã rà soát 01[/]09[/]2026/)).toHaveLength(2)
    expect(
      screen.getAllByRole('link', { name: 'Nguồn kiểm thử' })[0],
    ).toHaveAttribute('href', 'https://example.org/nguon')
    expect(
      screen.getByRole('link', {
        name: 'Gọi Bệnh viện kiểm thử, 024 000 0000',
      }),
    ).toHaveAttribute('href', 'tel:0240000000')

    await user.click(screen.getByRole('button', { name: 'Cơ sở' }))
    expect(
      screen.getByText('1 kết quả · Cơ sở trong khu vực đã chọn'),
    ).toBeVisible()
    expect(screen.queryByText('Đường dây kiểm thử')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Đường dây' }))
    expect(screen.getByText('Đường dây kiểm thử')).toBeVisible()
    expect(screen.queryByText('Bệnh viện kiểm thử')).toBeNull()
  })

  it('sends typed text as manualLocation', async () => {
    const seen: unknown[] = []
    serve(results, seen)
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="POSITIVE_ITEM_9" />)

    await user.type(screen.getByLabelText('Hoặc nhập khu vực'), ' Ba Đình ')
    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))

    await screen.findByText('Bệnh viện kiểm thử')
    expect(seen).toEqual([
      { trigger: 'POSITIVE_ITEM_9', manualLocation: 'Ba Đình' },
    ])
    expect(screen.getByText(/Mục an toàn PHQ-9 đã mở/)).toBeVisible()
  })

  it('points to the nationwide hotlines when the area has no reviewed place', async () => {
    serve(payload('EMPTY'))
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    await user.click(screen.getByRole('button', { name: 'Đà Nẵng' }))
    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Chưa có cơ sở đã rà soát ở khu vực này',
      }),
    ).toBeVisible()
    expect(screen.getByText(/tại Đà Nẵng/)).toBeVisible()
    const state = screen.getByRole('heading', {
      name: 'Chưa có cơ sở đã rà soát ở khu vực này',
    }).parentElement as HTMLElement
    expect(within(state).getByRole('link', { name: '112' })).toHaveAttribute(
      'href',
      'tel:112',
    )
    expect(within(state).getByRole('link', { name: '115' })).toHaveAttribute(
      'href',
      'tel:115',
    )
  })

  it('asks to pick from the list when the area is not recognised', async () => {
    serve(payload('INVALID_AREA'))
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    await user.type(screen.getByLabelText('Hoặc nhập khu vực'), 'abc')
    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))

    expect(
      await screen.findByRole('heading', {
        name: 'Chưa xác định được khu vực',
      }),
    ).toBeVisible()
    expect(
      screen.getByText(/chọn tỉnh\/thành phố trong danh sách/),
    ).toBeVisible()
  })

  it('shows an error with retry that repeats the same request', async () => {
    const seen: unknown[] = []
    serve({ code: 'CARE_DEPENDENCY_FAILED' }, seen, 502)
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    await user.click(screen.getByRole('button', { name: 'TP. Hồ Chí Minh' }))
    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))
    expect(
      await screen.findByRole('heading', {
        name: 'Chưa tra cứu được lúc này',
      }),
    ).toBeVisible()

    serve(results, seen)
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))

    expect(await screen.findByText('Bệnh viện kiểm thử')).toBeVisible()
    expect(seen).toEqual([
      { trigger: 'HELP_NOW', provinceCode: '79' },
      { trigger: 'HELP_NOW', provinceCode: '79' },
    ])
  })

  it('copies a number without spaces and confirms it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await user.click(
      screen.getByRole('button', {
        name: 'Sao chép số Tổng đài khẩn cấp quốc gia',
      }),
    )

    expect(writeText).toHaveBeenCalledWith('112')
    expect(
      await screen.findByText('Đã sao chép số điện thoại'),
    ).toBeInTheDocument()
  })
})
