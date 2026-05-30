# Minimal Native Telegram Ingress Plan

## Goal

Add the smallest safe **native Telegram webhook ingress** so the office reacts to **real inbound Telegram messages** immediately, without waiting for gateway log parsing, team-sync JSONL, or manual `POST /api/office-events` injection.

## What exists now

Current ingestion is already normalized around `OfficeEvent` and the office UI polls only one surface:

- `app/api/office-events/route.ts`
  - `GET` returns merged office events for the UI.
  - `POST` appends manual events into the runtime JSONL log.
- `lib/officeEventStore.ts`
  - merges manual runtime events + team-sync + Hermes context + Hermes gateway log adapters.
- `lib/officeEvents.ts`
  - already has the right event kinds for Telegram activity: `telegram_message`, `telegram_mention`, `telegram_handoff`, `agent_waiting`, etc.
- `lib/hermesGatewayOfficeAdapter.ts`
  - parses Telegram activity only indirectly from `gateway.log`.

So the lowest-risk approach is **not** to change the polling/UI/event model. Instead, add one new ingress path that converts Telegram webhook updates into the same `OfficeEvent` format and appends them with `appendOfficeEvent()`.

---

## Minimal slice to implement

### New endpoint

Add a dedicated webhook route:

- `app/api/telegram-webhook/[rosterKey]/route.ts`

Reasoning:

- avoids editing the already-dirty `app/api/office-events/route.ts`
- avoids changing existing adapters
- avoids needing Telegram bot identity inside the payload, because the bot is encoded in the URL
- isolates all Telegram-specific auth/parsing logic in one new boundary

### Runtime model

Use explicit Node runtime:

```ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
```

Why:

- `appendOfficeEvent()` writes to the local JSONL runtime log via `fs`
- keeps behavior aligned with existing local-runtime adapters
- avoids accidental Edge deployment incompatibility

---

## Request flow

```text
Telegram Bot API webhook
  -> POST /api/telegram-webhook/:rosterKey
  -> validate rosterKey against lib/telegramRoster.ts
  -> validate Telegram secret header
  -> parse supported Update payloads
  -> map to OfficeEvent(s)
  -> appendOfficeEvent()
  -> office UI sees them on next /api/office-events poll
```

No new datastore, queue, websocket, or background worker is required.

---

## Authentication model

Use Telegram's built-in webhook secret header.

### Env

- `TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET`

### Header check

Require:

- `X-Telegram-Bot-Api-Secret-Token: <secret>`

### Why this is the safest minimal choice

- no change to existing `TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN`
- no need to trust arbitrary callers of `/api/office-events`
- native to Telegram webhooks
- low config burden
- path + secret together gives enough protection for this local runtime pattern

### Bot registration

Each bot registers a unique webhook URL that encodes its roster identity:

- `/api/telegram-webhook/pb0-openclaw-local`
- `/api/telegram-webhook/pb1-hermes-local`
- etc.

That means the runtime does **not** need bot tokens to process inbound updates. Bot tokens are only needed once when calling Telegram `setWebhook` externally or via a separate helper script.

---

## Supported updates in the first slice

Only support the smallest high-value subset:

- `message`
- `edited_message` (optional, can be accepted and treated the same way)

Only map when there is readable content:

- `message.text`
- fallback: `message.caption`

Ignore for now:

- callback queries
- inline queries
- reactions
- polls
- media-only payloads without caption
- membership changes
- channel posts unless explicitly needed

Return `200` with `{ ok: true, ignored: true }` for unsupported updates so Telegram does not keep retrying noise.

---

## Event mapping

### Inbound message -> primary event

Map an inbound Telegram text message to:

```ts
{
  kind: "telegram_message",
  status: "active",
  source: `telegram-webhook:${canonicalRosterKey}`,
  rosterKey,
  actorLabel: roster.label,
  telegramBot: roster.telegramBot,
  profile: roster.profile,
  lane: roster.lane,
  chatLabel,
  message: `Inbox · ${preview}`,
  metadata: {
    direction: "inbound",
    updateId,
    chatId,
    messageId,
    fromId,
    fromUsername,
    chatType,
    rawDate,
  }
}
```

### Synthetic thinking/waiting event

Immediately append a second derived event, mirroring current gateway-adapter behavior:

