import { describe, expect, it } from "vitest";
import { createInitialState } from "./constants";
import { isJobPostingLive } from "./jobBoard";
import { initializeJobWorld, processJobSiteSlots } from "./jobSlots";

describe("processJobSiteSlots stale postings", () => {
  it("frees slots stuck on expired-status postings and respawns after delay", () => {
    const now = Date.now();
    let state = initializeJobWorld(createInitialState(now), now);
    const expired = state.jobPostings[0]!;
    const slotBefore = state.jobSiteSlots!.find(
      (s) => s.postingId === expired.id,
    )!;
    state = {
      ...state,
      jobPostings: state.jobPostings.map((p) =>
        p.id === expired.id ? { ...p, status: "expired" } : p,
      ),
    };

    expect(isJobPostingLive(state.jobPostings[0]!, now)).toBe(false);

    const afterReconcile = processJobSiteSlots(state, now);
    const slotAfter = afterReconcile.jobSiteSlots!.find(
      (s) =>
        s.locationId === slotBefore.locationId &&
        s.slotIndex === slotBefore.slotIndex,
    )!;
    expect(slotAfter.postingId).toBeNull();
    expect(slotAfter.respawnAt).not.toBeNull();
    expect(slotAfter.respawnAt).toBeGreaterThan(now);

    const afterSpawn = processJobSiteSlots(
      afterReconcile,
      slotAfter.respawnAt! + 1,
    );
    const respawned = afterSpawn.jobPostings.find(
      (p) =>
        p.locationId === slotBefore.locationId &&
        p.slotIndex === slotBefore.slotIndex &&
        isJobPostingLive(p, slotAfter.respawnAt! + 1),
    );
    expect(respawned).toBeDefined();
  });
});