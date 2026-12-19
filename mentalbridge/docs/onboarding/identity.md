# Web identity journey

The [Identity delivery evidence](../identity-delivery-evidence.md) and [frontend architecture](../frontend-architecture.md) describe the integration boundary. Start at `app/login/` or `app/register/`, then inspect the matching `app/api/identity/` handler and the backend Identity contract.

Review login, verification, refresh, logout, expired session, and forbidden role as separate states. A successful route render does not establish that a protected handler enforces authorization.

Do not place access or refresh tokens in browser storage, client props, public environment variables, logs, or error text. The backend owns accounts and role decisions.
