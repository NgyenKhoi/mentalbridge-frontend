import { expect, type Page } from '@playwright/test'

import {
  combinedMeaningFixture,
  completedScreeningEpisodeFixture,
  supportEvaluationFixture,
} from '../fixtures/combined-meaning'
import { test } from './test-fixtures'

const accessCookie = 'mentalbridge_access'
const evaluationId = '20000000-0000-4000-8000-000000000101'
const safetyEvaluationId = '20000000-0000-4000-8000-000000000303'
const severeEvaluationId = '20000000-0000-4000-8000-000000000404'
const guideId = '90000000-0000-4000-8000-000000000101'

function historicalGuide() {
  return {
    supportGuideId: guideId,
    guideVersion: 1,
    guidePolicyVersion: 'mb-support-guide-capstone-v1',
    supportEvaluationId: '80000000-0000-4000-8000-000000000101',
    generatedAt: '2026-09-10T08:05:00Z',
    guideType: 'ONE_TIME_SUPPORT_GUIDE',
    explanation: {
      code: 'STANDARD_POST_SCREENING_GUIDANCE',
      text: 'Với kết quả này, bạn có thể bắt đầu bằng một hoạt động nhỏ và vừa sức.',
    },
    safety: {
      status: 'NEGATIVE_SAFETY_SCREEN',
      reasonCode: 'PHQ9_ITEM9_NEGATIVE',
      policyVersion: 'MB-SAFETY-PHQ9-001-v1',
      guidanceCode: 'STANDARD_SAFETY_REMINDER',
      guidance:
        'Nếu bạn không yên tâm về tình trạng của mình, hãy chủ động trao đổi với chuyên gia tâm lý.',
    },
    resourceResolution: {
      status: 'AVAILABLE',
      policyVersion: 'content-eligibility-v1',
      resolvedAt: '2026-09-10T08:05:00Z',
    },
    resources: [
      {
        resourceId: '30000000-0000-4000-8000-000000000101',
        contentVersion: '1',
        publicationId: '40000000-0000-4000-8000-000000000101',
        domain: 'DEPRESSIVE_SYMPTOMS',
        role: 'PRIMARY',
        category: 'ARTICLE',
        title: 'Bắt đầu từ một hoạt động nhỏ',
        summary: 'Chọn một việc dễ thực hiện và dành vài phút cho bản thân.',
        externalUrl: null,
      },
    ],
    provenance: {
      supportEvaluationPolicyVersion: 'mb-support-routing-capstone-v1',
      assessmentResults: [
        {
          assessmentId: '10000000-0000-4000-8000-000000000101',
          instrument: 'PHQ9',
          questionnaireVersion: 'phq9-vi-vn-capstone-v2',
          scoringVersion: 'phq9-standard-bands-v1',
          screeningLevel: 'MILD',
        },
        {
          assessmentId: '10000000-0000-4000-8000-000000000102',
          instrument: 'GAD7',
          questionnaireVersion: 'gad7-vi-vn-adult-v1',
          scoringVersion: 'gad7-standard-bands-v1',
          screeningLevel: 'MINIMAL',
        },
      ],
    },
    phrasing: {
      source: 'CARE_APPROVED_STANDARD',
      status: 'STANDARD',
    },
  }
}

function reviewedMeaning() {
  const fixture = combinedMeaningFixture({
    supportEvaluationId: evaluationId,
    supportGuideId: guideId,
  })
  return {
    ...fixture,
    baseMeaning: {
      ...fixture.baseMeaning,
      text: 'Dấu hiệu trầm cảm ở mức nhẹ, lo âu rất ít.',
      rationale:
        'Bạn có thể bắt đầu bằng nghỉ ngơi, ăn uống đều đặn và một hoạt động nhỏ giúp nâng đỡ tâm trạng.',
    },
    nextStep: {
      ...fixture.nextStep,
      text: 'Bạn có thể chọn một tài nguyên tự hỗ trợ đã được rà soát.',
      boundary: 'Không có cuộc hẹn hoặc chia sẻ dữ liệu tự động.',
    },
  }
}

