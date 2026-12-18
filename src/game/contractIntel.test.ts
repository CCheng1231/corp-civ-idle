import { describe, expect, it } from "vitest";
import {
  REGION_INTEL_MODIFIER,
  TUTORIAL_GREENBELT_SOLID_REQ,
  contractBonusWord,
  derivedContractPayoutRange,
  formatContractBonus,
  formatContractInfo,
  formatContractPayout,
  intelBand,
  intelSentFromScouts,
  postingWithPayoutRange,
  regionIntelModifier,
  resolveContractPayoutRange,
  rollContractPayoutRange,
  solidRequirement,
  visiblePayoutSortRate,
} from "./contractIntel";
import type { JobPosting } from "./types";

describe("region intel modifier", () => {
  it("maps today's regions from Greenbelt 1 through Core 4", () => {
    expect(regionIntelModifier("countryside")).toBe(1);
    expect(regionIntelModifier("rural")).toBe(2);
    expect(regionIntelModifier("suburban")).toBe(3);
    expect(regionIntelModifier("metropolis")).toBe(4);
    expect(REGION_INTEL_MODIFIER).toEqual({
      countryside: 1,
      rural: 2,
      suburban: 3,
      metropolis: 4,
    });
  });
});

describe("solidRequirement", () => {
  it("uses (jobTier × 5) × region modifier", () => {
    expect(
      solidRequirement({ jobTier: 1, regionIntelModifier: 1 }),
    ).toBe(5);
    expect(
      solidRequirement({ jobTier: 2, regionIntelModifier: 2 }),
    ).toBe(20);
    expect(
      solidRequirement({ jobTier: 4, regionIntelModifier: 4 }),
    ).toBe(80);
  });

  it("overrides only the Greenbelt tutorial quest to 2", () => {
    expect(
      solidRequirement({
        jobTier: 1,
        regionIntelModifier: 1,
        tutorialGreenbelt: true,
      }),
    ).toBe(TUTORIAL_GREENBELT_SOLID_REQ);
    expect(
      solidRequirement({ jobTier: 1, regionIntelModifier: 1 }),
    ).toBe(5);
  });
});

describe("intel bands", () => {
  it("sums scout INT at T1 = 1 and T2 = 5", () => {
    expect(
      intelSentFromScouts([
        { tier: 1, count: 2 },
        { tier: 2, count: 1 },
      ]),
    ).toBe(7);
    expect(intelSentFromScouts([{ tier: 1, count: 0 }])).toBe(0);
  });

  it("cuts Thin below half, Workable from half, Solid at the requirement", () => {
    const req = solidRequirement({ jobTier: 1, regionIntelModifier: 1 });
    expect(req).toBe(5);
    expect(intelBand(2, req)).toBe("Thin");
    expect(intelBand(2.5, req)).toBe("Workable");
    expect(intelBand(4, req)).toBe("Workable");
    expect(intelBand(5, req)).toBe("Solid");
  });

  it("makes 1 INT Workable and 2 INT Solid on the tutorial quest", () => {
    const req = solidRequirement({
      jobTier: 1,
      regionIntelModifier: 1,
      tutorialGreenbelt: true,
    });
    expect(intelBand(0, req)).toBe("Thin");
    expect(intelBand(1, req)).toBe("Workable");
    expect(intelBand(2, req)).toBe("Solid");
  });
});

