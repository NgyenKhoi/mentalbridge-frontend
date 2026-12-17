import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useGlobalSearchParams, usePathname } from 'expo-router'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import {
  AppState,
  BackHandler,
  Keyboard,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { Text, TextInput } from '@/components/Text'
import Animated, {
  cancelAnimation,
  Easing,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { createApiClient } from '@/api/api-client'
import { useSession } from '@/auth/session-context'
import {
  emphasisEasing,
  revealEntering,
  useMotionProps,
} from '@/components/motion'
import { useRuntimeConfig } from '@/config/runtime-config-context'
import { isUserTabPath, USER_TAB_BAR_HEIGHT } from '@/navigation/UserTabBar'
import { useTourActive } from '@/onboarding/tour-active'
import { useRegisterTourTarget } from '@/onboarding/tour-target'
import { VN_TIMEZONE } from '@/parity/feature-ui'
import { createRewardApi } from '@/rewards/reward-api'
import { secureCredentialStore } from '@/security/credential-store'
import { colors } from '@/theme/tokens'

import { mamEventBus } from './core/mam-events'
import {
  MAM_ONE_SHOT_MS,
  MAM_WELCOME_ENABLED,
  type MamLoopingBehavior,
} from './core/mam-contract'
import { mamHoldMs } from './core/mam-lines'
import { isPartyAnswer, MAM_PARTY } from './core/mam-party'
import { hasMamRendererFailed, markMamRendererFailed } from './core/mam-failure'
import { createMamGaze, useMamGazeNear } from './core/mam-gaze'
import { MAM_PRIORITY, type MamPlayContext } from './core/mam-orchestrator'
import { NO_POKE, pokeClick } from './core/mam-poke'
import { mamRouteMode } from './core/mam-routes'
import {
  isMamFeatureHiding,
  isMamFeatureSuppressed,
  subscribeMamFeatureSuppression,
} from './core/mam-suppression'
import {
  createMamTravel,
  MAM_NO_CLIP,
  mamCardHasRoom,
  type MamPerch,
  type MamTravelFrame,
  type MamTravelMode,
} from './core/mam-travel'
import { perchBubble, perchBubbleWidth } from './core/mam-motion'
import {
  markWelcomeAttempted,
  welcomeAttempted,
} from './core/mam-welcome-attempts'
import { MamAirplane, MamFlightFx, type MamFlightFxHandle } from './MamAirplane'
import { MamGuideBubble } from './MamGuideBubble'
import { MamAskSheet } from './MamAskSheet'
import { MamBubble, type MamBubbleAction } from './MamBubble'
import { MamConfetti } from './MamConfetti'
import { MamCharacter, type MamRenderStatus } from './MamCharacter'
import { MamDizzy } from './MamDizzy'
import { MamNotice } from './MamNotice'
import { MamProp, mamPropLayers, type MamPropLayer } from './MamProps'
import { bindCompanionApi } from './companion-state'
import { setMamAccountId } from './mam-account'
import {
  readMamHomeNextStep,
  readMamJournalReply,
  readMamTrajectory,
} from './mam-data'
import { readAiConsent } from './mam-consent'
import { openMamHref } from './mam-href'
import { subscribeMamTouch, type MamTouch } from './mam-input'
import { useMamSaved } from './mam-saved'
import { mamStoreReady } from './mam-store'
import {
  MamYieldIgnore,
  mamActionHit,
  mamBodyRect,
  mamHitKey,
  mamRectsOverlap,
  measureMamRect,
  subscribeMamActions,
  type MamRect,
} from './mam-yield'
import {
  setMamHidden,
  setMamMotionOff,
  setMamMuted,
  setMamTipSeen,
  useMamPreferences,
} from './mam-preferences'
import { markWelcomePlayed, welcomePlayed } from './mam-welcome-session'
import {
  useMamCelebrationNote,
  useMamCelebrations,
} from './use-mam-celebrations'
import { MAM_NIGHT_IDLE_MS, useMamIdle, useMamLateNight } from './use-mam-idle'
import { useMamIdleActions } from './use-mam-idle-actions'
import { MAM_INTENT_LABELS } from './core/mam-targets'
import { AssistBody } from './assist/AssistBody'
import { useMamAssist } from './mam-assist'
import { subscribeMamScroll } from './mam-scroll'
import { useMamGuide } from './use-mam-guide'
import { useMamSummon } from './use-mam-summon'
import {
  climbCardOf,
  useHasMamElementTarget,
  useMamPageTargetValue,
  type CardRef,
} from './use-mam-target'
import { useMamMoments } from './use-mam-moments'
import { useMamShot } from './use-mam-shot'
import { useMamDevIntent, useMamStage } from './use-mam-stage'
import { useMamTrajectory, type MamReads } from './use-mam-trajectory'
import { useReactiveReducedMotion } from './use-reduced-motion'

// The mobile dock is always the compact one (web: 72 px compact, 96 px desktop), a little larger for a thumb.
const MAM_SIZE = 76
const MAM_EMPHASIS = 1.15
// A press that moves less than this is a tap, not a drag (design §C).
const DRAG_SLOP_PX = 6
const TIP_DELAY_MS = 1400
const WELCOME_DELAY_MS = 700
const WELCOME_READY_MS = 4000
const DIZZY_TEXT =
  'Mình đang bị choáng một chút nên tạm thời chưa giúp được. Bạn vẫn dùng trang bình thường nha, lát nữa gọi lại mình nè.'
const TIP_TEXT =
  'Mẹo nè: nhấn giữ vào thẻ bất kỳ, mình sẽ trèo lên giải thích cho bạn.'

// A line with choices under it (D1, D4) stays at least this long.
const ACTION_HOLD_MS = 15_000
// When the dock looks for a page control under her (web: on every layout change, scroll and focus move). Only on events:
// a control mounts or goes, the screen, her place or the keyboard changes, a touch settles (one look after the last
// touch, then two more while a flick coasts), the app returns. There is no beat: a look measures every control.
// A control must sit still under her this long (two looks) before she peeks.
const YIELD_REST_MS = 160
const YIELD_SOON_MS = 100
const YIELD_SETTLE_MS = [120, 500, 1100] as const
const BUBBLE_GAP = 8
// Peeking from the screen edge: the share of her body off screen, and her gaze back toward the page.
const PEEK_OFF = 0.6
const PEEK_GAZE = 0.6
// D4: the guide's own consent bubble, asked about a hard journal entry.
const CONSENT_SPEC = { kind: 'consent' } as const
const ONE_LINE = { at: 0, total: 1 } as const
const ACHIEVEMENTS_LINK = [{ href: '/achievements', label: 'Xem bộ sưu tập' }]

type Notice = 'tip' | 'dizzy'
type Yield = 'none' | 'overlap' | 'focus'

const isFullRoute = (pathname: string) => mamRouteMode(pathname) === 'full'
function welcomeDue(pathname: string, accountId: string | null) {
  return (
    MAM_WELCOME_ENABLED &&
    accountId !== null &&
    isFullRoute(pathname) &&
    !welcomePlayed(accountId) &&
    !welcomeAttempted(accountId)
  )
}

function useTravelValues() {
  return {
    x: useSharedValue(0),
    y: useSharedValue(0),
    rotate: useSharedValue(0),
    scaleX: useSharedValue(1),
    scaleY: useSharedValue(1),
    planeX: useSharedValue(0),
    planeY: useSharedValue(0),
    planeRotate: useSharedValue(0),
    planeDir: useSharedValue(1),
    planeSquash: useSharedValue(1),
    planeGroundBlob: useSharedValue(0),
    planeOpacity: useSharedValue(1),
    moverZ: useSharedValue(0),
    pawLeft: useSharedValue(0),
    pawRight: useSharedValue(0),
    pawY: useSharedValue(0),
    pawScale: useSharedValue(0),
    clipTop: useSharedValue(-MAM_NO_CLIP),
    clipBottom: useSharedValue(MAM_NO_CLIP),
  }
}

/** The sleeping breath: the body swells and settles on its feet, 3.4 s a cycle (web `mam-breathe`). */
function Breath({
  asleep,
  still,
  children,
}: Readonly<{ asleep: boolean; still: boolean; children: ReactNode }>) {
  const p = useSharedValue(0)
  const run = asleep && !still
  useEffect(() => {
    if (!run) {
      cancelAnimation(p)
      p.set(0)
      return
    }
    p.set(
      withRepeat(
        withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.ease) }),
        -1,
        true,
      ),
    )
    return () => cancelAnimation(p)
  }, [run, p])
  const style = useAnimatedStyle(() => ({
    transform: [
      { scaleX: 1 + 0.035 * p.value },
      { scaleY: 1 - 0.035 * p.value },
    ],
  }))
  return (
    <Animated.View style={[styles.breath, style]}>{children}</Animated.View>
  )
}

