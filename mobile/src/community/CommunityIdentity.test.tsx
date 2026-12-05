import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'
import {
  create,
  type AxiosAdapter,
  type InternalAxiosRequestConfig,
} from 'axios'
import type { ComponentProps, ReactElement } from 'react'

import type { CareProfile } from '@/profile/profile-contract'
import { createCommunityApi } from './community-api'
import { CommunityMePanel } from './CommunityMePanel'
import { CommunityProfileEditor } from './CommunityProfileEditor'
import {
  fixtureDate,
  fixturePostId,
  fixtureProfile,
} from './community-fixtures'

jest.mock('expo-video', () => ({
  useVideoPlayer: jest.fn(),
  VideoView: 'VideoView',
}))

const mockPhoto = {
  ...fixtureProfile,
  etag: '"1"',
  profile: {
    ...fixtureProfile.profile,
    version: 1,
    avatarImage: {
      mediaId: fixturePostId,
      url: 'https://cdn.example.com/new.jpg',
      width: 300,
      height: 300,
    },
  },
}
jest.mock('@/profile/AccountAvatarEditor', () => ({
  AccountAvatarEditor: ({
    onCommitted,
    onBusyChange,
  }: {
    onCommitted?: (value: typeof mockPhoto) => void
    onBusyChange?: (busy: boolean) => void
  }) => {
    const { Pressable, Text, View } = jest.requireActual('react-native')
    return (
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lưu ảnh thử nghiệm"
          onPress={() => onCommitted?.(mockPhoto)}
        >
          <Text>Lưu ảnh thử nghiệm</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ảnh đang tải"
          onPress={() => onBusyChange?.(true)}
        >
          <Text>Ảnh đang tải</Text>
        </Pressable>
      </View>
    )
  },
}))

function mount(ui: ReactElement) {
  const cache = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  })
  return render(<QueryClientProvider client={cache}>{ui}</QueryClientProvider>)
}

function editor(initial = fixtureProfile.profile) {
  const requests: InternalAxiosRequestConfig[] = []
  let current = initial
  const adapter: AxiosAdapter = async (request) => {
    requests.push(request)
    if (request.method === 'put')
      current = {
        ...current,
        displayName: 'Tên tài khoản',
        version: current.version + 1,
      }
    return {
      data: current,
      headers: { etag: `"${current.version}"` },
      status: 200,
      statusText: 'OK',
      config: request,
    }
  }
  const api = createCommunityApi(create({ adapter }))
  const profile: CareProfile = {
    accountId: fixturePostId,
    displayName: 'Tên tài khoản',
    locale: 'vi-VN',
    timezone: 'Asia/Ho_Chi_Minh',
    reminderEnabled: false,
    createdAt: fixtureDate,
    updatedAt: fixtureDate,
    version: 0,
  }
  const accountProfile = { getProfile: jest.fn().mockResolvedValue(profile) }
  const photoApi = { ...api, replaceAvatar: jest.fn() }
  const ui = (
    <CommunityProfileEditor
      api={api}
      avatarApi={photoApi}
      accountProfile={accountProfile}
      subject="owner"
      onBack={jest.fn()}
    />
  )
  return { ui, requests, accountProfile }
}

