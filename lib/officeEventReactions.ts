import type { SeatFacing } from "@/types/game";
import type { OfficeEvent } from "./officeEvents";
import { canonicalTelegramRosterKey } from "./telegramRoster";

export const OFFICE_REACTION_STEP_PX = 18;
const TELEGRAM_REACTION_KINDS = new Set<OfficeEvent["kind"]>([
  "telegram_message",
  "telegram_direct_message",
  "telegram_command",
  "telegram_callback",
  "telegram_mention",
  "telegram_handoff",
]);

export function shouldAnimateOfficeEventReaction(event: OfficeEvent) {
  return TELEGRAM_REACTION_KINDS.has(event.kind);
}

export function getOfficeReactionWaypoint(
  homeX: number,
  homeY: number,
  facing: SeatFacing,
  step = OFFICE_REACTION_STEP_PX,
) {
  switch (facing) {
    case "up":
      return { x: homeX, y: homeY + step, faceTarget: { x: homeX, y: homeY } };
    case "down":
      return { x: homeX, y: homeY - step, faceTarget: { x: homeX, y: homeY } };
    case "left":
      return { x: homeX + step, y: homeY, faceTarget: { x: homeX, y: homeY } };
    case "right":
    default:
      return { x: homeX - step, y: homeY, faceTarget: { x: homeX, y: homeY } };
  }
}

export function getOfficeHandoffWaypoint(
  homeX: number,
  homeY: number,
  facing: SeatFacing,
  step = OFFICE_REACTION_STEP_PX,
) {
  return getOfficeReactionWaypoint(homeX, homeY, facing, step);
}

export function resolveOfficeHandoffParticipants(event: OfficeEvent) {
  if (event.kind !== "telegram_handoff") return null;
  const metadata = event.metadata ?? {};
  const fromRosterKey = canonicalTelegramRosterKey(
    typeof metadata.handoffFromRosterKey === "string"
      ? metadata.handoffFromRosterKey
      : typeof metadata.from === "string"
        ? metadata.from
        : undefined,
  );
  const toRosterKey = canonicalTelegramRosterKey(
    typeof metadata.handoffToRosterKey === "string"
      ? metadata.handoffToRosterKey
      : typeof metadata.to === "string"
        ? metadata.to
        : event.rosterKey,
  );

  if (!fromRosterKey || !toRosterKey) return null;
  return { fromRosterKey, toRosterKey };
}
