---
name: new-feature
description: Scaffold or extend a feature in at-chat. Use when adding a new screen or capability.
---

1. Add `src/features/<name>/` with `components`, `hooks`, `services`, `schemas`.
2. Write the Zod schema first, then the service, hook and component.
3. Add any tables with the `db-migration` skill.
4. Run `npm run lint`, `npm run typecheck`, `npm test`.
5. Check the change in a real browser with `agent-browser`.
