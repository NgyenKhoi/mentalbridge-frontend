# Web application reading map

Begin with the [frontend architecture](../frontend-architecture.md), [package structure](../package-structure.md), and [runtime guide](../runtime-and-environment.md). The App Router lives under `app/`; feature behavior belongs under `features/`, with shared presentation under `components/`.

When tracing a screen, follow its route, feature component, browser or server client, same-origin handler if present, and versioned backend contract. A route name alone does not identify the authoritative service.

Check the [review guide](../review-and-testing.md) for the current delivery gate. Keep environment-specific secrets on the server side.
