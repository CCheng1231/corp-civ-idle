import { formatNumber, OFFICE_LABELS, officeSiteLabel, resourceCostParts } from "./constants";
import { isBranchOfficeId } from "./branchSites";
import type {
  GameState,
  LogCategory,
  LogEntry,
  OfficeLocationId,
  ResourceCost,
} from "./types";

export const MAX_ACTIVITY_LOG_ENTRIES = 250;
export const MAX_SECRETARY_JOB_REPORTS = 20;

export const LOG_CATEGORY_LABELS: Record<LogCategory, string> = {
  structure_upgrade: "Structure upgrades",
  structure_complete: "Structure upgrades",
  structure_sell: "Structure sells",
  structure_cancel: "Structure cancels",
  research: "Research",
  research_complete: "Research",
  research_cancel: "Research cancels",
  recruit: "Recruitment",
  recruit_cancel: "Recruitment cancels",
  transfer: "Staff relocation",
  transfer_arrival: "Staff relocation",
  bid_start: "Bids",
  bid_complete: "Bids",
  job_engage: "Job",
  job_cancel: "Job",
  job_complete: "Job",
  phase: "Milestones",
  secretary: "Secretary",
};

/** Build, upgrade, sell, and hire rows stay on their own tabs. */
export const LOG_HIDDEN_CATEGORIES: readonly LogCategory[] = [
  "structure_upgrade",
  "structure_complete",
  "structure_cancel",
  "structure_sell",
  "recruit",
  "recruit_cancel",
];

export function isVisibleLogEntry(
  entry: Pick<LogEntry, "category"> & { summary?: string },
): boolean {
  if (LOG_HIDDEN_CATEGORIES.includes(entry.category)) return false;
  if (entry.category === "job_engage") return false;
  const summary = entry.summary ?? "";
  if (/^Shift complete:/i.test(summary) || /^Job completed:/i.test(summary)) {
    return false;
  }
  return true;
}

export const LOG_FILTER_GROUPS: { id: string; label: string; categories: LogCategory[] }[] = [
  { id: "all", label: "All", categories: [] },
  { id: "research", label: "Research", categories: ["research", "research_complete", "research_cancel"] },
  {
    id: "staff",
    label: "Staff travel",
    categories: ["transfer", "transfer_arrival"],
  },
  { id: "bids", label: "Bids", categories: ["bid_start", "bid_complete"] },
  {
    id: "jobs",
    label: "Job",
    categories: ["job_engage", "job_cancel", "job_complete"],
  },
  { id: "milestones", label: "Milestones", categories: ["phase"] },
  {
    id: "cancels",
    label: "Cancels",
    categories: ["research_cancel", "job_cancel"],
  },
];