function completedInitialCheck(
  meaning: ReturnType<typeof combinedMeaningFixture>,
) {
  const assessments = meaning.evidence.map((item) => ({
    assessmentId: item.assessmentId,
    questionnaireDefinitionId: '30000000-0000-4000-8000-000000000101',
    instrument: item.instrument,
    questionnaireVersion: item.questionnaireVersion,
    privacyPolicyVersion: 'privacy-capstone-v3',
    submittedAt: meaning.evaluatedAt,
    voidedAt: null,
    result: {
      totalScore: item.totalScore,
      screeningLevel: item.screeningLevel,
      scoringVersion: item.scoringVersion,
      safetyStatus: item.safetyStatus,
      safetyPolicyVersion:
        item.instrument === 'PHQ9' ? 'MB-SAFETY-PHQ9-001-v1' : null,
      disclaimerCode: 'SCREENING_NOT_DIAGNOSIS',
    },
  }))
  return {
    phase: 'COMPLETED',
    phq9: assessments[0],
    gad7: assessments[1],
    evaluation: {
      supportEvaluationId: meaning.supportEvaluationId,
      policyVersion: meaning.sourcePolicyVersion,
      evaluatedAt: meaning.evaluatedAt,
      supportTier: meaning.supportTier,
      reasonCodes: ['ALL_SCREENING_LEVELS_MINIMAL_OR_MILD'],
      evidence: meaning.evidence,
      nextStep: meaning.nextStep,
      safetyGuidance: meaning.safetyGuidance,
      disclaimerCode: meaning.disclaimerCode,
      disclaimer: meaning.disclaimer,
    },
    combinedMeaning: meaning,
  }
}

async function mockAssessmentPageDependencies(page: Page) {
  await page.route('**/api/care/assessments/history**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], nextCursor: null, hasMore: false }),
    }),
  )
  await page.route('**/api/care/support-evaluations/history**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [], nextCursor: null, hasMore: false }),
    }),
  )
}

async function expectNoHorizontalOverflow(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) <= 760) {
    // Resizing a desktop fixture triggers the preserved sidebar's exit motion.
    // Capture the settled responsive state, not an intermediate animation frame.
    await expect
      .poll(() =>
        page.locator('.ref-sidebar').evaluate((element) => {
          return element.getBoundingClientRect().right <= 0
        }),
      )
      .toBe(true)
  }
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true)
}

test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: accessCookie,
      value: 'synthetic-mb273-e2e-access',
      url: 'http://127.0.0.1:3100',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ])
  await mockAssessmentPageDependencies(page)
  const completed = completedInitialCheck(reviewedMeaning())
  for (const assessment of [completed.phq9, completed.gad7]) {
    await page.route(
      `**/api/care/assessments/by-id/${assessment.assessmentId}`,
      (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(assessment),
        }),
    )
  }
})

