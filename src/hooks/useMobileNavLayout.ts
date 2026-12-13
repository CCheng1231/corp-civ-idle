import { useEffect, useState } from "react";
import type { ViewportPreview } from "../game/types";
import { useDesktopBrowserEnvironment } from "./viewportPreviewEnv";

const MOBILE_NAV_MQ = "(max-width: 768px)";

function resolveMobileNav(
  viewportPreview: ViewportPreview,
  windowMobile: boolean,
  desktopBrowser: boolean,
): boolean {
  if (viewportPreview === "mobile") return true;
  if (viewportPreview === "desktop") return false;
  /** Auto on a desktop browser: do not flip layout when resizing the window. */
  if (desktopBrowser) return false;
  return windowMobile;
}

export function useMobileNavLayout(
  viewportPreview: ViewportPreview = "auto",
): boolean {
  const desktopBrowser = useDesktopBrowserEnvironment();
  const [windowMobile, setWindowMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia(MOBILE_NAV_MQ).matches
      : false,
  );

  useEffect(() => {
    if (desktopBrowser) return;
    const mq = window.matchMedia(MOBILE_NAV_MQ);
    const onChange = () => setWindowMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [desktopBrowser]);

  return resolveMobileNav(viewportPreview, windowMobile, desktopBrowser);
}