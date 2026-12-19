# Web consultation journey

Start at the [consultation journey guide](../mb-623-consultation-journey.md). User and specialist pages live under `app/(dashboard)/` and `app/specialist/`; their same-origin API boundary is under `app/api/consultation/`.

Trace specialist discovery, availability, request, decision, session, payment, and dispute independently. For a state mismatch, identify which backend operation is authoritative and whether the page is showing a cached or pending view.

The [video continuity guide](../mb-384-video-call-continuity.md) covers the web call path. Never infer that payment, booking, and session completion share one success state.