test('MB-667 post-screening tab and Results share the exact saved Meaning UI', async ({
  page,
}, testInfo) => {
  const meaning = reviewedMeaning()
  const older = {
    ...combinedMeaningFixture({
      supportEvaluationId: severeEvaluationId,
      priority: 'PROFESSIONAL_SUPPORT',
    }),
    evaluatedAt: '2026-09-01T08:00:00Z',
    episodeCompletedAt: '2026-09-01T08:00:00Z',
  }
  let historyRequests = 0
  await page.route('**/api/care/support-evaluations/history**', (route) => {
    historyRequests++
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          supportEvaluationFixture(meaning),
          supportEvaluationFixture(older),
        ],
        nextCursor: null,
        hasMore: false,
      }),
    })
  })
  await page.route(
    '**/api/care/support-evaluations/*/combined-meaning',
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(
          route.request().url().includes(severeEvaluationId) ? older : meaning,
        ),
      }),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/assessments')
  expect(historyRequests).toBe(0)
  await page.getByRole('tab', { name: 'Gợi ý sau sàng lọc' }).click()
  const panel = page.getByRole('tabpanel', { name: 'Gợi ý sau sàng lọc' })
  await expect(
    panel.getByRole('heading', { name: meaning.baseMeaning.text }),
  ).toBeVisible()
  const cards = panel.locator('.combined-meaning-score')
  const summary = panel.locator('.combined-meaning-body')
  const scoresMarkup = await panel
    .locator('.combined-meaning-scores')
    .innerHTML()
  const summaryContent = await summary.textContent()
  for (const width of [1440, 1280, 768, 640, 375]) {
    await page.setViewportSize({ width, height: 900 })
    await expectNoHorizontalOverflow(page)
    // The hero banner leads, then the two instrument cards (side by side from 900px, equal height).
    await expect(summary.locator('.combined-meaning-hero')).toBeVisible()
    await expect(summary.locator('.combined-meaning-score')).toHaveCount(2)
    const first = (await cards.nth(0).boundingBox())!
    const second = (await cards.nth(1).boundingBox())!
    if (width >= 900) {
      expect(Math.abs(first.y - second.y)).toBeLessThan(2)
      expect(Math.abs(first.height - second.height)).toBeLessThan(2)
    } else expect(second.y).toBeGreaterThan(first.y + first.height)
    const compositionBox = (await panel
      .locator('.combined-meaning')
      .boundingBox())!
    const summaryBox = (await summary.boundingBox())!
    expect(summaryBox.width / compositionBox.width).toBeGreaterThan(0.98)
    if (width === 1440 || width === 375) {
      await page.evaluate(() => window.scrollTo(0, 0))
      await page.screenshot({
        path: testInfo.outputPath(`mb-667-unified-meaning-tab-${width}.png`),
        fullPage: true,
      })
    }
  }
  await panel.getByRole('link', { name: 'Mở trang kết quả' }).click()
  await expect(page).toHaveURL(`/assessments/results/${evaluationId}`)
  await expect(
    page.getByRole('heading', { name: meaning.baseMeaning.text }),
  ).toBeVisible()
  // Band headings follow the page outline (h3 in the tab, h2 on the page); the markup is otherwise identical.
  const sameLevel = (markup: string) => markup.replace(/<(\/?)h[23]\b/g, '<$1h')
  expect(
    sameLevel(await page.locator('.combined-meaning-scores').innerHTML()),
  ).toBe(sameLevel(scoresMarkup))
  expect(await page.locator('.combined-meaning-body').textContent()).toBe(
    summaryContent,
  )
  await page.getByRole('link', { name: /Quay lại lịch sử sàng lọc/ }).click()
  await page.getByRole('tab', { name: 'Gợi ý sau sàng lọc' }).click()
  await expect(
    panel.getByRole('heading', { name: meaning.baseMeaning.text }),
  ).toBeVisible()
  await panel
    .getByRole('button', { name: 'Chọn lần sàng lọc để xem kết quả' })
    .click()
  await panel.getByRole('button', { name: /Hỗ trợ chuyên môn/ }).click()
  await expect(
    panel.getByRole('heading', { name: older.baseMeaning.text }),
  ).toBeVisible()
  await expect(panel.getByText('12/27 điểm · Trung bình')).toHaveCount(1)
  await expect(
    panel.getByRole('link', { name: 'Mở trang kết quả' }),
  ).toHaveAttribute('href', `/assessments/results/${severeEvaluationId}`)
  await page.getByRole('tab', { name: 'Lịch sử sàng lọc' }).click()
  await page.getByRole('tab', { name: 'Gợi ý sau sàng lọc' }).click()
  await expect(
    panel.getByRole('heading', { name: older.baseMeaning.text }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
})

