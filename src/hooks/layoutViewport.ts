/**
 * CSS `transform: scale()` on the desktop S24 frame changes getBoundingClientRect
 * (viewport pixels) but not clientWidth or position:absolute/fixed inside the webview
 * (layout pixels). Convert before placing overlays in that coordinate space.
 */
export function hostLayoutScale(host: HTMLElement): { x: number; y: number } {
  const r = host.getBoundingClientRect();
  const x = host.clientWidth > 0 ? r.width / host.clientWidth : 1;
  const y = host.clientHeight > 0 ? r.height / host.clientHeight : 1;
  return {
    x: Number.isFinite(x) && x > 0 ? x : 1,
    y: Number.isFinite(y) && y > 0 ? y : 1,
  };
}

/** Anchor box in the host's layout pixels (pre-transform). */
export function rectInHostLayout(anchor: DOMRect, host: HTMLElement): DOMRect {
  const h = host.getBoundingClientRect();
  const scale = hostLayoutScale(host);
  return new DOMRect(
    (anchor.left - h.left) / scale.x,
    (anchor.top - h.top) / scale.y,
    anchor.width / scale.x,
    anchor.height / scale.y,
  );
}

/** Bounds for clamping fixed overlays (coach bubbles, tooltips) inside the S24 webview. */
export function getLayoutShellElement(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  return (
    (document.querySelector(".device-preview-webview") as HTMLElement | null) ??
    (document.querySelector(".app-shell") as HTMLElement | null)
  );
}

export function layoutViewportWidth(): number {
  const webview = document.querySelector(".device-preview-webview") as
    | HTMLElement
    | null;
  if (webview) return webview.clientWidth;
  return typeof window !== "undefined" ? window.innerWidth : 0;
}

export function layoutViewportHeight(): number {
  const webview = document.querySelector(".device-preview-webview") as
    | HTMLElement
    | null;
  if (webview) return webview.clientHeight;
  return typeof window !== "undefined" ? window.innerHeight : 0;
}

export function layoutClampingBounds(): {
  left: number;
  right: number;
  top: number;
  bottom: number;
} {
  const webview = document.querySelector(".device-preview-webview");
  if (webview) {
    const r = webview.getBoundingClientRect();
    return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
  }
  return {
    left: 0,
    right: typeof window !== "undefined" ? window.innerWidth : 0,
    top: 0,
    bottom: typeof window !== "undefined" ? window.innerHeight : 0,
  };
}