# Web community journey

The [standalone Community evidence](../mb-609-community-standalone-evidence.md) is the starting point for feed and profile navigation. Follow route code under `app/(community)/`, feature modules under `features/community/`, and same-origin handlers under `app/api/community/`.

Check publication, reply, reaction, bookmark, report, and block as distinct operations with distinct visibility rules. Review the [moderation evidence](../mb-578-community-moderation-evidence.md) when a public projection changes.

Do not derive an anonymous author's account from a display projection. Use the backend Community contract for request and response fields.
