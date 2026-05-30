import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  appendOfficeEvent,
  getOfficeEventLogPath,
  getOfficeEventSourcePaths,
  readOfficeEvents,
} from "../officeEventStore";
import { getOfficeConfigPath } from "../officeConfig";

function withTempRuntime() {
  const runtimeDir = mkdtempSync(path.join(os.tmpdir(), "office-runtime-"));
  const teamSyncDir = mkdtempSync(path.join(os.tmpdir(), "office-team-sync-"));
  process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeDir;
  process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR = teamSyncDir;
  writeFileSync(
    getOfficeConfigPath(),
    `${JSON.stringify({
      thresholds: { highContextRatio: 0.8, delayedStreamMs: 90_000, stuckProcessMs: 600_000 },
      contextSources: [],
    })}\n`,
    "utf8",
  );
  return { runtimeDir, teamSyncDir };
}

afterEach(() => {
  const runtimeDir = process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  const teamSyncDir = process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR;
  delete process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  delete process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR;
  if (runtimeDir) rmSync(runtimeDir, { recursive: true, force: true });
  if (teamSyncDir) rmSync(teamSyncDir, { recursive: true, force: true });
});

describe("office event store", () => {
  it("resolves the manual event log from the current runtime root", async () => {
    const { runtimeDir: runtimeA, teamSyncDir: teamSyncA } = withTempRuntime();
    await appendOfficeEvent({
      id: "manual-a",
      ts: "2026-05-29T03:00:00.000Z",
      kind: "agent_status",
      actorLabel: "Backup",
      rosterKey: "backup",
      message: "runtime A",
    });

    expect(getOfficeEventLogPath()).toBe(path.join(runtimeA, "office-events.jsonl"));

    const { runtimeDir: runtimeB } = withTempRuntime();
    await appendOfficeEvent({
      id: "manual-b",
      ts: "2026-05-29T03:05:00.000Z",
      kind: "agent_status",
      actorLabel: "Backup",
      rosterKey: "backup",
      message: "runtime B",
    });

    expect(getOfficeEventLogPath()).toBe(path.join(runtimeB, "office-events.jsonl"));

    process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeA;
    process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR = teamSyncA;
    await expect(readOfficeEvents({ limit: 500 })).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "manual-a", message: "runtime A" })]),
    );

    process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeB;
    await expect(readOfficeEvents({ limit: 500 })).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: "manual-b", message: "runtime B" })]),
    );
  });

  it("reports manual source paths from the active runtime root", async () => {
    const { runtimeDir } = withTempRuntime();
    await expect(getOfficeEventSourcePaths()).resolves.toMatchObject({
      manual: path.join(runtimeDir, "office-events.jsonl"),
    });
  });

  it("keeps same-timestamp manual events visible across polling cursors", async () => {
    withTempRuntime();
    await appendOfficeEvent({
      id: "manual-a",
      ts: "2026-05-29T03:00:00.000Z",
      kind: "agent_status",
      actorLabel: "Backup",
      rosterKey: "backup",
      message: "first event",
    });
    await appendOfficeEvent({
      id: "manual-b",
      ts: "2026-05-29T03:00:00.000Z",
      kind: "agent_status",
      actorLabel: "Backup",
      rosterKey: "backup",
      message: "second event",
    });

    await expect(
      readOfficeEvents({ since: "2026-05-29T03:00:00.000Z", limit: 500 }),
    ).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "manual-a", message: "first event" }),
        expect.objectContaining({ id: "manual-b", message: "second event" }),
      ]),
    );
  });

  it("merges Hermes gateway log events into the office event feed", async () => {
    const { runtimeDir } = withTempRuntime();
    const gatewayLogPath = path.join(runtimeDir, "backup-gateway.log");
    writeFileSync(
      gatewayLogPath,
      "2099-05-29 03:10:00,000 INFO gateway.run: inbound message: platform=telegram user=Mike chat=1 msg='check in'\n",
      "utf8",
    );
    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify({
        thresholds: { highContextRatio: 0.8, delayedStreamMs: 90_000, stuckProcessMs: 600_000 },
        contextSources: [{ rosterKey: "backup", gatewayLogPath, enabled: true }],
      })}\n`,
      "utf8",
    );

    await expect(readOfficeEvents({ limit: 500 })).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: "hermes-gateway:pb1-hermes-local:in:0",
          source: "hermes-gateway:pb1-hermes-local",
          chatLabel: "Mike",
          message: "Inbox · check in",
        }),
      ]),
    );
  });

  it("dedupes repeated event ids and keeps the latest payload", async () => {
    withTempRuntime();
    await appendOfficeEvent({
      id: "shared-event",
      ts: "2026-05-29T03:00:00.000Z",
      kind: "agent_status",
      actorLabel: "Backup",
      rosterKey: "backup",
      message: "older payload",
    });
    await appendOfficeEvent({
      id: "shared-event",
      ts: "2026-05-29T03:01:00.000Z",
      kind: "agent_warning",
      actorLabel: "Backup",
      rosterKey: "backup",
      message: "latest payload",
    });

    await expect(readOfficeEvents({ limit: 500 })).resolves.toEqual([
      expect.objectContaining({
        id: "shared-event",
        kind: "agent_warning",
        message: "latest payload",
      }),
    ]);
  });
});
