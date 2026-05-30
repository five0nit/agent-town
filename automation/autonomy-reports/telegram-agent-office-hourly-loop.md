# Telegram Agent Office Hourly Loop

## 2026-05-29T17:01:59+10:00
- Slice: telemetry adapter verification hardening
- Files changed:
  - `lib/officeConfig.ts`
  - `lib/__tests__/hermesContextOfficeAdapter.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Made office config path resolve from `TELEGRAM_AGENT_OFFICE_RUNTIME_DIR` so telemetry/config tests and alternate local runtimes can isolate state cleanly.
  - Added Hermes context adapter coverage for configured log parsing and source-path reporting.
- Blockers:
  - `pnpm build` still emits the existing Next.js workspace-root warning because the parent workspace also has `package-lock.json` alongside this repo's `pnpm-lock.yaml`.

## 2026-05-29T17:12:34+10:00
- Slice: runtime-rooted office event store hardening
- Files changed:
  - `README.md`
  - `lib/officeConfig.ts`
  - `lib/officeEventStore.ts`
  - `lib/officeRuntime.ts`
  - `lib/__tests__/officeEventStore.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Removed module-load path capture from the office event store so `TELEGRAM_AGENT_OFFICE_RUNTIME_DIR` now relocates both `config.json` and `office-events.jsonl` consistently.
  - Added regression coverage proving manual event reads/source-path reporting follow the active runtime root instead of the first-loaded env.
  - Documented the shared runtime-root override in `README.md`.
- Blockers:
  - `pnpm build` still emits the existing Next.js workspace-root warning because the parent workspace also has `package-lock.json` alongside this repo's `pnpm-lock.yaml`.

## 2026-05-29T17:23:21+10:00
- Slice: office telemetry config normalization tests
- Files changed:
  - `lib/officeConfig.ts`
  - `lib/__tests__/officeConfig.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Hardened `loadOfficeConfig()` normalization so malformed threshold values and broken context-source entries no longer crash telemetry bootstrap.
  - Preserved explicit empty `contextSources: []` configs so tests/local runtimes can disable Hermes log ingestion without falling back to default live sources.
  - Added regression coverage proving config reads follow the active `TELEGRAM_AGENT_OFFICE_RUNTIME_DIR` across env switches in one process.
- Blockers:
  - `pnpm build` not rerun for this slice because the change stayed in config/test code and did not alter app integration surfaces.

## 2026-05-29T17:33:43+10:00
- Slice: telemetry-first HUD connection copy cleanup
- Files changed:
  - `components/hud/BottomBar.tsx`
  - `components/hud/ConnectionPanel.tsx`
  - `lib/hudConnection.ts`
  - `lib/__tests__/hudConnection.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Replaced the old always-green telemetry fallback with a telemetry-aware HUD indicator that only shows `LAN online` when live seat telemetry is actually present and downgrades to `LAN degraded` when warning/stale/error signals exist.
  - Updated the Gateway flyout subtitle to distinguish `No live gateway or Telegram telemetry yet` from healthy local Telegram/team-sync telemetry mode.
  - Added a bottom-bar model-label fallback so model-less Telegram office sessions now show `Telegram office · X/Y active` instead of a generic `No model yet` when agents are visible.
- Blockers:
  - `pnpm build` still emits the existing Next.js workspace-root warning because the parent workspace also has `package-lock.json` alongside this repo's `pnpm-lock.yaml`.