```ts
{
  kind: "agent_waiting",
  status: "waiting",
  source: `telegram-webhook:${canonicalRosterKey}`,
  ...,
  message: `Thinking · ${preview}`,
  metadata: {
    derivedFrom: primaryEventId,
    direction: "inbound",
    ...
  }
}
```

Why include it:

- preserves current office UX expectations
- visually shows that a real inbound message has put the agent into a working/thinking state
- no UI changes required

### Mentions and handoffs

Do **not** implement mention/handoff classification in this first slice.

Reason:

- it introduces parsing heuristics and branch risk
- plain inbound message visibility is the main missing capability
- existing event kinds remain available for later refinement

---

## Idempotency and duplicate handling

Use stable ids derived from Telegram update data, for example:

- inbound: `telegram-webhook:${rosterKey}:msg:${update_id}`
- synthetic waiting: `telegram-webhook:${rosterKey}:wait:${update_id}`

This matches the existing `readOfficeEvents()` dedupe behavior in `lib/officeEventStore.ts`, where the newest event with the same id wins.

That gives safe replay behavior if Telegram retries the same update.

---

## File boundaries with low merge risk

### New files only

1. `app/api/telegram-webhook/[rosterKey]/route.ts`
   - route handler
   - header auth
   - request parsing
   - call into mapper

2. `lib/telegramWebhookOfficeAdapter.ts`
   - `parseTelegramWebhookUpdate()`
   - `telegramWebhookUpdateToOfficeEvents()`
   - helper functions for preview/chat labels/stable ids

3. `lib/__tests__/telegramWebhookOfficeAdapter.test.ts`
   - payload parsing/mapping coverage

4. `app/api/telegram-webhook/[rosterKey]/route.test.ts`
   - auth + success + ignore-path tests

### Existing files to leave untouched in the minimal slice

- `app/api/office-events/route.ts`
- `lib/officeEventStore.ts`
- `lib/officeEvents.ts`
- UI/HUD/scene files
- existing gateway/team-sync/context adapters

This keeps merge risk low against the current dirty branch.

---

## Suggested endpoint behavior

### Success

- `200 { ok: true, eventsAppended: 2 }`

### Unknown roster key

- `404 { ok: false, error: "Unknown roster key." }`

### Bad secret

- `403 { ok: false, error: "Invalid Telegram webhook secret." }`

### Malformed JSON

- `400 { ok: false, error: "Invalid JSON body." }`

### Unsupported but valid update

- `200 { ok: true, ignored: true }`

Returning `200` on ignored updates is important so Telegram does not retry harmless unsupported payloads.

---

## Webhook setup model

Do not bake setup into runtime request handling.

Minimal safe setup options:

### Option A: operator-managed

Document one `curl` per bot against Telegram `setWebhook`.

### Option B: separate helper script

Later add:

- `scripts/register-telegram-webhooks.mjs`

This script can:

- read bot tokens from env
- map each token to a rosterKey URL
- call Telegram `setWebhook`

This is lower risk than mixing registration logic into app startup or route handlers.

---

## Concrete implementation order

1. Add `lib/telegramWebhookOfficeAdapter.ts`
   - narrow typed parser for Telegram update payloads
   - convert supported updates into 1–2 `OfficeEvent`s
2. Add `app/api/telegram-webhook/[rosterKey]/route.ts`
   - validate roster via `findTelegramRosterEntry()`
   - validate `X-Telegram-Bot-Api-Secret-Token`
   - parse JSON
   - append mapped events via `appendOfficeEvent()`
3. Add route + mapper tests
4. Add small README note with webhook registration example only after code lands

---

## Why this is the right minimal slice

This plan gives the office **true native Telegram ingress** while reusing the current event pipeline end-to-end:

- no UI rewrite
- no event schema rewrite
- no office polling changes
- no risky edits to hot files already being worked on
- no dependency on gateway log parsing for inbound visibility

It is the smallest change that makes the project react to **real Telegram messages directly**.

---

## Non-goals for this slice

Explicitly defer these:

- sending Telegram replies from this route
- replacing Hermes gateway outbound logging
- multi-chat thread modeling
- callback button support
- media transcription/parsing
- signature/IP allowlisting beyond Telegram secret header
- webhook auto-registration on app boot

Those can all layer on later without changing the core ingress boundary above.
