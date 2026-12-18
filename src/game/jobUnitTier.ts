import { unitDefinition } from "./unitEffects";
import type { JobDefinition, UnitAssignment, UnitId } from "./types";

/** Work units must meet the contract tier. Security can be a lower tier. Intel stays off the work crew. */
export function unitAllowedOnWorkCrew(
  unit: { id: string; category: string; tier: number },
  minUnitTier: number,
): boolean {
  if (unit.id === "branch_manager" || unit.category === "intel") return false;
  if (unit.category === "defense") return true;
  return unit.tier >= minUnitTier;
}

/** Lowest unit tier allowed on this job (tier 2 jobs require tier 2+). */
export function requiredMinUnitTierForJob(
  def: Pick<JobDefinition, "minUnitTier" | "tier">,
): number {
  const minUnitTier = Number(def.minUnitTier);
  const jobTier = Number(def.tier);
  return Math.max(
    Number.isFinite(minUnitTier) && minUnitTier > 0 ? minUnitTier : 1,
    Number.isFinite(jobTier) && jobTier > 0 ? jobTier : 1,
  );
}

export function pruneAssignmentForJob(
  assignment: UnitAssignment,
  def: Pick<JobDefinition, "minUnitTier" | "tier">,
): UnitAssignment {
  const minUnitTier = requiredMinUnitTierForJob(def);
  const next: UnitAssignment = {};
  for (const [key, raw] of Object.entries(assignment)) {
    const count = Math.max(0, Math.floor(raw ?? 0));
    if (count <= 0) continue;
    const unitId = key as UnitId;
    try {
      const unit = unitDefinition(unitId);
      if (!unitAllowedOnWorkCrew(unit, minUnitTier)) continue;
      next[unitId] = count;
    } catch {
      /* drop unknown units */
    }
  }
  return next;
}
