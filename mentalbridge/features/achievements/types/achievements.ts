export type MilestoneCategory =
  'journal' | 'emotion' | 'resource' | 'practice' | 'chapter'

export type MilestoneStage = 'locked' | 'sprouting' | 'bloomed'

export type GardenTimeMood = 'morning' | 'golden' | 'firefly'

export type RewardKind =
  'flora' | 'butterfly' | 'bird' | 'bunny' | 'dragonfly' | 'koi' | 'swan'

export type FlowerSpecies =
  | 'chamomile'
  | 'sunburst'
  | 'camellia'
  | 'lotus'
  | 'bellflower'
  | 'wildrose'
  | 'lavender'

export interface MilestoneReward {
  kind: RewardKind
  label: string
  detail: string
}

export interface MilestoneAchievement {
  backendStatus:
    'EARNED' | 'GRANDFATHERED' | 'UNEARNED' | 'SOURCE_UNAVAILABLE' | 'DEFERRED'
  rewardIds: string[]
  sourceHref: string | null
  id: string
  order: number
  title: string
  shortLabel: string
  category: MilestoneCategory
  species: FlowerSpecies
  petalColor: string
  centerColor: string
  stage: MilestoneStage
  unlockedAt?: string
  story: string
  promptHint: string
  reward: MilestoneReward
  isLatest?: boolean
  /** Normalized hillside island coordinates in world units */
  gardenPos: {
    x: number
    z: number
    scale: number
  }
}

export type MilestoneFilterTab = 'all' | 'bloomed' | 'upcoming'
