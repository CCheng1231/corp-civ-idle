import { branchSiteCoordForOffice } from "./branchSites";
import {
  intelBand,
  intelSentFromScouts,
  postingWithPayoutRange,
  regionIntelModifier,
  solidRequirement,
} from "./contractIntel";
import { axialDistance } from "./hexLayout";
import { appendActivityLogs } from "./logbook";
import { regionAtCoord, REGION_LABELS } from "./mapWorld";
import { hqCoordForState } from "../multiplayer/playerHq";
import { resolveOfficeLocation } from "./officeSelection";
import { RECRUITMENT_UNITS } from "./recruitmentData";
import { canEngageMoreJobs } from "./jobCatalog";
import { rollProceduralJob } from "./jobProcedural";
import { scheduleTimerAt } from "./timers";
import {
  assignmentCount,
  canAssignFromRoster,
  formatAssignmentSummary,
  subtractAssignmentFromRoster,
  totalAssigned,
} from "./unitEffects";
import { resolveZ1MajorHubs } from "./worldMapMajorHubs";
import type {
  GameState,
  IntelReport,
  IntelTrip,
  JobPosting,
  MajorHubId,
  MapRegion,
  PostingIntelProgress,
  UnitAssignment,
} from "./types";

function scoutIntel(assignment: UnitAssignment): number {
  const units: { tier: number; count: number }[] = [];
  for (const unit of RECRUITMENT_UNITS) {
    if (unit.category !== "intel") continue;
    const count = assignmentCount(assignment, unit.id);
    if (count > 0) units.push({ tier: unit.tier, count });
  }
  return intelSentFromScouts(units);
}

export const PRIVATE_SCOUT_HOURS = [4, 8, 12] as const;
export type PrivateScoutHours = (typeof PRIVATE_SCOUT_HOURS)[number];
export type PrivateTierPref = "any" | "up" | "same" | "down";

/** 12h is above 8h. The old 1.8 multiplier made the longer trip find fewer jobs. */
export const PRIVATE_DURATION_MULT: Record<PrivateScoutHours, number> = {
  4: 1,
  8: 1.9,
  12: 2.6,
};

export const PRIVATE_FIND_BASE = 3;
export const PRIVATE_EXPIRY_MS = 48 * 60 * 60 * 1000;

/** Lower tiers find more contracts. The gap is wide enough that the shown range moves. */
export function privateTierQuantityMult(pref: PrivateTierPref): number {
  if (pref === "up") return 0.65;
  if (pref === "same") return 1;
  if (pref === "down") return 1.55;
  return 1.1;
}

/** Expected contracts before the ±1 roll, so the hour choice is readable. */
export function privateFindExpectation(
  hours: PrivateScoutHours,
  pref: PrivateTierPref,
): number {
  return Math.max(
    1,
    Math.round(PRIVATE_FIND_BASE * PRIVATE_DURATION_MULT[hours] * privateTierQuantityMult(pref)),
  );
}

/** Low and high contract counts from the −1 / 0 / +1 roll. */
export function privateFindBand(
  hours: PrivateScoutHours,
  pref: PrivateTierPref,
): { low: number; high: number } {
  const counts = [0, 0.4, 0.9].map((sample) =>
    privateFindCount(hours, pref, () => sample),
  );
  return { low: Math.min(...counts), high: Math.max(...counts) };
}

export function privateFindCount(
  hours: PrivateScoutHours,
  pref: PrivateTierPref,
  rng: () => number,
): number {
  const swing = Math.floor(rng() * 3) - 1;
  const raw =
    (PRIVATE_FIND_BASE + swing) *
    PRIVATE_DURATION_MULT[hours] *
    privateTierQuantityMult(pref);
  return Math.max(1, Math.round(raw));
}

export function officeScoutRegion(state: GameState): MapRegion {
  const officeId = resolveOfficeLocation(state);
  const hq = hqCoordForState(state);
  const coord =
    officeId === "hq"
      ? hq
      : (branchSiteCoordForOffice(state, officeId) ?? hq);
  return regionAtCoord(coord, state.settings);
}

