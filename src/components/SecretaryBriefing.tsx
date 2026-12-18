import { useEffect, useRef, useState, type Dispatch } from "react";
import {
  jobReportBrief,
  jobReportExpandedLines,
  jobReportHeadline,
  pendingJobReports,
} from "../game/secretaryBriefing";
import {
  intelReportDisplayLines,
  visibleIntelReports,
} from "../game/intelTrip";
import { canEngageMoreJobs } from "../game/jobs";
import { formatLogTimeCellParts } from "../game/logbook";
import { recommendedDeployCrew } from "../game/recommendedCrew";
import { totalAssigned } from "../game/unitEffects";
import type { GameAction, GameState, JobPosting, UnitAssignment } from "../game/types";
import { ConfirmDialog } from "./ConfirmDialog";
import { scrollGovJobReportCoachAnchor } from "./govProgramCoachScroll";
import { JobBoard } from "./JobBoard";
import { MapWorldJobEngageDialog } from "./MapWorldJobEngageDialog";
import { formatContractPayout } from "../game/contractIntel";
import { isPostingIntelSolid } from "../game/intelTrip";
import { jobDefinitionForPosting } from "../game/jobs";

function coachJobReportsTabActive(state: GameState): boolean {
  const g = state.govProgram;
  return (
    g?.growthStepId === "growth_report" &&
    (g.growthReportCoach === "reports_tab" ||
      g.growthReportCoach === "dismiss_report")
  );
}

export const SECRETARY_WORK_TAB_KEY = "corp-civ-idle-secretary-work-tab";
const INTEL_REPORT_READ_KEY = "corp-civ-idle-intel-report-read";
const INTEL_REPORT_FILTERS = [
  { id: "private", label: "Private scout" },
  { id: "public", label: "Public intel" },
  { id: "unread", label: "Unread" },
  { id: "read", label: "Read" },
] as const;
export const INTEL_REPORT_FOCUS_KEY = "corp-civ-idle-intel-report-focus";

function loadReadIntelReportIds(): Set<string> {
  try {
    const raw = localStorage.getItem(INTEL_REPORT_READ_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

export type SecretaryWorkTab = "reports" | "board" | "teams" | "scout";
export type SecretaryDeskTab = "reports" | "log" | "teams" | "scout";

export function initialSecretaryWorkTab(): SecretaryWorkTab {
  try {
    const stored = localStorage.getItem(SECRETARY_WORK_TAB_KEY);
    if (stored === "reports" || stored === "board" || stored === "teams" || stored === "scout") {
      return stored;
    }
  } catch {
    /* ignore */
  }
  return "reports";
}

function rememberSecretaryWorkTab(tab: SecretaryWorkTab) {
  try {
    localStorage.setItem(SECRETARY_WORK_TAB_KEY, tab);
  } catch {
    /* ignore */
  }
}

export function SecretaryDeskTabs({
  active,
  dispatch,
  onSelect,
  intelTabId = "secretary-tab-reports",
}: {
  active: SecretaryDeskTab;
  dispatch: Dispatch<GameAction>;
  onSelect?: (tab: "reports" | "teams" | "scout") => void;
  intelTabId?: string;
}) {
  function openReports() {
    rememberSecretaryWorkTab("reports");
    onSelect?.("reports");
    dispatch({ type: "SET_VIEW", view: "office" });
  }

  function openLog() {
    dispatch({
      type: "SET_SECRETARY_PANEL",
      panel: "log",
      logbookFilter: "all",
      logbookHighlightEntryId: null,
    });
  }

  function openTeams() {
    rememberSecretaryWorkTab("teams");
    onSelect?.("teams");
    dispatch({ type: "SET_VIEW", view: "office" });
  }

  function openScout() {
    rememberSecretaryWorkTab("scout");
    onSelect?.("scout");
    dispatch({ type: "SET_VIEW", view: "office" });
  }

  return (
    <div
      className="secretary-job-work-tabs logbook-filters secretary-desk-tabs"
      role="tablist"
      aria-label="Secretary work panels"
    >
      <button
        type="button"
        role="tab"
        id={intelTabId}
        aria-selected={active === "reports"}
        className={`tab secretary-desk-tab secretary-desk-tab-reports${
          active === "reports" ? " active" : ""
        }`}
        onClick={openReports}
      >
        <span className="secretary-desk-mark" aria-hidden="true" />
        Intel report
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === "log"}
        className={`tab secretary-desk-tab secretary-desk-tab-log${
          active === "log" ? " active" : ""
        }`}
        onClick={openLog}
      >
        <span className="secretary-desk-mark" aria-hidden="true" />
        Log
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === "scout"}
        className={`tab secretary-desk-tab secretary-desk-tab-scout${
          active === "scout" ? " active" : ""
        }`}
        onClick={openScout}
      >
        <span className="secretary-desk-mark" aria-hidden="true" />
        Private scout
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={active === "teams"}
        className={`tab secretary-desk-tab secretary-desk-tab-teams${
          active === "teams" ? " active" : ""
        }`}
        onClick={openTeams}
      >
        <span className="secretary-desk-mark" aria-hidden="true" />
        Teams
      </button>
    </div>
  );
}

function SolidDeploy({
  state,
  posting,
  onDeploy,
}: {
  state: GameState;
  posting: JobPosting;
  onDeploy: (crew: UnitAssignment) => void;
}) {
  const crew = recommendedDeployCrew(state, posting);
  const count = totalAssigned(crew.assignment);
  const teamFull = !canEngageMoreJobs(state);
  return (
    <div className="secretary-intel-deploy-block">
      <button
        type="button"
        className="btn primary secretary-intel-deploy"
        disabled={teamFull || count < 1}
        onClick={() => onDeploy(crew.assignment)}
      >
        {teamFull ? "Team cap" : "Deploy"}
      </button>
    </div>
  );
}

interface SecretaryBriefingProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  workTab: SecretaryWorkTab;
}

