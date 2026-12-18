import { describe, expect, it } from "vitest";
import { createInitialState, emptyUnitRoster } from "./constants";
import { devSkipTime } from "./engineTick";
import { initializeJobWorld } from "./jobSlots";
import {
  effectiveWorkCrew,
  handleOnlinePostingCompleted,
  processJobEngagements,
} from "./jobEngagementSim";
import { logEntryCard } from "./logbook";
import { jobWorkDurationMsForEngagement } from "./secretaryEffects";
import type { JobEngagement, JobPosting } from "./types";

describe("shift pay when timers are ignored", () => {
  it("sends a short crew home at the end of the shift without paying", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    state.settings.ignoreTimers = true;
    const crew = emptyUnitRoster({ fresh_graduate: 2, mall_cop: 8 });
    const posting: JobPosting = {
      id: "post-1",
      definitionId: "proc:tower:metro_central:0:1",
      locationId: "tower:metro_central",
      locationType: "tower",
      title: "Conference room reset",
      tier: 1,
      size: "small",
      durationSec: 3600,
      cashPerUnitHour: 80,
      unitHoursTotal: 500,
      bonusPercent: 0,
      spawnedAt: now - 1000,
      expiresAt: now + 86_400_000,
      unitHoursCompleted: 0,
      status: "open",
      contributors: [],
    };
    const engagement: JobEngagement = {
      id: "eng-1",
      postingId: posting.id,
      definitionId: posting.definitionId,
      officeId: "hq",
      crewAssigned: crew,
      phase: "working",
      travelStartedAt: null,
      travelArrivesAt: null,
      startedAt: now,
      endsAt: now,
      lastAccruedAt: now,
      earnedSoFar: 0,
      unitHoursApplied: 0,
    };
    state.jobPostings = [posting];
    state.jobEngagements = [engagement];
    const before = state.resources.cash;

    const next = processJobEngagements(state, now, false);
    const shiftHours =
      jobWorkDurationMsForEngagement(state, 3600, engagement) / 3_600_000;
    const earned = 10 * shiftHours * 80;

    expect(next.resources.cash).toBe(before);
    expect(next.jobEngagements.find((row) => row.phase === "working")).toBeUndefined();
    expect(next.deferredPoolPayouts[0]?.cash).toBeCloseTo(earned, 5);
    expect(next.jobPostings[0]?.status).toBe("open");
  });

  it("pays when a full crew finishes the pool during the shift", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    state.settings.ignoreTimers = true;
    const posting: JobPosting = {
      id: "post-1",
      definitionId: "proc:tower:metro_central:0:1",
      locationId: "tower:metro_central",
      locationType: "tower",
      title: "Conference room reset",
      tier: 1,
      durationSec: 3600,
      cashPerUnitHour: 80,
      unitHoursTotal: 10,
      bonusPercent: 0,
      spawnedAt: now - 1000,
      expiresAt: now + 86_400_000,
      unitHoursCompleted: 0,
      status: "open",
      contributors: [],
    };
    state.jobPostings = [posting];
    state.jobEngagements = [
      {
        id: "eng-1",
        postingId: posting.id,
        definitionId: posting.definitionId,
        officeId: "hq",
        crewAssigned: emptyUnitRoster({ fresh_graduate: 10 }),
        phase: "working",
        travelStartedAt: null,
        travelArrivesAt: null,
        startedAt: now,
        endsAt: now,
        lastAccruedAt: now,
        earnedSoFar: 0,
        unitHoursApplied: 0,
      },
    ];
    const before = state.resources.cash;
    const next = processJobEngagements(state, now, false);
    expect(next.resources.cash - before).toBeCloseTo(800, 5);
    expect(next.jobPostings[0]?.status).toBe("completed");
    const returned = next.activityLog.find((entry) =>
      entry.summary.startsWith("Crew returned from"),
    );
    const card = logEntryCard(returned!, next.activityLog, next);
    expect(card.facts[0]?.text.startsWith("$")).toBe(true);
  });

  it("does not count crew past the one-shift size", () => {
    expect(effectiveWorkCrew(50, 100)).toBe(50);
    expect(effectiveWorkCrew(100, 100)).toBe(100);
    expect(effectiveWorkCrew(200, 100)).toBe(100);
    expect(effectiveWorkCrew(10_000, 100)).toBe(100);
  });

  it("leaves at the end of the shift when the pool is still open", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    const crew = emptyUnitRoster({ fresh_graduate: 10 });
    const posting: JobPosting = {
      id: "post-1",
      definitionId: "proc:tower:metro_central:0:1",
      locationId: "tower:metro_central",
      locationType: "tower",
      title: "Night patrol",
      tier: 1,
      durationSec: 3600,
      cashPerUnitHour: 10,
      unitHoursTotal: 100,
      bonusPercent: 0,
      spawnedAt: now - 10_000,
      expiresAt: now + 86_400_000,
      unitHoursCompleted: 0,
      status: "open",
      contributors: [],
    };
    state.jobPostings = [posting];
    state.jobEngagements = [
      {
        id: "eng-1",
        postingId: posting.id,
        definitionId: posting.definitionId,
        officeId: "hq",
        crewAssigned: crew,
        phase: "working",
        travelStartedAt: null,
        travelArrivesAt: null,
        startedAt: now - 3_600_000,
        endsAt: now,
        lastAccruedAt: now - 3_600_000,
        earnedSoFar: 0,
        unitHoursApplied: 0,
      },
    ];
    const before = state.resources.cash;
    const mid = processJobEngagements(state, now, false);
    expect(mid.resources.cash).toBe(before);
    expect(mid.jobEngagements[0]?.phase).toBe("returning");
    expect(mid.jobPostings[0]?.status).toBe("open");
    expect(mid.deferredPoolPayouts[0]?.cash).toBeCloseTo(100, 5);

    const recalled = mid;

    const finished = handleOnlinePostingCompleted(
      {
        ...recalled,
        jobPostings: [
          {
            ...recalled.jobPostings[0]!,
            status: "completed",
            unitHoursCompleted: 100,
          },
        ],
      },
      posting.id,
      now,
    );
    expect(finished.resources.cash - before).toBeCloseTo(100, 5);
    expect(finished.deferredPoolPayouts).toEqual([]);
  });

  it("time skip with ignore timers does not throw", () => {
    const now = Date.now();
    let state = initializeJobWorld(createInitialState(now), now);
    state.settings.ignoreTimers = true;
    state.jobEngagements = [
      {
        id: "eng-1",
        postingId: state.jobPostings[0]!.id,
        definitionId: state.jobPostings[0]!.definitionId,
        officeId: "hq",
        crewAssigned: { fresh_graduate: 2, part_timer: 80, mall_cop: 8 },
        phase: "outbound",
        travelStartedAt: now,
        travelArrivesAt: now,
        startedAt: 0,
        endsAt: 0,
        lastAccruedAt: now,
        earnedSoFar: 0,
        unitHoursApplied: 0,
      },
    ];
    expect(() => devSkipTime(state, 60)).not.toThrow();
    expect(() => devSkipTime(state, 1440)).not.toThrow();
  });

  it("brings the crew home after the contract was already removed", () => {
    const now = Date.now();
    const state = createInitialState(now);
    const before = state.contractorsByLocation.hq.fresh_graduate ?? 0;
    state.jobPostings = [];
    state.jobEngagements = [
      {
        id: "eng-1",
        postingId: "posting_hub:major-hub-3_0_g1_gone",
        definitionId: "proc:hub:major-hub-3:0:1",
        majorHubId: "major-hub-3",
        officeId: "hq",
        crewAssigned: { fresh_graduate: 2 },
        phase: "returning",
        travelStartedAt: now - 1_000,
        travelArrivesAt: now - 1,
        startedAt: now - 5_000,
        endsAt: now - 1_000,
        lastAccruedAt: now - 1_000,
        earnedSoFar: 0,
        unitHoursApplied: 0,
      },
    ];
    const next = processJobEngagements(state, now, false);
    expect(next.jobEngagements).toEqual([]);
    expect(next.contractorsByLocation.hq.fresh_graduate).toBe(before + 2);
  });
});
