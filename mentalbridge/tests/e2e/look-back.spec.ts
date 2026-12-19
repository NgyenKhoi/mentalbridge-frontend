import { expect, type Page } from '@playwright/test'

import { buildJourney } from '../../features/look-back/look-back-chapters'
import { composeLookBack } from '../../features/look-back/look-back-model'
import { makeDashboard } from '../fixtures/look-back'
import { context, makeSummary, report } from '../fixtures/reassessment-review'
import { test } from './test-fixtures'

const accessCookie = 'mentalbridge_access'
const widths = [1536, 1440, 1280, 768, 375]

async function expectNoHorizontalOverflow(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      { timeout: 10_000 },
    )
    .toBe(true)
}

// Screenshots go to the story's capture folder when LOOKBACK_SHOTS_DIR is set, else to the test output.
async function shot(
  page: Page,
  testInfo: { outputPath: (name: string) => string },
  name: string,
) {
  const dir = process.env.LOOKBACK_SHOTS_DIR
  await page.screenshot({
    path: dir
      ? `${dir}/${name}-viewport.png`
      : testInfo.outputPath(`${name}-viewport.png`),
    fullPage: false,
  })
  return page.screenshot({
    path: dir
      ? `${dir}/${name}-full.png`
      : testInfo.outputPath(`${name}-full.png`),
    fullPage: true,
  })
}

// Chặng 1 ran 26/10–8/11 and was closed by a reassessment the evening before chặng 2 started.
const closedSummary = (patch: Record<string, unknown> = {}) =>
  makeSummary({
    composedAt: '2026-11-08T20:00:00+07:00',
    currentPeriod: {
      startAt: '2026-10-26T00:00:00+07:00',
      endAt: '2026-11-09T00:00:00+07:00',
    },
    previousPeriod: {
      startAt: '2026-10-12T00:00:00+07:00',
      endAt: '2026-10-26T00:00:00+07:00',
    },
    selfReportedExperience: {
      state: 'AVAILABLE',
      unavailableReason: null,
      source: { ...report, currentExperience: 'BETTER' },
    },
    ...patch,
  })

function lookBack(
  state: 'IN_PROGRESS' | 'REVIEW_DUE',
  extra: Record<string, unknown> = {},
) {
  const base = makeDashboard([3, 3, 4, 3, 4, 4, 3, 4, 5, 4, 4, 5, 4, 5])
  // Chặng 1 starts on the fourth of the fixture's 30 days.
  const first = [2, 1, 3, null, 2, 4, 3, 2, null, 3, 4, 4, 5, 3]
  const daily = base.daily.map((day, index) => {
    const level = first[index - 3] ?? null
    return level === null
      ? day
      : { ...day, emotions: 1, emotionLevel: level, total: day.total + 1 }
  })
  const dashboard = { ...base, daily }
  return {
    ...composeLookBack({
      dashboard,
      conversations: null,
      progress: [],
      degraded: false,
    }),
    journey: buildJourney({
      summaries: [closedSummary() as never],
      dashboard,
      cycle: {
        policyVersion: 'support-plan-cycle-v1',
        lengthDays: 14,
        timezone: 'Asia/Ho_Chi_Minh',
        cycleNumber: 2,
        startedOn: '2026-11-09',
        reviewDueOn: '2026-11-22',
        currentDay: 14,
        pausedDays: 0,
        state,
      } as never,
      timeZone: 'Asia/Ho_Chi_Minh',
    }),
    ...extra,
  }
}

async function routeCompanion(page: Page) {
  const patches: unknown[] = []
  const chapters: Record<string, unknown>[] = []
  await page.route(/\/api\/companion-state(\/.*)?$/, async (route) => {
    const request = route.request()
    if (request.method() === 'PATCH') {
      const body = JSON.parse(request.postData() ?? '{}')
      patches.push(body)
      if (body.chapter)
        chapters.push({
          kind: 'PLAN',
          ...body.chapter,
          updatedAt: '2026-11-22T03:00:00Z',
        })
    }
    return route.fulfill({
      json: {
        focus: null,
        chapters,
        commitments: [],
        sessions: [],
        ui: { guide: null, seen: [] },
        revision: 1 + patches.length,
      },
    })
  })
  return patches
}

