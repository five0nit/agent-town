export interface OfficeMusicSketch {
  id: string;
  title: string;
  vibe: string;
  href: string;
  filename: string;
}

export const OFFICE_MUSIC_SKETCHES: OfficeMusicSketch[] = [
  {
    id: "smoke-break",
    title: "Smoke Break",
    vibe: "Dirtier, slower head-nod.",
    href: "/audio/midi/telegram-agent-office_smoke-break.mid",
    filename: "telegram-agent-office_smoke-break.mid",
  },
  {
    id: "night-shift",
    title: "Night Shift",
    vibe: "Brighter glide for late-ticket focus.",
    href: "/audio/midi/telegram-agent-office_night-shift.mid",
    filename: "telegram-agent-office_night-shift.mid",
  },
  {
    id: "pager-duty",
    title: "Pager Duty",
    vibe: "Heavier and tenser for the 2am bug hunt.",
    href: "/audio/midi/telegram-agent-office_pager-duty.mid",
    filename: "telegram-agent-office_pager-duty.mid",
  },
];
