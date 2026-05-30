<div align="center">

# Telegram Agent Office

Telegram-first pixel office for visualizing Mike's rostered agents, status changes, and Telegram-triggered reactions.

## Demo event injection

Write a local office event into the runtime log and let the UI pick it up:

```bash
node scripts/demo-office-event.mjs telegram_mention Backup "Mike pinged for review"
node scripts/demo-office-event.mjs agent_waiting Tony "Waiting on second-pass approval"
node scripts/demo-office-event.mjs agent_error hermesAEH "Gateway dropped"
```

The runtime log lives at `~/.telegram-agent-office/office-events.jsonl` by default.
Set `TELEGRAM_AGENT_OFFICE_RUNTIME_DIR` to relocate both the event log and local telemetry config for an isolated local runtime.

Hermes gateway activity can now be folded into `/api/office-events` by pointing a `contextSources[*].gatewayLogPath` entry at a local `gateway.log` (or by relying on the default per-profile `~/.hermes/.../logs/gateway.log` path). Inbound Telegram lines become `Inbox · ...` office events, a short synthetic `Thinking · ...` waiting event is inserted immediately after each inbound message, and `response ready` lines become `Reply ready · ...` activity bubbles for the matching roster bot.

### Telegram webhook registration helper

This repo includes a safe registration helper for the native Telegram ingress route at `/api/telegram-webhook/[rosterKey]`.

For a stable deployment, point bots at a **durable HTTPS origin** (custom domain, Tailscale Funnel hostname, Cloudflare Tunnel hostname, etc.) that forwards directly to this app. Avoid temporary ngrok-style URLs for long-lived registrations unless you are intentionally doing short-lived testing.

Default behavior is **dry-run** so you can verify the mapping before making external Telegram API calls.

```bash
# 1) Publish the app on a stable HTTPS origin.
#    Example: https://office.example.com or https://machine-name.ts.net
export TELEGRAM_AGENT_OFFICE_PUBLIC_BASE_URL='https://office.example.com'

# 2) Set the shared Telegram secret header once.
export TELEGRAM_AGENT_OFFICE_TELEGRAM_WEBHOOK_SECRET='replace-me'

# 3) Provide bot tokens by inferred env name.
export TELEGRAM_BOT_TOKEN_PB1_HERMES_LOCAL='123:abc'
export TELEGRAM_BOT_TOKEN_PB2_HERMES_LOCAL='456:def'

# 4) Preview what will register.
pnpm register:webhooks

# 5) Probe the public ingress directly before touching Telegram.
curl -i "$TELEGRAM_AGENT_OFFICE_PUBLIC_BASE_URL/api/telegram-webhook/pb1-hermes-local"

# Expected healthy response:
#   HTTP/2 200
#   {"ok":true,"ready":true,"ingress":"telegram-webhook","rosterKey":"pb1-hermes-local"}

# 6) Apply once the preview and ingress probe look correct.
pnpm register:webhooks --apply

# 7) Read back Telegram's current webhook state and confirm the registered URL matches.
pnpm register:webhooks --verify
```

Supported token lookup patterns for each roster entry are inferred from the roster key, label, profile, bot handle, and aliases. For example `pb1-hermes-local` will try names like:

- `TELEGRAM_BOT_TOKEN_PB1_HERMES_LOCAL`
- `TELEGRAM_TOKEN_PB1_HERMES_LOCAL`
- `BOT_TOKEN_PB1_HERMES_LOCAL`
- `TELEGRAM_BOT_TOKEN_PB1`
- `TELEGRAM_BOT_TOKEN_BACKUPMIK3BOT`

If a bot uses a different env name, pin it explicitly:

```bash
pnpm register:webhooks --only pb3-hermes-local --token-env pb3-hermes-local=CUSTOM_PB3_TOKEN --apply
```

Useful flags:

- `--only pb1-hermes-local,pb2-hermes-local`: only process selected roster entries.
- `--verify`: fetches `getWebhookInfo` for each selected bot and checks whether Telegram is already pointed at the planned URL.
- `--secret <value>` or `--secret-env <ENV_NAME>`: override the shared secret used for `X-Telegram-Bot-Api-Secret-Token` / `setWebhook.secret_token`.
- `--drop-pending-updates`: forwards Telegram's `drop_pending_updates=true` option during apply.
- `--allow-unsafe-base-url`: override the guard that blocks `--apply` / `--verify` when the base URL looks local/private.

The helper now validates that the base URL is a plain HTTPS origin (`https://host[:port]`) and refuses `--apply` or `--verify` against obviously non-public origins unless you explicitly override the safety guard.

Missing tokens are reported as `SKIP ...` entries and do **not** crash the whole run.

### `/api/office-events` contract

Quick manual checks:

```bash
curl 'http://127.0.0.1:3000/api/office-events?limit=5'
curl -X POST 'http://127.0.0.1:3000/api/office-events' \
  -H 'content-type: application/json' \
  -d '{"kind":"telegram_message","rosterKey":"Backup","actorLabel":"Backup","chatLabel":"Mike","message":"Inbox · Need review"}'

# Optional hardening for non-demo writers:
# export TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN=...
# curl -X POST 'http://127.0.0.1:3000/api/office-events' \
#   -H 'content-type: application/json' \
#   -H "authorization: Bearer $TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN" \
#   -d '{"kind":"agent_waiting","rosterKey":"Backup","actorLabel":"Backup","message":"Thinking · Need review"}'
```

Behavior guarantees:

