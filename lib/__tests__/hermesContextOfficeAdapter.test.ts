import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  getHermesContextSourcePaths,
  readHermesContextOfficeEvents,
} from "../hermesContextOfficeAdapter";
import { getOfficeConfigPath } from "../officeConfig";

const ORIGINAL_HOME = process.env.HOME;

function withTempRuntime() {
  const homeDir = mkdtempSync(path.join(os.tmpdir(), "office-home-"));
  const runtimeDir = path.join(homeDir, ".telegram-agent-office-test");
  process.env.HOME = homeDir;
  process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeDir;
  mkdirSync(runtimeDir, { recursive: true });
  return { homeDir, runtimeDir };
}

afterEach(() => {
  const homeDir = process.env.HOME;
  if (typeof ORIGINAL_HOME === "string") {
    process.env.HOME = ORIGINAL_HOME;
  } else {
    delete process.env.HOME;
  }
  delete process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  if (homeDir?.includes("office-home-")) rmSync(homeDir, { recursive: true, force: true });
});

describe("hermes context office adapter", () => {
  it("reads configured agent logs into normalized office events", async () => {
    const { homeDir } = withTempRuntime();
    const agentLogPath = path.join(homeDir, "logs", "backup-agent.log");
    mkdirSync(path.dirname(agentLogPath), { recursive: true });

    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify(
        {
          thresholds: {
            highContextRatio: 0.8,
            delayedStreamMs: 90_000,
            stuckProcessMs: 600_000,
          },
          contextSources: [
            {
              rosterKey: "backup",
              hermesProfile: "default",
              agentLogPath,
              enabled: true,
            },
          ],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    writeFileSync(
      agentLogPath,
      [
        "2026-05-29 11:50:00,000 INFO [session-alpha] agent.context_monitor: Preflight compression: ~165,000 tokens queued (model gpt-5.4, ctx 272,000)",
        "2026-05-29 11:52:00,000 INFO [session-alpha] agent.conversation_loop: API call #7: model=gpt-5.4 provider=openai in=4,200 out=510 total=167,300 latency=5.2s",
        "2026-05-29 11:53:00,000 WARNING [session-alpha] agent.context_monitor: runtime context too small model=gpt-5.4 runtime_context=128,000 estimated_request_tokens=140,000",
        "2026-05-29 11:54:00,000 INFO [session-alpha] agent.tool_executor: tool search_files completed (12ms)",
      ].join("\n"),
      "utf8",
    );

    const events = await readHermesContextOfficeEvents();
    expect(events).toHaveLength(4);

    expect(events[0]).toMatchObject({
      kind: "agent_context",
      status: "idle",
      rosterKey: "pb1-hermes-local",
      actorLabel: "pB1",
      source: "hermes-context:pb1-hermes-local",
      metadata: {
        usedTokens: 165000,
        maxContextTokens: 272000,
        contextRatio: 165000 / 272000,
        model: "gpt-5.4",
        contextOnly: true,
      },
    });

    expect(events[1]).toMatchObject({
      kind: "agent_status",
      status: "active",
      message: "API call #7 · gpt-5.4 · 5.2s",
      metadata: {
        inputTokens: 4200,
        outputTokens: 510,
        usedTokens: 167300,
        provider: "openai",
        contextOnly: false,
      },
    });

    expect(events[2]).toMatchObject({
      kind: "agent_warning",
      status: "warning",
      message: "pB1 context pressure",
      metadata: {
        usedTokens: 140000,
        maxContextTokens: 128000,
      },
    });

    expect(events[3]).toMatchObject({
      kind: "agent_status",
      status: "active",
      message: "Tool search_files completed · 12ms",
      metadata: {
        contextOnly: false,
        logPath: agentLogPath,
      },
    });
  });

  it("reports only enabled source paths", async () => {
    const { homeDir } = withTempRuntime();
    const agentLogPath = path.join(homeDir, "logs", "backup-agent.log");

    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify(
        {
          thresholds: {
            highContextRatio: 0.8,
            delayedStreamMs: 90_000,
            stuckProcessMs: 600_000,
          },
          contextSources: [
            {
              rosterKey: "backup",
              hermesProfile: "default",
              agentLogPath,
              enabled: true,
            },
            {
              rosterKey: "hermes2",
              hermesProfile: "generalist1",
              enabled: false,
            },
          ],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    await expect(getHermesContextSourcePaths()).resolves.toEqual({
      "hermes-context:pb1-hermes-local": agentLogPath,
    });
  });

  it("keeps same-timestamp Hermes context events visible at the polling cursor", async () => {
    const { homeDir } = withTempRuntime();
    const agentLogPath = path.join(homeDir, "logs", "backup-agent.log");
    mkdirSync(path.dirname(agentLogPath), { recursive: true });

    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify(
        {
          thresholds: {
            highContextRatio: 0.8,
            delayedStreamMs: 90_000,
            stuckProcessMs: 600_000,
          },
          contextSources: [
            {
              rosterKey: "backup",
              hermesProfile: "default",
              agentLogPath,
              enabled: true,
            },
          ],
        },
        null,
        2,
      )}\n`,
      "utf8",
    );

    writeFileSync(
      agentLogPath,
      [
        "2026-05-29 11:52:00,000 INFO [session-alpha] agent.conversation_loop: API call #7: model=gpt-5.4 provider=openai in=4,200 out=510 total=167,300 latency=5.2s",
        "2026-05-29 11:52:00,000 INFO [session-alpha] agent.tool_executor: tool search_files completed (12ms)",
      ].join("\n"),
      "utf8",
    );

    const events = await readHermesContextOfficeEvents({ since: "2026-05-29T11:52:00.000Z" });
    expect(events).toHaveLength(2);
    expect(events.map((event) => event.message)).toEqual([
      "API call #7 · gpt-5.4 · 5.2s",
      "Tool search_files completed · 12ms",
    ]);
  });
});
