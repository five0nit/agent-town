import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { readTeamSyncOfficeEvents } from "../teamSyncOfficeAdapter";

function withTempDir() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "team-sync-office-"));
  mkdirSync(dir, { recursive: true });
  process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR = dir;
  return dir;
}

afterEach(() => {
  const dir = process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR;
  delete process.env.TELEGRAM_AGENT_OFFICE_TEAM_SYNC_DIR;
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe("team-sync office adapter", () => {
  it("maps activity, handoff, and message records into office events", async () => {
    const dir = withTempDir();

    writeFileSync(
      path.join(dir, "activity_feed.jsonl"),
      [
        JSON.stringify({
          ts: "2026-05-29T01:00:00.000Z",
          actor: "Tony",
          project: "hq-routing-health",
          category: "status",
          summary: "HQ smoke routing check passed",
        }),
        JSON.stringify({
          ts: "2026-05-29T01:05:00.000Z",
          actor: "Backup",
          project: "gateway-health",
          category: "blocker",
          summary: "Gateway waiting on reconnect",
        }),
      ].join("\n"),
      "utf8",
    );

    writeFileSync(
      path.join(dir, "handoffs.jsonl"),
      JSON.stringify({
        ts: "2026-05-29T01:10:00.000Z",
        from: "Tony",
        to: "Backup",
        project: "swarm-coordination",
        kind: "handoff",
        summary: "Please verify the fix",
        status: "pending",
      }),
      "utf8",
    );

    writeFileSync(
      path.join(dir, "messages.jsonl"),
      JSON.stringify({
        ts: "2026-05-29T01:15:00.000Z",
        from: "master-control",
        to: "Tony",
        project: "control-room",
        kind: "message",
        text: "New task incoming",
        status: "new",
      }),
      "utf8",
    );

    const events = await readTeamSyncOfficeEvents();
    expect(events).toHaveLength(4);

    expect(events[0]).toMatchObject({
      kind: "agent_status",
      actorLabel: "pB0",
      rosterKey: "pb0-openclaw-local",
      source: "team-sync:activity",
    });

    expect(events[1]).toMatchObject({
      kind: "agent_warning",
      actorLabel: "pB1",
      rosterKey: "pb1-hermes-local",
      source: "team-sync:activity",
    });

    expect(events[2]).toMatchObject({
      kind: "telegram_handoff",
      actorLabel: "pB1",
      rosterKey: "pb1-hermes-local",
      source: "team-sync:handoffs",
      metadata: expect.objectContaining({
        handoffFromRosterKey: "pb0-openclaw-local",
        handoffToRosterKey: "pb1-hermes-local",
        handoffFromLabel: "pB0",
        handoffToLabel: "pB1",
      }),
    });

    expect(events[3]).toMatchObject({
      kind: "telegram_mention",
      actorLabel: "pB0",
      rosterKey: "pb0-openclaw-local",
      source: "team-sync:messages",
    });
    expect(events[3].message).toContain("from master-control");
  });

  it("filters by since and ignores non-roster records", async () => {
    const dir = withTempDir();

    writeFileSync(
      path.join(dir, "activity_feed.jsonl"),
      [
        JSON.stringify({
          ts: "2026-05-29T01:00:00.000Z",
          actor: "UnknownAgent",
          project: "noise",
          category: "status",
          summary: "Ignore me",
        }),
        JSON.stringify({
          ts: "2026-05-29T02:00:00.000Z",
          actor: "Backup",
          project: "hq",
          category: "status",
          summary: "Recovered",
        }),
      ].join("\n"),
      "utf8",
    );

    const events = await readTeamSyncOfficeEvents({ since: "2026-05-29T01:30:00.000Z" });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ actorLabel: "pB1", rosterKey: "pb1-hermes-local" });
  });

  it("keeps same-timestamp roster events visible at the polling cursor", async () => {
    const dir = withTempDir();

    writeFileSync(
      path.join(dir, "activity_feed.jsonl"),
      [
        JSON.stringify({
          ts: "2026-05-29T02:00:00.000Z",
          actor: "Backup",
          project: "hq",
          category: "status",
          summary: "Recovered",
        }),
        JSON.stringify({
          ts: "2026-05-29T02:00:00.000Z",
          actor: "Tony",
          project: "hq",
          category: "status",
          summary: "Second seat update",
        }),
      ].join("\n"),
      "utf8",
    );

    const events = await readTeamSyncOfficeEvents({ since: "2026-05-29T02:00:00.000Z" });
    expect(events).toHaveLength(2);
    expect(events.map((event) => event.rosterKey)).toEqual([
      "pb1-hermes-local",
      "pb0-openclaw-local",
    ]);
  });
});
