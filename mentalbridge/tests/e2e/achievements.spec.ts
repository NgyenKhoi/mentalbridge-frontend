import { expect } from '@playwright/test'

import { test } from './test-fixtures'
import { gardenFixture } from '../../features/achievements/testing/garden-fixture'

test.describe.configure({ timeout: 90_000 })

const response = {
  visibilityState: 'VISIBLE',
  preferenceVersion: '0',
  policyVersion: 'achievement-rules-v1',
  calculatedAt: '2026-10-13T05:00:00.000Z',
  sources: [
    {
      domain: 'JOURNAL',
      availability: 'AVAILABLE',
      asOfLocalDate: '2026-10-13',
    },
    {
      domain: 'EMOTION_CHECK_IN',
      availability: 'UNAVAILABLE',
      asOfLocalDate: null,
    },
    { domain: 'RESOURCE', availability: 'AVAILABLE', asOfLocalDate: null },
    { domain: 'COMPANION', availability: 'AVAILABLE', asOfLocalDate: null },
    { domain: 'JOURNEY', availability: 'DEFERRED', asOfLocalDate: null },
  ],
  items: [
    [
      'journal.first-entry',
      'JOURNAL',
      'MILESTONE',
      'FIRST_STEP',
      'Trang viết đầu tiên',
      'EARNED',
    ],
    [
      'journal.streak-3-days',
      'JOURNAL',
      'CONSISTENCY',
      'STEADY_STEP',
      'Một nhịp viết ba ngày',
      'EARNED',
    ],
    [
      'journal.streak-7-days',
      'JOURNAL',
      'CONSISTENCY',
      'DEEPENING_STEP',
      'Một nhịp viết bảy ngày',
      'UNEARNED',
    ],
    [
      'emotion.first-check-in',
      'EMOTION_CHECK_IN',
      'MILESTONE',
      'FIRST_STEP',
      'Lắng nghe cảm xúc đầu tiên',
      'SOURCE_UNAVAILABLE',
    ],
    [
      'emotion.streak-3-days',
      'EMOTION_CHECK_IN',
      'CONSISTENCY',
      'STEADY_STEP',
      'Ba ngày lắng nghe cảm xúc',
      'SOURCE_UNAVAILABLE',
    ],
    [
      'emotion.streak-7-days',
      'EMOTION_CHECK_IN',
      'CONSISTENCY',
      'DEEPENING_STEP',
      'Bảy ngày lắng nghe cảm xúc',
      'SOURCE_UNAVAILABLE',
    ],
    [
      'resource.first-completion',
      'RESOURCE',
      'MILESTONE',
      'FIRST_STEP',
      'Tài nguyên đầu tiên đã hoàn thành',
      'EARNED',
    ],
    [
      'resource.variety-3',
      'RESOURCE',
      'MILESTONE',
      'STEADY_STEP',
      'Khám phá ba tài nguyên khác nhau',
      'UNEARNED',
    ],
    [
      'resource.practice-3-days',
      'RESOURCE',
      'CONSISTENCY',
      'STEADY_STEP',
      'Thực hành trong ba ngày khác nhau',
      'EARNED',
    ],
    [
      'resource.practice-7-days',
      'RESOURCE',
      'CONSISTENCY',
      'DEEPENING_STEP',
      'Thực hành trong bảy ngày khác nhau',
      'UNEARNED',
    ],
    [
      'companion.first-message',
      'COMPANION',
      'MILESTONE',
      'FIRST_STEP',
      'Lời chào đầu tiên với Mầm',
      'UNEARNED',
    ],
    [
      'journey.new-chapter',
      'JOURNEY',
      'JOURNEY',
      'JOURNEY',
      'Một chương mới',
      'DEFERRED',
    ],
  ].map(([definitionId, domain, kind, tier, title, status]) => ({
    definitionId,
    domain,
    kind,
    tier,
    title,
    description: 'Mốc riêng tư dựa trên hoạt động đã lưu.',
    status,
    evidenceClass:
      domain === 'JOURNEY'
        ? 'USER_CONFIRMED_JOURNEY'
        : domain === 'RESOURCE' && definitionId.includes('practice')
          ? 'OWNER_PRACTICE_WINDOW'
          : kind === 'CONSISTENCY'
            ? 'OWNER_STREAK_MILESTONE'
            : 'OWNER_SOURCE_FACT',
    unlockedAt: status === 'EARNED' ? '2026-10-12T05:00:00.000Z' : null,
    ruleVersion: 'achievement-rules-v1',
    privacy: 'PRIVATE',
    progress:
      status === 'SOURCE_UNAVAILABLE' || status === 'DEFERRED'
        ? null
        : {
            current: status === 'EARNED' ? 1 : 0,
            target: 1,
            unit: 'EVENT',
          },
  })),
}

