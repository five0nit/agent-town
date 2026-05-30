import { describe, expect, it } from "vitest";
import { getOfficeEventSceneFx } from "../officeEventSceneFx";
import type { OfficeEvent } from "../officeEvents";

function makeEvent(kind: OfficeEvent["kind"]): OfficeEvent {
  return {
    id: `evt-${kind}`,
    ts: "2026-05-30T05:30:00.000Z",
    kind,
    status: kind === "agent_error" ? "error" : kind === "agent_waiting" ? "waiting" : "active",
    source: "test",
    message: kind,
  };
}

describe("officeEventSceneFx", () => {
  it("maps waiting, warning, and error office events to transient scene beacons", () => {
    expect(getOfficeEventSceneFx(makeEvent("agent_waiting"))).toMatchObject({
      kind: "waiting_beacon",
      color: 0x38bdf8,
    });
    expect(getOfficeEventSceneFx(makeEvent("agent_warning"))).toMatchObject({
      kind: "warning_beacon",
      color: 0xf59e0b,
    });
    expect(getOfficeEventSceneFx(makeEvent("agent_error"))).toMatchObject({
      kind: "error_beacon",
      color: 0xef4444,
    });
  });

  it("ignores Telegram and neutral office events", () => {
    expect(getOfficeEventSceneFx(makeEvent("telegram_message"))).toBeNull();
    expect(getOfficeEventSceneFx(makeEvent("agent_status"))).toBeNull();
  });
});
