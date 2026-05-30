export interface OfficeThresholds {
  highContextRatio: number;
  delayedStreamMs: number;
  stuckProcessMs: number;
}

export interface OfficeContextSource {
  rosterKey: string;
  profileAlias?: string;
  hermesProfile?: string;
  agentLogPath?: string;
  gatewayLogPath?: string;
  enabled?: boolean;
}

export interface OfficeConfig {
  thresholds: OfficeThresholds;
  contextSources: OfficeContextSource[];
}

export const DEFAULT_OFFICE_THRESHOLDS: OfficeThresholds = {
  highContextRatio: 0.8,
  delayedStreamMs: 90_000,
  stuckProcessMs: 10 * 60 * 1000,
};

export const DEFAULT_OFFICE_CONFIG: OfficeConfig = {
  thresholds: DEFAULT_OFFICE_THRESHOLDS,
  contextSources: [
    { rosterKey: "pb1-hermes-local", profileAlias: "pB1", hermesProfile: "default", enabled: true },
    {
      rosterKey: "pb2-hermes-local",
      profileAlias: "pB2",
      hermesProfile: "generalist1",
      enabled: true,
    },
    {
      rosterKey: "pb3-hermes-local",
      profileAlias: "pB3",
      hermesProfile: "generalist2",
      enabled: true,
    },
  ],
};
