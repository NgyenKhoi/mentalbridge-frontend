import { expect, type Page } from '@playwright/test'

import { test } from './test-fixtures'

const identityFixtureUrl = 'http://127.0.0.1:3201'

async function login(page: Page, email = 'user@example.com') {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Mật khẩu').fill('synthetic-e2e-password')
  await page.getByRole('button', { name: 'Đăng nhập' }).click()
  await expect(page).toHaveURL(
    email === 'admin-resource-e2e@example.com'
      ? /\/admin\/dashboard$/
      : /\/dashboard$/,
  )
}

test.describe('Community feed journey', () => {
  test.skip(
    process.env.E2E_RUNTIME === 'live-cross-stack',
    'The deterministic Community fixture journey does not run against live data.',
  )

  test('browses paged posts, filters by multiple explicit topics and opens full detail', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)

    await page
      .getByRole('banner')
      .getByRole('link', { name: 'Cộng đồng', exact: true })
      .click()
    await expect(page).toHaveURL(/\/community$/)
    await expect(
      page.getByRole('heading', { name: 'Cộng đồng MentalBridge' }),
    ).toBeVisible()
    await expect(
      page.getByText(/Ở đây, hỗ trợ không phải là phán xét/),
    ).toHaveCount(0)
    await expect(page.getByText('Minh An', { exact: true })).toBeVisible()
    await expect(page.getByText(/Một số nội dung đa phương tiện/)).toBeVisible()

    await page.getByRole('button', { name: 'Xem thêm câu chuyện' }).click()
    await expect(
      page.getByText('Thành viên đã rời cộng đồng', { exact: true }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Bước tiến nhỏ' }).click()
    await expect(page.getByText('Minh An', { exact: true })).toBeVisible()
    await expect(
      page.getByText('Thành viên đã rời cộng đồng', { exact: true }),
    ).toHaveCount(0)

    await page.getByRole('button', { name: 'Điều mình nhận ra' }).click()
    await expect(page.getByText('Minh An', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Xem thêm câu chuyện' }).click()
    await expect(
      page.getByText('Thành viên đã rời cộng đồng', { exact: true }),
    ).toBeVisible()
    await expect(page.getByText(/Đang lọc theo 2 chủ đề/)).toBeVisible()
    await page
      .getByRole('link', { name: /Đọc bài viết/ })
      .first()
      .click()
    await expect(page).toHaveURL(
      /\/community\/50000000-0000-4000-8000-000000000002$/,
    )
    await expect(page.getByText(/dành mười phút để đi bộ/)).toBeVisible()
    await expect(
      page.getByText(/không thay thế tư vấn chuyên môn/),
    ).toHaveCount(0)
  })

  test('opens Community from the visible compact USER header, not duplicated in the mobile menu, then returns to the dashboard', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    expect(
      (await request.post(`${identityFixtureUrl}/__test/reset`)).status(),
    ).toBe(204)
    await login(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    const entry = page
      .getByRole('banner')
      .getByRole('link', { name: 'Cộng đồng', exact: true })
    await expect(entry).toBeVisible()
    await expect(entry.locator('span')).toBeVisible()
    const box = await entry.boundingBox()
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
    await entry.focus()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/community$/)
    await page.getByRole('link', { name: 'Về không gian của bạn' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)

    const menuTrigger = page.getByRole('button', {
      name: 'Mở menu',
      exact: true,
    })
    await menuTrigger.click()
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'true')
    // Community lives in the header only; the open menu does not duplicate it.
    await expect(
      page
        .getByRole('navigation', { name: 'Điều hướng chính', exact: true })
        .getByRole('link', { name: 'Cộng đồng', exact: true }),
    ).toHaveCount(0)
    const overlay = page.getByRole('button', { name: 'Đóng menu' })
    const overlayBox = await overlay.boundingBox()
    await overlay.click({
      position: { x: (overlayBox?.width ?? 1) - 8, y: 8 },
    })
    await expect(menuTrigger).toHaveAttribute('aria-expanded', 'false')
    await entry.click()
    await expect(page).toHaveURL(/\/community$/)
    await expect(
      page.getByRole('heading', { name: 'Cộng đồng MentalBridge' }),
    ).toBeVisible()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true)
  })

  test('creates, edits and deletes an owned personal story', async ({
    page,
    request,
  }) => {
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)
    await page.goto('/community')

    await page.getByRole('button', { name: 'Viết bài' }).click()
    await page
      .getByLabel('Nội dung', { exact: true })
      .fill('Một câu chuyện mới do mình chủ động chia sẻ.')
    await page
      .getByRole('group', { name: 'Chủ đề (không bắt buộc)' })
      .getByText('Câu chuyện của tôi')
      .click()
    await page.getByText('Đăng ẩn danh', { exact: true }).click()
    await page.getByRole('button', { name: 'Đăng câu chuyện' }).click()

    await expect(page).toHaveURL(/\/community\/[0-9a-f-]+$/)
    await expect(page.getByText('Thành viên ẩn danh')).toBeVisible()
    await expect(
      page.getByText('Một câu chuyện mới do mình chủ động chia sẻ.'),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Chỉnh sửa' }).click()
    await page.getByText('Dùng danh tính cộng đồng', { exact: true }).click()
    await page
      .getByLabel('Nội dung', { exact: true })
      .fill('Câu chuyện đã được mình cập nhật.')
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    await expect(
      page.getByText('Câu chuyện đã được mình cập nhật.'),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Xóa' }).click()
    await page.getByRole('button', { name: 'Xóa bài viết' }).click()
    await expect(page).toHaveURL(/\/community$/)
    await expect(
      page.getByText('Câu chuyện đã được mình cập nhật.'),
    ).toHaveCount(0)
  })

  test('persists one reviewed resource attachment across reload and opens Resources', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)
    await page.goto('/community')

    await page.getByRole('button', { name: 'Viết bài' }).click()
    await page
      .locator('#community-post-content')
      .fill('Tài nguyên này đã giúp mình dừng lại và thở chậm hơn.')
    await page
      .getByRole('group', { name: 'Chủ đề (không bắt buộc)' })
      .locator('label')
      .last()
      .click()
    await page
      .getByRole('dialog', { name: 'Tạo bài viết' })
      .getByRole('button', { name: /^Tài nguyên/ })
      .click()
    await page
      .getByRole('combobox', { name: /Tài nguyên MentalBridge/ })
      .click()
    await page
      .getByRole('option', { name: 'Published Resource', exact: true })
      .click()
    await page.getByRole('button', { name: 'Đăng câu chuyện' }).click()

    await expect(page).toHaveURL(/\/community\/[0-9a-f-]+$/)
    await page.reload()
    const resourceLink = page.locator(
      'a[href="/resources/30000000-0000-4000-8000-000000000001"]',
    )
    await expect(resourceLink).toContainText('Published Resource')
    await page.screenshot({
      path: 'docs/evidence/mb-614-community-resource-attachment.png',
      fullPage: true,
    })
    await resourceLink.click()
    await expect(page).toHaveURL(
      /\/resources\/30000000-0000-4000-8000-000000000001$/,
    )
    await expect(
      page.getByRole('heading', { name: 'Published Resource' }),
    ).toBeVisible()
  })

  test('keeps the overview and composer usable across viewport sizes and preserves a paused draft', async ({
    page,
    request,
  }) => {
    expect(
      (await request.post(`${identityFixtureUrl}/__test/reset`)).status(),
    ).toBe(204)
    await login(page)
    await page.goto('/community')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(page.getByText('Minh An', { exact: true })).toBeVisible()
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 768, height: 1024 },
      { width: 375, height: 812 },
      { width: 640, height: 400 },
    ]) {
      await page.setViewportSize(viewport)
      await expect(page.getByRole('button', { name: 'Viết bài' })).toBeVisible()
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
      const main = await page.getByRole('main').boundingBox()
      const feed = await page.locator('.community-feed-content').boundingBox()
      const topics = await page
        .getByRole('complementary', { name: 'Khám phá chủ đề' })
        .boundingBox()
      expect(main).not.toBeNull()
      expect(feed).not.toBeNull()
      expect(topics).not.toBeNull()
      expect(main!.x).toBeGreaterThanOrEqual(0)
      expect(main!.x + main!.width).toBeLessThanOrEqual(viewport.width)
      expect(feed!.x).toBeGreaterThanOrEqual(main!.x)
      expect(feed!.x + feed!.width).toBeLessThanOrEqual(
        main!.x + main!.width + 1,
      )
      // The frame fills the window up to 1648px (owner 2026-12-12), so the feed column tops out at 960px.
      expect(feed!.width).toBeLessThanOrEqual(960)
      expect(topics!.x + topics!.width).toBeLessThanOrEqual(
        main!.x + main!.width + 1,
      )
      if (viewport.width > 1100) {
        expect(topics!.x - (feed!.x + feed!.width)).toBeCloseTo(20, 0)
        await expect(
          page.getByRole('complementary', {
            name: 'Không gian cộng đồng',
            exact: true,
          }),
        ).toBeVisible()
      } else {
        expect(topics!.y).toBeLessThan(feed!.y)
      }
      if (
        viewport.width === 1920 ||
        viewport.width === 1440 ||
        viewport.width === 375
      )
        await page.screenshot({
          path: `docs/evidence/community-overview-${viewport.width}.png`,
          fullPage: true,
        })
      await page.getByRole('button', { name: 'Viết bài' }).click()
      const dialog = page.getByRole('dialog', { name: 'Tạo bài viết' })
      await expect(dialog).toBeVisible()
      await expect(page.getByLabel('Nội dung', { exact: true })).toBeFocused()
      const publish = page.getByRole('button', { name: 'Đăng câu chuyện' })
      await expect(publish).toBeInViewport()
      const box = await dialog.boundingBox()
      expect(box).not.toBeNull()
      expect(box!.width).toBeLessThanOrEqual(viewport.width)
      expect(box!.height).toBeLessThanOrEqual(viewport.height)
      if (viewport.width === 1440 || viewport.width === 375)
        await page.screenshot({
          path: `docs/evidence/community-composer-${viewport.width}.png`,
        })
      await page.keyboard.press('Escape')
      await expect(dialog).not.toBeVisible()
      await expect(page.getByRole('button', { name: 'Viết bài' })).toBeFocused()
    }
    await page.setViewportSize({ width: 1920, height: 1080 })
    await page
      .getByRole('button', { name: 'Hỏi cộng đồng', exact: true })
      .click()
    await expect(
      page.getByRole('heading', { name: 'Chưa có bài viết trong chủ đề này' }),
    ).toBeVisible()
    const empty = await page.locator('.community-state').boundingBox()
    const emptyTopics = await page
      .getByRole('complementary', { name: 'Khám phá chủ đề' })
      .boundingBox()
    expect(empty).not.toBeNull()
    expect(emptyTopics).not.toBeNull()
    const emptyFeed = await page
      .locator('.community-feed-content')
      .boundingBox()
    expect(empty!.x).toBeCloseTo(emptyFeed!.x, 0)
    expect(emptyTopics!.x - (empty!.x + empty!.width)).toBeCloseTo(20, 0)
    await page.screenshot({
      path: 'docs/evidence/community-overview-empty-1920.png',
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Xóa bộ lọc' }).click()
    await expect(page.getByText('Minh An', { exact: true })).toBeVisible()
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.getByRole('button', { name: 'Viết bài' }).click()
    await page
      .getByLabel('Nội dung', { exact: true })
      .fill('Bài viết đang soạn của mình.')
    await page.getByText('Đăng ẩn danh', { exact: true }).click()
    await page.getByRole('button', { name: 'Để sau' }).click()
    await page.getByRole('button', { name: 'Viết tiếp' }).click()
    await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue(
      'Bài viết đang soạn của mình.',
    )
    await expect(
      page.getByRole('radio', { name: 'Đăng ẩn danh' }),
    ).toBeChecked()
    await page.getByLabel('Nội dung', { exact: true }).fill('')
    await page.getByRole('button', { name: 'Đăng câu chuyện' }).click()
    await expect(
      page.getByRole('dialog', { name: 'Tạo bài viết' }).getByRole('alert'),
    ).toHaveText('Viết nội dung hoặc thêm ảnh, video để đăng bài.')
    await expect(page.getByLabel('Nội dung', { exact: true })).toBeFocused()
  })

  test('persists an author warning and requires an explicit reveal on detail', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)
    await page.goto('/community')

    await page.getByRole('button', { name: 'Viết bài' }).click()
    await page
      .locator('#community-post-content')
      .fill('Một câu chuyện có chi tiết nhạy cảm do tác giả chủ động cảnh báo.')
    await page
      .getByRole('group', { name: 'Chủ đề (không bắt buộc)' })
      .getByText('Câu chuyện của tôi')
      .click()
    await page
      .getByRole('checkbox', { name: /Thêm cảnh báo nội dung nhạy cảm/ })
      .check()
    await page.getByRole('button', { name: 'Đăng câu chuyện' }).click()

    await expect(page).toHaveURL(/\/community\/[0-9a-f-]+$/)
    await page.reload()
    await expect(page.getByText('Nội dung nhạy cảm')).toBeVisible()
    await expect(
      page.getByText(
        'Một câu chuyện có chi tiết nhạy cảm do tác giả chủ động cảnh báo.',
      ),
    ).toHaveCount(0)
    await expect(
      page.getByRole('link', { name: 'Cần hỗ trợ ngay' }).first(),
    ).toBeVisible()
    await page.screenshot({
      path: 'docs/evidence/mb-615-community-sensitive-warning-concealed.png',
      fullPage: true,
    })

    await page.getByRole('button', { name: 'Xem nội dung' }).click()
    await expect(
      page.getByText(
        'Một câu chuyện có chi tiết nhạy cảm do tác giả chủ động cảnh báo.',
      ),
    ).toBeVisible()
    await page.screenshot({
      path: 'docs/evidence/mb-615-community-sensitive-warning-revealed.png',
      fullPage: true,
    })
  })

  test('creates and updates a private Community display identity', async ({
    page,
    request,
  }) => {
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)

    await page.goto('/community/profile')
    await expect(
      page.getByRole('heading', { name: 'Bạn muốn xuất hiện như thế nào?' }),
    ).toBeVisible()
    await expect(
      page.getByText(/không hiển thị email hay mã tài khoản/),
    ).toBeVisible()

    await page.getByLabel('Tên hiển thị hoặc biệt danh').fill('Mầm Xanh')
    await page.getByText('Lá xanh').click()
    await page.getByRole('button', { name: 'Tạo danh tính cộng đồng' }).click()
    await expect(
      page.getByRole('button', { name: 'Lưu thay đổi' }),
    ).toBeVisible()

    await page.getByLabel('Tên hiển thị hoặc biệt danh').fill('Lá Nhỏ')
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    await expect(
      page.getByText('Đã lưu danh tính cộng đồng').last(),
    ).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean(window.history.state?.mentalbridgeDraftGuard),
        ),
      )
      .toBe(false)
    // Once created, /community/profile becomes the member page (no fixture); the shell card reads the saved identity.
    await page.reload()
    await expect(
      page
        .getByRole('complementary', { name: 'Không gian cộng đồng' })
        .getByRole('link', { name: /^Lá Nhỏ Trang cá nhân cộng đồng/ }),
    ).toBeVisible()
  })

  test('adds, replaces and removes one reaction and persists a private bookmark', async ({
    page,
    request,
  }) => {
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)
    await page.goto('/community/50000000-0000-4000-8000-000000000002')

    // One reaction button: a tap sets or clears it, ArrowUp opens the tray to replace it.
    const reaction = page
      .locator('button[aria-pressed][aria-describedby]')
      .first()
    const bookmark = page.getByRole('button', { name: /^(Lưu bài|Đã lưu)$/ })

    await expect(page.getByText(/^12 /)).toBeVisible()
    await reaction.click()
    await expect(reaction).toHaveAttribute('aria-pressed', 'true')
    await expect(reaction).toHaveAccessibleName('Thương')
    await expect(page.getByText(/^13 /)).toBeVisible()

    await reaction.press('ArrowUp')
    const tray = page.getByRole('group', { name: 'Chọn cảm xúc' })
    await expect(tray.getByRole('button', { name: 'Thương' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await tray.getByRole('button', { name: 'Ôm' }).click()
    await expect(reaction).toHaveAccessibleName('Ôm')
    await expect(reaction).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByText(/^13 /)).toBeVisible()

    await reaction.click()
    await expect(reaction).toHaveAttribute('aria-pressed', 'false')
    await expect(page.getByText(/^12 /)).toBeVisible()

    await bookmark.click()
    await expect(bookmark).toHaveAttribute('aria-pressed', 'true')

    await page.goto('/community/saved')
    await expect(
      page.getByRole('heading', { name: 'Bài viết đã lưu', exact: true }),
    ).toBeVisible()
    await expect(page.getByText(/dành mười phút để đi bộ/)).toBeVisible()
    await page.reload()
    // The saved card keeps the bookmark toggle inside its "Lưu & tương tác" disclosure.
    await page
      .getByRole('button', {
        name: 'Lưu và tương tác với bài viết của Minh An',
      })
      .click()
    await expect(page.getByRole('button', { name: 'Đã lưu' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.screenshot({
      path: 'docs/evidence/mb-616-community-saved-posts.png',
      fullPage: true,
    })
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(page.getByText('Đã lưu', { exact: true }).last()).toBeVisible()
    await page.screenshot({
      path: 'docs/evidence/mb-616-community-saved-posts-mobile.png',
      fullPage: true,
    })
    await page.getByRole('button', { name: 'Đã lưu' }).click()
    await expect(page.getByText('Bạn chưa lưu bài viết nào')).toBeVisible()
    await page.reload()
    await expect(page.getByText('Bạn chưa lưu bài viết nào')).toBeVisible()
  })

  for (const [width, height] of [
    [1536, 743],
    [375, 812],
  ])
    test(`the comment action on a card opens the post with its comments at ${width}`, async ({
      page,
      request,
    }, testInfo) => {
      const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
      expect(reset.status()).toBe(204)
      await page.setViewportSize({ width, height })
      await login(page)
      await page.goto('/community')
      const card = page.getByRole('article').first()
      const trigger = card.getByRole('button', {
        name: 'Bình luận',
        exact: true,
      })
      await trigger.click()
      const dialog = page.getByRole('dialog', { name: /^Bài viết của / })
      await expect(
        dialog.getByRole('heading', { name: 'Bình luận' }),
      ).toBeInViewport()
      await expect(dialog.getByLabel('Bạn muốn chia sẻ điều gì?')).toBeFocused()
      // The post fills the dialog: the page's own width cap used to leave an empty strip on the right.
      const gap = await dialog.evaluate((element) => {
        const post = element.querySelector('.community-detail')!
        return (
          element.getBoundingClientRect().right -
          post.getBoundingClientRect().right
        )
      })
      expect(gap).toBeLessThan(20)
      await page.screenshot({
        path: process.env.COMMUNITY_SHOTS_DIR
          ? `${process.env.COMMUNITY_SHOTS_DIR}/comments-dialog-${width}.png`
          : testInfo.outputPath(`comments-dialog-${width}.png`),
      })
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      await expect(trigger).toBeFocused()
    })

  test('comments, replies, edits and keeps a tombstone after deletion', async ({
    page,
    request,
  }) => {
    const reset = await request.post(`${identityFixtureUrl}/__test/reset`)
    expect(reset.status()).toBe(204)
    await login(page)
    await page.goto('/community/50000000-0000-4000-8000-000000000002')

    await expect(page.getByRole('heading', { name: 'Bình luận' })).toBeVisible()
    await page
      .getByLabel('Bạn muốn chia sẻ điều gì?')
      .fill('Mình ở đây và đang lắng nghe bạn.')
    await page.getByRole('button', { name: 'Gửi bình luận' }).click()

    let ownComment = page
      .getByRole('listitem')
      .filter({ hasText: 'Mình ở đây và đang lắng nghe bạn.' })
    await expect(ownComment).toBeVisible()
    await ownComment.getByRole('button', { name: 'Chỉnh sửa' }).click()
    await ownComment
      .getByLabel('Chỉnh sửa bình luận')
      .fill('Mình vẫn ở đây cùng bạn.')
    await page.getByRole('button', { name: 'Lưu thay đổi' }).click()
    await expect(page.getByText('Mình vẫn ở đây cùng bạn.')).toBeVisible()

    ownComment = page
      .getByRole('listitem')
      .filter({ hasText: 'Mình vẫn ở đây cùng bạn.' })
    await ownComment.getByRole('button', { name: 'Phản hồi' }).click()
    await page.getByLabel('Lời phản hồi của bạn').fill('Cảm ơn bạn đã mở lòng.')
    await page.getByRole('button', { name: 'Gửi phản hồi' }).click()
    await expect(page.getByText('Cảm ơn bạn đã mở lòng.')).toBeVisible()

    // The reply is nested in this thread, so the root's own control comes first.
    await ownComment.getByRole('button', { name: 'Xóa' }).first().click()
    await page.getByRole('button', { name: 'Xóa bình luận' }).click()
    await expect(
      page.getByText('Bình luận đã được người viết xóa.'),
    ).toBeVisible()
    await expect(page.getByText('Cảm ơn bạn đã mở lòng.')).toBeVisible()
  })
})
