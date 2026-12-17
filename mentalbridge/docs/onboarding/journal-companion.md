# Web journal and companion journey

The [Journal authoring guide](../journal-authoring-story-6201.md) and [reflection evidence](../mb-368-journal-ai-reflection.md) explain draft protection and exact-revision analysis. Start at the journal route and follow the matching `app/api/journals/` handlers.

For companion behavior, identify the visible conversation state, consent state, and selected text or voice path before inspecting its API call. A journal edit after an analysis request must not silently relabel an older result as current.

Use synthetic text in tests and screenshots. Keep private journal content and companion messages out of logs, URLs, and analytics.
