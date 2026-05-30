import { withBasePath } from "@/lib/utils";

/**
 * Character spritesheet animation configuration.
 *
 * All Premade_Character_48x48_XX.png sheets share the same layout:
 *   48×96 frames, 56 cols × ~20 rows
 *     Row 0: preview/idle thumbnails
 *     Row 1: idle — right(6) · up(6) · left(6) · down(6)
 *     Row 2: walk — right(6) · up(6) · left(6) · down(6)
 */

export const FRAME_WIDTH = 48;
export const FRAME_HEIGHT = 96;
export const SHEET_COLUMNS = 56;

const FRAMES_PER_DIR = 6;

/** Pixel/sec movement speed */
export const MOVE_SPEED = 160;

export interface AnimDef {
  key: string;
  start: number;
  end: number;
  frameRate: number;
  repeat: number;
}

// Boss character (player-controlled) — male character
export const BOSS_SPRITE_KEY = "character_09";
export const BOSS_SPRITE_PATH = withBasePath("/characters/Premade_Character_48x48_09.png");

// Keep legacy exports for Player.ts compatibility
export const SPRITE_KEY = BOSS_SPRITE_KEY;
export const SPRITE_PATH = BOSS_SPRITE_PATH;

export interface WorkerSpriteConfig {
  key: string;
  path: string;
  label: string;
  avatarKey?: string;
  avatarPath?: string;
}

export const WORKER_SPRITES: WorkerSpriteConfig[] = [
  {
    key: "telegram-cast-superhero",
    path: withBasePath("/characters/telegram-cast/telegram-cast-superhero.png"),
    label: "Superhero",
    avatarKey: "telegram-avatar-superhero",
    avatarPath: withBasePath("/characters/telegram-portraits/superhero.png"),
  },
  {
    key: "telegram-cast-astronaut-cyan",
    path: withBasePath("/characters/telegram-cast/telegram-cast-astronaut-cyan.png"),
    label: "Astronaut Cyan",
    avatarKey: "telegram-avatar-astronaut-2",
    avatarPath: withBasePath("/characters/telegram-portraits/astronaut-2.png"),
  },
  {
    key: "telegram-cast-wizard",
    path: withBasePath("/characters/telegram-cast/telegram-cast-wizard.png"),
    label: "Wizard",
    avatarKey: "telegram-avatar-wizard",
    avatarPath: withBasePath("/characters/telegram-portraits/wizard.png"),
  },
  {
    key: "telegram-cast-chef",
    path: withBasePath("/characters/telegram-cast/telegram-cast-chef.png"),
    label: "Chef",
    avatarKey: "telegram-avatar-chef",
    avatarPath: withBasePath("/characters/telegram-portraits/chef.png"),
  },
  {
    key: "telegram-cast-builder",
    path: withBasePath("/characters/telegram-cast/telegram-cast-builder.png"),
    label: "Builder",
    avatarKey: "telegram-avatar-builder",
    avatarPath: withBasePath("/characters/telegram-portraits/builder.png"),
  },
  {
    key: "telegram-cast-armor",
    path: withBasePath("/characters/telegram-cast/telegram-cast-armor.png"),
    label: "Armor",
    avatarKey: "telegram-avatar-armor",
    avatarPath: withBasePath("/characters/telegram-portraits/armor.png"),
  },
  {
    key: "telegram-cast-astronaut-amber",
    path: withBasePath("/characters/telegram-cast/telegram-cast-astronaut-amber.png"),
    label: "Astronaut Amber",
    avatarKey: "telegram-avatar-astronaut-1",
    avatarPath: withBasePath("/characters/telegram-portraits/astronaut-1.png"),
  },
];

const directions = ["right", "up", "left", "down"] as const;
export type Direction = (typeof directions)[number];

export function makeAnims(
  spriteKey: string,
  prefix: string,
  row: number,
  frameRate: number,
): AnimDef[] {
  return directions.map((dir, i) => ({
    key: `${spriteKey}:${prefix}-${dir}`,
    start: row * SHEET_COLUMNS + i * FRAMES_PER_DIR,
    end: row * SHEET_COLUMNS + i * FRAMES_PER_DIR + FRAMES_PER_DIR - 1,
    frameRate,
    repeat: -1,
  }));
}

// Boss anims (legacy format without spriteKey prefix for backward compat)
function rowAnims(prefix: string, row: number, frameRate: number): AnimDef[] {
  return directions.map((dir, i) => ({
    key: `${prefix}-${dir}`,
    start: row * SHEET_COLUMNS + i * FRAMES_PER_DIR,
    end: row * SHEET_COLUMNS + i * FRAMES_PER_DIR + FRAMES_PER_DIR - 1,
    frameRate,
    repeat: -1,
  }));
}

export const IDLE_ANIMS = rowAnims("idle", 1, 8);
export const WALK_ANIMS = rowAnims("walk", 2, 10);
export const ALL_ANIMS: AnimDef[] = [...IDLE_ANIMS, ...WALK_ANIMS];
