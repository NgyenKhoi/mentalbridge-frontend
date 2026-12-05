import {
  hasPendingGoogleAuthorization,
  runGoogleAuthorization,
} from './google-sign-in'

const mockNativeModule = jest.fn<unknown, [string]>(() => null)
const mockBrowserImported = jest.fn()
const mockOpenAuth = jest.fn()

jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) => mockNativeModule(name),
}))
jest.mock('expo-crypto', () => ({
  getRandomBytes: (count: number) => new Uint8Array(count).fill(17),
  digestStringAsync: jest.fn().mockResolvedValue('dGVzdC1jaGFsbGVuZ2U='),
  CryptoDigestAlgorithm: { SHA256: 'SHA256' },
  CryptoEncoding: { BASE64: 'BASE64' },
}))
jest.mock('expo-linking', () => ({
  createURL: () => 'mentalbridge-dev://auth/google',
}))
jest.mock('expo-web-browser', () => {
  mockBrowserImported()
  return {
    openAuthSessionAsync: (...args: unknown[]) => mockOpenAuth(...args),
  }
})

describe('Google sign-in compatibility with installed APKs', () => {
  it('loads the sign-in module without loading the optional native browser', () => {
    expect(mockBrowserImported).not.toHaveBeenCalled()
    expect(hasPendingGoogleAuthorization()).toBe(false)
  })

  it('reports a missing browser before importing it or starting an authorization attempt', async () => {
    await expect(
      runGoogleAuthorization('test-client', 'https://example.test/callback'),
    ).rejects.toMatchObject({
      code: 'GOOGLE_BROWSER_UNAVAILABLE',
    })
    expect(mockNativeModule).toHaveBeenCalledWith('ExpoWebBrowser')
    expect(mockBrowserImported).not.toHaveBeenCalled()
    expect(mockOpenAuth).not.toHaveBeenCalled()
    expect(hasPendingGoogleAuthorization()).toBe(false)
  })

  it('keeps browser authorization working when the native module exists', async () => {
    mockNativeModule.mockReturnValue({})
    mockOpenAuth.mockImplementation(async (url: string, returnUrl: string) => ({
      type: 'success',
      url: `${returnUrl}?code=test-code&state=${new URL(url).searchParams.get('state')}`,
    }))
    const outcome = await runGoogleAuthorization(
      'test-client',
      'https://example.test/callback',
    )
    expect(outcome).toMatchObject({
      type: 'success',
      request: {
        code: 'test-code',
        redirectUri: 'https://example.test/callback',
      },
    })
    expect(mockBrowserImported).toHaveBeenCalledTimes(1)
    expect(mockOpenAuth).toHaveBeenCalledTimes(1)
    expect(hasPendingGoogleAuthorization()).toBe(false)
  })
})
