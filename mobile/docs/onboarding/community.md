# Native community map

Community screens and interactions live under `src/community/`, with social relationships under `src/community-social/` and conversations under `src/community-chat/`. Their route entries live in `src/app/`.

For a visibility issue, identify the author mode, audience, membership, block state, and moderation state before inspecting the rendered card. Feed publication and private conversation delivery have different authorities.

Use the backend Community and Realtime contracts to check payloads. Do not infer a private profile from an anonymous public post.
