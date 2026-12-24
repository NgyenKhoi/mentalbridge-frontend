# Three-minute mindfulness: mobile parity

Reference: user's full-frame app/web screenshots, web `MindfulnessResourceDetail.tsx` and its featured-resource selector. Baseline: workspace artifact `artifacts/mb-tab/20261202-mindfulness-mobile-before.png`.

Scope: the featured resource 00000000-0000-4000-8000-000000000222 / “nhận biết hiện tại”, matching the web selector. Preserve resource navigation, all other resource renderers, API authority and global safety access.

Mobile composition: compact back/bookmark toolbar; serif title and real summary; white practice surface with green countdown ring, three stage indicators, primary start/pause/resume and icon reset; optional music using the exact web asset; current-stage instructions, expandable stage overview, real source and explicit completion section. One column, 48dp controls, wrapping text, no fixed CTA under SOS. Use existing resource fonts and green tokens.

| State                      | Behavior                                                                                              |
| -------------------------- | ----------------------------------------------------------------------------------------------------- |
| Initial / ready            | 03:00, stage one, no audio autoplay, real saved completion                                            |
| Running                    | Monotonic elapsed countdown; transition at 60/120 seconds                                             |
| Paused / background / blur | Preserve remaining time; pause audio; resume explicitly                                               |
| Timer ended                | Stop timer; never submit progress automatically                                                       |
| Restart                    | Reset timer and phase; retain authoritative saved completion                                          |
| Progress loading / failed  | Keep practice usable; disable writes; retry only progress                                             |
| Completion                 | Explicit confirmation; real action IDs + publication version; repeatable session ID retained on retry |
| Mutation failure           | Keep confirmation and time; show parent API error; retry without duplicate submission                 |
| Bookmark failure           | Keep practice usable; existing reload-before-retry behavior                                           |
| Audio unavailable          | Exercise still usable; retry media separately; retain volume                                          |
| Forbidden / auth           | Existing parent guards remain authoritative                                                           |

API boundary unchanged: content-notification resource detail/progress/bookmark contracts. No timer-derived permission or synthetic action IDs. Timer completion is not clinical evidence. The three editorial instruction sets match the web component; labels/source/safety notes come from the published resource.

Verification map: timer pause/stage/reset/background, no automatic mutation, explicit completion + retry identity, unavailable progress, featured-only routing, existing resource regressions; audio toggle/volume/failure/lifecycle separately. TypeScript and lint required. Native screenshot review at phone/tablet widths; keep global safety clearance.

Design guidance: UI/UX Pro Max mobile rules read; automated skill search unavailable because Python launchers are not installed. Existing app/web components and repository design tokens remain the verified design authority.

Native visual review: phone 360×780dp, tablet 800×1280dp, guide/source/completion and confirmation screenshots are in workspace `artifacts/mb-tab/20261202-mindfulness-*.png`. The optional audio follows the current-stage instructions on mobile so the exercise remains the first task. Title/ring were compacted after phone capture; the music toggle was widened after tablet capture. The app is currently configured portrait + light. A separate large-font/landscape attempt hit the existing Dev Launcher context-recreation failure after emulator density changes, so those captures are not accepted as verified layout evidence. The phone/tablet/confirmation captures rendered successfully after a cold launch.

Temporary native preview route and root/index overrides were removed before packaging. Root/index hashes match their exact pre-task backups. No preview bypass is shipped.

Build operational note: installed Expo 57 CLI defaults `prebuild` to clean. Use `prebuild --platform android --no-install --no-clean` to preserve native build history on future JS/UI-only releases; omitting `--clean` alone does not preserve it. Staging 1.0.3/code 5 is configured for this delivery.
