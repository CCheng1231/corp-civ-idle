import { UNIT_IDS } from "./recruitmentData";
import {
  assignmentCount,
  totalAssigned,
  unitDefinition,
} from "./unitEffects";
import { isPostingWithinActivePoliceAura } from "./policePrecinct";
import type {
  GameState,
  JobDefinition,
  JobPosting,
  UnitAssignment,
  UnitId,
} from "./types";

export function securityDemandPerUnit(tier: number): number {
  return 3 ** Math.max(0, tier - 1);
}

export function securityCoveragePerDefenseUnit(tier: number): number {
  return 10 * 3 ** Math.max(0, tier - 1);
}

export function securityDemandPoints(assignment: UnitAssignment): number {
  let demand = 0;
  for (const unitId of UNIT_IDS) {
    const count = assignmentCount(assignment, unitId);
    if (count <= 0) continue;
    const unit = unitDefinition(unitId);
    if (unit.category === "defense") continue;
    demand += count * securityDemandPerUnit(unit.tier);
  }
  return demand;
}

export function securityCoveragePoints(assignment: UnitAssignment): number {
  let coverage = 0;
  for (const unitId of UNIT_IDS) {
    const count = assignmentCount(assignment, unitId);
    if (count <= 0) continue;
    const unit = unitDefinition(unitId);
    if (unit.category !== "defense") continue;
    coverage += count * securityCoveragePerDefenseUnit(unit.tier);
  }
  return coverage;
}

export function projectedSecurityQuitCount(headcount: number): number {
  if (headcount <= 0) return 0;
  return Math.min(
    headcount,
    Math.max(1, Math.round(headcount * 0.2)),
  );
}

export function distributeQuitAcrossCrew(
  assignment: UnitAssignment,
  quitCount: number,
): UnitAssignment {
  if (quitCount <= 0) return {};
  const entries = UNIT_IDS.map((id) => ({
    id,
    count: assignmentCount(assignment, id),
  })).filter((e) => e.count > 0);
  const headcount = entries.reduce((sum, e) => sum + e.count, 0);
  if (headcount <= 0) return {};

  const shares = entries.map((e) => ({
    ...e,
    exact: (quitCount * e.count) / headcount,
  }));
  const alloc = shares.map((e) => ({
    id: e.id,
    count: e.count,
    floor: Math.floor(e.exact),
    remainder: e.exact - Math.floor(e.exact),
  }));

  let assigned = alloc.reduce((sum, row) => sum + row.floor, 0);
  let remaining = quitCount - assigned;
  const order = [...alloc].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return UNIT_IDS.indexOf(a.id) - UNIT_IDS.indexOf(b.id);
  });

  const quitByUnit: Partial<Record<UnitId, number>> = {};
  for (const row of alloc) {
    if (row.floor > 0) quitByUnit[row.id] = row.floor;
  }
  for (const row of order) {
    if (remaining <= 0) break;
    const already = quitByUnit[row.id] ?? 0;
    const room = row.count - already;
    if (room <= 0) continue;
    const take = Math.min(room, remaining);
    quitByUnit[row.id] = already + take;
    remaining -= take;
    assigned += take;
  }

  return quitByUnit;
}

export interface JobSecurityAssessment {
  demand: number;
  coverage: number;
  policeAuraActive: boolean;
  protected: boolean;
  quitCount: number;
}

export function assessJobSecurity(
  state: GameState,
  assignment: UnitAssignment,
  posting: JobPosting | undefined,
  def: JobDefinition,
  now: number,
): JobSecurityAssessment {
  const demand = securityDemandPoints(assignment);
  const coverage = securityCoveragePoints(assignment);
  const policeAuraActive =
    posting != null && isPostingWithinActivePoliceAura(state, posting, def, now);
  const protectedCrew =
    policeAuraActive || (demand === 0 ? true : coverage >= demand);
  const headcount = totalAssigned(assignment);
  const quitCount =
    protectedCrew || headcount <= 0 ? 0 : projectedSecurityQuitCount(headcount);

  return {
    demand,
    coverage,
    policeAuraActive,
    protected: protectedCrew,
    quitCount,
  };
}

export function subtractQuitAssignment(
  assignment: UnitAssignment,
  quitByUnit: UnitAssignment,
): UnitAssignment {
  const next: UnitAssignment = { ...assignment };
  for (const [key, val] of Object.entries(quitByUnit)) {
    const unitId = key as UnitId;
    const quit = Math.max(0, Math.floor(val ?? 0));
    if (quit <= 0) continue;
    const left = Math.max(0, (next[unitId] ?? 0) - quit);
    if (left > 0) next[unitId] = left;
    else delete next[unitId];
  }
  return next;
}

export function formatQuitImpactLines(quitByUnit: UnitAssignment): string[] {
  const lines: string[] = [];
  for (const unitId of UNIT_IDS) {
    const quit = assignmentCount(quitByUnit, unitId);
    if (quit <= 0) continue;
    const name = unitDefinition(unitId).name;
    const label = quit === 1 ? name : `${name}s`;
    lines.push(
      `${quit} ${label} quit — insufficient security`,
    );
  }
  return lines;
}

export function formatJobSecurityEngageNote(
  assessment: JobSecurityAssessment,
): string | null {
  if (assessment.policeAuraActive) {
    return "Precinct security is active — no guards required for jobs in range.";
  }
  if (assessment.protected) {
    if (assessment.demand <= 0) return null;
    return `Security covered (${assessment.coverage}/${assessment.demand}).`;
  }
  if (assessment.quitCount <= 0) return null;
  const unitWord = assessment.quitCount === 1 ? "unit" : "units";
  return `About ${assessment.quitCount} ${unitWord} will quit when this crew leaves the site.`;
}