import { describe, expect, it } from "vitest";
import { createInitialState, emptyUnitRoster } from "./constants";
import {
  activePrivateScoutReports,
  privateFindBand,
  privateFindCount,
  privateFindExpectation,
  PRIVATE_SCOUT_HOURS,
  startPrivateScout,
  completePrivateScout,
  type PrivateTierPref,
} from "./privateScout";
import { processIntelTrips } from "./intelTrip";

const PREFS: PrivateTierPref[] = ["any", "up", "same", "down"];

describe("private scout quantity", () => {
  it("expects more contracts at 12h than at 8h", () => {
    for (const pref of PREFS) {
      const four = privateFindExpectation(4, pref);
      const eight = privateFindExpectation(8, pref);
      const twelve = privateFindExpectation(12, pref);
      expect(eight).toBeGreaterThan(four);
      expect(twelve).toBeGreaterThan(eight);
    }
  });

  it("rolls several finds and keeps 12h ahead of 8h", () => {
    const samples = [0, 0.2, 0.5, 0.9];
    for (const pref of PREFS) {
      for (const sample of samples) {
        const rng = () => sample;
        const eight = privateFindCount(8, pref, rng);
        const twelve = privateFindCount(12, pref, rng);
        expect(eight).toBeGreaterThanOrEqual(1);
        expect(twelve).toBeGreaterThanOrEqual(eight);
      }
    }
    expect(PRIVATE_SCOUT_HOURS).toEqual([4, 8, 12]);
  });

  it("gives a lower tier more contracts than a match, and a higher tier fewer", () => {
    for (const hours of PRIVATE_SCOUT_HOURS) {
      const lower = privateFindBand(hours, "down");
      const match = privateFindBand(hours, "same");
      const higher = privateFindBand(hours, "up");
      expect(lower.low).toBeGreaterThan(match.low);
      expect(lower.high).toBeGreaterThan(match.high);
      expect(higher.high).toBeLessThan(match.high);
      expect(higher.low).toBeLessThanOrEqual(match.low);
    }
  });

  it("shows a range around the expected count", () => {
    for (const pref of PREFS) {
      for (const hours of PRIVATE_SCOUT_HOURS) {
        const band = privateFindBand(hours, pref);
        expect(band.high).toBeGreaterThanOrEqual(band.low);
        expect(band.low).toBeGreaterThanOrEqual(1);
        expect(privateFindExpectation(hours, pref)).toBeGreaterThanOrEqual(band.low);
        expect(privateFindExpectation(hours, pref)).toBeLessThanOrEqual(band.high);
      }
    }
  });
});

describe("private scout trip", () => {
  it("puts finds on the private board and spends the scouts", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    state.contractorsByLocation.hq = emptyUnitRoster({ internet_surfer: 4 });
    const sent = startPrivateScout(state, { internet_surfer: 2 }, 8, "any", now);
    expect(sent.contractorsByLocation.hq.internet_surfer).toBe(2);
    expect(sent.intelTrips).toHaveLength(1);
    expect(sent.intelTrips[0]?.kind).toBe("private");

    const done = completePrivateScout(sent, sent.intelTrips[0]!, now, () => 0.5);
    const finds = done.jobPostings.filter((posting) => posting.board === "private");
    expect(finds.length).toBeGreaterThan(1);
    expect(finds.every((posting) => posting.expiresAt === now + 48 * 60 * 60 * 1000)).toBe(
      true,
    );
    expect(done.intelTrips).toHaveLength(0);
    expect(done.intelReports[0]?.kind).toBe("private");
    expect(done.contractorsByLocation.hq.internet_surfer).toBe(2);
  });

  it("arrives through the intel trip tick", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    state.settings.ignoreTimers = true;
    state.contractorsByLocation.hq = emptyUnitRoster({ internet_surfer: 2 });
    const sent = startPrivateScout(state, { internet_surfer: 1 }, 4, "same", now);
    const done = processIntelTrips(sent, now);
    expect(done.jobPostings.some((posting) => posting.board === "private")).toBe(true);
    expect(done.intelTrips).toHaveLength(0);
  });

  it("uses the firm team slots and allows more than one scout", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    state.contractorsByLocation.hq = emptyUnitRoster({ internet_surfer: 4 });
    const first = startPrivateScout(state, { internet_surfer: 1 }, 4, "any", now);
    const second = startPrivateScout(first, { internet_surfer: 1 }, 8, "up", now + 1);
    expect(second.intelTrips.filter((trip) => trip.kind === "private")).toHaveLength(2);

    const full = startPrivateScout(second, { internet_surfer: 1 }, 12, "down", now + 2);
    expect(full.intelTrips).toHaveLength(3);
    const blocked = startPrivateScout(full, { internet_surfer: 1 }, 4, "any", now + 3);
    expect(blocked).toBe(full);
  });

  it("keeps a private report only while one of its contracts is open", () => {
    const now = 1_700_000_000_000;
    const state = createInitialState(now);
    state.contractorsByLocation.hq = emptyUnitRoster({ internet_surfer: 2 });
    const sent = startPrivateScout(state, { internet_surfer: 1 }, 4, "any", now);
    const done = completePrivateScout(sent, sent.intelTrips[0]!, now, () => 0.5);
    expect(activePrivateScoutReports(done, now).length).toBe(1);
    const cleared = {
      ...done,
      dismissedIntelReportIds: done.intelReports.map((report) => report.id),
    };
    expect(activePrivateScoutReports(cleared, now).length).toBe(1);
    const expired = {
      ...done,
      jobPostings: done.jobPostings.map((posting) =>
        posting.board === "private" ? { ...posting, expiresAt: now - 1 } : posting,
      ),
    };
    expect(activePrivateScoutReports(expired, now)).toHaveLength(0);
    done.intelReports = done.intelReports.map((report) =>
      report.kind === "private" ? { ...report, kind: "public" } : report,
    );
    expect(activePrivateScoutReports(done, now)).toHaveLength(0);
  });
});
