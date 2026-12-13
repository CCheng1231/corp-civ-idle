import { useLayoutEffect, useState, type CSSProperties, type Dispatch } from "react";
import { createPortal } from "react-dom";
import type { GameAction } from "../game/types";
import { layoutClampingBounds } from "../hooks/layoutViewport";

interface GovProgramRecruitSetQtyIntroProps {
  dispatch: Dispatch<GameAction>;
  anchorId: string;
}

/** Step 2 — text hint anchored to Fresh Graduate (no portrait). */
export function GovProgramRecruitSetQtyIntro({
  dispatch,
  anchorId,
}: GovProgramRecruitSetQtyIntroProps) {
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    function place() {
      const anchor = document.getElementById(anchorId);
      if (!anchor) {
        setStyle(null);
        return;
      }
      const r = anchor.getBoundingClientRect();
      const pad = 8;
      const bounds = layoutClampingBounds();
      const frameW = bounds.right - bounds.left;
      const maxW = Math.min(280, frameW - pad * 2);
      const left = Math.max(
        bounds.left + pad,
        Math.min(r.left, bounds.right - maxW - pad),
      );
      const top = r.bottom + 6;
      setStyle({
        position: "fixed",
        top,
        left,
        width: maxW,
        zIndex: 1300,
      });
    }
    place();
    const retryId = window.setInterval(place, 120);
    const stopRetry = window.setTimeout(() => window.clearInterval(retryId), 2400);
    const scrollRoot = document.querySelector(
      ".recruitment-view.hub-synced-tab-view .hub-synced-tab-scroll-body",
    );
    scrollRoot?.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      window.clearInterval(retryId);
      window.clearTimeout(stopRetry);
      scrollRoot?.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
    };
  }, [anchorId]);

  if (!style) return null;

  return createPortal(
    <>
      <div
        className="gov-program-coach-intro-backdrop"
        role="presentation"
        aria-hidden
      />
      <div
        className="gov-program-coach-overlay-bubble"
        style={style}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gov-recruit-set-qty-title"
      >
        <p id="gov-recruit-set-qty-title" className="gov-program-tutorial-copy">
          Change <strong>Qty</strong> to <strong>10</strong>, then tap{" "}
          <strong>Queue order</strong> on Fresh Graduate.
        </p>
        <div className="gov-program-tutorial-actions">
          <button
            type="button"
            className="btn primary gov-program-tutorial-btn"
            onClick={() => dispatch({ type: "GOV_DISMISS_MODAL" })}
          >
            Got it
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
