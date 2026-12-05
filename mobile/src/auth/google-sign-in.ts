import * as Crypto from 'expo-crypto'
import * as Linking from 'expo-linking'
import type * as WebBrowserModule from 'expo-web-browser'
import { requireOptionalNativeModule } from 'expo'
import { Platform } from 'react-native'

import { ApiError } from '@/api/api-error'

import type { GoogleSignInRequest } from './identity-contract'

/*
 * "Tiếp tục với Google" for the app, on the same identity flow as the web
 * (POST /api/v1/auth/google, MB-900): an authorization-code + PKCE request to
 * Google's web client. Google can only redirect to https, so it returns to the
 * web app's /api/identity/google/mobile-callback, which bounces the code (it
 * does not redeem it) to mentalbridge://auth/google. Only this app holds the
 * PKCE verifier, so a bounced code is useless to anyone else.
 */

const GOOGLE_AUTHORIZE_URL = 'https://accounts.google.com/o/oauth2/v2/auth'
export const GOOGLE_RETURN_PATH = 'auth/google'
const ATTEMPT_LIFETIME_MS = 10 * 60_000

export type GoogleSignInOutcome =
  | { type: 'success'; request: GoogleSignInRequest }
  | { type: 'cancelled' }
  | { type: 'failed'; reason: 'denied' | 'invalid' }

type Attempt = Readonly<{
  state: string
  verifier: string
  redirectUri: string
  startedAt: number
}>

// One attempt at a time; it is consumed by whichever return path sees it first
// (the auth session result, or the deep link routed to /auth/google).
let pending: Attempt | null = null

function base64Url(base64: string) {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function randomToken(bytes = 32) {
  const value = Crypto.getRandomBytes(bytes)
  let binary = ''
  value.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return base64Url(btoa(binary))
}

/** The app scheme travels in `state` so the web bounce knows where to return. */
function appReturnUrl() {
  return Linking.createURL(GOOGLE_RETURN_PATH)
}

export async function createGoogleAuthorization(
  clientId: string,
  redirectUri: string,
) {
  const scheme = new URL(appReturnUrl()).protocol.replace(/:$/, '')
  const verifier = randomToken()
  const challenge = base64Url(
    await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      verifier,
      { encoding: Crypto.CryptoEncoding.BASE64 },
    ),
  )
  const state = `${scheme}.${randomToken(24)}`
  const url = new URL(GOOGLE_AUTHORIZE_URL)
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString()
  pending = { state, verifier, redirectUri, startedAt: Date.now() }
  return url.toString()
}

/** Turns the returned deep link into a sign-in request when it answers the pending attempt. */
export function completeGoogleAuthorization(
  params: Readonly<Record<string, string | string[] | undefined>>,
): GoogleSignInOutcome | null {
  const attempt = pending
  const value = (key: string) => {
    const raw = params[key]
    return typeof raw === 'string' ? raw : undefined
  }
  const state = value('state')
  if (!attempt || !state || state !== attempt.state) return null
  pending = null
  if (Date.now() - attempt.startedAt > ATTEMPT_LIFETIME_MS)
    return { type: 'failed', reason: 'invalid' }
  const error = value('error')
  if (error === 'access_denied') return { type: 'cancelled' }
  const code = value('code')
  if (error || !code) return { type: 'failed', reason: 'denied' }
  return {
    type: 'success',
    request: {
      code,
      codeVerifier: attempt.verifier,
      redirectUri: attempt.redirectUri,
      deviceLabel: 'MentalBridge mobile',
    },
  }
}

function paramsOf(url: string) {
  const parsed = new URL(url)
  return Object.fromEntries(parsed.searchParams.entries())
}

/** Opens Google's account chooser in an in-app browser sheet and waits for the return. */
export async function runGoogleAuthorization(
  clientId: string,
  redirectUri: string,
): Promise<GoogleSignInOutcome> {
  // Older development APKs can still run email sign-in and the rest of the app.
  // Importing WebBrowser at module scope would crash every route on those APKs.
  if (Platform.OS !== 'web' && !requireOptionalNativeModule('ExpoWebBrowser'))
    throw new ApiError({
      code: 'GOOGLE_BROWSER_UNAVAILABLE',
      message: 'This app binary does not include ExpoWebBrowser.',
    })
  // Load only after the installed binary has passed the native-module check.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const WebBrowser: typeof WebBrowserModule = require('expo-web-browser')
  const url = await createGoogleAuthorization(clientId, redirectUri)
  const result = await WebBrowser.openAuthSessionAsync(url, appReturnUrl(), {
    showInRecents: false,
  })
  if (result.type === 'success') {
    return (
      completeGoogleAuthorization(paramsOf(result.url)) ?? {
        // The /auth/google route consumed the same return first.
        type: 'cancelled',
      }
    )
  }
  // Android can deliver the return to the router instead; leave the attempt for it.
  if (result.type === 'dismiss' && pending) return { type: 'cancelled' }
  pending = null
  return { type: 'cancelled' }
}

export function hasPendingGoogleAuthorization() {
  return pending !== null
}
