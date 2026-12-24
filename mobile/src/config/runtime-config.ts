import { z } from 'zod'

const runtimeEnvironmentSchema = z.object({
  EXPO_PUBLIC_API_BASE_URL: z
    .url('EXPO_PUBLIC_API_BASE_URL must be an absolute URL')
    .refine(
      (value) => value.startsWith('http://') || value.startsWith('https://'),
      {
        message: 'EXPO_PUBLIC_API_BASE_URL must use http or https',
      },
    )
    .refine(
      (value) => {
        const url = new URL(value)
        return !url.username && !url.password
      },
      {
        message: 'EXPO_PUBLIC_API_BASE_URL must not contain credentials',
      },
    )
    .transform((value) => value.replace(/\/$/, '')),
  EXPO_PUBLIC_API_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(30_000)
    .default(5_000),
  // Public id of the Google *web* OAuth client identity uses (not a secret).
  EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID: z
    .string()
    .trim()
    .regex(/^[\w.-]+\.apps\.googleusercontent\.com$/)
    .optional()
    .catch(undefined),
  // https page registered on that client that hands the code back to the app.
  EXPO_PUBLIC_GOOGLE_REDIRECT_URI: z
    .url()
    .refine((value) => value.startsWith('https://'))
    .optional()
    .catch(undefined),
})

export type RuntimeConfig = Readonly<{
  apiBaseUrl: string
  apiTimeoutMs: number
  /** Null when Google sign-in is not configured for this build. */
  googleClientId?: string | null
  googleRedirectUri?: string
}>

export function parseRuntimeConfig(
  environment: Readonly<Record<string, string | undefined>>,
): RuntimeConfig {
  const parsed = runtimeEnvironmentSchema.safeParse(environment)

  if (!parsed.success) {
    const keys = parsed.error.issues
      .map((issue) => issue.path.join('.'))
      .filter(Boolean)
      .join(', ')
    throw new Error(`Invalid public mobile runtime configuration: ${keys}`)
  }

  return {
    apiBaseUrl: parsed.data.EXPO_PUBLIC_API_BASE_URL,
    apiTimeoutMs: parsed.data.EXPO_PUBLIC_API_TIMEOUT_MS,
    googleClientId: parsed.data.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID ?? null,
    googleRedirectUri:
      parsed.data.EXPO_PUBLIC_GOOGLE_REDIRECT_URI ??
      `${parsed.data.EXPO_PUBLIC_API_BASE_URL}/api/identity/google/mobile-callback`,
  }
}

export function readRuntimeConfig(): RuntimeConfig {
  return parseRuntimeConfig({
    EXPO_PUBLIC_API_BASE_URL: process.env.EXPO_PUBLIC_API_BASE_URL,
    EXPO_PUBLIC_API_TIMEOUT_MS: process.env.EXPO_PUBLIC_API_TIMEOUT_MS,
    EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID:
      process.env.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID,
    EXPO_PUBLIC_GOOGLE_REDIRECT_URI:
      process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_URI,
  })
}
