import { useEffect, useRef, type Dispatch, type MutableRefObject } from "react";
import { gameEvents } from "@/lib/events";
import {
  officeEventToBubble,
  officeEventToEmote,
  officeEventToSeatPatch,
  resolveSeatForOfficeEvent,
} from "@/lib/officeEvents";
import type { SeatState } from "@/types/game";
import type { Action } from "@/lib/reducer";

const POLL_MS = 3_000;

export function useOfficeTelemetry({
  dispatch,
  seats,
}: {
  dispatch: MutableRefObject<Dispatch<Action>>;
  seats: MutableRefObject<SeatState[]>;
}) {
  const sinceRef = useRef<string | undefined>(undefined);
  const seenIdsRef = useRef(new Set<string>());

  useEffect(() => {
    let cancelled = false;

    async function poll() {
      try {
        const params = new URLSearchParams();
        if (sinceRef.current) params.set("since", sinceRef.current);
        params.set("limit", "100");
        const response = await fetch(`/api/office-events?${params.toString()}`, {
          cache: "no-store",
        });
        if (!response.ok) return;
        const data = (await response.json()) as {
          events?: Array<ReturnType<typeof officeEventToSeatPatch> & { id?: string; ts?: string }>;
        };
        const events = (data as { events?: Array<any> }).events ?? [];
        for (const event of events) {
          if (!event?.id || seenIdsRef.current.has(event.id)) continue;
          seenIdsRef.current.add(event.id);
          sinceRef.current = event.ts ?? sinceRef.current;
          const seat = resolveSeatForOfficeEvent(seats.current, event);
          if (!seat) continue;

          dispatch.current({
            type: "PATCH_SEAT_RUNTIME",
            seatId: seat.seatId,
            patch: officeEventToSeatPatch(event),
          });

          gameEvents.emit("agent-bubble", seat.seatId, officeEventToBubble(event), 4500);
          const emote = officeEventToEmote(event);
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

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (cancelled) return;
    };
  }, [dispatch, seats]);
}