test('the current result keeps incoming actions without reading or generating unrelated Guides', async ({
  page,
}, testInfo) => {
  const meaning = reviewedMeaning()
  let matchedGuideId: string | null = null
  let unrelatedGuideReads = 0
  let guideGenerations = 0
  await page.route('**/api/care/initial-check?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        completedInitialCheck({ ...meaning, supportGuideId: matchedGuideId }),
      ),
    }),
  )
  await page.route('**/api/care/support-guides**', (route) => {
    if (route.request().method() === 'POST') guideGenerations++
    else unrelatedGuideReads++
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ...historicalGuide(),
        supportGuideId: '90000000-0000-4000-8000-000000000202',
      }),
    })
  })

  await page.goto('/initial-check')
  // Without a saved Guide the initial check continues to the Guide overview, never a guessed Guide.
  await expect(
    page.getByRole('link', { name: /Tiếp tục xem gợi ý hỗ trợ/ }),
  ).toHaveAttribute('href', '/support-guides')
  await expect(page.locator('a[href^="/support-guides/"]')).toHaveCount(0)
  await expect(
    page.getByText('Lần sàng lọc này chưa có gợi ý đã lưu.'),
  ).toHaveCount(0)
  await page.screenshot({
    path: testInfo.outputPath('mb-667-current-no-matching-guide.png'),
    fullPage: true,
  })

  matchedGuideId = guideId
  await page.reload()
  await expect(
    page.getByRole('link', { name: /Tiếp tục xem gợi ý hỗ trợ/ }),
  ).toHaveAttribute('href', `/support-guides/${guideId}`)
  await expect(page.locator('a[href^="/support-guides/"]')).toHaveCount(1)
  expect(unrelatedGuideReads).toBe(0)
  expect(guideGenerations).toBe(0)
})

test('the incoming result keeps loading, paired cards and responsive reading order', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const meaning = reviewedMeaning()
  let releaseCurrent!: () => void
  const currentGate = new Promise<void>((resolve) => {
    releaseCurrent = resolve
  })
  await page.route('**/api/care/initial-check?**', async (route) => {
    await currentGate
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(completedInitialCheck(meaning)),
    })
  })
  await page.goto('/initial-check')
  await expect(
    page.getByRole('heading', { name: 'Đang xác định bước tiếp theo' }),
  ).toBeVisible()
  await expect(page.locator('.initial-check-runtime-state')).toHaveAttribute(
    'aria-busy',
    'true',
  )
  await page.screenshot({
    path: testInfo.outputPath('mb-667-current-loading-desktop.png'),
    fullPage: true,
  })
  releaseCurrent()
  await expect(
    page.getByRole('heading', { level: 1, name: meaning.baseMeaning.text }),
  ).toBeVisible()
  const result = page.locator('.initial-check-result')
  const cards = result.locator('.combined-meaning-score')
  await expect(cards).toHaveCount(2)
  await expect(cards.nth(0)).toContainText('Dấu hiệu trầm cảm')
  await expect(cards.nth(1)).toContainText('Dấu hiệu lo âu')
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    const first = (await cards.nth(0).boundingBox())!
    const second = (await cards.nth(1).boundingBox())!
    expect(Math.abs(first.y - second.y)).toBeLessThan(2)
    expect(Math.abs(first.width - second.width)).toBeLessThan(2)
    await expectNoHorizontalOverflow(page)
    await page.screenshot({
      path: testInfo.outputPath(`mb-667-current-${width}.png`),
      fullPage: true,
    })
  }
  await page.setViewportSize({ width: 375, height: 812 })
  const firstMobile = (await cards.nth(0).boundingBox())!
  const secondMobile = (await cards.nth(1).boundingBox())!
  expect(secondMobile.y).toBeGreaterThan(firstMobile.y + firstMobile.height)
  await expectNoHorizontalOverflow(page)
  await page.screenshot({
    path: testInfo.outputPath('mb-667-current-mobile.png'),
    fullPage: true,
  })
  await expect(
    page.getByRole('link', { name: 'Xem lịch sử sàng lọc' }),
  ).toHaveAttribute('href', '/assessments')
})

