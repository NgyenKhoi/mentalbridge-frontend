// Ported from mentalbridge/features/mam/mam-contract.ts; keep in sync.
// Mầm Rive contract: V1 (docs/ADR_MAM_RIVE_V1_CONTRACT.md, MB-MAM-RIVE-001) amended by V2
// (docs/ADR_MAM_RIVE_V2_CONTRACT.md, MB-894). Changing any value here is a contract change and
// needs a new asset hash and QA pass. Rollback: set `MAM_WELCOME_ENABLED` to false and point
// `src`/`sha256` back at mam-v06.riv (still shipped); the host never reads the v0.7 ids then.
// Reverting the MB-894 change removes them for good. v0.8 (MB-896) appends ids 28-35 (see
// ADR V2, "v0.8 amendment"); mam-v07.riv is still shipped for rollback to the MB-894 states. v0.9 appends ids 36-37
// (`moonwalk`, `kpop_cheer`) and reworks happy, celebrate_soft, celebrate_hero, dance and clap (ADR V2, "v0.9 amendment");
// mam-v08.riv is still shipped for rollback. v0.10 re-animates the same 38 ids in an anime pose-to-pose style (ADR V2,
// "v0.10 amendment"); mam-v09.riv is still shipped for rollback. v0.11 fixes the behind-head arm copies (ADR V2, "v0.11
// amendment"); mam-v10.riv is still shipped for rollback.

/** The welcome flight uses the v0.7 ids; with v0.6 served this must be false. */
export const MAM_WELCOME_ENABLED = true

export const MAM_ASSET = {
  // Mobile bundles the file (assets/mam/); the hash is the web asset's, checked in mam-assets.test.ts.
  src: 'assets/mam/mam-v11.riv',
  sha256: 'c1f74e6598586c0fca0e1f1a56c347163e2d93a3870e763f8ba84e855195d80a',
  artboard: 'companion_main',
  stateMachine: 'MamBehaviorController',
} as const

/** The served asset's generation. A variation that needs ids 28 and up declares `minAsset: 'v08'`, one that needs ids 36 and up `'v09'`; each drops out of the catalogue while the served file is older (rollback). */
const MAM_ASSET_VERSIONS = ['v07', 'v08', 'v09', 'v10', 'v11'] as const
export type MamAssetVersion = (typeof MAM_ASSET_VERSIONS)[number]
/** Read from the served file, so a rollback that only repoints `src` also drops the newer looks. */
export const MAM_ASSET_VERSION: MamAssetVersion =
  MAM_ASSET_VERSIONS.find((version) =>
    MAM_ASSET.src.endsWith(`/mam-${version}.riv`),
  ) ?? 'v07'
export const mamAssetServes = (
  minAsset: MamAssetVersion,
  served: MamAssetVersion = MAM_ASSET_VERSION,
) => MAM_ASSET_VERSIONS.indexOf(served) >= MAM_ASSET_VERSIONS.indexOf(minAsset)

/** Enum order is the asset's ID order; do not reorder. */
export const MAM_BEHAVIORS = [
  'idle',
  'curious',
  'listening',
  'thinking',
  'gentle',
  'explaining',
  'light_success',
  'celebrate_soft',
  'celebrate_hero',
  'rest',
  'sad',
  'happy',
  'sleep',
  'speaking',
  // v0.6 (MB-818): appended in this order.
  'drowsy',
  'wake',
  'giggle',
  'tickled',
  'dangle',
  'nod',
  'stretch',
  'look_around',
  'scratch',
  'point',
  // v0.7 (MB-894): appended in this order.
  'pilot',
  'pilot_wave',
  'hop_down',
  'wave',
  // v0.8 (MB-896): appended in this order.
  'spin',
  'dance',
  'clap',
  'thumbs_up',
  'fist_pump',
  'sit_hug',
  'hang',
  'pop_up',
  // v0.9: appended in this order.
  'moonwalk',
  'kpop_cheer',
] as const

export type MamBehavior = (typeof MAM_BEHAVIORS)[number]

/** Looping states a host may set. `sad` and `rest` are reserved; `dangle` is held for a whole drag; `pilot` and `pilot_wave` only for the welcome flight; `sit_hug` and `hang` only inside a variation sequence. */
export const MAM_LOOPING_BEHAVIORS = [
  'idle',
  'curious',
  'listening',
  'thinking',
  'gentle',
  'explaining',
  'happy',
  'sleep',
  'speaking',
  'dangle',
  'pilot',
  'pilot_wave',
  'sit_hug',
  'hang',
] as const satisfies readonly MamBehavior[]

export type MamLoopingBehavior = (typeof MAM_LOOPING_BEHAVIORS)[number]

/** One-shots start only through `playOnce`; the asset returns to `idle` itself. */
export const MAM_ONE_SHOTS = [
  'light_success',
  'celebrate_soft',
  'celebrate_hero',
  'drowsy',
  'wake',
  'giggle',
  'tickled',
  'nod',
  'stretch',
  'look_around',
  'scratch',
  'point',
  'hop_down',
  'wave',
  'spin',
  'dance',
  'clap',
  'thumbs_up',
  'fist_pump',
  'pop_up',
  'moonwalk',
  'kpop_cheer',
] as const satisfies readonly MamBehavior[]

export type MamOneShot = (typeof MAM_ONE_SHOTS)[number]

/** The asset's length per one-shot, in ms, plus a margin: when the host may drop the command. `celebrate_hero` (118 frames) keeps 2000 so it stays a micro look. */
export const MAM_ONE_SHOT_MS = {
  light_success: 1400,
  celebrate_soft: 2600,
  celebrate_hero: 2000,
  drowsy: 3100,
  wake: 1700,
  giggle: 1100,
  tickled: 1900,
  nod: 1000,
  stretch: 2000,
  look_around: 2600,
  scratch: 1900,
  point: 1600,
  hop_down: 1200,
  wave: 1700,
  spin: 1400,
  dance: 4100,
  clap: 2300,
  thumbs_up: 1600,
  fist_pump: 1500,
  pop_up: 1300,
  moonwalk: 6900,
  kpop_cheer: 3900,
} as const satisfies Record<MamOneShot, number>

export const MAM_VIEW_MODEL = {
  behavior: 'behaviorState',
  attention: 'attentionDirection',
  tier: 'celebrationTier',
  playOnce: 'playOnce',
  returnToDock: 'returnToDock',
  reducedMotion: 'reducedMotion',
  visible: 'isVisible',
} as const

export const isMamLoopingBehavior = (
  value: string,
): value is MamLoopingBehavior =>
  (MAM_LOOPING_BEHAVIORS as readonly string[]).includes(value)

export const isMamOneShot = (value: string): value is MamOneShot =>
  (MAM_ONE_SHOTS as readonly string[]).includes(value)
