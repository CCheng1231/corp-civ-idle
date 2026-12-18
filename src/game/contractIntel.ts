import type { JobPosting, MapRegion } from "./types";

/**
 * Slice A contract intel: band math and the T2 card's fuzzed payout.
 * Trips, reports, and Deploy are later slices.
 */

/** Today's map regions. Rank matches Greenbelt 1 through Core 4. */
export const REGION_INTEL_MODIFIER: Record<MapRegion, number> = {
  countryside: 1,
  rural: 2,
  suburban: 3,
  metropolis: 4,
};

export function regionIntelModifier(region: MapRegion): number {
  return REGION_INTEL_MODIFIER[region];
}

/** T1 Greenbelt tutorial quest only. Open-world Greenbelt still uses the formula. */
export const TUTORIAL_GREENBELT_SOLID_REQ = 2;

export function solidRequirement(input: {
  jobTier: number;
  regionIntelModifier: number;
  tutorialGreenbelt?: boolean;
}): number {
  if (input.tutorialGreenbelt) return TUTORIAL_GREENBELT_SOLID_REQ;
  const tier = Math.max(1, Math.round(input.jobTier));
  const modifier = Math.max(1, Math.round(input.regionIntelModifier));
  return tier * 5 * modifier;
}

/** MVP scout INT. T1 = 1, T2 = 5 per unit. */
export function scoutIntelPerUnit(unitTier: number): number {
  return unitTier >= 2 ? 5 : 1;
}

export function intelSentFromScouts(
  units: readonly { tier: number; count: number }[],
): number {
  let total = 0;
  for (const unit of units) {
    const count = Math.max(0, Math.floor(unit.count));
    if (count <= 0) continue;
    total += scoutIntelPerUnit(unit.tier) * count;
  }
  return total;
}

export type IntelBandName = "Thin" | "Workable" | "Solid";

export function intelBand(intelSent: number, solidReq: number): IntelBandName {
  if (!(solidReq > 0)) return intelSent > 0 ? "Solid" : "Thin";
  if (intelSent >= solidReq) return "Solid";
  if (intelSent >= solidReq * 0.5) return "Workable";
  return "Thin";
}

/**
 * Each endpoint is an independent offset from the true rate.
 * Allowed: low end −30% to 0, high end 0 to +20%. Not required to be symmetric.
 */
export const PAYOUT_RANGE_LOW_FACTOR_MIN = 0.7;
export const PAYOUT_RANGE_HIGH_FACTOR_MAX = 1.2;

export interface ContractPayoutRange {
  min: number;
  max: number;
}

export function rollContractPayoutRange(
  trueRate: number,
  rng: () => number,
): ContractPayoutRange {
  const truth = Math.max(1, Math.round(trueRate));
  const lowFactor =
    PAYOUT_RANGE_LOW_FACTOR_MIN +
    rng() * (1 - PAYOUT_RANGE_LOW_FACTOR_MIN);
  const highFactor =
    1 + rng() * (PAYOUT_RANGE_HIGH_FACTOR_MAX - 1);
  const floor = Math.max(1, Math.round(truth * PAYOUT_RANGE_LOW_FACTOR_MIN));
  const ceiling = Math.max(
    truth,
    Math.round(truth * PAYOUT_RANGE_HIGH_FACTOR_MAX),
  );
  let min = Math.round(truth * lowFactor);
  let max = Math.round(truth * highFactor);
  min = Math.min(Math.max(floor, min), truth);
  max = Math.max(truth, Math.min(ceiling, max));
  if (min === max && ceiling > floor) {
    min = Math.max(floor, truth - 1);
    max = Math.min(ceiling, truth + 1);
  }
  if (min > truth) min = truth;
  if (max < truth) max = truth;
  return { min, max };
}

