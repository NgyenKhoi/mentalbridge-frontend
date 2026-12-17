# Web screening and care journey

Read the [Care integration guide](../care-assessment-integration.md) for the screening, profile, consent, history, and progress boundary. The routes under `app/assessment/` and `app/(dashboard)/` connect to the Care-backed handlers under `app/api/care/`.

Trace anonymous and signed-in screening separately. For a result view, verify the exact assessment state and safety outcome as well as the score. For Support Guide and SupportPlan, use the [product boundary decision](../ADR_SUPPORTPLAN_V3_PRODUCT_BOUNDARY.md) before interpreting a client state.

Use backend OpenAPI for fields and error shapes; UI evidence documents a delivered journey but does not define a new API.
