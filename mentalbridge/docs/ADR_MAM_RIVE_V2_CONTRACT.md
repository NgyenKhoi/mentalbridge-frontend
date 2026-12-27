# ADR: Mầm Rive V2 contract and the welcome airplane arrival

- Status: **accepted** (PR #334 merged 2026-11-22)
- Decision: `MB-MAM-RIVE-002`, contract version `mam-rive-contract-v2`
- Date: 2026-11-22
- Scope: Phase A of Mầm V2 (S1): the Rive v0.7 asset and one welcome scene on
  `/dashboard`. Other routes, other welcome variations and the central scene
  orchestrator are later phases (S2, S3).
- Amends: [ADR_MAM_RIVE_V1_CONTRACT.md](ADR_MAM_RIVE_V1_CONTRACT.md). V1 history is not edited; where
  this document and V1 differ, V2 wins for the items below and V1 stands for everything else.

## Decision summary

1. The web asset becomes `public/mam/mam-v07.riv`. `mam-v06.riv` stays in `public/mam/` for rollback.
2. Four behaviour IDs are appended after the 24 V1 IDs: `pilot` (24), `pilot_wave` (25), `hop_down` (26),
   `wave` (27). The first 24 IDs and their order are unchanged. `sad` and `rest` stay reserved.
3. The rig gains one art node, `goggles`, inside `head` (opacity 0 except in the pilot states).
4. The host renders a welcome airplane and a cloud trail as SVG layers around the Rive canvas, in a new
   travel mode `welcome`. Mầm herself stays Rive (no translated still image).
5. The scene plays at most once per account per browser session, on `/dashboard` only, and every cancel
   gate below stops it at once.
6. The asset budget rises from 160 KB to 180 KB for the goggles and the four states (measured below).

## Asset

|                                     | v0.6 (V1)                                                          | v0.7 (V2)                                                          |
| ----------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| File                                | `mam-v06.riv`                                                      | `mam-v07.riv`                                                      |
| Bytes                               | 145,399                                                            | 174,450                                                            |
| SHA-256                             | `6abc31b75f180fa58506e2ff1b48f9322818fe72652b20e8df9c03a0992ad644` | `b440cb6f097a5ae12cb7ad3d44cf4f4f5055000156c823b09530d1e85ea653c3` |
| Artboard, state machine, view model | `companion_main`, `MamBehaviorController`, `MamControls`           | unchanged                                                          |

The source of truth is `design-source/mam-rive/build.mjs`; `scene.rml` is generated and never edited by
hand. Rebuild with `node build.mjs` and `rive.exe .\rig --once` (free CLI path, no login, no push, no
publish). Rig name `mam-v07`. The V1 hash lock moves to `features/mam/mam-contract.ts` (`MAM_ASSET.sha256`)
and `features/mam/mam-assets.test.ts`.

### Budget decision

v0.7 is 29,051 bytes (+20%) over v0.6 and 10,610 bytes over the V1 limit of 160 KB (163,840 B). The extra
bytes are the `goggles` node (about 1 KB of paths) plus four animations. This rig keys every animated channel
in every animation (so blends are exact), which makes each new animation cost about 6 to 7 KB. The art was not
cut to fit. The new limit is **180 KB (184,320 B)**, about 9.6 KB of headroom. The asset still loads lazily,
once per page, and only where the dock shows (V1 "Failure and fallback" is unchanged). A later phase that
adds more states must re-measure and justify again, or move to a separate asset.

### Appended behaviours

| ID  | State        | Class                 | Length            | Used by                                                      |
| --- | ------------ | --------------------- | ----------------- | ------------------------------------------------------------ |
| 24  | `pilot`      | host-set loop         | 72 frames (1.2 s) | seated in the plane, wind-swept leaves, goggles on           |
| 25  | `pilot_wave` | host-set loop         | 48 frames (0.8 s) | `pilot` with the right hand waving at the user               |
| 26  | `hop_down`   | one-shot (`playOnce`) | 54 frames (0.9 s) | crouch, jump out, land with squash, goggles fade, dock pose  |
| 27  | `wave`       | one-shot (`playOnce`) | 84 frames (1.4 s) | standing greeting; also the generic hello later phases reuse |

`pilot` and `pilot_wave` join `MAM_LOOPING_BEHAVIORS`; the host sets them only through the welcome flight
(like `dangle` for a drag). `hop_down` and `wave` join `MAM_ONE_SHOTS` (timeouts 1000 ms and 1500 ms) and
return to `idle` themselves. Arbitration is unchanged: hidden, reduced motion and no-interrupt zones come
first, and an interrupted one-shot returns to the dock.

### Art note

The goggles sit on the forehead above the brows, never over the eyes. In `wave` and `pilot_wave` the raised
right arm is lifted and stretched (`armR.dy`, `armR.sy`) and held clear of the head silhouette so it reads
as a wave. The storyboard asked for the hand to be above head height; the arm length makes that impossible
without distorting the character, so the hand reaches the temple, beside the head.

## Host layering (airplane and cloud trail)

- Everything is drawn inside the dock's `.flight` space, in the character's artboard units (512 units = the
  character box: 96 px, 72 px compact). The plane is 556 units (about 104 px) long at dock size. In the air the plane and the seated Mầm are drawn at a flight scale of 1.7 on desktop and 1.3 at 900 px and narrower, about the seat, and ease to 1.0 over the 800 ms before touchdown, so touchdown, roll and hop are dock size. The path is kept inside the viewport for the scaled size, and the Rive drawing buffer is sized for the scale while the flight lasts.
- `MamAirplane layer="back"` renders before the mover (cockpit hollow, far wing tip, far tailplane);
  `MamAirplane layer="front"` renders after it (fuselage rim that hides her belly and feet, tail fin, low
  wing, gear, propeller). `MamFlightFx` holds the ground blob (a soft patch under the wheels) and the cloud trail.
- Palette is Mầm's rig palette. All parts are `aria-hidden`, have no text and `pointer-events: none`.
- Only transform and opacity animate. The propeller is a 120 ms scaleY flicker; it is the one loop the
  scene is allowed (it exists only inside the scene).
- Layers mount only while the travel mode is `welcome` and unmount with it; the plane fades over 180 ms
  on a cancel, the puffs are removed at once.

## Welcome travel mode

`mam-travel.ts` gains the mode `welcome` and `welcome(plan)` on the existing token and `requestAnimationFrame`
machinery, so `snap()` cancels it. The pure flight plan is `features/mam/mam-welcome-flight.ts`
(`buildFlightPlan`, `sampleFlight`): about 7.1 s from off-screen left, a turn at the right, a pass back while
waving, a descent, touchdown and roll to 70 px right of the dock, `hop_down` into the dock, and the plane
leaving (it fades instead when the screen edge is under 120 px away, as on compact screens). The greeting
`wave` follows when the mode is back to `dock`, so the whole moment is about 8.5 s. Bank never exceeds 12
degrees and the flight stays inside the viewport between entering and leaving.

### Start conditions (all true)

- pathname `/dashboard` (the V1 route matrix is unchanged; S2 owns more routes);
- `calm` (`canTravel` and Rive ready), travel mode `dock`, not asleep, no menu, summon, notice, celebration
  or local shot, and no focused element sits under the dock (a page action under it only dims her while docked; the
  plane is click-through);
- the whole wait is capped at 4 s from when it began: whatever holds the start (a slow asset, a no-interrupt zone, focus, a modal), after 4 s the scene is off for this arrival, Mầm shows in the dock and the session is not marked as played. Any input during the wait also ends it, so the plane never launches once the user has started to use the page;
- `document.visibilityState === 'visible'` and a viewport of at least 320 by 480;
- not played this session for this account. The flag is `sessionStorage` key
  `mentalbridge_mam_welcome:<accountId>` = `1`, written at the start, so a cancelled scene still counts;
- it starts 700 ms after Rive is ready, so the page's staggered entrance lands first. The dock character is
  held back only while the asset is loading or in those 700 ms (so Mầm does not appear and then vanish); a
  fallback, an error, a no-interrupt zone or the cap shows her (the static pose on a fallback) at once;
- it is due whenever the pathname becomes `/dashboard` and the session has not played it, not only when the
  session opens there.

Reduced motion (OS or the Mầm setting), "Chuyển động" off, hidden, a no-interrupt zone (it blocks the start
and, past the 4 s cap, ends the wait for good) and a failed or fallback renderer never start it.

### Cancel (immediate)

`snap()` runs, focus never moves, nothing is announced. Triggers: `pointerdown`, `keydown`, `wheel` or
`touchstart` on `window` (capture, passive, so the click that cancels still reaches its target); a route
change; `canTravel` going false; a preference change to hidden or motion off; the tab becoming hidden; a
renderer failure; a window resize (the plan holds the viewport and dock size); unmount. While the mode is
`welcome` the dock button and everything Mầm draws in it are `pointer-events: none`, so the click that
cancels lands on the page element under her.

### QA and demo replay

`?mamWelcome=1` on `/dashboard` ignores the session flag, once per page load (not again when she returns to `/dashboard` later in the page), and is still subject to every
other gate. Automated browsers (`navigator.webdriver`) do not get the surprise entrance unless the replay
query is present, so the existing end-to-end suites are unaffected.

## Rollback

In `mam-contract.ts` set `MAM_WELCOME_ENABLED` to `false` and point `MAM_ASSET.src` and `sha256` back at
`mam-v06.riv` (still shipped). The host then never starts the scene and never sets a v0.7 id. Swapping the
constants alone is not enough without that flag, because the host does not check the asset version. To
remove the feature for good, revert the MB-894 change; the four ids cannot simply be dropped from the
contract, since the host and the travel controller use them.

## Plan decision 8

The owner relaxes UI-WORKFLOW rule 13 only for Mầm's character layer. The scene is a friendly arrival, not a
reward, and the page under it stays calm. It never plays on clinical or safety surfaces, and `/dashboard` is
the only route in S1.

## Gate A (visual quality)

Evidence lives in the story's `.artifacts/MB-894-*`: Rive previews of each new state, videos at 1440 by 900
and 375 by 812, motion frames at 0.5, 2.0, 3.0, 4.6, 5.5, 6.2, 6.6 and 8.0 s, and one reduced-motion run.
Gate A is a visual decision, not a test count: it stays open while the art or the timing is weak.

## Route surface matrix V2

- Status: **accepted** (PR #335 merged 2026-11-22). Date: 2026-11-22. This section replaces the V1 "Surface matrix" table and
  its "static dock" rows. Everything else in V1 and in the sections above stands.
- Scope (owner, 2026-11-22): Mầm is present on the important tabs of the user-support journey, as one character per
  tab. The community and the plans-and-payment pages are out.

`features/mam/mam-routes.ts` maps a pathname to one mode (`mamRouteMode`). The host exposes it as
`data-mam-mode` on the dock root. A route that is not listed is HIDDEN, so a new route never shows Mầm by accident.

| Mode   | Routes                                                                                                                                                                                                                                                 |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| FULL   | `/dashboard`, `/achievements`, `/resources`, `/analytics`, `/nhin-lai`                                                                                                                                                                                 |
| QUIET  | `/journal`, `/ai-companion`, `/support-plan` (exact), `/support-guides`, `/support-guides/[id]`, `/appointments`, `/appointments/[id]`, `/messages`, `/notifications`, `/profile`, `/specialists`, `/resources/[id]`, `/initial-check` (exact; mam-v3) |
| HIDDEN | `/appointments/[id]/chat`, `/appointments/[id]/video`, `/call/*`, `/assessments(/*)`, `/assessment/*`, `/safety-directory`, `/community/*`, `/subscription`, and any unknown route                                                                     |

- **FULL:** visible; idle life at the normal cadence; celebrations and reactions; the welcome may play.
- **QUIET:** visible and docked. Idle micro-actions (`stretch`, `look_around`, `scratch`) run at half the FULL cadence
  (interval 50 to 90 s instead of 25 to 45 s); sleep after 60 s idle is unchanged. No celebration bubbles or queued
  awards (they wait for a FULL route), no tip hop, no welcome. Summon and drag still work. While a text field, or any
  control in a form, has focus, Mầm stays visible and still: no idle action, no gaze, no sleep, and the character gets
  the static pose (`reducedMotion`). A dirty form (`useMamSuppress`) already did this; the journal list no longer hides, and the journal editor modal is the exception below.
- **First-run guide (owner, 2026-11-26, mam-guide design):** the guide bubble (`MamGuideBubble`, `features/mam/mam-guide.ts`) is
  the one bubble allowed on FULL and QUIET routes alike: Mầm leads a new user through the result, the first journal, the
  first chat and a call or relaxation, then stops. It waits while Mầm is away, hidden, summoned, in her menu or on a
  HIDDEN route (the standalone assessments stay Mầm-free; since mam-v3 `/initial-check` is QUIET and the result sequence
  plays in place on its result step, hidden again whenever the result is SAFETY or its tier is unknown). Stories hold
  4–5 s and pause on a click elsewhere; asks wait; at most 2 clicks per sequence.
- **HIDDEN:** `MamDock` renders nothing, so no host and no motion run there.
- **Welcome (changes the V1-era rule above):** a wait that ends without playing (the 4 s cap, a failed start check or
  the user's first input) is remembered in memory for this page load, so later FULL routes, and a return from a
  HIDDEN route, never hold her back again; `?mamWelcome=1` ignores it. Otherwise: eligible on the first FULL route reached in the session, not only
  `/dashboard`. It never plays on a QUIET route. Going QUIET to FULL plays it only if it has not played, and never
  replays after. Any input that ends the wait also marks the session, so a later FULL route does not surprise the user.
  The `?mamWelcome=1` replay works on any FULL route.
- **Safety:** A modal (the voice dialog, a tour, the crisis panel) still removes Mầm (`away`), so the AI voice dialog keeps its own Mầm face and there is never a second
  character on `/ai-companion`. The crisis button (z 120000) is never covered. A HomeHub safety Home (owner, 2026-11-30) no longer removes her: she stays in her corner, still and silent (a `suppress` zone: no lines, offers, moments or looks), so she does not vanish from the user's day; the safety result screen itself still hides her. A SupportPlan safety zone (owner, 2026-12-01) is the same `suppress` zone: still and silent in her corner, never removed.
- **Journal editor exception (owner, 2026-11-22):** the editor dialog (create and edit, not the reader) opts in with
  `data-mam-companion="quiet"` (`Dialog` prop `companion="quiet"`). Only a dialog that carries it is exempt from
  the modal rule, and only while all of these hold:
  - the viewport is wider than 900 px (`min-width: 901px`); at 900 px or less the dialog covers the screen and she
    stays away, as she does where the browser has no Popover API;
  - no other modal is open over it;
  - the route is QUIET: on any other route the opt-in is ignored and the dialog hides her like every modal.

  Then she is drawn above the dialog's backdrop: the dock root becomes a manual popover (top layer,
  `data-mam-above="true"`), which a normal z-index cannot do under a native modal. She sits in the gap left of the
  dialog panel (`data-mam-panel`): `left = panel.left - size - 16` (size 96 px on desktop), her bottom edge on the
  panel's bottom edge (never lower than her 24 px dock edge, so she clears the sidebar's account card), over the
  sidebar, which is inert under a modal. She is away only when `panel.left < size + 32`.
  The editor panel is up to 980 px wide and centred, so that is below about 1236 px wide (and she fits at 1440,
  1366 and 1600). The position is recomputed on a resize, on the panel's own resize and when its entrance animation
  ends (a panel that never reports an animation is measured after 350 ms). She is hidden until first placed and
  until the entrance has settled, so she never shows at her dock spot or slides sideways; she enters with a 160 ms fade and no
  movement (no animation under reduced motion).

  The top layer is also above the crisis widget's z-index, but the page under a modal is inert, so the widget is
  unreachable there as it is today, and she is inert too (`pointer-events: none`). She keeps the slow QUIET idle
  micro-actions while the user types (no form-focus stillness there), with no gaze-follow, no bubbles, no tip and no
  sound.

- **`/nhin-lai` (14-day journey, MB-898):** FULL, but the page holds a no-interrupt zone (`useMamSuppress`) while it loads and
  whenever the fortnight reads harder or a screening band is moderate or above, so no celebration, queued award or
  welcome plays beside hard news.
- **Celebration routes** (queued awards play, `isMamCelebrationRoute`): FULL routes only (was `/dashboard`,
  `/achievements`, `/resources`, `/resources/[id]`). The award waits on `/resources/[id]` until a FULL route.
- **Mounting:** `MamDockSlot` stays in the `(dashboard)` and `resources` layouts. It is not mounted in
  `(community)`, so the community has no dock even if a path were mapped.
- **Rollback:** emptying the FULL and QUIET lists hides Mầm everywhere. The flag is gone: the slots always mount (owner decision 2026-11-23: always on; rollback = revert).

## v0.8 amendment (MB-896, Phase C: orchestrator and variations)

- **Asset:** `public/mam/mam-v08.riv` (233,322 bytes, 227.9 KB), SHA-256 `e54ddc955c0f4fc1b7a190a06b33e1e8e7eeb050409c083f9e56b5a4fb86b021`, rig name `mam-v08`. `mam-v07.riv` (174,450 B, hash above) and `mam-v06.riv` stay in `public/mam/` for rollback; `mam-assets.test.ts` locks all three hashes.
- **Budget:** v0.8 is 58,872 bytes over v0.7. Eight states at about 7 KB each, plus the `fistL`/`fistR`/`thumbR` nodes. A ninth state, `leaf_play`, was cut after the art review (the arm crossed the head shell); it was the last id, so no other id moved. The art was not cut to fit. The new limit is **240 KB (245,760 B)**, and the next phase must re-measure again or split the asset.
- **IDs 28 to 35, appended in this order; the first 28 are unchanged:**

| ID  | State       | Class         | Length             | Pose                                                                                                     |
| --- | ----------- | ------------- | ------------------ | -------------------------------------------------------------------------------------------------------- |
| 28  | `spin`      | one-shot      | 66 frames (1.1 s)  | crouch, hop, two turns about the vertical axis (scaleX = cos), landing squash                            |
| 29  | `dance`     | one-shot      | 144 frames (2.4 s) | side sway, beat bounce, arms trading up and down, feet stepping                                          |
| 30  | `clap`      | one-shot      | 96 frames (1.6 s)  | arms rise, six claps under the chin, small bob                                                           |
| 31  | `thumbs_up` | one-shot      | 78 frames (1.3 s)  | wink, right arm out with the thumb up, two pushes                                                        |
| 32  | `fist_pump` | one-shot      | 72 frames (1.2 s)  | crouch, two hops with the right fist driven up                                                           |
| 33  | `sit_hug`   | host-set loop | 240 frames (4 s)   | seated, squashed body, arms wrapped round the belly, happy closed eyes, slow rocking                     |
| 34  | `hang`      | host-set loop | 72 frames (1.2 s)  | both fists up (about (30,140) and (210,140) canvas, V arms), feet kicking, leaves lifted; shadow hidden  |
| 35  | `pop_up`    | one-shot      | 66 frames (1.1 s)  | starts crouched 18 canvas units low (the host's pot hides the body), squats, springs up with arms raised |

- **New art nodes:** `fistL` (in `armL`), `fistR` and `thumbR` (in `armR`), opacity 0 except in `thumbs_up`, `fist_pump` and `hang`.
- **Contract:** `sit_hug` and `hang` join `MAM_LOOPING_BEHAVIORS` (set only by a variation sequence); the six one-shots join `MAM_ONE_SHOTS` (timeouts 1200, 2500, 1700, 1400, 1300 and 1200 ms) and return to `idle` themselves. Arbitration is unchanged.
- **Build:** `keys()` accepts a third element `'lin'` on a frame (linear segment); `spin` uses it for its cosine keys.
- **Rollback:** point `MAM_ASSET.src` and `sha256` at `mam-v07.riv`. `MAM_ASSET_VERSION` is read from `src`, so the catalogue then drops every variation that declares `minAsset: 'v08'` (ids 28 to 35) by itself; a half rollback cannot send them to v0.7 (`mam-assets.test.ts` ties the two).

## v0.9 amendment (the dances: `moonwalk`, `kpop_cheer`, and five reworked states)

Owner feedback after screen-recording staging: happy, cheer, celebrate and dance all read as "the same smile and a jump". v0.9 gives each its own motion with more keyframes, and adds two dances (generic vocabulary only: a moonwalk glide, pointing, swaying, a finger-heart style pose; no music or song choreography).

- **Asset:** `public/mam/mam-v09.riv` (287,259 bytes, 280.5 KB), SHA-256 `95633cb575ad5002782a3bbc0108d4975f62a46d6d7f90ca9f4618e06db5d6c5`, rig name `mam-v09`. `mam-v08.riv` (hash above), `mam-v07.riv` and `mam-v06.riv` stay in `public/mam/` for rollback; `mam-assets.test.ts` locks all four hashes.
- **Budget:** v0.9 is 53,937 bytes over v0.8: two new states, the reworked states (several times the keyframes), the `fxHeart` node and the new animated channels `shadow.x`, `fxConfetti.scale` and `fxHeart` (each channel is keyed in every animation). The new limit is **300 KB (307,200 B)**; the next phase must re-measure again or split the asset. `build.mjs` now throws when a channel's frames do not rise strictly.
- **IDs 36 and 37, appended in this order; the first 36 are unchanged:**

| ID  | State        | Class    | Length                         | Pose                                                                                                                                                                                                                                                                                                          |
| --- | ------------ | -------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 36  | `moonwalk`   | one-shot | 372 frames (6.2 s), cinematic  | cool face; eight 0.5 s steps (a flat foot slides back while the other is up on its toe) as the body glides across the artboard (+40 to -60 canvas units); arms against the feet, head bobbing on the beat; then a quick spin back to the centre and a toe-stand freeze: wink, big smile, one arm up, sparkles |
| 37  | `kpop_cheer` | one-shot | 270 frames (4.5 s), expressive | four counts at 120 bpm: point right with a hip bounce, point left, both arms wave overhead with a body sway and fluttering leaves, arms up and meeting over the head with a heart pop (wink with an `o` mouth, then a big smile and sparkles)                                                                 |

- **Reworked, same ids** (the host contract is unchanged; durations in `MAM_ONE_SHOT_MS` move with them):

| State            | Before             | Now                            | Motion                                                                                                               |
| ---------------- | ------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `happy`          | 48 frames, no loop | 96 frames (1.6 s), a true loop | side sway, leaves fluttering in turn, heel bounce, eyes squinting in turn; no jump                                   |
| `celebrate_soft` | 54 frames (0.9 s)  | 132 frames (2.2 s)             | arms rise slowly, one gentle turn (no jump), soft confetti drifting down                                             |
| `celebrate_hero` | 90 frames (1.5 s)  | 114 frames (1.9 s)             | crouch with arms wound back, big tuck jump, confetti burst, heavy landing squash, double fist pump (`fistL`/`fistR`) |
| `dance`          | 144 frames (2.4 s) | 210 frames (3.5 s, 120 bpm)    | grapevine side steps with crossing feet, arms trading, head tilting against the body, centred ta-da on the last beat |
| `clap`           | 96 frames (1.6 s)  | 120 frames (2 s)               | five claps at the chest with a bounce and head tilt, mouth alternating `open` and `o`, then an arm fling             |

`spin`, `thumbs_up` and `fist_pump` are untouched, and none of the reworked states shares a curve with them.

- **Contract:** `moonwalk` and `kpop_cheer` join `MAM_ONE_SHOTS` (timeouts 6300 and 4600 ms); new timeouts: `celebrate_soft` 2300, `celebrate_hero` 2000, `dance` 3600, `clap` 2100 ms. `MamAssetVersion` gains `'v09'`.
- **Catalogue:** CELEBRATE `moonwalk` (cinematic, FULL only, gate `festive`, grade `hero`, weight 2: the one cinematic look outside WELCOME; any input ends it), CELEBRATE `kpop_cheer` (expressive, FULL and QUIET, grade `soft`, weight 3), HAPPY `kpop_cheer_happy` (the same one-shot, gate `touch`, weight 3). `happy` now shows for 3.2 s (two loops). `celebrate_hero` stays a micro look (1.9 s plus the 100 ms margin is exactly the 2 s tier limit).
- **Host:** `DANCE_MS`, the beat and the lead of `danceMotion` follow the new dance (3.5 s, a 0.5 s beat, a 0.3 s lead), so the dock's hop and sway stay on the asset's beat.
- **Art:** one new node, `fxHeart` (three hearts above the sprout, opacity 0 elsewhere). The ground shadow node now has its own `x` key (it follows the glide and the dance sway); the Blink layer's no-op key moved from `shadow.x` to `shadow.rotation` so it no longer overrides it.
- **QA:** frame strips of every new and reworked state, 10 to 12 frames each, are in `.artifacts/mam-v09-frames/`; a 24 to 70 frame sweep of each shows no pixel at the artboard edge.
- **Rollback:** point `MAM_ASSET.src` and `sha256` at `mam-v08.riv`. `MAM_ASSET_VERSION` is read from `src`, so the catalogue drops `moonwalk`, `kpop_cheer` and `kpop_cheer_happy` (`minAsset: 'v09'`) by itself; the older states then play their v0.8 motion for the longer v0.9 timeouts, which only delays the host's drop of a finished command.

### Catalogue changes of 2026-11-30

- **`exclusive` on `MamVariation`:** a look flagged `exclusive: true` joins no random pool. Only a play that names it (`variation` or `prefer`) can pick it, so a look composed for one trigger never shows up by chance. The orchestrator filters it out of the pool and out of `candidates()`.
- **New looks, both exclusive, no new art (existing states only):** HAPPY `welcome_back` (`happy` loop, a `wave`, then `pop_up`; requested only by the welcome-back-after-3-days trigger, `mam-trajectory.ts`; FULL, expressive) and COMFORT `sit_hug_gentle` (`sit_hug` for 2 s, then the `gentle` loop; requested only by the very low check-in, `mam-events.ts`; FULL and QUIET, expressive).
- **`moonwalk` weight 0** until the art is redone (owner, 2026-11-30): a weight of 0 switches a look off. The asset state and the catalogue entry stay, so the hero celebration pool is `celebrate_hero` and `cheer_sign` only. This replaces the "weight 2" in the Catalogue line above.

## v0.10 amendment (anime re-animation, owner-approved 2026-11-30)

The owner approved an anime-style prototype (pose-to-pose keys, holds, smears, speed lines, a 3/4 face plate) and asked for it across the looks in daily use. The contract does not change: the 38 enum values, the ids and the view model all stay the same.

- **Asset:** `public/mam/mam-v10.riv` (473,756 bytes, 462.7 KB), SHA-256 `b0cdfba17e0c6b8bf75c0f2798bc6a29012b4ac773a532b01c033ba238abb617`, rig name `mam-v10`. `mam-v09.riv` (hash above) stays in `public/mam/` for rollback, and `mam-assets.test.ts` locks its hash.
- **Budget:** raised to 500 KB (owner decision 2026-11-30). The extra keys of the anime timing account for the size.
- **Moonwalk redone:** Mầm turns side-on to the audience and glides backwards while the feet step forward, then freezes in a toe-stand. Its weight goes back to 2, so the hero celebration pool is `celebrate_hero`, `cheer_sign` and `moonwalk`. This replaces the "weight 0" note above.
- **Timeouts (`MAM_ONE_SHOT_MS`, asset length plus about 100 ms):** `moonwalk` 6900, `kpop_cheer` 3900, `dance` 4100, `drowsy` 3100, `celebrate_soft` and `look_around` 2600, `clap` 2300, `stretch` 2000, `tickled` and `scratch` 1900, `wake` and `wave` 1700, `thumbs_up` and `point` 1600, `fist_pump` 1500, `spin` 1400, `pop_up` 1300, `hop_down` 1200, `giggle` 1100, `nod` 1000. `celebrate_hero` (118 frames) keeps 2000 so it stays a micro look; `light_success` keeps 1400. `blanket_tuck` grows to 4.9 s so the longer `drowsy` fits. The `listening` loop is now 4 s; the 1.8 s listening looks show part of one cycle.
- **QA:** frame strips of each reworked state are in `.artifacts/mam-v10-frames/` (outside the repository). The owner reviewed every state side by side with v0.9 before wiring.
- **Rollback:** point `MAM_ASSET.src` and `sha256` at `mam-v09.riv`. The ids are the same, so no look drops out; the v0.9 motion plays under the v0.10 timeouts, which only delays the host's drop of a finished command.

## v0.11 amendment (behind-head arm fix, 2026-11-30)

Owner report from the demo recording: an extra arm stuck out beside Mầm in the comfort looks.

- **Cause:** the behind-head arm copies (`armLb`, `armRb`) had a rest opacity of 1. Every state that does not key them (`gentle`, `sit_hug` and others) showed one beside the body, and a blend into those states faded it in. The swap to the copies was also decided only at keys, so a falling arm could still be drawn as the copy between a raised key and a low one.
- **Fix (build.mjs):** the copies rest at opacity 0, and the swap frame is found on the played curve, frame by frame. There are no new states and no motion changes.
- **Asset:** `public/mam/mam-v11.riv` (473,723 bytes), SHA-256 `c1f74e6598586c0fca0e1f1a56c347163e2d93a3870e763f8ba84e855195d80a`, rig name `mam-v11`. `mam-v10.riv` stays for rollback.
- **Rollback:** point `MAM_ASSET.src` and `sha256` back at `mam-v10.riv`. The ids are the same, so nothing else changes.

## Orchestrator and variations (MB-896, Phase C)

One behaviour, many looks. A caller asks for a semantic **intent**; the orchestrator picks one **variation** and runs its steps. Code: `features/mam/mam-orchestrator.ts` (pure core), `mam-variations.ts` (the catalogue), `use-mam-stage.ts` (the host adapter), `MamProps.tsx` (host SVG props), `mam-scenes.ts` (pure scene motion).

### API

`play(intent, { source, priority?, grade?, variation? })` returns `{ status: 'played', variation }`, `{ status: 'queued' }` or `{ status: 'skipped', reason }`. Skip reasons: `disposed`, `hidden`, `reduced`, `route`, `viewport`, `none`, `blocked`, `busy`, `queue_full`. `grade` (`light`, `soft`, `hero`) narrows CELEBRATE to the celebration's own looks; `variation` forces one look (a trigger with a fixed look, or QA) and every gate still applies. Other calls: `cancel(reason)`, `dequeue(source)` (drops a waiting play), `input()` (ends a cinematic look only), `claim(priority)`, `refresh()`, `current()` (intent, variation, tier, whether it may grow), `candidates()`, `dispose()`. A seeded generator (`seededRandom`) and an injected clock make it deterministic in tests.

Intents: `WELCOME, IDLE, HAPPY, CELEBRATE, ENCOURAGE, COMFORT, LISTEN, THINK, GUIDE, REST`.

### Selection

Filter by route mode, viewport width, the served asset (`minAsset`), grade or forced id, and the host gate the look needs (`calm`, `present`, `festive`, `touch`, `autonomous`). A weight of 0 switches a look off. Then a weighted random pick that never repeats the intent's last look while another one qualifies. Hidden and reduced motion are checked first and skip with their own reason.

### Priority, queue, cancel

Priority, high to low: safety, hide and reduced motion (gates that cancel everything, not priorities), then `user` (4: a poke, a drag), `summon` (3: summon, guide, listen, think), `activity` (2: an acknowledgement, a celebration, a save), `welcome` (1), `idle` (0). `REST` ranks with `welcome`: the yawn of a nap is a host one-shot that takes the stage from idle looks, and must not cancel the nap. A lower priority never interrupts a higher one (`busy`). A higher one cancels the running one (`preempted`). The same priority queues at most one (`queued`, then `queue_full`); it is judged again when it starts, and a welcome that has to wait is dropped, since that page load has tried.

What cancels a running look (`MamCancelReason`):

- **Any look:** a route change and an account change (layout effects, so the old route's props never paint on the next one); hide, away and suppression (`hidden`); reduced motion; a closed host gate (`gate`); the journal editor dialog opening beside her (`modal`; other modals take her away, which is `hidden`); a renderer failure; a scene that is cut short, throws or rejects (`scene`: the priority is released and she returns to the dock); a hidden tab or a resize (`host`: a plan made for the old viewport is stale); unmount.
- **Cinematic looks only:** any pointer, key, wheel or touch (`input`). The input still reaches its target. This covers the plant pot and the parachute's whole run, not only the airplane. An expressive or micro look plays on after an input.

`clear()` on the host removes props, loop, concealment, gaze, the stage's one-shot and any scene motion (a travel snap); all timers are cleared. A normal end only settles props, loop and gaze; the last one-shot finishes by itself.

Travel modes: `welcome` and `scene` are cinematic (the dock layer moves to the front, the dock is click-through, celebrations and saves wait). `hop` is the expressive dance and spin on the spot: she stays in the dock layer, the dock button stays clickable and keyboard-usable, and a celebration or a save queues behind the look instead of being blocked.

### Variation library

Tiers bound the length (micro up to 2 s, expressive up to 5 s, cinematic 5 to 9 s); cinematic looks are FULL only: the WELCOME scenes and, since v0.9, the CELEBRATE `moonwalk`. The tier test (`mam-variations.test.ts`) enforces it. New looks are marked ★.

| Intent               | Looks                                                                                                                                                              | Notes                                                                                                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WELCOME              | `airplane` (MB-894), ★`parachute`, ★`plant_pot`                                                                                                                    | cinematic, FULL only. The parachute is `hang` plus a descent (`parachuteDescent`, 4.2 s) and a closing `wave`; the pot drops in, hides her (concealed), `pop_up`, `wave`, then sinks                                                                                  |
| HAPPY                | `happy`, ★`spin`, ★`tiny_dance`, ★`kpop_cheer_happy` (v0.9)                                                                                                        | `spin` and `tiny_dance` FULL only. The asset's hops are about a pixel at the 96 px dock, so both also run a host travel scene (`danceMotion`: a 9 px hop on every beat and an 11 px sway; `spinHop`: a 14 px jump over the asset's jump), scaled by dock size over 96 |
| CELEBRATE            | `light_success` (Bingo), `celebrate_soft`, ★`clap` (soft), `celebrate_hero`, ★`cheer_sign` (hero), ★`moonwalk` (hero, cinematic, v0.9), ★`kpop_cheer` (soft, v0.9) | FULL only. The sign shows on every screen: on the compact dock its board and text are bigger so the text is 12 px or more, and it stands on the roomy side (right of the dock), or floats above her head when there is no room there                                  |
| ENCOURAGE            | `nod`, ★`thumbs_up`, ★`fist_pump`                                                                                                                                  | `nod` is also allowed on QUIET routes and is the look of every confirmed save                                                                                                                                                                                         |
| COMFORT              | `gentle`, ★`sit_hug`, ★`umbrella`                                                                                                                                  | the umbrella and its drops are FULL only                                                                                                                                                                                                                              |
| LISTEN, THINK, GUIDE | `listening`, `listen_nod`, `thinking`, `point`                                                                                                                     | the triggers come with the summon wiring (MB-897)                                                                                                                                                                                                                     |
| IDLE                 | `stretch`, `look_around`, `scratch`, ★`butterfly`                                                                                                                  | the butterfly is rarer (weight 1 of 10) and FULL only; her gaze follows its path. An idle look pauses the pointer gaze and restarts the 25 to 45 s cadence from its end, as before                                                                                    |
| REST                 | `drowsy_sleep` (the existing yawn and lie-down), ★`blanket_tuck` (a nap in place)                                                                                  | the 60 s idle sleep asks for `REST/drowsy_sleep`; the travel controller still performs it                                                                                                                                                                             |

### Emphasis at the dock

While an EXPRESSIVE look plays at the dock, the flight box (Mầm and her props) grows to 1.25 (desktop) or 1.15 (compact), anchored at her feet (`transform-origin: 50% 100%`), so a pose that is a few pixels at 96 px reads. Looks that grow: `spin`, `tiny_dance`, `clap`, `thumbs_up`, `fist_pump`, `sit_hug`, `happy`, `celebrate_soft`, `kpop_cheer`, `kpop_cheer_happy`, `gentle`, `umbrella`, `butterfly`. Looks that opt out (`grow: false`): `look_around` and every REST look (`drowsy_sleep`, `blanket_tuck`), which are idle life, not performances. It is a CSS transform on the flight box: in over 180 ms with `--ease-emphasis`, out over 220 ms when the look ends. The canvas is oversampled while it lasts, so she stays sharp. Micro looks, cinematic scenes and reduced motion never scale; under reduced motion no look starts at all. The dock root carries `data-mam-emphasis`. The page-action yield check uses the grown box. A look gated on `touch` or `autonomous` is cancelled when the grown box would cover a page action; a CELEBRATE look (`festive` gate) deliberately may play while the page yields, so a grown `celebrate_soft` dims behind the action instead of being cancelled.

### Host props

SVG in the character's artboard space, with the rig's palette and stroke, never taking a pointer or focus: `parachute` (rides with her), `plantPot` (a back layer and a front lip around her), `cheerSign` ("Giỏi lắm!", on a pole to her right or above her head), `umbrella` (with a few drops) and `butterfly` (drawn 1.3 times larger so it reads at the dock size; its path is shared with the gaze steps). Only transform and opacity animate, and every animation is inside `prefers-reduced-motion: no-preference`; a prop that is asked to leave while motion is reduced is retired at once. The butterfly's WAAPI path does not run under reduced motion.

### Migration (the same behaviour, with the differences listed)

- The welcome plays through `WELCOME`; its once-per-session flag, 4 s cap, start gate and input cancel are unchanged. `?mamVariation=<id>` picks the look for a demo or a capture.
- The idle actions keep their 25 to 45 s cadence, the cap of 2 a minute and the QUIET half cadence in `use-mam-idle-actions.ts`; which look plays is `IDLE` (the "never the same twice" rule moved into the orchestrator).
- A celebration asks for `CELEBRATE` with its grade; the hook still owns the reservation, the budget and the bubble. A confirmed save asks for `ENCOURAGE/nod`.
- The stage has its own one-shot channel (`stage:` keys), so the older gates on pokes, drowsing and `point` never judge its commands. The yawn, the wake and a poke take the stage from an idle look; the airplane's own hop and wave do not.
- The 60 s sleep timer keeps its gates and asks for `REST/drowsy_sleep`. Pokes, drag and the summon stay as they were, and tell the orchestrator through `claim`.
- Deliberate differences: an idle look is picked by weight (the butterfly is new and rare) instead of uniformly; an expressive look (not `look_around`, not a REST look) grows her while it plays; `celebrate_soft` is one of them; the stretch, look-around and scratch keep their asset lengths.

### QA trigger

`?mamIntent=<INTENT>` (any case) plays one intent once, 400 ms after the host is ready; `&mamVariation=<id>` forces a look. Every gate still applies and a skipped play is not retried. The dock root carries `data-mam-intent`, `data-mam-variation` and `data-mam-last` (the last look started) for tests and captures.

### Known limits

- The welcome's "never the same twice" holds within a page load; across sessions the look is random.
- `blanket_tuck` uses the rig's own blanket (sleep pose) rather than a separate host prop.
- The dev `?mamIntent=` trigger plays only when the host is calm, so under reduced motion it never reaches the orchestrator; the `skipped: reduced` reason is covered by the unit tests.

## Verified events and daily trajectory (MB-897, Phase D)

Mầm notices what the user really does and how their days are going. It reacts at the moment of a server-confirmed success and once a day to the trajectory of the user's own check-ins. It never reads journal or chat text.

### Events

- Names: `mam:journal-saved`, `mam:checkin-saved`, `mam:support-done`, `mam:resource-done`, `mam:reassessment-done`. A payload carries enums, numbers and dates only, never text:
  - `checkin-saved`: `emotion` (the Care enum), `intensity`, `localDate`;
  - `journal-saved`: optional `mood` (the Journal enum the user picked);
  - `reassessment-done`: `band` (`LOWER | SAME | HIGHER`), `moderatePlus`, `id` (the summary id);
  - the others: no field of their own.
- `dispatchMamEvent` stamps the signed-in account id and the browser's local date last, so a caller cannot override them. With no signed-in slot nothing is sent. `parseMamEvent` whitelists each type's fields (a stray `note` or `text` never passes) and drops an event stamped with another account.
- Dedupe: the same type and local date within 10 s plays once. A reassessment `id` plays once for good: the last 5 answered ids are kept per account (`mentalbridge_mam_reassessment:<account>`, a JSON list), so a reload or another review of the same summary does not replay it.
- A dispatch follows only a server-confirmed success; a failed or pending save sends nothing. The call sites:
  - check-in: after create or update resolves (`DailyEmotionCheckIn`);
  - journal: after create or revise resolves and the page is still mounted (`journal/page.tsx`);
  - support step: after Care confirms `COMPLETED` (`SupportPlanWorkspace`);
  - resource: only on the transition to completed. `ResourceDetail` compares the status before the save with the server's answer; `ResourcesExperience` requires `saved.status === 'COMPLETED'`. Unchecking or re-saving a finished resource sends nothing;
  - reassessment: when the plan review loads Care's reassessment summary (`reviewReplacement`). It is answered only there.
- `mam:saved` (MB-772) is kept: a support step plays the nod, then the deferred line.

### Trajectory

- Input: the check-in level (1 very low to 5 great, Care's own mapping) of the last 14 local days, from the slim BFF route below. Journal mood feeds the event reaction instead (below). Intensity is the strength of a feeling, not wellness, so it is not used either. A day without a check-in is a gap.
- Thresholds: low is level 2 or less, good is 4 or more, improving is the 3-day mean up by 0.7 or more against the 3 recorded days before it, absent is 3 or more days, flat is a spread of 1 or less over 5 recorded days with a mean from 2.5 to 3.5.
- Precedence: PERSISTENT_LOW, DIP_AFTER_GOOD, FIRST_LOW, BOUNCE_BACK, IMPROVING, STEADY_GOOD, FLAT, WELCOME_BACK, NO_DATA.
- Guards:
  - fewer than 2 records in the window is NO_DATA;
  - a latest record 3 or more days old is WELCOME_BACK;
  - FIRST_LOW, DIP_AFTER_GOOD and BOUNCE_BACK need a record dated today;
  - FIRST_LOW is also the answer to any other low today (a low after mixed days);
  - BOUNCE_BACK needs the previous record to be a low one dated yesterday, so its lines may say "after a heavy day";
  - PERSISTENT_LOW and IMPROVING need the latest record not to contradict them.
- State to intent: FIRST_LOW, DIP_AFTER_GOOD and PERSISTENT_LOW play COMFORT (PERSISTENT_LOW may point softly to the plan, to talking, or to a specialist); BOUNCE_BACK plays a soft CELEBRATE; IMPROVING plays ENCOURAGE; STEADY_GOOD plays HAPPY; FLAT plays LISTEN; WELCOME_BACK plays HAPPY (a short look, never a second airplane); NO_DATA plays nothing.

### Cheering gate

- Celebratory: the states BOUNCE_BACK, IMPROVING and STEADY_GOOD; the third support step of a day (a soft CELEBRATE); a lower reassessment band.
- A celebration needs a cheerable look-back: the mood is readable and not HARDER, the band is readable, no band is moderate or higher, and nothing is missing (`partial` is false). A band that failed to load never reads as "no band". The band is the LATEST screening of each instrument (from Care's history, of any age), with or without an earlier one to compare with, so a first moderate-or-higher screening sets `moderatePlus` and shows the look-back page's professional pointer. A latest level this client does not know makes the view partial (fail closed).
- An unknown calm never celebrates. The third support step and a lower reassessment band fetch the slim route on demand when this page load has not read it (a reassessment always asks again, because the band may just have changed); a failed read is "not calm". The reaction is then plain ENCOURAGE (support step) or LISTEN (reassessment).
- Reassessment bands: LOWER celebrates softly with the line "điểm tự đánh giá thấp hơn lần trước"; SAME listens; HIGHER, or a moderate-or-higher band on any instrument (with or without a previous point), comforts with a pointer to the support guide and never celebrates. A level this client does not know makes `mamBandChange` return null: the event is silent, never LOWER.
- The comforting states are never held back.

### Delivery

- The daily moment: the first FULL-route visit of each local day, once per account, reads the series and answers its state. It is read again for the new day on FULL-to-FULL navigation across midnight.
- At most 3 bubbles a day, shared by the daily line and the events (awards keep their own caps). A reaction past the cap is dropped.
- Exception (owner, 2026-11-30): the answer to what the user just did (every verified event: a check-in or journal save, a plan step, a resource or the day's commitment done, a look-back reflection) always speaks. Only the line Mầm starts herself (the daily line) is held to the cap. A first-run guide sequence that waits unseen (a later re-ask) no longer holds these answers: only a guide line on screen does, and when the guide itself answers the save (the journal walk), the waiting answer is dropped so Mầm does not say it twice. The guide waits while an answer is on screen. It is not dropped by the cap and does not wait for the 60 s spacing, so comfort and praise come in words, not only as a look (`MamReaction.direct`, `use-mam-trajectory.ts`). It still counts toward the cap for the other reactions.
- At least 60 s between two bubbles. A reaction inside the spacing is deferred (kept, and shown when it has passed), not dropped; a check-in made right after the daily line is therefore still answered.
- Owner decision 2026-11-25: Mầm answers what the user just did where it happened. A comfort, listen or encourage reaction plays on FULL and QUIET routes; only a celebration waits for the next FULL route (dropped after 10 minutes).
- `journal-saved` carries the mood the user picked (`GREAT`…`VERY_LOW`, never text). A low pick (level 2 or less) comforts: `DIP_AFTER_GOOD` when the previous entry within 14 days was good (level 4 or more, kept per device as `date|MOOD`), else `FIRST_LOW`.
- Gates: `hard` (hidden, away by a modal or a safety zone, muted, a failed renderer) drops a reaction. Not ready (a form being edited or just saved, a menu, a summon, the welcome, a running look, a page action under the dock, an award bubble, a save nod) only waits.
- The bubble: the award bubble, dismissible, no focus taken, shown for `max(6 s, 4 s + 60 ms per character)` with the usual hover and focus pause. An award's own bubble keeps 8 s; the two never show together, and a trajectory bubble holds the award back. Under reduced motion the bubble shows and no look plays. An emoji in a line is drawn but hidden from the screen reader (`aria-hidden`).
- The look is played through the orchestrator with the source `trajectory`.

### Lines

- `mam-lines.ts`: Vietnamese, tớ and bạn, 4 to 6 lines per state and per event, at most 90 characters, no digits, soft endings, an emoji only on the light states and events. Banned words: khỏi bệnh, chẩn đoán, chữa, đừng buồn, bệnh, điều trị, trầm cảm. No claim about how often the user records, no filler reassurance.
- A line never repeats either of the last two shown for its key. The history is kept per account as line numbers by state (`mentalbridge_mam_lines:<account>`), nothing else.

### Storage keys

- `mentalbridge_mam_daily:<account>:<date>`, `mentalbridge_mam_bubbles:<account>:<date>`, `mentalbridge_mam_support:<account>:<date>`, `mentalbridge_mam_journal:<account>` (the last journal day, per device), `mentalbridge_mam_reassessment:<account>`, `mentalbridge_mam_lines:<account>`.
- Every access is in a try/catch with a per-tab memory copy. Shortcut: old date keys are not pruned (a few bytes each); prune them if the key count ever matters.

### Data source

- `GET /api/mam/trajectory?timezone=` (BFF, same authentication and timezone rules as `/api/look-back`). It composes the look-back view without the companion call and returns only `asOfLocalDate`, `days[{localDate, emotionLevel}]`, `narrative`, `band{readable, moderatePlus, transition}` and `partial`. It carries no conversation titles and no text of the user's own, and it reads Care's dashboard, history and progress only.

### QA, rollback and known limits

- QA: `?mamIntent=` is unchanged; `data-mam-intent` on the dock root is the test hook.
- Rollback: removing the `useMamTrajectory` call from the host silences the feature; the dispatchers then send events nobody hears.
- Known limits: "days since the last journal entry" and the previous journal mood are per device; a reassessment is answered only from the plan review; a celebration from a QUIET route waits at most 10 minutes. Fixed in round 2: a first moderate-or-higher screening (nothing to compare) now counts as moderate-or-higher in both the trajectory view and the look-back page model.

## Mục tiêu của Mầm và bảng quyết định hằng ngày (mam-v3)

Mirrors backend ADR 0053 (`mentalbridge-backend/docs/adr/0053-mam-companion-state-and-daily-decisions.md`, decision
`MB-MAM-COMPANION-STATE-001`); the server stores the answers, this section owns the web wording and surfaces.

### Mục tiêu của Mầm

Mầm leads the user through one 14-day chặng around a focus the user picks after the first screening result, asks back the
small promises ("lời hẹn") the user made, and at day 14 asks "Điều đó nhẹ đi chưa?". Objectives, in order:

1. the user understands their own feelings;
2. does small things regularly;
3. reaches real people (a specialist, someone they trust) when needed;
4. needs Mầm less over time.

Mầm never optimises app opens or message counts. It never diagnoses, scores recovery, shames inactivity or changes a plan.
Safety never waits on Mầm: she is hidden on safety surfaces and when the result is SAFETY (`CombinedMeaningCard` and the
initial-check result both call `useMamSuppress('hide')`; an unknown tier hides her too). Every proactive line is fixed
copy; a model call happens only after the user clicks.

### Bảng quyết định hằng ngày

`features/mam/mam-decide.ts` (pure, unit-tested) decides what Mầm does on the first FULL-route visit of a local day. The
guide and the one-time moments keep their higher priority and never pass through it. First match wins.

| #   | Condition                                                       | Mầm does                                        | Line (deterministic)                                                                                                                |
| --- | --------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1   | PERSISTENT_LOW, FIRST_LOW, DIP_AFTER_GOOD                       | comforts (existing reaction)                    | the state's own line                                                                                                                |
| 2   | an OPEN lời hẹn due yesterday or today (and Home is not safety) | asks about it                                   | "Hôm qua mình có hẹn {phrase} nè. Ghé thẻ Hôm nay kể Mầm nghe nhé." / today: "Hôm nay mình hẹn {phrase} nè, 5 phút thôi cũng được." |
| 3   | the 14-day review is due (Care's `plan.focus === 'REVIEW_DUE'`) | points to the look-back                         | "Tròn 14 ngày rồi nè. Mình cùng nhìn lại nhé?"                                                                                      |
| 4   | a screening exists, no focus, not asked in the last 3 days      | invites the focus pick                          | "14 ngày tới bạn muốn điều gì nhẹ đi? Chọn ở thẻ Hôm nay nhé."                                                                      |
| 5   | BOUNCE_BACK, IMPROVING, STEADY_GOOD, WELCOME_BACK, FLAT         | the existing reaction (cheer only if cheerable) | the state's own line                                                                                                                |
| 6   | anything else                                                   | silence                                         | -                                                                                                                                   |

Inputs are levels, enums and dates only: the trajectory state, `mamCheerable`, the companion state (focus, due lời hẹn),
Care's Home step (`journey.stage`, `plan.focus`, `nextAction`). A failed read silences the rows that need it (rows 2 and 4
need the companion state; rows 2 to 4 are silent on a safety Home). The date Mầm last invited the focus pick is kept per
device (`mentalbridge_mam_focus-ask:<account>`).

Needing Mầm less: the daily bubble cap is 1 while the day's state is STEADY_GOOD, else `MAM_BUBBLE_CAP` (3). Comfort
reactions always keep the full allowance (a low mood is never dropped to honour "less Mầm").

### Surfaces

- **Focus goal:** `MamFocusPicker` (radio chips, "Chọn điều này", quiet "Để sau") under the first screening result for the
  SELF_GUIDED and PROFESSIONAL tiers, never on SAFETY or a reassessment; on the Home card as the chip "Mục tiêu 14 ngày:
  {goal}" with "Đổi", or the quiet link "Chọn điều bạn muốn nhẹ đi" once a screening exists.
- **Mầm at the screening:** QUIET on `/initial-check`; the moment `screening-half` (story, no buttons) when PHQ-9 is saved;
  the guide's result sequence plays in place; the PROFESSIONAL tier has no guide, so the moment `result-professional` asks
  with "Tìm chuyên gia phù hợp" (primary, `/specialists`) and "Kể cho Mầm nghe trước". No celebration motion on any result.
  Moments that belong to other pages do not speak on `/initial-check`.
- **Lời hẹn:** up to 3 open at a time (409 `COMMITMENT_LIMIT` → "Bạn đang có 3 lời hẹn rồi, làm xong một cái rồi hẹn thêm
  nhé."). Made from the chat chip (source `CHAT`, ≥3 user messages, once per conversation per day), the Home swap picker
  (`HOME`), "Mai Mầm nhắc mình nhé" after a plan skip (`PLAN_SKIP`, 5 minutes) and the session summary ("Hẹn Mầm nhắc mình
  làm 1 bước", `SESSION`). The Home card asks "Xong rồi / Chưa / Đổi việc nhẹ hơn" with three secondary buttons; "Xong rồi"
  also sends `mam:commitment-done` (ENCOURAGE, never a celebration). `CONNECT_PERSON` offers "Soạn tin cùng Mầm", and
  `/ai-companion?draft=connect` fills the composer once; nothing is ever sent for the user.

## Mầm assist (owner decision 2026-11-30)

Mầm proposes one practical step on four pages. The user presses one confirm button in her bubble, and only then does an existing API write. This refines "never ... changes a plan" (the "Mục tiêu của Mầm" section): Mầm still never changes anything by herself; the user does, with a button, through the page's own call.

Authority: AI companion policy v2 (`ai-companion-policy-v2.md:44-53`: the AI never performs business actions). Mầm assist is **not AI**: it is a page UI with an explicit user confirm, deterministic, on existing endpoints.

- **User-confirmed actions only, through existing APIs.** The bubble proposes; the write (`appointmentBrowserClient.request`, `saveRating`, `changeNativeActionOccurrenceState`) runs only after the user presses the confirm button of that step ("Đặt giúp mình", "Đổi giờ", "Gửi", "Xác nhận"). Opening a page or a resource writes nothing and is never a completion. A booking or change carries an `Idempotency-Key` per confirm (kept for a retry of the same card, new for a new card), re-reads the exact slot (and, for a change, the appointment and its 24 h state) at confirm, and treats `APPOINTMENT_SLOT_UNAVAILABLE` / `APPOINTMENT_SLOT_STALE` as "the slot is gone": it says so and reloads the list. Other errors reuse the appointments page copy.
- **No AI, no journal or chat text, no emotion factors or notes.** There is no model call and no generated phrasing; every line is fixed copy. The only emotion data read is today's check-in level, on `/resources`, to choose a category; factors and the note are never read, and a reason line never names the emotion.
- **Safety surface: no offers.** An offer is published to the dock host (`features/mam/assist/mam-assist.ts`), which shows it only on the same gates as the moments: not hidden, no open modal, no hidden tab, no feature suppression and no safety "hide" zone, and never while the guide, a moment, the menu, a summon or a notice holds the dock. A page hook also refuses to start (and does not read the plan) while a gate is closed.
- **Plus and Premium only.** The check is `planAccessFrom()` (`features/support-plan-access/plan-access.ts`) on `browserServiceCredits` and must return `paid`. A Free user sees a one-line teaser with "Xem gói Plus" (`/subscription`) and nothing else; an unreadable plan (`unavailable`, `expired`, `loading`) offers nothing, never a teaser.
- **Frequency.** At most one offer per page visit. "Để sau", the close button and Esc silence that page's offer for the local day, stored per account in `localStorage` (`mentalbridge_mam_assist-later-<page>:<account>`, with the in-memory fallback of `mam-daily.ts`).
- **Discovery and booking rules.** Slots come from the server discovery (`supportEvaluationId` of the latest evaluation when Care answers, else neutral), never ranked by rating, shown in the server's order, at most three; the explanation copy is the server's. The confirm card shows credits left and reservation capacity, and refuses before the write when none is left. A reschedule shows the old and the new time and, when the session crossed the 24 h line since the offer, shows the late-change warning of the booking dialog and needs a second press. A rating is offered only for a COMPLETED session with no rating (the read answers 404), 1 to 5.
- **Plan.** Only the explicit "đã xong hôm nay" of one open native activity, after "Xác nhận"; a 409 or 412 reloads the day. Skipping or moving an activity is not offered (no endpoint moves one occurrence; support-plan-policy-v3 forbids a silent move).
- **Routes.** `/specialists`, `/appointments`, `/appointments/[id]` and `/support-plan` stay QUIET and `/resources` stays FULL: an assist bubble is an ask bubble, not a celebration, so it is allowed on QUIET routes.
- **Animation (existing looks only):** asking `explaining` + `point`; loading `thinking`; success `happy` + `thumbs_up` (a booking hands over to the `booking-requested` moment, `sit_hug`); error `gentle`; rating sent `gentle` + `nod`. Under reduced motion the bubble is text only (no skeleton, no travel).
- **UI.** The bubble is the guide's ask bubble (`MamGuideBubble`) with a typed body (`MamAssistBody`: chips with a native date input, up to three slot rows, a confirm `<dl>` card, a star radiogroup, a suggested item). Targets are 44 px; focus moves to the first control of each step and Esc is "Để sau"; loading and results are announced in an `aria-live` region.
- **Not offered (no endpoint):** moving one activity to tomorrow, and adding a resource to the plan (only whole-plan propose and activate exist). No mobile change; web first.
- **Rollback:** remove the `use...Assist` call from the four pages; nothing else depends on it, and the host shows nothing when no page publishes an offer.

## Party scene and the reassessment answer (persona day 14, owner 2026-12-02)

**Party.** When the user answers "Sau 14 ngày, điều đó nhẹ đi chưa?" with "Nhẹ hơn" on the chặng look-back (`lookback-answer`, kind `rating`, value `LIGHTER`, no screening band moderate or above), the host plays the exclusive CELEBRATE variation `party` (cinematic, FULL only, gate `festive`, grade `hero`, minAsset v09).

- **Plan decision (like plan decision 8).** The owner relaxes UI-WORKFLOW rule 13 for this one character-layer moment:
  - it answers the user's own self-report, never a clinical result;
  - `/nhin-lai` already holds a no-interrupt zone whenever the fortnight reads harder or a band is moderate or above;
  - safety and reduced motion never show it.
- **Motion** (`features/mam/mam-party.ts`):
  - a crouch, then three arcs across the content area: the first turns over, the third turns back;
  - she grows to 1.92 times over the first leap and shrinks back on the last;
  - each landing has a squash and a pose: `celebrate_hero`, `fist_pump`, then the whole `moonwalk`;
  - then she hops home;
  - she starts and ends exactly at the dock, and the whole scene is 13.85 s;
  - every frame keeps her grown box on screen at 375 px and up, which a unit test checks.
- **Confetti.** The owner's `Confetti.lottie` plays as `public/mam/mam-confetti.json`, over the bright page with no dim or blur layer.
  - `design-source/mam-confetti/bake.mjs` bakes its 51 linear-spin expressions into keyframes, so the app uses lottie-web's light SVG player, which has no expression engine and no `eval`.
  - It plays as 4 full-page bursts (two landings and two over the moonwalk), alternately mirrored.
  - The player and the file load only when a party starts.
  - It stops when she is home: the layer fades in 300 ms, and no burst starts during the fade.
  - The layer is portalled to `body`, at z-index 4990, with no pointer events and `aria-hidden`.
- **Sound** (`mam-party-sound.ts`). Each burst plays a soft pop and a rising run of four bells on a D major pentatonic scale, one step higher each time and panned left and right, through a short dark echo.
  - It is synthesised with Web Audio (no asset); the peak is about -15 dBFS.
  - It fades out in 250 ms when the scene ends or is cut short.
  - It plays only when the scene plays: so not under reduced motion, nor when Mầm is muted, hidden or away.
- **Ending it.** A click, a tap (its `click`) or any key ends it at once.
  - A scroll does not: neither the wheel, nor a touch that starts a scroll, nor a height-only resize.
  - A width change, a hidden tab or a route change still ends it.
- **Her line.** The party starts in the same task as the event, so her `LOOKBACK_LIGHTER` line waits for the stage, which the trajectory's `ready` already requires, and shows once she is home.
- **Gate fix.** `festive` no longer counts the stage's own running cinematic as a reason to cancel it (`!staged || stage.current !== null`). Before this fix, the gate's re-check ended a cinematic CELEBRATE look (the moonwalk, and now the party) on its first frame.

**Reassessment answer (D5).** `ReassessmentReview` dispatches `reassessment-done` once per review, after Care composes the summary, with `mamBandChange(summary)` and the summary id. Mầm therefore answers on the screening result itself, a QUIET route.

- A lower band, with a known calm (always read again for a reassessment), now gets ENCOURAGE (`nod` or `thumbs_up`) with the `REASSESSMENT_LOWER` line.
- It is no longer a CELEBRATE `celebrate_soft`: no celebration plays on a QUIET route, and rule 13 keeps confetti off clinical results.
- The SAME and CARE answers are unchanged.
- The per-summary dedupe keeps a later replacement compare from saying it twice.
