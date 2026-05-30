import { mkdir, readFile, writeFile } from "node:fs/promises";
import { DEFAULT_OFFICE_CONFIG, type OfficeConfig } from "./officeConfigSchema";
import { getOfficeRuntimeDir, getOfficeRuntimePath } from "./officeRuntime";
import { canonicalTelegramRosterKey } from "./telegramRoster";

function finiteNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function normalizeContextSources(raw: unknown): OfficeConfig["contextSources"] {
  if (!Array.isArray(raw)) return DEFAULT_OFFICE_CONFIG.contextSources;

  const normalized: OfficeConfig["contextSources"] = [];

  for (const source of raw) {
    if (!source || typeof source !== "object") continue;
    const rosterKey = typeof source.rosterKey === "string" ? source.rosterKey.trim() : "";
    if (!rosterKey) continue;

    normalized.push({
      rosterKey: canonicalTelegramRosterKey(rosterKey),
      profileAlias: typeof source.profileAlias === "string" ? source.profileAlias : undefined,
      hermesProfile: typeof source.hermesProfile === "string" ? source.hermesProfile : undefined,
      agentLogPath: typeof source.agentLogPath === "string" ? source.agentLogPath : undefined,
      gatewayLogPath: typeof source.gatewayLogPath === "string" ? source.gatewayLogPath : undefined,
      enabled: typeof source.enabled === "boolean" ? source.enabled : true,
    });
  }

  return normalized;
}

function normalizeConfig(raw: unknown): OfficeConfig {
  const defaults = DEFAULT_OFFICE_CONFIG;
  const parsed = (raw && typeof raw === "object" ? raw : {}) as Partial<OfficeConfig>;
  const thresholds = (parsed.thresholds ?? {}) as Partial<OfficeConfig["thresholds"]>;
  const contextSources = normalizeContextSources(parsed.contextSources);

  return {
    thresholds: {
      highContextRatio:
        finiteNumber(thresholds.highContextRatio) ?? defaults.thresholds.highContextRatio,
      delayedStreamMs:
        finiteNumber(thresholds.delayedStreamMs) ?? defaults.thresholds.delayedStreamMs,
      stuckProcessMs: finiteNumber(thresholds.stuckProcessMs) ?? defaults.thresholds.stuckProcessMs,
    },
    contextSources,
  };
}

export function getOfficeConfigPath() {
  return getOfficeRuntimePath("config.json");
}

export async function loadOfficeConfig(): Promise<OfficeConfig> {
  const runtimeDir = getOfficeRuntimeDir();
  const configPath = getOfficeConfigPath();
  await mkdir(runtimeDir, { recursive: true });
  try {
    const raw = await readFile(configPath, "utf8");
    return normalizeConfig(JSON.parse(raw));
  } catch {
    const config = DEFAULT_OFFICE_CONFIG;
    await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
    return config;
  }
}
