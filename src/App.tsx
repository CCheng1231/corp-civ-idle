import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { AccountGate } from "./components/AccountGate";
import { CompletionAlertToasts } from "./components/CompletionAlertToasts";
import { GovProgramModal } from "./components/GovProgramModal";
import { GovProgramGrowthCoachLayer } from "./components/GovProgramGrowthCoachLayer";
import { GovProgramGrowthPathCoach } from "./components/GovProgramGrowthPathCoach";
import { GovProgramGrowthTutorialIntro } from "./components/GovProgramGrowthTutorialIntro";
import { GovProgramStructureNavCoach } from "./components/GovProgramStructureNavCoach";
import { SecretaryRecruitmentModal } from "./components/SecretaryRecruitmentModal";
import { SecretarySkinUnlockModal } from "./components/SecretarySkinUnlockModal";
import { DevicePreviewFrame } from "./components/DevicePreviewFrame";
import { OfflineWelcomeDialog } from "./components/OfflineWelcomeDialog";
import { ResourceBar } from "./components/ResourceBar";
import { ShortcutSidebar } from "./components/ShortcutSidebar";
import { MainContent } from "./components/MainContent";
import { gameReducer } from "./game/engine";
import { loadGameState, saveGameState } from "./game/save";
import { consumeLastSaveIntegrityEvent } from "./game/saveIntegrity";
import {
  VICTORY_BANNER_ENABLED,
  WIN_NET_WORTH,
  formatNumber,
} from "./game/constants";
import { useBgm } from "./hooks/useBgm";
import { useGameLoop } from "./hooks/useGameLoop";
import { useDesktopDevicePreview } from "./hooks/useDesktopDevicePreview";
import { useMobileNavLayout } from "./hooks/useMobileNavLayout";
import { useDesktopBrowserEnvironment } from "./hooks/viewportPreviewEnv";
import { useOnlineBrowserLease } from "./hooks/useOnlineBrowserLease";
import { useOnlineWorld } from "./hooks/useOnlineWorld";
import { useWorldMapDevLayoutSync } from "./hooks/useWorldMapDevLayoutSync";
import { ONLINE_KICKED_MESSAGE } from "./multiplayer/browserLease";
import { clearSession, readSession, writeSession } from "./multiplayer/session";
import type { OnlineSession } from "./multiplayer/types";
import { accountDisplayName, isOnlineSession } from "./multiplayer/types";
import { MapPresentationToggle } from "./components/MapPresentationToggle";
import "./App.css";

