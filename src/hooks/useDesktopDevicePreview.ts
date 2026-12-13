import { useDesktopBrowserEnvironment } from "./viewportPreviewEnv";

/**
 * Settings → Mobile on a desktop browser: always use the S24 frame (not window width).
 */
export function useDesktopDevicePreview(mobilePreview: boolean): boolean {
  const desktopBrowser = useDesktopBrowserEnvironment();
  return mobilePreview && desktopBrowser;
}