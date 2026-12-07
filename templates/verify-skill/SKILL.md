---
name: verify-<project>
description: Drive the real <project> and capture proof that a change works. Use before reporting any change done, and when reviewing someone else's change.
---

# Verify <project>

Prove behaviour on the running thing, not on the diff. Open only the feature map(s) in `features/` that match the files you changed.

## Launch
- `<command>` in your own worktree, on your own port (`PORT=<n>`). Never reuse another agent's server or the live/demo instance.
- Free/local paths only: never trigger paid generation, sends, posts or deploys to verify.

## Doctor
- `<driver> doctor`: server up, build fresh (built after your last edit), right branch, seeded data present. Fix before driving.

## Drive
- Reach the feature the way a user does (see the map's "How to get to it").
- Cover every state you touched: success, empty, error, cancel, loading, persistence after reload, phone width (375) and desktop (1440), every menu/dialog open.
- Assert side effects: DOM attributes, network calls, stored data, files written.

## Evidence
- One capture per state showing the trigger and the settled end state. Save under `<evidence dir>/<branch>/`.
- "It opens" is not evidence. A capture that doesn't show the changed behaviour doesn't count.

## Cleanup
- Stop your server and throwaway services. Leave shared ones alone.

## Maintain
- When the app changes and a step or map here is wrong, fix the skill in its own change. Never edit a map to hide a product regression.
