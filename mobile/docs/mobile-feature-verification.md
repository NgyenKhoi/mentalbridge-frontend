# Mobile feature verification notes

Use this short checklist when reviewing a new mobile feature before opening a
pull request.

## User journey

- Confirm the signed-in route opens from the intended home entry point.
- Check loading, empty, error, retry, and populated states.
- Verify that a failed write keeps the user’s current choices and does not show
  a success message.
- Check the route on a portrait Android viewport and with reduced motion enabled.

## Quality checks

```text
npm run format:check
npm run lint
npm run typecheck
npm run test:ci
```

Document any environment-only limitation in the pull request description, and
keep backend or contract changes out of a mobile-only parity task unless the
task explicitly requires them.

