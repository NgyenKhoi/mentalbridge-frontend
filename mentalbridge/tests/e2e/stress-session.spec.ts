import { expect, type BrowserContext, type Page } from '@playwright/test'

import { test } from './test-fixtures'
import { homeWorld, installHomeMocks } from './home-next-step-mocks'

// Gỡ stress session (mam-chang web 1): a FREE user needs no screening; the vented text never leaves the browser.

const VENT = 'chuyen-rieng-tu-khong-duoc-roi-may-nay'
const stamp = '2026-12-07T02:00:00.000Z'
const sessionId = '30000000-0000-4000-8000-000000000001'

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

/** Companion state in the browser: what the BFF would hold, with every body it receives recorded. */
async function installCompanionMocks(page: Page, sessions: Session[] = []) {
  const bodies: string[] = []
  await page.route(/\/api\/companion-state(\/.*)?$/, async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const body = request.postData()
    if (body) bodies.push(`${request.method()} ${path} ${body}`)
    if (request.method() === 'POST' && path.endsWith('/sessions')) {
      const input = JSON.parse(body ?? '{}')
      const created: Session = {
        id: sessionId,
        localDate: input.localDate,
        before: input.before,
        after: null,
        factors: input.factors,
        tool: input.tool ?? null,
        createdAt: stamp,
        updatedAt: stamp,
      }
      sessions.push(created)
      return route.fulfill({ status: 201, json: created })
    }
    if (request.method() === 'PATCH' && path.includes('/sessions/')) {
      const update = JSON.parse(body ?? '{}')
      const session = sessions.find((item) => path.endsWith(item.id))
      if (!session) return route.fulfill({ status: 404, json: {} })
      Object.assign(session, update)
      return route.fulfill({ json: session })
    }
    if (request.method() === 'POST' && path.endsWith('/commitments'))
      return route.fulfill({
        status: 201,
        json: {
          id: '40000000-0000-4000-8000-000000000001',
          ...JSON.parse(body ?? '{}'),
          status: 'OPEN',
          createdAt: stamp,
          resolvedAt: null,
        },
      })
    return route.fulfill({
      json: {
        focus: null,
        chapters: [],
        commitments: [],
        sessions,
        ui: { guide: null, seen: [] },
        revision: sessions.length + 1,
      },
    })
  })
  return { bodies, sessions }
}

const level = (page: Page, value: number) =>
  page.locator('label', { hasText: new RegExp(`^${value}$`) }).click()

for (const viewport of [
  { width: 375, height: 800 },
  { width: 1440, height: 900 },
]) {
  test(`a FREE user runs the whole session and the vent text stays local (${viewport.width}px)`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize(viewport)
    await authenticated(context)
    const { bodies } = await installCompanionMocks(page)
    const requests: string[] = []
    page.on('request', (request) =>
      requests.push(`${request.url()} ${request.postData() ?? ''}`),
    )

    await page.goto('/go-stress')
    await expect(
      page.getByRole('heading', { name: 'Giờ bạn đang căng cỡ nào?' }),
    ).toBeVisible()
    await expect(page.getByText('1/5')).toBeVisible()
    // The eleven segments fit the column.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await level(page, 8)
    await page.getByRole('button', { name: 'Công việc' }).click()
    await page.getByRole('button', { name: 'Tiếp' }).click()

    await expect(
      page.getByRole('heading', { name: 'Có gì đang đè, gõ hết ra đây.' }),
    ).toBeVisible()
    await page.getByLabel('Điều đang đè lên bạn').fill(VENT)
    await page.getByRole('button', { name: 'Đốt đi' }).click()

    await expect(
      page.getByRole('heading', { name: 'Cho cơ thể chậm lại một phút.' }),
    ).toBeVisible()
    await expect(page.locator('textarea')).toHaveCount(0)
    await page.getByRole('button', { name: 'Bắt đầu 1 phút' }).click()
    await expect(page.getByText('Hít vào')).toBeVisible()
    // The minute itself is covered in the unit test; ending it early is the user's own control.
    await page.getByRole('button', { name: 'Xong sớm' }).click()

    await expect(
      page.getByRole('heading', { name: /việc nhỏ trong tầm tay/ }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Để sau' }).click()
    await expect(
      page.getByRole('heading', { name: 'Giờ thì sao?' }),
    ).toBeVisible()
    await level(page, 5)
    await page.getByRole('button', { name: 'Xem kết quả' }).click()

    await expect(page.getByTestId('stress-figures')).toHaveText(/8\s*→\s*5/)
    await expect(page.getByText('Nhẹ đi 3 bậc.')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Về trang chủ' })).toBeVisible()
    await expect.poll(() => bodies.length).toBeGreaterThanOrEqual(2)
    expect(bodies.join('\n')).toContain('"before":8')
    expect(bodies.join('\n')).toContain('"after":5')
    expect(bodies.join('\n')).toContain('"tool":"BREATHE"')

    // The text is in no request, no storage and no cookie.
    expect(requests.join('\n')).not.toContain(VENT)
    const stored = await page.evaluate(() =>
      JSON.stringify([
        { ...window.localStorage },
        { ...window.sessionStorage },
        document.cookie,
      ]),
    )
    expect(stored).not.toContain(VENT)
  })
}

test('quick mode from Home runs the tool that helped most', async ({
  context,
  page,
}) => {
  await authenticated(context)
  await page.clock.install()
  await installHomeMocks(page, homeWorld('first-use'))
  const session = (before: number, after: number, id: string): Session => ({
    id,
    localDate: '2026-12-05',
    before,
    after,
    factors: [],
    tool: 'STRETCH',
    createdAt: stamp,
    updatedAt: stamp,
  })
  await installCompanionMocks(page, [
    session(8, 5, '30000000-0000-4000-8000-000000000011'),
    session(7, 4, '30000000-0000-4000-8000-000000000012'),
  ])

  await page.goto('/dashboard')
  await expect(page.getByRole('link', { name: 'Gỡ ngay' })).toBeVisible()
  await page.getByRole('link', { name: 'Cứu nguy 2 phút · Giãn người' }).click()

  await expect(page).toHaveURL(/\/go-stress\?tool=STRETCH&quick=1/)
  await expect(page.getByText('1/3')).toBeVisible()
  await level(page, 7)
  await page.getByRole('button', { name: 'Tiếp' }).click()
  await expect(
    page.getByText('Nhún vai lên sát tai, rồi thả rơi xuống.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Xong sớm' }).click()
  await expect(
    page.getByRole('heading', { name: 'Giờ thì sao?' }),
  ).toBeVisible()
  await expect(page.getByText('3/3')).toBeVisible()
  await level(page, 4)
  await page.getByRole('button', { name: 'Xem kết quả' }).click()
  await expect(page.getByTestId('stress-figures')).toHaveText(/7\s*→\s*4/)
})