export function officeScoutLabel(state: GameState): string {
  return REGION_LABELS[officeScoutRegion(state)];
}

function anchorHubId(state: GameState, region: MapRegion): MajorHubId {
  const officeId = resolveOfficeLocation(state);
  const hq = hqCoordForState(state);
  const from =
    officeId === "hq"
      ? hq
      : (branchSiteCoordForOffice(state, officeId) ?? hq);
  const hubs = resolveZ1MajorHubs(state.settings);
  const inRegion = hubs.filter(
    (hub) => regionAtCoord(hub.coord, state.settings) === region,
  );
  const pool = inRegion.length > 0 ? inRegion : hubs;
  pool.sort(
    (a, b) => axialDistance(from, a.coord) - axialDistance(from, b.coord),
  );
  return pool[0]!.id as MajorHubId;
}

export function startPrivateScout(
  state: GameState,
  crewAssigned: UnitAssignment,
  hours: PrivateScoutHours,
  tierPref: PrivateTierPref,
  now: number,
): GameState {
  if (totalAssigned(crewAssigned) <= 0) return state;
  if (scoutIntel(crewAssigned) <= 0) return state;
  const officeId = resolveOfficeLocation(state);
  const roster = state.contractorsByLocation[officeId];
  if (!roster || !canAssignFromRoster(roster, crewAssigned)) return state;
  if (!canEngageMoreJobs(state)) return state;

  const region = officeScoutRegion(state);
  const hubId = anchorHubId(state, region);
  const travelMs = hours * 3_600_000;
  const trip: IntelTrip = {
    id: `intel_private_${officeId}_${now}_${state.intelTrips?.length ?? 0}`,
    kind: "private",
    postingId: `private-scout:${officeId}`,
    officeId,
    crewAssigned,
    intelSent: scoutIntel(crewAssigned),
    phase: "outbound",
    travelStartedAt: now,
    travelArrivesAt: scheduleTimerAt(state, now, travelMs),
    hours,
    tierPref,
    region,
    anchorHubId: hubId,
  };
  return appendActivityLogs(
    {
      ...state,
      contractorsByLocation: {
        ...state.contractorsByLocation,
        [officeId]: subtractAssignmentFromRoster(roster, crewAssigned),
      },
      intelTrips: [...(state.intelTrips ?? []), trip],
    },
    [
      {
        category: "secretary",
        summary: `Private scout en route: ${REGION_LABELS[region]} · ${hours}h`,
        officeId,
        impacts: scoutLogImpacts(trip),
      },
    ],
    now,
  );
}

function rollFind(input: {
  seed: string;
  hubId: MajorHubId;
  region: MapRegion;
  pref: PrivateTierPref;
  index: number;
  now: number;
  rng: () => number;
}): JobPosting {
  let params = rollProceduralJob({
    worldSeed: input.seed,
    locationId: `hub:${input.hubId}`,
    locationType: "major_hub",
    slotIndex: input.index,
    generation: 1,
  });
  if (input.pref === "up" && params.tier === 1) {
    params = {
      ...params,
      tier: 2,
      minUnitTier: 2,
      cashPerUnitHour: 100 + Math.round(input.rng() * 100),
    };
  }
  if (input.pref === "down" && params.tier === 2) {
    params = {
      ...params,
      tier: 1,
      minUnitTier: 1,
      cashPerUnitHour: 10 + Math.round(input.rng() * 20),
    };
  }
  const id = `private_${input.now}_${input.index}_${Math.floor(input.rng() * 1e6)}`;
  const posting: JobPosting = postingWithPayoutRange({
    id,
    definitionId: `proc:private:${id}`,
    locationId: `hub:${input.hubId}`,
    locationType: "major_hub",
    majorHubId: input.hubId,
    title: params.title,
    description: params.description,
    tier: params.tier,
    size: params.size,
    durationSec: params.durationSec,
    expirationSec: PRIVATE_EXPIRY_MS / 1000,
    cashPerUnitHour: params.cashPerUnitHour,
    unitHoursTotal: params.unitHoursTotal,
    bonusPercent: params.bonusPercent,
    minUnitTier: params.minUnitTier,
    completionPayout: params.completionPayout,
    board: "private",
    region: input.region,
    spawnedAt: input.now,
    expiresAt: input.now + PRIVATE_EXPIRY_MS,
    unitHoursCompleted: 0,
    status: "open",
    contributors: [],
  });
  return posting;
}

