import type { ExpoConfig } from 'expo/config'

import createConfig from '../../app.config'

const baseline: ExpoConfig = {
  name: 'MentalBridge',
  slug: 'mentalbridge-mobile',
  version: '1.0.0',
  scheme: 'mentalbridge',
  android: { package: 'com.mentalbridge.mobile' },
  ios: { bundleIdentifier: 'com.mentalbridge.mobile' },
}
const originalVariant = process.env.APP_VARIANT

afterEach(() => {
  if (originalVariant === undefined) delete process.env.APP_VARIANT
  else process.env.APP_VARIANT = originalVariant
})

it('updates the existing staging app without changing its native identity', () => {
  process.env.APP_VARIANT = 'staging'
  const result = createConfig({ config: baseline })
  expect(result.name).toBe('MentalBridge')
  expect(result.version).toBe('1.0.3-staging')
  expect(result.android?.package).toBe('com.mentalbridge.mobile')
  expect(result.android?.versionCode).toBeGreaterThan(4)
  expect(result.scheme).toBe('mentalbridge')
  expect(result.plugins).not.toContain('./plugins/with-development-network')
})

it('keeps the local Dev app separately installed from staging', () => {
  process.env.APP_VARIANT = 'development'
  const result = createConfig({ config: baseline })
  expect(result.name).toBe('MentalBridge Dev')
  expect(result.android?.package).toBe('com.mentalbridge.mobile.dev')
  expect(result.scheme).toBe('mentalbridge-dev')
  expect(result.version).toBe(baseline.version)
  expect(result.plugins).toContain('./plugins/with-development-network')
})

it('leaves the default application version unchanged', () => {
  delete process.env.APP_VARIANT
  const result = createConfig({ config: baseline })
  expect(result.version).toBe(baseline.version)
  expect(result.android?.versionCode).toBeUndefined()
  expect(result.android?.package).toBe('com.mentalbridge.mobile')
})
