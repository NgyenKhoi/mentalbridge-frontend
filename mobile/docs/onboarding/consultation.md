# Native consultation map

User appointment work lives under `src/appointments/`, specialist work under `src/specialist-appointments/`, and media sessions under `src/video/` and `src/voice/`. Read the [delivery contract](../MB-611_MOBILE_DELIVERY_CONTRACT_V1.md) for platform and API-edge rules.

Trace discovery, booking, specialist decision, session, cancellation or dispute, and summary as distinct operations. When a status is confusing, compare the active request with the authoritative backend response before changing display text.

Use synthetic appointment data in tests. Do not expose payment or session identifiers beyond the route and view that require them.
