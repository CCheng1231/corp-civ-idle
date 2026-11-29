import { describe, expect, it } from "vitest";
import { axialDistance } from "./hexLayout";
import { policeAuraOuterBoundaryPath } from "./mapPoliceAuraOutline";
import { policeAuraMapOverlaySnapshot } from "./policeAuraMapOverlay";
import { POLICE_AURA_DURATION_MS } from "./policePrecinct";
import { JOB_SITE_AURA_RADIUS } from "./jobSites";
import { createInitialState } from "./constants";

describe("police aura outer border", () => {
  it("is a single closed outline around the radius disk", () => {
    const state = createInitialState();
    const origin = { q: 0, r: -2 };
    const aura = [];
    for (let q = -6; q <= 6; q += 1) {
      for (let r = -6; r <= 6; r += 1) {
        const coord = { q, r };
        if (axialDistance(coord, origin) <= JOB_SITE_AURA_RADIUS) {
          aura.push(coord);
        }
      }
    }
    const path = policeAuraOuterBoundaryPath(aura, state.settings);
    const loops = path.split(" Z").filter((part) => part.includes("M"));
    expect(loops).toHaveLength(1);
    expect(path.endsWith("Z")).toBe(true);
  });
});

describe("dev preview matches live aura overlay", () => {
  it("uses the same fill count and boundary path when both are visible", () => {
    const now = Date.now();
    const base = createInitialState(now);
    const active = {
      ...base,
      policePrecinctCharges: 5,
      policeAuraExpiresAt: now + POLICE_AURA_DURATION_MS,
      settings: {
        ...base.settings,
        mapDevPreviewPoliceAura: false,
        showPoliceAuraOnMap: true,
      },
    };
    const preview = {
      ...base,
      policeAuraExpiresAt: null,
      policePrecinctCharges: 2,
      settings: {
        ...base.settings,
        mapDevPreviewPoliceAura: true,
        showPoliceAuraOnMap: true,
      },
    };
    const liveSnap = policeAuraMapOverlaySnapshot(active, now);
    const previewSnap = policeAuraMapOverlaySnapshot(preview, now);
    expect(liveSnap.visible).toBe(true);
    expect(previewSnap.visible).toBe(true);
    expect(previewSnap.fillCount).toBe(liveSnap.fillCount);
    expect(previewSnap.boundaryPath).toBe(liveSnap.boundaryPath);
    expect(previewSnap.fillCount).toBe(37);
  });
});
