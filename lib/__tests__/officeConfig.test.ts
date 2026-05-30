import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadOfficeConfig, getOfficeConfigPath } from "../officeConfig";
import { DEFAULT_OFFICE_CONFIG, DEFAULT_OFFICE_THRESHOLDS } from "../officeConfigSchema";

function withTempRuntime() {
  const runtimeDir = mkdtempSync(path.join(os.tmpdir(), "office-config-"));
  process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeDir;
  return runtimeDir;
}

afterEach(() => {
  const runtimeDir = process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  delete process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR;
  if (runtimeDir) rmSync(runtimeDir, { recursive: true, force: true });
});

describe("office config", () => {
  it("follows the active runtime root across env changes", async () => {
    const runtimeA = withTempRuntime();
    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify({
        thresholds: { highContextRatio: 0.92, delayedStreamMs: 60_000, stuckProcessMs: 300_000 },
        contextSources: [{ rosterKey: "backup", hermesProfile: "default", enabled: true }],
      })}\n`,
      "utf8",
    );

    await expect(loadOfficeConfig()).resolves.toMatchObject({
      thresholds: expect.objectContaining({ highContextRatio: 0.92 }),
      contextSources: [expect.objectContaining({ rosterKey: "pb1-hermes-local" })],
    });

    const runtimeB = withTempRuntime();
    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify({
        thresholds: { highContextRatio: 0.41, delayedStreamMs: 120_000, stuckProcessMs: 900_000 },
        contextSources: [{ rosterKey: "backup3", hermesProfile: "generalist2", enabled: false }],
      })}\n`,
      "utf8",
    );

    expect(getOfficeConfigPath()).toBe(path.join(runtimeB, "config.json"));
    await expect(loadOfficeConfig()).resolves.toMatchObject({
      thresholds: expect.objectContaining({ highContextRatio: 0.41 }),
      contextSources: [expect.objectContaining({ rosterKey: "pb3-hermes-local", enabled: false })],
    });

    process.env.TELEGRAM_AGENT_OFFICE_RUNTIME_DIR = runtimeA;
    await expect(loadOfficeConfig()).resolves.toMatchObject({
      thresholds: expect.objectContaining({ highContextRatio: 0.92 }),
    });
  });

  it("normalizes malformed thresholds and context sources without crashing", async () => {
    withTempRuntime();
    writeFileSync(
      getOfficeConfigPath(),
      `${JSON.stringify({
        thresholds: { highContextRatio: "0.95", delayedStreamMs: Number.NaN },
        contextSources: [null, { rosterKey: "   " }, { rosterKey: "backup", enabled: "yes" }],
      })}\n`,
      "utf8",
    );

    await expect(loadOfficeConfig()).resolves.toEqual({
      thresholds: {
        highContextRatio: DEFAULT_OFFICE_THRESHOLDS.highContextRatio,
        delayedStreamMs: DEFAULT_OFFICE_THRESHOLDS.delayedStreamMs,
        stuckProcessMs: DEFAULT_OFFICE_THRESHOLDS.stuckProcessMs,
      },
      contextSources: [
        {
          rosterKey: "pb1-hermes-local",
          profileAlias: undefined,
          hermesProfile: undefined,
          agentLogPath: undefined,
          gatewayLogPath: undefined,
          enabled: true,
        },
      ],
    });
  });

  it("writes default config when none exists", async () => {
    withTempRuntime();
    await expect(loadOfficeConfig()).resolves.toEqual(DEFAULT_OFFICE_CONFIG);
  });
});
