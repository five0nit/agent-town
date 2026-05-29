import { describe, expect, it } from "vitest";
import { countSeatStatuses, formatSeatStatusLabel, getSeatStatusTone } from "../agentStatus";
import type { SeatState } from "@/types/game";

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

describe("agentStatus helpers", () => {
  it("maps raw seat states into at-a-glance tones", () => {
    expect(getSeatStatusTone(makeSeat({ status: "running" }))).toBe("active");
    expect(getSeatStatusTone(makeSeat({ status: "returning" }))).toBe("warning");
    expect(getSeatStatusTone(makeSeat({ status: "failed" }))).toBe("error");
    expect(getSeatStatusTone(makeSeat({ status: "done" }))).toBe("idle");
    expect(getSeatStatusTone(makeSeat({ assigned: false }))).toBe("vacant");
  });

  it("formats labels for the simplified status model", () => {
    expect(formatSeatStatusLabel(makeSeat({ status: "running" }))).toBe("active");
    expect(formatSeatStatusLabel(makeSeat({ status: "empty" }))).toBe("idle");
  });

  it("counts agents by simplified tone", () => {
    expect(
      countSeatStatuses([
        makeSeat({ seatId: "a", status: "running" }),
        makeSeat({ seatId: "b", status: "returning" }),
        makeSeat({ seatId: "c", status: "failed" }),
        makeSeat({ seatId: "d", status: "empty" }),
      ]),
    ).toEqual({ active: 1, idle: 1, warning: 1, error: 1, vacant: 0 });
  });
});
