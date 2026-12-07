import { expect } from '@playwright/test'

import { approvedProfile } from '../fixtures/profile-amendment'
import { test } from './test-fixtures'

test.use({ locale: 'vi-VN', timezoneId: 'Asia/Bangkok' })
test.beforeEach(async ({ request }) => {
  expect(
    (await request.post('http://127.0.0.1:3201/__test/reset')).status(),
  ).toBe(204)
})

for (const [width, height] of [
  [1536, 743],
  [375, 812],
]) {
  test(`a focused profile field is never hidden under the sticky save bar at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    await page.route('**/api/consultation/specialist-profile', (route) =>
      route.fulfill({ json: approvedProfile }),
    )
    await page.goto('/login')
    await page.getByLabel('Email').fill('specialist@example.com')
    await page.getByLabel('Mật khẩu').fill('synthetic-e2e-password')
    await page.getByRole('button', { name: 'Đăng nhập' }).click()
    await expect(page).toHaveURL(/\/specialist\/dashboard$/)
    await page.goto('/specialist/profile')
    const bar = page.locator('[class*="actionBar"]').first()
    await expect(bar).toBeVisible()
    const fields = page.locator(
      '[class*="workspace"] :is(input, textarea, button)',
    )
    let checked = 0
    for (let i = 0; i < (await fields.count()); i++) {
      const field = fields.nth(i)
      if (
        !(await field.isVisible()) ||
        (await field.evaluate((e) => !!e.closest('[class*="actionBar"]')))
      )
        continue
      await field.focus()
      await expect
        .poll(
          () =>
            field.evaluate((e) => {
              const r = e.getBoundingClientRect()
              const b = document
                .querySelector('[class*="actionBar"]')!
                .getBoundingClientRect()
              return r.bottom > b.top && r.top < b.bottom
            }),
          { message: `field ${i} is hidden under the save bar` },
        )
        .toBe(false)
      checked++
    }
    expect(checked).toBeGreaterThan(5)
  })
}
