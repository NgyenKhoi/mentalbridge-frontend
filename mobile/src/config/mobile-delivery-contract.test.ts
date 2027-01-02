import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { z } from 'zod'

const mobileRoot = resolve(__dirname, '../..')
const repositoryRoot = resolve(mobileRoot, '..')

function readJson(relativePath: string): unknown {
  return JSON.parse(readFileSync(resolve(mobileRoot, relativePath), 'utf8'))
}

function workflowJob(workflow: string, jobName: string): string {
  const lines = workflow.split(/\r?\n/)
  const start = lines.findIndex((line) => line === `  ${jobName}:`)
  if (start < 0) throw new Error(`Workflow job ${jobName} is missing`)

  const relativeEnd = lines
    .slice(start + 1)
    .findIndex((line) => /^  [A-Za-z0-9_-]+:$/.test(line))
  const end = relativeEnd < 0 ? lines.length : start + 1 + relativeEnd
  return lines.slice(start, end).join('\n')
}

describe('Mobile Delivery Contract v1', () => {
  it('freezes the shared app identity and verification-link scheme', () => {
    const appConfig = z
      .object({
        expo: z.object({
          name: z.literal('MentalBridge'),
          slug: z.literal('mentalbridge-mobile'),
          scheme: z.literal('mentalbridge'),
          android: z.object({ package: z.literal('com.mentalbridge.mobile') }),
          ios: z.object({
            bundleIdentifier: z.literal('com.mentalbridge.mobile'),
          }),
        }),
      })
      .parse(readJson('app.json'))

    expect(appConfig.expo).toMatchObject({
      name: 'MentalBridge',
      slug: 'mentalbridge-mobile',
      scheme: 'mentalbridge',
      android: { package: 'com.mentalbridge.mobile' },
      ios: { bundleIdentifier: 'com.mentalbridge.mobile' },
    })
  })

  it('pins the agreed SDK and JavaScript toolchain baseline', () => {
    const packageConfig = z
      .object({
        main: z.literal('index.js'),
        packageManager: z.literal('npm@10.9.2'),
        engines: z.object({
          node: z.literal('22.13.0'),
          npm: z.literal('10.9.2'),
        }),
        dependencies: z.object({
          expo: z.literal('~57.0.26'),
          'expo-router': z.literal('~57.0.24'),
          react: z.literal('19.2.3'),
          'react-native': z.literal('0.86.3'),
        }),
        devDependencies: z.object({ typescript: z.literal('~6.0.3') }),
      })
      .parse(readJson('package.json'))

    expect(packageConfig.engines).toEqual({ node: '22.13.0', npm: '10.9.2' })
    const entry = readFileSync(resolve(mobileRoot, 'index.js'), 'utf8')
    expect(entry.indexOf("import './src/video/register'")).toBeLessThan(
      entry.indexOf("import 'expo-router/entry'"),
    )
    const nativeRegistration = readFileSync(
      resolve(mobileRoot, 'src/video/register.native.ts'),
      'utf8',
    )
    expect(nativeRegistration).toContain('registerGlobals()')
    expect(nativeRegistration).toContain('setLogLevel(LogLevel.silent)')
  })

  it('keeps dev mobile PRs lightweight', () => {
    const developmentWorkflow = readFileSync(
      resolve(repositoryRoot, '.github/workflows/frontend-quality.yml'),
      'utf8',
    )
    const gate = workflowJob(developmentWorkflow, 'quality-gate')

    expect(developmentWorkflow).not.toContain('  mobile-compile:')
    expect(developmentWorkflow).not.toContain('  mobile-android-evidence:')
    expect(gate).toContain('needs: [changes, quality]')
    expect(gate).not.toMatch(/native:android|native:ios|e2e:android|typecheck/)
  })

  it('exposes one public API edge and no secret-shaped public setting', () => {
    const example = readFileSync(resolve(mobileRoot, '.env.example'), 'utf8')
    const publicKeys = example
      .split(/\r?\n/)
      .map((line) => line.match(/^(EXPO_PUBLIC_[A-Z0-9_]+)=/)?.[1])
      .filter((key): key is string => Boolean(key))

    expect(publicKeys).toEqual([
      'EXPO_PUBLIC_API_BASE_URL',
      'EXPO_PUBLIC_API_TIMEOUT_MS',
    ])
    expect(publicKeys.join(' ')).not.toMatch(
      /SECRET|TOKEN|PASSWORD|CREDENTIAL|PRIVATE_KEY/,
    )
  })

  it('forwards concurrency/idempotency headers only through the protected real appointment edge', () => {
    const edge = readFileSync(
      resolve(mobileRoot, 'scripts/controlled-discovery-edge.mjs'),
      'utf8',
    )
    expect(edge).toContain(
      "process.env.MOBILE_EVIDENCE_FEATURE === 'appointments'",
    )
    expect(edge).toContain("process.env.CI === 'true'")
    expect(edge).toContain("'idempotency-key'")
    expect(edge).toContain("'if-match'")
    expect(edge).not.toMatch(/\/payments|\/credit-ledger|\/settlement/)
  })
})
