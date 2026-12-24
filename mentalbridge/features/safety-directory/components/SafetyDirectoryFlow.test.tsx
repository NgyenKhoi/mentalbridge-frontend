import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { mockServer } from '@/tests/mocks/server'

import SafetyDirectoryFlow from './SafetyDirectoryFlow'

// jsdom has no WebGL; the map's own behaviour is covered in the browser.
vi.mock('./SafetyDirectoryMap', () => ({
  default: ({
    places,
    user,
    tileKey,
  }: {
    places: unknown[]
    user: { latitude: number; longitude: number } | null
    tileKey: string
  }) => (
    <div
      data-testid="map"
      data-places={places.length}
      data-user={user ? `${user.latitude},${user.longitude}` : ''}
      data-key={tileKey}
    />
  ),
}))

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

describe('SafetyDirectoryFlow with the device location', () => {
  const nearPayload = {
    ...payload('RESULTS', [
      {
        ...entry('1', 'FACILITY', 'Bệnh viện gần', '0240000001'),
        distanceKm: 3.42,
      },
      {
        ...entry('2', 'FACILITY', 'Bệnh viện xa', '0240000002'),
        distanceKm: 12.6,
      },
    ]),
    areaWording: 'Cơ sở gần vị trí bạn chia sẻ',
  }
  const LOCATING = 'Đang tìm nơi hỗ trợ gần bạn…'
  const FAILED = 'Không lấy được vị trí. Chọn khu vực bên dưới.'

  type Resolve = (position: {
    coords: { latitude: number; longitude: number }
  }) => void
  type Reject = (error: { code: number }) => void

  function stubGeolocation(
    behave: (success: Resolve, failure: Reject) => void = () => undefined,
  ) {
    const getCurrentPosition = vi.fn(
      (...[success, failure]: [Resolve, Reject, unknown?]) =>
        behave(success, failure),
    )
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    })
    return getCurrentPosition
  }

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'geolocation')
    vi.useRealTimers()
  })

  it('says so and keeps only the few closest places when none is near', async () => {
    const far = [150, 320, 480, 606].map((distanceKm, index) => ({
      ...(nearPayload.entries[0] as object),
      directoryEntryId: `123e4567-e89b-42d3-a456-42661417401${index}`,
      name: `Cơ sở xa ${index}`,
      distanceKm,
    }))
    serve({ ...nearPayload, entries: far }, [])
    stubGeolocation((success) =>
      success({ coords: { latitude: 12.24, longitude: 109.19 } }),
    )
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    expect(
      await screen.findByRole('heading', {
        name: 'Chưa có nơi đã rà soát trong 100 km quanh bạn',
      }),
    ).toBeVisible()
    expect(screen.getByText('3 nơi có khoảng cách ngắn nhất')).toBeVisible()
    expect(screen.queryByText('Cơ sở xa 3')).toBeNull()
  })

  it('loads the map only after the person asks, with the places and their rounded position', async () => {
    const located = nearPayload.entries.map((item, index) => ({
      ...(item as object),
      location: { latitude: 16.07 + index / 100, longitude: 108.15 },
    }))
    serve({ ...nearPayload, entries: located }, [])
    stubGeolocation((success) =>
      success({ coords: { latitude: 16.054407, longitude: 108.202167 } }),
    )
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" mapKey="tile-key" />)

    const toggle = await screen.findByRole('button', {
      name: 'Xem trên bản đồ',
    })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText(/Goong thấy khu vực bản đồ/)).toBeVisible()
    expect(screen.queryByTestId('map')).toBeNull()

    await user.click(toggle)
    const map = await screen.findByTestId('map')
    expect(map).toHaveAttribute('data-places', '2')
    expect(map).toHaveAttribute('data-user', '16.05,108.2')
    expect(map).toHaveAttribute('data-key', 'tile-key')
    expect(screen.getByRole('button', { name: 'Ẩn bản đồ' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('offers no map without a tile key or without facility points', async () => {
    serve(nearPayload, [])
    stubGeolocation((success) =>
      success({ coords: { latitude: 16.05, longitude: 108.2 } }),
    )
    const { unmount } = render(
      <SafetyDirectoryFlow trigger="HELP_NOW" mapKey="tile-key" />,
    )
    await screen.findByRole('heading', { name: 'Nơi hỗ trợ gần bạn' })
    expect(screen.queryByRole('button', { name: 'Xem trên bản đồ' })).toBeNull()
    unmount()

    const located = nearPayload.entries.map((item) => ({
      ...(item as object),
      location: { latitude: 16.07, longitude: 108.15 },
    }))
    serve({ ...nearPayload, entries: located }, [])
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)
    await screen.findByRole('heading', { name: 'Nơi hỗ trợ gần bạn' })
    expect(screen.queryByRole('button', { name: 'Xem trên bản đồ' })).toBeNull()
  })

  it('lets the person choose an area while the browser still asks, and ignores a late position', async () => {
    const seen: unknown[] = []
    serve(nearPayload, seen)
    let answer: Resolve = () => undefined
    stubGeolocation((success) => {
      answer = success
    })
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    await user.click(screen.getByRole('button', { name: 'Chọn khu vực' }))
    expect(screen.getByLabelText('Hoặc nhập khu vực')).toBeVisible()
    answer({ coords: { latitude: 16.05, longitude: 108.2 } })
    expect(screen.queryByText(/Đang tìm nơi hỗ trợ/)).toBeNull()
    expect(seen).toEqual([])
  })

  it('asks once for a coarse fix, sends it rounded and lists places by distance', async () => {
    const seen: unknown[] = []
    serve(nearPayload, seen)
    const getCurrentPosition = stubGeolocation((success) =>
      success({ coords: { latitude: 16.054407, longitude: 108.202167 } }),
    )
    const user = userEvent.setup()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    expect(
      await screen.findByRole('heading', {
        name: 'Nơi hỗ trợ gần bạn',
        level: 2,
      }),
    ).toBeVisible()
    expect(getCurrentPosition).toHaveBeenCalledTimes(1)
    expect(getCurrentPosition.mock.calls[0][2]).toEqual({
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 600000,
    })
    expect(seen).toEqual([
      {
        trigger: 'HELP_NOW',
        nearLocation: { latitude: 16.05, longitude: 108.2 },
      },
    ])
    expect(
      screen.getByText('Cơ sở · Hà Nội · cách khoảng 3,4 km'),
    ).toBeVisible()
    expect(screen.getByText('Cơ sở · Hà Nội · cách khoảng 13 km')).toBeVisible()
    expect(
      screen.getByText('2 kết quả · Cơ sở gần vị trí bạn chia sẻ'),
    ).toBeVisible()
    // The picker waits behind one quiet button.
    expect(screen.queryByLabelText('Hoặc nhập khu vực')).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Chọn khu vực khác' }))
    expect(screen.getByLabelText('Hoặc nhập khu vực')).toBeVisible()
    expect(
      screen.getByRole('heading', { name: 'Khu vực của bạn' }),
    ).toHaveFocus()
    expect(
      screen.queryByRole('button', { name: 'Chọn khu vực khác' }),
    ).toBeNull()

    serve(results, seen)
    await user.click(screen.getByRole('button', { name: 'Hà Nội' }))
    await user.click(screen.getByRole('button', { name: 'Tra cứu' }))
    expect(
      await screen.findByRole('heading', { name: 'Nơi hỗ trợ tại Hà Nội' }),
    ).toBeVisible()
    expect(seen[1]).toEqual({ trigger: 'HELP_NOW', provinceCode: '01' })
  })

  it('shows a calm locating line with the privacy note while it waits, hotlines first', () => {
    stubGeolocation()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    // A live region, so assistive tech hears it without focus moving.
    expect(screen.getByText(LOCATING)).toHaveAttribute('role', 'status')
    expect(
      screen.getByText(
        'Vị trí chỉ dùng một lần để tìm nơi gần bạn và không được lưu lại.',
      ),
    ).toBeVisible()
    expect(screen.queryByLabelText('Hoặc nhập khu vực')).toBeNull()
    expect(
      screen.getByRole('region', { name: 'Đường dây toàn quốc' }),
    ).toBeVisible()
  })

  it.each([
    ['denied', { code: 1 }],
    ['unavailable', { code: 2 }],
    ['timed out', { code: 3 }],
  ])(
    'falls back to the picker when the position is %s, without moving focus',
    async (_label, failure) => {
      const seen: unknown[] = []
      serve(results, seen)
      stubGeolocation((_success, fail) => fail(failure))
      render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

      expect(await screen.findByText(FAILED)).toBeVisible()
      expect(screen.getByLabelText('Hoặc nhập khu vực')).toBeVisible()
      expect(screen.queryByText(LOCATING)).toBeNull()
      expect(document.body).toHaveFocus()
      expect(seen).toEqual([])
    },
  )

  it('falls back when the browser has no geolocation', async () => {
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    expect(await screen.findByText(FAILED)).toBeVisible()
    expect(screen.getByLabelText('Hoặc nhập khu vực')).toBeVisible()
  })

  it('gives the choice back when the permission prompt is left unanswered', () => {
    vi.useFakeTimers()
    stubGeolocation()
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)
    expect(screen.getByText(LOCATING)).toBeVisible()

    act(() => {
      vi.advanceTimersByTime(12_000)
    })

    expect(screen.getByText(FAILED)).toBeVisible()
    expect(screen.getByLabelText('Hoặc nhập khu vực')).toBeVisible()
  })

  it('says so and shows the picker when nothing reviewed is near', async () => {
    serve(payload('EMPTY'))
    stubGeolocation((success) =>
      success({ coords: { latitude: 21.03, longitude: 105.85 } }),
    )
    render(<SafetyDirectoryFlow trigger="HELP_NOW" />)

    expect(
      await screen.findByRole('heading', {
        name: 'Chưa có cơ sở đã rà soát gần bạn',
      }),
    ).toBeVisible()
    expect(screen.getByLabelText('Hoặc nhập khu vực')).toBeVisible()
    expect(screen.getByRole('link', { name: '112' })).toHaveAttribute(
      'href',
      'tel:112',
    )
  })
})
