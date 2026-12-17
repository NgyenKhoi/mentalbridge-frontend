import { expect, test } from '@playwright/test'

const resultsResponse = {
  trigger: 'HELP_NOW',
  state: 'RESULTS',
  areaWording: 'Cơ sở trong khu vực đã chọn',
  safetyGuidance:
    'Nếu bạn cảm thấy mình không an toàn hoặc có nguy cơ gây hại cho bản thân, hãy chủ động liên hệ dịch vụ khẩn cấp hoặc cơ sở y tế phù hợp tại khu vực của bạn.',
  limitation:
    'MentalBridge không cung cấp dịch vụ ứng cứu khẩn cấp, không giám sát con người 24/7 và không tự động liên hệ bên thứ ba.',
  entries: [
    {
      directoryEntryId: '123e4567-e89b-42d3-a456-426614174000',
      name: 'Cơ sở hỗ trợ tổng hợp',
      type: 'FACILITY',
      phone: '0240000000',
      address: 'Khu vực tổng hợp',
      coverage: [
        {
          level: 'PROVINCE',
          provinceCode: '01',
          provinceName: 'Hà Nội',
          districtCode: null,
          districtName: null,
        },
      ],
      sourceName: 'Synthetic review source',
      sourceReference: 'synthetic://review-001',
      reviewedAt: '2026-09-01T00:00:00Z',
      verifiedAt: '2026-09-01T00:00:00Z',
    },
  ],
}

test.describe('reviewed safety directory consumer flow', () => {
  test('lists the facilities nearest to the device after one location read', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 16.06789, longitude: 108.22083 })
    const requests: Record<string, unknown>[] = []
    await page.route('**/api/care/safety-directory', async (route) => {
      requests.push(route.request().postDataJSON())
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...resultsResponse,
          entries: [{ ...resultsResponse.entries[0], distanceKm: 2.34 }],
        }),
      })
    })

    await page.goto('/safety-directory')

    await expect(
      page.getByRole('heading', { name: 'Nơi hỗ trợ gần bạn' }),
    ).toBeVisible()
    await expect(page.getByText(/cách khoảng 2,3 km/)).toBeVisible()
    expect(requests).toEqual([
      {
        trigger: 'HELP_NOW',
        nearLocation: { latitude: 16.07, longitude: 108.22 },
      },
    ])
    await page.getByRole('button', { name: 'Chọn khu vực khác' }).click()
    await expect(
      page.getByRole('button', { name: 'Đà Nẵng', exact: true }),
    ).toBeVisible()
  })

  test('falls back to choosing an area when the location is refused', async ({
    page,
  }) => {
    let requestBody: Record<string, unknown> | undefined
    await page.route('**/api/care/safety-directory', async (route) => {
      requestBody = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(resultsResponse),
      })
    })

    await page.goto('/safety-directory')
    await expect(
      page.getByText('Không lấy được vị trí. Chọn khu vực bên dưới.'),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Hà Nội', exact: true }).click()
    await page.getByRole('button', { name: 'Tra cứu', exact: true }).click()

    await expect(
      page.getByRole('heading', { name: 'Nơi hỗ trợ tại Hà Nội' }),
    ).toBeVisible()
    const facility = page
      .getByRole('listitem')
      .filter({ hasText: 'Cơ sở hỗ trợ tổng hợp' })
    await expect(
      facility.getByRole('link', { name: /^Gọi Cơ sở hỗ trợ tổng hợp/ }),
    ).toHaveAttribute('href', 'tel:0240000000')
    await expect(
      facility.getByRole('button', { name: /^Sao chép số/ }),
    ).toBeVisible()
    expect(requestBody).toEqual({ trigger: 'HELP_NOW', provinceCode: '01' })
  })

  test('renders an invalid-area response without inventing a facility', async ({
    page,
  }) => {
    await page.route('**/api/care/safety-directory', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...resultsResponse,
          state: 'INVALID_AREA',
          entries: [],
        }),
      })
    })

    await page.goto('/safety-directory')
    await page
      .getByLabel('Hoặc nhập khu vực')
      .fill('Khu vực tổng hợp không khớp')
    await page.getByRole('button', { name: 'Tra cứu', exact: true }).click()

    await expect(
      page.getByRole('heading', { name: 'Chưa xác định được khu vực' }),
    ).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Cơ sở hỗ trợ tổng hợp' }),
    ).not.toBeVisible()
  })

  test('surfaces a dependency outage as unavailable instead of a success-shaped result', async ({
    page,
  }) => {
    await page.route('**/api/care/safety-directory', async (route) => {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'CARE_DEPENDENCY_FAILED' }),
      })
    })

    await page.goto('/safety-directory')
    await page.getByLabel('Hoặc nhập khu vực').fill('Hà Nội')
    await page.getByRole('button', { name: 'Tra cứu', exact: true }).click()

    await expect(
      page.getByRole('heading', { name: 'Chưa tra cứu được lúc này' }),
    ).toBeVisible()
    await expect(page.getByText(/Danh sách chưa tải được/)).toBeVisible()
  })

  test('preserves the positive item-9 trigger from the assessment entry link', async ({
    page,
  }) => {
    let requestBody: Record<string, unknown> | undefined
    await page.route('**/api/care/safety-directory', async (route) => {
      requestBody = route.request().postDataJSON()
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...resultsResponse,
          trigger: 'POSITIVE_ITEM_9',
          state: 'EMPTY',
          entries: [],
        }),
      })
    })

    await page.goto('/safety-directory?trigger=positive-item-9')
    await expect(page.getByText(/Mục an toàn PHQ-9 đã mở/)).toBeVisible()
    await page.getByRole('button', { name: 'Hà Nội', exact: true }).click()
    await page.getByRole('button', { name: 'Tra cứu', exact: true }).click()

    expect(requestBody).toEqual({
      trigger: 'POSITIVE_ITEM_9',
      provinceCode: '01',
    })
  })
})
