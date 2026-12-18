import { useEffect, useState } from "react";

/**
 * Desktop OS, including a desktop browser with touch / device emulation on.
 * A real phone reports a mobile platform, so Settings → Mobile there stays
 * full-screen instead of nesting the S24 frame.
 */
function isDesktopOsPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  const platform = navigator.platform ?? "";
  return /Win|Mac|Linux x86_64|Linux i686/i.test(platform);
}

/** Desktop browser — not a phone's touch-first viewport. */
export function isDesktopBrowserEnvironment(): boolean {
  if (typeof window === "undefined") return true;
  if (isDesktopOsPlatform()) return true;
  return window.matchMedia("(any-pointer: fine)").matches;
}

/** Narrow layout + touch/coarse pointer — physical handset (Settings → Mobile path). */
export function isLikelyHandsetViewport(): boolean {
  if (typeof window === "undefined") return false;
  if (isDesktopBrowserEnvironment()) return false;
  const narrow = window.matchMedia("(max-width: 768px)").matches;
  if (!narrow) return false;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const touch = navigator.maxTouchPoints > 0;
  return coarse || touch;
}

export function isDesktopDevicePreviewActive(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("desktop-device-preview");
}

export function useDesktopBrowserEnvironment(): boolean {
  const [desktop, setDesktop] = useState(() => isDesktopBrowserEnvironment());

  useEffect(() => {
    const mq = window.matchMedia("(any-pointer: fine)");
    const sync = () => setDesktop(isDesktopBrowserEnvironment());
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return desktop;
}