import { describe, expect, it } from "vitest";
import {
  agentIdentity,
  countSeatStatuses,
  formatActivityCounterLabel,
  formatContextSummary,
  formatLastActionSummary,
  formatSeatStatusLabel,
  getSeatStatusTone,
} from "../agentStatus";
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
  const now = Date.parse("2026-05-29T16:45:00.000Z");

  it("maps raw seat states into at-a-glance tones with freshness", () => {
    expect(getSeatStatusTone(makeSeat({ status: "running" }), now)).toBe("active");
    expect(getSeatStatusTone(makeSeat({ status: "returning" }), now)).toBe("warning");
    expect(getSeatStatusTone(makeSeat({ status: "failed" }), now)).toBe("error");
    expect(getSeatStatusTone(makeSeat({ lastActivityAt: "2026-05-29T16:44:30.000Z" }), now)).toBe(
      "active",
    );
    expect(getSeatStatusTone(makeSeat({ lastActivityAt: "2026-05-29T16:41:00.000Z" }), now)).toBe(
      "idle",
    );
    expect(getSeatStatusTone(makeSeat({ lastActivityAt: "2026-05-29T16:35:00.000Z" }), now)).toBe(
      "stale",
    );
    expect(getSeatStatusTone(makeSeat({ assigned: false }), now)).toBe("vacant");
  });

  it("formats labels for the freshness-aware status model", () => {
    expect(formatSeatStatusLabel(makeSeat({ status: "running" }), now)).toBe("active");
    expect(
      formatSeatStatusLabel(makeSeat({ lastActivityAt: "2026-05-29T16:35:00.000Z" }), now),
    ).toBe("stale");
    expect(formatSeatStatusLabel(makeSeat({ status: "empty" }), now)).toBe("idle");
  });

  it("counts agents by freshness-aware tone", () => {
    expect(
      countSeatStatuses(
        [
          makeSeat({ seatId: "a", status: "running" }),
          makeSeat({ seatId: "b", status: "returning" }),
          makeSeat({ seatId: "c", status: "failed" }),
          makeSeat({ seatId: "d", lastActivityAt: "2026-05-29T16:44:30.000Z" }),
          makeSeat({ seatId: "e", lastActivityAt: "2026-05-29T16:35:00.000Z" }),
          makeSeat({ seatId: "f", status: "empty" }),
        ],
        now,
      ),
    ).toEqual({ active: 2, idle: 1, stale: 1, warning: 1, error: 1, vacant: 0 });
  });

  it("formats shared roster detail helpers from the freshest available telemetry", () => {
    const seat = makeSeat({
      status: "empty",
      roleTitle: "Research lane",
      startedAt: "2026-05-29T16:10:00.000Z",
      contextMetrics: {
        updatedAt: "2026-05-29T16:42:00.000Z",
        usedTokens: 1800,
        maxContextTokens: 2000,
        fresh: true,
        model: "gpt-test",
        provider: "openai",
      },
      agentConfig: {
        agentId: "agent-backup",
        rosterKey: "backup",
        telegramBot: "@Backupmik3bot",
        profile: "default",
        lane: "telegram",
        sourceKind: "telegram-roster",
      },
    });

    expect(agentIdentity(seat)).toBe("@Backupmik3bot · default · telegram");
    expect(formatContextSummary(seat)).toBe("Context 90% · gpt-test · openai");
    expect(formatLastActionSummary(seat)).toBe("Last action: 2:42:00 am");
    expect(formatActivityCounterLabel(seat, now)).toBe("Idle for 3m");
  });

  it("uses stale and warning elapsed labels when freshness degrades", () => {
    expect(
      formatActivityCounterLabel(
        makeSeat({ status: "running", lastActivityAt: "2026-05-29T16:35:00.000Z" }),
        now,
      ),
    ).toBe("Stale for 10m");
    expect(
      formatActivityCounterLabel(
        makeSeat({ status: "returning", lastActivityAt: "2026-05-29T16:44:00.000Z" }),
        now,
      ),
    ).toBe("Warning for 1m");
  });
});
