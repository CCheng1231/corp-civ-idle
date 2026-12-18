import { describe, expect, it } from "vitest";
import { createInitialState, emptyUnitRoster } from "./constants";
import { recommendedDeployCrew, recommendedWorkCount } from "./recommendedCrew";
import type { JobPosting } from "./types";

function posting(partial: Partial<JobPosting> = {}): JobPosting {
  return {
    id: "post-1",
    definitionId: "proc:test",
    locationId: "tower:metro_central",
    locationType: "tower",
    title: "Night patrol",
    tier: 1,
    durationSec: 3600,
    unitHoursTotal: 25,
    cashPerUnitHour: 12,
    spawnedAt: 1,
    expiresAt: 9_000_000_000_000,
    unitHoursCompleted: 0,
    status: "open",
    contributors: [],
    ...partial,
  };
}

describe("recommended deploy crew", () => {
  it("sizes one shift to the remaining pool", () => {
    expect(recommendedWorkCount(25, 3600)).toBe(25);
    expect(recommendedWorkCount(10, 7200)).toBe(5);
    expect(recommendedWorkCount(0, 3600)).toBe(0);
  });

  it("picks the cheapest farming unit and the minimum guards", () => {
    const state = createInitialState(1);
    state.contractorsByLocation.hq = emptyUnitRoster({
      fresh_graduate: 40,
      part_timer: 40,
      mall_cop: 10,
    });
    const crew = recommendedDeployCrew(state, posting(), 1);
    expect(crew.assignment).toEqual({ fresh_graduate: 25, mall_cop: 3 });
    expect(crew.short).toBe(false);
  });

  it("uses a tier-2 farmer when the contract requires it", () => {
    const state = createInitialState(1);
    state.contractorsByLocation.hq = emptyUnitRoster({
      fresh_graduate: 40,
      office_clerk: 20,
      mall_cop: 10,
    });
    const crew = recommendedDeployCrew(
      state,
      posting({ tier: 2, minUnitTier: 2, unitHoursTotal: 10, durationSec: 7200 }),
      1,
    );
    expect(crew.target).toEqual({ office_clerk: 5, mall_cop: 2 });
  });

  it("clamps to the roster and still sends a short crew", () => {
    const state = createInitialState(1);
    state.contractorsByLocation.hq = emptyUnitRoster({
      fresh_graduate: 10,
      mall_cop: 1,
    });
    const crew = recommendedDeployCrew(state, posting(), 1);
    expect(crew.assignment).toEqual({ fresh_graduate: 10, mall_cop: 1 });
    expect(crew.short).toBe(true);
  });

  it("shrinks the guard count when only a short work crew is free", () => {
    const state = createInitialState(1);
    state.contractorsByLocation.hq = emptyUnitRoster({
      fresh_graduate: 2,
      mall_cop: 10,
    });
    const crew = recommendedDeployCrew(state, posting());
    expect(crew.assignment).toEqual({ fresh_graduate: 2, mall_cop: 1 });
    expect(crew.short).toBe(true);
  });

  it("sends workers with no guards when the office has none", () => {
    const state = createInitialState(1);
    state.contractorsByLocation.hq = emptyUnitRoster({ fresh_graduate: 25 });
    const crew = recommendedDeployCrew(state, posting(), 1);
    expect(crew.assignment).toEqual({ fresh_graduate: 25 });
    expect(crew.short).toBe(true);
  });
});
