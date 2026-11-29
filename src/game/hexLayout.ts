/** Pointy-top hex layout (Civilization-style tessellation). */

import type { AxialCoord } from "./types";

/** Hex circumradius in px — roomier than the original 26 for player city map. */
export const HEX_RADIUS = 42;

/** Axial hexagon patch radius (map extent from Gov). */
export const MAP_RADIUS = 18;

export type { AxialCoord } from "./types";

export const MAP_GOV: AxialCoord = { q: 0, r: 0 };
/**
 * Starting HQ in the countryside rim (future company starts land here too).
 * Slightly off-axis so the map spine isn't a straight column.
 */
export const MAP_HQ: AxialCoord = { q: -6, r: 5 };
/** Legacy fallback branch tile (live branches use branchCoord). */
export const MAP_BRANCH: AxialCoord = { q: -1, r: -3 };

export function axialKey({ q, r }: AxialCoord): string {
  return `${q},${r}`;
}

export function axialToPixel(
  q: number,
  r: number,
  size: number = HEX_RADIUS,
): { x: number; y: number } {
  const x = size * Math.sqrt(3) * (q + r / 2);
  const y = size * 1.5 * r;
  return { x, y };
}

export function hexPolygonPoints(
  cx: number,
  cy: number,
  size: number = HEX_RADIUS,
): string {
  return hexVertexPixels(cx, cy, size)
    .map((p) => `${p.x},${p.y}`)
    .join(" ");
}

/** Pointy-top hex vertices — edge i is between vertex i and (i + 1) % 6. */
export function hexVertexPixels(
  cx: number,
  cy: number,
  size: number = HEX_RADIUS,
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    pts.push({
      x: cx + size * Math.cos(angle),
      y: cy + size * Math.sin(angle),
    });
  }
  return pts;
}

/**
 * Neighbor across pointy-top edge i (vertices i → i+1).
 * Edge 0 faces east (midpoint angle 0°).
 */
export const AXIAL_NEIGHBOR_DIRS: AxialCoord[] = [
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  { q: 0, r: -1 },
  { q: 1, r: -1 },
];

export function generateHexagonMap(radius: number = MAP_RADIUS): AxialCoord[] {
  const cells: AxialCoord[] = [];
  for (let q = -radius; q <= radius; q += 1) {
    for (let r = -radius; r <= radius; r += 1) {
      const s = -q - r;
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <= radius) {
        cells.push({ q, r });
      }
    }
  }
  return cells;
}

/** True when coord is rendered on the world hex patch (cube distance from origin). */
export function isCoordOnMapGrid(
  coord: AxialCoord,
  radius: number = MAP_RADIUS,
): boolean {
  const s = -coord.q - coord.r;
  return (
    Math.max(Math.abs(coord.q), Math.abs(coord.r), Math.abs(s)) <= radius
  );
}

export function hexBounds(cells: AxialCoord[], size: number = HEX_RADIUS) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const { q, r } of cells) {
    const { x, y } = axialToPixel(q, r, size);
    minX = Math.min(minX, x - size);
    minY = Math.min(minY, y - size);
    maxX = Math.max(maxX, x + size);
    maxY = Math.max(maxY, y + size);
  }

  const pad = 6;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: maxX - minX + pad * 2,
    height: maxY - minY + pad * 2,
  };
}

export function axialEquals(a: AxialCoord, b: AxialCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

/** @deprecated use branchSiteCoordForOffice — HQ-only fallback map */
export const OFFICE_COORDS = {
  hq: MAP_HQ,
} as const satisfies Record<"hq", AxialCoord>;

/** Cube / axial hex steps between two tiles. */
export function axialDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}
