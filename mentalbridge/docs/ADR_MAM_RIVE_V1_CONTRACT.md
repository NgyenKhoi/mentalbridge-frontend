# ADR: Mầm Rive V1 character contract and interaction policy

- Status: **accepted** (PR #233 merged 2026-10-26)
- Decision gate: accepted when the MB-766 PR is approved and merged
- Decision: `MB-MAM-RIVE-001`, contract version `mam-rive-contract-v1`
- Date: 2026-10-27
- Scope: the global Mầm character on USER web surfaces (epic MB-765); mobile
  parity (MB-776) reuses the same contract
- Owning domain: web presentation. Care, Content and Journal/AI keep all
  business authority
- Follow-up implementation: MB-767 to MB-776
- Evidence: [mb-766-mam-rive-contract.md](evidence/mb-766-mam-rive-contract.md)
- Amended by [ADR_MAM_RIVE_V2_CONTRACT.md](ADR_MAM_RIVE_V2_CONTRACT.md) (MB-894): asset `mam-v07.riv`, IDs 24 to 27, the welcome airplane, a 180 KB budget. This document is not edited.

## Context

Mầm v0.3 is a Rive rig generated from `creative/mam-rive/build.mjs` and built
with the Rive CLI. It lives outside both Git repositories. The epic wants one
expressive character across USER pages, with explanations on request and short
celebrations of awards that a service has already verified.

Two contracts already constrain it:

- SupportPlan Companion: policy `support-plan-companion-policy-v1` and ADR 0040
  in the backend repository. They define intents, allowlisted context, a
  7-state UI vocabulary, frequency caps and no-interrupt zones. Both are still
  marked Proposed. This ADR builds on them and does not relax them.
- Rewards: ADR 0036 (resource rewards), 0037 (Bingo) and 0038 (achievements).
  All three are pull-only read models. No service emits an award event, and no
  read model has a "seen" flag.

Owner direction (MB-766 discussion, 2026-10-26):

- Mầm appears mainly when the user calls it. Example: a user is confused by
  SupportPlan, right-clicks a card, and Mầm explains it. Mầm then asks whether
  the user wants a suggestion on what to do first.
- The one automatic appearance is a short "bravo" for a newly earned
  achievement. Mầm then goes back to the dock and a cooldown starts.
- Failure mode to avoid: Mầm shows up too often. Mầm stays quiet unless it is
  needed.

## Decision summary

1. Freeze asset `mam-v06.riv` by SHA-256, and freeze its `MamControls` view
   model exactly as built.
2. The dock uses 20 of the 24 `behaviorState` values (`sleep` was appended in
   v0.4, MB-814; `speaking` in v0.5, MB-815, for the AI voice call only; ten
   idle and touch states in v0.6, MB-818; `point` is played by the dock only for
   the page "where to start" answer, MB-819). `sad` and `rest` are reserved.
3. Only the MB-767 adapter writes to Rive. Features emit typed Mầm events.
   They never touch the runtime or the DOM of other features.
4. Mầm is summon-first. Automatic behaviour is limited to source-verified award
   celebrations, confirmed-save acknowledgements (within the budget below) and
   the one-time tip that teaches the summon gesture (MB-814).
5. Release ships with the free MIT runtime and the CLI-built asset. No paid
   Rive plan is assumed. Production enablement is gated (see "Licensing and
   release gate").

## Frozen asset

| Field                                     | Value                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------- |
| File                                      | `mam-v06.riv`, 145,399 bytes (v0.3 art, `sleep`, `speaking` and the MB-818 idle and touch states) |
| SHA-256                                   | `6abc31b75f180fa58506e2ff1b48f9322818fe72652b20e8df9c03a0992ad644`                                |
| Built by                                  | Rive CLI 1.7.0, `rive <rig> --once` (unsigned, no login)                                          |
| Rebuild                                   | Deterministic: rebuilding on 2026-11-09 gave the same hash, with 0 errors and 0 warnings          |
| Artboard                                  | `companion_main`, 512×512, no artboard fill (transparent)                                         |
| State machine                             | `MamBehaviorController`, layers `Behavior`, `Face`, `Attention`, `Blink`                          |
| View model                                | `MamControls`, instance `Default`                                                                 |
| Scripts / embedded images / fonts / audio | none (0 `Script` elements), so no signing is needed                                               |

Source of truth for the art is the generator in `creative/mam-rive/`:
`build.mjs`, `source/mam_v03_rive_layers.svg` and `rig/rive.yaml`. Hand edits to
`scene.rml` are overwritten by the generator. A changed hash is a new contract
version and needs a new visual QA pass.

MB-767 lands the asset in the web repository:

- `public/mam/mam-v06.riv` holds the file with the hash above. Budget: at most
  160 KB (raised from 100 KB for MB-818; v0.6 is 145,399 bytes, v0.5 was 99,394).
  The runtime and the asset still load lazily and share one load promise.
- `design-source/mam-rive/` holds the generator inputs. Next.js does not serve
  this folder.
- The static fallback is a transparent SVG of the v0.3 `idle` pose, generated
  from the same `build.mjs` art tree. The v0.4 PNG in `creative/mam-companion/`
  is different art and is not used.
- The Rive runtime and its WASM load lazily, and only where Mầm renders: on
  routes where the dock is visible, and inside the AI voice call view while a
  call is in progress (MB-815). They never enter the initial route bundle.

The earlier
`creative/mam-companion/` POC and the inline "Mầm An" SVG loading mascots
(`features/assessment/components/MamAnLoadingState.tsx`) are not part of this
contract and stay unchanged.

## Control contract

| Property             | Type                                                                                                                                                                                                                                                                                  | Rule                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `behaviorState`      | enum `MamBehavior` (24 values, IDs fixed in this order: `idle, curious, listening, thinking, gentle, explaining, light_success, celebrate_soft, celebrate_hero, rest, sad, happy, sleep, speaking, drowsy, wake, giggle, tickled, dangle, nod, stretch, look_around, scratch, point`) | Looping poses blend in 260 ms (`sad` 600 ms). The face layer switches in 0 ms                |
| `attentionDirection` | number −1…1, clamped                                                                                                                                                                                                                                                                  | Moves only the pupils. Measured ±6 artboard px at the extremes                               |
| `celebrationTier`    | enum `none, soft, hero`                                                                                                                                                                                                                                                               | Picks a celebration when `behaviorState` is not itself a one-shot                            |
| `playOnce`           | trigger                                                                                                                                                                                                                                                                               | Required to start any one-shot. Setting a one-shot enum value alone plays nothing (verified) |
| `returnToDock`       | trigger                                                                                                                                                                                                                                                                               | Interrupts and returns to `idle`                                                             |
| `reducedMotion`      | boolean                                                                                                                                                                                                                                                                               | `true` routes to the static `rest` pose and blocks every one-shot                            |
| `isVisible`          | boolean                                                                                                                                                                                                                                                                               | `false` hides the character and its shadow. It takes priority over everything else           |

One-shots last 1.2 s (`light_success`), 0.9 s (`celebrate_soft`) and 1.5 s
(`celebrate_hero`). When one finishes, the asset writes `behaviorState=idle` and
`celebrationTier=none` itself. The CLI data dump shows `idle` at 1.3 s, 1.0 s and
1.6 s respectively. The adapter must read those values back. It must not assume
its last write is still current.

The `Blink` layer (v0.6) blinks the eyes for 0.2 s while `behaviorState` is `idle`
(visible, not reduced), then waits a random 3, 4, 5 or 6 s (state-machine
`random`) before the next blink. The host does nothing for it. The asset writes
`behaviorState=idle` when any one-shot ends, as for the three above.

Only `dangle` is a new looping state (host-set for a whole drag). The nine other
v0.6 states are one-shots started with `behaviorState` plus `playOnce` (tier
`none`); none has a route to another one-shot, so a host cuts a running one with
`returnToDock` before it starts the next (the adapter does this two frames
apart). `reducedMotion` and `isVisible` block them like the others.

| New state     | ID  | Class    | Length | Pose (within the v0.3 sheet)                                                   |
| ------------- | --- | -------- | ------ | ------------------------------------------------------------------------------ |
| `drowsy`      | 14  | one-shot | 2.5 s  | Upright yawn, arms up, lids droop, ends on the `sleep` face                    |
| `wake`        | 15  | one-shot | 1.2 s  | Blanket off, rubs both eyes, big stretch, eyes open                            |
| `giggle`      | 16  | one-shot | 0.8 s  | Short wiggle, happy eyes, open mouth                                           |
| `tickled`     | 17  | one-shot | 1.6 s  | Bigger wiggle, flapping arms, wide laugh                                       |
| `dangle`      | 18  | loop     | 0.8 s  | Lifted, arms out and up, feet kicking, wide eyes                               |
| `nod`         | 19  | one-shot | 0.7 s  | Two quick bows with happy eyes. No sparkle, no arms                            |
| `stretch`     | 20  | one-shot | 1.8 s  | Arms wide, eyes squeezed, small shake-off                                      |
| `look_around` | 21  | one-shot | 2.2 s  | Eyes and head sweep left, then right, then back                                |
| `scratch`     | 22  | one-shot | 1.6 s  | Right hand scratches the head, puzzled brows                                   |
| `point`       | 23  | one-shot | 1.6 s  | Right arm points sideways with small taps. Page "where to start" only (MB-819) |

### V1 behaviour vocabulary

| `behaviorState`                     | V1 meaning (a UI event, never the user's mood)                                                              | Set by                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `idle`                              | Available in the dock                                                                                       | default, `returnToDock`                                                       |
| `curious`                           | User summoned Mầm on a target; the starter menu is open                                                     | summon                                                                        |
| `thinking`                          | An explicit request is pending                                                                              | request started                                                               |
| `explaining`                        | An explanation bubble is shown                                                                              | request succeeded                                                             |
| `listening`                         | Mầm offered an optional next step and waits for the user's choice                                           | offer shown                                                                   |
| `gentle`                            | Sensitive or failed-request context: calm template text                                                     | request failed, sensitive review surface; voice call `comfort` reply (MB-820) |
| `happy`                             | A verified-award bubble is open                                                                             | celebration bubble                                                            |
| `sleep`                             | Host-set only after 60 s idle and the `drowsy` yawn, never in reduced motion, never reflects user data      | idle timer                                                                    |
| `drowsy`, `wake`                    | One-shots of the sleep sequence: the upright yawn before lying down; the wake-up on a click                 | travel controller (MB-818)                                                    |
| `giggle`, `tickled`                 | One-shots: reactions to the user's own pokes on the awake dock                                              | dock click (MB-818)                                                           |
| `dangle`                            | Loop: held by the pointer for the whole drag                                                                | travel controller (MB-818)                                                    |
| `stretch`, `look_around`, `scratch` | One-shots: rare idle life while docked and calm                                                             | idle timer (MB-818)                                                           |
| `nod`                               | One-shot: a confirmed SupportPlan save. Same for every content, never a celebration                         | confirmed save (MB-818)                                                       |
| `point`                             | One-shot: Mầm perched on the card a page "where to start" answer names, once per answer (MB-819)            | page answer climb                                                             |
| `speaking`                          | Mầm's voice-call reply audio is playing (agent state `speaking`). Voice call only. Never reflects user data | AI voice call dialog (never the dock)                                         |
| `light_success`                     | One-shot: a confirmed save or a Content-verified Bingo item                                                 | confirmed source event                                                        |
| `celebrate_soft`                    | One-shot: a verified achievement (not the day's hero)                                                       | celebration scheduler                                                         |
| `celebrate_hero`                    | One-shot: the first verified achievement of the day                                                         | celebration scheduler                                                         |
| `sad`                               | **Reserved; not used in V1.** It must never mirror the user's emotion, journal or assessment                | none                                                                          |
| `rest`                              | **Reserved for the asset's reduced-motion pose.** Hosts do not set it                                       | asset                                                                         |

The AI voice call sets only `idle` (preparing, the user's turn, waiting,
reconnecting, ending), `thinking`, `speaking` and, for a comforting reply,
`gentle` (MB-820, below); under reduced motion the asset shows `rest`. The call
never sets any other value, and the dock never sets `speaking`. The `speaking`
mouth cycles on a fixed timeline: it is not synchronised to the audio.

Voice expression (MB-820). The admitted voice Agent may publish the LiveKit
participant attribute `mb.mam.expression` with exactly `neutral` or `comfort`.
The web call maps it while the call is `speaking`: `comfort` to `gentle`,
`neutral`, empty, missing or any other value (including `warm` and `encourage`)
to `speaking`. Rules:

- The attribute is read only from the exact admitted Agent participant, from the
  same attribute snapshot as `lk.agent.state`, including an expression-only
  change. `comfort` counts only while the fresh `lk.agent.state` is
  `speaking`; an expression-only change never renews state freshness.
- The web resets the expression to neutral itself on leaving `speaking`, Agent
  disconnect, room reconnect or disconnect, the 30 s freshness timeout, dialog
  close and a new session. The Agent's clear write is best effort and cannot be
  sent after a reconnect or disconnect, so the web never waits for it.
- The tag is decorative: only the Rive pose changes. It is never announced, never
  changes the status text, halo, ring or mute badge, and never reflects mood,
  risk or journal content. Under reduced motion the static pose stays.
- `warm` (`happy`) and `encourage` (`explaining`) are a named follow-up. They
  stay unpublished and unmapped until a Care-owned trusted safety source exists;
  no keyword detector may stand in for it (owner decision, 2026-11-09).

SupportPlan Companion states map onto this vocabulary as follows:

| ADR 0040 state      | Mầm state                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| `idle`              | `idle`                                                                                         |
| `greeting`          | none in V1: Mầm does no route-entry greeting (the policy allows at most one, so zero complies) |
| `thinking`          | `thinking`                                                                                     |
| `encouraging`       | `explaining`                                                                                   |
| `celebrating-light` | `light_success`                                                                                |
| `calm-empathetic`   | `gentle`                                                                                       |
| `waiting`           | `listening`                                                                                    |

`listening` and `explaining` occur only inside a flow the user summoned. Mầm
never enters them on its own, for example while the user reviews Plan or Adjust
choices.

### Arbitration

When inputs conflict, the first matching rule wins:

1. `isVisible=false`, meaning the user hid Mầm, the route is excluded, or the
   host is unmounting.
2. `reducedMotion=true`. The cause is the OS `prefers-reduced-motion` setting
   or the user's Mầm motion preference. The adapter sets only this boolean. The
   asset then shows `rest` by itself, and the host keeps showing bubble text.
3. A suppression zone is active (see "No-interrupt zones"). Mầm stays static in
   the dock and accepts no automatic event. Entering a zone takes effect at
   once:
   - a running one-shot stops with `returnToDock`;
   - an automatic bubble closes and host motion stops;
   - focus does not move and nothing is announced.

   A request still pending during suppression keeps its result silently. The
   result shows only if the user opens the dock after the zone ends. A
   celebration that was interrupted goes back to the queue (see "Celebration
   policy and budget").

4. An explicit user summon or request, including its pending, answer, offer and
   failure states.
5. A running one-shot. It completes, unless rule 1, 2, 3 or 4 interrupts it
   with `returnToDock`.
6. A queued celebration, released only by the budget.
7. `idle`.

One approved one-shot may play while the answer bubble is open (MB-819): `point`,
once per page "where to start" answer, after Mầm has perched on the resolved card
(see "User-initiated travel"). It is not a loop, mood or risk signal. It stops with
`returnToDock` when the answer closes, the card is lost, the route changes, a
no-interrupt zone opens, reduced motion turns on or the renderer fails (a perched
Mầm never yields to page actions), and an older climb never plays it on a later answer. Idle, poke,
gaze and every other one-shot stay blocked while an answer bubble is open.

Gaze (`attentionDirection`): an active anchor wins and the eyes point to it.
Otherwise (MB-818) a mouse or pen within about 320 px of the dock eases the eyes
sideways (horizontal only, clamped −1…1, 160 px to one side is full). The host
writes at most once per animation frame, from one passive `pointermove` listener
that exists only while the dock is eligible, and the eyes return to 0 after 2 s
without pointer movement. There is no gaze tracking during a summon, a perch, a
drag or throw, a no-interrupt zone, with the menu, a notice or an answer bubble
open, while muted, asleep, dizzy or in reduced motion, nor for touch pointers or
while a text field has focus. Eligible means the same conditions as the idle
actions below.

## Ownership

| Part                                                | Owner                                                                                 | Rule                                                                                                                  |
| --------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Asset and generator                                 | creative source plus MB-767 commit                                                    | Change only through `build.mjs` and a new hash                                                                        |
| Runtime adapter (`MamControls`)                     | MB-767                                                                                | The only code that loads the runtime or writes view-model properties                                                  |
| Global host: one dock, anchored bubble, preferences | MB-768                                                                                | Exactly one character instance per tab. Survives client route changes                                                 |
| Target registry and context                         | MB-769                                                                                | Targets register a typed descriptor: surface, allowed intents, and context IDs taken from props. No DOM text scraping |
| Feature integrations                                | MB-770 Resources, MB-771 Emotion/Journal, MB-772 SupportPlan, MB-774 rewards          | Emit Mầm events only                                                                                                  |
| Celebration scheduler and budget                    | MB-773                                                                                | The only producer of `celebrate_*`                                                                                    |
| Gate, flag, rollout                                 | MB-775                                                                                | Always on                                                                                                             |
| Explanations and suggestions                        | Care, through the existing companion endpoint (ADR 0040); Journal/AI only behind Care | Mầm displays the text. It never changes plan, journal, reward, consent, booking or payment state                      |

## Event taxonomy

| Event                                      | Producer                                                                                 | Payload                                                              | Effect                                                                                         |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `mam.summon`                               | registered target via context menu, keyboard, long-press or a drop of Mầm on it (MB-819) | `targetId`, `surface`, intents                                       | Mầm moves to the anchor, `curious`, starter menu                                               |
| `mam.request.started`                      | starter chosen                                                                           | `intent`, context IDs                                                | `thinking`, polite status                                                                      |
| `mam.request.succeeded`                    | Care response                                                                            | text, optional next-step offer                                       | `explaining`. If an offer exists, then `listening` after the text                              |
| `mam.request.failed`                       | timeout, quota, policy or network failure                                                | reason code                                                          | `gentle` plus approved template copy, never an invented answer                                 |
| `mam.offer.accepted`                       | user                                                                                     | target surface                                                       | Shows the next step (see "Explanation sources in V1"). Mầm suggests only after the user agrees |
| `mam.dismiss`                              | Esc, close, outside click, route change                                                  | —                                                                    | `returnToDock`. Focus returns to the target                                                    |
| `mam.save.confirmed`                       | feature, after the authoritative response                                                | source reference                                                     | SupportPlan: `nod` in place (MB-818), no bubble. Other sources keep `light_success`            |
| `mam.award.verified`                       | MB-774 reward watcher                                                                    | presentation key (see "Award keys"), kind, `unlockedAt`/`verifiedAt` | Enqueue in the celebration scheduler                                                           |
| `mam.suppress.enter` / `mam.suppress.exit` | sensitive surfaces                                                                       | zone                                                                 | Start or end suppression                                                                       |
| `mam.pref.changed`                         | user                                                                                     | `hidden`, `muted`, `motion`                                          | Apply immediately                                                                              |

### Explanation sources in V1

The only implemented model-backed path is Care's
`POST /api/v2/support-plans/{supportPlanId}/actions/{actionId}/companion-explanation`
(`care-service-v1.yaml:1672`). It serves intent `EXPLAIN_ACTION` only, for
surfaces `TODAY` and `PLAN`, and returns a deterministic template when the
provider is unavailable. Policy v1 states that additive intent or context
changes require a v2. V1 therefore uses these sources:

| Starter (Vietnamese label)                      | Where                                                                          | Source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| "Mầm giải thích" on a plan action               | SupportPlan Today and Plan action cards                                        | Care endpoint above (`EXPLAIN_ACTION`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| "Mầm giải thích" on any other registered target | SupportPlan Progress/Adjust sections, dashboard cards, reviewed Resource cards | Reviewed deterministic copy that the target's descriptor declares per component type. No model call                                                                                                                                                                                                                                                                                                                                                                                                          |
| "Nên bắt đầu từ đâu?"                           | SupportPlan, after any explanation, or from the dock                           | The Today focus that `selectTodayFocus` (`features/support-plan/workspace/workspace-model.ts:126`) already derives from Care's plan and occurrences: resume, review due, or the earliest open occurrence. Template text plus a `NAVIGATE` focus or link to that card. No model call and no new ranking. From the dock on `/dashboard` and `/support-plan` the rule, copy and `focusKind` are unchanged; MB-819 only adds the climb onto the resolved card when it is on screen (see "User-initiated travel") |

Generated phrasing for `SUGGEST_NEXT_STEP`, `EXPLAIN_FOCUS`,
`EXPLAIN_REVIEW_OPTION` or `SUMMARIZE_PROGRESS` needs Care backend and policy
work in MB-772 first. Model-backed explanations outside SupportPlan need their
owner's intent and context contract. The web BFF currently accepts only
`EXPLAIN_ACTION` (`lib/care/support-plan-action-validation.ts:140`). Unknown
intent or context fails closed.

## Interaction policy

### Summon (the primary path)

- Right-click on a registered target opens the Mầm starter menu. The native
  browser menu stays in these cases:
  - everywhere else on the page;
  - on links, inputs and editable text;
  - when the user has a text selection inside the target.
- Keyboard: on a focused target, press the `ContextMenu` key or `Shift+F10`.
- Touch: long-press of 500 ms on a target, built from pointer events, because
  iOS fires no `contextmenu` event. Moving more than 10 px or starting a text
  selection cancels the press. The dock button remains the touch path that
  always works.
- Drop (MB-819): releasing a dragged Mầm over a registered element target is one
  more pointer route into the same starter menu, with that element as the target
  and the release point as the anchor. It is not an immediate answer request: the
  user still chooses a starter, and the climb, bubble, answer source, focus
  restoration and repeat-summon rules are the ones above. Native controls (links,
  inputs, editable text) under the pointer and a text selection inside the
  target never accept a drop, exactly as for right-click. The keyboard and
  screen-reader paths do not change (the drag has no keyboard equivalent).
- The dock button also offers "Hỏi Mầm về trang này" for the current surface.
- The menu lists only approved starters, for example "Mầm giải thích" and
  "Nên bắt đầu từ đâu?". Each is a button with an accessible name.
- Hover and focus alone never call a model, move focus or announce anything
  (same as policy v1).
- One bubble at a time. While a request is pending, a repeated summon shares
  the pending state.

### User-initiated travel (MB-814)

The dock is Mầm's home, not its only place. These user actions move the one
character away from it, and nothing else does:

- **Summon climb.** An element-target summon makes Mầm leave the dock, climb up
  from behind the summoned card's top edge and answer beside its head. The
  character layer is clipped at the card's top edge (the card's `z-index` is
  never raised) and at the bottom of the sticky app header, so Mầm never draws
  over the header. The page first scrolls the smallest amount that leaves
  `0.64·S + 16 px` above the card's top edge; focus never moves. While perched,
  Mầm follows the card on scroll and resize. If the card unmounts, goes
  offscreen or its top edge rises above that room, the bubble closes and Mầm
  returns home without the thanks beat. A page-level target (no element) keeps
  the dock bubble, except for the pointing answer below.
- **Drag and throw.** On the docked character, a pointer drag of 6 px or more
  (mouse, pen or touch) carries Mầm. Released over a registered target it is a
  drop (below); released anywhere else it tosses Mầm upward with damping, it
  bounces and hops back to the dock. A press under 6 px is a tap. This is play:
  there is no keyboard equivalent, and it is unavailable while perched, away,
  suppressed, dizzy, with the answer bubble open, before the renderer is ready or
  in reduced motion. Mầm travels above page content but below toasts and the
  crisis widget.
- **Drop on a card (MB-819).** While Mầm is carried, the host hit-tests the
  latest pointer position (client coordinates, at most once per frame, and again
  when the page scrolls) through the dock, which holds the pointer capture. Only
  a registered element target matches: never the dock or its bubbles, the
  page-level targets, a hidden or unmounted card, or a native control. The
  matching card carries one temporary marker, `data-mam-drop`, separate from
  `data-mam-active`. It draws a 3 px dashed outline in solid `--teal` (no alpha, at
  least 3:1 on the card surfaces) offset 1 px, so it stays inside a 4 px gutter:
  no layout, no animation, a visual cue only with no accessible name or role. It follows the
  pointer from card to card and is removed on leaving the card, on release, on
  pointer cancel, on Escape, when a gate falls (route change, modal, a
  no-interrupt zone, reduced motion, hide, dizzy, a renderer failure) and when the
  host unmounts. The release is hit-tested again, so a stale ring never decides.
  Over a card the drag ends without a throw: the ring goes, Mầm drops out of
  sight where it was let go and then climbs the card like a summon, and the same
  starter menu opens beside it. When that menu closes, focus returns to the dock
  (a right-click returns it to the control it came from). The click that ends a
  drag is swallowed. Pointer
  cancel and Escape keep today's behaviour (throw, or snap home) and never
  summon: a release that still arrives after Escape or a fallen gate (the pointer
  stays captured) summons nothing and moves no ring.
- **Point to the card (MB-819).** The page-level "Nên bắt đầu từ đâu?" on
  `/dashboard` and `/support-plan` keeps its rule, its reviewed text, its
  `focusKind` and its "go to the card" action. When its answer arrives with a
  `focusKind`, the host resolves that registered element. If it is mounted,
  painted, its top edge is on screen below the sticky header (the usual small
  clearance scroll is allowed) and the bubble fits beside Mầm (a screen too
  narrow for that would put it above, over Mầm's head), Mầm climbs onto it exactly as for a summon, the
  same answer bubble opens beside Mầm and `point` plays once, after Mầm has
  perched. Mầm perches at the right end of the card's top edge, or, when text or
  a control is drawn where its head would rise, at the nearest spot to the left
  that is clear (the bubble keeps its room beside it). While Mầm travels, focus
  waits on the dock; once perched it is on the bubble's action, but only while
  focus is still Mầm's (nothing, the dock or a Mầm bubble): a user who moved to a
  page control keeps it, and a later Escape does not pull it back to the dock. The summon stays the page's (the answer is not the card's
  `EXPLAIN`); the card only wears `data-mam-active`. If the card is not
  mounted or not on screen, the answer has no `focusKind`, the request failed,
  the renderer is not ready, or reduced motion or a no-interrupt zone applies,
  the answer shows at the dock as before: no climb, no `point`, no scroll.
  The same applies when that eligibility falls after the answer came (reduced
  motion in the OS or in Mầm, a no-interrupt zone, a failing renderer), during or
  after the climb: the answer, intent and action stay, the card lead is retired
  for good and the bubble sits at the dock; turning motion back on never climbs
  for that answer. Choosing another starter from the card's bubble sends Mầm home and answers at
  the dock. The card leaving the page, scrolling out of reach, Escape or a close
  ends the answer and cancels `point`. There is no check-in branch.

Gaze is unchanged: the drag tilt is physics, not gaze, and `attentionDirection`
still points at the active anchor. A route change, a modal, suppression or
reduced motion snaps a travelling Mầm home with no animation; Escape does the
same during a throw or hop, and retreats a perched Mầm normally. The no-interrupt
zones below are unchanged.

### One-time tip (MB-814)

The tip is the second automatic appearance, once per device
(`mentalbridge_mam_tip_seen`, localStorage). It shows 1.4 s after load when
Mầm is shown and not away or suppressed, "Mầm tự lên tiếng" is on and the page
has at least one registered element target. Mầm hops once (no hop in reduced
motion) and says how to summon on a card: right-click on a fine pointer,
long-press on a coarse pointer. The tip never takes focus, and it is marked
seen when shown. The dock menu lead repeats the same guidance permanently, so
the path survives a skipped tip.

Mầm's per-card button stays in the DOM with its name and action, but is
visually hidden until `:focus-visible`; the dock button remains the touch path
that always works.

### Idle life and touch (MB-818)

All of this is Rive motion plus transform and opacity in the host; no layout
property animates. It runs only while Mầm is docked, visible, the renderer is
ready and nothing blocks it: reduced motion (OS or the Mầm motion preference), a
no-interrupt zone or hidden dock, a failed renderer, the answer bubble, a
celebration or save nod, and a summon, throw or drag. The autonomous parts (gaze,
idle actions) also need "Mầm tự lên tiếng" on, Mầm awake, the menu and notices
closed and nothing playing. Any of these turning true drops what is pending; a
pending timer is never queued to fire later.

- **Blink** is in the asset (see "Control contract").
- **Idle actions.** One of `stretch`, `look_around`, `scratch` (never the same
  twice in a row) at a random 25–45 s interval, at most 2 per rolling minute,
  never while a text field has focus. A skipped slot is not made up later.
- **Poke.** A pointer click or tap on the awake dock plays `giggle`. Only the
  first click of a 1.5 s window toggles the menu as before; further clicks in the
  window are pokes only (`giggle` again), and the third plays `tickled` once and
  starts a 10 s cool-down, in which clicks play nothing (the menu toggles once per
  window as usual). The menu may be open for a giggle; the answer bubble never is.
  A keyboard or screen-reader activation (no pointer) just toggles the menu, and
  where Mầm cannot react (reduced motion and the gates above) every click toggles.
  A click on a sleeping Mầm only wakes it.
- **Drag and throw.** The looping `dangle` is held for the whole drag. A fast
  throw (pointer 1,400 px/s or more) bounces and lands with a bigger squash and a
  short shake-off. Nothing here ever uses the dizzy look.
- **Acknowledgement.** The SupportPlan confirmed-save event plays `nod` (about
  0.7 s) in place of `light_success`, for every content, under the same gates as
  before. The emotion check-in save still has no Mầm reaction, and `light_success`
  stays for the other sources.

### Sleep and dizzy (MB-814)

- **Sleep** is a quiet exit, not an appearance. After 60 s without input, a
  docked, visible, unsuppressed Mầm with nothing open plays the upright
  `drowsy` yawn (2.5 s; any input during it keeps Mầm awake), then lies down;
  the host sets the looping `sleep` state as the lie-down starts, which draws the
  closed eyes, breathing and blanket, and floats "z z Z". It never sleeps in
  reduced motion. Only an interaction with Mầm (tap, drag, summon, a
  celebration) wakes it; other page input does not. A tap plays `wake` (1.2 s)
  in place of the old `curious` step; the hop, squash and `happy` beat stay.
- **Dizzy** means only that Mầm itself is broken: a load error, a contract
  mismatch or a lost canvas context. It lasts until the page reloads, is drawn
  by the host (swirl eyes and orbiting stars, static in reduced motion) and
  disables climbing, dragging, sleeping and celebrating. A tap or a summon opens
  a short dock bubble saying Mầm cannot help right now, with "Đã hiểu" and
  "Ẩn Mầm". Dizzy never reflects user data, mood or a failed explanation
  request. A device without canvas or WebAssembly is unsupported, not dizzy.

### No-interrupt zones

In these zones Mầm never auto-appears, never celebrates, never announces
anything and never moves focus. It stays as a static dock or is hidden:

- Journal or other long-form writing;
- assessment or reassessment questions, initial check, emotion check-in entry;
- consent, privacy, payment, checkout, service credits, booking and
  plan-mutation confirmation;
- any open modal or `dialog` (`[aria-modal="true"]`, `dialog[open]`), and
  validation recovery or unsaved forms;
- crisis and safety support, including while `CrisisSupportWidget` is open;
- an assistive-technology focus sequence inside a primary action;
- a hidden document (`document.visibilityState !== 'visible'`).

Since MB-771 the dock is hidden, not static, while a modal or `dialog` is open
(including `CrisisSupportWidget` and every Journal authoring, view and delete
dialog) and while a feature reports a safety zone (`useMamSuppress(true,
'hide')`, used by the SupportPlan safety state). It returns with its normal
entrance when the zone ends. Unsaved forms, emotion check-in entry and a hidden
document keep the static, inert dock.

### Surface matrix

| Surface                                                                                                                                                                                                                        | Dock                         | Summon                                                                                                                                                                                                           | Automatic                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/dashboard` (outside the emotion check-in entry)                                                                                                                                                                              | yes                          | registered cards, deterministic copy, also by dropping Mầm on a card (MB-819); saved emotion check-in card button (MB-771, same copy for every emotion); page start answer points at the next-step card (MB-819) | celebrations within budget; none on emotion check-in save                                                                                                  |
| `/support-plan` (Today, Plan, Progress, Adjust)                                                                                                                                                                                | yes                          | registered targets, per "Explanation sources in V1", also by drop (MB-819); page start answer points at the mounted Today focus card (MB-819)                                                                    | confirmed-save `nod` only (MB-818). No award celebrations under policy v1                                                                                  |
| `/resources`, `/resources/[resourceId]`                                                                                                                                                                                        | yes                          | reviewed Resource cards (MB-770), deterministic copy                                                                                                                                                             | Bingo `light_success`; celebrations within budget                                                                                                          |
| `/achievements`                                                                                                                                                                                                                | yes                          | none in V1                                                                                                                                                                                                       | celebrations within budget                                                                                                                                 |
| `/support-guides`, `/support-guides/[supportGuideId]`                                                                                                                                                                          | yes                          | none in V1                                                                                                                                                                                                       | none                                                                                                                                                       |
| `/journal` list view                                                                                                                                                                                                           | static dock                  | none (MB-771)                                                                                                                                                                                                    | none; no save reaction (MB-771)                                                                                                                            |
| Journal authoring, `/assessment/*`, `/assessments`, `/initial-check`, `/safety-directory`, `/subscription`, checkout, appointment booking, `/messages`, community routes, `/ai-companion`, admin, specialist, anonymous routes | hidden (`isVisible=false`)   | none                                                                                                                                                                                                             | none                                                                                                                                                       |
| AI voice call dialog (opened from `/ai-companion`; only when Mầm is not hidden)                                                                                                                                                | none (the dock stays hidden) | none                                                                                                                                                                                                             | none. The character is driven only by call state: `idle`, `thinking`, `speaking` (`gentle` for a `comfort` reply, MB-820), and `rest` under reduced motion |

`/ai-companion` keeps a hidden dock, no summon and no automatic appearance. Its
text chat has no character. The AI voice call uses Mầm as its face instead of
adding a second character (MB-815).

Since MB-772 the global dock shows on exact `/support-plan` and the page drops
the legacy SupportPlan Companion (aside, contextual entries and guided panel),
so the page never shows two companions (owner decision, 2026-10-27, MB-768).
MB-771 removed the legacy aside and guided panel (owner decision, 2026-10-29).
`MAM_WEB_ENABLED` no longer exists: the `(dashboard)` and `resources` layouts
always mount `MamDockSlot` and the page always passes `mamEnabled` to the
workspace (owner decision 2026-11-23: always on; rollback = revert). The host shows
the dock only on the routes in `features/mam/mam-routes.ts`; any other route
hides it.

SupportPlan stays under policy v1. Policy v1 requires a v2 for any additive
automatic trigger (`support-plan-companion-policy-v1.md:253`), and an award
celebration on SupportPlan would be one. This ADR therefore adds none there.
Queued celebrations wait while the user is on `/support-plan` and play on the
next eligible route. Policy v1's per-surface, per-visit and dismissal rules
(policy lines 126–146) remain the floor on SupportPlan. The global budget below
is added on top of them and replaces none of them. Award celebrations on
SupportPlan need an approved policy v2 first.

## Celebration policy and budget

Sources. Only these trigger a celebration. Each is newly observed by a client
read of the owner's read model:

| Source                                   | Eligible                                                                                                                                         | Presentation                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Achievement (`GET /api/v1/achievements`) | `status=EARNED` with a non-null `unlockedAt`                                                                                                     | `celebrate_hero` or `celebrate_soft`, plus a `happy` bubble that names the achievement title |
| Bingo item                               | `evidence=CONTENT_VERIFIED`                                                                                                                      | `light_success` in the dock, no bubble                                                       |
| Never celebrated                         | `SELF_CONFIRMED` Bingo, `GRANDFATHERED`, `DEFERRED`, `SOURCE_UNAVAILABLE`, resource XP grants and levels, streaks, any value Mầm computes itself | —                                                                                            |

### Award keys

Each award gets a presentation key built only from existing source fields. The
same key is used in events, in the queue and in the watermark. No backend award
ID or second ledger is introduced.

| Source      | Key                                                                     |
| ----------- | ----------------------------------------------------------------------- |
| Achievement | `achievement:{definitionId}:{unlockedAt}`                               |
| Bingo item  | `bingo:{weekStart}:{timeZone}:{position}:{resourceId}:{contentVersion}` |

If an award is corrected away and later earned again with a new `unlockedAt`,
it gets a new key and is eligible again. If it comes back with the same
`unlockedAt`, it was already seen and stays silent. A Bingo item keeps its board
scope, so a new week never inherits the previous week's seen items.

### Observation, seeding and reconciliation

The watermark of seen keys is presentation state only, not a reward ledger.

- **Storage.** The watermark, budget counters and queue share one `localStorage`
  record per device, keyed by the signed-in user ID. Two users on one device
  never share it. "Day" is the device's local calendar day.
- **Reservation.** Before any automatic award playback, the scheduler takes an
  exclusive per-user lock with `navigator.locks.request`. Under that lock it
  re-reads the record, checks the budget, writes the reservation and marks the
  keys as seen. Only then does it play. `storage` events only refresh other
  tabs' views; they never grant a slot. If the Web Locks API or storage is
  unavailable, no award plays automatically.
- **Per-source baseline.**
  - Achievements: each `sources[].domain` is seeded silently the first time it
    reads `availability=AVAILABLE`. The keys of that domain's currently
    `EARNED` items go into the watermark without playing. A domain that reads
    `UNAVAILABLE` or `DEFERRED`, or a read that fails, never sets a baseline.
  - Bingo: each board (`weekStart` + `timeZone`) is seeded silently on its first
    successful read.
  - Cut-off: an award is eligible only if its `unlockedAt` or `verifiedAt` is
    within the last 24 h at the time of observation. A late baseline therefore
    still cannot replay history.
- **Reads.** MB-774 reads the owner's read models once when a dock route mounts
  and again when the window regains focus. Reads are spaced at least 5 minutes
  apart, and there is no background polling. A read that a feature page already
  made (for example `/achievements`) may be reused.
- **Reconciliation.** Every successful owner read reconciles the queue. An entry
  whose key is no longer present and eligible is removed, and so are all entries
  while `visibilityState` is not visible. A queued entry plays only if the most
  recent successful read is at most 5 minutes old and still lists it as
  eligible. Otherwise it waits for the next read under the same cadence. If
  verification is unavailable, the entry is dropped. The queue is never
  evidence of an award.
- Another device may celebrate the same award once. That is accepted, because
  the award itself lives in Content.

Budget, per device and local day:

- At most **1 automatic appearance per 30 minutes** and **3 per day**. Every
  automatic award appearance counts, including a bubble-free Bingo
  `light_success`. The slot is consumed at reservation, and the 30-minute window
  runs from the reservation time.
- At most **1 `celebrate_hero` per day**. Later achievements that day use
  `celebrate_soft`. The tier is decided when the appearance plays, not when the
  award is queued.
- Awards observed in the same read, or within 10 s of each other, are
  coalesced into one appearance. Example: three achievements together give one
  hero for the first, and the bubble reads "… và 2 thành tựu khác".
- The bubble closes on dismiss, or after 8 s without hover or focus. Hover or
  focus pauses the timer, and leaving restarts the full 8 s. Mầm then returns
  to the dock.
- While suppressed, hidden, muted or in reduced motion, nothing plays. While
  suppressed, the entry waits in the queue until the zone ends, under the
  reconciliation rules above. An interrupted appearance returns its slot to
  the budget. Queued entries are dropped at the end of the session or after
  24 h. The award stays visible in its own gallery, so nothing is lost.
- In reduced motion there is no automatic appearance and no one-shot. A pending
  award's bubble text shows when the user opens the dock.
- Copy never mentions streak continuation, XP, scores, recovery or obligation.
  It contains no "come back tomorrow" pressure.

Explicit summons have no Mầm-side cap. Server quota and rate policy still apply.
Confirmed-save feedback (the SupportPlan `nod`, a Bingo `light_success`) is direct
feedback to the user's own action. It does not use the budget but obeys hidden,
muted, motion and suppression. Idle actions, pokes and the drag pose are not
celebrations and do not use it either.

## User controls

| Control        | Effect                                                                                | Persistence                                                                                                        |
| -------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Hide Mầm       | `isVisible=false`, no automatic events. Summon is off until shown again               | Per device. MB-768 chooses the storage key, following the existing `mentalbridge_support_plan_companion_*` pattern |
| Mute           | No automatic appearances and no live-region announcements. Requested text still shows | Session (policy v1). Cross-session needs the preference contract MB-653 names                                      |
| Animations off | `reducedMotion=true`. The OS `prefers-reduced-motion` setting forces it on            | Per device                                                                                                         |
| Tip seen       | The one-time tip (MB-814) never shows again                                           | Per device                                                                                                         |

MB-768 stores them as `mentalbridge_mam_hidden` (localStorage),
`mentalbridge_mam_session_muted` (sessionStorage) and `mentalbridge_mam_motion`
(localStorage). The tip uses `mentalbridge_mam_tip_seen` (localStorage). A hidden Mầm leaves a 44 px "Hiện Mầm" handle in the dock
corner.

Controls are reachable from the dock by keyboard. Hiding Mầm never hides
authoritative plan, safety, save, validation or error feedback.

## Visual and layout rules

- Render sizes are 72 px for the mobile dock, 96 px for the desktop dock and
  the anchored bubble character, and 240 px for the transient hero overlay. At
  72 and 96 px the expressions are subtle by design, so the meaning always
  comes from the bubble text.
- The canvas stays transparent and the host provides no background. The
  palette is fixed by the asset. The hood fill `#5E877F` measures 3.41–4.00:1
  on the light `--bg`, `--surface` and `--surface-soft` tokens, and 3.72–4.59:1
  on the dark `--color-app-bg`, `--color-surface` and `--color-surface-soft`
  tokens. That meets the 3:1 non-text contrast minimum.
- Layering:
  - Mầm sits below toasts (`z-index` 100200) and below `CrisisSupportWidget`
    (120000).
  - It never covers the crisis widget, primary actions, sticky composers or a
    focused element. While Mầm is dragged or thrown the dock layer rises to
    `z-index` 5000, still below toasts and the crisis widget.
  - Native modal dialogs render in the top layer above it.
  - The desktop dock sits bottom-left, because the crisis widget sits
    bottom-right. Below 900 px the 72 px dock also sits bottom-left, 16 px
    from the edges like the crisis button, and the shell adds bottom space so
    the last row of a page scrolls clear of it (MB-768).
- Host motion (dock travel and bubble) uses the product tokens `--motion-base`
  and `--motion-medium` with `--ease-standard`. The hero's off-dock flight
  (about 1.4 s in the art spec) is a host transform. It is skipped in reduced
  motion.
- Bubble copy is Vietnamese, short, non-clinical, and it labels generated
  phrasing as Mầm's explanation, separate from authoritative facts.

## Failure and fallback

| Case                                                                                                                                                               | Behaviour                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| Asset fetch or decode fails, or WASM init fails                                                                                                                    | Static SVG Mầm with the same text and controls, plus the host-drawn dizzy overlay (MB-814). No retry loop. The page is never blocked  |
| Contract mismatch or canvas context lost                                                                                                                           | Same as above: dizzy, until reload                                                                                                    |
| Runtime unsupported (no canvas or WebAssembly)                                                                                                                     | Static SVG Mầm with the same text and controls. Not dizzy: a capability gap is not a fault                                            |
| Rive WASM                                                                                                                                                          | Self-hosted from the app origin, never fetched from a third-party CDN at runtime. A future CSP must allow `'wasm-unsafe-eval'`        |
| Explanation request fails, times out or hits quota                                                                                                                 | `gentle` plus approved template text for that intent. Mầm never invents an answer                                                     |
| Route change during a request or bubble                                                                                                                            | Request result discarded, `returnToDock`                                                                                              |
| Page start answer whose card is unmounted, off screen or too narrow for a side bubble, no `focusKind`, failed request, unready renderer or reduced motion (MB-819) | The dock answer as before: same text and "go to the card" action, no climb, no `point`, no scroll                                     |
| Drop target lost or gate closed while carrying (MB-819)                                                                                                            | Ring removed; release is a throw (or a snap home), never a summon                                                                     |
| Flag off                                                                                                                                                           | Host not mounted. Existing SupportPlan Companion UI unchanged                                                                         |
| Voice call dialog, any fallback reason (MB-815)                                                                                                                    | Static idle image only: no dizzy overlay or message. The call and its status line work without Mầm. The dock rows above are unchanged |

## Licensing and release gate

Findings, checked 2026-10-27:

- Web runtimes `@rive-app/react-canvas` 4.37.1 and `@rive-app/canvas` 2.47.1
  are MIT-licensed. No runtime fee applies. MB-767 ships
  `@rive-app/canvas-lite` 2.47.1 (MIT). It renders this asset the same way as
  the full runtime, and its WASM is 331 KB gzip instead of 898 KB.
- Rive Terms of Service (last updated 2026-05-20), D-4: "you own your User
  Content". The Terms set no explicit commercial-use limit for free individual
  accounts. Section C.6 requires the Enterprise plan for organisations above
  USD 10M annual revenue.
- Pricing page: the Free plan includes "CLI with limits" and "Export .riv files
  with a splash screen". Cadet ($9/seat/month) removes the splash.
- CLI reference: only `--publish` may watermark, and a clean publish needs a
  Cadet-or-higher file binding. `--once` writes an unsigned `.riv`. A file
  without scripts needs no signing (bundled CLI docs, `publishing.md`).

Decision:

- Ship the CLI `--once` build, signed out. Each of these commands is avoided
  for a different reason:
  - `rive login` authenticates an account;
  - `rive push` binds the project to a file in that account;
  - `--publish` may watermark the build unless it is bound to a Cadet-or-higher
    workspace.

  None of them is needed for a script-free file.

- Do not assume a paid plan.
- **Production enablement (MB-775) requires all of these:**
  1. Browser proof in MB-767 that the frozen file shows no splash or watermark
     in the shipped web runtime.
  2. Owner sign-off that the Free-plan CLI path is acceptable under the Terms
     current at release.
  3. Confirmation that the Enterprise revenue clause does not apply.
- If (1) shows a splash, or (2) is refused, keep the flag off. The owner then
  chooses between a Cadet seat and shipping the static fallback only.
- **Status (2026-10-27): all three are met.**
  1. MB-767 showed no splash or watermark in Chromium
     (`evidence/mb-767-mam-rive-renderer.md`).
  2. The owner approved the Free-plan CLI path.
  3. The owner confirmed that MentalBridge is a study project, far below the
     Enterprise revenue threshold.

  Recheck items 2 and 3 if the project stops being a study project, or if the
  asset ever needs Rive scripts or a `--publish` build.

## Out of scope

- Voice-call expressions beyond `neutral` and `comfort` (`warm` and `encourage`
  wait for a Care-owned safety source), lip sync and visemes (`talk` is a static mouth; the `speaking`
  mouth is not audio-synced), video, specialist consultation.
- Autonomous Care, Journal or Content mutations.
- New reward rules, XP, achievements or streaks.
- Sentiment profiling, and reading raw Journal, emotion, assessment or chat
  content.
- Arbitrary DOM scraping.
- Sound. V1 is silent.
- Mobile implementation (MB-776 reuses this contract).

## Consequences

- MB-767 can type the adapter directly from the tables above. Any change to
  the enum order or property names is a breaking contract change.
- The policy-v1 frequency rules remain the floor. This ADR is stricter: no
  greeting, and a single global budget.
- ADR 0040 and policy v1 are still Proposed. If they change at acceptance, the
  mapping table above is updated in the same change.