describe("T2 payout range", () => {
  function rngFrom(values: number[]): () => number {
    let i = 0;
    return () => {
      const next = values[i] ?? 0;
      i += 1;
      return next;
    };
  }

  it("keeps the true rate inside an allowed, possibly asymmetric band", () => {
    const range = rollContractPayoutRange(120, rngFrom([0, 1]));
    expect(range.min).toBe(84);
    expect(range.max).toBe(144);
    expect(range.min).toBeLessThanOrEqual(120);
    expect(range.max).toBeGreaterThanOrEqual(120);
  });

  it("stays within −30% and +20% across rolls", () => {
    for (let seed = 0; seed < 40; seed += 1) {
      let s = seed + 1;
      const rng = () => {
        s = (s * 16807) % 2147483647;
        return (s % 10_000) / 10_000;
      };
      const truth = 100 + (seed % 50);
      const range = rollContractPayoutRange(truth, rng);
      expect(range.min).toBeGreaterThanOrEqual(Math.round(truth * 0.7));
      expect(range.max).toBeLessThanOrEqual(Math.round(truth * 1.2));
      expect(range.min).toBeLessThanOrEqual(truth);
      expect(range.max).toBeGreaterThanOrEqual(truth);
    }
  });

  it("derives one stable band per posting and keeps a valid stored roll", () => {
    const posting = {
      id: "p1",
      definitionId: "proc:tower:metro:0:1",
      tier: 2 as const,
      cashPerUnitHour: 150,
    };
    const derived = derivedContractPayoutRange(posting);
    expect(resolveContractPayoutRange(posting)).toEqual(derived);
    expect(resolveContractPayoutRange(posting)).toEqual(derived);
    expect(derived.min).toBeLessThanOrEqual(150);
    expect(derived.max).toBeGreaterThanOrEqual(150);

    const stored = resolveContractPayoutRange({
      ...posting,
      payoutRangeMin: 140,
      payoutRangeMax: 160,
    });
    expect(stored).toEqual({ min: 140, max: 160 });

    const invalid = resolveContractPayoutRange({
      ...posting,
      payoutRangeMin: 160,
      payoutRangeMax: 170,
    });
    expect(invalid).toEqual(derived);
    expect(resolveContractPayoutRange({ ...posting, tier: 1 })).toBeNull();
  });

  it("backfills a T2 posting once and then leaves it", () => {
    const posting = {
      id: "p1",
      definitionId: "proc:tower:metro:0:3",
      tier: 2 as const,
      cashPerUnitHour: 110,
      spawnedAt: 1,
      expiresAt: 2,
      unitHoursCompleted: 0,
      status: "open" as const,
      contributors: [],
    } as JobPosting;
    const filled = postingWithPayoutRange(posting);
    expect(filled.payoutRangeMin).toBeLessThanOrEqual(110);
    expect(filled.payoutRangeMax).toBeGreaterThanOrEqual(110);
    expect(postingWithPayoutRange(filled)).toBe(filled);
    expect(visiblePayoutSortRate(filled)).toBe(
      ((filled.payoutRangeMin ?? 0) + (filled.payoutRangeMax ?? 0)) / 2,
    );
    expect(visiblePayoutSortRate({ ...filled, tier: 1 })).toBe(110);
  });
});

describe("player card copy", () => {
  const t2 = {
    id: "p2",
    definitionId: "proc:t2",
    tier: 2 as const,
    cashPerUnitHour: 12,
    payoutRangeMin: 10,
    payoutRangeMax: 14,
  };

  it("hides the T2 pool and shows shift, range, and a bonus word", () => {
    expect(
      formatContractInfo({ tier: 2, durationSec: 3600, poolCash: 4800 }),
    ).toBe("1 Hour Shift · Pool Hidden");
    expect(formatContractPayout(t2)).toBe("$10 – $14 / Unit-Hour");
    expect(formatContractPayout(t2, "compact")).toBe("$10 – $14");
    expect(
      formatContractBonus({
        tier: 2,
        bonusPercent: 0.12,
        completionPayout: { supply: 300 },
      }),
    ).toBe("Decent");
    expect(contractBonusWord({ bonusPercent: 0.1, completionPayout: { supply: 100 } })).toBe(
      "Small",
    );
    expect(contractBonusWord({ bonusPercent: 0.15, completionPayout: { connection: 500 } })).toBe(
      "Large",
    );
  });

  it("keeps T1 pool, rate, and bonus numbers", () => {
    expect(
      formatContractInfo({ tier: 1, durationSec: 3600, poolCash: 1500 }),
    ).toBe("1 Hour Shift · $1,500 Pool");
    expect(
      formatContractPayout({
        tier: 1,
        cashPerUnitHour: 10,
        id: "t1",
        definitionId: "proc:t1",
      }),
    ).toBe("$10 / Unit-Hour");
    expect(
      formatContractBonus({
        tier: 1,
        bonusPercent: 0.12,
        completionPayout: { supply: 40 },
      }),
    ).toBe("40 SUP · 12% Cash on Finish");
  });
});
