import { useMemo } from "react";
import {
  worldMapCellsForSettings,
  worldMapPresentationPixel,
} from "../game/mapDevLayout";
import { axialDistance, hexPolygonPoints } from "../game/hexLayout";
import { policeAuraMapOverlaySnapshot } from "../game/policeAuraMapOverlay";
import { worldMapHexTileRadius } from "../game/mapWorld";
import {
  policePrecinctAuraVisibleOnMap,
  policeStationCoord,
} from "../game/policePrecinct";
import { JOB_SITE_AURA_RADIUS } from "../game/jobSites";
import type { GameState } from "../game/types";

interface PolicePrecinctMapOverlayProps {
  state: GameState;
  now: number;
}

export function PolicePrecinctMapOverlay({
  state,
  now,
}: PolicePrecinctMapOverlayProps) {
  const settings = state.settings;
  const snapshot = useMemo(
    () => policeAuraMapOverlaySnapshot(state, now),
    [state, now],
  );
  const showAura = policePrecinctAuraVisibleOnMap(state, now);
  const policeCoord = policeStationCoord(settings);
  const auraHexes = useMemo(() => {
    return worldMapCellsForSettings(settings).filter(
      (coord) =>
        axialDistance(coord, policeCoord) <= JOB_SITE_AURA_RADIUS,
    );
  }, [settings, policeCoord.q, policeCoord.r]);

  const stationPixel = worldMapPresentationPixel(policeCoord, settings);
  const stationR = worldMapHexTileRadius(policeCoord);
  const { boundaryPath, badgeLabel } = snapshot;

  return (
    <g className="map-police-precinct-overlay" pointerEvents="none">
      {showAura
        ? auraHexes.map((coord) => {
            const { x, y } = worldMapPresentationPixel(coord, settings);
            const r = worldMapHexTileRadius(coord);
            return (
              <polygon
                key={`police-aura-${coord.q},${coord.r}`}
                points={hexPolygonPoints(x, y, r)}
                className="map-police-aura-fill"
              />
            );
          })
        : null}
      {showAura && boundaryPath ? (
        <path
          d={boundaryPath}
          className="map-police-aura-edge"
          fill="none"
        />
      ) : null}
      <text
        x={stationPixel.x}
        y={stationPixel.y + stationR * 0.35}
        className="map-police-precinct-badge"
        textAnchor="middle"
      >
        {badgeLabel}
      </text>
    </g>
  );
}