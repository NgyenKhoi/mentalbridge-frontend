import { expect, type Page } from '@playwright/test'
import { test } from './test-fixtures'
import { installHomeMocks, homeWorld } from './home-next-step-mocks'

const markerKey = 'mentalbridge.anonymous-claim'

async function setPendingMarker(page: Page) {
  await page.addInitScript((key) => {
    window.localStorage.setItem(
      key,
      JSON.stringify({
        expiresAt: Date.now() + 60 * 60 * 1000,
        email: 'member@example.com',
      }),
    )
  }, markerKey)
}
/** A signed-in account with no Care profile: records PUT /care/profile; the claim step is held out of the way. */
async function mockProfileStep(page: Page) {
  const calls = { puts: [] as unknown[] }
  await page.context().addCookies([
    {
      name: 'mentalbridge_access',
      value: 'synthetic-mb273-e2e-access',
      url: 'http://127.0.0.1:3100',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
  await page.route('**/api/care/profile', async (route) => {
    const request = route.request()
    if (request.method() !== 'PUT') return route.fulfill({ json: null })
    calls.puts.push(request.postDataJSON())
    return route.fulfill({
      json: {
        accountId: '10000000-0000-4000-8000-000000000007',
        ...request.postDataJSON(),
        locale: 'vi-VN',
        timezone: 'Asia/Ho_Chi_Minh',
        reminderEnabled: false,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
        version: 0,
      },
    })
  })
  await page.route('**/api/care/consent-decisions', (route) =>
    route.fulfill({ json: { consentType: 'PRIVACY_POLICY', granted: true } }),
  )
  await page.route('**/api/care/anonymous-assessments/claim', (route) =>
    route.fulfill({
      status: 503,
      json: { type: 'about:blank', status: 503, title: 'held' },
    }),
  )
  return calls
}

test.describe('Claim profile after an anonymous screening', () => {
  test.skip(
    process.env.E2E_RUNTIME === 'live-cross-stack',
    'Care profile and screening state are browser-owned fixtures here.',
  )

  test('dashboard with a pending result and no profile explains it and leads to the profile step', async ({
    page,
  }) => {
    await installHomeMocks(page, homeWorld('first-use'))
    await page.route('**/api/care/profile', (route) =>
      route.fulfill({ json: null }),
    )
    await setPendingMarker(page)
    await page.goto('/dashboard')

    const dialog = page.getByRole('dialog', {
      name: 'Bài sàng lọc bạn vừa làm đang chờ',
    })
    await expect(dialog).toBeVisible()
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    const link = dialog.getByRole('link', { name: 'Hoàn thiện hồ sơ' })
    await expect(link).toBeInViewport()
    await expect(dialog.getByRole('button', { name: 'Để sau' })).toBeVisible()
    await expect(link).toHaveAttribute('href', '/initial-check')
    await link.click()
    await expect(page).toHaveURL(/\/initial-check$/)
  })

  test('"Để sau" closes the dialog and leaves the dashboard usable', async ({
    page,
  }) => {
    await installHomeMocks(page, homeWorld('first-use'))
    await page.route('**/api/care/profile', (route) =>
      route.fulfill({ json: null }),
    )
    await setPendingMarker(page)
    await page.goto('/dashboard')
    const dialog = page.getByRole('dialog', {
      name: 'Bài sàng lọc bạn vừa làm đang chờ',
    })
    await dialog.getByRole('button', { name: 'Để sau' }).click()
    await expect(dialog).toBeHidden()
  })

  test('profile step with a pending result validates, saves and continues to the claim step', async ({
    page,
  }) => {
    await setPendingMarker(page)
    const calls = await mockProfileStep(page)
    await page.goto('/initial-check')

    await expect(
      page.getByRole('heading', {
        name: 'Hoàn thiện hồ sơ để xem kết quả bạn vừa làm.',
      }),
    ).toBeVisible()
    const save = page.getByRole('button', { name: 'Lưu hồ sơ & xem kết quả' })
    await save.click()
    await expect(
      page.getByText('Vui lòng nhập tên gọi hoặc biệt danh của bạn.'),
    ).toBeVisible()
    expect(calls.puts).toHaveLength(0)

    await page.locator('#oj-name-input').fill('Minh An')
    await page.locator('#oj-birth-input').fill('1996')
    await save.click()
    await expect(page).toHaveURL(/\/assessment\/anonymous\/claim/)
    expect(calls.puts).toHaveLength(1)
    expect(calls.puts[0]).toMatchObject({ displayName: 'Minh An' })
  })

  test('profile step without a pending result continues to the questionnaire', async ({
    page,
  }) => {
    const calls = await mockProfileStep(page)
    await page.goto('/initial-check')

    await page.locator('#oj-name-input').fill('Minh An')
    await page.locator('#oj-birth-input').fill('1996')
    await page.getByRole('button', { name: /Lưu thông tin/ }).click()
    await expect(page.getByRole('heading', { name: /PHQ-9/ })).toBeAttached()
    await expect(page).toHaveURL(/\/initial-check$/)
    expect(calls.puts).toHaveLength(1)
  })
})
