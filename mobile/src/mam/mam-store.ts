// The device's small Mầm memory (counters, line numbers, the celebration record): the web keeps it in localStorage,
// mobile in one JSON file under the app's document folder (SecureStore caps a value near 2 KB). Reads are sync from a
// memory copy; writes go through to the file, coalesced. Nothing here is the user's own text: levels, ids, dates.
import type * as FileSystemModule from 'expo-file-system'

const FILE_NAME = 'mentalbridge-mam-store.json'
const SAVE_DELAY_MS = 300

const memory = new Map<string, string>()
let ready: Promise<void> | null = null
let saving: ReturnType<typeof setTimeout> | undefined

function file() {
  try {
    // The native module is absent in some builds and in Jest: the store then lives in memory only.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File, Paths }: typeof FileSystemModule = require('expo-file-system')
    return new File(Paths.document, FILE_NAME)
  } catch {
    return null
  }
}

/** Loads the file once; every reader that must see yesterday's counters waits for it. */
export function mamStoreReady() {
  ready ??= (async () => {
    try {
      const stored = file()
      if (!stored?.exists) return
      const parsed: unknown = JSON.parse(await stored.text())
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
        for (const [key, value] of Object.entries(parsed))
          // A write made before the load finished is newer than the file.
          if (typeof value === 'string' && !memory.has(key))
            memory.set(key, value)
    } catch {
      // A damaged file starts the store empty: counters reset, nothing breaks.
    }
  })()
  return ready
}

function schedule() {
  clearTimeout(saving)
  // Built now, not in the timer: the path lookup loads Expo globals lazily, which a late timer must not do.
  const target = file()
  if (!target) return
  saving = setTimeout(() => {
    try {
      if (!target.exists) target.create()
      target.write(JSON.stringify(Object.fromEntries(memory)))
    } catch {
      // Not saved: this run keeps its memory copy.
    }
  }, SAVE_DELAY_MS)
}

export const readMamStore = (key: string) => memory.get(key) ?? null

export function writeMamStore(key: string, value: string) {
  memory.set(key, value)
  schedule()
}

export function removeMamStore(prefix: string) {
  for (const key of [...memory.keys()])
    if (key.startsWith(prefix)) memory.delete(key)
  schedule()
}

/** Tests only: a fresh install. */
export function resetMamStore() {
  memory.clear()
  ready = null
  clearTimeout(saving)
}
