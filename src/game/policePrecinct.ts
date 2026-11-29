import { axialDistance } from "./hexLayout";
import { effectiveLandmarkCoord } from "./mapDevLayout";
import { jobSiteCoordForPosting } from "./jobMapCoords";
import {
  JOB_SITE_AURA_RADIUS,
  POLICE_WORLD_COORD,
} from "./jobSites";
import type {
  GameSettings,
  GameState,
  JobDefinition,
  JobPosting,
} from "./types";
import { isOnlineMode } from "../multiplayer/playerHq";

export const POLICE_STATION_LOCATION_ID = "police:world";
export const POLICE_PRECINCT_CHARGES_TO_FILL = 5;
export const POLICE_AURA_DURATION_MS = 24 * 60 * 60 * 1000;

export function policeStationCoord(settings?: GameSettings) {
  return effectiveLandmarkCoord("police:world", settings) ?? POLICE_WORLD_COORD;
}

export function isPoliceAuraTimerActive(
  state: Pick<GameState, "policeAuraExpiresAt">,
  now: number,
): boolean {
  const expires = state.policeAuraExpiresAt;
  return typeof expires === "number" && expires > now;
}

/** Map hex wash — same rules for live timer and dev preview (visual only). */
export function policePrecinctAuraVisibleOnMap(
  state: GameState,
  now: number,
): boolean {
  if (state.settings.showPoliceAuraOnMap === false) return false;
  const devPreview = state.settings.mapDevPreviewPoliceAura === true;
  if (devPreview) return true;
  return isPoliceAuraTimerActive(state, now);
}

export function reconcilePolicePrecinctState(state: GameState, now: number): GameState {
  const expires = state.policeAuraExpiresAt;
  if (expires == null || expires <= 0 || now < expires) return state;
  return {
    ...state,
    policeAuraExpiresAt: null,
    policePrecinctCharges: 0,
  };
}

export function postingCompletesAtPoliceStation(
  posting: Pick<JobPosting, "locationId">,
  def?: Pick<JobDefinition, "locationId">,
): boolean {
  const locationId = posting.locationId ?? def?.locationId ?? null;
  return locationId === POLICE_STATION_LOCATION_ID;
}

export function isJobWithinActivePoliceAura(
  state: GameState,
  jobCoord: { q: number; r: number },
  now: number,
): boolean {
  if (!isPoliceAuraTimerActive(state, now)) return false;
  return (
    axialDistance(policeStationCoord(state.settings), jobCoord) <=
    JOB_SITE_AURA_RADIUS
  );
}

export function isPostingWithinActivePoliceAura(
  state: GameState,
  posting: JobPosting,
  def: JobDefinition,
  now: number,
): boolean {
  const coord = jobSiteCoordForPosting(posting, def, state.settings);
  return isJobWithinActivePoliceAura(state, coord, now);
}

/** Offline-only: increment shared meter when a police posting fully completes. */
export function applyOfflinePolicePostingCharge(
  state: GameState,
  posting: JobPosting,
  def: JobDefinition,
  now: number,
): GameState {
  if (isOnlineMode(state)) return state;
  if (!postingCompletesAtPoliceStation(posting, def)) return state;
  if (isPoliceAuraTimerActive(state, now)) return state;

  const current = state.policePrecinctCharges ?? 0;
  if (current >= POLICE_PRECINCT_CHARGES_TO_FILL) return state;

  const charges = current + 1;
  if (charges >= POLICE_PRECINCT_CHARGES_TO_FILL) {
    return {
      ...state,
      policePrecinctCharges: POLICE_PRECINCT_CHARGES_TO_FILL,
      policeAuraExpiresAt: now + POLICE_AURA_DURATION_MS,
    };
  }
  return { ...state, policePrecinctCharges: charges };
}

export type PolicePrecinctChargeDelta =
  | { kind: "none" }
  | { kind: "increment"; charges: number; auraExpiresAt: number | null };

/** Pure helper for Firestore transaction (online). */
export function nextPolicePrecinctAfterPostingComplete(
  metaCharges: number | undefined,
  metaAuraExpiresAt: number | undefined,
  now: number,
): PolicePrecinctChargeDelta {
  const expires = metaAuraExpiresAt ?? 0;
  if (expires > now) return { kind: "none" };
  const current = metaCharges ?? 0;
  if (current >= POLICE_PRECINCT_CHARGES_TO_FILL) return { kind: "none" };
  const charges = current + 1;
  if (charges >= POLICE_PRECINCT_CHARGES_TO_FILL) {
    return {
      kind: "increment",
      charges: POLICE_PRECINCT_CHARGES_TO_FILL,
      auraExpiresAt: now + POLICE_AURA_DURATION_MS,
    };
  }
  return { kind: "increment", charges, auraExpiresAt: null };
}