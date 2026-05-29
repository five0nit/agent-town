# Telegram Agent Office MVP Plan

> For Hermes: build this as a Mike-first derivative of agent-town. Optimize for a working visual office that shows all agents and their statuses, not fork purity.

**Goal:** Turn the upstream pixel office into a local visual control surface for Mike's agent roster and status signals.

**Architecture:** Keep the Phaser office renderer, seat map, worker sprites, and HUD shell. Replace OpenClaw-first identity/bootstrap assumptions with a Telegram/swarm roster model, then layer in normalized status + Telegram-triggered reactions.

**Tech Stack:** Next.js 16, React 19, TypeScript, Phaser 3, local roster config, local telemetry adapters.

---

## Phase 1 — Visible office from Mike roster

### Done
- Cloned `geezerrrr/agent-town` to `workspaces/agent-town` for inspection.
- Created fresh derivative repo at `workspaces/telegram-agent-office`.
- Added roster module at `lib/telegramRoster.ts` for Mike's 7 Telegram bot lanes.
- Changed `mergeDiscoveredSeats()` in `lib/reducer.ts` so seat labels/types default from Mike's roster instead of generic demo names.
- Added `app/api/telegram-roster/route.ts`.
- Added reducer tests proving roster seeding and sprite fallback cycling.

### Remaining in Phase 1
1. Rename package/repo-facing metadata from agent-town to telegram-agent-office.
2. Verify the roster is visibly rendered in the office UI, not just seeded in state.
3. Add a small roster/status panel showing all agents at once.

## Phase 2 — Status-first office

1. Expand seat status model beyond `empty/returning/running/done/failed`.
2. Introduce normalized office statuses:
   - `idle`
   - `active`
   - `thinking`
   - `waiting`
   - `warning`
   - `error`
   - `offline`
3. Add durable visual cues in HUD + on-agent overlays.
4. Add a simple local demo trigger so Mike can verify states without waiting for live Telegram traffic.

## Phase 3 — Live telemetry and Telegram reactions

### In progress
- Added runtime office-event log + API endpoint at `app/api/office-events/route.ts`.
- Added event normalizer/mappers in `lib/officeEvents.ts`.
- Added client polling bridge in `lib/hooks/useOfficeTelemetry.ts`.
- Added seat-level scene reactions for bubbles + emotes in `SceneEventBridge.ts`.
- Added local demo injector script `scripts/demo-office-event.mjs`.

### Remaining
1. Add local agent-status adapter from Hermes/local logs or status files.
2. Extend Telegram event normalizer for real inbound gateway/team-sync sources.
3. Add stale/offline detection and richer degraded-state heuristics.
4. Add per-chat/per-thread attribution once real event sources are live.

## Success criteria

Mike can open the office and immediately answer:
- which agents exist
- which are active right now
- which are waiting
- which are degraded/stuck
- which agent most recently reacted to Telegram traffic

## Current repo paths of interest
- `lib/telegramRoster.ts`
- `lib/reducer.ts`
- `lib/store.ts`
- `types/game.ts`
- `components/game/scenes/OfficeScene.ts`
- `components/game/systems/SceneEventBridge.ts`
- `components/hud/`
