import type { SeatType } from "@/types/game";

export interface TelegramRosterEntry {
  key: string;
  label: string;
  telegramBot?: string;
  profile?: string;
  lane?: string;
  seatType?: SeatType;
  roleTitle?: string;
}

export const DEFAULT_TELEGRAM_ROSTER: TelegramRosterEntry[] = [
  {
    key: "tony",
    label: "Tony",
    telegramBot: "@Miketest4bot",
    profile: "pB0",
    lane: "OpenClaw",
    seatType: "agent",
    roleTitle: "Primary OpenClaw lane",
  },
  {
    key: "backup",
    label: "Backup",
    telegramBot: "@Backupmik3bot",
    profile: "pB1",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Hermes backup lane",
  },
  {
    key: "hermes2",
    label: "Hermes2",
    telegramBot: "@Hermes2bitbot",
    profile: "pB2",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Hermes lane 2",
  },
  {
    key: "backup3",
    label: "Backup3",
    telegramBot: "@Backup3bitbot",
    profile: "pB3",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Hermes lane 3",
  },
  {
    key: "aehbot1",
    label: "Aehbot1",
    telegramBot: "@Aehbot1bot",
    profile: "wB0",
    lane: "Work Mac",
    seatType: "agent",
    roleTitle: "Work Mac OpenClaw lane",
  },
  {
    key: "hermes-aeh",
    label: "hermesAEH",
    telegramBot: "@hermesAEHbot",
    profile: "wB1",
    lane: "Work Mac",
    seatType: "agent",
    roleTitle: "Work Mac Hermes lane",
  },
  {
    key: "hermeswork2",
    label: "hermeswork2",
    telegramBot: "@hermeswork2bot",
    profile: "wB2",
    lane: "Work Mac",
    seatType: "agent",
    roleTitle: "Work Mac Hermes lane 2",
  },
];