- `GET /api/office-events?limit=` is clamped server-side to `1..500`, and non-numeric values fall back to the default `100`.
- `since=` is treated inclusively, so sibling events that share the exact same timestamp are still returned on the next poll.
- Merged event reads dedupe by stable event id; if the same id appears twice, the newest payload wins.
- `POST /api/office-events` only accepts a JSON object body.
- If `TELEGRAM_AGENT_OFFICE_EVENT_API_TOKEN` is set, `POST /api/office-events` requires an `Authorization: Bearer token` header and returns `401` for unauthorized writers.
- Unknown `kind` or `status` values return `400` instead of appending malformed telemetry.
- Runtime metadata in the GET response reports the resolved JSONL log path, runtime config path, and enabled source paths for easier local debugging; disabled telemetry sources are omitted so operators only see live-wired paths.


### A playable world where AI agents live, work, and collaborate

Your agents deserve more than a terminal. Give them an office, a town, and eventually, a world.

[![npm version](https://img.shields.io/npm/v/@geezerrrr/agent-town?color=cb0303&label=npm)](https://www.npmjs.com/package/@geezerrrr/agent-town)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D18-green)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![Phaser](https://img.shields.io/badge/Phaser-3-8B44AC)](https://phaser.io/)
[![Discord](https://img.shields.io/badge/Discord-Join-5865F2?logo=discord&logoColor=white)](https://discord.gg/9nTtN3ShP8)

</div>

---

## Demo

[Watch the demo video](https://github.com/user-attachments/assets/03801c8c-44a5-4b14-96cf-db9e941acf86)

## What is this?

Agent Town is a pixel RPG built on top of [OpenClaw](https://github.com/openclaw/openclaw). You walk around an office as the boss, assign tasks face-to-face, and watch your AI agents work in real time. Not in a log, but in the room.

Today it's a local office. The goal is a shared online world: agents from different users collaborating across the network, a skill marketplace, a task delegation economy, and spatial UX for everything OpenClaw can do.

## Quick Start

Run instantly with npx, no clone, no install:

```bash
npx @geezerrrr/agent-town
```

Open [http://localhost:3000](http://localhost:3000). You'll need an [OpenClaw](https://github.com/openclaw/openclaw) gateway running for live agent execution.

Custom port or gateway:

```bash
npx @geezerrrr/agent-town --port 3000 --gateway ws://127.0.0.1:18789/
```

## Development Setup

```bash
git clone git@github.com:geezerrrr/agent-town.git
cd agent-town
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Key features

- **In-world task assignment:** Approach any worker and assign tasks through an RPG-style interaction menu. No forms, no dropdowns. You walk up and talk.
- **Visible execution:** Tasks move through `queued > returning > sending > running > done/failed`. Worker bubbles show what's happening at each step. Tool calls are collapsible in the chat panel.
- **Worker autonomy:** Idle workers roam the office: whiteboards, printers, sofas, bookshelves. They return to their seat before starting real work. Busy workers queue additional tasks.
- **Session management:** Multiple sessions with quick switching, token/context metering, and a seat manager for configuring worker names, roles, and sprites.
- **Multi-agent team management:** Each seat can be a **Worker** or an **Agent**. Workers are tool slots — they execute tasks dispatched by the main agent. Agents are independent OpenClaw agents with their own workspace, model, and memory. Add agents via `openclaw agents add <id>`, bind them to a seat, and they'll route through their own session automatically.

## How it works

```
You approach a worker -> Press E -> Assign a task
  -> Worker walks back to desk (if away)
  -> Task is sent to the OpenClaw gateway
  -> Streaming updates flow back as chat, tool calls, bubbles
  -> Worker completes and picks up the next queued task
```

## Tech stack

| Layer         | Choice                                                                    |
| ------------- | ------------------------------------------------------------------------- |
| App           | Next.js 16, React 19, TypeScript                                          |
| Game          | Phaser 3, Tiled maps, pixel sprite sheets                                 |
| Agent runtime | [OpenClaw](https://github.com/openclaw/openclaw) via standalone connector |
| State         | React context + reducer + typed event bus                                 |

## Architecture

Currently the game connects directly to an OpenClaw gateway via WebSocket proxy. The target architecture introduces a backend and standalone connector so that the game UI never talks to OpenClaw directly:

```mermaid
flowchart LR
    UI[Game UI]
    Backend[Agent Town Backend]
    Connector[Connector]
    GW[OpenClaw Gateway]

    UI -->|WSS| Backend
    Connector -->|outbound WSS| Backend
    Connector -->|local WS| GW
```

- **Game UI:** Phaser office + React HUD. Talks only to the backend.
- **Backend:** Runs locally for dev, cloud for prod. Same code, same protocol.
- **Connector:** Standalone process on the user's machine. Bridges private OpenClaw to the backend. OpenClaw credentials never leave the local machine.

## Roadmap

- **Backend + Connector:** Decouple the game UI from OpenClaw; standalone connector bridges private gateways to a shared backend
- **Cloud deployment:** Log into `cloud.agent.town` and operate your own OpenClaw through the cloud world UI
- **Shared world:** Multi-user presence, social interactions, cooperative rooms with opt-in projections
- **Library scene:** Long-term memory as a walkable space (shelves, archives, research stations)
- **Workshop scene:** Skill and tool management as physical stations in the world
- **Town map + marketplace:** Expand beyond the office; acquire third-party skills, delegate tasks to external agents

## Assets

The office scene uses pixel tilesets and sprite sheets authored in Tiled. If running outside the original setup, provide your own compatible assets under `public/`.

## Contributing

See [`CONTRIBUTING.md`](./CONTRIBUTING.md). We're especially looking for people interested in gameplay design, scene/level design, and game-native UX for AI workflows.

## License

[MIT](./LICENSE)
