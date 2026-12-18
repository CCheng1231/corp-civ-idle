import { hiddenTotalCash, jobDefinitionForPosting } from "./jobCatalog";
import { jobSiteCoordForPosting, jobSiteRegionForPosting } from "./jobMapCoords";
import { jobTravelDurationMsToCoord } from "./mapTravel";
import {
  formatContractDollars,
  formatContractInfo,
  formatContractPayout,
  intelBand,
  intelSentFromScouts,
  regionIntelModifier,
  solidRequirement,
  type IntelBandName,
} from "./contractIntel";
import {
  securityCoveragePerDefenseUnit,
  securityDemandPerUnit,
} from "./jobSecurity";
import { appendActivityLogs } from "./logbook";
import { completePrivateScout } from "./privateScout";
import { resolveOfficeLocation } from "./officeSelection";
import { RECRUITMENT_UNITS } from "./recruitmentData";
import { scheduleTimerAt, timerHasElapsed } from "./timers";
import {
  addAssignmentToRoster,
  assignmentCount,
  canAssignFromRoster,
  subtractAssignmentFromRoster,
  totalAssigned,
} from "./unitEffects";
import type {
  GameState,
  IntelReport,
  IntelTrip,
  JobDefinition,
  JobPosting,
  PostingIntelProgress,
  UnitAssignment,
  UnitId,
} from "./types";

export function isPostingIntelSolid(state: GameState, postingId: string): boolean {
  return (state.postingIntel ?? []).some(
    (row) => row.postingId === postingId && row.solid,
  );
}

export function postingIntelProgress(
  state: GameState,
  postingId: string,
): PostingIntelProgress | null {
  return (state.postingIntel ?? []).find((row) => row.postingId === postingId) ?? null;
}

export function intelTripForPosting(
  state: GameState,
  postingId: string,
): IntelTrip | null {
  return (state.intelTrips ?? []).find((trip) => trip.postingId === postingId) ?? null;
}

export function intelSentFromAssignment(assignment: UnitAssignment): number {
  const units: { tier: number; count: number }[] = [];
  for (const def of RECRUITMENT_UNITS) {
    if (def.category !== "intel") continue;
    const count = assignmentCount(assignment, def.id);
    if (count > 0) units.push({ tier: def.tier, count });
  }
  return intelSentFromScouts(units);
}

export function intelTripBlockReason(
  state: GameState,
  postingId: string,
): string | null {
  if (isPostingIntelSolid(state, postingId)) return "Intel is already solid";
  const trip = intelTripForPosting(state, postingId);
  if (trip?.phase === "outbound") return "Scouts are already on the way";
  if (trip?.phase === "returning") return "Scouts are still heading home";
  const posting = state.jobPostings.find((row) => row.id === postingId);
  if (!posting || posting.status !== "open") return "That contract is closed";
  return null;
}

export function previewIntelDispatch(
  state: GameState,
  posting: JobPosting,
  assignment: UnitAssignment,
): {
  tripIntel: number;
  totalIntel: number;
  solidReq: number;
  band: IntelBandName;
} {
  const def = jobDefinitionForPosting(posting);
  const solidReq = solidRequirement({
    jobTier: def.tier,
    regionIntelModifier: regionIntelModifier(
      jobSiteRegionForPosting(posting, def, state.settings),
    ),
  });
  const tripIntel = intelSentFromAssignment(assignment);
  const already = postingIntelProgress(state, posting.id)?.intelSent ?? 0;
  const totalIntel = already + tripIntel;
  return {
    tripIntel,
    totalIntel,
    solidReq,
    band: intelBand(totalIntel, solidReq),
  };
}