export function SecretaryBriefing({
  state,
  dispatch,
  workTab,
}: SecretaryBriefingProps) {
  const jobReports = pendingJobReports(state);
  const intelReports = visibleIntelReports(state);
  const coachReports = coachJobReportsTabActive(state);
  const coachDismissFirst =
    state.govProgram?.growthReportCoach === "dismiss_report" &&
    jobReports.length > 0;
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [readReportIds, setReadReportIds] = useState<Set<string>>(loadReadIntelReportIds);
  const [filterOpen, setFilterOpen] = useState(false);
  const [clearWarnOpen, setClearWarnOpen] = useState(false);
  const [intelFilterIds, setIntelFilterIds] = useState<Set<string>>(
    () => new Set(INTEL_REPORT_FILTERS.map((option) => option.id)),
  );
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const focusAppliedRef = useRef(false);
  const [focusPostingId] = useState(() => {
    try {
      const id = localStorage.getItem(INTEL_REPORT_FOCUS_KEY);
      if (id) localStorage.removeItem(INTEL_REPORT_FOCUS_KEY);
      return id;
    } catch {
      return null;
    }
  });
  const [sendPostingId, setSendPostingId] = useState<string | null>(null);
  const [deployCrew, setDeployCrew] = useState<UnitAssignment | null>(null);
  const sendPosting =
    state.jobPostings.find(
      (row) => row.id === sendPostingId && row.status === "open",
    ) ?? null;

  useEffect(() => {
    try {
      localStorage.setItem(SECRETARY_WORK_TAB_KEY, workTab);
    } catch {
      /* ignore */
    }
  }, [workTab]);

  useEffect(() => {
    if (!focusPostingId || focusAppliedRef.current) return;
    const report = intelReports.find((row) => row.postingId === focusPostingId);
    if (!report) return;
    focusAppliedRef.current = true;
    setExpandedReportId(report.id);
    setReadReportIds((current) => {
      if (current.has(report.id)) return current;
      const next = new Set(current);
      next.add(report.id);
      try {
        localStorage.setItem(INTEL_REPORT_READ_KEY, JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, [focusPostingId, intelReports]);

  useEffect(() => {
    if (!filterOpen) return;
    function onPointerDown(event: PointerEvent) {
      const root = filterPopoverRef.current;
      if (!root || root.contains(event.target as Node)) return;
      setFilterOpen(false);
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [filterOpen]);

  useEffect(() => {
    if (!expandedReportId) return;
    const stillThere =
      jobReports.some((entry) => entry.id === expandedReportId) ||
      intelReports.some((report) => report.id === expandedReportId);
    if (!stillThere) setExpandedReportId(null);
  }, [jobReports, intelReports, expandedReportId]);

  useEffect(() => {
    if (!expandedReportId) return;
    const run = () => {
      const detail = document.querySelector(
        ".secretary-job-report--expanded .secretary-job-report-expanded",
      );
      if (!detail) return;
      const root = detail.closest(
        ".hub-synced-tab-scroll-body",
      ) as HTMLElement | null;
      if (!root) {
        detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
        return;
      }
      const rootRect = root.getBoundingClientRect();
      const detailRect = detail.getBoundingClientRect();
      const pad = 16;
      if (detailRect.bottom > rootRect.bottom - pad) {
        root.scrollTo({
          top: root.scrollTop + (detailRect.bottom - rootRect.bottom) + pad,
          behavior: "smooth",
        });
      } else if (detailRect.top < rootRect.top + pad) {
        root.scrollTo({
          top: root.scrollTop + (detailRect.top - rootRect.top) - pad,
          behavior: "smooth",
        });
      }
    };
    requestAnimationFrame(() => requestAnimationFrame(run));
  }, [expandedReportId]);

  useEffect(() => {
    if (!coachDismissFirst || workTab !== "reports") return;
    const run = () => scrollGovJobReportCoachAnchor("gov-coach-anchor-job-report-dismiss");
    requestAnimationFrame(() => requestAnimationFrame(run));
  }, [coachDismissFirst, workTab, jobReports.length]);

  function intelJobStillOpen(postingId: string): boolean {
    const posting = state.jobPostings.find((row) => row.id === postingId);
    return posting != null && posting.status === "open" && posting.expiresAt > Date.now();
  }

  const openIntelJobIds = new Set<string>();
  for (const report of intelReports) {
    const ids =
      report.kind === "private" ? (report.findPostingIds ?? []) : [report.postingId];
    for (const id of ids) {
      if (intelJobStillOpen(id)) openIntelJobIds.add(id);
    }
  }

  function clearIntelDesk() {
    if (jobReports.length > 0) {
      dispatch({ type: "CLEAR_ALL_JOB_REPORTS" });
    }
    for (const report of intelReports) {
      dispatch({ type: "DISMISS_INTEL_REPORT", reportId: report.id });
    }
  }

  const canClearDesk = jobReports.length > 0 || intelReports.length > 0;
  const filtersActive = intelFilterIds.size < INTEL_REPORT_FILTERS.length;
  const shownReports = intelReports.filter((report) => {
    const kind = report.kind === "private" ? "private" : "public";
    const readId = readReportIds.has(report.id) ? "read" : "unread";
    return intelFilterIds.has(kind) && intelFilterIds.has(readId);
  });
  const filterSummary = INTEL_REPORT_FILTERS.filter((option) =>
    intelFilterIds.has(option.id),
  )
    .map((option) => option.label)
    .join(", ");

  return (
    <section
      className={`secretary-job-work secretary-job-work--${workTab}`}
      aria-label="Secretary job desk"
    >
      {workTab === "board" ? (
        <header className="secretary-job-work-toolbar secretary-job-work-toolbar--board">
          <div className="secretary-job-work-toolbar-row">
            <div
              id="secretary-job-board-toolbar-slot"
              className="secretary-job-work-toolbar-slot"
            />
          </div>
          <div
            id="secretary-job-board-active-filters-slot"
            className="secretary-job-work-toolbar-filters"
          />
        </header>
      ) : null}

      {workTab === "reports" ? (
        <div
          id="secretary-panel-reports"
          role="tabpanel"
          aria-labelledby="secretary-tab-reports"
          className="secretary-job-reports"
        >
          <div className="logbook-activity-toolbar secretary-intel-report-tools">
            <div className="logbook-filter-popover-wrap" ref={filterPopoverRef}>
              <label className="logbook-filter-trigger progression-hide-completed-check tab-queue-filter">
                <input
                  type="checkbox"
                  checked={filterOpen}
                  onChange={(event) => setFilterOpen(event.target.checked)}
                  aria-controls="intel-report-filter-panel"
                  aria-expanded={filterOpen}
                />
                Filter
                {filtersActive ? (
                  <span className="logbook-filter-active-label"> · {filterSummary}</span>
                ) : null}
              </label>
              {filterOpen ? (
                <div
                  id="intel-report-filter-panel"
                  className="logbook-filter-panel"
                  role="group"
                  aria-label="Intel report filters"
                >
                  <div className="logbook-filter-panel-options">
                    {INTEL_REPORT_FILTERS.map((option) => (
                      <label
                        key={option.id}
                        className="logbook-filter-option progression-hide-completed-check"
                      >
                        <input
                          type="checkbox"
                          checked={intelFilterIds.has(option.id)}
                          onChange={(event) => {
                            setIntelFilterIds((current) => {
                              const next = new Set(current);
                              if (event.target.checked) next.add(option.id);
                              else next.delete(option.id);
                              return next;
                            });
                          }}
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                  <div className="logbook-filter-panel-actions">
                    <button
                      type="button"
                      className="logbook-filter-action-btn"
                      onClick={() =>
                        setIntelFilterIds(
                          new Set(INTEL_REPORT_FILTERS.map((option) => option.id)),
                        )
                      }
                    >
                      Reset
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            <div className="logbook-activity-meta">
              <span
                className="logbook-activity-count muted"
                aria-label={
                  filtersActive
                    ? `${shownReports.length} of ${intelReports.length} reports`
                    : `${intelReports.length} reports`
                }
              >
                {filtersActive
                  ? `${shownReports.length}/${intelReports.length}`
                  : intelReports.length}
              </span>
              <button
                type="button"
                className="logbook-clear-all-btn"
                disabled={!canClearDesk}
                onClick={() => {
                  if (openIntelJobIds.size > 0) {
                    setClearWarnOpen(true);
                    return;
                  }
                  clearIntelDesk();
                }}
              >
                Clear all
              </button>
            </div>
          </div>
          {shownReports.length > 0 ? (
            <ul className="secretary-job-reports-list secretary-intel-reports">
              {shownReports.map((report) => {
                const expanded = expandedReportId === report.id;
                const read = readReportIds.has(report.id);
                const posting = state.jobPostings.find(
                  (row) => row.id === report.postingId,
                );
                const stamp = report.createdAt
                  ? formatLogTimeCellParts(report.createdAt)
                  : null;
                const canSend =
                  posting != null &&
                  posting.status === "open" &&
                  posting.expiresAt > Date.now();
                return (
                  <li
                    key={report.id}
                    className={`secretary-job-report${
                      report.kind === "private" ? " secretary-job-report--private" : ""
                    }${expanded ? " secretary-job-report--expanded" : ""}`}
                  >
                    <div className="secretary-job-report-row">
                      <button
                        type="button"
                        className="secretary-job-report-toggle"
                        aria-expanded={expanded}
                        onClick={() => {
                          const opening = expandedReportId !== report.id;
                          setExpandedReportId(opening ? report.id : null);
                          if (!opening || read) return;
                          setReadReportIds((current) => {
                            const next = new Set(current);
                            next.add(report.id);
                            try {
                              localStorage.setItem(
                                INTEL_REPORT_READ_KEY,
                                JSON.stringify([...next]),
                              );
                            } catch {
                              /* ignore */
                            }
                            return next;
                          });
                        }}
                      >
                        <div className="secretary-job-report-body">
                          <div className="secretary-job-report-topline">
                            <span className="secretary-job-report-line1">
                              {report.kind === "private"
                                ? `Private scout · ${report.title}`
                                : `Public intel · ${report.title}`}
                            </span>
                            {stamp ? (
                              <time
                                className="secretary-job-report-time"
                                dateTime={new Date(report.createdAt).toISOString()}
                              >
                                {stamp.date} {stamp.time}
                              </time>
                            ) : null}
                          </div>
                          <span className="secretary-job-report-line2 muted">
                            {report.kind === "private"
                              ? `${report.findPostingIds?.length ?? 0} contracts`
                              : report.band}{" "}
                            · {read ? "Read" : "Unread"}
                            {posting == null ||
                            posting.status !== "open" ||
                            posting.expiresAt <= Date.now()
                              ? " · Expired"
                              : ""}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="secretary-job-report-dismiss"
                        aria-label="Dismiss intel report"
                        onClick={() =>
                          dispatch({
                            type: "DISMISS_INTEL_REPORT",
                            reportId: report.id,
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                    {expanded ? (
                      <div className="secretary-job-report-expanded" role="region">
                        {report.kind === "private" && report.findPostingIds?.length ? (
                          <ul className="private-scout-finds">
                            {report.findPostingIds.map((findId) => {
                              const find = state.jobPostings.find(
                                (row) => row.id === findId,
                              );
                              if (!find || find.status !== "open" || find.expiresAt <= Date.now()) {
                                return null;
                              }
                              let label = find.title ?? "Contract";
                              let pay = "";
                              try {
                                const def = jobDefinitionForPosting(find);
                                label = def.title;
                                pay = formatContractPayout(
                                  find,
                                  "compact",
                                  isPostingIntelSolid(state, find.id),
                                );
                              } catch {
                                pay = "";
                              }
                              return (
                                <li key={findId} className="private-scout-find">
                                  <span className="private-scout-find-copy">
                                    <span className="private-scout-find-title">
                                      T{find.tier ?? 1} · {label}
                                    </span>
                                    {pay ? (
                                      <span className="private-scout-find-pay">{pay}</span>
                                    ) : null}
                                  </span>
                                  <button
                                    type="button"
                                    className="map-hex-job-send"
                                    onClick={() => setSendPostingId(find.id)}
                                  >
                                    Send
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                        {report.kind !== "private" &&
                        report.band === "Solid" &&
                        canSend &&
                        posting ? (
                          <SolidDeploy
                            state={state}
                            posting={posting}
                            onDeploy={(crew) => {
                              setDeployCrew(crew);
                              setSendPostingId(posting.id);
                            }}
                          />
                        ) : null}
                        {intelReportDisplayLines(report, posting).map((line) => (
                          <p key={line} className="secretary-job-report-detail-line">
                            {line}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {coachReports && jobReports.length > 0 ? (
            <ul className="secretary-job-reports-list">
              {jobReports.map((entry, index) => {
                const expanded = expandedReportId === entry.id;
                const detailLines = jobReportExpandedLines(
                  entry,
                  state.activityLog,
                );
                return (
                  <li
                    key={entry.id}
                    className={[
                      "secretary-job-report",
                      `secretary-job-report-${entry.category}`,
                      expanded ? "secretary-job-report--expanded" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <div className="secretary-job-report-row">
                      <button
                        type="button"
                        className="secretary-job-report-toggle"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedReportId((id) =>
                            id === entry.id ? null : entry.id,
                          )
                        }
                      >
                        <div className="secretary-job-report-body">
                          <span className="secretary-job-report-line1">
                            {jobReportHeadline(entry)}
                          </span>
                          <span className="secretary-job-report-line2 muted">
                            {jobReportBrief(entry, state.activityLog)}
                          </span>
                        </div>
                      </button>
                      <button
                        type="button"
                        id={
                          coachDismissFirst && index === 0
                            ? "gov-coach-anchor-job-report-dismiss"
                            : undefined
                        }
                        className="secretary-job-report-dismiss"
                        aria-label="Dismiss report"
                        onClick={() =>
                          dispatch({
                            type: "DISMISS_JOB_REPORT",
                            logEntryId: entry.id,
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                    {expanded && detailLines.length > 0 ? (
                      <div
                        className="secretary-job-report-expanded"
                        role="region"
                        aria-label="Report details"
                      >
                        {detailLines.map((line, i) => (
                          <p key={i} className="secretary-job-report-detail-line">
                            {line}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted secretary-job-reports-empty">
              {intelReports.length === 0
                ? "No intel reports yet. Send scouts from a contract on the map."
                : "No reports match this filter."}
            </p>
          )}
        </div>
      ) : (
        <div
          id="secretary-panel-board"
          role="tabpanel"
          aria-labelledby="secretary-tab-board"
          className="secretary-job-board"
        >
          <JobBoard
            state={state}
            dispatch={dispatch}
            embedded
            embeddedActive
          />
        </div>
      )}
      {sendPosting ? (
        <MapWorldJobEngageDialog
          state={state}
          dispatch={dispatch}
          posting={sendPosting}
          initialAssignment={deployCrew ?? undefined}
          onClose={() => {
            setSendPostingId(null);
            setDeployCrew(null);
          }}
          onEngaged={() => {
            setSendPostingId(null);
            setDeployCrew(null);
          }}
        />
      ) : null}
      {clearWarnOpen ? (
        <ConfirmDialog
          title="Clear intel reports?"
          message={`${openIntelJobIds.size} scouted job${
            openIntelJobIds.size === 1 ? " is" : "s are"
          } still open. These reports leave the intel list. Private scout keeps its open jobs until they expire. The read stays on each contract.`}
          confirmLabel="Clear all"
          cancelLabel="Keep reports"
          onConfirm={() => {
            clearIntelDesk();
            setClearWarnOpen(false);
          }}
          onCancel={() => setClearWarnOpen(false)}
        />
      ) : null}
    </section>
  );
}
