import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native'

import { ApiError } from '@/api/api-error'
import { RuntimeConfigProvider } from '@/config/runtime-config-context'
import type { RuntimeConfig } from '@/config/runtime-config'

import { GoogleSignInButton } from './GoogleSignInButton'

const mockAuthorization = jest.fn()
const mockSignIn = jest.fn()

jest.mock('./google-sign-in', () => ({
  runGoogleAuthorization: (...args: unknown[]) => mockAuthorization(...args),
}))
jest.mock('./session-context', () => ({
  useSession: () => ({ signInWithGoogle: mockSignIn }),
}))

const configured: RuntimeConfig = {
  apiBaseUrl: 'https://example.test',
  apiTimeoutMs: 5000,
  googleClientId: '123-test.apps.googleusercontent.com',
  googleRedirectUri: 'https://example.test/api/identity/google/mobile-callback',
}

async function show(config: RuntimeConfig | null, disabled = false) {
  const onError = jest.fn()
  const button = <GoogleSignInButton onError={onError} disabled={disabled} />
  await render(
    config ? (
      <RuntimeConfigProvider value={config}>{button}</RuntimeConfigProvider>
    ) : (
      button
    ),
  )
  return onError
}

describe('Google sign-in entry', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it.each([
    null,
    { apiBaseUrl: 'https://example.test', apiTimeoutMs: 5000 },
    { ...configured, googleClientId: null },
    {
      apiBaseUrl: 'https://example.test',
      apiTimeoutMs: 5000,
      googleClientId: '123-test.apps.googleusercontent.com',
    },
  ])(
    'keeps the entry visible without complete configuration: %p',
    async (config) => {
      const onError = await show(config)
      await fireEvent.press(
        screen.getByRole('button', { name: 'Tiếp tục với Google' }),
      )
      expect(onError).toHaveBeenCalledWith(
        'Đăng nhập Google chưa sẵn sàng trên bản app này. Bạn có thể đăng nhập bằng email và mật khẩu.',
      )
      expect(mockAuthorization).not.toHaveBeenCalled()
      expect(mockSignIn).not.toHaveBeenCalled()
    },
  )

  it('continues through the existing authorization and session boundary when configured', async () => {
    const request = {
      code: 'test-code',
      codeVerifier: 'test-verifier',
      redirectUri: configured.googleRedirectUri,
    }
    mockAuthorization.mockResolvedValue({ type: 'success', request })
    mockSignIn.mockResolvedValue(undefined)
    const onError = await show(configured)
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tiếp tục với Google' }),
    )
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledWith(request))
    expect(mockAuthorization).toHaveBeenCalledWith(
      configured.googleClientId,
      configured.googleRedirectUri,
    )
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledWith('')
  })

  it('reports the APK update requirement without hiding the entry', async () => {
    mockAuthorization.mockRejectedValue(
      new ApiError({
        code: 'GOOGLE_BROWSER_UNAVAILABLE',
        message: 'Missing native module',
      }),
    )
    const onError = await show(configured)
    await fireEvent.press(
      screen.getByRole('button', { name: 'Tiếp tục với Google' }),
    )
    await waitFor(() =>
      expect(onError).toHaveBeenLastCalledWith(
        'Bản app đang cài chưa hỗ trợ đăng nhập Google. Hãy cập nhật APK hoặc đăng nhập bằng email và mật khẩu.',
      ),
    )
    expect(
      screen.getByRole('button', { name: 'Tiếp tục với Google' }),
    ).toBeEnabled()
    expect(mockSignIn).not.toHaveBeenCalled()
  })

  it('blocks Google while another sign-in is in progress', async () => {
    const onError = await show(configured, true)
    const button = screen.getByRole('button', { name: 'Tiếp tục với Google' })
    expect(button).toBeDisabled()
    await fireEvent.press(button)
    expect(mockAuthorization).not.toHaveBeenCalled()
    expect(onError).not.toHaveBeenCalled()
  })
})
