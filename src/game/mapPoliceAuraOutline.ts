import {
  axialKey,
  AXIAL_NEIGHBOR_DIRS,
  hexVertexPixels,
  type AxialCoord,
} from "./hexLayout";
import { worldMapPresentationPixel } from "./mapDevLayout";
import { worldMapHexTileRadius } from "./mapWorld";
import type { GameSettings } from "./types";

export interface MapLineSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function pointKey(x: number, y: number): string {
  return `${x.toFixed(1)},${y.toFixed(1)}`;
}

/** One closed SVG path around the aura silhouette (outer edges only). */
export function policeAuraOuterBoundaryPath(
  auraHexes: AxialCoord[],
  settings: GameSettings,
): string {
  const segments = policeAuraOuterBoundarySegments(auraHexes, settings);
  if (segments.length === 0) return "";

  const unused = segments.map(() => true);
  const nextByStart = new Map<string, number[]>();
  for (let i = 0; i < segments.length; i += 1) {
    const key = pointKey(segments[i].x1, segments[i].y1);
    const list = nextByStart.get(key) ?? [];
    list.push(i);
    nextByStart.set(key, list);
  }

  const loops: string[] = [];
  for (let start = 0; start < segments.length; start += 1) {
    if (!unused[start]) continue;
    const first = segments[start];
    unused[start] = false;
    const pts: { x: number; y: number }[] = [
      { x: first.x1, y: first.y1 },
      { x: first.x2, y: first.y2 },
    ];
    let guard = 0;
    while (guard < segments.length + 2) {
      guard += 1;
      const tail = pts[pts.length - 1];
      const head = pts[0];
      if (
        Math.abs(tail.x - head.x) < 0.2 &&
        Math.abs(tail.y - head.y) < 0.2
      ) {
        pts.pop();
        break;
      }
      const candidates = nextByStart.get(pointKey(tail.x, tail.y)) ?? [];
      const nextIndex = candidates.find((index) => unused[index]);
      if (nextIndex == null) break;
      unused[nextIndex] = false;
      const next = segments[nextIndex];
      pts.push({ x: next.x2, y: next.y2 });
    }
    if (pts.length < 3) continue;
    let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i += 1) {
      d += ` L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
    }
    d += " Z";
    loops.push(d);
  }
  return loops.join(" ");
}

/** Edges between aura hexes and the outside (not internal ring hex borders). */
export function policeAuraOuterBoundarySegments(
  auraHexes: AxialCoord[],
  settings: GameSettings,
): MapLineSegment[] {
  const inAura = new Set(auraHexes.map(axialKey));
  const segments: MapLineSegment[] = [];

  for (const coord of auraHexes) {
    const { x, y } = worldMapPresentationPixel(coord, settings);
    const r = worldMapHexTileRadius(coord);
    const verts = hexVertexPixels(x, y, r);

    for (let edge = 0; edge < 6; edge += 1) {
      const offset = AXIAL_NEIGHBOR_DIRS[edge];
      const neighborKey = axialKey({
        q: coord.q + offset.q,
        r: coord.r + offset.r,
      });
      if (inAura.has(neighborKey)) continue;

      const v0 = verts[edge];
      const v1 = verts[(edge + 1) % 6];
      segments.push({
        x1: v0.x,
        y1: v0.y,
        x2: v1.x,
        y2: v1.y,
      });
    }
  }

  return segments;
}