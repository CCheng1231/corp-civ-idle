import { useEffect, useRef, useState, type ReactNode } from "react";

/** Galaxy S24 FHD+ 1080×2340 at DPR 3 → CSS/layout pixels of the panel. */
const GALAXY_S24_CSS = { width: 360, height: 780 } as const;

/**
 * Chrome on an S24, portrait, URL bar showing (how the Netlify page opens).
 * Status bar 32 + omnibox 56 sit above the page. viewport-fit=cover draws
 * the page under the 24px gesture inset, so 100dvh is 780 − 88 = 692.
 */
const GALAXY_S24_CHROME = {
  statusBar: 32,
  addressBar: 56,
  gestureInset: 24,
} as const;

const GALAXY_S24_BROWSER_VIEWPORT = {
  width: GALAXY_S24_CSS.width,
  height:
    GALAXY_S24_CSS.height -
    GALAXY_S24_CHROME.statusBar -
    GALAXY_S24_CHROME.addressBar,
} as const;

const BEZEL_PAD = 12;
const OUTER_W = GALAXY_S24_CSS.width + BEZEL_PAD * 2;
const OUTER_H = GALAXY_S24_CSS.height + BEZEL_PAD * 2;

interface DevicePreviewFrameProps {
  children: ReactNode;
}

export function DevicePreviewFrame({ children }: DevicePreviewFrameProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const captionH = captionRef.current
        ? captionRef.current.getBoundingClientRect().height + 10
        : 24;
      const style = getComputedStyle(stage);
      const padX =
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY =
        parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(0, stage.clientWidth - padX);
      const availH = Math.max(0, stage.clientHeight - padY - captionH);
      const next = Math.min(availW / OUTER_W, availH / OUTER_H);
      setScale(Number.isFinite(next) && next > 0 ? next : 1);
    };

    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    measure();
    return () => ro.disconnect();
  }, []);

  return (
    <div className="device-preview-stage" ref={stageRef}>
      <p className="device-preview-caption" ref={captionRef}>
        Galaxy S24 · Chrome {GALAXY_S24_BROWSER_VIEWPORT.width}×
        {GALAXY_S24_BROWSER_VIEWPORT.height} · URL bar shown · 1080×2340 @3× ·{" "}
        {Math.round(scale * 100)}%
      </p>
      <div
        className="device-preview-fit"
        style={{
          width: OUTER_W * scale,
          height: OUTER_H * scale,
        }}
      >
        <div
          className="device-preview-scale"
          style={{
            width: OUTER_W,
            height: OUTER_H,
            transform: `scale(${scale})`,
          }}
        >
          <div className="device-preview-bezel">
            <div
              className="device-preview-screen"
              style={{
                width: GALAXY_S24_CSS.width,
                height: GALAXY_S24_CSS.height,
              }}
            >
              <div className="device-preview-browser-top" aria-hidden>
                <div className="device-preview-status-bar">
                  <span>9:41</span>
                  <span className="device-preview-status-icons">
                    <span className="device-preview-status-signal" />
                    <span className="device-preview-status-battery" />
                  </span>
                </div>
                <div className="device-preview-omnibox-row">
                  <span className="device-preview-omnibox-home" />
                  <div className="device-preview-omnibox">
                    <span className="device-preview-omnibox-lock" />
                    <span className="device-preview-omnibox-host">
                      netlify.app
                    </span>
                  </div>
                  <span className="device-preview-omnibox-tab">1</span>
                  <span className="device-preview-omnibox-menu" />
                </div>
              </div>
              <div
                className="device-preview-webview"
                style={{
                  width: GALAXY_S24_BROWSER_VIEWPORT.width,
                  height: GALAXY_S24_BROWSER_VIEWPORT.height,
                }}
              >
                {children}
              </div>
              <div className="device-preview-gesture" aria-hidden>
                <span />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
