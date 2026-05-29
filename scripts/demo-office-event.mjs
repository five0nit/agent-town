#!/usr/bin/env node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const [, , kind = "telegram_message", actor = "Backup", ...rest] = process.argv;
const message = rest.join(" ") || `${actor} demo event`;
const runtimeDir =
  process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR ||
  path.join(os.homedir(), ".telegram-agent-office");
const logPath = path.join(runtimeDir, "office-events.jsonl");

const roster = {
  Tony: { rosterKey: "tony", telegramBot: "@Miketest4bot", profile: "pB0", lane: "OpenClaw" },
  Backup: { rosterKey: "backup", telegramBot: "@Backupmik3bot", profile: "pB1", lane: "Hermes" },
  Hermes2: { rosterKey: "hermes2", telegramBot: "@Hermes2bitbot", profile: "pB2", lane: "Hermes" },
  Backup3: { rosterKey: "backup3", telegramBot: "@Backup3bitbot", profile: "pB3", lane: "Hermes" },
  Aehbot1: { rosterKey: "aehbot1", telegramBot: "@Aehbot1bot", profile: "wB0", lane: "Work Mac" },
  hermesAEH: {
    rosterKey: "hermes-aeh",
    telegramBot: "@hermesAEHbot",
    profile: "wB1",
    lane: "Work Mac",
  },
  hermeswork2: {
    rosterKey: "hermeswork2",
    telegramBot: "@hermeswork2bot",
    profile: "wB2",
    lane: "Work Mac",
  },
};

const entry = roster[actor] || { rosterKey: actor.toLowerCase(), profile: actor };
const ts = new Date().toISOString();
const statusByKind = {
  telegram_message: "active",
  telegram_mention: "active",
  telegram_handoff: "active",
  agent_waiting: "waiting",
  agent_warning: "warning",
  agent_error: "error",
  agent_idle: "idle",
  agent_status: "idle",
};

const event = {
  id: `office_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  ts,
  kind,
  status: statusByKind[kind] || "idle",
  source: "demo-script",
  actorLabel: actor,
  message,
  ...entry,
};

await fs.mkdir(runtimeDir, { recursive: true });
await fs.appendFile(
  logPath,
  `${JSON.stringify(event)}
`,
  "utf8",
);
console.log(JSON.stringify({ ok: true, logPath, event }, null, 2));
