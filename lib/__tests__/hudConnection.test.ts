import { describe, expect, it } from "vitest";
import type { SeatState } from "@/types/game";
import {
  getBottomBarModelLabel,
  getConnectionPanelSubtitle,
  getHudConnectionIndicator,
} from "../hudConnection";

function makeSeat(overrides: Partial<SeatState> = {}): SeatState {
  return {
    seatId: "seat-1",
    label: "Tony",
    seatType: "agent",
    assigned: true,
    status: "empty",
    ...overrides,
  };
}

describe("hudConnection helpers", () => {
  it("reports LAN online when telemetry is present without a manual gateway", () => {
    expect(
      getHudConnectionIndicator(
        "disconnected",
        [makeSeat({ lastActivityAt: "2026-05-29T16:44:30.000Z" })],
        false,
      ),
    ).toEqual({ label: "LAN online · 1/1 active", dot: "green" });
  });

  it("reports LAN degraded when telemetry is stale or warning-heavy", () => {
    expect(
      getHudConnectionIndicator(
        "disconnected",
        [makeSeat({ signalFlags: ["alert"], lastActivityAt: "2026-05-29T16:44:30.000Z" })],
        false,
      ),
    ).toEqual({ label: "LAN degraded · 1/1 active", dot: "yellow" });
  });

  it("stays offline when there is no gateway and no telemetry yet", () => {
    expect(getHudConnectionIndicator("disconnected", [makeSeat()], false)).toEqual({
      label: "Offline",
      dot: "red",
    });
    expect(getConnectionPanelSubtitle("disconnected", [makeSeat()], false)).toBe(
      "No live gateway or Telegram telemetry yet",
    );
  });

  it("keeps gateway copy when a manual gateway is configured", () => {
    expect(getConnectionPanelSubtitle("connected", [makeSeat()], true)).toBe("Online gateway link");
  });

  it("falls back to Telegram office activity when no model name is present", () => {
    expect(
      getBottomBarModelLabel(undefined, [
        makeSeat({ seatId: "a", lastActivityAt: "2026-05-29T16:44:30.000Z" }),
        makeSeat({ seatId: "b", status: "returning" }),
        makeSeat({ seatId: "c", assigned: false }),
      ]),
    ).toBe("Telegram office · 2/2 active");
  });
});
