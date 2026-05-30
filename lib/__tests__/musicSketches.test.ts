import path from "node:path";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OFFICE_MUSIC_SKETCHES } from "@/lib/musicSketches";

describe("OFFICE_MUSIC_SKETCHES", () => {
  it("keeps unique ids and hrefs for each office sketch", () => {
    const ids = OFFICE_MUSIC_SKETCHES.map((sketch) => sketch.id);
    const hrefs = OFFICE_MUSIC_SKETCHES.map((sketch) => sketch.href);

    expect(new Set(ids).size).toBe(OFFICE_MUSIC_SKETCHES.length);
    expect(new Set(hrefs).size).toBe(OFFICE_MUSIC_SKETCHES.length);
  });

  it("points at MIDI files shipped in public/audio/midi", () => {
    for (const sketch of OFFICE_MUSIC_SKETCHES) {
      expect(sketch.href.startsWith("/audio/midi/")).toBe(true);
      expect(sketch.filename.endsWith(".mid")).toBe(true);

      const assetPath = path.resolve(process.cwd(), "public", sketch.href.replace(/^\//, ""));
      expect(existsSync(assetPath), `missing asset for ${sketch.id}: ${assetPath}`).toBe(true);
    }
  });
});