test('MB-667 opens the exact saved pair and its persisted Guide', async ({
  page,
}, testInfo) => {
  const meaning = reviewedMeaning()
  let releaseMeaning!: () => void
  const meaningGate = new Promise<void>((resolve) => {
    releaseMeaning = resolve
  })

  await page.route('**/api/care/screening-episodes/history**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [completedScreeningEpisodeFixture(meaning)],
        nextCursor: null,
        hasMore: false,
      }),
    }),
  )
  await page.route(
    `**/api/care/support-evaluations/${evaluationId}/combined-meaning`,
    async (route) => {
      await meaningGate
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(meaning),
      })
    },
  )
  await page.route(`**/api/care/support-guides/${guideId}`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(historicalGuide()),
    }),
  )

  await page.goto('/assessments')
  const history = page.getByRole('region', {
    name: 'Lịch sử theo từng lượt sàng lọc',
  })
  await expect(history).toBeVisible()
  const initialEpisode = history
    .locator('article')
    .filter({ hasText: 'Bài sàng lọc' })
  await expect(initialEpisode.getByText('5', { exact: true })).toBeVisible()
  await expect(initialEpisode.getByText('/27 điểm')).toBeVisible()
  await expect(initialEpisode.getByText('4', { exact: true })).toBeVisible()
  await expect(initialEpisode.getByText('/21 điểm')).toBeVisible()
  await expect(
    initialEpisode.getByRole('link', { name: /Gợi ý đã lưu/ }),
  ).toBeVisible()

  await initialEpisode.getByRole('link', { name: /Xem kết quả/ }).click()
  await expect(page).toHaveURL(`/assessments/results/${evaluationId}`)
  await expect(
    page.getByRole('status', { name: 'Đang mở đúng kết quả đã lưu' }),
  ).toBeVisible()
  await expect(page.getByText('Mầm An đang đồng hành')).toBeVisible()
  releaseMeaning()

  await expect(
    page.getByRole('heading', { name: meaning.baseMeaning.text }),
  ).toBeVisible()
  await expect(page.getByText('5/27 điểm · Nhẹ')).toBeAttached()
  await expect(page.getByText('4/21 điểm · Tối thiểu')).toBeAttached()
  await expect(page.getByText('Lưu bản tóm tắt')).toHaveCount(0)

  const desktop = testInfo.outputPath('mb-667-historical-meaning-desktop.png')
  await page.screenshot({ path: desktop, fullPage: true })
  await testInfo.attach('MB-667 historical meaning desktop', {
    path: desktop,
    contentType: 'image/png',
  })

  await page.getByRole('link', { name: /Xem gợi ý đã lưu/ }).click()
  await expect(page).toHaveURL(
    `/support-guides/${guideId}?from=screening-history&resultEvaluationId=${evaluationId}`,
  )
  await expect(
    page.getByRole('heading', { level: 1, name: meaning.baseMeaning.text }),
  ).toBeVisible()
  await expect(page.getByText(/Gợi ý này được lưu ngày/)).toBeVisible()
  await expect(page.getByText(/Bản ghi lịch sử · Chỉ đọc/i)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Tạo gợi ý/ })).toHaveCount(0)
  await expect(page.getByText('Bắt đầu từ một hoạt động nhỏ')).toBeVisible()
  await expect(
    page.getByRole('link', { name: /Quay lại Kết quả trước đây/ }),
  ).toHaveAttribute('href', `/assessments/results/${evaluationId}`)
  const guideDesktop = testInfo.outputPath(
    'mb-667-historical-guide-desktop.png',
  )
  await page.screenshot({ path: guideDesktop, fullPage: true })
  await testInfo.attach('MB-667 historical guide desktop', {
    path: guideDesktop,
    contentType: 'image/png',
  })

  await page.setViewportSize({ width: 375, height: 812 })
  await expectNoHorizontalOverflow(page)
  const guideMobile = testInfo.outputPath('mb-667-historical-guide-mobile.png')
  await page.screenshot({ path: guideMobile, fullPage: true })
  await testInfo.attach('MB-667 historical guide mobile', {
    path: guideMobile,
    contentType: 'image/png',
  })

  await page.goto(`/assessments/results/${evaluationId}`)
  await expect(
    page.getByRole('heading', { name: meaning.baseMeaning.text }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  const mobile = testInfo.outputPath('mb-667-historical-meaning-mobile.png')
  await page.screenshot({ path: mobile, fullPage: true })
  await testInfo.attach('MB-667 historical meaning mobile', {
    path: mobile,
    contentType: 'image/png',
  })
})