function cappedUnitName(name: string): string {
  return name.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function crewCost(assignment: UnitAssignment): string {
  const parts: string[] = [];
  for (const unit of RECRUITMENT_UNITS) {
    const count = assignmentCount(assignment, unit.id);
    if (count > 0) parts.push(`${cappedUnitName(unit.name)} x ${count}`);
  }
  return parts.join(", ") || "No units";
}

function crewLine(assignment: UnitAssignment, spent: boolean): string {
  const who = crewCost(assignment);
  return spent ? `Cost: ${who}` : `Recalled: ${who}`;
}

function bonusReportLine(posting: JobPosting, def: JobDefinition): string {
  const parts: string[] = [];
  const supply = Math.max(0, Math.floor(def.completionPayout?.supply ?? 0));
  const connection = Math.max(0, Math.floor(def.completionPayout?.connection ?? 0));
  if (supply > 0) parts.push(`${supply.toLocaleString("en-US")} SUP`);
  if (connection > 0) parts.push(`${connection.toLocaleString("en-US")} CON`);
  const cash = Math.round(hiddenTotalCash(def) * def.bonusPercent);
  parts.push(formatContractDollars(cash));
  return `Bonus: ${parts.join(" · ")}`;
}

function cheapestUnit(
  category: "farming" | "defense",
  minTier: number,
): { id: UnitId; name: string; tier: number } | null {
  const matches = RECRUITMENT_UNITS.filter(
    (unit) => unit.category === category && unit.tier >= minTier,
  ).sort((a, b) => (a.cost.cash ?? 0) - (b.cost.cash ?? 0) || a.tier - b.tier);
  const unit = matches[0];
  if (!unit) return null;
  return { id: unit.id, name: unit.name, tier: unit.tier };
}

export function recommendedCrewAssignment(def: JobDefinition): UnitAssignment {
  const shiftHours = def.durationSec / 3600;
  if (!(shiftHours > 0) || !(def.unitHoursTotal > 0)) return {};
  const workUnit = cheapestUnit("farming", def.minUnitTier ?? def.tier);
  if (!workUnit) return {};
  const work = Math.max(1, Math.ceil(def.unitHoursTotal / shiftHours));
  const next: UnitAssignment = { [workUnit.id]: work };
  const defense = cheapestUnit("defense", 1);
  if (!defense) return next;
  const demand = work * securityDemandPerUnit(workUnit.tier);
  const cover = securityCoveragePerDefenseUnit(defense.tier);
  const guards = cover > 0 ? Math.ceil(demand / cover) : 0;
  if (guards > 0) next[defense.id] = guards;
  return next;
}

export function recommendedCrewLine(def: JobDefinition): string | null {
  const assignment = recommendedCrewAssignment(def);
  const parts: string[] = [];
  for (const unit of RECRUITMENT_UNITS) {
    const count = assignment[unit.id] ?? 0;
    if (count > 0) parts.push(`${count} ${unit.name}`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

function solidReportLines(
  posting: JobPosting,
  def: JobDefinition,
  assignment: UnitAssignment,
): string[] {
  const lines = [
    crewLine(assignment, true),
    formatContractInfo({
      tier: 1,
      durationSec: def.durationSec,
      poolCash: hiddenTotalCash(def),
    }),
    formatContractPayout({ ...posting, tier: 1 }),
    bonusReportLine(posting, def),
  ];
  const crew = recommendedCrewLine(def);
  if (crew) lines.push(`Recommended crew · ${crew}`);
  return lines;
}

function partialReportLines(assignment: UnitAssignment): string[] {
  return [crewLine(assignment, true), "Contract card unchanged."];
}

export function startIntelTrip(
  state: GameState,
  postingId: string,
  crewAssigned: UnitAssignment,
  now: number,
): GameState {
  const blocked = intelTripBlockReason(state, postingId);
  if (blocked) return state;
  if (totalAssigned(crewAssigned) <= 0) return state;
  if (intelSentFromAssignment(crewAssigned) <= 0) return state;
  const posting = state.jobPostings.find((row) => row.id === postingId);
  if (!posting || posting.expiresAt <= now) return state;
  const officeId = resolveOfficeLocation(state);
  const roster = state.contractorsByLocation[officeId];
  if (!roster || !canAssignFromRoster(roster, crewAssigned)) return state;

  const def = jobDefinitionForPosting(posting);
  const travelMs = jobTravelDurationMsToCoord(
    state,
    officeId,
    jobSiteCoordForPosting(posting, def, state.settings),
  );
  const trip: IntelTrip = {
    id: `intel_${postingId}_${now}`,
    postingId,
    officeId,
    crewAssigned,
    intelSent: intelSentFromAssignment(crewAssigned),
    phase: "outbound",
    travelStartedAt: now,
    travelArrivesAt: scheduleTimerAt(state, now, travelMs),
  };
  const next: GameState = {
    ...state,
    contractorsByLocation: {
      ...state.contractorsByLocation,
      [officeId]: subtractAssignmentFromRoster(roster, crewAssigned),
    },
    intelTrips: [...(state.intelTrips ?? []), trip],
  };
  return appendActivityLogs(
    next,
    [
      {
        category: "secretary",
        summary: `Intel en route: ${def.title}`,
        officeId,
        impacts: [
          `${trip.intelSent} INT on arrival`,
        ],
      },
    ],
    now,
  );
}

export function recallIntelTrip(
  state: GameState,
  tripId: string,
  now: number,
): GameState {
  const trip = (state.intelTrips ?? []).find((row) => row.id === tripId);
  if (!trip || trip.phase !== "outbound") return state;
  const posting = state.jobPostings.find((row) => row.id === trip.postingId);
  let title = trip.kind === "private" ? "Private scout" : "contract";
  let travelMs = Math.max(0, trip.travelArrivesAt - trip.travelStartedAt);
  if (posting) {
    const def = jobDefinitionForPosting(posting);
    title = def.title;
    travelMs = jobTravelDurationMsToCoord(
      state,
      trip.officeId,
      jobSiteCoordForPosting(posting, def, state.settings),
    );
  }
  const next: GameState = {
    ...state,
    intelTrips: (state.intelTrips ?? []).map((row) =>
      row.id === tripId
        ? {
            ...row,
            phase: "returning",
            travelStartedAt: now,
            travelArrivesAt: scheduleTimerAt(state, now, travelMs),
          }
        : row,
    ),
  };
  return appendActivityLogs(
    next,
    [
      {
        category: "secretary",
        summary: `Intel recalled: ${title}`,
        officeId: trip.officeId,
        impacts: ["Scouts were not spent", "Heading home"],
      },
    ],
    now,
  );
}

function restoreCrew(state: GameState, trip: IntelTrip): GameState {
  const roster = state.contractorsByLocation[trip.officeId];
  if (!roster) return state;
  return {
    ...state,
    contractorsByLocation: {
      ...state.contractorsByLocation,
      [trip.officeId]: addAssignmentToRoster(roster, trip.crewAssigned),
    },
  };
}

function finishOutbound(state: GameState, trip: IntelTrip, now: number): GameState {
  const posting = state.jobPostings.find((row) => row.id === trip.postingId);
  if (!posting || posting.status !== "open" || posting.expiresAt <= now) {
    const restored = restoreCrew(state, trip);
    return {
      ...restored,
      intelTrips: (restored.intelTrips ?? []).filter((row) => row.id !== trip.id),
    };
  }
  const def = jobDefinitionForPosting(posting);
  const solidReq = solidRequirement({
    jobTier: def.tier,
    regionIntelModifier: regionIntelModifier(
      jobSiteRegionForPosting(posting, def, state.settings),
    ),
  });
  const already = postingIntelProgress(state, posting.id)?.intelSent ?? 0;
  const totalIntel = already + trip.intelSent;
  const band = intelBand(totalIntel, solidReq);
  const progress: PostingIntelProgress = {
    postingId: posting.id,
    intelSent: totalIntel,
    band,
    solid: band === "Solid",
  };
  const report: IntelReport = {
    id: `intel_report_${trip.id}`,
    postingId: posting.id,
    title: def.title,
    createdAt: now,
    band,
    lines:
      band === "Solid"
        ? solidReportLines(posting, def, trip.crewAssigned)
        : partialReportLines(trip.crewAssigned),
  };
  const without = (state.postingIntel ?? []).filter(
    (row) => row.postingId !== posting.id,
  );
  const next: GameState = {
    ...state,
    postingIntel: [...without, progress],
    intelReports: [report, ...(state.intelReports ?? [])],
    intelTrips: (state.intelTrips ?? []).filter((row) => row.id !== trip.id),
  };
  return appendActivityLogs(
    next,
    [
      {
        category: "secretary",
        summary: `Intel report: ${def.title} · ${band}`,
        officeId: trip.officeId,
        impacts: [`${totalIntel} / ${solidReq} INT`, "Scouts spent"],
      },
    ],
    now,
  );
}

export function processIntelTrips(state: GameState, now: number): GameState {
  const trips = state.intelTrips ?? [];
  if (trips.length === 0) return state;
  let next = state;
  for (const trip of trips) {
    const current = (next.intelTrips ?? []).find((row) => row.id === trip.id);
    if (!current) continue;
    if (!timerHasElapsed(now, current.travelArrivesAt, next)) continue;
    if (current.kind === "private" && current.phase === "outbound") {
      next = completePrivateScout(next, current, now);
      continue;
    }
    if (current.phase === "returning") {
      const restored = restoreCrew(next, current);
      next = {
        ...restored,
        intelTrips: (restored.intelTrips ?? []).filter((row) => row.id !== current.id),
      };
      continue;
    }
    next = finishOutbound(next, current, now);
  }
  return next;
}

export function dismissIntelReport(state: GameState, reportId: string): GameState {
  if ((state.dismissedIntelReportIds ?? []).includes(reportId)) return state;
  return {
    ...state,
    dismissedIntelReportIds: [...(state.dismissedIntelReportIds ?? []), reportId],
  };
}

/** Saved reports keep older wording. Show the current lines. */
export function intelReportDisplayLines(
  report: IntelReport,
  posting?: JobPosting,
): string[] {
  return report.lines.flatMap((line) => {
    if (/^(Thin|Workable|Solid) · /.test(line)) return [];
    const spent = line.match(/^Intel sent · (.+) \(spent\)$/);
    if (spent) return [`Cost: ${costParts(spent[1])}`];
    if (line.includes("Cash on Finish") && posting) {
      try {
        return [bonusReportLine(posting, jobDefinitionForPosting(posting))];
      } catch {
        return [line];
      }
    }
    return [line];
  });
}

function costParts(body: string): string {
  return body
    .split(", ")
    .map((part) => {
      const match = part.match(/^(.+) ×(\d+)$/);
      if (!match) return cappedUnitName(part);
      return `${cappedUnitName(match[1])} x ${match[2]}`;
    })
    .join(", ");
}

export function visibleIntelReports(state: GameState): IntelReport[] {
  const dismissed = new Set(state.dismissedIntelReportIds ?? []);
  return (state.intelReports ?? []).filter((report) => !dismissed.has(report.id));
}

/** Load path. Drops junk rows and never throws. */
export function migrateIntelFields(parsed: {
  intelTrips?: unknown;
  intelReports?: unknown;
  postingIntel?: unknown;
  dismissedIntelReportIds?: unknown;
}): Pick<
  GameState,
  "intelTrips" | "intelReports" | "postingIntel" | "dismissedIntelReportIds"
> {
  return {
    intelTrips: parseTrips(parsed.intelTrips),
    intelReports: parseReports(parsed.intelReports),
    postingIntel: parseProgress(parsed.postingIntel),
    dismissedIntelReportIds: Array.isArray(parsed.dismissedIntelReportIds)
      ? parsed.dismissedIntelReportIds.filter((id) => typeof id === "string")
      : [],
  };
}

function parseTrips(raw: unknown): IntelTrip[] {
  if (!Array.isArray(raw)) return [];
  const trips: IntelTrip[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const trip = row as Partial<IntelTrip>;
    if (typeof trip.id !== "string" || typeof trip.postingId !== "string") continue;
    if (trip.phase !== "outbound" && trip.phase !== "returning") continue;
    if (typeof trip.officeId !== "string") continue;
    trips.push({
      id: trip.id,
      postingId: trip.postingId,
      officeId: trip.officeId,
      crewAssigned: trip.crewAssigned ?? {},
      intelSent: Math.max(0, Math.round(trip.intelSent ?? 0)),
      phase: trip.phase,
      travelStartedAt: Number(trip.travelStartedAt ?? 0),
      travelArrivesAt: Number(trip.travelArrivesAt ?? 0),
      kind: trip.kind === "private" ? "private" : "public",
      hours: trip.hours,
      tierPref: trip.tierPref,
      region: trip.region,
      anchorHubId: trip.anchorHubId,
    });
  }
  return trips;
}

function parseReports(raw: unknown): IntelReport[] {
  if (!Array.isArray(raw)) return [];
  const reports: IntelReport[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const report = row as Partial<IntelReport>;
    if (typeof report.id !== "string" || typeof report.postingId !== "string") continue;
    if (report.band !== "Thin" && report.band !== "Workable" && report.band !== "Solid") {
      continue;
    }
    reports.push({
      id: report.id,
      postingId: report.postingId,
      title: typeof report.title === "string" ? report.title : "Contract",
      createdAt: Number(report.createdAt ?? 0),
      band: report.band,
      lines: Array.isArray(report.lines)
        ? report.lines.filter((line) => typeof line === "string")
        : [],
      kind: report.kind === "private" ? "private" : "public",
      findPostingIds: Array.isArray(report.findPostingIds)
        ? report.findPostingIds.filter((id) => typeof id === "string")
        : undefined,
    });
  }
  return reports;
}

function parseProgress(raw: unknown): PostingIntelProgress[] {
  if (!Array.isArray(raw)) return [];
  const rows: PostingIntelProgress[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const progress = row as Partial<PostingIntelProgress>;
    if (typeof progress.postingId !== "string") continue;
    if (
      progress.band !== "Thin" &&
      progress.band !== "Workable" &&
      progress.band !== "Solid"
    ) {
      continue;
    }
    rows.push({
      postingId: progress.postingId,
      intelSent: Math.max(0, Math.round(progress.intelSent ?? 0)),
      band: progress.band,
      solid: progress.solid === true || progress.band === "Solid",
    });
  }
  return rows;
}
