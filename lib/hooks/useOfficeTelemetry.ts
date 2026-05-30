import { useEffect, useRef, type Dispatch, type MutableRefObject } from "react";
import { gameEvents } from "@/lib/events";
import { getOfficeEventSceneFx } from "@/lib/officeEventSceneFx";
import {
  officeEventToBubble,
  officeEventToEmote,
  officeEventToSeatPatch,
  officeEventToSnippet,
  resolveSeatForOfficeEvent,
  type OfficeEvent,
} from "@/lib/officeEvents";
import { shouldAnimateOfficeEventReaction } from "@/lib/officeEventReactions";
import {
  deriveFlagsFromOfficeEvent,
  deriveRuntimeFlags,
  extractContextMetrics,
  mergeSignalFlags,
  signalFlagsEqual,
  signalFlagsToEmote,
} from "@/lib/agentSignals";
import type { OfficeConfig } from "@/lib/officeConfigSchema";
import { withBasePath } from "@/lib/utils";
import type { SeatState, TaskItem } from "@/types/game";
import type { Action } from "@/lib/reducer";

const POLL_MS = 3_000;
const FLAG_SWEEP_MS = 15_000;

export function useOfficeTelemetry({
  dispatch,
  seats,
  tasks,
}: {
  dispatch: MutableRefObject<Dispatch<Action>>;
  seats: MutableRefObject<SeatState[]>;
  tasks: MutableRefObject<TaskItem[]>;
}) {
  const sinceRef = useRef<string | undefined>(undefined);
  const seenIdsRef = useRef(new Set<string>());
  const configRef = useRef<OfficeConfig["thresholds"] | undefined>(undefined);

  useEffect(() => {
    async function poll() {
      try {
        const params = new URLSearchParams();
        if (sinceRef.current) params.set("since", sinceRef.current);
        params.set("limit", "100");
        const response = await fetch(withBasePath(`/api/office-events?${params.toString()}`), {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          events?: OfficeEvent[];
          config?: OfficeConfig;
        };
        const events = data.events ?? [];
        configRef.current = data.config?.thresholds ?? configRef.current;

        for (const event of events) {
          if (!event?.id || seenIdsRef.current.has(event.id)) continue;
          seenIdsRef.current.add(event.id);
          sinceRef.current = event.ts ?? sinceRef.current;
          const seat = resolveSeatForOfficeEvent(seats.current, event);
          if (!seat) continue;

          const seatPatch = officeEventToSeatPatch(event);
          const contextOnly =
            event.kind === "agent_context" || event.metadata?.contextOnly === true;
          const contextMetrics = extractContextMetrics(event);
          const signalBaseFlags = deriveFlagsFromOfficeEvent(event, configRef.current);
          let runtimeSeat: SeatState;
          if (contextOnly) {
            runtimeSeat = {
              ...seat,
              lastActivityAt: event.ts,
              signalBaseFlags,
              contextMetrics: contextMetrics ?? seat.contextMetrics,
            };
          } else {
            runtimeSeat = {
              ...seat,
              status: seatPatch.status ?? seat.status,
              taskSnippet: seatPatch.taskSnippet ?? seat.taskSnippet,
              runId: seatPatch.runId ?? seat.runId,
              startedAt: seatPatch.startedAt ?? seat.startedAt,
              lastActivityAt: event.ts,
              signalBaseFlags,
              contextMetrics: contextMetrics ?? seat.contextMetrics,
            };
          }
          const signalFlags = mergeSignalFlags(
            signalBaseFlags,
            deriveRuntimeFlags(runtimeSeat, Date.now(), configRef.current),
          );
          const nextRuntimePatch = {
            ...seatPatch,
            lastActivityAt: event.ts,
            signalBaseFlags,
            signalFlags,
            contextMetrics,
          };

          dispatch.current({
            type: "PATCH_SEAT_RUNTIME",
            seatId: seat.seatId,
            patch: nextRuntimePatch,
          });

          if (!contextOnly) {
            const sceneFx = getOfficeEventSceneFx(event);
            if (sceneFx) {
              gameEvents.emit("agent-scene-fx", seat.seatId, sceneFx);
            }

            const syntheticTaskId = `office-event:${event.id}`;
            const existingTask = tasks.current.find((task) => task.taskId === syntheticTaskId);
            if (!existingTask) {
              dispatch.current({
                type: "ADD_TASK",
                task: {
                  taskId: syntheticTaskId,
                  message: officeEventToSnippet(event),
                  status:
                    event.status === "active"
                      ? "running"
                      : event.status === "error"
                        ? "failed"
                        : event.status === "idle"
                          ? "completed"
                          : "returning",
                  sessionKey: `telemetry:${event.rosterKey ?? seat.seatId}`,
                  seatId: seat.seatId,
                  actorName: event.actorLabel ?? seat.label,
                  createdAt: event.ts,
                  completedAt: event.status === "active" ? undefined : event.ts,
                  result: event.message,
                },
              });
            }

            if (shouldAnimateOfficeEventReaction(event)) {
              gameEvents.emit("agent-react", seat.seatId, event, 4500);
            } else {
              gameEvents.emit("agent-bubble", seat.seatId, officeEventToBubble(event), 4500);
            }
          }

          const emote = signalFlagsToEmote(signalFlags) ?? officeEventToEmote(event);
          if (emote) gameEvents.emit("agent-emote", seat.seatId, emote);
          else gameEvents.emit("agent-emote-clear", seat.seatId);
        }
      } catch {
        // ignore transient polling failures
      }
    }

    void poll();
    const timer = window.setInterval(() => {
      void poll();
    }, POLL_MS);

    const signalTimer = window.setInterval(() => {
      const now = Date.now();
      for (const seat of seats.current) {
        const signalFlags = mergeSignalFlags(
          seat.signalBaseFlags,
          deriveRuntimeFlags(seat, now, configRef.current),
        );
        if (!signalFlagsEqual(seat.signalFlags, signalFlags)) {
          dispatch.current({
            type: "PATCH_SEAT_RUNTIME",
            seatId: seat.seatId,
            patch: { signalFlags },
          });
        }
        const emote = signalFlagsToEmote(signalFlags);
        if (emote) gameEvents.emit("agent-emote", seat.seatId, emote);
        else if (seat.signalFlags?.length) gameEvents.emit("agent-emote-clear", seat.seatId);
      }
    }, FLAG_SWEEP_MS);

    return () => {
      window.clearInterval(timer);
      window.clearInterval(signalTimer);
    };
  }, [dispatch, seats, tasks]);
}
