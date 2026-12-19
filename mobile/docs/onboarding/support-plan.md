# Native support journey map

The plan UI lives under `src/support-plan/`; companion context is under `src/support-plan-companion/`. The [delivery contract](../MB-611_MOBILE_DELIVERY_CONTRACT_V1.md) defines the mobile integration baseline.

Separate a drafted plan, active plan, activity occurrence, completion evidence, and later adaptive review. A local tap is not proof that the backend accepted a completion. Reconcile the current server state after a failed or retried mutation.

For content or scheduling changes, inspect the backend Care contract and the owning feature tests before updating the UI.
