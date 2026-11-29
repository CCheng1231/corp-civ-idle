import { describe, expect, it } from "vitest";
import { createInitialState } from "./constants";
import {
  assessJobSecurity,
  distributeQuitAcrossCrew,
  projectedSecurityQuitCount,
  securityCoveragePoints,
  securityDemandPoints,
} from "./jobSecurity";
import {
  isJobWithinActivePoliceAura,
  POLICE_AURA_DURATION_MS,
  policeStationCoord,
} from "./policePrecinct";
import { JOB_SITE_AURA_RADIUS } from "./jobSites";
import { axialDistance } from "./hexLayout";
import type { JobDefinition, JobPosting, UnitAssignment } from "./types";

describe("job security tier math", () => {
  it("matches 10:1 same-tier guard ratio", () => {
    const crew: UnitAssignment = { fresh_graduate: 10 };
    expect(securityDemandPoints(crew)).toBe(10);
    expect(securityCoveragePoints({ mall_cop: 1 })).toBe(10);
  });

  it("marks shortfall when demand exceeds coverage", () => {
    const crew: UnitAssignment = { fresh_graduate: 11 };
    const demand = securityDemandPoints(crew);
    const coverage = securityCoveragePoints({ mall_cop: 1 });
    expect(demand).toBe(11);
    expect(coverage).toBe(10);
    expect(coverage >= demand).toBe(false);
  });

  it("covers tier-2 workers with tier-2 guard", () => {
    const crew: UnitAssignment = { office_clerk: 10 };
    expect(securityDemandPoints(crew)).toBe(30);
    expect(securityCoveragePoints({ ex_bouncer: 1 })).toBe(30);
  });

  it("treats defense-only crew as protected", () => {
    const crew: UnitAssignment = { mall_cop: 2, ex_bouncer: 1 };
    expect(securityDemandPoints(crew)).toBe(0);
    expect(securityCoveragePoints(crew)).toBeGreaterThan(0);
  });
});

describe("projected quit counts", () => {
  it("rounds twenty percent with minimum one", () => {
    expect(projectedSecurityQuitCount(10)).toBe(2);
    expect(projectedSecurityQuitCount(1)).toBe(1);
    expect(projectedSecurityQuitCount(2)).toBe(1);
    expect(projectedSecurityQuitCount(0)).toBe(0);
  });

  it("distributes quits without exceeding crew", () => {
    const quit = distributeQuitAcrossCrew(
      { fresh_graduate: 5, mall_cop: 5 },
      2,
    );
    const total =
      (quit.fresh_graduate ?? 0) +
      (quit.mall_cop ?? 0) +
      (quit.office_clerk ?? 0);
    expect(total).toBe(2);
  });
});

describe("police aura waiver", () => {
  const def = {
    id: "job-test",
    title: "Test",
    locationId: "city_hall:gov",
  } as JobDefinition;
  const posting = {
    id: "post-1",
    locationId: "city_hall:gov",
    status: "open",
  } as JobPosting;

  it("waives security at distance 0–3", () => {
    const state = {
      ...createInitialState(),
      policePrecinctCharges: 5,
      policeAuraExpiresAt: Date.now() + POLICE_AURA_DURATION_MS,
    };
    const now = Date.now();
    const near = assessJobSecurity(
      state,
      { fresh_graduate: 20 },
      posting,
      def,
      now,
    );
    expect(near.policeAuraActive).toBe(true);
    expect(near.protected).toBe(true);
    expect(near.quitCount).toBe(0);

    const farPosting = {
      ...posting,
      locationId: "hospital:world",
    };
    const farDef = { ...def, locationId: "hospital:world" } as JobDefinition;
    const far = assessJobSecurity(
      state,
      { fresh_graduate: 20 },
      farPosting,
      farDef,
      now,
    );
    expect(far.policeAuraActive).toBe(false);
    expect(far.protected).toBe(false);
  });

  it("checks aura distances 3 in and 4 out", () => {
    const state = {
      ...createInitialState(),
      policePrecinctCharges: 5,
      policeAuraExpiresAt: Date.now() + POLICE_AURA_DURATION_MS,
    };
    const origin = policeStationCoord(state.settings);
    const now = Date.now();
  const inRange = { q: origin.q + JOB_SITE_AURA_RADIUS, r: origin.r };
    expect(axialDistance(origin, inRange)).toBe(JOB_SITE_AURA_RADIUS);
    expect(isJobWithinActivePoliceAura(state, inRange, now)).toBe(true);

    const outOfRange = { q: origin.q + JOB_SITE_AURA_RADIUS + 1, r: origin.r };
    expect(axialDistance(origin, outOfRange)).toBe(JOB_SITE_AURA_RADIUS + 1);
    expect(isJobWithinActivePoliceAura(state, outOfRange, now)).toBe(false);
  });

  it("ignores waiver after aura expires", () => {
    const state = {
      ...createInitialState(),
      policePrecinctCharges: 0,
      policeAuraExpiresAt: Date.now() - 1000,
    };
    const result = assessJobSecurity(
      state,
      { fresh_graduate: 10 },
      posting,
      def,
      Date.now(),
    );
    expect(result.policeAuraActive).toBe(false);
    expect(result.protected).toBe(false);
    expect(result.quitCount).toBe(2);
  });
});