test('renders the complete garden catalog with keyboard camera controls and source-only replay', async ({
  context,
  page,
}) => {
  await context.addCookies([
    {
      name: 'mentalbridge_access',
      value: 'synthetic-resource-e2e-access',
      domain: '127.0.0.1',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
  await page.route('**/api/achievements?*', async (route) => {
    expect(route.request().method()).toBe('GET')
    expect(new URL(route.request().url()).searchParams.get('garden')).toBe(
      'true',
    )
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { ETag: '"0"' },
      body: JSON.stringify(gardenFixture()),
    })
  })
  let releaseScene: () => void = () => undefined
  const sceneGate = new Promise<void>((resolve) => {
    releaseScene = resolve
  })
  await page.route('**/_next/static/chunks/*.js', async (route) => {
    const response = await route.fetch()
    if ((await response.text()).includes('data-garden-motion')) await sceneGate
    await route.fulfill({ response })
  })
  try {
    await page.goto('/achievements', { waitUntil: 'domcontentloaded' })
    await page
      .getByRole('button', {
        name: 'Xem \u0111\u00f3a hoa v\u1eeba n\u1edf',
        exact: true,
      })
      .click()
  } finally {
    releaseScene()
  }
  const scene = page.locator('[data-garden-motion]')
  await expect(scene.locator('canvas')).toBeVisible({ timeout: 30_000 })
  await scene.scrollIntoViewIfNeeded()
  await expect(page.getByText('20 hoa đã nở')).toBeVisible()
  await expect(page.getByText('8 cá')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Xoay sang trái', exact: true }),
  ).toBeVisible()
  const zoom = page.getByRole('button', {
    name: 'Phóng to khu vườn',
    exact: true,
  })
  await zoom.focus()
  await page.keyboard.press('Enter')
  await expect(zoom).toBeFocused()
  await page
    .getByRole('button', {
      name: 'Xem trong vườn: Trang viết đầu tiên',
      exact: true,
    })
    .click()
  await expect(
    page.getByRole('region', { name: 'Khu vườn đang nở hoa của bạn' }),
  ).toBeInViewport()
  await expect(
    page.getByRole('button', { name: /Tưới|Ươm tất cả|Khôi phục/ }),
  ).toHaveCount(0)
})

for (const visibilityState of ['VISIBLE', 'HIDDEN'] as const) {
  test(`renders the private gallery accessibly with saved ${visibilityState} preference`, async ({
    context,
    page,
  }, testInfo) => {
    if (visibilityState === 'HIDDEN') {
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    await context.addCookies([
      {
        name: 'mentalbridge_access',
        value: 'synthetic-resource-e2e-access',
        domain: '127.0.0.1',
        path: '/',
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])
    await page.route('**/api/achievements?*', async (route) => {
      expect(route.request().method()).toBe('GET')
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { ETag: '"0"' },
        body: JSON.stringify({ ...response, visibilityState }),
      })
    })

    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 375, height: 812 },
    ]) {
      await page.setViewportSize(viewport)
      await page.goto('/achievements')
      await expect(
        page.getByRole('heading', { name: 'Dấu mốc của bạn' }),
      ).toBeVisible()
      await expect(page.getByText('Chưa thể xác minh').first()).toBeVisible()
      await expect(page.getByText('Chưa mở trong phiên bản này')).toBeVisible()
      await expect(page.getByRole('switch')).toHaveCount(0)
      await expect(
        page.getByRole('button', { name: /(?:Ẩn|Hiện) bộ sưu tập/i }),
      ).toHaveCount(0)
      await expect(page.getByText('Bộ sưu tập đang được ẩn')).toHaveCount(0)
      const scene = page.locator('[data-garden-motion]')
      await expect(scene.locator('canvas')).toBeVisible({ timeout: 30_000 })
      await scene.scrollIntoViewIfNeeded()
      await page.evaluate(() => document.fonts.ready)
      const typography = await page.evaluate(() => {
        const body = document.querySelector('main p')
        const heading = document.querySelector('main h1')
        return {
          body: body ? getComputedStyle(body).fontFamily : '',
          heading: heading ? getComputedStyle(heading).fontFamily : '',
          overflow:
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        }
      })
      expect(typography.body).toContain('Be Vietnam Pro')
      // Page titles use the workspace sans (user-workspace-theme.css), not the serif.
      expect(typography.heading).toContain('plusJakartaSans')
      expect(typography.overflow).toBe(false)
      await page.screenshot({
        path: testInfo.outputPath(`gallery-${viewport.width}.png`),
        fullPage: true,
      })
    }

    const retry = page.getByRole('button', { name: 'Thử lại kết nối' })
    await retry.focus()
    await expect(retry).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(
      page.getByRole('heading', { name: 'Trang viết đầu tiên' }),
    ).toBeVisible()
  })
}