const LETTERS = [
  { text: 'z', size: 14, delay: 0 },
  { text: 'z', size: 18, delay: 900 },
  { text: 'Z', size: 23, delay: 1800 },
] as const

/** "z z Z" float up from the head, 2.8 s each, 0.9 s apart (decorative, like the web host's letters). */
function SleepLetter({
  text,
  size,
  delay,
  still,
}: Readonly<{ text: string; size: number; delay: number; still: boolean }>) {
  const p = useSharedValue(0)
  useEffect(() => {
    if (still) {
      cancelAnimation(p)
      p.set(0)
      return
    }
    p.set(
      withDelay(
        delay,
        withRepeat(
          withTiming(1, { duration: 2800, easing: Easing.out(Easing.quad) }),
          -1,
          false,
        ),
      ),
    )
    return () => cancelAnimation(p)
  }, [still, delay, p])
  const style = useAnimatedStyle(() => {
    const t = p.value
    return {
      opacity: still ? 0.9 : t < 0.25 ? t / 0.25 : (1 - t) / 0.75,
      transform: [{ translateX: 22 * t }, { translateY: 10 - 44 * t }],
    }
  })
  return (
    <Animated.Text style={[styles.letter, { fontSize: size }, style]}>
      {text}
    </Animated.Text>
  )
}

/**
 * The one Mầm of the user area (MB-815 parity), mounted once by the `(user)` layout. Everything the web host decides is
 * decided here too: the route mode, the gates the orchestrator reads, the travel scenes, sleep, poke, drag and throw,
 * the welcome flight, the tip and the dizzy fallback. The tap opens the "Hỏi Mầm" sheet.
 */
