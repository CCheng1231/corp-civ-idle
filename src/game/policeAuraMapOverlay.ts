import { axialDistance } from "./hexLayout";
import { worldMapCellsForSettings } from "./mapDevLayout";
import { policeAuraOuterBoundaryPath } from "./mapPoliceAuraOutline";
import { JOB_SITE_AURA_RADIUS } from "./jobSites";
import {
  isPoliceAuraTimerActive,
  policePrecinctAuraVisibleOnMap,
  POLICE_PRECINCT_CHARGES_TO_FILL,
  policeStationCoord,
} from "./policePrecinct";
import { formatTimerRemaining } from "./timers";
import type { GameState } from "./types";

export interface PoliceAuraMapOverlaySnapshot {
  visible: boolean;
  fillCount: number;
  boundaryPath: string;
  badgeLabel: string;
}

/** Shared map aura geometry for preview, live aura, and tests. */
export function policeAuraMapOverlaySnapshot(
  state: GameState,
  now: number,
): PoliceAuraMapOverlaySnapshot {
  const settings = state.settings;
  const visible = policePrecinctAuraVisibleOnMap(state, now);
  const policeCoord = policeStationCoord(settings);
  const auraHexes = worldMapCellsForSettings(settings).filter(
    (coord) => axialDistance(coord, policeCoord) <= JOB_SITE_AURA_RADIUS,
  );
  const auraActive = isPoliceAuraTimerActive(state, now);
  const devPreview = settings.mapDevPreviewPoliceAura === true;
  const charges = state.policePrecinctCharges ?? 0;

  let badgeLabel: string;
  if (devPreview && !auraActive) {
    badgeLabel = "Aura preview";
  } else if (auraActive) {
    badgeLabel = formatTimerRemaining(
      state,
      state.policeAuraExpiresAt ?? now,
      now,
    );
  } else {
    badgeLabel = `${Math.min(charges, POLICE_PRECINCT_CHARGES_TO_FILL)}/${POLICE_PRECINCT_CHARGES_TO_FILL}`;
  }

  return {
    visible,
    fillCount: auraHexes.length,
    boundaryPath: policeAuraOuterBoundaryPath(auraHexes, settings),
    badgeLabel,
  };
}