export function cloneResourceCost(cost: ResourceCost | undefined): ResourceCost | undefined {
  if (!cost) return undefined;
  const out: ResourceCost = {};
  const keys: (keyof ResourceCost)[] = [
    "cash",
    "supply",
    "connection",
    "mood",
    "reputation",
    "govReputation",
    "electricity",
  ];
  for (const key of keys) {
    const val = cost[key];
    if (val != null && val > 0) out[key] = val;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function pushActivityLog(
  log: LogEntry[],
  entry: Omit<LogEntry, "id" | "at"> & { at?: number },
): LogEntry[] {
  const full: LogEntry = {
    id: `${entry.at ?? Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    at: entry.at ?? Date.now(),
    category: entry.category,
    summary: entry.summary,
    detail: entry.detail,
    officeId: entry.officeId,
    spent: cloneResourceCost(entry.spent),
    gained: cloneResourceCost(entry.gained),
    impacts: entry.impacts,
  };
  return [full, ...log].slice(0, MAX_ACTIVITY_LOG_ENTRIES);
}

/** Pre-return payout rows — secretary waits for the crew-back report. */
export function isPreReturnJobLog(entry: LogEntry): boolean {
  return (
    /^Shift complete:/i.test(entry.summary) ||
    /^Job completed:/i.test(entry.summary) ||
    /^Withdrawn from .+ \((early|posting expired)\)$/i.test(entry.summary)
  );
}

/** Secretary FYI rows (crew returned summaries, not pre-return payout lines). */
export function isSecretaryJobReportEntry(
  entry: Pick<LogEntry, "category" | "summary">,
): boolean {
  return (
    (entry.category === "job_complete" || entry.category === "job_cancel") &&
    !isPreReturnJobLog(entry as LogEntry)
  );
}

/** Undismissed secretary job reports, newest first (activity log order). */
export function pendingJobReportEntries(state: GameState): LogEntry[] {
  const dismissed = new Set(state.dismissedJobReportIds ?? []);
  return state.activityLog.filter(
    (entry) => isSecretaryJobReportEntry(entry) && !dismissed.has(entry.id),
  );
}

/** Auto-dismiss oldest reports when the undismissed queue exceeds the cap. */
export function trimSecretaryJobReports(
  state: GameState,
  cap = MAX_SECRETARY_JOB_REPORTS,
): GameState {
  const pending = pendingJobReportEntries(state);
  if (pending.length <= cap) return state;
  const dismissed = new Set(state.dismissedJobReportIds ?? []);
  for (const entry of pending.slice(cap)) {
    dismissed.add(entry.id);
  }
  return { ...state, dismissedJobReportIds: [...dismissed] };
}

export function appendActivityLogs(
  state: GameState,
  entries: Omit<LogEntry, "id" | "at">[],
  at?: number,
): GameState {
  if (entries.length === 0) return state;
  let log = state.activityLog;
  const timestamp = at ?? Date.now();
  for (const entry of entries) {
    log = pushActivityLog(log, { ...entry, at: timestamp });
  }
  let next: GameState = { ...state, activityLog: log };
  if (entries.some((entry) => isSecretaryJobReportEntry(entry))) {
    next = trimSecretaryJobReports(next);
  }
  return next;
}

export function formatLogResourceCost(
  cost: ResourceCost | undefined,
  prefix: "spent" | "gained",
): string | null {
  if (!cost) return null;
  const text = formatLogCostCell(cost);
  if (text === "—") return null;
  return prefix === "spent" ? `Spent: ${text}` : `Gained: ${text}`;
}

/** Plain cell text for spreadsheet columns (no "Spent:" prefix). */
export function formatLogCostCell(cost: ResourceCost | undefined): string {
  if (!cost) return "—";
  const parts = resourceCostParts(cost);
  if (parts.length === 0) return "—";
  return parts.map((part) => `${part.label} ${formatNumber(part.amount)}`).join(", ");
}

/** Log fields for queue cancel — mirrors upgrade rows (spent + gained columns). */
export function queueCancelLogFields(
  spent: ResourceCost,
  refund: ResourceCost,
): Pick<LogEntry, "spent" | "gained" | "impacts"> {
  const gainedText = formatLogCostCell(refund);
  return {
    spent: cloneResourceCost(spent),
    gained: cloneResourceCost(refund),
    impacts: [
      "Removed from queue",
      gainedText !== "—"
        ? `Refunded ${gainedText}`
        : "No resources refunded",
      "Power 100%; other resources 95% (rounded down)",
    ],
  };
}

export function formatLogImpactsCell(impacts: string[] | undefined): string {
  if (!impacts?.length) return "—";
  return impacts.join("; ");
}

export function formatLogTimestamp(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

/** Compact time column for spreadsheet rows (date + time, no seconds). */
export function formatLogTimeCellParts(at: number): { date: string; time: string } {
  const d = new Date(at);
  return {
    date: d.toLocaleDateString(undefined, {
      month: "2-digit",
      day: "2-digit",
    }),
    time: d.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
  };
}

const JOB_SUMMARY_RULES: { pattern: RegExp; kicker: string }[] = [
  { pattern: /^Crew returned from (.+)$/i, kicker: "Crew returned" },
  { pattern: /^Recalled from (.+) \(before arrival\)$/i, kicker: "Recalled before arrival" },
  { pattern: /^Withdrawn from (.+) \(early\)$/i, kicker: "Withdrawn early" },
  { pattern: /^Withdrawn from (.+) \(posting expired\)$/i, kicker: "Posting expired" },
  { pattern: /^Job completed: (.+)$/i, kicker: "Job complete" },
  { pattern: /^Shift complete: (.+)$/i, kicker: "Shift complete" },
  { pattern: /^Engaged: (.+)$/i, kicker: "Deployed" },
  { pattern: /^Intel en route: (.+)$/i, kicker: "Intel en route" },
  { pattern: /^Intel recalled: (.+)$/i, kicker: "Intel recalled" },
  { pattern: /^Intel report: (.+)$/i, kicker: "Intel report" },
];

function splitJobSummary(summary: string): { kicker: string; title: string } | null {
  for (const rule of JOB_SUMMARY_RULES) {
    const title = summary.match(rule.pattern)?.[1]?.trim();
    if (title) return { kicker: rule.kicker, title };
  }
  return null;
}

function isCrewImpact(line: string): boolean {
  return /^\d+\s*×\s+\S/.test(line.trim());
}

function cashGained(entry: LogEntry, activityLog?: LogEntry[]): number | null {
  const sources = [entry];
  if (activityLog) {
    const payout = relatedJobPayoutLog(activityLog, entry);
    if (payout) sources.push(payout);
  }
  for (const source of sources) {
    const cash = source.gained?.cash;
    if (cash != null && cash > 0) return cash;
  }
  return null;
}

function quitNote(impacts: string[] | undefined): string | null {
  if (!impacts?.length) return null;
  const quits = impacts.map((line) => line.trim()).filter((line) => /quit/i.test(line));
  return quits.length > 0 ? quits.join(", ") : null;
}

function shiftHoursLabel(impacts: string[] | undefined): string | null {
  const line = impacts?.find((item) => /shift ~/i.test(item));
  const hours = line?.match(/~\s*(\d+)\s*hr/i)?.[1];
  return hours ? `~${hours} hr shift` : null;
}

function hexLabel(impacts: string[] | undefined): string | null {
  const line = impacts?.find((item) => /\bhex\b/i.test(item));
  const hex = line?.match(/(\d+)\s*hex/i)?.[1];
  return hex ? `${hex} hex` : null;
}

/** Deploy row for this contract, at or before the entry. */
function relatedEngageLog(
  activityLog: LogEntry[] | undefined,
  entry: LogEntry,
  title: string,
): LogEntry | null {
  if (!activityLog) return /^Engaged: /i.test(entry.summary) ? entry : null;
  let best: LogEntry | null = /^Engaged: /i.test(entry.summary) ? entry : null;
  for (const other of activityLog) {
    if (!/^Engaged: /i.test(other.summary)) continue;
    if (splitJobSummary(other.summary)?.title !== title) continue;
    if (other.at > entry.at) continue;
    if (!best || other.at > best.at) best = other;
  }
  return best;
}

export interface LogEntryFact {
  text: string;
  emphasis?: "cash";
}

export interface LogEntryCard {
  /** Status when the subject is a separate line, e.g. "Crew returned". */
  kicker: string | null;
  title: string;
  /** Shown on the closed row. */
  facts: LogEntryFact[];
  /** Shown after the row slides open. */
  details?: string[];
}

/** Player-facing log row: job name, payout, crew, and office — not a category chip. */
export function logEntryCard(
  entry: LogEntry,
  activityLog?: LogEntry[],
  state?: GameState,
): LogEntryCard {
  const site = entry.officeId ? officeLabel(entry.officeId, state) : "";
  const job = splitJobSummary(entry.summary);
  if (job) {
    const facts: LogEntryFact[] = [];
    const cash = cashGained(entry, activityLog);
    if (cash != null) {
      facts.push({ text: `$${formatNumber(cash)}`, emphasis: "cash" });
    }
    const engage = relatedEngageLog(activityLog, entry, job.title);
    const isDeploy = /^Engaged: /i.test(entry.summary);
    const hours = shiftHoursLabel(engage?.impacts ?? entry.impacts);
    if (hours) facts.push({ text: hours });
    if (isDeploy) {
      const hex = hexLabel(entry.impacts);
      if (hex) facts.push({ text: hex });
    }
    if (isDeploy && entry.spent?.supply) {
      facts.push({ text: `Supply ${formatNumber(entry.spent.supply)}` });
    }
    const crew = entry.impacts?.find((line) => isCrewImpact(line));
    if (crew) facts.push({ text: crew.trim() });
    const quit = quitNote(entry.impacts);
    if (quit) facts.push({ text: quit });
    return {
      kicker: site ? `${job.kicker} · ${site}` : job.kicker,
      title: job.title,
      facts,
    };
  }

  const scoutDone = entry.summary.match(/^Private scout: (.+?) · (\d+) contracts$/i);
  if (scoutDone) {
    const departure = relatedScoutDeparture(activityLog, entry, scoutDone[1]);
    const trip = scoutTripParts(entry, departure);
    return {
      kicker: null,
      title: `Private scout · ${scoutDone[1]}`,
      facts: [
        {
          text: [`${scoutDone[2]} contracts`, trip.hours].filter(Boolean).join(" · "),
        },
      ],
      details: [
        ...(trip.crew ? trip.crew.split(", ") : []),
        ...(trip.target ? [`Target ${trip.target}`] : []),
      ],
    };
  }
  const scoutOut = entry.summary.match(/^Private scout en route: (.+?) · (\d+h)$/i);
  if (scoutOut) {
    const rest = scoutTripFacts(entry).filter((line) => line !== scoutOut[2]);
    return {
      kicker: null,
      title: `Private scout · ${scoutOut[1]}`,
      facts: [{ text: [`En route · ${scoutOut[2]}`, ...rest].join(" · ") }],
    };
  }

  const facts: LogEntryFact[] = [];
  const gained = formatLogCostCell(entry.gained);
  const spent = formatLogCostCell(entry.spent);
  if (gained !== "—") {
    facts.push({
      text: gained,
      emphasis: entry.gained?.cash ? "cash" : undefined,
    });
  }
  if (spent !== "—") facts.push({ text: `Spent ${spent}` });
  if (site && !entry.summary.includes(site)) facts.push({ text: site });
  return { kicker: null, title: logEntryHeadline(entry), facts };
}

/** Compact player-facing headline for log list rows. */
export function logEntryHeadline(entry: LogEntry): string {
  if (/^Crew returned from /i.test(entry.summary)) {
    return "Crew returned: Job complete";
  }
  if (/^Recalled from /i.test(entry.summary)) {
    return "Crew recalled";
  }
  if (/^Withdrawn from /i.test(entry.summary)) {
    return "Crew withdrawn";
  }
  if (/^Job completed: /i.test(entry.summary)) {
    return "Job complete";
  }
  if (/^Shift complete: /i.test(entry.summary)) {
    return "Shift complete";
  }
  const engaged = entry.summary.match(/^Engaged: (.+)$/i);
  if (engaged) {
    return `Deployed: ${engaged[1]}`;
  }
  const beforeAt = entry.summary.split(" at ")[0]?.trim();
  if (beforeAt && beforeAt.length < entry.summary.length && beforeAt.length <= 44) {
    return beforeAt;
  }
  if (entry.summary.length <= 44) return entry.summary;
  const colon = entry.summary.indexOf(":");
  if (colon > 0 && colon < 36) {
    return entry.summary.slice(0, colon + 1).trim();
  }
  return `${entry.summary.slice(0, 42).trim()}…`;
}

function scoutTripParts(
  entry: LogEntry,
  earlier?: LogEntry | null,
): { hours?: string; crew?: string; target?: string } {
  const impacts = [...(earlier?.impacts ?? []), ...(entry.impacts ?? [])];
  const hours =
    impacts.find((line) => /^\d+h$/.test(line.trim())) ??
    entry.summary.match(/· (\d+h)$/)?.[1] ??
    earlier?.summary.match(/· (\d+h)$/)?.[1];
  const crew = impacts.find((line) => line.includes("×"));
  const target = impacts.find((line) => line.startsWith("Target "))?.replace(/^Target /, "");
  return { hours, crew, target };
}

function scoutTripFacts(entry: LogEntry, earlier?: LogEntry | null): string[] {
  const trip = scoutTripParts(entry, earlier);
  return [trip.hours, trip.crew, trip.target].filter((line): line is string => Boolean(line));
}

function relatedScoutDeparture(
  activityLog: LogEntry[] | undefined,
  entry: LogEntry,
  region: string,
): LogEntry | null {
  let best: LogEntry | null = null;
  for (const row of activityLog ?? []) {
    if (row.at > entry.at) continue;
    if (entry.officeId && row.officeId && row.officeId !== entry.officeId) continue;
    const match = row.summary.match(/^Private scout en route: (.+?) · \d+h$/i);
    if (!match || match[1] !== region) continue;
    if (!best || row.at > best.at) best = row;
  }
  return best;
}

function jobTitleFromReturnLog(summary: string): string | null {
  const match = summary.match(/^Crew returned from (.+)$/i);
  return match?.[1] ?? null;
}

function jobTitleFromPayoutLog(summary: string): string | null {
  let match = summary.match(/^Shift complete: (.+)$/i);
  if (match) return match[1];
  match = summary.match(/^Job completed: (.+)$/i);
  if (match) return match[1];
  match = summary.match(/^Withdrawn from (.+?) \((early|posting expired)\)$/i);
  if (match) return match[1];
  return null;
}

function relatedJobPayoutLog(
  activityLog: LogEntry[],
  returnEntry: LogEntry,
): LogEntry | null {
  const title = jobTitleFromReturnLog(returnEntry.summary);
  if (!title) return null;

  let best: LogEntry | null = null;
  for (const entry of activityLog) {
    if (!isPreReturnJobLog(entry)) continue;
    if (jobTitleFromPayoutLog(entry.summary) !== title) continue;
    if (entry.at > returnEntry.at) continue;
    if (!best || entry.at > best.at) best = entry;
  }
  return best;
}

/** Cash pill label for log rows, e.g. "Cash: 80". */
export function logEntryCashTag(
  entry: LogEntry,
  activityLog?: LogEntry[],
): string | null {
  const sources = [entry];
  if (activityLog) {
    const payoutLog = relatedJobPayoutLog(activityLog, entry);
    if (payoutLog) sources.push(payoutLog);
  }
  for (const source of sources) {
    const cash = source.gained?.cash;
    if (cash != null && cash > 0) {
      return `Cash: ${formatNumber(cash)}`;
    }
  }
  return null;
}

export function officeLabel(
  officeId: OfficeLocationId | undefined,
  state?: GameState,
): string {
  if (!officeId) return "";
  if (state) return officeSiteLabel(state, officeId);
  if (officeId === "hq") return OFFICE_LABELS.hq;
  if (isBranchOfficeId(officeId)) return "Branch Office";
  return officeId;
}
