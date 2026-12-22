# How Bellframe decides what to show

## From a date to a countdown

1. A calendar entry assigns a marker and optionally a template or a one-day override. [Admin domain code](../suite/apps/admin/src/domain/) resolves the date. A marker can close school independently of a template. A weekday alone cannot identify a schedule.
2. [Admin Preview](../suite/apps/admin/src/components/PreviewPanel.tsx) lets an editor choose a date, time and division. The [workspace](../suite/apps/admin/src/workspace/WorkspaceProvider.tsx) owns edits, saving and publishing. Its [recovery copy](../suite/apps/admin/src/workspace/recovery.ts) is scoped to the repository mode, user and school. Test recovery in a separate browser profile.
3. The [repository selector](../suite/apps/admin/src/data/runtime.ts) chooses browser-local or connected persistence. Demo publishing stays local. A connected deployment must implement the [repository contract](../suite/apps/admin/src/data/repository.ts) and provide authorized access to published snapshots. These server components are outside this repository.
4. The [popup bootstrap](../suite/apps/extension/src/popup/bootstrap.ts) loads the session and local cache. [Synchronization](../suite/apps/extension/src/api/schedule-sync.ts) uses a published week or, in demo mode, a generated fixture. A fresh matching week normally skips the network. [Cache policy](../suite/apps/extension/src/api/schedule-state.ts) marks a snapshot stale after 30 minutes. A failed refresh can leave the last usable schedule visible.
5. [The app engine](../suite/packages/core/src/schedule-engine.ts) converts local times to instants. It starts a block at its first instant and excludes its end. Gaps count down to the next block. Personal class names change the display on that device.

## Three places to check when changing timing

| Implementation | Purpose | Regression check |
| --- | --- | --- |
| [Standalone library](../src/schedule-engine.ts) | Public TypeScript API built from the repository root | [Engine tests](../test/engine.test.js) and [executable example](../examples/day.mjs) |
| [Workspace core](../suite/packages/core/src/schedule-engine.ts) | App-specific contracts, division data and bell offset | [Shared fixture checks](../suite/packages/core/src/example.test.ts) |
| [Instant model](../suite/apps/extension/src/popup/instant-model.ts) | Render precomputed times before loading the full popup | [Startup tests](../suite/apps/extension/src/popup/instant-model.test.ts) and the package performance check |

The standalone library and app core have separate source trees and lockfiles. Changes do not propagate automatically. The shared [fictional day](../examples/day.json) checks five transitions across the first two implementations. For changes to time-zone conversion, sorting or duplicate handling, add a focused case to both. Include the instant model if the first paint could disagree with the full view.

## Example of a boundary

At 10:00 UTC on January 14, 2030, the example's Studio block has just ended in Paris. Robotics starts at 11:10 local time. The expected state is `between-blocks`, with 600 seconds remaining. Change the date carefully when testing daylight saving. The same UTC instant can map to a different local hour. Avoid ambiguous and nonexistent local times on transition days.
