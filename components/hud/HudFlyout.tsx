"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";

interface HudFlyoutProps {
  title: string;
  subtitle?: string;
  headerAction?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  bodyClass?: string;
}

export default function HudFlyout({
  title,
  subtitle,
  headerAction,
  onClose,
  children,
  bodyClass,
}: HudFlyoutProps) {
  return (
    <div className="hud-flyout">
      <div className="hud-flyout__header">
        <div className="hud-flyout__top-row">
          <div className="hud-flyout__title">{title}</div>
          <div className="hud-flyout__actions">
            {headerAction ?? null}
            {onClose ? (
              <button
                type="button"
                className="pixel-icon-btn"
                style={{ width: 28, height: 28, minWidth: 28, minHeight: 28 }}
                onClick={onClose}
                aria-label={`Close ${title}`}
                title="Close"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
        </div>
        {subtitle ? <div className="hud-flyout__subtitle">{subtitle}</div> : null}
      </div>
      <div className={`hud-flyout__body ${bodyClass ?? ""}`}>{children}</div>
    </div>
  );
}