function GameShell({
  session,
  onKicked,
}: {
  session: OnlineSession;
  onKicked: () => void;
}) {
  const [state, dispatch] = useReducer(
    gameReducer,
    session,
    (s) => loadGameState(s),
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [saveIntegrityMessage, setSaveIntegrityMessage] = useState<string | null>(
    null,
  );
  const viewportPreview = state.settings.viewportPreview ?? "auto";
  const mobilePreview = viewportPreview === "mobile";
  const desktopDevicePreview = useDesktopDevicePreview(mobilePreview);
  /** Phone / narrow tablet with Settings → Mobile: keep legacy galaxy-s24 class path. */
  const phoneMobileLayoutOverride = mobilePreview && !desktopDevicePreview;
  const desktopBrowser = useDesktopBrowserEnvironment();
  const mobileNav = useMobileNavLayout(viewportPreview);
  const online = isOnlineSession(session);

  useOnlineBrowserLease({
    session,
    enabled: online,
    onKicked,
  });

  useOnlineWorld({
    session,
    state,
    dispatch,
    enabled: online,
  });

  useWorldMapDevLayoutSync(dispatch, session.worldId);

  useGameLoop(dispatch);
  useBgm(state.settings.masterVolume, state.settings.musicMuted);

  const flushSave = useCallback(() => {
    saveGameState(stateRef.current, session);
  }, [session]);

  useEffect(() => {
    dispatch({ type: "SET_ONLINE_SESSION", session });
  }, [session, dispatch]);

  useLayoutEffect(() => {
    const result = saveGameState(state, session);
    const integrity = consumeLastSaveIntegrityEvent();
    if (integrity) {
      setSaveIntegrityMessage(integrity.message);
    } else if (result?.ok) {
      setSaveIntegrityMessage(null);
    }
  }, [state, session]);

  useEffect(() => {
    const onPageHide = () => flushSave();
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
    };
  }, [flushSave]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${state.settings.uiScale * 100}%`;
  }, [state.settings.uiScale]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("viewport-preview-galaxy-s24", phoneMobileLayoutOverride);
    root.classList.toggle("desktop-device-preview", desktopDevicePreview);
    root.classList.toggle(
      "desktop-browser-auto",
      desktopBrowser && viewportPreview === "auto",
    );
    return () => {
      root.classList.remove("viewport-preview-galaxy-s24");
      root.classList.remove("desktop-device-preview");
      root.classList.remove("desktop-browser-auto");
    };
  }, [
    phoneMobileLayoutOverride,
    desktopDevicePreview,
    desktopBrowser,
    viewportPreview,
  ]);

  const viewportClass = [
    viewportPreview === "desktop" ? "viewport-preview-desktop" : "",
    mobilePreview ? "viewport-preview-mobile" : "",
    phoneMobileLayoutOverride ? "viewport-preview-galaxy-s24" : "",
    desktopDevicePreview ? "viewport-preview-simulated-handset" : "",
    mobileNav ? "app-shell-mobile-nav" : "",
    online ? "app-shell-online" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const shell = (
    <div className={`app-shell${viewportClass ? ` ${viewportClass}` : ""}`}>
      {state.pendingOfflineSummary ? (
        <OfflineWelcomeDialog
          summary={state.pendingOfflineSummary}
          dispatch={dispatch}
        />
      ) : null}
      <GovProgramModal state={state} dispatch={dispatch} />
      <GovProgramStructureNavCoach state={state} dispatch={dispatch} />
      <GovProgramGrowthPathCoach state={state} dispatch={dispatch} />
      {state.govProgram?.pendingModal === "growth_report_intro" ||
      state.govProgram?.pendingModal === "growth_research_intro" ||
      state.govProgram?.pendingModal === "growth_bm_hint_intro" ||
      state.govProgram?.pendingModal === "growth_bm_hired_intro" ? (
        <GovProgramGrowthTutorialIntro
          modal={state.govProgram.pendingModal}
          dispatch={dispatch}
        />
      ) : null}
      <GovProgramGrowthCoachLayer state={state} dispatch={dispatch} />
      <SecretaryRecruitmentModal state={state} dispatch={dispatch} />
      <SecretarySkinUnlockModal state={state} dispatch={dispatch} />
      <CompletionAlertToasts
        alerts={state.pendingCompletionAlerts}
        settings={state.settings}
        dispatch={dispatch}
      />
      <div className="app-top-chrome">
        <ResourceBar state={state} />
        {saveIntegrityMessage ? (
          <div className="online-status-banner online-status-error" role="alert">
            Save protected: {saveIntegrityMessage} Check Settings → Save or the
            browser console (tag{" "}
            <code>save-integrity</code>).
          </div>
        ) : null}
        {state.saveRestoredFromBackup ? (
          <div className="online-status-banner online-status-connected" role="status">
            Loaded from automatic save backup. Save normally to keep this
            progress on the primary slot.
          </div>
        ) : null}
        {state.saveLoadFailed ? (
          <div className="online-status-banner online-status-error" role="alert">
            Offline save could not be loaded (check the browser console). Your
            save file in localStorage was not overwritten — try another account
            on the gate, or restore from a backup key. Settings → Switch account
            to re-pick Tim/Chris.
          </div>
        ) : null}
        {(online && state.onlineConnectionStatus) || state.view === "world" ? (
          <div className="app-status-row">
            {online && state.onlineConnectionStatus ? (
              <div
                className={`online-status-banner online-status-${state.onlineConnectionStatus}`}
                role="status"
              >
                {accountDisplayName(session.accountId, session.displayName)} · Online{" "}
                {state.onlineConnectionStatus}
                {state.onlineConnectionStatus === "error"
                  ? " — use Settings → Switch account, sign in with Google, and your access key if needed"
                  : null}
              </div>
            ) : (
              <span className="app-status-row-lead" aria-hidden />
            )}
            {state.view === "world" ? (
              <MapPresentationToggle state={state} dispatch={dispatch} />
            ) : null}
          </div>
        ) : null}
        {VICTORY_BANNER_ENABLED && state.won && (
          <div className="victory-banner" role="status">
            <strong>You win!</strong> Net worth reached{" "}
            {formatNumber(WIN_NET_WORTH)} — top of the corporate ladder (for now).
          </div>
        )}
      </div>
      <div
        className={`layout${sidebarCollapsed && !mobileNav ? " layout-sidebar-collapsed" : ""}${mobileNav ? " layout-mobile-nav" : ""}`}
      >
        <ShortcutSidebar
          state={state}
          dispatch={dispatch}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          mobileNav={mobileNav}
        />
        <main className="main-panel">
          <MainContent state={state} dispatch={dispatch} session={session} />
        </main>
      </div>
    </div>
  );

  return desktopDevicePreview ? (
    <DevicePreviewFrame>{shell}</DevicePreviewFrame>
  ) : (
    shell
  );
}

function App() {
  const [session, setSession] = useState<OnlineSession | null>(() =>
    readSession(),
  );

  const handleKicked = useCallback(() => {
    window.alert(ONLINE_KICKED_MESSAGE);
    clearSession();
    setSession(null);
  }, []);

  function handleStart(next: OnlineSession) {
    writeSession(next);
    setSession(next);
  }

  if (!session) {
    return <AccountGate onStart={handleStart} />;
  }

  return <GameShell session={session} onKicked={handleKicked} />;
}

export default App;
