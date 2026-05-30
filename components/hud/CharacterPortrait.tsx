"use client";

import { FRAME_WIDTH, FRAME_HEIGHT, SHEET_COLUMNS } from "@/components/game/config/animations";

const PORTRAIT_FRAME_INDEX = SHEET_COLUMNS + 18;

export default function CharacterPortrait({
  spritePath,
  avatarPath,
  name,
  large = false,
}: {
  spritePath?: string;
  avatarPath?: string;
  name: string;
  large?: boolean;
}) {
  const scale = large ? 2.4 : 1.1;
  const width = FRAME_WIDTH * scale;
  const height = FRAME_HEIGHT * scale;
  const frameX = (PORTRAIT_FRAME_INDEX % SHEET_COLUMNS) * FRAME_WIDTH;
  const frameY = Math.floor(PORTRAIT_FRAME_INDEX / SHEET_COLUMNS) * FRAME_HEIGHT;

  if (avatarPath) {
    const avatarSize = large ? 92 : 34;
    return (
      <div
        aria-label={name}
        style={{
          width: avatarSize,
          height: avatarSize,
          backgroundImage: `url(${avatarPath})`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "center",
          backgroundSize: "cover",
          borderRadius: "999px",
          border: "1px solid rgba(255,255,255,0.14)",
          boxShadow: "0 2px 10px rgba(0,0,0,0.35)",
          flexShrink: 0,
        }}
      />
    );
  }

  if (!spritePath) {
    return <span style={{ fontSize: 8, color: "var(--pixel-muted)" }}>EMPTY</span>;
  }

  return (
    <div
      aria-label={name}
      style={{
        width,
        height,
        backgroundImage: `url(${spritePath})`,
        backgroundRepeat: "no-repeat",
        backgroundPosition: `-${frameX * scale}px -${frameY * scale}px`,
        backgroundSize: `${SHEET_COLUMNS * FRAME_WIDTH * scale}px auto`,
        imageRendering: "pixelated",
        flexShrink: 0,
      }}
    />
  );
}
