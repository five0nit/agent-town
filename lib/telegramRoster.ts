import type { SeatType } from "@/types/game";
import { WORKER_SPRITES } from "@/components/game/config/animations";

export interface TelegramRosterEntry {
  key: string;
  label: string;
  aliases?: string[];
  telegramBot?: string;
  profile?: string;
  lane?: string;
  seatType?: SeatType;
  roleTitle?: string;
  spriteKey?: string;
  spritePath?: string;
  avatarKey?: string;
  avatarPath?: string;
}

const [superhero, astronautCyan, wizard, chef, builder, armor, astronautAmber] = WORKER_SPRITES;

export const DEFAULT_TELEGRAM_ROSTER: TelegramRosterEntry[] = [
  {
    key: "pb0-openclaw-local",
    label: "pB0",
    telegramBot: "@Miketest4bot",
    profile: "pB0",
    lane: "OpenClaw",
    seatType: "agent",
    roleTitle: "Local OpenClaw lane",
    spriteKey: chef.key,
    spritePath: chef.path,
    avatarKey: chef.avatarKey,
    avatarPath: chef.avatarPath,
    aliases: ["tony", "pb0", "miketest4bot", "openclaw"],
  },
  {
    key: "pb1-hermes-local",
    label: "pB1",
    telegramBot: "@Backupmik3bot",
    profile: "pB1",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Local Hermes lane 1",
    spriteKey: superhero.key,
    spritePath: superhero.path,
    avatarKey: superhero.avatarKey,
    avatarPath: superhero.avatarPath,
    aliases: ["pb1", "backup", "backupmik3bot", "default"],
  },
  {
    key: "pb2-hermes-local",
    label: "pB2",
    telegramBot: "@Hermes2bitbot",
    profile: "pB2",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Local Hermes lane 2",
    spriteKey: astronautCyan.key,
    spritePath: astronautCyan.path,
    avatarKey: astronautCyan.avatarKey,
    avatarPath: astronautCyan.avatarPath,
    aliases: ["hermes2", "generalist1", "pb2", "hermes2bitbot"],
  },
  {
    key: "pb3-hermes-local",
    label: "pB3",
    telegramBot: "@Backup3bitbot",
    profile: "pB3",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Local Hermes lane 3",
    spriteKey: wizard.key,
    spritePath: wizard.path,
    avatarKey: wizard.avatarKey,
    avatarPath: wizard.avatarPath,
    aliases: ["backup3", "generalist2", "pb3", "backup3bitbot"],
  },
  {
    key: "wb0-openclaw-remote",
    label: "wB0",
    telegramBot: "@Aehbot1bot",
    profile: "wB0",
    lane: "OpenClaw",
    seatType: "agent",
    roleTitle: "Work machine OpenClaw lane",
    spriteKey: astronautAmber.key,
    spritePath: astronautAmber.path,
    avatarKey: astronautAmber.avatarKey,
    avatarPath: astronautAmber.avatarPath,
    aliases: ["wb0", "aehbot1bot", "work-mac-openclaw"],
  },
  {
    key: "wb1-hermes-remote",
    label: "wB1",
    telegramBot: "@hermesAEHbot",
    profile: "wB1",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Work machine Hermes lane 1",
    spriteKey: builder.key,
    spritePath: builder.path,
    avatarKey: builder.avatarKey,
    avatarPath: builder.avatarPath,
    aliases: ["hermesaeh", "wb1", "hermesaehbot"],
  },
  {
    key: "wb2-hermes-remote",
    label: "wB2",
    telegramBot: "@hermeswork2bot",
    profile: "wB2",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Work machine Hermes lane 2",
    spriteKey: armor.key,
    spritePath: armor.path,
    avatarKey: armor.avatarKey,
    avatarPath: armor.avatarPath,
    aliases: ["wb2", "hermeswork2bot"],
  },
  {
    key: "wbmacmini-hermes-remote",
    label: "wBmacmini",
    telegramBot: "@wBtMACbot",
    profile: "wBmacmini",
    lane: "Hermes",
    seatType: "agent",
    roleTitle: "Mac mini Hermes lane",
    spriteKey: wizard.key,
    spritePath: wizard.path,
    avatarKey: wizard.avatarKey,
    avatarPath: wizard.avatarPath,
    aliases: ["wbtmacbot", "wbmacmini-hermes", "macmini-hermes"],
  },
  {
    key: "wbmacmini-openclaw-remote",
    label: "wBmacmini",
    telegramBot: "@wBmacminiMONoc2bot",
    profile: "wBmacminiOC2",
    lane: "OpenClaw",
    seatType: "agent",
    roleTitle: "Mac mini OpenClaw lane",
    spriteKey: armor.key,
    spritePath: armor.path,
    avatarKey: armor.avatarKey,
    avatarPath: armor.avatarPath,
    aliases: ["wbmacminimonoc2bot", "wbmacmini-openclaw", "macmini-openclaw"],
  },
];

function normalizeRosterIdentity(value?: string) {
  return value?.trim().replace(/^@/, "").toLowerCase() ?? "";
}

export function findTelegramRosterEntries(value?: string) {
  const needle = normalizeRosterIdentity(value);
  if (!needle) return [] as TelegramRosterEntry[];

  return DEFAULT_TELEGRAM_ROSTER.filter((entry) => {
    const candidates = [
      entry.key,
      entry.label,
      entry.telegramBot,
      entry.profile,
      entry.lane,
      ...(entry.aliases ?? []),
    ];
    return candidates.some((candidate) => normalizeRosterIdentity(candidate) === needle);
  });
}

export function findTelegramRosterEntry(value?: string) {
  return findTelegramRosterEntries(value)[0];
}

export function canonicalTelegramRosterKey(value?: string): string {
  return findTelegramRosterEntry(value)?.key ?? value ?? "";
}

const DEFAULT_TELEGRAM_OFFICE_SEAT_KEYS = [
  "pb1-hermes-local",
  "pb2-hermes-local",
  "pb3-hermes-local",
  "wb1-hermes-remote",
  "wbmacmini-hermes-remote",
] as const;

export const DEFAULT_TELEGRAM_OFFICE_SEAT_ROSTER = DEFAULT_TELEGRAM_OFFICE_SEAT_KEYS.map((key) =>
  findTelegramRosterEntry(key),
).filter(Boolean) as TelegramRosterEntry[];