test.describe('look-back', () => {
  test.use({ timezoneId: 'Asia/Ho_Chi_Minh' })

  test.beforeEach(async ({ context: browser, page }) => {
    await browser.addCookies([
      {
        name: accessCookie,
        value: 'synthetic-mb273-e2e-access',
        url: 'http://127.0.0.1:3100',
        httpOnly: true,
        sameSite: 'Lax',
      },
    ])
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await routeCompanion(page)
  })

  for (const width of widths)
    test(`overview, then a closed chặng, at ${width}`, async ({
      page,
    }, testInfo) => {
      await page.route('**/api/look-back**', (route) =>
        route.fulfill({ status: 200, json: lookBack('IN_PROGRESS') }),
      )
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/nhin-lai')

      const tabs = page.getByRole('tab')
      await expect(tabs).toHaveText(
        ['Từ lúc bắt đầu', 'Chặng 1 · 26/10–8/11', 'Chặng 2 · đang diễn ra'],
        // The first load also waits for the companion state.
        { timeout: 15_000 },
      )
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByText('Dễ chịu hơn trước').first()).toBeVisible()
      await expectNoHorizontalOverflow(page)
      await shot(page, testInfo, `look-back-overview-${width}`)

      await tabs.nth(1).click()
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
      await expect(page.getByRole('tabpanel')).toContainText(
        'Dễ chịu hơn trước',
      )
      await expect(page.getByRole('button', { name: /Sửa/ })).toHaveCount(0)
      await expectNoHorizontalOverflow(page)
      await shot(page, testInfo, `look-back-chapter-${width}`)

      // Every day sits on one row with room around it, and opens its own details.
      const days = page.getByRole('button', { name: /^Ngày \d+, / })
      await expect(days).toHaveCount(14)
      const left = await days.evaluateAll((items) =>
        items.map((item) => item.getBoundingClientRect().left),
      )
      for (let index = 1; index < left.length; index += 1)
        expect(left[index] - left[index - 1]).toBeGreaterThanOrEqual(56)
      await days.nth(3).click()
      const details = page.getByRole('dialog', { name: 'Ngày 4 (29/10)' })
      await expect(details).toContainText('Chặng 1 · Thứ Năm')
      await shot(page, testInfo, `look-back-day-${width}`)
      await details.getByRole('button', { name: /Ngày 5/ }).click()
      await expect(
        page.getByRole('dialog', { name: 'Ngày 5 (30/10)' }),
      ).toContainText('Ngày này bạn chưa ghi cảm xúc.')
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })

  for (const width of widths)
    test(`closing a due chặng at ${width}`, async ({ page }, testInfo) => {
      const posted: unknown[] = []
      await page.route('**/api/look-back**', (route) =>
        route.fulfill({ status: 200, json: lookBack('REVIEW_DUE') }),
      )
      await page.route('**/api/care/reassessment-summaries', (route) =>
        route.fulfill({ status: 200, json: context }),
      )
      await page.route('**/api/care/reassessment-self-reports', (route) => {
        if (route.request().method() === 'POST') {
          posted.push(JSON.parse(route.request().postData() ?? '{}'))
          return route.fulfill({ status: 201, json: report })
        }
        return route.fulfill({
          status: 404,
          json: { code: 'SELF_REPORT_NOT_FOUND' },
        })
      })
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/nhin-lai?close=1')

      await expect(
        page.getByRole('heading', { level: 1, name: 'Khép chặng 2' }),
      ).toBeVisible({ timeout: 15_000 })
      await page.getByRole('radio', { name: /Gần như không thay đổi/ }).check()
      await page.getByRole('button', { name: 'Bớt tự trách mình' }).click()
      await expect(
        page.getByRole('button', { name: 'Bớt tự trách mình' }),
      ).toHaveAttribute('aria-pressed', 'true')
      await expectNoHorizontalOverflow(page)
      await shot(page, testInfo, `look-back-close-${width}`)

      await page.getByRole('button', { name: 'Lưu và để sau' }).click()
      await expect(
        page.getByRole('link', { name: 'Làm lại bài sàng lọc' }),
      ).toHaveAttribute('href', '/initial-check?purpose=reassessment', {
        // Saving makes three cold BFF calls on the first test of a run.
        timeout: 15_000,
      })
      expect(posted).toEqual([
        expect.objectContaining({
          currentPeriod: context.currentPeriod,
          currentExperience: 'ABOUT_THE_SAME',
        }),
      ])
    })

  test('the specialist card stays on screen when the screening points there', async ({
    page,
  }) => {
    await page.route('**/api/look-back**', (route) =>
      route.fulfill({
        status: 200,
        json: lookBack('IN_PROGRESS', { professionalPointer: true }),
      }),
    )
    await page.goto('/nhin-lai')
    const card = page.getByRole('region', { name: 'Gợi ý kết nối chuyên gia' })
    await expect(card).toBeVisible({ timeout: 15_000 })
    await expect(card.getByRole('link')).toHaveAttribute('href', '/specialists')
  })

  test('error offers a retry that loads the page', async ({ page }) => {
    let calls = 0
    await page.route('**/api/look-back**', (route) =>
      ++calls === 1
        ? route.fulfill({ status: 502, json: { code: 'CARE_UNAVAILABLE' } })
        : route.fulfill({ status: 200, json: lookBack('IN_PROGRESS') }),
    )
    await page.goto('/nhin-lai')
    await page.getByRole('button', { name: 'Thử lại' }).click()
    await expect(
      page.getByRole('tab', { name: 'Từ lúc bắt đầu' }),
    ).toBeVisible()
  })
})
