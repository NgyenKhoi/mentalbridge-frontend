# API, query, contract, and test baseline

Story 211 establishes the shared integration baseline. It does not implement
login or create Identity BFF endpoints; those begin in Story 212.

## Browser API client

`lib/api/browser-client.ts` is the only shared Axios instance for browser
requests. Its base URL is `/api`, so browser code can call only same-origin
Next.js Route Handlers through this client. It sends cookies using
`withCredentials` and deliberately has no bearer-token or refresh-token
interceptor.

All Axios failures pass through `toApiError`. Valid backend RFC 9457 Problem
Details retain the stable `code`, HTTP `status`, `correlationId`, documented
fields, and unknown extension fields. Invalid or undocumented payloads become a
safe stable fallback such as `HTTP_502`, `NETWORK_ERROR`, or `REQUEST_TIMEOUT`.
UI code must map those machine codes to reviewed user messages; it must not show
raw backend detail by default.

## TanStack Query

`app/providers.tsx` is the narrow Client Component boundary used by the root
layout. It contains `QueryProvider`, while the layout, route pages, and all other
children remain Server Components unless they independently require browser
behavior.

The shared QueryClient:

- uses a short non-zero stale time to avoid immediate duplicate refetches;
- does not refetch every query on window focus;
- does not retry client/auth/validation failures below HTTP 500;
- retries transient or unknown query failures at most twice;
- never retries mutations automatically.

Feature-specific query keys, options, invalidation, and hooks belong in
`features/<feature>/api` or `features/<feature>/hooks`, not in the shared client.
Server Components call server-only data access directly and do not fetch this
application's own `/api` routes.

## Backend contract workflow

The committed backend OpenAPI snapshots live under `contracts/openapi`.
`openapi-typescript` generates the Identity, Care, and Content contract types;
application aliases live with their owning features. Do not copy backend DTOs
into pages or components.

Commands:

```powershell
npm run contracts:sync      # copy sibling backend sources and regenerate
npm run contracts:generate  # regenerate from the committed snapshots
npm run contracts:check     # validate all snapshots and generated types
```

Set `IDENTITY_OPENAPI_SOURCE`, `CARE_OPENAPI_SOURCE`,
`CARE_SUPPORT_GUIDE_OPENAPI_SOURCE`,
`CARE_SUPPORT_EVALUATION_OPENAPI_SOURCE`, `CONTENT_OPENAPI_SOURCE`, or
`COMMUNITY_OPENAPI_SOURCE` when a
backend checkout is not in the documented sibling location. The focused Care
contracts are required because the SupportPlan BFF creates/replays a v2
SupportEvaluation before asking Care for the initial draft. CI always validates
the committed snapshots and generated types. When a source variable is
provided, the check additionally verifies that the backend source and snapshot
are byte-for-byte equal.

## Test layers

- Vitest + React Testing Library: unit and Client Component behavior.
- MSW: HTTP behavior at the API boundary without a live or paid service.
- Playwright Chromium: production-build browser smoke behavior.

Representative tests cover the Query provider, Axios Problem Details
normalization including unknown extensions, fallback HTTP errors, authoritative
workspace resolution, duplicate login/logout prevention, logout cookie semantics,
registration idempotency, public actor restrictions, verification challenge
cleanup, successful USER and SPECIALIST role routing, access-token refresh,
logout, logout-all, and public/protected/authentication browser behavior.
Registration and verification browser tests mock only the same-origin BFF.
Session lifecycle browser tests run the real BFF and server data-access boundary
against a synthetic local Identity fixture; they never call a live environment.
Route Handler tests separately verify the exact Identity paths, minimal
responses, contract limits, and sensitive-data sanitization.

```powershell
npm run test:unit
npm run test:watch
npm run test:coverage
npm run test:e2e:install
npm run build
npm run test:e2e
```

`test:e2e` starts the production standalone server on port 3100 by default and
therefore requires a current production build. Set `PLAYWRIGHT_BASE_URL` only
for the explicitly named `test:e2e:live` command and an approved environment;
never point the fixture command at production.

## Quality commands

```powershell
npm run format:check
npm run lint
npm run typecheck
npm run contracts:check
npm run test:unit
npm run build
```

`npm run quality` and `npm run ci` run the complete `dev` non-browser gate. The
`dev` GitHub Actions workflow performs a clean install, uses only synthetic or
unreachable dependency URLs, and fails on every required command without
installing a browser.

`npm run ci:staging` repeats the non-browser gate and then runs the controlled
Realtime browser tests plus the full fixture Playwright suite. The staging
workflow installs Chromium first and runs this command only for `dev` to
`staging` promotion or a push to `staging`. `npm run test:e2e:live` remains a
separate approved-environment command and never runs automatically.
