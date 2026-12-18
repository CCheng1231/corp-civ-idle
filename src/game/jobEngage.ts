import {
  jobTravelDurationMsForDefinition,
  jobTravelHexesToCoord,
  roundTripTravelSupplyCost,
} from "./mapTravel";
import { jobSiteCoordForPosting } from "./mapWorld";
import {
  canAssignFromRoster,
  subtractAssignmentFromRoster,
  totalAssigned,
} from "./unitEffects";
import { applyOfficeCost, canAffordAtOffice } from "./constants";
import { govEngageLockActive, govGrowthJobTutorialEngage } from "./govProgram";
import { resolveOfficeLocation } from "./officeSelection";
import { applyTeamLeadTravelSupplyCost } from "./secretaryEffects";
import { canAssignTeamLead } from "./secretaryTeamLead";
import type {
  GameState,
  JobEngagement,
  JobPosting,
  SecretaryId,
  UnitAssignment,
} from "./types";
import { formatTimerRemaining, scheduleTimerAt } from "./timers";
import {
  activeEngagementCount,
  assignmentMeetsJobRequirements,
  canEngageMoreJobs,
  jobDefinitionForPosting,
  maxJobEngagements,
  postingById,
} from "./jobCatalog";
import { isOnlineMode } from "../multiplayer/playerHq";
import { effectiveWorkCrew, settleCancelledEngagement } from "./jobEngagementSim";

export function cancelJobEngagement(
  state: GameState,
  engagementId: string,
  now: number,
): GameState {
  const existing = state.jobEngagements.find((e) => e.id === engagementId);
  if (!existing) return state;
  if (existing.phase === "returning") return state;
  return settleCancelledEngagement(state, engagementId, now);
}

export function engageJobPosting(
  state: GameState,
  postingId: string,
  crewAssigned: UnitAssignment,
  now: number,
  teamLeadSecretaryId?: SecretaryId | null,
): GameState {
  if (govEngageLockActive(state) && !govGrowthJobTutorialEngage(state, postingId)) {
    return state;
  }
  if (!canEngageMoreJobs(state)) return state;
  const posting = postingById(state, postingId);
  if (!posting || posting.status !== "open") return state;
  if (posting.expiresAt <= now) return state;

  const def = jobDefinitionForPosting(posting);
  const officeId = resolveOfficeLocation(state);
  const roster = state.contractorsByLocation[officeId];
  if (!canAssignFromRoster(roster, crewAssigned)) return state;
  if (!assignmentMeetsJobRequirements(crewAssigned, def)) return state;

  let teamLead: SecretaryId | null = null;
  if (teamLeadSecretaryId) {
    if (!canAssignTeamLead(state, teamLeadSecretaryId)) return state;
    teamLead = teamLeadSecretaryId;
  }

  const siteCoord = jobSiteCoordForPosting(posting, def, state.settings);
  const travelHexes = jobTravelHexesToCoord(
    state,
    officeId,
    siteCoord,
  );
  const unitCount = totalAssigned(crewAssigned);
  const tripSupply = applyTeamLeadTravelSupplyCost(
    state,
    roundTripTravelSupplyCost(travelHexes, unitCount),
    teamLead,
  );
  if (!canAffordAtOffice(state, officeId, { supply: tripSupply })) {
    return state;
  }

  let next = structuredClone(state);
  next.contractorsByLocation[officeId] = subtractAssignmentFromRoster(
    roster,
    crewAssigned,
  );
  if (tripSupply > 0) {
    next = applyOfficeCost(next, officeId, { supply: tripSupply });
  }
  const travelMs = jobTravelDurationMsForDefinition(
    next,
    officeId,
    def,
    teamLead,
  );
  next.jobEngagements.push({
    id: `eng_${postingId}_${now}`,
    postingId,
    definitionId: def.id,
    towerId: posting.towerId ?? def.towerId ?? null,
    majorHubId: posting.majorHubId ?? def.majorHubId ?? null,
    commercialLotId: posting.commercialLotId ?? def.commercialLotId ?? null,
    officeId,
    crewAssigned,
    teamLeadSecretaryId: teamLead,
    phase: "outbound",
    travelStartedAt: now,
    travelArrivesAt: scheduleTimerAt(next, now, travelMs),
    startedAt: 0,
    endsAt: 0,
    lastAccruedAt: now,
    earnedSoFar: 0,
    unitHoursApplied: 0,
  });
  return next;
}