test('MB-667 Guide distributes three saved resources across the desktop row', async ({
  page,
}, testInfo) => {
  const guide = historicalGuide()
  guide.resources = [
    ...guide.resources,
    {
      ...guide.resources[0],
      resourceId: '30000000-0000-4000-8000-000000000102',
      title: 'Nhận biết cảm xúc của mình',
    },
    {
      ...guide.resources[0],
      resourceId: '30000000-0000-4000-8000-000000000103',
      title: 'Dành một khoảng nghỉ ngắn',
    },
  ]
  const meaning = reviewedMeaning()
  meaning.domainSupportEvaluationId = guide.supportEvaluationId
  await page.route('**/api/care/initial-check?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(completedInitialCheck(meaning)),
    }),
  )
  await page.route('**/api/care/support-guides?**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [guide],
        nextCursor: null,
        hasMore: false,
      }),
    }),
  )
  await page.route('**/api/care/guided-journey', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        journeyPolicyVersion: 'mb-guided-journey-v1',
        stage: 'GUIDE_READY',
        assessmentInProgress: false,
        episodeId: '70000000-0000-4000-8000-000000000101',
        episodeCompletedAt: '2026-09-10T08:00:00Z',
        presentationEvaluationId: evaluationId,
        supportGuideId: guide.supportGuideId,
        nextAction: 'EXPLORE_GUIDE_RESOURCES',
        currentSupportPlanId: null,
        entitlementStatus: 'VERIFIED',
      }),
    }),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/support-guides')
  await expect(page.locator('.support-guide-answer')).toBeVisible()
  const resourceList = page.locator('.support-guide-resources > ol')
  const cards = resourceList.locator(':scope > li')
  await expect(cards).toHaveCount(3)
  const first = (await cards.nth(0).boundingBox())!
  const second = (await cards.nth(1).boundingBox())!
  const third = (await cards.nth(2).boundingBox())!
  const row = (await resourceList.boundingBox())!
  expect(Math.abs(first.y - third.y)).toBeLessThan(2)
  expect(Math.abs(first.width - second.width)).toBeLessThan(2)
  expect(Math.abs(third.x + third.width - row.x - row.width)).toBeLessThan(2)
  await expect(page.locator('a[href^="tel:"]')).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Tạo gợi ý từ bài sàng lọc' }),
  ).toHaveCount(0)
  await page.screenshot({
    path: testInfo.outputPath('mb-667-guide-three-resources-desktop.png'),
    fullPage: true,
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await expectNoHorizontalOverflow(page)
  await page.getByRole('link', { name: /Khám phá bài tập phù hợp/ }).click()
  await expect(resourceList).toBeInViewport()
  await page.screenshot({
    path: testInfo.outputPath('mb-667-guide-three-resources-mobile.png'),
    fullPage: true,
  })
})

