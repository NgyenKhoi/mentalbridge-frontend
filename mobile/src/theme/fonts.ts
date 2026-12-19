import { useEffect, useState } from 'react'

export type FontRole = 'serif' | 'sans'

// Static faces: a variable TTF plus fontWeight gives faux or wrong weights on Android.
const FACES = {
  serif: {
    weights: [400, 500, 600, 700],
    italicWeights: [400, 500],
    prefix: 'Lora',
    names: ['Regular', 'Medium', 'SemiBold', 'Bold'],
  },
  sans: {
    weights: [400, 500, 600, 700, 800],
    italicWeights: [] as number[],
    prefix: 'PlusJakartaSans',
    names: ['Regular', 'Medium', 'SemiBold', 'Bold', 'ExtraBold'],
  },
} as const

// Legacy fontFamily names from before the single Lora + Plus Jakarta Sans set.
export const FAMILY_ALIASES: Record<
  string,
  { role: FontRole; weight?: number; italic?: boolean }
> = {
  serif: { role: 'serif' },
  Lora: { role: 'serif' },
  DashboardSerif: { role: 'serif' },
  ResourceSerif: { role: 'serif' },
  ResourceSerifItalic: { role: 'serif', italic: true },
  DashboardSans: { role: 'sans' },
  PlusJakartaSans: { role: 'sans' },
  ResourceSans: { role: 'sans' },
  ResourceSansSemibold: { role: 'sans', weight: 600 },
}

function snap(available: readonly number[], weight: number) {
  return available.reduce((best, w) =>
    Math.abs(w - weight) < Math.abs(best - weight) ||
    (Math.abs(w - weight) === Math.abs(best - weight) && w > best)
      ? w
      : best,
  )
}

export function parseWeight(weight: unknown) {
  if (weight === 'bold') return 700
  const n = Number(weight)
  return Number.isFinite(n) && n > 0 ? n : 400
}

/** Concrete registered family for a role, weight and style. */
export function resolveFont({
  role,
  weight,
  italic,
}: {
  role: FontRole
  weight?: unknown
  italic?: boolean
}) {
  const face = FACES[role]
  const isItalic = Boolean(italic) && face.italicWeights.length > 0
  const w = snap(
    isItalic ? face.italicWeights : face.weights,
    parseWeight(weight),
  )
  const name = face.names[face.weights.indexOf(w as never)]
  return `${face.prefix}_${w}${name}${isItalic ? '_Italic' : ''}`
}

export function loadAppFonts() {
  // Older development builds can keep rendering with the system fonts.
  return import('expo-font').then(({ loadAsync }) =>
    loadAsync({
      Lora_400Regular: require('../../assets/fonts/Lora_400Regular.ttf'),
      Lora_500Medium: require('../../assets/fonts/Lora_500Medium.ttf'),
      Lora_600SemiBold: require('../../assets/fonts/Lora_600SemiBold.ttf'),
      Lora_700Bold: require('../../assets/fonts/Lora_700Bold.ttf'),
      Lora_400Regular_Italic: require('../../assets/fonts/Lora_400Regular_Italic.ttf'),
      Lora_500Medium_Italic: require('../../assets/fonts/Lora_500Medium_Italic.ttf'),
      PlusJakartaSans_400Regular: require('../../assets/fonts/PlusJakartaSans_400Regular.ttf'),
      PlusJakartaSans_500Medium: require('../../assets/fonts/PlusJakartaSans_500Medium.ttf'),
      PlusJakartaSans_600SemiBold: require('../../assets/fonts/PlusJakartaSans_600SemiBold.ttf'),
      PlusJakartaSans_700Bold: require('../../assets/fonts/PlusJakartaSans_700Bold.ttf'),
      PlusJakartaSans_800ExtraBold: require('../../assets/fonts/PlusJakartaSans_800ExtraBold.ttf'),
    }),
  )
}

const FONT_TIMEOUT_MS = 1500

/** True once the fonts loaded, failed, or the short timeout passed (system font fallback). */
export function useAppFontsReady() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let active = true
    const done = () => {
      if (active) setReady(true)
    }
    const timer = setTimeout(done, FONT_TIMEOUT_MS)
    loadAppFonts().then(done, done)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])
  return ready
}
