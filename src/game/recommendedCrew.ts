import { rosterAt } from "./constants";
import { jobDefinitionForPosting } from "./jobCatalog";
import { recommendedCrewAssignment } from "./intelTrip";
import {
  securityCoveragePerDefenseUnit,
  securityDemandPerUnit,
} from "./jobSecurity";
import { resolveOfficeLocation } from "./officeSelection";
import { totalAssigned, unitDefinition } from "./unitEffects";
import type { GameState, JobPosting, UnitAssignment, UnitId } from "./types";

/** Workers that finish the remaining pool in one shift. */
export function recommendedWorkCount(unitHours: number, durationSec: number): number {
  const hours = Math.max(0, unitHours);
  if (hours <= 0) return 0;
  const shiftHours = Math.max(durationSec, 1) / 3600;
  return Math.ceil(hours / shiftHours);
}

export interface RecommendedDeploy {
  /** Crew the office can send now. */
  assignment: UnitAssignment;
  /** Full recommendation before the roster clamp. */
  target: UnitAssignment;
  /** Roster is short of the full recommendation. */
  short: boolean;
}

/** Report recommendation, clamped to whoever is free at the selected office. */
export function recommendedDeployCrew(
  state: GameState,
  posting: JobPosting,
): RecommendedDeploy {
  const def = jobDefinitionForPosting(posting);
  const target = recommendedCrewAssignment(def);
  const roster = rosterAt(state, resolveOfficeLocation(state));
  const assignment: UnitAssignment = {};
  const take = (unitId: UnitId, count: number) => {
    const have = Math.max(0, Math.floor(roster[unitId] ?? 0));
    const sent = Math.min(Math.max(0, count), have);
    if (sent > 0) assignment[unitId] = sent;
    else delete assignment[unitId];
  };
  let workerId: UnitId | null = null;
  let guardId: UnitId | null = null;
  for (const id of Object.keys(target) as UnitId[]) {
    const unit = unitDefinition(id);
    if (unit.category === "defense") guardId = id;
    else workerId = id;
  }
  if (workerId) take(workerId, target[workerId] ?? 0);
  if (guardId) {
    const sentWorkers = workerId ? (assignment[workerId] ?? 0) : 0;
    const wantedWorkers = workerId ? (target[workerId] ?? 0) : 0;
    const guards =
      workerId && sentWorkers < wantedWorkers
        ? Math.ceil(
            (sentWorkers * securityDemandPerUnit(unitDefinition(workerId).tier)) /
              Math.max(1, securityCoveragePerDefenseUnit(unitDefinition(guardId).tier)),
          )
        : (target[guardId] ?? 0);
    take(guardId, guards);
  }
  const short = totalAssigned(assignment) < totalAssigned(target);
  return { assignment, target, short };
}