test('MB-667 shows Mầm An while loading and preserves an incomplete exact pair without inventing a score', async ({
  page,
}, testInfo) => {
  let releaseHistory!: () => void
  const historyGate = new Promise<void>((resolve) => {
    releaseHistory = resolve
  })

  await page.route(
    '**/api/care/screening-episodes/history**',
    async (route) => {
      await historyGate
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              episodeId: '70000000-0000-4000-8000-000000000505',
              purpose: 'REASSESSMENT',
              status: 'IN_PROGRESS',
              startedAt: '2026-10-15T08:00:00Z',
              updatedAt: '2026-10-15T08:05:00Z',
              completedAt: null,
              presentationEvaluationId: null,
              meaningState: 'INCOMPLETE',
              evidence: [
                {
                  instrument: 'PHQ9',
                  state: 'AVAILABLE',
                  assessmentId: '10000000-0000-4000-8000-000000000505',
                  totalScore: 2,
                  screeningLevel: 'MINIMAL',
                  safetyStatus: 'POSITIVE_SAFETY_SCREEN',
                },
                {
                  instrument: 'GAD7',
                  state: 'MISSING',
                  assessmentId: null,
                  totalScore: null,
                  screeningLevel: null,
                  safetyStatus: null,
                },
              ],
              meaning: null,
            },
          ],
          nextCursor: null,
          hasMore: false,
        }),
      })
    },
  )

  await page.goto('/assessments')
  await expect(
    page.getByRole('status', { name: 'Đang chuẩn bị lịch sử sàng lọc' }),
  ).toBeVisible()
  await expect(
    page.locator('[data-skeleton-part="history-card"]').first(),
  ).toBeVisible()
  const loadingScreenshot = testInfo.outputPath('mb-667-mam-an-loading.png')
  await page.screenshot({ path: loadingScreenshot, fullPage: true })
  await testInfo.attach('MB-667 Mầm An loading', {
    path: loadingScreenshot,
    contentType: 'image/png',
  })
  releaseHistory()

  const history = page.getByRole('region', {
    name: 'Lịch sử theo từng lượt sàng lọc',
  })
  const incompleteEpisode = history
    .locator('article')
    .filter({ hasText: 'Đánh giá lại' })
  await expect(incompleteEpisode.getByText('2', { exact: true })).toBeVisible()
  await expect(incompleteEpisode.getByText('/27 điểm')).toBeVisible()
  await expect(incompleteEpisode.getByText('Chưa làm GAD-7')).toBeVisible()
  await expect(
    incompleteEpisode.getByLabel('GAD-7 · Dấu hiệu lo âu: chưa có điểm'),
  ).toBeVisible()
  await expect(
    incompleteEpisode.getByText('Có thông tin an toàn cần xem'),
  ).toBeVisible()
  await expect(
    incompleteEpisode.getByRole('link', { name: /Làm tiếp bài còn thiếu/ }),
  ).toHaveAttribute('href', '/initial-check?purpose=reassessment')
  await expect(
    incompleteEpisode.getByRole('link', { name: /Xem kết quả/ }),
  ).toHaveCount(0)

  const incompleteScreenshot = testInfo.outputPath(
    'mb-667-incomplete-history.png',
  )
  await page.screenshot({ path: incompleteScreenshot, fullPage: true })
  await testInfo.attach('MB-667 incomplete history', {
    path: incompleteScreenshot,
    contentType: 'image/png',
  })

  await page.setViewportSize({ width: 375, height: 812 })
  await expect(incompleteEpisode.getByText('Chưa làm GAD-7')).toBeVisible()
  await expectNoHorizontalOverflow(page)
  const incompleteMobileScreenshot = testInfo.outputPath(
    'mb-667-incomplete-history-mobile.png',
  )
  await page.screenshot({ path: incompleteMobileScreenshot, fullPage: true })
  await testInfo.attach('MB-667 incomplete history mobile', {
    path: incompleteMobileScreenshot,
    contentType: 'image/png',
  })
})

