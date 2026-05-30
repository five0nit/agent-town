import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { getOfficeConfigPath } from "../officeConfig";
import {
  getHermesGatewaySourcePaths,
  readHermesGatewayOfficeEvents,
} from "../hermesGatewayOfficeAdapter";

function withTempRuntime() {
  const runtimeDir = mkdtempSync(path.join(os.tmpdir(), "office-gateway-runtime-"));
  process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeDir;
  return runtimeDir;
}

afterEach(() => {
  const runtimeDir = process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  delete process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  if (runtimeDir) rmSync(runtimeDir, { recursive: true, force: true });
});

describe("hermes gateway office adapter", () => {
  it("parses inbound, thinking, and outbound Telegram gateway lines into office events", async () => {
    const runtimeDir = withTempRuntime();
    const gatewayLogPath = path.join(runtimeDir, "backup-gateway.log");
    writeFileSync(
      gatewayLogPath,
      [
        "2026-05-29 04:00:00,000 INFO gateway.run: inbound message: platform=telegram user=Notblue.eth chat=1378707550 msg='status update?'",
        "2026-05-29 04:00:05,000 INFO gateway.run: response ready: platform=telegram chat=1378707550 time=5.0s api_calls=1 response=76 chars",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify({
        thresholds: { highContextRatio: 0.8, delayedStreamMs: 90_000, stuckProcessMs: 600_000 },
        contextSources: [
          { rosterKey: "backup", hermesProfile: "default", gatewayLogPath, enabled: true },
        ],
      })}\n`,
      "utf8",
    );

    await expect(readHermesGatewayOfficeEvents({ limit: 10 })).resolves.toEqual([
      expect.objectContaining({
        id: "hermes-gateway:pb1-hermes-local:in:0",
        kind: "telegram_message",
        rosterKey: "pb1-hermes-local",
        actorLabel: "pB1",
        chatLabel: "Notblue.eth",
        message: "Inbox · status update?",
        metadata: expect.objectContaining({
          direction: "inbound",
          chatId: "1378707550",
          logPath: gatewayLogPath,
        }),
      }),
      expect.objectContaining({
        id: "hermes-gateway:pb1-hermes-local:thinking:0",
        kind: "agent_waiting",
        status: "waiting",
        rosterKey: "pb1-hermes-local",
        actorLabel: "pB1",
        chatLabel: "Notblue.eth",
        message: "Thinking · status update?",
        metadata: expect.objectContaining({
          direction: "inbound",
          chatId: "1378707550",
          logPath: gatewayLogPath,
          derivedFrom: "hermes-gateway:pb1-hermes-local:in:0",
        }),
      }),
      expect.objectContaining({
        id: "hermes-gateway:pb1-hermes-local:out:1",
        kind: "telegram_message",
        rosterKey: "pb1-hermes-local",
        actorLabel: "pB1",
        chatLabel: "Notblue.eth",
        message: "Reply ready · 5s · 1 call · 76 chars",
        metadata: expect.objectContaining({
          direction: "outbound",
          chatId: "1378707550",
          latencySeconds: 5,
        }),
      }),
    ]);
  });

  it("retains the last seen chat label for outbound events after an inclusive since cursor", async () => {
    const runtimeDir = withTempRuntime();
    const gatewayLogPath = path.join(runtimeDir, "backup-gateway.log");
    writeFileSync(
      gatewayLogPath,
      [
        "2026-05-29 03:59:59,000 INFO gateway.run: inbound message: platform=telegram user=Old chat=1 msg='before'",
        "2026-05-29 04:00:00,000 INFO gateway.run: inbound message: platform=telegram user=Boundary chat=1 msg='at boundary'",
        "2026-05-29 04:00:05,000 INFO gateway.run: response ready: platform=telegram chat=1 time=5.0s api_calls=2 response=88 chars",
      ].join("\n"),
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

    await expect(
      readHermesGatewayOfficeEvents({ since: "2026-05-29T04:00:00.000Z", limit: 10 }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: "hermes-gateway:pb1-hermes-local:in:1",
        chatLabel: "Boundary",
        message: "Inbox · at boundary",
      }),
      expect.objectContaining({
        id: "hermes-gateway:pb1-hermes-local:thinking:1",
        chatLabel: "Boundary",
        message: "Thinking · at boundary",
        status: "waiting",
      }),
      expect.objectContaining({
        id: "hermes-gateway:pb1-hermes-local:out:2",
        chatLabel: "Boundary",
        message: "Reply ready · 5s · 2 calls · 88 chars",
      }),
    ]);
  });

  it("derives default gateway-log paths from Hermes profile names when no override is configured", async () => {
    const runtimeDir = withTempRuntime();
    const fakeHome = path.join(runtimeDir, "fake-home");
    const previousHome = process.env.HOME;

    try {
      process.env.HOME = fakeHome;
      writeFileSync(
        getOfficeConfigPath(),
        `${JSON.stringify({
          thresholds: { highContextRatio: 0.8, delayedStreamMs: 90_000, stuckProcessMs: 600_000 },
          contextSources: [
            { rosterKey: "backup", hermesProfile: "default", enabled: true },
            { rosterKey: "backup3", hermesProfile: "generalist2", enabled: true },
          ],
        })}\n`,
        "utf8",
      );

      await expect(getHermesGatewaySourcePaths()).resolves.toEqual({
        "hermes-gateway:pb1-hermes-local": path.join(fakeHome, ".hermes/logs/gateway.log"),
        "hermes-gateway:pb3-hermes-local": path.join(
          fakeHome,
          ".hermes/profiles/generalist2/logs/gateway.log",
        ),
      });
    } finally {
      process.env.HOME = previousHome;
    }
  });

  it("reports gateway log source paths from the active config", async () => {
    const runtimeDir = withTempRuntime();
    const gatewayLogPath = path.join(runtimeDir, "backup-gateway.log");
    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify({
        thresholds: { highContextRatio: 0.8, delayedStreamMs: 90_000, stuckProcessMs: 600_000 },
        contextSources: [
          { rosterKey: "backup", hermesProfile: "default", gatewayLogPath, enabled: true },
          { rosterKey: "hermes2", hermesProfile: "generalist1", enabled: false },
        ],
      })}\n`,
      "utf8",
    );

    await expect(getHermesGatewaySourcePaths()).resolves.toEqual({
      "hermes-gateway:pb1-hermes-local": gatewayLogPath,
    });
  });
});
