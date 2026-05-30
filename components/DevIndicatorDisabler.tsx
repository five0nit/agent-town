"use client";

import { useEffect } from "react";
import { withBasePath } from "@/lib/utils";

const DEVTOOLS_HIDE_STYLE_ID = "hide-next-devtools-indicator";
const DEVTOOLS_HIDE_CSS = `
  .dev-tools-indicator-inner,
  .dev-tools-indicator-menu,
  [data-next-badge-root],
  [data-next-mark],
  [data-nextjs-toast],
  [data-nextjs-dev-tools-button],
  [data-nextjs-dialog-overlay] {
    display: none !important;
    opacity: 0 !important;
    pointer-events: none !important;
    visibility: hidden !important;
  }
`;

export default function DevIndicatorDisabler() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    if (!document.getElementById(DEVTOOLS_HIDE_STYLE_ID)) {
      const style = document.createElement("style");
      style.id = DEVTOOLS_HIDE_STYLE_ID;
      style.textContent = DEVTOOLS_HIDE_CSS;
      document.head.appendChild(style);
    }

    void fetch(withBasePath("/__nextjs_devtools_config"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ disableDevIndicator: true }),
    }).catch(() => {
      // CSS fallback above still hides known indicator elements.
    });
  }, []);

  return null;
}
