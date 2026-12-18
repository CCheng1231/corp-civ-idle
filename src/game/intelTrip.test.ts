import { describe, expect, it } from "vitest";
import { createInitialState, emptyUnitRoster } from "./constants";
import {
  intelTripBlockReason,
  isPostingIntelSolid,
  processIntelTrips,
  recallIntelTrip,
  startIntelTrip,
  visibleIntelReports,
} from "./intelTrip";
import type { GameState, JobPosting } from "./types";

function world(): GameState {
  const state = createInitialState(1_000_000);
  state.contractorsByLocation.hq = emptyUnitRoster({ internet_surfer: 10 });
  const posting: JobPosting = {
    id: "post-1",
    definitionId: "proc:test",
    locationId: "tower:country_estate",
    locationType: "tower",
    title: "Hillside wiring",
    tier: 2,
    durationSec: 3600,
    cashPerUnitHour: 120,
    unitHoursTotal: 100,
    bonusPercent: 0.12,
    minUnitTier: 1,
    completionPayout: { supply: 200 },
    towerId: "country_estate",
    spawnedAt: 1_000_000,
    expiresAt: 1_000_000 + 86_400_000,
    unitHoursCompleted: 0,
    status: "open",
    contributors: [],
  };
  state.jobPostings = [posting];
  state.intelTrips = [];
  state.intelReports = [];
  state.postingIntel = [];
  state.dismissedIntelReportIds = [];
  return state;
}

function scouts(count: number) {
  return { internet_surfer: count };
}

describe("public intel trips", () => {
  it("spends scouts on arrival and leaves the card unchanged below Solid", () => {
    const started = startIntelTrip(world(), "post-1", scouts(5), 1_000_000);
    expect(started.contractorsByLocation.hq.internet_surfer).toBe(5);
    const trip = started.intelTrips[0];
    expect(trip.intelSent).toBe(5);
    const arrived = processIntelTrips(started, trip.travelArrivesAt);
    expect(arrived.intelTrips).toHaveLength(0);
    expect(arrived.contractorsByLocation.hq.internet_surfer).toBe(5);
    expect(isPostingIntelSolid(arrived, "post-1")).toBe(false);
    expect(arrived.postingIntel[0]?.band).toBe("Workable");
    const report = visibleIntelReports(arrived)[0];
    expect(report.band).toBe("Workable");
    expect(report.lines.some((line) => line.includes("unchanged"))).toBe(true);
    expect(report.lines.some((line) => line.startsWith("Cost:"))).toBe(true);
  });

  it("stacks a second trip into Solid and opens the real numbers", () => {
    let state = startIntelTrip(world(), "post-1", scouts(5), 1_000_000);
    state = processIntelTrips(state, state.intelTrips[0].travelArrivesAt);
    state = startIntelTrip(state, "post-1", scouts(5), 2_000_000);
    state = processIntelTrips(state, state.intelTrips[0].travelArrivesAt);
    expect(isPostingIntelSolid(state, "post-1")).toBe(true);
    expect(state.postingIntel[0]?.intelSent).toBe(10);
    expect(state.contractorsByLocation.hq.internet_surfer).toBe(0);
    const solid = visibleIntelReports(state)[0];
    expect(solid.band).toBe("Solid");
    expect(solid.lines.some((line) => line.includes("$12,000"))).toBe(true);
    expect(solid.lines.some((line) => line.includes("$120"))).toBe(true);
    expect(solid.lines.some((line) => line.startsWith("Bonus:"))).toBe(true);
    expect(solid.lines.some((line) => line.startsWith("Solid"))).toBe(false);
    expect(intelTripBlockReason(state, "post-1")).toBe("Intel is already solid");
  });

  it("does not spend scouts recalled before they arrive", () => {
    let state = startIntelTrip(world(), "post-1", scouts(4), 1_000_000);
    const trip = state.intelTrips[0];
    state = recallIntelTrip(state, trip.id, 1_000_000 + 1_000);
    expect(state.contractorsByLocation.hq.internet_surfer).toBe(6);
    expect(intelTripBlockReason(state, "post-1")).toMatch(/heading home/);
    const home = state.intelTrips[0];
    state = processIntelTrips(state, home.travelArrivesAt);
    expect(state.intelTrips).toHaveLength(0);
    expect(state.contractorsByLocation.hq.internet_surfer).toBe(10);
    expect(state.intelReports).toHaveLength(0);
    expect(state.postingIntel).toHaveLength(0);
  });

  it("gives resource crews no INT", () => {
    const state = world();
    state.contractorsByLocation.hq = emptyUnitRoster({
      fresh_graduate: 10,
      internet_surfer: 10,
    });
    const started = startIntelTrip(
      state,
      "post-1",
      { fresh_graduate: 4 },
      1_000_000,
    );
    expect(started.intelTrips).toHaveLength(0);
    expect(started.contractorsByLocation.hq.fresh_graduate).toBe(10);
  });

  it("blocks a second trip while the first is still outbound", () => {
    const started = startIntelTrip(world(), "post-1", scouts(2), 1_000_000);
    const again = startIntelTrip(started, "post-1", scouts(2), 1_000_500);
    expect(again).toBe(started);
    expect(intelTripBlockReason(started, "post-1")).toMatch(/on the way/);
  });
});
