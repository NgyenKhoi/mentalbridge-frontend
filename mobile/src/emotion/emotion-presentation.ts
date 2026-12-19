import type {
  Emotion,
  EmotionCheckIn,
  EmotionInfluenceFactor,
} from './emotion-contract'

// Same mood set as web `lib/emotion-check-in/presentation.ts`: one order, one label, one palette for every screen.
export const emotionOrder = [
  'GREAT',
  'GOOD',
  'OKAY',
  'LOW',
  'VERY_LOW',
] as const satisfies readonly Emotion[]

export const emotionPresentation: Readonly<
  Record<
    Emotion,
    Readonly<{ label: string; color: string; background: string }>
  >
> = {
  GREAT: { label: 'Rất tốt', color: '#D99B2B', background: '#FDF3DC' },
  GOOD: { label: 'Tốt', color: '#3D7A6E', background: '#DDF3F0' },
  OKAY: { label: 'Bình thường', color: '#6C9BD2', background: '#E3EDF8' },
  LOW: { label: 'Không tốt', color: '#B96747', background: '#F5DED2' },
  VERY_LOW: { label: 'Rất không tốt', color: '#68639A', background: '#E5E3F1' },
}

export const emotionOptions = emotionOrder.map((value) => ({
  value,
  ...emotionPresentation[value],
}))

export const influenceFactors: readonly {
  value: EmotionInfluenceFactor
  label: string
}[] = [
  { value: 'sleep', label: 'Giấc ngủ' },
  { value: 'work', label: 'Công việc' },
  { value: 'study', label: 'Học tập' },
  { value: 'family', label: 'Gia đình' },
  { value: 'friends', label: 'Bạn bè' },
  { value: 'health', label: 'Sức khỏe' },
  { value: 'other', label: 'Điều khác' },
]

export type Draft = Readonly<{
  emotion: Emotion | null
  intensity: number | null
  factors: readonly EmotionInfluenceFactor[]
  note: string
}>

export const emptyDraft: Draft = {
  emotion: null,
  intensity: null,
  factors: [],
  note: '',
}

export const savedDraft = (checkIn: EmotionCheckIn): Draft => ({
  emotion: checkIn.emotion,
  intensity: checkIn.intensity,
  factors: checkIn.factors,
  note: checkIn.note ?? '',
})