function hashSeed(parts: string[]): number {
  let h = 2_166_136_261;
  for (const part of parts) {
    for (let i = 0; i < part.length; i += 1) {
      h ^= part.charCodeAt(i);
      h = Math.imul(h, 16_777_619);
    }
  }
  return h >>> 0;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function derivedContractPayoutRange(
  posting: Pick<JobPosting, "definitionId" | "id" | "cashPerUnitHour">,
): ContractPayoutRange {
  const rate = Math.max(1, Math.round(posting.cashPerUnitHour ?? 1));
  const rng = makeRng(
    hashSeed([
      "contract-payout-range",
      posting.definitionId || posting.id || "job",
      String(rate),
    ]),
  );
  return rollContractPayoutRange(rate, rng);
}

function storedRangeCoversTruth(
  posting: Pick<JobPosting, "cashPerUnitHour" | "payoutRangeMin" | "payoutRangeMax">,
  truth: number,
): ContractPayoutRange | null {
  const min = posting.payoutRangeMin;
  const max = posting.payoutRangeMax;
  if (typeof min !== "number" || typeof max !== "number") return null;
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  const roundedMin = Math.round(min);
  const roundedMax = Math.round(max);
  if (roundedMin < 1 || roundedMin > truth || roundedMax < truth) return null;
  if (roundedMin > roundedMax) return null;
  return { min: roundedMin, max: roundedMax };
}

/** Player-visible band. T1 has none. Stored roll wins when it still contains the true rate. */
export function resolveContractPayoutRange(
  posting: Pick<
    JobPosting,
    | "tier"
    | "definitionId"
    | "id"
    | "cashPerUnitHour"
    | "payoutRangeMin"
    | "payoutRangeMax"
  >,
): ContractPayoutRange | null {
  if ((posting.tier ?? 1) < 2) return null;
  if (posting.cashPerUnitHour == null || !Number.isFinite(posting.cashPerUnitHour)) {
    return null;
  }
  const truth = Math.max(1, Math.round(posting.cashPerUnitHour));
  return storedRangeCoversTruth(posting, truth) ?? derivedContractPayoutRange(posting);
}

/** Fill a missing or invalid T2 range. Leaves a valid stored roll alone. */
export function postingWithPayoutRange<T extends JobPosting>(posting: T): T {
  if ((posting.tier ?? 1) < 2) return posting;
  const range = resolveContractPayoutRange(posting);
  if (!range) return posting;
  if (
    posting.payoutRangeMin === range.min &&
    posting.payoutRangeMax === range.max
  ) {
    return posting;
  }
  return {
    ...posting,
    payoutRangeMin: range.min,
    payoutRangeMax: range.max,
  };
}

export type ContractBonusWord = "Small" | "Decent" | "Large";

/**
 * Word for a hidden completion bonus. Resource rolls are 100–500;
 * thirds of that span are Small / Decent / Large.
 */
export function contractBonusWord(input: {
  bonusPercent: number;
  completionPayout?: { supply?: number; connection?: number };
}): ContractBonusWord {
  const resource = Math.max(
    input.completionPayout?.supply ?? 0,
    input.completionPayout?.connection ?? 0,
  );
  if (resource > 0) {
    if (resource <= 233) return "Small";
    if (resource <= 366) return "Decent";
    return "Large";
  }
  if (input.bonusPercent < 0.12) return "Small";
  if (input.bonusPercent < 0.14) return "Decent";
  return "Large";
}

function formatWhole(amount: number): string {
  return Math.round(amount).toLocaleString("en-US");
}

export function formatContractDollars(amount: number): string {
  return `$${formatWhole(amount)}`;
}

export function formatContractShift(durationSec: number): string {
  const sec = Math.max(0, Math.round(durationSec));
  if (sec >= 3600) {
    const hours = Math.round((sec / 3600) * 10) / 10;
    const label = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
    return `${label} Hour Shift`;
  }
  if (sec >= 60) return `${Math.round(sec / 60)} Minute Shift`;
  return `${sec} Second Shift`;
}

export function formatContractInfo(input: {
  tier: number;
  durationSec: number;
  poolCash: number;
  revealed?: boolean;
}): string {
  const shift = formatContractShift(input.durationSec);
  if (input.tier >= 2 && !input.revealed) return `${shift} · Pool Hidden`;
  return `${shift} · ${formatContractDollars(input.poolCash)} Pool`;
}

export function formatContractPayout(
  posting: Pick<
    JobPosting,
    | "tier"
    | "definitionId"
    | "id"
    | "cashPerUnitHour"
    | "payoutRangeMin"
    | "payoutRangeMax"
  >,
  style: "card" | "compact" = "card",
  revealed = false,
): string {
  const rate = Math.max(0, Math.round(posting.cashPerUnitHour ?? 0));
  if ((posting.tier ?? 1) < 2 || revealed) {
    return style === "card"
      ? `${formatContractDollars(rate)} / Unit-Hour`
      : `${formatContractDollars(rate)}/hr`;
  }
  const range = resolveContractPayoutRange(posting);
  if (!range) {
    return style === "card" ? "Pool Hidden" : "Hidden";
  }
  if (range.min === range.max) {
    return style === "card"
      ? `${formatContractDollars(range.min)} / Unit-Hour`
      : `${formatContractDollars(range.min)}/hr`;
  }
  const span = `${formatContractDollars(range.min)} – ${formatContractDollars(range.max)}`;
  return style === "card" ? `${span} / Unit-Hour` : span;
}

export function formatContractBonus(input: {
  tier: number;
  bonusPercent: number;
  completionPayout?: { supply?: number; connection?: number };
  revealed?: boolean;
}): string {
  if (input.tier >= 2 && !input.revealed) return contractBonusWord(input);
  const parts: string[] = [];
  const supply = Math.max(0, Math.floor(input.completionPayout?.supply ?? 0));
  const connection = Math.max(
    0,
    Math.floor(input.completionPayout?.connection ?? 0),
  );
  if (supply > 0) parts.push(`${formatWhole(supply)} SUP`);
  if (connection > 0) parts.push(`${formatWhole(connection)} CON`);
  parts.push(`${Math.round(input.bonusPercent * 100)}% Cash on Finish`);
  return parts.join(" · ");
}

/** Sort key matching what the player sees, so payout sort does not leak the true T2 rate. */
export function visiblePayoutSortRate(
  posting: Pick<
    JobPosting,
    | "tier"
    | "definitionId"
    | "id"
    | "cashPerUnitHour"
    | "payoutRangeMin"
    | "payoutRangeMax"
  >,
  revealed = false,
): number {
  if (revealed || (posting.tier ?? 1) < 2) return posting.cashPerUnitHour ?? 0;
  const range = resolveContractPayoutRange(posting);
  if (!range) return 0;
  return (range.min + range.max) / 2;
}
