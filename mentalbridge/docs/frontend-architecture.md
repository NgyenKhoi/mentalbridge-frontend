# Frontend architecture

## Context and ownership

MentalBridge is a Next.js web client for backend services. Identity is a remote
backend capability, not a frontend-owned identity system.

```text
Browser
  | same-origin pages and /api/identity/*
  v
Next.js application
  |-- Server Components / server-only data access
  |-- bounded Identity BFF Route Handlers
  |-- HttpOnly session cookies
  v
API gateway / Identity service
  |-- credentials, accounts, roles, JWT and refresh lifecycle
  `-- authorization source of truth
```

The frontend owns rendering, navigation, interactive form/query state, safe
cookie transport, and user-facing error states. The backend owns authentication,
account state, roles, token validity, and authorization.

## Rendering boundary

- `page.tsx` and `layout.tsx` are Server Components by default.
- Fetch initial or privileged data on the server when practical.
- Add `"use client"` only for state, event handlers, effects, custom client hooks,
  or browser APIs. Keep the directive at the smallest useful subtree.
- Pass minimal serializable DTOs from server to client. Do not pass tokens,
  cookies, headers, backend errors, or full account records unnecessarily.
- Context/query providers belong as deep in the tree as their consumers allow.

## API and query boundary

Story 211 provides Axios and TanStack Query with these responsibilities:

- Server-only Identity client: authenticated backend calls, timeout policy,
  response validation, and normalized backend errors.
- Same-origin BFF Route Handlers: browser-facing login/session operations and
  explicit public API validation. They are not a general backend proxy.
- Axios browser client: same-origin `/api/*` transport only; it never reads or
  attaches bearer/refresh tokens.
- TanStack Query: interactive client cache, retries, invalidation, mutations,
  and async UI state. It is not the source of truth for authorization.
- Server Components call the server data-access module directly rather than
  making an HTTP round trip through this application's Route Handlers.

Transport details stay in `lib/api` and `lib/auth`; feature query keys, hooks,
schemas, and UI state stay in the owning `features/<feature>` package.

### Specialist discovery boundary

MB-363 exposes two bounded USER-only same-origin reads under
`/api/consultation/specialists`: the ranked list and a fresh profile detail.
Consultation remains authoritative for current approval, ranking, and slot
eligibility. The frontend validates and minimizes every response, displays the
returned explanation, and passes the exact selected slot ID and in-app modality
to the existing MB-378 appointment request operation. It does not re-derive
specialist approval or slot availability.

FREE users can browse the same approved profiles and selectable slots, but the
consumer does not expose a booking command. PLUS and PREMIUM users can submit a
request; MB-378 still rechecks plan and credit authority. Physical location,
phone, price, credentials, external meeting links, and raw assessment, Journal,
or chat content are outside this boundary.

### Journal AI reflection boundary

MB-368 exposes only two bounded same-origin Journal operations: create an
analysis job for an explicit journal ID and revision, and read a job by ID. The
browser never sends Journal text to these handlers, never receives provider
credentials, and never invents analysis fields when a provider response is
missing or malformed. AI processing requires the current Care-owned
`AI_PROCESSING` disclosure and an explicit user decision before a new request.

The UI stores only the journal ID, revision, idempotency key, and returned job
ID in local storage so a same-browser reload can resume polling. It does not
store journal text or analysis output. A result renders only when its journal
ID and revision exactly match the displayed entry. Suggested actions are a
closed enum routed to existing governed pages; arbitrary URLs or provider copy
cannot become navigation.

### Personal analytics overview boundary

MB-570 introduced the owner-only factual analytics boundary. MB-571 and MB-610
supersede its initial overview projection with the same-origin `/api/analytics`
read. A single browser request selects a 7, 30, or 90-day range; Care
aggregates assessment submissions, Journal metadata, emotion check-ins, recent
SupportPlan occurrence outcomes, and created appointments into the same
zero-filled local-date buckets. The browser receives counts, assessment recency,
and the five-point self-reported emotion level needed for the owner's chart. It
does not receive source record IDs, Journal text, assessment results or answers,
emotion notes, SupportPlan reflections, specialist identity, chat content, or
AI payload.

Each dependency reports `available`, `empty`, `limited`, or `unavailable`;
partial responses stay visibly partial instead of filling missing sources.
Source reads are bounded (50 assessments, 50 journals, 90 emotion dates, at
most 100 appointments, and the selected SupportPlan occurrence window). The
analytics page runs the response through one pure `buildAnalytics` projection,
then passes that model to the KPI, emotion trend, activity mix, and daily rhythm
views. Components do not fetch or independently recalculate business totals.
Care, Journal/AI, and Consultation retain lifecycle and deletion ownership, and
the BFF does not read their databases directly.

## Approved Identity session design

Story 212 implements the following design:

- The browser sends credentials only to a same-origin login Route Handler.
- The server exchanges credentials with Identity and stores the access and
  refresh material in `HttpOnly`, `Secure` in production, `SameSite`, scoped
  cookies. Tokens are never returned to client JavaScript.
- Refresh rotation is coordinated server-side so concurrent requests do not
  replay a rotated refresh token. Cookie expiry follows backend expiry.
- Logout clears frontend cookies even when the dependency is unavailable, while
  surfacing whether backend revocation could not be confirmed. Logout,
  logout-all and password change first renew an expired access cookie from the
  refresh cookie, so revocation and the password check still reach Identity.
- Optimistic route redirection may inspect cookie presence in Next.js Proxy, but
  secure checks call Identity/current-account close to protected operations.
- Client-visible account state is a minimal DTO derived from the backend current
  account endpoint. The browser does not decode a token to decide permissions.

The implemented BFF surface is deliberately bounded to registration, email
verification/resend, login/session/refresh/logout, password recovery/reset, and
authenticated password change under `/api/identity/*`. The server validates
request and Identity response shapes, returns no access/refresh material or
credential challenges to JavaScript responses, and maps dependency failures to
sanitized Problem Details. Refresh commands share a short-lived process-local
single flight and derive one stable opaque idempotency key from the high-entropy
refresh credential across a bounded transient retry. Identity remains the
authoritative replay and rotation coordinator across application instances.

The root `proxy.ts` checks only access/refresh cookie presence for fast protected
route redirects. When only the refresh cookie is left, it sends the page load to
`GET /api/identity/session/renew?next=<path>`, which rotates the session, sets
the cookies and returns to that same-origin path (or to login when the session
is rejected). Server Components cannot set cookies, so `requireCurrentAccount`
also redirects there when Identity rejects the access token and a refresh cookie
exists, keeping the page path that the proxy passes in `x-mentalbridge-path`.
The renew route refuses `Sec-Fetch-Site: cross-site`, and a second renewal of
the same navigation within 30 seconds ends at login. An Identity outage keeps
both cookies. Server-only data access calls
Identity `/api/v1/account` for
the secure account and role decision. Layout and proxy checks improve navigation
but never authorize a Route Handler or future protected data operation.

## Login and workspace routing

Story 213 connects the login form to the bounded BFF and then loads the minimal
current-account DTO before navigating. The browser cannot select or override a
role. Workspace access is derived only from validated Identity roles, with a
deterministic default order of `ADMIN`, `SPECIALIST`, then `USER`; multi-role
accounts receive navigation only to the workspaces represented by those roles.
Unknown, duplicate, or empty role sets fail closed.

The user, specialist, and admin route trees repeat the authoritative role check
in server-only data access. A forbidden route redirects to the account's primary
confirmed workspace rather than trusting the requested URL. Accounts must remain
`ACTIVE` and email-verified. Logout and logout-all call their BFF revocation
operation before the browser redirects, while the BFF always clears local
session cookies if revocation is unavailable or the session is already expired.

The initial admin shell contains navigation and integration states only. It does
not ship fabricated account, specialist, payment, audit, or health data. Future
admin operations must add their own server-side authorization checks.

Public self-registration is restricted to public backend actor types (`USER`
and `SPECIALIST` when allowed by the reviewed contract). `ADMIN` is provisioned
only through a protected backend workflow. The `/admin` UI may be developed
independently, but after Identity integration both page access and every
privileged operation require backend-confirmed authorization.

## Registration and email verification

Story 214 connects `/register` to the Identity registration contract through a
same-origin BFF. The request contains only `email`, `password`, and the reviewed
public `actorType`; profile fields and `ADMIN` are rejected at the server edge.
Passwords are validated as 12 through 128 Unicode code points and no more than
72 UTF-8 bytes, matching the committed OpenAPI contract.

Each logical browser submission receives a printable opaque idempotency key.
An unchanged retry reuses that key so a lost response cannot create a second
registration. Editing email, password, or actor type starts a new logical
submission and therefore a new key. The browser receives only
`registrationPending`, never the backend account record.

The backend email link targets `/verify-email?challenge=...`. A small Client
Component reads the challenge directly from `window.location`, removes the query
string from browser history immediately, and only then calls the bounded
verification BFF. The challenge is not serialized through a Server Component,
persisted, rendered, logged, or returned in the browser response. Invalid,
expired, and otherwise ineligible challenges intentionally share one safe UI
state because the backend exposes the single `INVALID_CHALLENGE` code.

Story 902 implements verification resend, password recovery/reset, and
authenticated password change. Both email request operations produce the same
empty `202 Accepted` browser response for eligible and unknown/ineligible
accounts. Recovery challenges are read and removed from `/reset-password`
browser history before use and are never stored. Password change requires the
current password, an authenticated HttpOnly session, and an exact same-origin
request. Successful reset/change clears local session cookies and routes to a
fresh login because Identity atomically revokes all account refresh sessions.

## Error and dependency behavior

- Normalize Identity RFC 9457/Problem Details responses at the transport edge.
- Keep stable machine codes separate from localized user messages.
- Distinguish invalid credentials/validation errors from an unavailable or
  timed-out Identity dependency.
- Never log passwords, verification codes, cookie values, access/refresh tokens,
  or sensitive account payloads.
- Define loading, empty, error, unauthorized, forbidden, and dependency-down UI
  states for every integrated feature.

## Security checks

Route Handlers and Server Actions are public entry points. Validate input,
authenticate, authorize, and return only minimal data. Layout checks alone do
not protect data because layouts may not re-run for every navigation. Security
checks belong in the server data-access layer and protected handlers, close to
the backend operation.