export function completePrivateScout(
  state: GameState,
  trip: IntelTrip,
  now: number,
  rng: () => number = Math.random,
): GameState {
  const hours = (trip.hours ?? 4) as PrivateScoutHours;
  const pref = trip.tierPref ?? "any";
  const region = trip.region ?? officeScoutRegion(state);
  const hubId = trip.anchorHubId ?? anchorHubId(state, region);
  const count = privateFindCount(hours, pref, rng);
  const finds: JobPosting[] = [];
  const progress: PostingIntelProgress[] = [];
  for (let index = 0; index < count; index += 1) {
    const posting = rollFind({
      seed: `${trip.id}:${index}`,
      hubId,
      region,
      pref,
      index,
      now,
      rng,
    });
    const solidReq = solidRequirement({
      jobTier: posting.tier ?? 1,
      regionIntelModifier: regionIntelModifier(region),
    });
    const band = intelBand(trip.intelSent, solidReq);
    finds.push(posting);
    progress.push({
      postingId: posting.id,
      intelSent: trip.intelSent,
      band,
      solid: band === "Solid",
    });
  }
  const strongest = progress.some((row) => row.band === "Solid")
    ? "Solid"
    : progress.some((row) => row.band === "Workable")
      ? "Workable"
      : "Thin";
  const report: IntelReport = {
    id: `intel_report_${trip.id}`,
    kind: "private",
    postingId: finds[0]?.id ?? trip.postingId,
    title: REGION_LABELS[region],
    createdAt: now,
    band: strongest,
    lines: [
      `${finds.length} contracts · your board only · 48h`,
      "Scouts spent",
    ],
    findPostingIds: finds.map((posting) => posting.id),
  };
  const next: GameState = {
    ...state,
    jobPostings: [...finds, ...state.jobPostings],
    postingIntel: [...(state.postingIntel ?? []), ...progress],
    intelReports: [report, ...(state.intelReports ?? [])],
    intelTrips: (state.intelTrips ?? []).filter((row) => row.id !== trip.id),
  };
  return appendActivityLogs(
    next,
    [
      {
        category: "secretary",
        summary: `Private scout: ${REGION_LABELS[region]} · ${finds.length} contracts`,
        officeId: trip.officeId,
        impacts: scoutLogImpacts(trip),
      },
    ],
    now,
  );
}

function scoutTargetLabel(region: MapRegion, pref: PrivateTierPref): string {
  const base = regionIntelModifier(region);
  if (pref === "any") return "Any tier";
  const offset = pref === "up" ? 1 : pref === "down" ? -1 : 0;
  return `T${Math.max(1, base + offset)}`;
}

function scoutLogImpacts(trip: IntelTrip): string[] {
  const hours = trip.hours ?? 4;
  const region = trip.region ?? "suburban";
  const pref = trip.tierPref ?? "any";
  const crew = formatAssignmentSummary(trip.crewAssigned);
  return [
    `${hours}h`,
    crew === "none" ? "" : crew,
    `Target ${scoutTargetLabel(region, pref)}`,
  ].filter((line) => line.length > 0);
}

export function privateTravelMs(hours: PrivateScoutHours): number {
  return hours * 3_600_000;
}

/** Private scout jobs still on the board. Clearing the intel list does not remove these. */
export function activePrivateScoutReports(state: GameState, now: number): IntelReport[] {
  return (state.intelReports ?? []).filter((report) => {
    if (report.kind !== "private") return false;
    return (report.findPostingIds ?? []).some((id) => {
      const posting = state.jobPostings.find((row) => row.id === id);
      return posting != null && posting.status === "open" && posting.expiresAt > now;
    });
  });
}
