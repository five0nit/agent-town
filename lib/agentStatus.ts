import type { SeatState } from "@/types/game";

export type SeatStatusTone = "active" | "idle" | "warning" | "error" | "vacant";

export function getSeatStatusTone(seat: SeatState): SeatStatusTone {
  if (!seat.assigned) return "vacant";
  if (seat.status === "failed") return "error";
  if (seat.status === "returning") return "warning";
  if (seat.status === "running") return "active";
  return "idle";
}

export function formatSeatStatusLabel(seat: SeatState): string {
  const tone = getSeatStatusTone(seat);
  if (tone === "vacant") return "vacant";
  if (tone === "warning") return "warning";
  return tone;
}

export function countSeatStatuses(seats: SeatState[]) {
  const counts = { active: 0, idle: 0, warning: 0, error: 0, vacant: 0 };
  for (const seat of seats) {
    counts[getSeatStatusTone(seat)] += 1;
  }
  return counts;
}