## 2026-05-29T17:46:20+10:00
- Slice: inclusive since-cursor telemetry polling hardening
- Files changed:
  - `lib/officeEventStore.ts`
  - `lib/teamSyncOfficeAdapter.ts`
  - `lib/hermesContextOfficeAdapter.ts`
  - `lib/__tests__/officeEventStore.test.ts`
  - `lib/__tests__/teamSyncOfficeAdapter.test.ts`
  - `lib/__tests__/hermesContextOfficeAdapter.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Made manual office events, team-sync events, and Hermes context events treat the `since` cursor inclusively so same-timestamp records are not dropped between polls.
  - Added regression coverage for all three telemetry paths proving equal-timestamp events remain visible at the polling boundary.
- Blockers:
  - `pnpm build` still emits the existing Next.js workspace-root warning because the parent workspace also has `package-lock.json` alongside this repo's `pnpm-lock.yaml`.

## 2026-05-29T18:04:45+10:00
- Slice: office-events API validation hardening
- Files changed:
  - `app/api/office-events/route.ts`
  - `app/api/office-events/route.test.ts`
  - `components/hud/AgentStatusBoard.tsx`
  - `lib/agentStatus.ts`
  - `lib/officeEvents.ts`
  - `lib/__tests__/officeEvents.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Hardened `POST /api/office-events` to reject malformed JSON and invalid event kinds/statuses with 400s instead of accepting bad telemetry payloads.
  - Clamped `GET /api/office-events` limits server-side and added direct route tests for telemetry metadata + validation behavior.
  - Restored `AgentStatusBoard`/`agentStatus` compatibility so the current freshness-aware HUD work typechecks and builds cleanly while consuming normalized office-event fields.
- Blockers:
  - `pnpm build` still emits the existing Next.js workspace-root warning because the parent workspace also has `package-lock.json` alongside this repo's `pnpm-lock.yaml`.

## 2026-05-29T18:13:01+10:00
- Slice: normalized office-event dedupe hardening
- Files changed:
  - `lib/officeEventStore.ts`
  - `lib/__tests__/officeEventStore.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Deduped merged office-event reads by stable event id before returning API payloads so repeated telemetry records no longer appear twice in the recent-activity feed or poll payloads.
  - Kept the latest payload for a repeated id, which preserves corrected/updated normalized events while still respecting chronological ordering and polling limits.
  - Added regression coverage proving duplicate ids collapse to the newest event body.
- Blockers:
  - `pnpm build` not rerun for this slice because the change stayed inside the event-store merge path and tests/typecheck passed without touching broader app integration.

## 2026-05-29T18:32:01+10:00
- Slice: Hermes gateway log office-activity adapter
- Files changed:
  - `README.md`
  - `lib/officeConfigSchema.ts`
  - `lib/officeConfig.ts`
  - `lib/hermesGatewayOfficeAdapter.ts`
  - `lib/officeEventStore.ts`
  - `lib/__tests__/officeConfig.test.ts`
  - `lib/__tests__/hermesGatewayOfficeAdapter.test.ts`
  - `lib/__tests__/officeEventStore.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Added a real telemetry adapter that reads local Hermes `gateway.log` files, converts inbound Telegram traffic into `Inbox · ...` office events, and converts `response ready` lines into `Reply ready · ...` activity events for the matching roster bot.
  - Wired gateway-derived events into the merged `/api/office-events` feed and source-path metadata, while allowing per-source `gatewayLogPath` overrides in local telemetry config.
  - Added regression coverage for gateway-line parsing, source-path reporting, and store-level merge behavior; documented the new config hook in `README.md`.
- Blockers:
  - `pnpm build` still emits the existing Next.js workspace-root warning because the parent workspace also has `package-lock.json` alongside this repo's `pnpm-lock.yaml`.

