import { OFFICE_MUSIC_SKETCHES } from "@/lib/musicSketches";
import type { BgmState } from "@/lib/useBgm";

export default function MusicControls({ bgm }: { bgm: BgmState }) {
  const volumePercent = Math.round(bgm.volume * 100);

  return (
    <div className="hud-music-bar hud-music-panel" aria-label="Music controls">
      <div className="hud-music-panel__volume-row">
        <span className="hud-music-bar__label">♪</span>
        <div className="hud-music-panel__volume-copy">
          <span className="hud-music-panel__title">Room loop</span>
          <span className="hud-music-panel__meta">
            Ambient office bed currently live in-browser.
          </span>
        </div>
        <input
          aria-label="Room loop volume"
          className="hud-music-bar__slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={volumePercent}
          onChange={(e) => bgm.setVolume(Number(e.target.value))}
        />
        <span className="hud-music-bar__pct">{volumePercent}</span>
      </div>

      <div className="hud-music-panel__divider" />

      <div className="hud-music-panel__sketches">
        <div className="hud-music-panel__section-head">
          <span className="hud-music-panel__title">Office MIDI sketches</span>
          <span className="hud-music-panel__meta">
            Original exports ready for download / DAW use.
          </span>
        </div>
        <ul className="hud-music-panel__list">
          {OFFICE_MUSIC_SKETCHES.map((sketch) => (
            <li className="hud-music-panel__item" key={sketch.id}>
              <div className="hud-music-panel__item-copy">
                <span className="hud-music-panel__item-title">{sketch.title}</span>
                <span className="hud-music-panel__item-vibe">{sketch.vibe}</span>
              </div>
              <a className="hud-music-panel__link" href={sketch.href} download={sketch.filename}>
                MIDI
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
