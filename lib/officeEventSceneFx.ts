import type { OfficeEvent } from "./officeEvents";

export type OfficeEventSceneFxKind = "waiting_beacon" | "warning_beacon" | "error_beacon";

export interface OfficeEventSceneFxSpec {
  kind: OfficeEventSceneFxKind;
  color: number;
  alpha: number;
  duration: number;
  scale: number;
  repeats: number;
}

const OFFICE_EVENT_SCENE_FX: Record<OfficeEventSceneFxKind, OfficeEventSceneFxSpec> = {
  waiting_beacon: {
    kind: "waiting_beacon",
    color: 0x38bdf8,
    alpha: 0.22,
    duration: 260,
    scale: 1.36,
    repeats: 2,
  },
  warning_beacon: {
    kind: "warning_beacon",
    color: 0xf59e0b,
    alpha: 0.28,
    duration: 220,
    scale: 1.42,
    repeats: 3,
  },
  error_beacon: {
    kind: "error_beacon",
    color: 0xef4444,
    alpha: 0.32,
    duration: 180,
    scale: 1.52,
    repeats: 4,
  },
};

export function getOfficeEventSceneFx(event: OfficeEvent): OfficeEventSceneFxSpec | null {
  switch (event.kind) {
    case "agent_waiting":
      return OFFICE_EVENT_SCENE_FX.waiting_beacon;
    case "agent_warning":
      return OFFICE_EVENT_SCENE_FX.warning_beacon;
    case "agent_error":
      return OFFICE_EVENT_SCENE_FX.error_beacon;
    default:
      return null;
  }
}
