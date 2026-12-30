import { cpSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const landing = path.dirname(fileURLToPath(import.meta.url))
const appPublic = path.join(landing, '..', 'public')
const landingPublic = path.join(landing, 'public')

// Large meditation media are app-only and exceed the static host's 25 MiB file limit.
const appOnly = new Set(['audio', 'videos'].map((dir) => path.join(appPublic, dir)))
rmSync(landingPublic, { recursive: true, force: true })
cpSync(appPublic, landingPublic, { recursive: true, filter: (source) => !appOnly.has(source) })
cpSync(path.join(landing, '..', 'app', 'favicon.ico'), path.join(landingPublic, 'favicon.ico'))
cpSync(path.join(appPublic, 'videos', 'openhero'), path.join(landingPublic, 'videos', 'openhero'), { recursive: true })

execFileSync(process.execPath, [path.join(landing, '..', 'node_modules', 'next', 'dist', 'bin', 'next'), 'build'], {
  cwd: landing,
  stdio: 'inherit',
})
