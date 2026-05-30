import { describe, expect, it } from "vitest";
import {
  deriveFlagsFromOfficeEvent,
  deriveRuntimeFlags,
  extractContextMetrics,
  signalFlagsToEmote,
} from "../agentSignals";
import { normalizeOfficeEvent } from "../officeEvents";
import type { SeatState } from "@/types/game";

function makeSeat(overrides: Partial<SeatState> = {}): SeatState {
  return {
    seatId: "seat-1",
    label: "Backup",
    seatType: "agent",
    assigned: true,
    status: "running",
    startedAt: "2026-05-29T00:00:00.000Z",
    lastActivityAt: "2026-05-29T00:00:00.000Z",
    ...overrides,
  };
}

describe("agentSignals", () => {
  it("derives alert/context/delay/stuck flags from office metadata", () => {
    const event = normalizeOfficeEvent({
      kind: "telegram_handoff",
      actorLabel: "Backup",
      message: "Context 88% and stream delayed",
      metadata: {
        contextRatio: 0.88,
        delayMs: 120_000,
        processAgeMs: 700_000,
      },
    });

    expect(deriveFlagsFromOfficeEvent(event)).toEqual([
      "alert",
      "high_context",
      "delayed_stream",
      "stuck_process",
    ]);
    expect(signalFlagsToEmote(["stuck_process"])).toBe("emote:angry");
  });

  it("extracts per-agent context metrics from telemetry events", () => {
    const event = normalizeOfficeEvent({
      kind: "agent_context",
      actorLabel: "Backup",
      metadata: {
        usedTokens: 165_000,
        maxContextTokens: 272_000,
        model: "gpt-5.4",
        updatedAt: "2026-05-29T11:54:54.665Z",
      },
    });

    expect(extractContextMetrics(event)).toEqual({
      usedTokens: 165_000,
      maxContextTokens: 272_000,
      inputTokens: undefined,
      outputTokens: undefined,
      fresh: true,
      model: "gpt-5.4",
      provider: undefined,
      updatedAt: "2026-05-29T11:54:54.665Z",
    });
  });

  it("uses configurable thresholds for context and delay warnings", () => {
    const event = normalizeOfficeEvent({
      kind: "agent_context",
      actorLabel: "Backup",
      metadata: {
        usedTokens: 120,
        maxContextTokens: 200,
        delayMs: 70_000,
      },
    });

    expect(deriveFlagsFromOfficeEvent(event)).toEqual([]);
    expect(
      deriveFlagsFromOfficeEvent(event, { highContextRatio: 0.6, delayedStreamMs: 60_000 }),
    ).toEqual(["high_context", "delayed_stream"]);
  });

  it("derives runtime lag and stuck flags from seat timers", () => {
    const seat = makeSeat();
    const now = Date.parse("2026-05-29T00:11:30.000Z");
    expect(deriveRuntimeFlags(seat, now)).toEqual(["stuck_process", "delayed_stream"]);
  });
});
