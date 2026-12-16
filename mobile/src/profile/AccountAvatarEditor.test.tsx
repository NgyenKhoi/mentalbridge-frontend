import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import { Text } from '@/components/Text'
import { ApiError } from '@/api/api-error'
import { fixtureProfile, fixturePostId } from '@/community/community-fixtures'
import type { VersionedProfile } from '@/community/community-contract'
import { AccountAvatarEditor } from './AccountAvatarEditor'
import { AccountAvatarImage } from './AccountAvatarImage'
import type { ProfileAvatarApi } from './avatar-api'
import { accountAvatarKey } from './avatar-query'

const photo: VersionedProfile = {
  etag: '"1"',
  profile: {
    ...fixtureProfile.profile,
    version: 1,
    avatarImage: {
      mediaId: fixturePostId,
      url: 'https://cdn.example.com/avatar.jpg',
      width: 200,
      height: 200,
    },
  },
}
const selected = {
  uri: 'file:///selected.jpg',
  request: {
    fileName: 'avatar.jpg',
    mimeType: 'image/jpeg',
    mediaType: 'IMAGE' as const,
    sizeBytes: 250,
  },
}
function setup(initial: VersionedProfile | null = photo) {
  const onCommitted = jest.fn()
  const api: ProfileAvatarApi = {
    profile: jest.fn().mockResolvedValue(initial),
    saveProfile: jest.fn().mockResolvedValue(fixtureProfile),
    uploadIntent: jest
      .fn()
      .mockResolvedValue({ mediaId: fixturePostId, state: 'PENDING' }),
    finalize: jest.fn().mockResolvedValue({
      mediaId: fixturePostId,
      state: 'READY',
      mediaType: 'IMAGE',
    }),
    replaceAvatar: jest.fn().mockResolvedValue(photo),
  }
  const transport = {
    pick: jest.fn().mockResolvedValue(selected),
    upload: jest.fn().mockResolvedValue(undefined),
  }
  const cache = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  const ui = (
    <QueryClientProvider client={cache}>
      <AccountAvatarEditor
        api={api}
        subject="owner"
        displayName="Care Name"
        initials="CN"
        transport={transport}
        onCommitted={onCommitted}
      >
        <Text>Care Name</Text>
      </AccountAvatarEditor>
    </QueryClientProvider>
  )
  return { api, transport, cache, ui, onCommitted }
}

describe('account photo parity', () => {
  it('loads the web photo without creating or changing a community nickname', async () => {
    const { api, ui } = setup()
    await render(ui)
    expect(await screen.findByLabelText('Ảnh đại diện của bạn')).toHaveProp(
      'source',
      { uri: photo.profile.avatarImage?.url },
    )
    expect(api.saveProfile).not.toHaveBeenCalled()
    expect(api.replaceAvatar).not.toHaveBeenCalled()
  })
  it('keeps the current photo on failed removal and requires confirmation', async () => {
    const { api, ui } = setup()
    jest.mocked(api.replaceAvatar).mockRejectedValue(new Error('offline'))
    await render(ui)
    await screen.findByLabelText('Ảnh đại diện của bạn')
    await fireEvent.press(screen.getByText('Gỡ ảnh tải lên'))
    expect(api.replaceAvatar).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText('Xác nhận gỡ ảnh'))
    await screen.findByText('Chưa gỡ được ảnh. Bạn có thể thử lại.')
    expect(api.replaceAvatar).toHaveBeenCalledWith(null, photo)
    expect(screen.getByLabelText('Ảnh đại diện của bạn')).toHaveProp('source', {
      uri: photo.profile.avatarImage?.url,
    })
  })
  it('previews without writing, then commits to shared cache after explicit save', async () => {
    const { api, ui, cache, onCommitted } = setup(null)
    await render(ui)
    await waitFor(() =>
      expect(screen.getByText('Đổi ảnh đại diện')).toBeEnabled(),
    )
    expect(api.saveProfile).not.toHaveBeenCalled()
    expect(onCommitted).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText('Đổi ảnh đại diện'))
    await screen.findByText('Ảnh chưa được lưu. Chọn Lưu ảnh để cập nhật.')
    expect(api.replaceAvatar).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByText('Lưu ảnh'))
    await screen.findByText('Đã lưu ảnh đại diện.')
    expect(api.saveProfile).toHaveBeenCalledWith(
      { displayName: 'Care Name', avatarPreset: null },
      null,
    )
    expect(api.replaceAvatar).toHaveBeenCalledWith(
      fixturePostId,
      fixtureProfile,
    )
    expect(cache.getQueryData(accountAvatarKey('owner'))).toEqual(photo)
    expect(onCommitted).toHaveBeenLastCalledWith(photo)
  })
  it('retains the selected photo on 412 and requires reload before retry', async () => {
    const { api, ui, transport } = setup()
    jest.mocked(api.replaceAvatar).mockRejectedValueOnce(
      new ApiError({
        status: 412,
        code: 'PRECONDITION_FAILED',
        message: 'changed',
      }),
    )
    await render(ui)
    await screen.findByLabelText('Ảnh đại diện của bạn')
    await fireEvent.press(screen.getByText('Đổi ảnh đại diện'))
    await screen.findByText('Lưu ảnh')
    await fireEvent.press(screen.getByText('Lưu ảnh'))
    await screen.findByText(/Ảnh vừa thay đổi ở nơi khác/)
    expect(screen.getByText('Lưu ảnh')).toBeDisabled()
    expect(screen.getByLabelText('Ảnh đại diện của bạn')).toHaveProp('source', {
      uri: selected.uri,
    })
    jest.mocked(api.profile).mockResolvedValue(photo)
    await fireEvent.press(screen.getByText('Tải lại ảnh'))
    await waitFor(() => expect(screen.getByText('Lưu ảnh')).toBeEnabled())
    await fireEvent.press(screen.getByText('Lưu ảnh'))
    await screen.findByText('Đã lưu ảnh đại diện.')
    expect(transport.upload).toHaveBeenCalledTimes(1)
    expect(api.saveProfile).not.toHaveBeenCalled()
  })
  it('falls back on a broken image and retries a refreshed image URL', async () => {
    const result = await render(
      <AccountAvatarImage uri="https://cdn.example.com/a" initials="CN" />,
    )
    await fireEvent(screen.getByLabelText('Ảnh đại diện của bạn'), 'error')
    expect(screen.getByText('CN')).toBeOnTheScreen()
    await result.rerender(
      <AccountAvatarImage uri="https://cdn.example.com/b" initials="CN" />,
    )
    expect(screen.getByLabelText('Ảnh đại diện của bạn')).toHaveProp('source', {
      uri: 'https://cdn.example.com/b',
    })
  })
})