## 2026-05-29T18:41:11+10:00
- Slice: Vitest standalone-output exclusion hardening
- Files changed:
  - `vitest.config.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Hardened Vitest test discovery to keep the default excludes and additionally ignore `.next/**` and `coverage/**`.
  - Stopped duplicate test execution from `.next/standalone` while preserving normal repo tests, bringing the suite back to the intended 14 local test files / 218 tests.
- Blockers:
  - `pnpm build` not rerun for this slice because the change only touched test-runner config and passed via tests + typecheck.

## 2026-05-29T18:49:52+10:00
- Slice: office-events API contract docs/tests follow-up
- Files changed:
  - `README.md`
  - `app/api/office-events/route.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Added direct route coverage for rejecting non-object JSON bodies and invalid normalized office-event statuses.
  - Documented the `/api/office-events` GET/POST contract, manual curl checks, server-side limit clamp, and 400 validation behavior in `README.md`.
  - Confirmed the suite now passes at 14 files / 220 tests after the extra route-contract coverage.
- Blockers:
  - `pnpm build` not rerun for this slice because the change stayed in docs/tests and did not alter broader app integration.

## 2026-05-29T18:57:44+10:00
- Slice: office-events GET-limit contract coverage
- Files changed:
  - `README.md`
  - `app/api/office-events/route.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Added direct route coverage for undersized `limit` values clamping to `1` and non-numeric `limit` values falling back to the default `100`.
  - Expanded `README.md` contract notes to document inclusive `since` polling and duplicate-id newest-payload behavior alongside the existing GET/POST validation guarantees.
  - Confirmed the suite still passes at 14 files / 222 tests after the added API-contract coverage.
- Blockers:
  - `pnpm build` not rerun for this slice because the change stayed in docs/tests and did not alter broader app integration.

## 2026-05-29T19:08:53+10:00
- Slice: freshness-aware roster detail HUD alignment
- Files changed:
  - `components/hud/AgentStatusBoard.tsx`
  - `lib/agentStatus.ts`
  - `lib/__tests__/agentStatus.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Switched `AgentStatusBoard` to the shared freshness helpers so roster rows now use the same identity, context, last-action, and elapsed-status labeling logic as the rest of the telemetry HUD.
  - Improved shared `formatLastActionSummary()` to render readable Melbourne-local clock times while still falling back across `lastActivityAt`, context `updatedAt`, and `startedAt`.
  - Added regression coverage for shared roster detail formatting and stale/warning elapsed labels; suite now passes at 14 files / 224 tests.
- Blockers:
  - None for this slice.

## 2026-05-29T19:17:19+10:00
- Slice: office-events runtime metadata debug path follow-up
- Files changed:
  - `README.md`
  - `app/api/office-events/route.ts`
  - `app/api/office-events/route.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Extended `GET /api/office-events` runtime metadata to include the resolved telemetry `configPath` alongside the existing event log path and source-path reporting.
  - Added direct route coverage proving the metadata payload now returns the runtime config path, and updated the README contract notes so local debugging instructions match the API response.
  - Verified the repo still passes tests, typecheck, and production build after the API metadata addition.
- Blockers:
  - None for this slice.

## 2026-05-29T19:25:26+10:00
- Slice: Hermes gateway chat-label continuity after since cursors
- Files changed:
  - `lib/hermesGatewayOfficeAdapter.ts`
  - `lib/__tests__/hermesGatewayOfficeAdapter.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Preserved the last seen inbound Telegram chat label even when that inbound line falls before the active `since` cursor, so later `response ready` events still show the human chat label instead of degrading to raw `chat <id>` text.
  - Added regression coverage proving inclusive boundary polling now keeps the outbound reply event mapped to `Boundary` after the earlier inbound line seeds the cache.
- Blockers:
  - None for this slice.

## 2026-05-29T19:33:09+10:00
- Slice: enabled-only telemetry source-path metadata
- Files changed:
  - `README.md`
  - `lib/hermesContextOfficeAdapter.ts`
  - `lib/hermesGatewayOfficeAdapter.ts`
  - `lib/__tests__/hermesContextOfficeAdapter.test.ts`
  - `lib/__tests__/hermesGatewayOfficeAdapter.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Filtered Hermes context and gateway source-path metadata down to enabled telemetry sources only, so `/api/office-events` runtime debugging no longer advertises disabled bots as active log inputs.
  - Updated adapter coverage to assert disabled source entries are omitted from the reported path map.
  - Clarified the README contract note so operators know the metadata surface only lists live-wired source paths.
- Blockers:
  - None for this slice.

## 2026-05-29T19:44:23+10:00
- Slice: Hermes-profile gateway path fallback regression coverage
- Files changed:
  - `lib/__tests__/hermesGatewayOfficeAdapter.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
- Result:
  - Added regression coverage proving gateway source-path discovery falls back to `~/.hermes/logs/gateway.log` for the default profile and `~/.hermes/profiles/<profile>/logs/gateway.log` for named profiles when no explicit `gatewayLogPath` override is configured.
  - Kept the test hermetic by switching `HOME` inside the case and restoring it afterward, so future refactors cannot silently break profile-derived Telegram gateway wiring.
  - Verified the suite still passes at 14 files / 225 tests.
- Blockers:
  - None for this slice.

## 2026-05-29T19:59:11+10:00
- Slice: canonical Telegram roster telemetry compatibility
- Files changed:
  - `lib/telegramRoster.ts`
  - `lib/officeConfig.ts`
  - `lib/officeConfigSchema.ts`
  - `lib/hermesContextOfficeAdapter.ts`
  - `lib/hermesGatewayOfficeAdapter.ts`
  - `lib/teamSyncOfficeAdapter.ts`
  - `lib/__tests__/officeConfig.test.ts`
  - `lib/__tests__/officeEventStore.test.ts`
  - `lib/__tests__/teamSyncOfficeAdapter.test.ts`
  - `lib/__tests__/hermesContextOfficeAdapter.test.ts`
  - `lib/__tests__/hermesGatewayOfficeAdapter.test.ts`
  - `lib/__tests__/reducer.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Canonicalized telemetry `rosterKey` values onto the current Telegram-first roster while preserving legacy aliases like `Backup`, `Tony`, and `backup3` so existing local config/team-sync inputs still resolve.
  - Stopped Hermes context/gateway adapters from auto-reading unrelated default logs when a source only configured the other telemetry leg, keeping runtime tests and merged office-event feeds hermetic.
  - Updated regression coverage to assert canonical roster ids/labels and verified the full suite, typecheck, and production build all pass.
- Blockers:
  - None for this slice.

## 2026-05-29T20:18:50+10:00
- Slice: gateway-derived thinking/waiting telemetry events
- Files changed:
  - `README.md`
  - `lib/hermesGatewayOfficeAdapter.ts`
  - `lib/__tests__/hermesGatewayOfficeAdapter.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Inserted a short synthetic `agent_waiting` / `Thinking · ...` event immediately after each inbound Telegram gateway line so the office can show a visible thinking state before `response ready` arrives.
  - Kept the derived waiting events on the same stable gateway source key with deterministic ids/ordering, preserving the existing poll dedupe behavior and chat-label continuity.
  - Extended gateway adapter coverage and README notes to document/verify the inbound → thinking → reply sequence.
- Blockers:
  - None for this slice.

## 2026-05-29T20:29:42+10:00
- Slice: shared recent-activity source labeling
- Files changed:
  - `components/hud/AgentStatusBoard.tsx`
  - `lib/officeEvents.ts`
  - `lib/__tests__/officeEvents.test.ts`
- Commands run:
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Moved recent-activity headline/meta/detail formatting into shared office-event helpers so the timeline uses the same actor/source/detail logic everywhere instead of ad-hoc UI-only strings.
  - Added readable source labels like `Telegram gateway`, `Hermes context`, and `Team sync`, and expanded the timeline meta line to include source plus chat/profile/bot identity context.
  - Added regression coverage for the new shared event-format helpers and verified the suite, typecheck, and production build all pass.
- Blockers:
  - None for this slice.

## 2026-05-29T20:39:59+10:00
- Slice: office-events write-auth hardening
- Files changed:
  - `app/api/office-events/route.ts`
  - `app/api/office-events/route.test.ts`
  - `README.md`
- Commands run:
  - `pnpm vitest app/api/office-events/route.test.ts --run` ❌ (expected RED before implementation)
  - `pnpm vitest app/api/office-events/route.test.ts --run` ✅
  - `pnpm test -- --runInBand` ✅
  - `pnpm typecheck` ✅
  - `pnpm build` ✅
- Result:
  - Added optional bearer-token protection for `POST /api/office-events` via `TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN`, keeping local/demo writes open by default while hardening real external event writers.
  - Added direct route coverage proving unauthorized writers now get `401` and authorized writers still append normalized office events successfully.
  - Documented the optional auth header in the README office-events contract notes.
- Blockers:
  - None for this slice.
