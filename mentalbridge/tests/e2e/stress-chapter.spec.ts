import { expect, type BrowserContext, type Page } from '@playwright/test'

import { test } from './test-fixtures'
import { homeWorld, installHomeMocks } from './home-next-step-mocks'

// Stress chặng (mam-chang web 2): seven days of sessions, the closing WHO-5, then the Phiếu kết chặng.

const stamp = '2026-12-07T02:00:00.000Z'

type Chapter = {
  startedOn: string
  kind: 'STRESS'
  who5Start: number[]
  who5End?: number[]
  rating?: string
  updatedAt: string
}
type Session = {
  id: string
  localDate: string
  before: number
  after: number | null
  factors: string[]
  tool: string | null
  createdAt: string
  updatedAt: string
}

// 40 at the start; the closing answers below make 56. Stretch helps more than breathing.
const WEEK = [
  ['2026-11-30', 8, 7, 'BREATHE', ['work', 'sleep']],
  ['2026-12-01', 8, 6, 'BREATHE', ['work']],
  ['2026-12-02', 7, 5, 'STRETCH', ['work']],
  ['2026-12-03', 8, 4, 'STRETCH', ['family']],
  ['2026-12-04', 7, 3, 'STRETCH', ['family']],
  ['2026-12-05', 7, 4, 'STRETCH', []],
  ['2026-12-06', 7, 3, 'STRETCH', ['sleep']],
] as const
const sessions = (): Session[] =>
  WEEK.map(([localDate, before, after, tool, factors], index) => ({
    id: `30000000-0000-4000-8000-00000000010${index}`,
    localDate,
    before,
    after,
    factors: [...factors],
    tool,
    createdAt: stamp,
    updatedAt: stamp,
  }))

async function authenticated(context: BrowserContext) {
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
}

/** The companion state the BFF would hold; a chapter PATCH merges by startedOn and bumps the revision. */
async function installCompanionMocks(
  page: Page,
  chapters: Chapter[],
  held: Session[],
) {
  const patches: unknown[] = []
  let revision = 1
  const state = () => ({
    focus: null,
    chapters,
    commitments: [],
    sessions: held,
    ui: { guide: null, seen: [] },
    revision,
  })
  await page.route(/\/api\/companion-state(\/.*)?$/, async (route) => {
    const request = route.request()
    if (request.method() === 'PATCH') {
      const body = JSON.parse(request.postData() ?? '{}')
      patches.push(body)
      if (body.chapter) {
        const at = chapters.findIndex(
          (item) => item.startedOn === body.chapter.startedOn,
        )
        const merged = {
          ...(chapters[at] ?? {}),
          ...body.chapter,
          updatedAt: stamp,
        }
        if (at >= 0) chapters[at] = merged
        else chapters.push(merged)
        revision += 1
      }
    }
    return route.fulfill({ json: state() })
  })
  return { patches }
}

const pick = async (page: Page, labels: string[]) => {
  for (const [at, label] of labels.entries()) {
    await expect(page.getByText(`Câu ${at + 1}/5`)).toBeVisible()
    await page
      .locator('label')
      .filter({ hasText: new RegExp(`^${label}$`) })
      .click()
  }
}
const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

for (const viewport of [
  { width: 375, height: 800 },
  { width: 1440, height: 900 },
]) {
  test(`the closing WHO-5 opens the report with the change and the tool that helped (${viewport.width}px)`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize(viewport)
    await authenticated(context)
    const chapters: Chapter[] = [
      {
        startedOn: '2026-11-30',
        kind: 'STRESS',
        who5Start: [2, 2, 2, 2, 2],
        updatedAt: stamp,
      },
    ]
    const { patches } = await installCompanionMocks(page, chapters, sessions())

    await page.goto('/chang/2026-11-30')
    await expect(
      page.getByRole('heading', { name: 'Câu cuối của chặng' }),
    ).toBeVisible()
    expect(await noOverflow(page)).toBe(true)
    await pick(page, [
      'Hơn nửa thời gian',
      'Hơn nửa thời gian',
      'Hơn nửa thời gian',
      'Hơn nửa thời gian',
      'Ít hơn nửa thời gian',
    ])

    await expect(
      page.getByRole('heading', { name: 'Phiếu chặng 7 ngày' }),
    ).toBeVisible()
    expect(patches).toContainEqual({
      chapter: {
        startedOn: '2026-11-30',
        kind: 'STRESS',
        who5End: [3, 3, 3, 3, 2],
      },
    })
    await expect(page.getByText('Có. Chỉ số an lạc tăng rõ.')).toBeVisible()
    await expect(page.getByTestId('stress-figures').first()).toHaveText(
      /40\s*→\s*56/,
      { timeout: 5000 },
    )
    await expect(page.getByText('Chỉ số an lạc WHO-5, trên 100')).toBeVisible()
    await expect(page.getByTestId('stress-figures').nth(1)).toHaveText(
      /7,4\s*→\s*4,6/,
      { timeout: 5000 },
    )
    await expect(
      page.getByRole('listitem').filter({ hasText: 'hạ trung bình' }).first(),
    ).toHaveText('Giãn người · hạ trung bình 3,4 bậc (5 lần)')
    await expect(page.getByText('Công việc · 3 lần · đã ít đi')).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Bắt đầu chặng mới' }),
    ).toBeVisible()

    // One tap saves the self-rating.
    await page.getByRole('button', { name: 'Nhẹ hơn' }).click()
    await expect(page.getByRole('button', { name: 'Nhẹ hơn' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await expect
      .poll(() =>
        patches.some((item) => JSON.stringify(item).includes('LIGHTER')),
      )
      .toBe(true)
    expect(await noOverflow(page)).toBe(true)
  })
}

test('Home shows the day of the open chặng and asks for the closing questions on day seven', async ({
  context,
  page,
}) => {
  await authenticated(context)
  await page.clock.install({ time: new Date('2026-12-06T12:00:00') })
  await installHomeMocks(page, homeWorld('first-use'))
  const chapters: Chapter[] = [
    {
      startedOn: '2026-12-03',
      kind: 'STRESS',
      who5Start: [2, 2, 2, 2, 2],
      updatedAt: stamp,
    },
  ]
  await installCompanionMocks(page, chapters, [
    { ...sessions()[3], localDate: '2026-12-04' },
    { ...sessions()[4], localDate: '2026-12-05' },
  ])

  await page.goto('/dashboard')
  await expect(
    page.getByRole('heading', { name: 'Chặng gỡ stress · ngày 4/7' }),
  ).toBeVisible()
  await expect(page.getByText('Đã gỡ 2 lần trong chặng này.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Gỡ hôm nay' })).toBeVisible()
})
