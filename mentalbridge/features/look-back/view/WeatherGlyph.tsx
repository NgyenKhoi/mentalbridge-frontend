import { Cloud, CloudLightning, CloudRain, CloudSun, Sun } from 'lucide-react'
import type { EmotionLevel } from './look-back-view-model'

interface WeatherGlyphProps {
  level: EmotionLevel | null
  size?: number
}

export function WeatherGlyph({ level, size = 18 }: WeatherGlyphProps) {
  switch (level) {
    case 1:
      return (
        <CloudLightning size={size} strokeWidth={1.85} aria-hidden="true" />
      )
    case 2:
      return <CloudRain size={size} strokeWidth={1.85} aria-hidden="true" />
    case 3:
      return <Cloud size={size} strokeWidth={1.85} aria-hidden="true" />
    case 4:
      return <CloudSun size={size} strokeWidth={1.85} aria-hidden="true" />
    case 5:
      return <Sun size={size} strokeWidth={1.85} aria-hidden="true" />
    case null:
      return null
  }
}

export function getWeatherToneClass(level: EmotionLevel | null): string {
  switch (level) {
    case 1:
      return 'toneStorm'
    case 2:
      return 'toneRain'
    case 3:
      return 'toneCloud'
    case 4:
      return 'tonePartlySun'
    case 5:
      return 'toneSun'
    case null:
      return 'toneEmpty'
  }
}