test('MB-667 keeps safety authoritative and renders severe professional support as a different state', async ({
  page,
}, testInfo) => {
  const safety = combinedMeaningFixture({
    supportEvaluationId: safetyEvaluationId,
    supportGuideId: guideId,
    priority: 'SAFETY',
  })
  const severe = combinedMeaningFixture({
    supportEvaluationId: severeEvaluationId,
    priority: 'PROFESSIONAL_SUPPORT',
  })
  severe.evidence[0].totalScore = 24
  severe.evidence[0].screeningLevel = 'SEVERE'
  severe.baseMeaning.code = 'PHQ9_SEVERE_GAD7_MINIMAL'
  severe.baseMeaning.text =
    'Dấu hiệu trầm cảm ở mức nặng, lo âu rất ít. Bạn nên ưu tiên trao đổi sớm với chuyên gia.'

  // A newer screening exists, so these older results keep the "no saved Guide" note and create nothing.
  await page.route('**/api/care/guided-journey', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        stage: 'GUIDE_READY',
        episodeId: '70000000-0000-4000-8000-000000000101',
        latestScreening: {
          episodeId: '70000000-0000-4000-8000-000000000999',
          purpose: 'REASSESSMENT',
        },
      }),
    }),
  )
  await page.route(
    `**/api/care/support-evaluations/${safetyEvaluationId}/combined-meaning`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(safety),
      }),
  )
  await page.route(
    `**/api/care/support-evaluations/${severeEvaluationId}/combined-meaning`,
    (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(severe),
      }),
  )

  await page.goto(`/assessments/results/${safetyEvaluationId}`)
  await expect(
    page.getByRole('heading', {
      name: 'Thông tin an toàn của lần sàng lọc này',
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: 'Nếu bạn cần hỗ trợ ngay' }),
  ).toHaveAttribute('href', '/safety-directory')
  await expect(page.getByText('Ưu tiên an toàn ngay lúc này')).toHaveCount(0)
  await expect(
    page.getByText(/không khẳng định tình trạng hiện tại/),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: /Xem gợi ý an toàn đã lưu/ }),
  ).toHaveAttribute(
    'href',
    `/support-guides/${guideId}?from=screening-history&resultEvaluationId=${safetyEvaluationId}`,
  )
  const safetyScreenshot = testInfo.outputPath('mb-667-safety-desktop.png')
  await page.screenshot({ path: safetyScreenshot, fullPage: true })
  await testInfo.attach('MB-667 safety desktop', {
    path: safetyScreenshot,
    contentType: 'image/png',
  })

  await page.goto(`/assessments/results/${severeEvaluationId}`)
  await expect(page.getByText('24/27 điểm · Nặng')).toBeAttached()
  await expect(
    page.getByRole('heading', {
      name: 'Nên sớm trao đổi với chuyên gia',
    }),
  ).toBeVisible()
  await expect(
    page.getByRole('link', { name: /Tìm chuyên gia hiện tại/ }),
  ).toHaveAttribute('href', '/specialists')
  await expect(
    page.getByText('Lần sàng lọc này chưa có gợi ý đã lưu.'),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: /hướng dẫn an toàn/i }),
  ).toHaveCount(0)
  const severeScreenshot = testInfo.outputPath('mb-667-severe-desktop.png')
  await page.screenshot({ path: severeScreenshot, fullPage: true })
  await testInfo.attach('MB-667 severe desktop', {
    path: severeScreenshot,
    contentType: 'image/png',
  })

  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto(`/assessments/results/${safetyEvaluationId}`)
  await expect(
    page.getByRole('heading', {
      name: 'Thông tin an toàn của lần sàng lọc này',
    }),
  ).toBeVisible()
  await expectNoHorizontalOverflow(page)
  const safetyMobileScreenshot = testInfo.outputPath('mb-667-safety-mobile.png')
  await page.screenshot({ path: safetyMobileScreenshot, fullPage: true })
  await testInfo.attach('MB-667 safety mobile', {
    path: safetyMobileScreenshot,
    contentType: 'image/png',
  })

  await page.goto(`/assessments/results/${severeEvaluationId}`)
  await expect(page.getByText('24/27 điểm · Nặng')).toBeAttached()
  await expectNoHorizontalOverflow(page)
  const severeMobileScreenshot = testInfo.outputPath('mb-667-severe-mobile.png')
  await page.screenshot({ path: severeMobileScreenshot, fullPage: true })
  await testInfo.attach('MB-667 severe mobile', {
    path: severeMobileScreenshot,
    contentType: 'image/png',
  })
})