describe('Community identity choices', () => {
  it('keeps the uploaded photo visible when changing its fallback symbol', async () => {
    const f = editor(mockPhoto.profile)
    await mount(f.ui)
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Bình minh' }),
    )
    expect(
      screen.getByTestId('community-avatar-photo', {
        includeHiddenElements: true,
      }).props.source,
    ).toEqual({ uri: mockPhoto.profile.avatarImage.url })
    expect(f.requests.filter((r) => r.method === 'put')).toHaveLength(0)
  })
  it('keeps the existing community name until the user chooses and saves account information', async () => {
    const f = editor()
    await mount(f.ui)
    const button = await screen.findByRole('button', {
      name: 'Dùng thông tin tài khoản',
    })
    expect(screen.getByLabelText('Tên hiển thị cộng đồng')).toHaveDisplayValue(
      fixtureProfile.profile.displayName,
    )
    expect(f.requests.filter((r) => r.method === 'put')).toHaveLength(0)
    await fireEvent.press(button)
    expect(screen.getByLabelText('Tên hiển thị cộng đồng')).toHaveDisplayValue(
      'Tên tài khoản',
    )
    expect(f.requests.filter((r) => r.method === 'put')).toHaveLength(0)
    await fireEvent.press(
      screen.getByRole('button', { name: 'Lưu danh tính cộng đồng' }),
    )
    await waitFor(() =>
      expect(f.requests.filter((r) => r.method === 'put')).toHaveLength(1),
    )
    const request = f.requests.find((r) => r.method === 'put')!
    expect(request.data).toBe(
      JSON.stringify({
        displayName: 'Tên tài khoản',
        avatarPreset: fixtureProfile.profile.avatarPreset,
      }),
    )
    expect(request.headers.get('If-Match')).toBe(fixtureProfile.etag)
  })

  it('allows a custom name without replacing it when the account name finishes loading', async () => {
    const f = editor()
    await mount(f.ui)
    await screen.findByRole('button', { name: 'Tự đặt tên và ảnh' })
    await fireEvent.press(
      screen.getByRole('button', { name: 'Dùng thông tin tài khoản' }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tự đặt tên và ảnh' }),
    )
    await fireEvent.changeText(
      screen.getByLabelText('Tên hiển thị cộng đồng'),
      'Mộc của tôi',
    )
    expect(screen.getByLabelText('Tên hiển thị cộng đồng')).toHaveDisplayValue(
      'Mộc của tôi',
    )
    expect(f.requests.filter((r) => r.method === 'put')).toHaveLength(0)
  })

  it('preserves the typed name and advances only the version returned by the owner photo save', async () => {
    const f = editor()
    await mount(f.ui)
    await screen.findByRole('button', { name: 'Tự đặt tên và ảnh' })
    await fireEvent.changeText(
      screen.getByLabelText('Tên hiển thị cộng đồng'),
      'Bản nháp của tôi',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Lưu ảnh thử nghiệm' }),
    )
    expect(screen.getByLabelText('Tên hiển thị cộng đồng')).toHaveDisplayValue(
      'Bản nháp của tôi',
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Lưu danh tính cộng đồng' }),
    )
    await waitFor(() =>
      expect(f.requests.some((r) => r.method === 'put')).toBe(true),
    )
    expect(
      f.requests.find((r) => r.method === 'put')!.headers.get('If-Match'),
    ).toBe('"1"')
  })

  it('does not allow the name to save concurrently with a photo upload', async () => {
    const f = editor()
    await mount(f.ui)
    await screen.findByRole('button', { name: 'Tự đặt tên và ảnh' })
    await fireEvent.press(screen.getByRole('button', { name: 'Ảnh đang tải' }))
    expect(
      screen.getByRole('button', { name: 'Lưu danh tính cộng đồng' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Dùng thông tin tài khoản' }),
    ).toBeDisabled()
  })

  it('keeps manual editing available when the account name cannot load', async () => {
    const f = editor()
    f.accountProfile.getProfile.mockRejectedValue(new Error('offline'))
    await mount(f.ui)
    expect(
      await screen.findByText(/Chưa tải được tên tài khoản/),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('Tên hiển thị cộng đồng')).toHaveDisplayValue(
      fixtureProfile.profile.displayName,
    )
    expect(
      screen.queryByRole('button', { name: 'Dùng thông tin tài khoản' }),
    ).toBeNull()
  })
})

describe('Own community profile states', () => {
  function ui(
    state: NonNullable<ComponentProps<typeof CommunityMePanel>['profileState']>,
    onReloadProfile = jest.fn(),
  ) {
    return (
      <CommunityMePanel
        api={{
          saved: jest
            .fn()
            .mockResolvedValue({ items: [], hasMore: false, nextCursor: null }),
        }}
        subject="owner"
        own={undefined}
        profileState={state}
        onReloadProfile={onReloadProfile}
        footer={null}
        onEditProfile={jest.fn()}
        onHelp={jest.fn()}
        onOpenPost={jest.fn()}
      />
    )
  }
  it('shows loading instead of a fabricated identity', async () => {
    await mount(ui('loading'))
    expect(
      await screen.findByRole('progressbar', {
        name: 'Đang tải danh tính của bạn…',
      }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Chưa có tên hiển thị')).toBeNull()
  })
  it('shows a retry for a failed owner read', async () => {
    const retry = jest.fn()
    await mount(ui('error', retry))
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Tải lại thông tin' }),
    )
    expect(retry).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: 'Sửa danh tính' })).toBeNull()
  })
  it('hides editing for a deleted community identity', async () => {
    await mount(ui('deleted'))
    expect(
      await screen.findByText('Danh tính cộng đồng này không còn hoạt động'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Sửa danh tính' })).toBeNull()
  })
})