function poolTimeLabel(
  state: GameState,
  engagement: JobEngagement,
  posting: JobPosting | undefined,
  now: number,
): string {
  if (!posting) return "On site";
  let hoursLeft = 0;
  try {
    const def = jobDefinitionForPosting(posting);
    const shiftHours = Math.max(def.durationSec, 1) / 3600;
    const oneShiftCrew = Math.max(1, def.unitHoursTotal / shiftHours);
    const crew = effectiveWorkCrew(
      totalAssigned(engagement.crewAssigned),
      oneShiftCrew,
    );
    const remaining = Math.max(
      0,
      def.unitHoursTotal - (posting.unitHoursCompleted ?? 0),
    );
    hoursLeft = crew > 0 ? remaining / crew : 0;
  } catch {
    return "On site";
  }
  const poolAt =
    hoursLeft > 0 ? now + hoursLeft * 3_600_000 : engagement.endsAt;
  const leavesAt = Math.min(
    engagement.endsAt > 0 ? engagement.endsAt : poolAt,
    poolAt,
  );
  if (leavesAt <= now) return "On site · finishing";
  const kind = leavesAt < engagement.endsAt ? "pool" : "shift";
  return `On site · ${kind} ${formatTimerRemaining(state, leavesAt, now)}`;
}

/** Short status line for Secretary / map overlays. */
export function engagementStatusLabel(
  state: GameState,
  engagement: JobEngagement,
  now: number,
): string {
  if (engagement.phase === "outbound") {
    return `En route · arrives ${formatTimerRemaining(state, engagement.travelArrivesAt, now)}`;
  }
  if (engagement.phase === "returning") {
    return `Returning · home ${formatTimerRemaining(state, engagement.travelArrivesAt, now)}`;
  }
  const posting = state.jobPostings.find((p) => p.id === engagement.postingId);
  if (
    isOnlineMode(state) &&
    engagement.phase === "working" &&
    posting?.status === "completed"
  ) {
    return "On site · settling payout…";
  }
  return poolTimeLabel(state, engagement, posting, now);
}

export function validateEngagementAssignment(
  state: GameState,
  postingId: string,
  crewAssigned: UnitAssignment,
  teamLeadSecretaryId?: SecretaryId | null,
): string | null {
  if (
    govEngageLockActive(state) &&
    !govGrowthJobTutorialEngage(state, postingId)
  ) {
    return "Government charter in progress (Secretary → Gov't Prog)";
  }
  if (!canEngageMoreJobs(state)) {
    return `Team cap reached (${activeEngagementCount(state)}/${maxJobEngagements(state)})`;
  }
  const posting = postingById(state, postingId);
  if (!posting || posting.status !== "open") return "Posting unavailable";
  const def = jobDefinitionForPosting(posting);
  if (!assignmentMeetsJobRequirements(crewAssigned, def)) {
    return "Not enough units";
  }
  if (state.selectedOffice === "all") {
    return "Pick an office";
  }
  const roster = state.contractorsByLocation[state.selectedOffice];
  if (!canAssignFromRoster(roster, crewAssigned)) {
    return "Not enough units";
  }
  const travelHexes = jobTravelHexesToCoord(
    state,
    state.selectedOffice,
    jobSiteCoordForPosting(posting, def, state.settings),
  );
  const outboundSupply = applyTeamLeadTravelSupplyCost(
    state,
    roundTripTravelSupplyCost(travelHexes, totalAssigned(crewAssigned)),
    teamLeadSecretaryId,
  );
  if (
    outboundSupply > 0 &&
    !canAffordAtOffice(state, state.selectedOffice, { supply: outboundSupply })
  ) {
    return `Need ${outboundSupply} SUP`;
  }
  return null;
}

/** Round-trip supply for a job engagement (paid upfront on dispatch). */
export function jobEngagementTravelSupplyCost(
  state: GameState,
  postingId: string,
  crewAssigned: UnitAssignment,
  teamLeadSecretaryId?: SecretaryId | null,
): number {
  const posting = postingById(state, postingId);
  if (!posting) return 0;
  const def = jobDefinitionForPosting(posting);
  const officeId = resolveOfficeLocation(state);
  const hexes = jobTravelHexesToCoord(
    state,
    officeId,
    jobSiteCoordForPosting(posting, def, state.settings),
  );
  return applyTeamLeadTravelSupplyCost(
    state,
    roundTripTravelSupplyCost(hexes, totalAssigned(crewAssigned)),
    teamLeadSecretaryId,
  );
}