export function MamDockHost() {
  const livePath = usePathname()
  const { purpose } = useGlobalSearchParams<{ purpose?: string }>()
  // The first screening shares its route with the reassessment: only the purpose tells them apart.
  const pathname =
    livePath === '/assessment' && purpose !== 'REASSESSMENT'
      ? '/initial-check'
      : livePath
  const { session } = useSession()
  const accountId = session?.subject ?? null
  const { width, height } = useWindowDimensions()
  // Mobile has no BFF: Mầm reads and writes through her own signed-in client (the same backend calls the screens make).
  const config = useRuntimeConfig()
  const [client] = useState(() =>
    createApiClient({
      config,
      getBearerToken: () => secureCredentialStore.getAccessToken(),
    }),
  )
  const reads = useMemo<MamReads>(
    () => ({
      trajectory: (signal) => readMamTrajectory(client, signal),
      journalReply: (journalId) => readMamJournalReply(client, journalId),
      aiConsent: () => readAiConsent(client),
      homeNextStep: (signal) => readMamHomeNextStep(client, signal),
    }),
    [client],
  )
  const rewardApi = useMemo(() => createRewardApi(client), [client])
  const readAchievements = useCallback(
    () => rewardApi.getAchievements(VN_TIMEZONE),
    [rewardApi],
  )
  useEffect(() => {
    bindCompanionApi(client)
    return () => bindCompanionApi(null)
  }, [client])
  useEffect(() => {
    setMamAccountId(accountId)
    return () => setMamAccountId(null)
  }, [accountId])
  // Counters and the caps read the device's Mầm file: nothing of hers speaks before it is loaded.
  const [storeReady, setStoreReady] = useState(false)
  useEffect(() => {
    let live = true
    void mamStoreReady().then(() => {
      if (live) setStoreReady(true)
    })
    return () => {
      live = false
    }
  }, [])
  const mamAccountId = storeReady ? accountId : null
  const insets = useSafeAreaInsets()
  const { hidden, muted, motionOff, tipSeen } = useMamPreferences()
  const suppressed = useSyncExternalStore(
    subscribeMamFeatureSuppression,
    isMamFeatureSuppressed,
    () => false,
  )
  const hiding = useSyncExternalStore(
    subscribeMamFeatureSuppression,
    isMamFeatureHiding,
    () => false,
  )
  const osReduced = useReactiveReducedMotion()
  const reduced = motionOff || osReduced
  const mode = mamRouteMode(pathname)
  const quiet = mode === 'quiet'
  // A hidden route and a safety-positive screen take her away entirely.
  const away = hiding || mode === 'hidden'
  // QUIET routes: while the keyboard is open (a form has focus) Mầm stays visible and still.
  const [keyboard, setKeyboard] = useState(() => Keyboard.isVisible())
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboard(true),
    )
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboard(false),
    )
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  const quietBusy = quiet && keyboard
  const tourHolds = useTourActive()

  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  // Each time the dizzy message opens, the swirl and the stars play again.
  const [dizzyPlay, setDizzyPlay] = useState(0)
  // A route change or an away Mầm closes what is open.
  const [closedFor, setClosedFor] = useState({ away, pathname })
  if (closedFor.away !== away || closedFor.pathname !== pathname) {
    setClosedFor({ away, pathname })
    setOpen(false)
    setNotice(null)
  }
  const menuOpen = open && !hidden
  // A renderer failure (not an unsupported device) leaves Mầm dizzy until the app restarts.
  const [dizzy, setDizzy] = useState(hasMamRendererFailed)
  const onRendererFallback = useCallback(() => {
    markMamRendererFailed()
    setDizzy(true)
  }, [])
  const [status, setStatus] = useState<MamRenderStatus>('loading')
  const canTravel = !hidden && !away && !suppressed && !reduced && !dizzy
  if (dizzy && open) setOpen(false)
  // A summon climbs to its card even under reduced motion: she is then placed there at once.
  const canClimb =
    !hidden && !away && !suppressed && !dizzy && status === 'ready'
  const pageTarget = useMamPageTargetValue()
  // A held card, a drop on a card or "Hỏi Mầm về trang này": one answer bubble, for this route only.
  const {
    summon,
    summonPage,
    summonOn,
    choose,
    go,
    close: closeSummon,
    behavior: summonBehavior,
  } = useMamSummon({
    pathname,
    enabled: !hidden && !away && !suppressed,
    canPoint: canClimb,
    onBlocked: dizzy
      ? () => {
          setNotice('dizzy')
          setDizzyPlay((value) => value + 1)
        }
      : undefined,
  })
  const summonShown = summon !== null && !menuOpen
  // An answer takes the place of the tip or the dizzy note.
  if (notice && summon) setNotice(null)

  const [travelMode, setTravelMode] = useState<MamTravelMode>('dock')
  const [travelBehavior, setTravelBehavior] =
    useState<MamLoopingBehavior | null>(null)
  const [attention, setAttention] = useState(0)
  const [asleep, setAsleep] = useState(false)
  const [perch, setPerch] = useState<MamPerch | null>(null)
  const [summonHeight, setSummonHeight] = useState(0)

  // Welcome (MB-894): waiting (the dock character is held back) until it starts, is skipped or is cancelled.
  const welcomeAllowed = !hidden && !reduced && !dizzy
  const [welcome, setWelcome] = useState<'waiting' | 'done'>(() =>
    welcomeAllowed && welcomeDue(pathname, accountId) ? 'waiting' : 'done',
  )
  // Reaching a FULL route later in the session makes the scene due if it has not played.
  const [arrivedAt, setArrivedAt] = useState(pathname)
  if (arrivedAt !== pathname) {
    setArrivedAt(pathname)
    if (welcome === 'done' && welcomeAllowed && welcomeDue(pathname, accountId))
      setWelcome('waiting')
  }
  // A hidden or stilled Mầm, another page, a fallback or a broken renderer ends the wait.
  if (
    welcome === 'waiting' &&
    (!welcomeAllowed || !isFullRoute(pathname) || status === 'fallback')
  )
    setWelcome('done')

  // Where she docks, in the overlay's own space (the full-screen layout root).
  const onTab = isUserTabPath(pathname)
  const bottom = onTab
    ? USER_TAB_BAR_HEIGHT + insets.bottom + 12
    : insets.bottom + 16
  const left = Math.max(12, (width - 560) / 2)
  const top = height - bottom - MAM_SIZE
  const visibleTop = insets.top
  const geo = useRef({ left, top, width, height, visibleTop, reduced })
  useLayoutEffect(() => {
    geo.current = { left, top, width, height, visibleTop, reduced }
  })
  const frame = useMemo<MamTravelFrame>(
    () => ({
      origin: () => ({ left: geo.current.left, top: geo.current.top }),
      size: MAM_SIZE,
      width: () => geo.current.width,
      height: () => geo.current.height,
      visibleTop: () => geo.current.visibleTop,
      reduced: () => geo.current.reduced,
      // The screen's scroll moves the perched card; a touch may start a flick the screen coasts on by itself.
      onScroll: (listener) => {
        const offScroll = subscribeMamScroll(listener)
        const offTouch = subscribeMamTouch(listener)
        return () => {
          offScroll()
          offTouch()
        }
      },
    }),
    [],
  )

  // The host's own one-shot channel: drowsy and wake (travel), pokes, idle actions.
  const local = useMamShot()
  const pokes = useRef(NO_POKE)
  const flightFx = useRef<MamFlightFxHandle>(null)
  const values = useTravelValues()
  const [travel] = useState(() =>
    createMamTravel(
      {
        mode: setTravelMode,
        behavior: setTravelBehavior,
        oneShot: (kind) => (kind ? local.play(kind) : local.cancel()),
        attention: setAttention,
        perch: setPerch,
        asleep: setAsleep,
      },
      values,
    ),
  )
  useEffect(() => {
    travel.onPuff((x, y, scale) => flightFx.current?.emit(x, y, scale))
  }, [travel])

  // The orchestrator's host adapter (MB-896); the gates it asks about are written into `contextRef` below.
  const contextRef = useRef<Omit<MamPlayContext, 'viewportWidth'>>({
    routeMode: 'hidden',
    reduced: true,
    hidden: true,
    gates: {
      calm: false,
      present: false,
      festive: false,
      touch: false,
      autonomous: false,
    },
  })
  const getContext = useCallback(
    (): MamPlayContext => ({
      ...contextRef.current,
      viewportWidth: geo.current.width,
    }),
    [],
  )
  const stage = useMamStage({
    travel,
    frame,
    playLocal: local.play,
    getContext,
  })
  const orchestrator = stage.orchestrator
  useMamDevIntent(orchestrator.play)
  useEffect(() => {
    travel.attach(frame)
  }, [travel, frame, left, top])
  useEffect(() => () => travel.dispose(), [travel])
  // A route change, suppression or reduced motion snaps Mầm home at once, and a stilled Mầm wakes without ceremony.
  useEffect(() => {
    travel.snap()
  }, [travel, pathname])
  useEffect(() => {
    if (!canTravel) travel.snap()
    if (reduced || dizzy) travel.wakeQuiet()
  }, [travel, canTravel, reduced, dizzy])
  // The card left or scrolled out of reach: close the summon, Mầm goes home.
  useEffect(() => {
    travel.onLost(closeSummon)
  }, [travel, closeSummon])
  // The summoned card: climb to it when it has room on the screen (else the answer stays at the dock); a closed
  // summon sends Mầm home, with the happy squash after "Cảm ơn Mầm".
  const thanksRef = useRef(false)
  const thank = useCallback(() => {
    thanksRef.current = true
    closeSummon()
  }, [closeSummon])
  const cardRef = summon?.card ?? null
  const [climbChoice, setClimbChoice] = useState<{
    card: CardRef
    climb: boolean
  } | null>(null)
  useEffect(() => {
    const thanks = thanksRef.current
    thanksRef.current = false
    if (!cardRef || !canClimb) {
      void travel.home(thanks)
      return
    }
    let live = true
    const card = climbCardOf(cardRef)
    void card.measure().then((rect) => {
      if (!live) return
      const g = geo.current
      const climb =
        rect !== null &&
        mamCardHasRoom(
          rect,
          { width: g.width, height: g.height, visibleTop: g.visibleTop },
          MAM_SIZE,
        )
      setClimbChoice({ card: cardRef, climb })
      // A drop whose card has no room: she comes home from where she was let go.
      void (climb ? travel.climb(card) : travel.home(false))
    })
    return () => {
      live = false
    }
  }, [travel, cardRef, canClimb, reduced])
  // Until the measure answers she is on her way: the bubble waits for the perch rather than jump from the dock.
  const climbing =
    cardRef !== null &&
    canClimb &&
    (climbChoice?.card === cardRef ? climbChoice.climb : true)
  const perched = travelMode === 'perch'
  const climbingRef = useRef(false)
  useLayoutEffect(() => {
    climbingRef.current = climbing
  })
  // The keyboard opening takes the screen: a Mầm on a card goes home. The back button closes any summon.
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => {
      if (climbingRef.current) closeSummon()
    })
    return () => subscription.remove()
  }, [closeSummon])
  const summonOpen = summon !== null
  useEffect(() => {
    if (!summonOpen) return
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        closeSummon()
        return true
      },
    )
    return () => subscription.remove()
  }, [summonOpen, closeSummon])

  const flying =
    travelMode === 'drag' || travelMode === 'fly' || travelMode === 'home'
  const welcoming = travelMode === 'welcome'
  // A cinematic variation (the airplane, the parachute, the plant pot) is click-through and ends on any input. An
  // expressive hop (`hop` mode) is none of that: she stays tappable.
  const staged =
    welcoming || travelMode === 'scene' || stage.current?.tier === 'cinematic'
  const lookRunning = stage.current !== null

  // ---- feelings and celebrations (MB-897, MB-773/774): what she says and plays on her own ----
  const [yielding, setYielding] = useState<Yield>('none')
  const [trajectoryOpen, setTrajectoryOpen] = useState(false)
  const yieldOn =
    !hidden &&
    !away &&
    !menuOpen &&
    (travelMode === 'dock' || travelMode === 'hop') &&
    // A cinematic look (the plant pot, the parachute's landing and wave) owns the dock: she does not slide away mid-scene.
    stage.current?.tier !== 'cinematic'
  // Stale until the next look, so it only counts while the look runs.
  const yielded: Yield = yieldOn ? yielding : 'none'
  // The gates every one of her own animations shares.
  const awake =
    status === 'ready' &&
    !hidden &&
    !reduced &&
    !suppressed &&
    !dizzy &&
    !flying &&
    !staged &&
    !notice &&
    !menuOpen
  const celebration = useMamCelebrations({
    accountId: mamAccountId,
    pathname,
    allowed: mode === 'full' && !muted && awake,
    blocked: yielded !== 'none' || trajectoryOpen,
    readAchievements,
  })
  // A save the backend confirmed: one nod under the same conditions.
  const saved = useMamSaved(!muted && awake && yielded === 'none', pathname)
  // What she says on purpose waits for the welcome and for everything that already speaks. It is never held by the
  // yield check: while one of these is up she stays readable and clickable.
  const talkReady =
    status === 'ready' &&
    !summonShown &&
    !hidden &&
    !dizzy &&
    !away &&
    !suppressed &&
    !flying &&
    !staged &&
    !notice &&
    !menuOpen &&
    welcome === 'done' &&
    stage.current === null &&
    !trajectoryOpen &&
    celebration.bubbleText === null
  // The first-run guide (journal, chat, plan, unwind) leads: its bubbles come before the moments.
  const guide = useMamGuide(mamAccountId, talkReady)
  const guideShown = guide.bubble !== null
  // Booking and plan moments: after the welcome and the guide, one at a time, each once.
  const moments = useMamMoments(
    mamAccountId,
    pathname,
    talkReady && !guideShown && guide.status !== 'pending',
  )
  const momentShown = !guideShown && moments.bubble !== null
  // Mầm assist (owner 2026-11-30): a page's own offer speaks after the guide and the moments, on the same gates.
  const assist = useMamAssist()
  const assistShown =
    talkReady &&
    !guideShown &&
    !momentShown &&
    assist !== null &&
    guide.status !== 'pending'
  // Mầm is saying something on purpose (the guide, a moment, an offer, an answer): she stays readable and clickable.
  const talkShown = guideShown || momentShown || assistShown || summonShown
  if (talkShown && yielding !== 'none') setYielding('none')
  // Hidden, away (a hide zone), muted and a failed renderer drop her feelings answers; anything else only waits.
  const trajectory = useMamTrajectory({
    reads,
    accountId: mamAccountId,
    mode,
    hard: hidden || muted || away || dizzy,
    ready:
      status === 'ready' &&
      !suppressed &&
      !flying &&
      !staged &&
      !notice &&
      !menuOpen &&
      welcome === 'done' &&
      stage.current === null &&
      yielded === 'none' &&
      celebration.bubbleText === null &&
      celebration.oneShot === null &&
      saved === null &&
      !talkShown,
    answered: guideShown,
  })
  const trajectoryText = trajectory.reaction?.text ?? null
  const trajectoryActions = trajectory.reaction?.actions
  const trajectoryClose = trajectory.reaction?.close
  if (trajectoryOpen !== (trajectoryText !== null))
    setTrajectoryOpen(trajectoryText !== null)
  // The answer to what the user just did (check-in, journal, a step done) stays its few seconds even over a page action.
  const answering = useRef(false)
  const answeringNow =
    trajectory.reaction?.direct === true && celebration.bubbleText === null
  useLayoutEffect(() => {
    answering.current = answeringNow
  })
  const dismissTrajectory = trajectory.dismiss
  const dismissCelebration = useRef(celebration.dismiss)
  useEffect(() => {
    dismissCelebration.current = () => {
      celebration.dismiss()
      dismissTrajectory()
    }
  })
  // Stable: the bubble restarts its auto-hide timer whenever `onClose` changes.
  const closeBubble = useCallback(() => dismissCelebration.current(), [])
  const celebrating = celebration.bubbleText !== null || trajectoryOpen
  const note = useMamCelebrationNote({
    accountId: mamAccountId,
    open: menuOpen && (muted || reduced),
  })
  // A celebration wakes a sleeping Mầm, quietly: its one-shot takes over.
  const shot = celebration.oneShot ?? saved
  useEffect(() => {
    if (asleep && (shot || celebrating)) travel.wakeQuiet()
  }, [travel, asleep, shot, celebrating])

  // MB-773/818: nothing plays unless every no-interrupt condition holds.
  const calm = canTravel && status === 'ready'
  const festive =
    calm &&
    !muted &&
    !flying &&
    (!staged || stage.current?.intent === 'CELEBRATE') &&
    !notice &&
    !menuOpen
  const present = festive && yielded === 'none'
  const touchOk =
    calm &&
    travelMode === 'dock' &&
    yielded === 'none' &&
    !talkShown &&
    !celebrating &&
    !shot
  const touchStage =
    calm &&
    (travelMode === 'dock' || travelMode === 'hop') &&
    yielded === 'none' &&
    !talkShown &&
    celebration.bubbleText === null &&
    !shot
  // Autonomous life (gaze, idle actions): also not while muted, asleep or anything is open.
  const autonomous =
    touchOk &&
    !quietBusy &&
    !muted &&
    !asleep &&
    !menuOpen &&
    !notice &&
    !talkShown
  // MB-819: an answer is open and Mầm is perched at its card.
  const answer =
    summon?.phase === 'answer' && !summon.failed ? summon.answer : undefined
  const pointReady = calm && answer !== undefined && perched && perch !== null
  const localKind = local.shot?.kind
  const localShot =
    local.shot &&
    (localKind === 'drowsy' ||
    localKind === 'wake' ||
    localKind === 'hop_down' ||
    localKind === 'wave'
      ? calm
      : localKind === 'point'
        ? pointReady || (notice === 'tip' && calm)
        : touchOk)
      ? local.shot
      : null
  // Withdrawn eligibility drops the command for good, so it never resurfaces mid-way.
  const dropShot = local.shot !== null && localShot === null
  const cancelLocal = local.cancel
  useEffect(() => {
    if (dropShot) cancelLocal()
  }, [dropShot, cancelLocal])
  // `point` plays once per answer: a later answer is another one.
  const pointedAt = useRef<typeof answer>(undefined)
  const playLocal = local.play
  useEffect(() => {
    if (!pointReady || pointedAt.current === answer) return
    pointedAt.current = answer
    playLocal('point')
  }, [pointReady, answer, playLocal])
  const lateNight = useMamLateNight()
  const lively =
    autonomous && !lateNight && !local.shot && stage.current === null

  useLayoutEffect(() => {
    contextRef.current = {
      routeMode: mode,
      reduced,
      hidden: hidden || away || suppressed || dizzy,
      gates: {
        calm,
        present,
        festive,
        touch: touchStage,
        autonomous,
      },
    }
  })
  // A route change, another account, a failed renderer or a higher-ranked actor ends what runs.
  useLayoutEffect(() => {
    orchestrator.cancel('route')
  }, [orchestrator, pathname])
  useLayoutEffect(() => {
    orchestrator.cancel('account')
  }, [orchestrator, accountId])
  useEffect(() => {
    if (dizzy) orchestrator.cancel('renderer')
  }, [orchestrator, dizzy])
  useEffect(() => {
    if (menuOpen || notice || talkShown) orchestrator.claim(MAM_PRIORITY.summon)
  }, [orchestrator, menuOpen, notice, talkShown])
  // The yawn, the wake and a poke take the stage from an idle look (the airplane's own hop and wave do not).
  useEffect(() => {
    if (local.shot && localKind !== 'hop_down' && localKind !== 'wave')
      orchestrator.claim(MAM_PRIORITY.welcome)
  }, [orchestrator, local.shot, localKind])

  // An achievement's celebration and a confirmed save pick their look here; their own windows (gates, the bubble)
  // are unchanged.
  const celebrationKey = celebration.oneShot?.key ?? null
  const celebrationKind = celebration.oneShot?.kind
  useEffect(() => {
    if (celebrationKey === null) return
    orchestrator.play('CELEBRATE', {
      source: 'celebration',
      grade:
        celebrationKind === 'celebrate_hero'
          ? 'hero'
          : celebrationKind === 'celebrate_soft'
            ? 'soft'
            : 'light',
    })
  }, [orchestrator, celebrationKey, celebrationKind])
  const savedKey = saved?.key ?? null
  useEffect(() => {
    if (savedKey === null) return
    orchestrator.play('ENCOURAGE', { source: 'saved', variation: 'nod' })
  }, [orchestrator, savedKey])
  // MB-897: the look that goes with a trajectory or event line (the bubble shows even where the look is skipped:
  // reduced motion, a busy stage, a gate that closed).
  const reactionKey = trajectory.reaction?.key ?? null
  const reactionIntent = trajectory.reaction?.intent
  const reactionGrade = trajectory.reaction?.grade
  const reactionPrefer = trajectory.reaction?.prefer
  // An answer's look plays once. A gate still closed when its line shows (the renderer still loading) only delays it:
  // it is tried again when the gates change, while the line is shown.
  const lookPlayed = useRef<string | null>(null)
  useEffect(() => {
    if (
      reactionKey === null ||
      !reactionIntent ||
      lookPlayed.current === reactionKey
    )
      return
    const result = orchestrator.play(reactionIntent, {
      source: 'trajectory',
      ...(reactionGrade ? { grade: reactionGrade } : {}),
      ...(reactionPrefer ? { prefer: reactionPrefer } : {}),
    })
    if (
      result.status !== 'skipped' ||
      (result.reason !== 'blocked' && result.reason !== 'busy')
    )
      lookPlayed.current = reactionKey
  }, [
    orchestrator,
    reactionKey,
    reactionIntent,
    reactionGrade,
    reactionPrefer,
    calm,
    present,
    touchStage,
  ])
  // Persona day 14: "Nhẹ hơn" on the chặng look-back starts her party. It starts in the same task as the event, so
  // her line to that answer waits for the stage and shows once she is home.
  useEffect(
    () =>
      mamEventBus.subscribe((event) => {
        if (event.type === 'lookback-answer' && isPartyAnswer(event))
          orchestrator.play('CELEBRATE', {
            source: 'party',
            variation: MAM_PARTY,
            grade: 'hero',
          })
      }),
    [orchestrator],
  )

  // An EXPRESSIVE look grows her a little while it plays, anchored at her feet. Micro looks, cinematic scenes, looks
  // that opt out and reduced motion never scale.
  const emphasized =
    !reduced &&
    stage.current?.grow === true &&
    (travelMode === 'dock' || travelMode === 'hop')
  const grow = useSharedValue(1)
  useEffect(() => {
    grow.set(
      withTiming(emphasized ? MAM_EMPHASIS : 1, {
        duration: 180,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      }),
    )
  }, [emphasized, grow])
  // MB-773: a hero celebration lifts the dock 14 px and settles it (web `mam-hero-rise`: 1400 ms, peak at 35 %, the
  // standard ease on each leg). Never under reduced motion.
  const rise = useSharedValue(0)
  const heroFlight = celebration.flight && !reduced
  useEffect(() => {
    if (!heroFlight) return
    rise.set(
      withSequence(
        withTiming(-14, { duration: 490, easing: emphasisEasing }),
        withTiming(0, { duration: 910, easing: emphasisEasing }),
      ),
    )
    return () => {
      cancelAnimation(rise)
      rise.set(0)
    }
  }, [heroFlight, rise])
  const growStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: rise.value }, { scale: grow.value }],
  }))
  const moverStyle = useAnimatedStyle(() => ({
    zIndex: values.moverZ.value > 0.5 ? 3 : 1,
    transform: [{ translateX: values.x.value }, { translateY: values.y.value }],
  }))
  // The band of the screen she is drawn in (MB-814 perch clip): below the header, and above the card's top edge while
  // she climbs it, so she comes up from behind the card. Two nested clips, each moved by a transform and moved back.
  const clipBottomStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          Math.max(0, Math.min(height, values.clipBottom.value)) - height,
      },
    ],
  }))
  const unclipBottomStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateY:
          height - Math.max(0, Math.min(height, values.clipBottom.value)),
      },
    ],
  }))
  const clipTopStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: Math.max(0, Math.min(height, values.clipTop.value)) },
    ],
  }))
  const unclipTopStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -Math.max(0, Math.min(height, values.clipTop.value)) },
    ],
  }))
  const pawLeftStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: values.pawLeft.value },
      { translateY: values.pawY.value },
      { scale: values.pawScale.value },
    ],
  }))
  const pawRightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: values.pawRight.value },
      { translateY: values.pawY.value },
      { scale: values.pawScale.value },
    ],
  }))
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${values.rotate.value}deg` },
      { scaleX: values.scaleX.value },
      { scaleY: values.scaleY.value },
    ],
  }))

  // ---- yield to the page (web: the overlap check) ----
  // Her box (grown while an expressive look plays) and the bubble she shows are checked against the page controls
  // that registered (`mam-yield`): over one, the dock turns pale and lets touches through; over the focused field
  // she disappears; an automatic bubble steps aside, an answer to the user's own save stays its few seconds.
  const emphasisRef = useRef(1)
  useEffect(() => {
    emphasisRef.current = emphasized ? MAM_EMPHASIS : 1
  })
  const celebrationRef = useRef<View>(null)
  const peekingRef = useRef(false)
  useEffect(() => {
    if (!yieldOn) return
    // She asked something on purpose: like a summon, she stays readable and clickable.
    if (talkShown) return
    let stop = false
    let busy = false
    let again = false
    let seen: string | null = null
    const check = async () => {
      try {
        const grow = emphasisRef.current
        const { left: dockLeft, top: dockTop } = geo.current
        const dock: MamRect = mamBodyRect({
          x: dockLeft - (MAM_SIZE * (grow - 1)) / 2,
          y: dockTop - MAM_SIZE * (grow - 1),
          width: MAM_SIZE * grow,
          height: MAM_SIZE * grow,
        })
        const bubble = await measureMamRect(celebrationRef.current)
        const covered: MamRect = bubble
          ? {
              x: Math.min(dock.x, bubble.x),
              y: Math.min(dock.y, bubble.y),
              width:
                Math.max(dock.x + dock.width, bubble.x + bubble.width) -
                Math.min(dock.x, bubble.x),
              height:
                Math.max(dock.y + dock.height, bubble.y + bubble.height) -
                Math.min(dock.y, bubble.y),
            }
          : dock
        const field = TextInput.State.currentlyFocusedInput()
        const fieldRect = field ? await measureMamRect(field as View) : null
        if (stop) return
        if (fieldRect && mamRectsOverlap(covered, fieldRect)) {
          // The yielded dock is transparent; an unseen bubble must not stay.
          if (bubble) dismissCelebration.current()
          setYielding('focus')
          return
        }
        const hit = await mamActionHit(covered, {
          width: geo.current.width,
          height: geo.current.height,
        })
        if (stop) return
        const overlapping = hit !== null
        // At rest only: a control must sit in the same place on two looks before she peeks. Letting go is at once.
        const key = mamHitKey(hit)
        const rested = key === seen || peekingRef.current
        seen = key
        if (overlapping && !rested) {
          later(YIELD_REST_MS)
          return
        }
        if (overlapping && bubble && answering.current) {
          setYielding('none')
          return
        }
        if (overlapping && bubble) {
          dismissCelebration.current()
          return
        }
        setYielding(overlapping ? 'overlap' : 'none')
      } finally {
        busy = false
        if (again && !stop) {
          again = false
          void run()
        }
      }
    }
    // One look at a time; one asked for while another runs follows it.
    const run = async () => {
      if (busy) {
        again = true
        return
      }
      busy = true
      await check()
    }
    // One pending look: a burst of events (a list mounting a row each) is one look at the earliest asked-for time.
    let pending: ReturnType<typeof setTimeout> | undefined
    let pendingDue = Infinity
    const later = (delay: number) => {
      const due = Date.now() + delay
      if (pending && pendingDue <= due) return
      clearTimeout(pending)
      pendingDue = due
      pending = setTimeout(() => {
        pending = undefined
        pendingDue = Infinity
        void run()
      }, delay)
    }
    void run()
    const offActions = subscribeMamActions(() => later(YIELD_SOON_MS))
    // A finger moving is a scroll: no look while it moves (a row sliding past is never at rest), one when it settles
    // and two as a flick coasts. One timer chain follows the last touch; a touch only stamps the time and rewinds it.
    let lastTouch = 0
    let stage = 0
    let settle: ReturnType<typeof setTimeout> | undefined
    const tick = () => {
      settle = undefined
      const since = Date.now() - lastTouch
      const due = YIELD_SETTLE_MS[stage] ?? 0
      if (since < due) {
        settle = setTimeout(tick, due - since)
        return
      }
      void run()
      stage += 1
      const next = YIELD_SETTLE_MS[stage]
      if (next !== undefined) settle = setTimeout(tick, next - since)
    }
    const offTouch = subscribeMamTouch(() => {
      lastTouch = Date.now()
      stage = 0
      settle ??= setTimeout(tick, YIELD_SETTLE_MS[0])
    })
    const keyboard = (['keyboardDidShow', 'keyboardDidHide'] as const).map(
      (name) => Keyboard.addListener(name, () => later(120)),
    )
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run()
    })
    return () => {
      stop = true
      offActions()
      offTouch()
      keyboard.forEach((subscription) => subscription.remove())
      appState.remove()
      clearTimeout(pending)
      clearTimeout(settle)
    }
    // No `pathname`: a route change moves focus, and the navigators' focus events (and the controls that mount) ask for
    // the one coalesced look (`subscribeMamActions`) once the new screen is up.
  }, [yieldOn, celebrating, talkShown, left, top])
  // Over the focused field she disappears. Over a page control she peeks instead of fading (mobile adaptation, owner
  // 2026-12-06: on a phone the dock nearly always covers something): she slides toward the screen edge until about
  // 60 % of her is off screen, at full opacity and still alive, and slides back when the control is clear.
  const yieldOpacity = useSharedValue(1)
  useEffect(() => {
    const target = yielded === 'focus' ? 0 : 1
    yieldOpacity.set(reduced ? target : withTiming(target, { duration: 160 }))
  }, [yielded, reduced, yieldOpacity])
  const yieldStyle = useAnimatedStyle(() => ({ opacity: yieldOpacity.value }))
  const peeking = yielded === 'overlap'
  useEffect(() => {
    peekingRef.current = peeking
  }, [peeking])
  const peekX = useSharedValue(0)
  useEffect(() => {
    const target = peeking ? -(left + MAM_SIZE * PEEK_OFF) : 0
    peekX.set(
      reduced
        ? target
        : withTiming(target, { duration: 280, easing: emphasisEasing }),
    )
  }, [peeking, left, reduced, peekX])
  const peekStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: peekX.value }],
  }))

  // ---- gaze (the last touch point) ----
  const [gaze] = useState(() => createMamGaze())
  useEffect(() => {
    gaze.bind(() => ({
      x: geo.current.left + MAM_SIZE / 2,
      y: geo.current.top + MAM_SIZE / 2,
    }))
  }, [gaze])
  useEffect(() => () => gaze.dispose(), [gaze])
  useEffect(() => {
    if (!lively) gaze.reset(true)
  }, [lively, gaze])
  const gazing = useMamGazeNear(gaze)

  // ---- MB-894 welcome airplane ----
  const welcomeGate = useRef(false)
  useEffect(() => {
    welcomeGate.current =
      calm &&
      travelMode === 'dock' &&
      !asleep &&
      !menuOpen &&
      !notice &&
      !local.shot &&
      AppState.currentState !== 'background' &&
      width >= 320 &&
      height >= 480
  })
  // The whole wait is capped: whatever holds the start (a slow asset, a no-interrupt zone), after 4 s Mầm shows in the
  // dock and the scene is off. The session is not marked as played.
  useEffect(() => {
    if (welcome !== 'waiting' || tourHolds) return
    const timer = setTimeout(() => {
      setWelcome('done')
      markWelcomeAttempted(accountId)
    }, WELCOME_READY_MS)
    return () => clearTimeout(timer)
  }, [welcome, accountId, tourHolds])
  // 700 ms after ready the page's entrance has landed; every gate is checked once, then it flies.
  useEffect(() => {
    if (welcome !== 'waiting' || !calm || tourHolds) return
    const timer = setTimeout(() => {
      setWelcome('done')
      if (!welcomeGate.current) {
        markWelcomeAttempted(accountId)
        return
      }
      // The orchestrator picks the look (airplane, parachute, plant pot); a play it refuses is an attempt, not a show.
      const result = orchestrator.play('WELCOME', { source: 'welcome' })
      if (result.status !== 'played') {
        orchestrator.dequeue('welcome')
        markWelcomeAttempted(accountId)
        return
      }
      markWelcomePlayed(accountId)
    }, WELCOME_DELAY_MS)
    return () => clearTimeout(timer)
  }, [welcome, calm, accountId, orchestrator, tourHolds])

  // Only the orchestrator's own travel modes are snapped: a drag belongs to someone else.
  const snapOwn = useCallback(() => {
    const current = travel.mode()
    if (current === 'welcome' || current === 'scene' || current === 'hop')
      travel.snap()
  }, [travel])
  // The app leaving the foreground, or a rotation, ends any look: a plan made for the old viewport is stale.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && !orchestrator.cancel('host')) snapOwn()
    })
    return () => subscription.remove()
  }, [orchestrator, snapOwn])
  useEffect(() => {
    if (!orchestrator.cancel('host')) snapOwn()
  }, [width, orchestrator, snapOwn])

  // ---- every touch on the screen (the web's window pointer, key, wheel and scroll listeners) ----
  const drowsing = localKind === 'drowsy'
  const onTouch = ({ x, y, start }: MamTouch) => {
    if (lively) gaze.move(x, y)
    // Input during the yawn: Mầm perks up instead of falling asleep.
    if (drowsing) travel.stir()
    // The user has started to use the page: this session's entrance is over.
    if (start && welcome === 'waiting' && !tourHolds) {
      setWelcome('done')
      markWelcomePlayed(accountId)
      markWelcomeAttempted(accountId)
    }
    // Any input ends a cinematic look at once (the input still reaches its target).
    if (start && (staged || lookRunning)) {
      orchestrator.input()
      if (!orchestrator.current()) snapOwn()
    }
  }
  const touchHandler = useRef(onTouch)
  useEffect(() => {
    touchHandler.current = onTouch
  })
  useEffect(() => subscribeMamTouch((touch) => touchHandler.current(touch)), [])

  // Sleep (design §D): 60 s without input, docked, quiet and nothing open.
  useMamIdle(
    canTravel &&
      !quietBusy &&
      status === 'ready' &&
      !asleep &&
      travelMode === 'dock' &&
      !menuOpen &&
      !notice,
    // REST/drowsy_sleep: the catalogue's yawn and lie-down, which the travel controller still performs.
    () =>
      void orchestrator.play('REST', {
        source: 'idle',
        variation: 'drowsy_sleep',
      }),
    lateNight ? MAM_NIGHT_IDLE_MS : undefined,
  )
  // One small idle action every 25-45 s (twice as slow on a QUIET route).
  useMamIdleActions(
    lively && !lateNight,
    () => orchestrator.play('IDLE', { source: 'idle' }),
    undefined,
    quiet,
  )

  // The one-time tip: a card to ask about, "tự lên tiếng" on, not seen before.
  const hasCards = useHasMamElementTarget()
  const tipDue =
    !hidden &&
    !away &&
    !suppressed &&
    !muted &&
    !tipSeen &&
    !quietBusy &&
    hasCards &&
    !dizzy &&
    !asleep &&
    travelMode === 'dock' &&
    !menuOpen &&
    !notice &&
    summon === null &&
    !local.shot &&
    stage.current === null
  useEffect(() => {
    if (!tipDue) return
    const timer = setTimeout(() => {
      setMamTipSeen()
      setNotice('tip')
      if (!reduced && !quiet) void travel.tipHop()
    }, TIP_DELAY_MS)
    return () => clearTimeout(timer)
  }, [tipDue, reduced, quiet, travel])

  // ---- tap, poke, drag ----
  const dragOk = canTravel && status === 'ready'
  const tap = (pointer: boolean) => {
    if (travelMode !== 'dock' && travelMode !== 'hop') return
    // A tap during the yawn stirs Mầm.
    if (drowsing) travel.stir()
    if (dizzy) {
      setNotice(notice ? null : 'dizzy')
      if (!notice) setDizzyPlay((value) => value + 1)
      return
    }
    if (asleep) {
      void travel.wake()
      return
    }
    // Poke (MB-818): an open menu always closes on a tap and never pokes. While it is closed, only the first tap of a
    // 1.5 s window opens it; the reactions follow `pokeClick`. A screen-reader activation always toggles.
    let toggle = true
    if (pointer && touchOk && !menuOpen) {
      const poke = pokeClick(pokes.current, performance.now())
      pokes.current = poke.state
      toggle = poke.toggleMenu
      if (poke.play) {
        orchestrator.claim(MAM_PRIORITY.user)
        local.play(poke.play)
      }
    }
    setNotice(null)
    if (toggle) setOpen((value) => !value)
  }
  const press = useRef<{ x: number; y: number; t: number; on: boolean } | null>(
    null,
  )
  const gesture = useRef({ tap, dragOk, travelMode, summonOn })
  useEffect(() => {
    gesture.current = { tap, dragOk, travelMode, summonOn }
  })
  // The responder only reads `press` and `gesture` inside its touch handlers, never while rendering.
  /* eslint-disable react-hooks/refs, react-hooks/purity */
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => press.current?.on !== true,
        onPanResponderGrant: (event) => {
          const { pageX, pageY } = event.nativeEvent
          press.current = {
            x: pageX,
            y: pageY,
            t: performance.now(),
            on: false,
          }
        },
        onPanResponderMove: (event) => {
          const current = press.current
          if (!current) return
          const { pageX, pageY } = event.nativeEvent
          if (!current.on) {
            if (Math.hypot(pageX - current.x, pageY - current.y) < DRAG_SLOP_PX)
              return
            // The press may have become ineligible since it began: then it never drags.
            if (
              !gesture.current.dragOk ||
              gesture.current.travelMode !== 'dock' ||
              !travel.dragStart(current.x, current.y, current.t)
            ) {
              press.current = null
              return
            }
            current.on = true
            orchestrator.claim(MAM_PRIORITY.user)
            setOpen(false)
            setNotice(null)
          }
          travel.dragMove(pageX, pageY)
        },
        onPanResponderRelease: (event) => {
          const current = press.current
          press.current = null
          if (!current) return
          if (current.on) {
            const { pageX, pageY } = event.nativeEvent
            const at = performance.now()
            // Let go over a card: ask about it, and the climb takes her there. Any other spot ends as a throw.
            if (gesture.current.dragOk && travel.mode() === 'drag')
              void gesture.current.summonOn(pageX, pageY).then((found) => {
                if (found) travel.dragDrop()
                else travel.dragEnd(pageX, pageY, at)
              })
            else travel.dragEnd(pageX, pageY, at)
          } else gesture.current.tap(true)
        },
        onPanResponderTerminate: () => {
          const current = press.current
          press.current = null
          if (current?.on) travel.dragEnd()
        },
      }),
    [travel, orchestrator],
  )
  /* eslint-enable react-hooks/refs, react-hooks/purity */

  const tourRef = useRef<View>(null)
  useRegisterTourTarget('user-mam-pet', '/user', tourRef)
  const motion = useMotionProps({
    entering: revealEntering,
    exiting: FadeOut.duration(140),
  })

  const closeMenu = useCallback(() => setOpen(false), [])
  const toggleHidden = (next: boolean) => {
    setOpen(false)
    setNotice(null)
    setMamHidden(next)
  }

  // The props a running variation asked for, per drawing layer (behind her, over her, or riding with her).
  const propLayer = (layer: MamPropLayer) =>
    stage.props
      .filter((prop) => mamPropLayers(prop.id).includes(layer))
      .map((prop) => (
        <MamProp
          key={`${prop.id}:${layer}`}
          id={prop.id}
          phase={prop.phase}
          layer={layer}
          size={MAM_SIZE}
          side={prop.side}
          reduced={reduced}
          onGone={stage.removeProp}
        />
      ))

  // The moment's one-shot plays once as its bubble opens; a second one follows it once the first has played.
  const talkMotion = guideShown
    ? guide.motion
    : momentShown
      ? moments.motion
      : assistShown
        ? assist?.spec.motion
        : undefined
  const talkBaseKey = guideShown
    ? `guide:${guide.key}`
    : momentShown
      ? `moment:${moments.key}`
      : `assist:${assist?.spec.key}:${assist?.step}`
  const [thenKey, setThenKey] = useState('')
  const firstShot = talkMotion?.shot
  const secondShot = talkMotion?.then
  useEffect(() => {
    if (!firstShot || !secondShot) return
    const timer = setTimeout(
      () => setThenKey(talkBaseKey),
      MAM_ONE_SHOT_MS[firstShot],
    )
    return () => clearTimeout(timer)
  }, [firstShot, secondShot, talkBaseKey])
  const second = !!secondShot && thenKey === talkBaseKey
  const talkShotKind = second ? secondShot : firstShot
  const talkShotKey = second ? `${talkBaseKey}:then` : talkBaseKey
  const talkShot = useMemo(
    () => (talkShotKind ? { kind: talkShotKind, key: talkShotKey } : null),
    [talkShotKind, talkShotKey],
  )
  const playing =
    (asleep ? null : stage.shot) ??
    localShot ??
    (calm && travelMode === 'dock' ? talkShot : null)
  const label = dizzy
    ? 'Mầm đang gặp sự cố'
    : asleep
      ? 'Mầm đang ngủ, bấm để đánh thức'
      : 'Mầm'
  const expanded = menuOpen || notice === 'dizzy'
  const bubbleBottom = bottom + MAM_SIZE + BUBBLE_GAP
  const bubbleWidth = Math.min(320, width - 2 * left)
  const linkActions = (
    links: readonly Readonly<{ href: string; label: string }>[],
  ): MamBubbleAction[] =>
    links.map((link, index) => ({
      label: link.label,
      primary: index === 0,
      onPress: () => openMamHref(link.href),
    }))
  const momentActions: MamBubbleAction[] =
    moments.bubble?.kind === 'ask'
      ? moments.bubble.actions.map((action) => ({
          label: action.label,
          primary: action.tone === 'primary',
          onPress: () => {
            moments.act(action)
            if (action.go === 'go' && action.href) openMamHref(action.href)
          },
        }))
      : [{ label: 'Cảm ơn Mầm', primary: true, onPress: moments.close }]

  // The summon's buttons (web MamBubble): the starters, then the answer's way on, the other starter, or a thanks.
  const summonActions: MamBubbleAction[] = []
  if (summon?.phase === 'menu')
    summon.target.intents.forEach((value, index) =>
      summonActions.push({
        label: MAM_INTENT_LABELS[value],
        primary: index === 0,
        onPress: () => choose(value),
      }),
    )
  else if (summon?.phase === 'answer') {
    const href = summon.answer?.href
    if (href)
      summonActions.push({
        label: 'Mở bài này',
        primary: true,
        onPress: () => {
          closeSummon()
          openMamHref(href)
        },
      })
    else if (summon.answer?.focusKind)
      summonActions.push({
        label: summon.answer.focusLabel ?? 'Đưa mình tới đó',
        primary: true,
        onPress: go,
      })
    const others = summon.target.intents.filter(
      (value) => value !== summon.intent,
    )
    others.forEach((value) =>
      summonActions.push({
        label: MAM_INTENT_LABELS[value],
        primary: false,
        onPress: () => choose(value),
      }),
    )
  }
  // Nothing more to ask or open: "Cảm ơn Mầm" sends her home with the happy squash.
  const thanksActions: MamBubbleAction[] = [
    { label: 'Cảm ơn Mầm', primary: true, onPress: thank },
  ]
  // Beside her head on the card (web perchBubble): left of her, right of her, or above on a narrow screen.
  const perchWidth = Math.min(perchBubbleWidth(width), width - 32)
  const perchPlace = perch
    ? perchBubble({
        width: perchWidth,
        height: summonHeight,
        charLeft: perch.left,
        charTop: perch.top,
        size: perch.size,
        cardTop: perch.cardTop,
        viewportWidth: width,
        viewportHeight: height,
        visibleTop,
      })
    : null

  return (
    <MamYieldIgnore.Provider value>
      <View
        pointerEvents="box-none"
        style={StyleSheet.absoluteFill}
        testID="mam-overlay"
      >
        {menuOpen ? (
          // Under the dock, so a tap on her still reaches her (the poke sequence); anywhere else closes the menu.
          <Pressable
            accessible={false}
            onPress={closeMenu}
            style={StyleSheet.absoluteFill}
            testID="mam-menu-backdrop"
          />
        ) : null}
        {away ? null : hidden ? (
          <Animated.View
            {...motion}
            style={[styles.dock, { left, bottom, width: 44, height: 44 }]}
          >
            <Pressable
              testID="mam-handle"
              accessibilityRole="button"
              accessibilityLabel="Hiện Mầm"
              onPress={() => toggleHidden(false)}
              style={styles.handle}
            >
              <MaterialCommunityIcons
                name="leaf"
                size={20}
                color={colors.teal}
              />
            </Pressable>
          </Animated.View>
        ) : (
          <>
            <Animated.View
              pointerEvents="box-none"
              style={[styles.clip, { height }, clipBottomStyle]}
            >
              <Animated.View
                pointerEvents="box-none"
                style={[styles.band, { height }, unclipBottomStyle]}
              >
                <Animated.View
                  pointerEvents="box-none"
                  style={[styles.clip, { height }, clipTopStyle]}
                >
                  <Animated.View
                    pointerEvents="box-none"
                    style={[styles.band, { height }, unclipTopStyle]}
                  >
                    <Animated.View
                      testID="mam-peek"
                      pointerEvents="box-none"
                      style={[styles.band, { height }, peekStyle]}
                    >
                      <View
                        ref={tourRef}
                        collapsable={false}
                        pointerEvents="box-none"
                        style={[
                          styles.dock,
                          { left, bottom, width: MAM_SIZE, height: MAM_SIZE },
                        ]}
                      >
                        <Animated.View
                          testID="mam-yield"
                          pointerEvents={
                            yielded === 'focus' ? 'none' : 'box-none'
                          }
                          style={[styles.fill, yieldStyle]}
                        >
                          <Animated.View
                            {...motion}
                            pointerEvents="box-none"
                            style={styles.fill}
                          >
                            <Animated.View
                              pointerEvents="box-none"
                              style={[styles.fill, styles.flight, growStyle]}
                            >
                              {welcoming ? (
                                <MamFlightFx
                                  ref={flightFx}
                                  size={MAM_SIZE}
                                  values={values}
                                />
                              ) : null}
                              {welcoming ? (
                                <MamAirplane
                                  layer="back"
                                  size={MAM_SIZE}
                                  values={values}
                                />
                              ) : null}
                              {propLayer('back')}
                              <Animated.View
                                {...pan.panHandlers}
                                testID="mam-dock"
                                accessible
                                accessibilityRole="button"
                                accessibilityLabel={label}
                                accessibilityState={{ expanded }}
                                accessibilityActions={[{ name: 'activate' }]}
                                onAccessibilityAction={() => tap(false)}
                                onAccessibilityTap={() => tap(false)}
                                style={[styles.mover, moverStyle]}
                              >
                                {propLayer('mover')}
                                <Animated.View style={[styles.fill, bodyStyle]}>
                                  <Breath
                                    asleep={asleep}
                                    still={reduced || suppressed}
                                  >
                                    <MamCharacter
                                      size={MAM_SIZE}
                                      behavior={
                                        dizzy
                                          ? 'gentle'
                                          : (travelBehavior ??
                                            stage.loop ??
                                            (summonShown
                                              ? summonBehavior
                                              : guideShown
                                                ? guide.motion?.loop
                                                : momentShown
                                                  ? moments.motion?.loop
                                                  : assistShown
                                                    ? assist?.spec.motion?.loop
                                                    : moments.staying
                                                      ? 'sit_hug'
                                                      : undefined) ??
                                            (celebration.bubbleText !== null
                                              ? 'happy'
                                              : menuOpen || gazing
                                                ? 'curious'
                                                : 'idle'))
                                      }
                                      // A variation that follows something with her eyes (the butterfly) owns the gaze until it ends.
                                      attention={
                                        stage.gaze ??
                                        (peeking ? PEEK_GAZE : attention)
                                      }
                                      gaze={lively ? gaze : undefined}
                                      // Held back only while the scene is about to start (loading, or the 700 ms before it), or
                                      // while a variation hides her (she is in the pot until it lands).
                                      visible={
                                        !stage.concealed &&
                                        !(
                                          welcome === 'waiting' &&
                                          (status === 'loading' || calm)
                                        )
                                      }
                                      reducedMotion={
                                        motionOff || suppressed || quietBusy
                                      }
                                      // Held while asleep: the quiet wake must clear the sleep state first, or the renderer would
                                      // cancel the command that woke Mầm.
                                      oneShot={playing}
                                      onStatusChange={setStatus}
                                      onFallback={onRendererFallback}
                                    />
                                    {dizzy ? (
                                      <MamDizzy
                                        key={dizzyPlay}
                                        size={MAM_SIZE}
                                        still={reduced || suppressed}
                                      />
                                    ) : null}
                                  </Breath>
                                </Animated.View>
                                {asleep ? (
                                  <View
                                    pointerEvents="none"
                                    accessible={false}
                                    importantForAccessibility="no-hide-descendants"
                                    style={styles.letters}
                                  >
                                    {LETTERS.map((letter, index) => (
                                      <SleepLetter
                                        key={index}
                                        {...letter}
                                        still={reduced || suppressed}
                                      />
                                    ))}
                                  </View>
                                ) : null}
                              </Animated.View>
                              {propLayer('front')}
                              {welcoming ? (
                                <MamAirplane
                                  layer="front"
                                  size={MAM_SIZE}
                                  values={values}
                                />
                              ) : null}
                            </Animated.View>
                          </Animated.View>
                        </Animated.View>
                      </View>
                    </Animated.View>
                  </Animated.View>
                </Animated.View>
              </Animated.View>
            </Animated.View>
            {perched ? (
              // The paws on the card's edge (decorative, like the web host's).
              <View
                pointerEvents="none"
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                testID="mam-paws"
                style={[
                  styles.dock,
                  { left, bottom, width: MAM_SIZE, height: MAM_SIZE },
                ]}
              >
                <Animated.View style={[styles.paw, pawLeftStyle]} />
                <Animated.View style={[styles.paw, pawRightStyle]} />
              </View>
            ) : null}
            {notice ? (
              <MamNotice
                text={notice === 'dizzy' ? DIZZY_TEXT : TIP_TEXT}
                confirmLabel={notice === 'dizzy' ? 'Đã hiểu' : 'Cảm ơn Mầm'}
                onClose={() => setNotice(null)}
                onHide={
                  notice === 'dizzy' ? () => toggleHidden(true) : undefined
                }
                bottom={bottom + MAM_SIZE + 8}
                left={left}
              />
            ) : null}
            {!menuOpen && !notice && guide.bubble ? (
              <MamGuideBubble
                spec={guide.bubble}
                step={guide.step}
                context={guide.context}
                progress={guide.progress}
                client={client}
                onNext={guide.next}
                onAct={guide.act}
                onConsented={guide.consented}
                onClose={guide.close}
                bubbleRef={celebrationRef}
                bottom={bubbleBottom}
                left={left}
                width={bubbleWidth}
              />
            ) : trajectory.consentFor && !trajectoryText ? (
              <MamGuideBubble
                key="journal-consent"
                spec={CONSENT_SPEC}
                step={0}
                context={false}
                progress={ONE_LINE}
                client={client}
                onNext={() => trajectory.answerConsent('later')}
                onAct={() => trajectory.answerConsent('later')}
                onConsented={trajectory.answerConsent}
                onClose={() => trajectory.answerConsent('later')}
                bubbleRef={celebrationRef}
                bottom={bubbleBottom}
                left={left}
                width={bubbleWidth}
                testID="mam-journal-consent"
              />
            ) : null}
            {!menuOpen && !notice && assistShown && assist ? (
              <MamGuideBubble
                key="assist"
                spec={{
                  kind: 'assist',
                  text: assist.spec.text,
                  body: assist.spec.body,
                  ...(assist.spec.motion ? { motion: assist.spec.motion } : {}),
                }}
                step={assist.step}
                context={false}
                progress={ONE_LINE}
                client={client}
                onNext={assist.spec.onLater}
                onAct={assist.spec.onLater}
                onConsented={assist.spec.onLater}
                onClose={assist.spec.onLater}
                bubbleRef={celebrationRef}
                bottom={bubbleBottom}
                left={left}
                width={bubbleWidth}
                testID="mam-assist"
                assist={
                  <AssistBody
                    body={assist.spec.body}
                    reduced={motionOff}
                    takeFocus={assist.step > 0}
                  />
                }
              />
            ) : null}
            {!notice && summonShown && summon && (!climbing || perch) ? (
              <MamBubble
                key={climbing ? 'summon-perch' : 'summon-dock'}
                text={
                  summon.phase === 'menu'
                    ? 'Bạn muốn Mầm giúp gì?'
                    : summon.phase === 'pending'
                      ? 'Mầm đang nghĩ…'
                      : (summon.answer?.text ?? '')
                }
                actions={
                  summon.phase === 'answer' && summonActions.length === 0
                    ? thanksActions
                    : summonActions
                }
                closeLabel="Đóng Mầm"
                holdMs={null}
                closeOnAction={false}
                onClose={closeSummon}
                bubbleRef={celebrationRef}
                {...(climbing && perch
                  ? { top: perchPlace?.top ?? perch.cardTop }
                  : { bottom: bubbleBottom })}
                left={climbing && perchPlace ? perchPlace.left : left}
                width={climbing && perch ? perchWidth : bubbleWidth}
                onHeight={setSummonHeight}
                testID="mam-summon"
              >
                {summon.phase === 'answer' && summon.answer?.generated ? (
                  <Text style={styles.generated}>
                    AI diễn đạt từ kế hoạch của bạn.
                  </Text>
                ) : null}
              </MamBubble>
            ) : null}
            {!menuOpen && !notice && momentShown && moments.bubble ? (
              <MamBubble
                key="moment"
                text={moments.bubble.text}
                actions={momentActions}
                holdMs={null}
                closeOnAction={false}
                onClose={moments.close}
                bubbleRef={celebrationRef}
                bottom={bubbleBottom}
                left={left}
                width={bubbleWidth}
                testID="mam-moment"
              />
            ) : null}
            {!menuOpen &&
            !notice &&
            !talkShown &&
            (celebration.bubbleText || trajectoryText) ? (
              <MamBubble
                key="celebration"
                text={celebration.bubbleText ?? trajectoryText ?? ''}
                actions={
                  celebration.bubbleText !== null
                    ? pathname === '/rewards'
                      ? []
                      : linkActions(ACHIEVEMENTS_LINK)
                    : linkActions(trajectoryActions ?? [])
                }
                closeLabel={
                  celebration.bubbleText === null
                    ? trajectoryClose?.label
                    : undefined
                }
                holdMs={
                  celebration.bubbleText === null && trajectoryText
                    ? // A line with choices stays long enough to pick one.
                      Math.max(
                        mamHoldMs(trajectoryText),
                        trajectoryActions ? ACTION_HOLD_MS : 0,
                      )
                    : undefined
                }
                onClose={closeBubble}
                onCloseButton={
                  celebration.bubbleText === null && trajectoryClose
                    ? () => trajectory.dismiss(true)
                    : undefined
                }
                bubbleRef={celebrationRef}
                bottom={bubbleBottom}
                left={left}
                width={bubbleWidth}
                testID="mam-celebration"
              />
            ) : null}
          </>
        )}
        {stage.party && !reduced ? (
          <MamConfetti key="confetti" startedAt={stage.party.startedAt} />
        ) : null}
        <MamAskSheet
          open={menuOpen}
          onClose={closeMenu}
          muted={muted}
          motionOff={motionOff}
          osReduced={osReduced}
          onToggleMuted={() => setMamMuted(!muted)}
          onToggleMotion={() => setMamMotionOff(!motionOff)}
          onHide={() => toggleHidden(true)}
          note={note}
          onAskPage={pageTarget ? summonPage : undefined}
          bottom={bubbleBottom}
          left={left}
          width={bubbleWidth}
          maxHeight={Math.max(160, top - insets.top - BUBBLE_GAP * 2)}
        />
      </View>
    </MamYieldIgnore.Provider>
  )
}

const styles = StyleSheet.create({
  dock: { position: 'absolute' },
  clip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  band: { position: 'absolute', top: 0, left: 0, right: 0 },
  paw: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 18,
    height: 12,
    borderWidth: 2,
    // Mầm's outline colour and paw tone in the rig.
    borderColor: '#2f5a53',
    borderRadius: 9,
    backgroundColor: '#7aa298',
    transformOrigin: '50% 100%',
  },
  generated: { color: colors.inkSoft, fontSize: 13, lineHeight: 19 },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  flight: { overflow: 'visible' },
  mover: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: MAM_SIZE,
    height: MAM_SIZE,
    // Her feet are the pivot of every squash, lean and breath.
    transformOrigin: '50% 62%',
  },
  breath: { width: MAM_SIZE, height: MAM_SIZE, transformOrigin: '50% 100%' },
  handle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  letters: { position: 'absolute', top: 18, left: '4%', width: 40, height: 40 },
  letter: {
    position: 'absolute',
    color: colors.teal,
    fontWeight: '600',
    opacity: 0,
  },
})
