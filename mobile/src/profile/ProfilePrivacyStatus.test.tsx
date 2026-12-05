import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react-native'
import {
  ProfilePrivacyStatus,
  type ProfilePrivacyApi,
} from './ProfilePrivacyStatus'

function privacy(version: string, granted: boolean): ProfilePrivacyApi {
  return {
    getPrivacyDisclosure: jest
      .fn()
      .mockResolvedValue({ version: 'privacy-capstone-v3' }),
    getConsents: jest.fn().mockResolvedValue({
      decisions: [
        { consentType: 'PRIVACY_POLICY', policyVersion: version, granted },
      ],
    }),
  }
}
async function show(api: ProfilePrivacyApi) {
  await render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false, gcTime: Infinity } },
        })
      }
    >
      <ProfilePrivacyStatus api={api} subject="owner" />
    </QueryClientProvider>,
  )
}
it('shows the current granted policy only', async () => {
  await show(privacy('privacy-capstone-v3', true))
  expect(
    await screen.findByText('Đã đồng ý xử lý dữ liệu sàng lọc'),
  ).toBeOnTheScreen()
})
it.each([
  ['old-policy', true],
  ['privacy-capstone-v3', false],
])('does not treat %s / %s as current consent', async (version, granted) => {
  await show(privacy(version, granted))
  expect(
    await screen.findByText('Chưa đồng ý xử lý dữ liệu sàng lọc'),
  ).toBeOnTheScreen()
})
it('keeps transport failure unknown and retries, rather than claiming consent was refused', async () => {
  const api = privacy('privacy-capstone-v3', true)
  jest.mocked(api.getConsents).mockRejectedValueOnce(new Error('offline'))
  await show(api)
  await screen.findByText('Chưa thể tải lựa chọn quyền riêng tư.')
  expect(screen.queryByText('Chưa đồng ý xử lý dữ liệu sàng lọc')).toBeNull()
  await fireEvent.press(
    screen.getByLabelText('Tải lại lựa chọn quyền riêng tư'),
  )
  expect(
    await screen.findByText('Đã đồng ý xử lý dữ liệu sàng lọc'),
  ).toBeOnTheScreen()
})
