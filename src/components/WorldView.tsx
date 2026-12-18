import {
  useCallback,
  useEffect,
  useRef,
  useLayoutEffect,
  useMemo,
  useState,
  type CSSProperties,
  type Dispatch,
  type DragEvent as ReactDragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { GovProgramLiveCue } from "./GovProgramLiveCue";
import {
  majorHubAtCoord,
} from "../game/worldMapMajorHubs";
import {
  isAvailableCommercialLot,
  mapReferenceOfficeId,
  officeDisplayName,
  officeMapCoordForFocus,
  ownedOfficeIds,
  regionAtCoord,
  towerAtCoord,
  officeTowerMapSites,
  worldMapAxialToPixel,
  worldMapHexBounds,
  worldMapHexTileRadius,
} from "../game/mapWorld";
import { isBranchOfficeId } from "../game/branchSites";
import {
  clampMapPan,
  clampMapZoomRel,
  applyMapWheelZoom,
  contentPointAtViewportPixel,
  panForViewportAnchor,
  mapPanOverscrollRatio,
  clampMapZoomRelForPlayer,
  mapSvgPreserveAspectRatio,
  mapZoomRelForFullFit,
  findMapHexElement,
  focusViewportOnContentPoint,
  MAP_HQ_FOCUS_ZOOM_REL,
  MAP_ZOOM_REL_DEFAULT,
  MAP_ZOOM_REL_MAX,
  MAP_ZOOM_REL_MIN,
  MAP_ZOOM_REL_STEP,
  mapSvgAspectFit,
  measureMapViewport,
  viewBoxPointToContentPixel,
  viewBoxPointToContentPixelWithAspect,
  panToCenterContentPoint,
  panToCenterMapView,
  panToCenterViewportRect,
  type MapContentSize,
  worldMapCoordToContentPixel,
} from "../game/mapViewport";
import {
  readWorldMapViewportCache,
  writeWorldMapViewportCache,
} from "../game/worldMapViewportCache";
import {
  HEX_RADIUS,
  MAP_GOV,
  axialEquals,
  axialKey,
  generateHexagonMap,
  hexPolygonPoints,
} from "../game/hexLayout";
import {
  branchEstablishmentTravelProgress,
} from "../game/branchEstablishment";
import {
  hexPath,
  branchEstablishmentCoords,
  jobSiteCoords,
  jobSiteCoordsForEngagement,
  pointAlongPolyline,
} from "../game/mapTravel";
import {
  jobSiteCoordForPosting,
} from "../game/mapWorld";
import { jobDefinitionForPosting } from "../game/jobs";
import { majorHubCoord } from "../game/worldMapMajorHubs";
import {
  authoredPlayerHqSites,
  activePlayerId,
  hqCoordForState,
  officeAtForState,
  playerHqCoord as hqCoordForPlayer,
} from "../multiplayer/playerHq";
import type {
  AxialCoord,
  GameAction,
  GameSettings,
  GameState,
  JobEngagement,
  JobPosting,
  OfficeLocationId,
} from "../game/types";
import {
  govMapDrawerCoachActive,
  govMapJobEngageModalActive,
  govWorldMapHeaderTitle,
} from "../game/govProgram";
import { GovProgramMapFilterIntro } from "./GovProgramMapFilterIntro";
import { GovProgramMapJobTravelCoach } from "./GovProgramMapJobTravelCoach";
import { GovProgramMapNavCoach } from "./GovProgramMapNavCoach";
import {
  MapHexDrawer,
  MapIntelRecallContext,
  MapIntelReportContext,
  MapIntelTripContext,
  MapJobDispatchContext,
} from "./MapHexDrawer";
import { MapIntelTripDialog } from "./MapIntelTripDialog";
import {
  INTEL_REPORT_FOCUS_KEY,
  SECRETARY_WORK_TAB_KEY,
} from "./SecretaryBriefing";
import { MapWorldJobEngageDialog } from "./MapWorldJobEngageDialog";
import { ProgressionCatalogInfoDialog } from "./ProgressionCatalogInfoDialog";
import { MapJobFilterPanel } from "./MapJobFilterPanel";
import { MapWorldLandmarkFilterControl } from "./MapWorldLandmarkFilterControl";
import {
  DEFAULT_JOB_BOARD_FILTERS,
  filterAndSortJobPostings,
  openWorldPostings,
  sortJobPostingsByDistanceFromMainOffice,
  type JobBoardFilters,
} from "../game/jobBoard";
import { MapPlayerHq3DMarker } from "./MapPlayerHq3DMarker";
import {
  buildPlayerMapLandmarkHexSiteIndex,
  playerLandmarkArtInstanceAtCoord,
  resolvePlayerMapLandmarkArtInstances,
  resolveOfficeTowerLandmarkInstances,
} from "../game/mapLandmarkInstances";
import { MapLandmarkArtLayer } from "./MapLandmarkArtLayer";
import { MapBakedLandmarkOverlayLayer } from "./MapBakedLandmarkOverlayLayer";
import { resolvePlayerBuildingLandmarkInstances } from "../game/mapPlayerBuildingLandmarks";
import { playerWorldLandmarkArtVisible } from "../game/mapLandmarkPolicy";
import { WorldMapZ1ProceduralOverlay } from "./WorldMapZ1ProceduralOverlay";
import {
  METROPOLIS_CORE_GROUND_TEXTURE_SIZE,
  METROPOLIS_CORE_GROUND_TEXTURE_URL,
  metropolisCoreGroundPatternOrigin,
  metropolisCoreGroundPatternTransform,
} from "../game/mapMetropolisCoreGround";
import {
  METRO_FRINGE_GROUND_TEXTURE_SIZE,
  METRO_FRINGE_GROUND_TEXTURE_URL,
  metroFringeGroundPatternOrigin,
  metroFringeGroundPatternTransform,
} from "../game/mapMetroFringeGround";
import {
  COUNTY_GROUND_TEXTURE_SIZE,
  COUNTY_GROUND_TEXTURE_URL,
  countyGroundPatternOrigin,
  countyGroundPatternTransform,
} from "../game/mapCountyGround";
import {
  GREENBELT_GROUND_TEXTURE_SIZE,
  GREENBELT_GROUND_TEXTURE_URL,
  greenbeltGroundPatternOrigin,
  greenbeltGroundPatternTransform,
} from "../game/mapGreenbeltGround";
import { WorldMapDevToolbar } from "./WorldMapDevToolbar";
import {
  defaultMapDevMovableLandmarkKey,
  effectiveLandmarkCoord,
  landmarkKeyForCoord,
  nearestAxialFromViewBox,
  type MapDevLandmarkKey,
  worldMapCellsForSettings,
  worldMapPresentationPixel,
} from "../game/mapDevLayout";
import { isMapDevLandmarkKeyLocked } from "../game/mapLayoutLock";
import type { OnlineSession } from "../multiplayer/types";
import { isPoliceAuraTimerActive } from "../game/policePrecinct";
import { PolicePrecinctMapOverlay } from "./PolicePrecinctMapOverlay";

interface WorldViewProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  session?: OnlineSession;
}

type HexVariant =
  | "default"
  | "gov"
  | "hq"
  | "branch"
  | "tower"
  | "commercial"
  | "active"
  | "major-hub";

const PAN_DRAG_THRESHOLD = 3;
const PLAYER_HIT_RADIUS = HEX_RADIUS * 0.62;

function coordFromEventTarget(target: EventTarget | null): AxialCoord | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest("[data-map-q]");
  if (!el) return null;
  const q = Number(el.getAttribute("data-map-q"));
  const r = Number(el.getAttribute("data-map-r"));
  if (!Number.isFinite(q) || !Number.isFinite(r)) return null;
  return { q, r };
}

function hexVariant(
  coord: AxialCoord,
  state: GameState,
  session?: OnlineSession,
): HexVariant {
  const settings = state.settings;
  if (axialEquals(coord, MAP_GOV)) return "gov";
  const officeId = officeAtForState(coord, state, session);
  if (officeId === "hq") return "hq";
  if (officeId && isBranchOfficeId(officeId)) return "branch";
  if (towerAtCoord(coord, settings)) return "tower";
  if (isAvailableCommercialLot(coord, state)) return "commercial";
  if (majorHubAtCoord(coord, settings)) return "major-hub";
  if (state.jobEngagements.some((e) => e.phase === "working")) {
    const workingTower = state.jobEngagements.find(
      (e) => e.phase === "working",
    )?.towerId;
    if (workingTower && towerAtCoord(coord, settings) === workingTower) {
      return "active";
    }
  }
  return "default";
}

function regionClass(coord: AxialCoord, settings?: GameSettings): string {
  return `hex-region-${regionAtCoord(coord, settings)}`;
}

function travelProgress(
  engagement: { travelStartedAt: number | null; travelArrivesAt: number | null },
  now: number,
): number {
  const start = engagement.travelStartedAt;
  const end = engagement.travelArrivesAt;
  if (start == null || end == null || end <= start) return 1;
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}

function RunningIcon({ x, y }: { x: number; y: number }) {
  return (
    <g className="map-task-icon map-task-icon-running" transform={`translate(${x},${y})`}>
      <circle r={9} className="map-task-icon-disc" />
      <g transform="translate(0,1)">
        <circle cx={0} cy={-4.5} r={1.6} fill="currentColor" />
        <path
          d="M0 -2.5 L0 1 M0 -1 L-3 0.5 M0 -1 L3 -0.2 M0 1 L-2.5 5 M0 1 L2.8 4.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.35}
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

function WorkingIcon({ x, y }: { x: number; y: number }) {
  return (
    <g className="map-task-icon map-task-icon-working" transform={`translate(${x},${y})`}>
      <circle r={9} className="map-task-icon-disc" />
      <g transform="translate(0,0.5)">
        <circle cx={0} cy={-4} r={1.6} fill="currentColor" />
        <path
          d="M0 -2.2 L0 1.5 M0 -0.5 L-2.5 1 M0 -0.5 L2.5 1 M0 1.5 L-1.8 5 M0 1.5 L1.8 5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.35}
          strokeLinecap="round"
        />
        <path
          d="M3.2 -3.2 L5.2 -5.2 M4.8 -2.6 L5.6 -2.2"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.2}
          strokeLinecap="round"
        />
      </g>
    </g>
  );
}

export function WorldView({ state, dispatch, session }: WorldViewProps) {
  const savedViewport = readWorldMapViewportCache();
  const restoreViewport = savedViewport.hasSession;
  const cells = useMemo(
    () => worldMapCellsForSettings(state.settings),
    [state.settings],
  );
  const hexBounds = useMemo(() => worldMapHexBounds(cells), [cells]);
  const centerGovOnFirstLayoutRef = useRef(!restoreViewport);
  const [inspectedCoord, setInspectedCoord] = useState<AxialCoord | null>(
    restoreViewport ? savedViewport.inspectedCoord : null,
  );
  const [jobFilterOpen, setJobFilterOpen] = useState(
    restoreViewport ? savedViewport.jobFilterOpen : true,
  );
  const [jobFilterExpanded, setJobFilterExpanded] = useState(
    restoreViewport ? savedViewport.jobFilterExpanded : false,
  );
  const [mapInfoOpen, setMapInfoOpen] = useState(false);
  const [mapJobFilters, setMapJobFilters] = useState<JobBoardFilters>(
    () => ({ ...DEFAULT_JOB_BOARD_FILTERS }),
  );
  const [selectedMapPostingId, setSelectedMapPostingId] = useState<
    string | null
  >(null);
  const mapHexDrawerRef = useRef<HTMLElement | null>(null);
  const [mapDrawerReservePx, setMapDrawerReservePx] = useState(0);
  const [fitZoom, setFitZoom] = useState(1);
  const [mapZoomRel, setMapZoomRel] = useState(
    restoreViewport ? savedViewport.mapZoomRel : MAP_ZOOM_REL_DEFAULT,
  );
  const [mapContentSize, setMapContentSize] = useState<MapContentSize>({
    width: 1,
    height: 1,
  });
  const [mapPan, setMapPan] = useState(
    restoreViewport ? savedViewport.mapPan : { x: 0, y: 0 },
  );
  const [isPanning, setIsPanning] = useState(false);
  const [hqFlashSeq, setHqFlashSeq] = useState(0);
  const [hqFlashActive, setHqFlashActive] = useState(false);
  const mapViewportRef = useRef<HTMLDivElement>(null);
  const mapSvgRef = useRef<SVGSVGElement>(null);
  const mapStackRef = useRef<HTMLDivElement>(null);
  const mapContentSizeRef = useRef(mapContentSize);
  const mapZoomRelRef = useRef(mapZoomRel);
  const mapPanRef = useRef(mapPan);
  const fitZoomRef = useRef(fitZoom);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
    hitCoord: AxialCoord | null;
    hexMoveLandmarkKey: MapDevLandmarkKey | null;
  } | null>(null);
  const activePointersRef = useRef(
    new Map<number, { x: number; y: number }>(),
  );
  const pinchRef = useRef<{
    startDistance: number;
    startZoomRel: number;
    startPan: { x: number; y: number };
    midpointX: number;
    midpointY: number;
  } | null>(null);
  const [hexMoveHoverCoord, setHexMoveHoverCoord] = useState<AxialCoord | null>(
    null,
  );
  const now = Date.now();
  const isDev = state.settings.mapPresentation === "dev";
  const [playerMinZoomRel, setPlayerMinZoomRel] = useState(MAP_ZOOM_REL_MIN);

  const mapZoom = fitZoom * mapZoomRel;
  const panOverscroll = mapPanOverscrollRatio(false);
  const mapViewBounds = hexBounds;
  const metropolisGroundPatternOrigin = useMemo(
    () => metropolisCoreGroundPatternOrigin(state.settings),
    [state.settings],
  );
  const metropolisGroundPatternTransform = useMemo(
    () => metropolisCoreGroundPatternTransform(state.settings),
    [state.settings],
  );
  const fringeGroundPatternOrigin = useMemo(
    () => metroFringeGroundPatternOrigin(state.settings),
    [state.settings],
  );
  const fringeGroundPatternTransform = useMemo(
    () => metroFringeGroundPatternTransform(state.settings),
    [state.settings],
  );
  const countyPatternOrigin = useMemo(
    () => countyGroundPatternOrigin(state.settings),
    [state.settings],
  );
  const countyPatternTransform = useMemo(
    () => countyGroundPatternTransform(state.settings),
    [state.settings],
  );
  const greenbeltPatternOrigin = useMemo(
    () => greenbeltGroundPatternOrigin(state.settings),
    [state.settings],
  );
  const greenbeltPatternTransform = useMemo(
    () => greenbeltGroundPatternTransform(state.settings),
    [state.settings],
  );
  const mapDevHexEditActive = isDev && state.settings.mapDevHexEdit === true;
  const isDevRef = useRef(isDev);
  const dispatchRef = useRef(dispatch);
  const hexBoundsRef = useRef(hexBounds);
  const mapViewBoundsRef = useRef(mapViewBounds);

  useEffect(() => {
    hexBoundsRef.current = hexBounds;
    mapViewBoundsRef.current = mapViewBounds;
  }, [hexBounds, mapViewBounds]);

  function applyLandmarkMove(landmarkKey: MapDevLandmarkKey, dest: AxialCoord) {
    if (landmarkKey === "gov" || axialEquals(dest, MAP_GOV)) return;
    if (isMapDevLandmarkKeyLocked(landmarkKey)) return;
    dispatch({
      type: "UPDATE_SETTINGS",
      settings: {
        mapDevLandmarkCoords: {
          ...state.settings.mapDevLandmarkCoords,
          [landmarkKey]: dest,
        },
        mapDevHexEditLandmark: landmarkKey,
      },
    });
    setInspectedCoord(dest);
    setHexMoveHoverCoord(null);
  }

  function mapContentPointFromClient(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } | null {
    const svg = mapSvgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }

  const mapReferenceOffice = mapReferenceOfficeId(state);
  const mapFocusCoordValue = useMemo(
    () => officeMapCoordForFocus(cells, state, mapReferenceOffice, session),
    [cells, state, session, mapReferenceOffice],
  );
  const myHqCoord = useMemo(
    () => hqCoordForState(state, session),
    [state, session],
  );
  const authoredHqMarkers = useMemo(() => {
    const seen = new Set<string>();
    return authoredPlayerHqSites(state.settings).filter((site) => {
      const key = axialKey(site.coord);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [state.settings]);

  const authoredHqCoordKeys = useMemo(
    () => new Set(authoredHqMarkers.map((site) => axialKey(site.coord))),
    [authoredHqMarkers],
  );

  const officeTowerSites = useMemo(
    () => officeTowerMapSites(state.settings),
    [state.settings],
  );

  const officeTowerCoordKeys = useMemo(
    () => new Set(officeTowerSites.map((site) => axialKey(site.coord))),
    [officeTowerSites],
  );

  const playerLandmarkArtInstances = useMemo(
    () => (isDev ? [] : resolvePlayerMapLandmarkArtInstances(state.settings)),
    [isDev, state.settings],
  );

  const playerBuildingLandmarkInstances = useMemo(
    () =>
      isDev ? [] : resolvePlayerBuildingLandmarkInstances(state, session),
    [isDev, state, session],
  );

  const officeTowerLandmarkInstances = useMemo(
    () => (isDev ? [] : resolveOfficeTowerLandmarkInstances(state.settings)),
    [isDev, state.settings],
  );

  const mapOverlayLandmarkInstances = useMemo(() => {
    if (isDev || !playerWorldLandmarkArtVisible(state.settings)) {
      return [];
    }
    return [
      ...playerLandmarkArtInstances,
      ...officeTowerLandmarkInstances,
      ...playerBuildingLandmarkInstances,
    ];
  }, [
    isDev,
    state.settings,
    playerLandmarkArtInstances,
    officeTowerLandmarkInstances,
    playerBuildingLandmarkInstances,
  ]);
  const inspectedLandmarkInstance = useMemo(() => {
    if (!inspectedCoord || isDev) return null;
    return playerLandmarkArtInstanceAtCoord(
      playerLandmarkArtInstances,
      inspectedCoord,
    );
  }, [inspectedCoord, isDev, playerLandmarkArtInstances]);

  const playerLandmarkHexSites = useMemo(
    () => buildPlayerMapLandmarkHexSiteIndex(mapOverlayLandmarkInstances),
    [mapOverlayLandmarkInstances],
  );

  const mapSvgAspect = mapSvgAspectFit(mapZoomRel, playerMinZoomRel);

  function viewportSize(): { width: number; height: number } {
    const el = mapViewportRef.current;
    if (!el) return { width: 0, height: 0 };
    const rect = el.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }

  const measureFitZoom = useCallback(() => {
    requestAnimationFrame(() => {
      const viewport = mapViewportRef.current;
      if (!viewport) return;
      const vpW = viewport.clientWidth;
      const vpH = viewport.clientHeight;
      if (vpW < 8 || vpH < 8 || mapViewBoundsRef.current.width <= 0) return;

      const measured = measureMapViewport(vpW, vpH, mapViewBoundsRef.current);
      mapContentSizeRef.current = measured.content;
      setMapContentSize(measured.content);
      setFitZoom(measured.fitZoom);
      const showcaseRel = mapZoomRelForFullFit(
        measured.fitZoom,
        vpW,
        vpH,
        measured.content,
      );
      setPlayerMinZoomRel(showcaseRel);
      let zoomRel = mapZoomRelRef.current;
      let recenterShowcasePan = false;
      if (centerGovOnFirstLayoutRef.current) {
        zoomRel = showcaseRel;
        mapZoomRelRef.current = showcaseRel;
        setMapZoomRel(showcaseRel);
        recenterShowcasePan = true;
      } else if (zoomRel < showcaseRel) {
        zoomRel = showcaseRel;
        mapZoomRelRef.current = showcaseRel;
        setMapZoomRel(showcaseRel);
        recenterShowcasePan = true;
      }
      const zoom = measured.fitZoom * zoomRel;
      let nextPan = mapPanRef.current;
      const atShowcaseZoom =
        Math.abs(zoomRel - showcaseRel) < MAP_ZOOM_REL_STEP * 0.51;
      if (centerGovOnFirstLayoutRef.current) {
        nextPan = atShowcaseZoom
          ? panToCenterMapView(
              mapViewBoundsRef.current,
              measured.content,
              zoom,
            )
          : panToCenterContentPoint(
              viewBoxPointToContentPixel(
                worldMapAxialToPixel(MAP_GOV),
                mapViewBoundsRef.current,
                measured.content,
              ),
              measured.content,
              zoom,
            );
        centerGovOnFirstLayoutRef.current = false;
      } else if (recenterShowcasePan) {
        nextPan = panToCenterMapView(
          mapViewBoundsRef.current,
          measured.content,
          zoom,
        );
      }
      const clamped = clampMapPan(
        nextPan,
        zoom,
        vpW,
        vpH,
        measured.content,
        panOverscroll,
      );
      mapPanRef.current = clamped;
      setMapPan(clamped);
    });
  }, [
    mapViewBounds.height,
    mapViewBounds.minX,
    mapViewBounds.minY,
    mapViewBounds.width,
    panOverscroll,
  ]);

  function setPanClamped(
    next: { x: number; y: number },
    zoom = mapZoom,
    content: MapContentSize = mapContentSizeRef.current,
  ) {
    const { width, height } = viewportSize();
    setMapPan(
      clampMapPan(
        next,
        zoom,
        width,
        height,
        content,
        panOverscroll,
      ),
    );
  }

  useEffect(() => {
    const el = mapViewportRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = el.getBoundingClientRect();
      const content = mapContentSizeRef.current;
      if (content.width <= 1 || content.height <= 1) return;

      const next = applyMapWheelZoom({
        deltaY: event.deltaY,
        deltaMode: event.deltaMode,
        viewportX: event.clientX - rect.left,
        viewportY: event.clientY - rect.top,
        viewportW: rect.width,
        viewportH: rect.height,
        fitZoom: fitZoomRef.current,
        zoomRel: mapZoomRelRef.current,
        pan: mapPanRef.current,
        content,
        resolveAbsoluteZoom: (zRel) => fitZoomRef.current * zRel,
        panOverscrollRatio: 0,
      });
      const nextZoomRel = clampMapZoomRelForPlayer(
        next.zoomRel,
        fitZoomRef.current,
        rect.width,
        rect.height,
        content,
      );
      setMapZoomRel(nextZoomRel);
      setMapPan(next.pan);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  useEffect(() => {
    const viewport = mapViewportRef.current;
    if (!viewport) return;
    const ro = new ResizeObserver(() => measureFitZoom());
    ro.observe(viewport);
    measureFitZoom();
    return () => ro.disconnect();
  }, [measureFitZoom, isDev]);

  useEffect(() => {
    measureFitZoom();
  }, [measureFitZoom, mapViewBounds.width, mapViewBounds.height, cells.length]);

  useEffect(() => {
    mapContentSizeRef.current = mapContentSize;
  }, [mapContentSize]);

  useEffect(() => {
    mapZoomRelRef.current = mapZoomRel;
  }, [mapZoomRel]);

  useEffect(() => {
    mapPanRef.current = mapPan;
  }, [mapPan]);

  useEffect(() => {
    isDevRef.current = isDev;
    dispatchRef.current = dispatch;
  }, [isDev, dispatch]);

  useEffect(() => {
    fitZoomRef.current = fitZoom;
  }, [fitZoom]);

  useEffect(() => {
    writeWorldMapViewportCache({
      mapZoomRel,
      mapPan,
      inspectedCoord,
      jobFilterOpen,
      jobFilterExpanded,
    });
  }, [mapZoomRel, mapPan, inspectedCoord, jobFilterOpen, jobFilterExpanded]);

  useEffect(() => {
    if (!hqFlashActive) return;
    const timer = window.setTimeout(() => setHqFlashActive(false), 2200);
    return () => window.clearTimeout(timer);
  }, [hqFlashActive, hqFlashSeq]);

  useEffect(() => {
    if (mapContentSize.width <= 1 || mapContentSize.height <= 1) return;
    const { width, height } = viewportSize();
    if (width <= 0 || height <= 0) return;
    setMapPan((pan) =>
      clampMapPan(
        pan,
        mapZoom,
        width,
        height,
        mapContentSizeRef.current,
        panOverscroll,
      ),
    );
  }, [
    mapZoom,
    fitZoom,
    mapZoomRel,
    mapContentSize.width,
    mapContentSize.height,
    panOverscroll,
  ]);

  function resetMapView() {
    const { width, height } = viewportSize();
    const content = mapContentSizeRef.current;
    const showcaseRel = mapZoomRelForFullFit(
      fitZoomRef.current,
      width,
      height,
      content,
    );
    setMapZoomRel(showcaseRel);
    mapZoomRelRef.current = showcaseRel;
    const zoom = fitZoomRef.current * showcaseRel;
    setPanClamped(
      panToCenterMapView(mapViewBoundsRef.current, content, zoom),
      zoom,
      content,
    );
  }

  function focusOnMainOffice() {
    const viewport = mapViewportRef.current;
    if (!viewport || mapViewBounds.width <= 0) return;

    const vpW = viewport.clientWidth;
    const vpH = viewport.clientHeight;
    if (vpW <= 0 || vpH <= 0) return;

    const measured = measureMapViewport(vpW, vpH, mapViewBounds);
    const content = measured.content;
    if (content.width <= 1 || content.height <= 1) return;

    mapContentSizeRef.current = content;
    fitZoomRef.current = measured.fitZoom;
    mapZoomRelRef.current = MAP_HQ_FOCUS_ZOOM_REL;
    setMapContentSize(content);
    setFitZoom(measured.fitZoom);
    setMapZoomRel(MAP_HQ_FOCUS_ZOOM_REL);

    const focusCoord = officeMapCoordForFocus(
      cells,
      state,
      mapReferenceOfficeId(state),
      session,
    );

    const centerOnHqHex = () => {
      const vp = mapViewportRef.current;
      const svgEl = mapSvgRef.current;
      if (!vp) return;

      const vpRect = vp.getBoundingClientRect();
      const zoom = fitZoomRef.current * mapZoomRelRef.current;
      const hexEl = svgEl ? findMapHexElement(svgEl, focusCoord) : null;

      let nextPan = mapPanRef.current;
      if (hexEl) {
        nextPan = panToCenterViewportRect(
          vpRect,
          hexEl.getBoundingClientRect(),
          mapPanRef.current,
        );
      } else {
        const officePoint = worldMapCoordToContentPixel(
          focusCoord,
          mapViewBoundsRef.current,
          mapContentSizeRef.current,
          state.settings,
        );
        nextPan = focusViewportOnContentPoint(
          officePoint,
          mapContentSizeRef.current,
          vpRect.width,
          vpRect.height,
          fitZoomRef.current,
          MAP_HQ_FOCUS_ZOOM_REL,
        ).pan;
      }

      const clamped = clampMapPan(
        nextPan,
        zoom,
        vpRect.width,
        vpRect.height,
        mapContentSizeRef.current,
        0,
      );
      mapPanRef.current = clamped;
      setMapPan(clamped);
      setHqFlashActive(true);
      setHqFlashSeq((seq) => seq + 1);
    };

    requestAnimationFrame(() => requestAnimationFrame(centerOnHqHex));
  }

  const MAP_JOB_DISPATCH_ZOOM_REL = 1.2;

  function focusJobEngagementTravel(engagement: JobEngagement) {
    const viewport = mapViewportRef.current;
    if (!viewport || mapViewBoundsRef.current.width <= 0) return;
    const vpW = viewport.clientWidth;
    const vpH = viewport.clientHeight;
    if (vpW < 8 || vpH < 8) return;
    const measured = measureMapViewport(vpW, vpH, mapViewBoundsRef.current);
    mapContentSizeRef.current = measured.content;
    setMapContentSize(measured.content);
    fitZoomRef.current = measured.fitZoom;
    setFitZoom(measured.fitZoom);
    const { from, to } = jobSiteCoordsForEngagement(state, engagement);
    const bounds = mapViewBoundsRef.current;
    const content = measured.content;
    const fromPx = worldMapCoordToContentPixel(
      from,
      bounds,
      content,
      state.settings,
    );
    const toPx = worldMapCoordToContentPixel(to, bounds, content, state.settings);
    const mid = {
      x: (fromPx.x + toPx.x) / 2,
      y: (fromPx.y + toPx.y) / 2,
    };
    const spanPx = Math.hypot(toPx.x - fromPx.x, toPx.y - fromPx.y);
    const fit = measured.fitZoom;
    let zoomRel = MAP_JOB_DISPATCH_ZOOM_REL;
    if (spanPx > 0 && fit > 0) {
      const targetSpan = Math.min(vpW, vpH) * 0.62;
      zoomRel = Math.min(
        MAP_ZOOM_REL_MAX,
        Math.max(MAP_HQ_FOCUS_ZOOM_REL, targetSpan / (spanPx * fit)),
      );
    }
    mapZoomRelRef.current = zoomRel;
    setMapZoomRel(zoomRel);
    const zoom = fit * zoomRel;
    const pan = panToCenterContentPoint(mid, content, zoom);
    setPanClamped(pan, zoom);
  }

  const jobEngagementsLenRef = useRef(state.jobEngagements.length);

  useEffect(() => {
    if (state.view !== "world") {
      jobEngagementsLenRef.current = state.jobEngagements.length;
      return;
    }
    const prev = jobEngagementsLenRef.current;
    const count = state.jobEngagements.length;
    if (count > prev) {
      const engagement = state.jobEngagements[count - 1];
      setJobFilterOpen(false);
      setJobFilterExpanded(false);
      setSelectedMapPostingId(null);
      setInspectedCoord(null);
      if (engagement.phase === "outbound") {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => focusJobEngagementTravel(engagement));
        });
      }
    }
    jobEngagementsLenRef.current = count;
  }, [state.jobEngagements, state.view]);

  function closeDrawer() {
    setSelectedMapPostingId(null);
    setInspectedCoord(null);
    dispatch({ type: "SELECT_TOWER", towerId: null });
    dispatch({ type: "SELECT_COMMERCIAL_HEX", coord: null });
  }

  function inspectHex(coord: AxialCoord) {
    setSelectedMapPostingId(null);
    setInspectedCoord({ ...coord });

    const officeId = officeAtForState(coord, state, session);
    const towerId = towerAtCoord(coord, state.settings);

    if (officeId) {
      dispatch({ type: "SELECT_OFFICE", officeId });
      dispatch({ type: "SELECT_TOWER", towerId: null });
      dispatch({ type: "SELECT_COMMERCIAL_HEX", coord: null });
    } else if (towerId) {
      dispatch({ type: "SELECT_TOWER", towerId });
      dispatch({ type: "SELECT_COMMERCIAL_HEX", coord: null });
    } else if (isAvailableCommercialLot(coord, state)) {
      dispatch({ type: "SELECT_COMMERCIAL_HEX", coord: { ...coord } });
      dispatch({ type: "SELECT_TOWER", towerId: null });
    } else {
      dispatch({ type: "SELECT_TOWER", towerId: null });
      dispatch({ type: "SELECT_COMMERCIAL_HEX", coord: null });
    }
    dispatch({ type: "GOV_MAP_SITE_INSPECTED" });
  }

  function trackPointer(event: ReactPointerEvent<HTMLDivElement>) {
    activePointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }

  function tryStartPinch(viewportEl: HTMLDivElement) {
    if (activePointersRef.current.size !== 2) return;
    const pts = [...activePointersRef.current.values()];
    const rect = viewportEl.getBoundingClientRect();
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    panDragRef.current = null;
    pinchRef.current = {
      startDistance: Math.max(24, Math.hypot(dx, dy)),
      startZoomRel: mapZoomRelRef.current,
      startPan: { ...mapPanRef.current },
      midpointX: (pts[0].x + pts[1].x) / 2 - rect.left,
      midpointY: (pts[0].y + pts[1].y) / 2 - rect.top,
    };
  }

  function onMapPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    trackPointer(event);
    const viewportEl = event.currentTarget;
    if (activePointersRef.current.size >= 2) {
      event.preventDefault();
      tryStartPinch(viewportEl);
      return;
    }
    const hitCoord = coordFromEventTarget(event.target);
    const hexEditMove =
      mapDevHexEditActive &&
      (state.settings.mapDevHexEditMode ?? "move") === "move" &&
      !event.altKey;
    if (mapDevHexEditActive && !event.altKey && !hexEditMove) {
      event.preventDefault();
      panDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: mapPan.x,
        originY: mapPan.y,
        moved: false,
        hitCoord,
        hexMoveLandmarkKey: null,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      return;
    }
    if (hexEditMove) {
      event.preventDefault();
      const rawPicked =
        (hitCoord ? landmarkKeyForCoord(hitCoord, state.settings) : null) ??
        state.settings.mapDevHexEditLandmark ??
        defaultMapDevMovableLandmarkKey();
      const picked =
        rawPicked && !isMapDevLandmarkKeyLocked(rawPicked) ? rawPicked : null;
      panDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: mapPan.x,
        originY: mapPan.y,
        moved: false,
        hitCoord,
        hexMoveLandmarkKey:
          picked && picked !== "gov" ? picked : null,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
      return;
    }
    // Stop browser SVG/image drag ghosts (common when grabbing map corners).
    event.preventDefault();
    panDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: mapPan.x,
      originY: mapPan.y,
      moved: false,
      hitCoord,
      hexMoveLandmarkKey: null,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  }

  function onMapPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (activePointersRef.current.has(event.pointerId)) {
      trackPointer(event);
    }
    const pinch = pinchRef.current;
    if (pinch && activePointersRef.current.size >= 2) {
      event.preventDefault();
      const pts = [...activePointersRef.current.values()];
      const rect = event.currentTarget.getBoundingClientRect();
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.max(24, Math.hypot(dx, dy));
      const ratio = dist / pinch.startDistance;
      const content = mapContentSizeRef.current;
      if (content.width <= 1) return;
      const nextZoomRel = clampMapZoomRelForPlayer(
        pinch.startZoomRel * ratio,
        fitZoomRef.current,
        rect.width,
        rect.height,
        content,
      );
      const zoomBefore = fitZoomRef.current * pinch.startZoomRel;
      const zoomAfter = fitZoomRef.current * nextZoomRel;
      const anchor = contentPointAtViewportPixel(
        pinch.midpointX,
        pinch.midpointY,
        pinch.startPan,
        zoomBefore,
        content,
        rect.width,
        rect.height,
      );
      const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
      const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
      const pan = clampMapPan(
        panForViewportAnchor(
          anchor,
          midX,
          midY,
          zoomAfter,
          content,
          rect.width,
          rect.height,
        ),
        zoomAfter,
        rect.width,
        rect.height,
        content,
        0,
      );
      setMapZoomRel(nextZoomRel);
      setMapPan(pan);
      return;
    }

    const drag = panDragRef.current;
    if (
      mapDevHexEditActive &&
      drag &&
      drag.pointerId === event.pointerId &&
      (state.settings.mapDevHexEditMode ?? "move") === "move" &&
      drag.hexMoveLandmarkKey
    ) {
      const point = mapContentPointFromClient(event.clientX, event.clientY);
      if (point) {
        setHexMoveHoverCoord(nearestAxialFromViewBox(point));
      }
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.hypot(dx, dy) >= PAN_DRAG_THRESHOLD) {
        drag.moved = true;
      }
      return;
    }
    if (mapDevHexEditActive) return;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < PAN_DRAG_THRESHOLD) return;
    if (!drag.moved) {
      drag.moved = true;
      setIsPanning(true);
    }
    setPanClamped({ x: drag.originX + dx, y: drag.originY + dy });
  }

  function onMapPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    activePointersRef.current.delete(event.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const shouldInspect = !drag.moved && drag.hitCoord;
    const hitCoord = drag.hitCoord;
    panDragRef.current = null;
    setIsPanning(false);
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
    }
    if (mapDevHexEditActive) {
      const point = mapContentPointFromClient(event.clientX, event.clientY);
      const mode = state.settings.mapDevHexEditMode ?? "move";
      if (mode === "region" && point && !drag.moved) {
        const coord = hitCoord ?? nearestAxialFromViewBox(point);
        const key = axialKey(coord);
        const brush = state.settings.mapDevRegionBrush ?? "countryside";
        const overrides = { ...(state.settings.mapDevRegionOverrides ?? {}) };
        if (event.shiftKey) {
          delete overrides[key];
        } else {
          overrides[key] = brush;
        }
        dispatch({
          type: "UPDATE_SETTINGS",
          settings: {
            mapDevRegionOverrides:
              Object.keys(overrides).length > 0 ? overrides : undefined,
          },
        });
        setInspectedCoord(coord);
        setHexMoveHoverCoord(null);
        return;
      }
      if (mode === "create" && point && !drag.moved) {
        const coord = nearestAxialFromViewBox(point);
        const key = axialKey(coord);
        const base = generateHexagonMap();
        const already =
          base.some((c) => axialKey(c) === key) ||
          (state.settings.mapDevExtraHexes ?? []).some(
            (c) => axialKey(c) === key,
          );
        if (!already) {
          dispatch({
            type: "UPDATE_SETTINGS",
            settings: {
              mapDevExtraHexes: [
                ...(state.settings.mapDevExtraHexes ?? []),
                coord,
              ],
            },
          });
        }
        setInspectedCoord(coord);
        return;
      }
      if (mode === "move" && point) {
        const dest = hitCoord ?? nearestAxialFromViewBox(point);
        const rawLandmarkKey =
          drag.hexMoveLandmarkKey ??
          (hitCoord ? landmarkKeyForCoord(hitCoord, state.settings) : null) ??
          state.settings.mapDevHexEditLandmark ??
          defaultMapDevMovableLandmarkKey();
        const landmarkKey =
          rawLandmarkKey && !isMapDevLandmarkKeyLocked(rawLandmarkKey)
            ? rawLandmarkKey
            : null;
        if (landmarkKey) {
          applyLandmarkMove(landmarkKey, dest);
        }
      }
      setHexMoveHoverCoord(null);
      return;
    }
    if (shouldInspect && hitCoord) {
      inspectHex(hitCoord);
      return;
    }
    if (!drag.moved && !hitCoord && inspectedCoord !== null) {
      closeDrawer();
    }
  }

  function onMapDragStart(event: ReactDragEvent<HTMLDivElement>) {
    event.preventDefault();
  }

  const activeEngagements = state.jobEngagements.filter(
    (e) =>
      e.phase === "outbound" ||
      e.phase === "working" ||
      e.phase === "returning",
  );
  const branchEstablishmentTransits = useMemo(
    () =>
      state.branchEstablishmentTransits.filter(
        (t) => t.ownerPlayerId === activePlayerId(state),
      ),
    [state.branchEstablishmentTransits, state.onlineSession, state],
  );
  const workingSiteCoords = useMemo(() => {
    const seen = new Set<string>();
    const coords: AxialCoord[] = [];
    for (const engagement of activeEngagements) {
      if (engagement.phase !== "working") continue;
      const posting = state.jobPostings.find(
        (entry) => entry.id === engagement.postingId,
      );
      if (!posting) continue;
      const def = jobDefinitionForPosting(posting);
      const site = jobSiteCoordForPosting(posting, def, state.settings);
      const key = axialKey(site);
      if (seen.has(key)) continue;
      seen.add(key);
      coords.push(site);
    }
    return coords;
  }, [activeEngagements, state.jobPostings]);

  const playerLandmarkIconsVisible =
    !isDev && playerWorldLandmarkArtVisible(state.settings);

  const selectedJobSiteCoordKey = useMemo(() => {
    if (!selectedMapPostingId) return null;
    const posting = state.jobPostings.find((p) => p.id === selectedMapPostingId);
    if (!posting) return null;
    try {
      const def = jobDefinitionForPosting(posting);
      return axialKey(jobSiteCoordForPosting(posting, def, state.settings));
    } catch {
      return null;
    }
  }, [selectedMapPostingId, state.jobPostings, state.settings]);

  const playerMapHighlightedHexes = useMemo(() => {
    if (isDev) return [];
    const keys = new Set<string>();
    if (inspectedCoord) keys.add(axialKey(inspectedCoord));
    if (selectedJobSiteCoordKey) keys.add(selectedJobSiteCoordKey);
    if (keys.size === 0) return [];
    const highlighted: {
      coord: AxialCoord;
      x: number;
      y: number;
      r: number;
    }[] = [];
    for (const coord of cells) {
      const key = axialKey(coord);
      if (!keys.has(key)) continue;
      const { x, y } = worldMapPresentationPixel(coord, state.settings);
      highlighted.push({
        coord,
        x,
        y,
        r: worldMapHexTileRadius(coord),
      });
    }
    return highlighted;
  }, [cells, inspectedCoord, isDev, selectedJobSiteCoordKey, state.settings]);

  useLayoutEffect(() => {
    const el = mapHexDrawerRef.current;
    if (!inspectedCoord || !el) {
      setMapDrawerReservePx(0);
      return;
    }
    const measure = () => {
      setMapDrawerReservePx(el.getBoundingClientRect().height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [
    inspectedCoord,
    selectedMapPostingId,
    jobFilterOpen,
    jobFilterExpanded,
    mapJobFilters,
  ]);

  const mapStagePanelStyle = useMemo((): CSSProperties => {
    if (!inspectedCoord || mapDrawerReservePx <= 0) {
      return {};
    }
    return {
      "--map-drawer-reserve": `${Math.ceil(mapDrawerReservePx + 10)}px`,
    } as CSSProperties;
  }, [inspectedCoord, mapDrawerReservePx]);

  const mapCoachPostingId = state.govProgram?.growthMapCoachPostingId ?? null;
  const jobCoachPostingId = state.govProgram?.growthJobCoachPostingId ?? null;
  const mapFilterCoachPhase = state.govProgram?.growthMapCoach;
  const jobFilterCoachPhase =
    state.govProgram?.growthJobCoach === "pick_job"
      ? ("pick_job" as const)
      : null;
  const mapFilterCoachNeedsOpen =
    mapFilterCoachPhase === "filter_intro" ||
    mapFilterCoachPhase === "filter_tier" ||
    mapFilterCoachPhase === "pick_job" ||
    jobFilterCoachPhase === "pick_job" ||
    state.govProgram?.pendingModal === "map_filter_intro";

  useEffect(() => {
    const onFilterCoachStart =
      state.govProgram?.growthStepId === "growth_job" &&
      !state.govProgram.mapSiteInspected &&
      (state.govProgram.growthMapCoach === "filter_intro" ||
        state.govProgram.pendingModal === "map_filter_intro");
    if (onFilterCoachStart) {
      setMapJobFilters({ ...DEFAULT_JOB_BOARD_FILTERS });
      setJobFilterExpanded(false);
      mapFilterTierPrevRef.current = "all";
    }
  }, [
    state.govProgram?.growthStepId,
    state.govProgram?.growthMapCoach,
    state.govProgram?.pendingModal,
  ]);

  useEffect(() => {
    if (
      state.govProgram?.growthStepId !== "growth_job" ||
      state.govProgram.growthJobCoach !== "pick_job"
    ) {
      return;
    }
    setMapJobFilters((prev) => ({ ...prev, tier: 1 }));
    setJobFilterExpanded(false);
  }, [
    state.govProgram?.growthStepId,
    state.govProgram?.growthJobCoach,
  ]);

  useEffect(() => {
    if (state.govProgram?.growthMapCoach !== "filter_tier") return;
    mapFilterTierPrevRef.current = mapJobFilters.tier;
  }, [state.govProgram?.growthMapCoach]);

  useEffect(() => {
    if (!mapFilterCoachNeedsOpen) return;
    if (!jobFilterOpen) setJobFilterOpen(true);
  }, [
    mapFilterCoachNeedsOpen,
    mapFilterCoachPhase,
    jobFilterOpen,
    state.govProgram?.pendingModal,
  ]);

  useEffect(() => {
    const phase = state.govProgram?.growthMapCoach;
  const filterIntro =
      phase === "filter_intro" ||
      phase === "filter_tier" ||
      state.govProgram?.pendingModal === "map_filter_intro";
    if (!filterIntro || phase === "pick_job") return;
    if (inspectedCoord !== null) {
      closeDrawer();
    }
    if (selectedMapPostingId !== null) {
      setSelectedMapPostingId(null);
    }
  }, [
    state.govProgram?.growthMapCoach,
    state.govProgram?.pendingModal,
    inspectedCoord,
    selectedMapPostingId,
  ]);

  const mapFilterTierPrevRef = useRef<JobBoardFilters["tier"]>(
    mapJobFilters.tier,
  );

  useEffect(() => {
    const phase = state.govProgram?.growthMapCoach;
    if (phase !== "filter_tier") {
      mapFilterTierPrevRef.current = mapJobFilters.tier;
      return;
    }
    const prevTier = mapFilterTierPrevRef.current;
    mapFilterTierPrevRef.current = mapJobFilters.tier;
    if (mapJobFilters.tier !== 1 || prevTier === 1) return;
    const tier1Visible = sortJobPostingsByDistanceFromMainOffice(
      state,
      filterAndSortJobPostings(
        openWorldPostings(state),
        { ...mapJobFilters, tier: 1 },
        "expires_soon",
      ),
    );
    const firstT1 = tier1Visible.find((posting) => {
      try {
        return jobDefinitionForPosting(posting).tier === 1;
      } catch {
        return false;
      }
    });
    dispatch({
      type: "GOV_ADVANCE_MAP_COACH_TIER",
      postingId: firstT1?.id ?? null,
    });
  }, [mapJobFilters, state.govProgram?.growthMapCoach, state.jobPostings, dispatch]);

  function focusJobPosting(posting: JobPosting) {
    const def = jobDefinitionForPosting(posting);
    const coord = jobSiteCoordForPosting(posting, def, state.settings);
    setSelectedMapPostingId(posting.id);
    setInspectedCoord({ ...coord });
    if (state.govProgram?.growthMapCoach === "pick_job") {
      dispatch({ type: "GOV_MAP_JOB_FOCUSED", postingId: posting.id });
    }
    if (state.govProgram?.growthJobCoach === "pick_job") {
      dispatch({ type: "GOV_MAP_JOB_FOCUSED", postingId: posting.id });
    }
    const contentPx = viewBoxPointToContentPixelWithAspect(
      worldMapPresentationPixel(coord, state.settings),
      mapViewBounds,
      mapContentSize,
      mapSvgAspect,
    );
    const zoom = fitZoomRef.current * mapZoomRelRef.current;
    setPanClamped(
      panToCenterContentPoint(contentPx, mapContentSize, zoom),
      zoom,
    );
  }

  const peerMarkers = useMemo(() => {
    if (state.onlineSession?.playMode !== "online") return [];
    const selfId = state.onlineSession.accountId;
    return Object.values(state.companyPresence ?? {})
      .filter((presence) => presence.accountId !== selfId)
      .flatMap((presence) => {
        const items: { coord: AxialCoord; label: string; key: string }[] = [
          {
            coord: hqCoordForPlayer(presence.accountId, state.settings),
            label: `${presence.displayName} HQ`,
            key: `${presence.accountId}-hq`,
          },
        ];
        if (presence.branchSites?.length) {
          for (const [index, branch] of presence.branchSites.entries()) {
            items.push({
              coord: branch.coord,
              label: branch.name ?? `${presence.displayName} branch`,
              key: `${presence.accountId}-branch-${index}`,
            });
          }
        }
        return items;
      });
  }, [state.companyPresence, state.onlineSession]);

  const [mapDispatchPostingId, setMapDispatchPostingId] = useState<
    string | null
  >(null);
  const [intelPostingId, setIntelPostingId] = useState<string | null>(null);
  const recallIntelTrip = useCallback((tripId: string) => {
    dispatch({ type: "RECALL_INTEL_TRIP", tripId });
  }, [dispatch]);
  const openIntelReport = useCallback(
    (postingId: string) => {
      try {
        localStorage.setItem(SECRETARY_WORK_TAB_KEY, "reports");
        localStorage.setItem(INTEL_REPORT_FOCUS_KEY, postingId);
      } catch {
        /* ignore */
      }
      dispatch({ type: "SET_VIEW", view: "office" });
    },
    [dispatch],
  );

  const mapJobEngagePosting = useMemo(() => {
    if (!govMapJobEngageModalActive(state)) return null;
    const id = state.govProgram?.growthJobCoachPostingId;
    if (!id) return null;
    return state.jobPostings.find((p) => p.id === id) ?? null;
  }, [
    state,
    state.govProgram?.growthJobCoach,
    state.govProgram?.growthJobCoachPostingId,
    state.jobPostings,
  ]);

  const mapDispatchPosting = useMemo(() => {
    if (mapJobEngagePosting || !mapDispatchPostingId) return null;
    const posting = state.jobPostings.find((p) => p.id === mapDispatchPostingId);
    if (!posting || posting.status !== "open") return null;
    return posting;
  }, [mapJobEngagePosting, mapDispatchPostingId, state.jobPostings]);

  const engageDialogPosting = mapJobEngagePosting ?? mapDispatchPosting;
  const intelDialogPosting = useMemo(() => {
    if (!intelPostingId) return null;
    const posting = state.jobPostings.find((row) => row.id === intelPostingId);
    if (!posting || posting.status !== "open") return null;
    return posting;
  }, [intelPostingId, state.jobPostings]);

  return (
    <div
      className={`world-view map-presentation-${isDev ? "dev" : "player"}${
        mapDevHexEditActive ? " world-view-dev-hex-edit" : ""
      }${
        mapFilterCoachPhase === "filter_intro" ||
        mapFilterCoachPhase === "filter_tier" ||
        mapFilterCoachPhase === "pick_job" ||
        jobFilterCoachPhase === "pick_job"
          ? " world-view--map-filter-coach"
          : ""
      }${
        govMapDrawerCoachActive(state)
          ? " world-view--map-drawer-coach"
          : ""
      }${
        state.govProgram?.growthJobCoach === "map_send"
          ? " world-view--map-job-send-coach"
          : ""
      }${
        state.govProgram?.growthJobCoach === "map_travel"
          ? " world-view--map-travel-coach"
          : ""
      }`}
    >
      <div className="world-header">
        <GovProgramLiveCue state={state} dispatch={dispatch} screen="world" />
        <div className="world-header-top">
          <h2>{govWorldMapHeaderTitle(state)}</h2>
          <div
            className="world-map-controls world-map-controls-compact"
            role="group"
            aria-label="Map distance and developer tools"
          >
            <label className="world-map-main-office-field">
              <span className="sr-only">Distance from</span>
              <select
                className="world-map-main-office"
                value={mapReferenceOffice}
                aria-label="Distance from office"
                onChange={(e) => {
                  const officeId = e.target.value as OfficeLocationId;
                  dispatch({
                    type: "UPDATE_SETTINGS",
                    settings: {
                      mapReferenceOfficeId: officeId,
                      mapMainOffice: officeId === "hq" ? "hq" : "branch",
                    },
                  });
                }}
              >
                {ownedOfficeIds(state).map((officeId) => (
                  <option key={officeId} value={officeId}>
                    {officeDisplayName(state, officeId)}
                  </option>
                ))}
              </select>
            </label>
            {isDev ? (
              <WorldMapDevToolbar
                state={state}
                session={session}
                dispatch={dispatch}
              />
            ) : null}
          </div>
        </div>
      </div>

      <div className="world-map-stage" style={mapStagePanelStyle}>
        {state.govProgram?.growthJobCoach === "map_travel" ? (
          <div
            id="gov-coach-anchor-map-job-travel"
            className="map-job-travel-coach-anchor"
            aria-hidden
          />
        ) : null}
        {!isDev ? (
          <MapJobFilterPanel
            state={state}
            open={jobFilterOpen}
            onOpenChange={setJobFilterOpen}
            expanded={jobFilterExpanded}
            onExpandedChange={setJobFilterExpanded}
            filters={mapJobFilters}
            onFiltersChange={setMapJobFilters}
            onFocusPosting={focusJobPosting}
            selectedPostingId={selectedMapPostingId}
            coachPostingId={
              state.govProgram?.growthMapCoach === "pick_job"
                ? mapCoachPostingId
                : state.govProgram?.growthJobCoach === "pick_job"
                  ? jobCoachPostingId
                  : null
            }
          />
        ) : null}

        {state.govProgram?.pendingModal === "map_filter_intro" ? (
          <GovProgramMapFilterIntro dispatch={dispatch} />
        ) : null}
        {state.govProgram?.pendingModal === "growth_job_travel_coach" ? (
          <GovProgramMapJobTravelCoach state={state} dispatch={dispatch} />
        ) : null}
        {!isDev ? (
          <GovProgramMapNavCoach state={state} dispatch={dispatch} />
        ) : null}

        <div className="map-top-left-controls">
          <button
            type="button"
            className="map-hq-btn"
            aria-haspopup="dialog"
            onClick={() => setMapInfoOpen(true)}
          >
            Info
          </button>
        </div>

        <div className="map-top-right-controls">
          <button
            type="button"
            className="map-hq-btn"
            aria-label={`Center map on ${officeDisplayName(state, mapReferenceOffice)} at 100% zoom`}
            onClick={focusOnMainOffice}
          >
            Home
          </button>
          {!isDev ? (
            <MapWorldLandmarkFilterControl
              settings={state.settings}
              dispatch={dispatch}
            />
          ) : null}
        </div>

        <div className="map-zoom-controls" role="group" aria-label="Map zoom">
          <button
            type="button"
            className="map-zoom-btn"
            aria-label="Zoom out"
            disabled={mapZoomRel <= playerMinZoomRel}
            onClick={() =>
              setMapZoomRel((z) => {
                const next = clampMapZoomRel(z - MAP_ZOOM_REL_STEP);
                const { width, height } = viewportSize();
                return clampMapZoomRelForPlayer(
                  next,
                  fitZoom,
                  width,
                  height,
                  mapContentSize,
                );
              })
            }
          >
            −
          </button>
          <button
            type="button"
            className="map-zoom-btn map-zoom-reset"
            aria-label="Reset zoom and pan"
            onClick={resetMapView}
          >
            {Math.round(mapZoomRel * 100)}%
          </button>
          <button
            type="button"
            className="map-zoom-btn"
            aria-label="Zoom in"
            disabled={mapZoomRel >= MAP_ZOOM_REL_MAX}
            onClick={() => setMapZoomRel((z) => clampMapZoomRel(z + MAP_ZOOM_REL_STEP))}
          >
            +
          </button>
        </div>

        <div
          className={`hex-map map-zoom-viewport${isPanning ? " is-panning" : ""}`}
          ref={mapViewportRef}
          onPointerDown={onMapPointerDown}
          onPointerMove={onMapPointerMove}
          onPointerUp={onMapPointerUp}
          onPointerCancel={onMapPointerUp}
          onDragStart={onMapDragStart}
        >
          <div className="map-zoom-scaler" draggable={false}>
            <div
              className="map-zoom-pan-layer"
              style={{
                transform: `translate3d(${mapPan.x}px, ${mapPan.y}px, 0)`,
              }}
            >
              <div
                ref={mapStackRef}
                className="map-zoom-map-stack"
                style={{
                  width: mapContentSize.width,
                  height: mapContentSize.height,
                }}
              >
              <div
                className="map-zoom-scale-layer map-zoom-scale-layer-tilt"
                style={{
                  transform: `scale(${mapZoom})`,
                  width: mapContentSize.width,
                  height: mapContentSize.height,
                }}
              >
            <svg
              ref={mapSvgRef}
              className={[
                "map-hex-map-base",
                !isDev ? "map-metropolis-ground-ready" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              viewBox={`${mapViewBounds.minX} ${mapViewBounds.minY} ${mapViewBounds.width} ${mapViewBounds.height}`}
              width="100%"
              height="100%"
              preserveAspectRatio={mapSvgPreserveAspectRatio(
                mapZoomRel,
                playerMinZoomRel,
              )}
              shapeRendering="geometricPrecision"
              role="img"
              aria-label="World map"
            >
              <rect
                x={mapViewBounds.minX}
                y={mapViewBounds.minY}
                width={mapViewBounds.width}
                height={mapViewBounds.height}
                className="map-hex-undercoat"
                pointerEvents="none"
              />

              {!isDev ? (
                <defs>
                  <pattern
                    id="map-metropolis-core-ground"
                    patternUnits="userSpaceOnUse"
                    patternContentUnits="userSpaceOnUse"
                    patternTransform={metropolisGroundPatternTransform}
                    x={metropolisGroundPatternOrigin.x}
                    y={metropolisGroundPatternOrigin.y}
                    width={METROPOLIS_CORE_GROUND_TEXTURE_SIZE}
                    height={METROPOLIS_CORE_GROUND_TEXTURE_SIZE}
                  >
                    <image
                      href={METROPOLIS_CORE_GROUND_TEXTURE_URL}
                      width={METROPOLIS_CORE_GROUND_TEXTURE_SIZE}
                      height={METROPOLIS_CORE_GROUND_TEXTURE_SIZE}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </pattern>
                  <pattern
                    id="map-metro-fringe-ground"
                    patternUnits="userSpaceOnUse"
                    patternContentUnits="userSpaceOnUse"
                    patternTransform={fringeGroundPatternTransform}
                    x={fringeGroundPatternOrigin.x}
                    y={fringeGroundPatternOrigin.y}
                    width={METRO_FRINGE_GROUND_TEXTURE_SIZE}
                    height={METRO_FRINGE_GROUND_TEXTURE_SIZE}
                  >
                    <image
                      href={METRO_FRINGE_GROUND_TEXTURE_URL}
                      width={METRO_FRINGE_GROUND_TEXTURE_SIZE}
                      height={METRO_FRINGE_GROUND_TEXTURE_SIZE}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </pattern>
                  <pattern
                    id="map-county-ground"
                    patternUnits="userSpaceOnUse"
                    patternContentUnits="userSpaceOnUse"
                    patternTransform={countyPatternTransform}
                    x={countyPatternOrigin.x}
                    y={countyPatternOrigin.y}
                    width={COUNTY_GROUND_TEXTURE_SIZE}
                    height={COUNTY_GROUND_TEXTURE_SIZE}
                  >
                    <image
                      href={COUNTY_GROUND_TEXTURE_URL}
                      width={COUNTY_GROUND_TEXTURE_SIZE}
                      height={COUNTY_GROUND_TEXTURE_SIZE}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </pattern>
                  <pattern
                    id="map-greenbelt-ground"
                    patternUnits="userSpaceOnUse"
                    patternContentUnits="userSpaceOnUse"
                    patternTransform={greenbeltPatternTransform}
                    x={greenbeltPatternOrigin.x}
                    y={greenbeltPatternOrigin.y}
                    width={GREENBELT_GROUND_TEXTURE_SIZE}
                    height={GREENBELT_GROUND_TEXTURE_SIZE}
                  >
                    <image
                      href={GREENBELT_GROUND_TEXTURE_URL}
                      width={GREENBELT_GROUND_TEXTURE_SIZE}
                      height={GREENBELT_GROUND_TEXTURE_SIZE}
                      preserveAspectRatio="xMidYMid slice"
                    />
                  </pattern>
                </defs>
              ) : null}

              {!isDev ? (
                <WorldMapZ1ProceduralOverlay
                  bounds={mapViewBounds}
                  settings={state.settings}
                />
              ) : null}

              {cells.map((coord) => {
                const { x, y } = worldMapPresentationPixel(
                  coord,
                  state.settings,
                );
                const variant = hexVariant(coord, state, session);
                const isAuthoredHqHex = authoredHqCoordKeys.has(axialKey(coord));
                const isAuthoredOfficeTowerHex = officeTowerCoordKeys.has(
                  axialKey(coord),
                );
                const landmarkHexSite = playerLandmarkHexSites.get(axialKey(coord));
                const hasLandmarkArtHex = !isDev && landmarkHexSite != null;
                const displayVariant =
                  playerLandmarkIconsVisible &&
                  isAuthoredHqHex &&
                  (variant === "hq" || variant === "branch")
                    ? "default"
                    : playerLandmarkIconsVisible &&
                        isAuthoredOfficeTowerHex &&
                        variant === "tower"
                      ? "default"
                      : hasLandmarkArtHex
                        ? "default"
                        : variant;
                const isDefault = displayVariant === "default";
                const officeId = officeAtForState(coord, state, session);
                const isInspected =
                  inspectedCoord !== null && axialEquals(coord, inspectedCoord);
                const isMapHexHighlighted =
                  !isDev &&
                  (isInspected ||
                    (selectedJobSiteCoordKey !== null &&
                      axialKey(coord) === selectedJobSiteCoordKey));
                const isExtraHex =
                  mapDevHexEditActive &&
                  (state.settings.mapDevExtraHexes ?? []).some((c) =>
                    axialEquals(c, coord),
                  );
                const devMoveLandmark = state.settings.mapDevHexEditLandmark;
                const devMoveSourceCoord =
                  mapDevHexEditActive &&
                  devMoveLandmark &&
                  devMoveLandmark !== "gov"
                    ? effectiveLandmarkCoord(devMoveLandmark, state.settings)
                    : null;
                const isHexMoveSource =
                  devMoveSourceCoord != null &&
                  axialEquals(coord, devMoveSourceCoord);
                const isHexMoveTarget =
                  hexMoveHoverCoord !== null &&
                  axialEquals(coord, hexMoveHoverCoord);
                const isPlayerMainOffice =
                  officeId != null &&
                  officeId === mapReferenceOffice &&
                  axialEquals(coord, mapFocusCoordValue);
                const hqFlashing = isPlayerMainOffice && hqFlashActive;
                const hexTileR = worldMapHexTileRadius(coord);

                return (
                  <g
                    key={axialKey(coord)}
                    className="hex-cell"
                  >
                    <polygon
                      points={hexPolygonPoints(x, y, hexTileR)}
                      data-map-q={coord.q}
                      data-map-r={coord.r}
                      className={[
                        "hex-tile",
                          isDefault ? regionClass(coord, state.settings) : "",
                        `hex-tile-${displayVariant}`,
                        officeId ? "hex-tile-office" : "",
                        isInspected ? "hex-tile-inspected" : "",
                        isMapHexHighlighted ? "hex-tile-map-selected" : "",
                        isExtraHex ? "hex-tile-dev-extra" : "",
                        isHexMoveSource ? "hex-tile-dev-move-source" : "",
                        isHexMoveTarget ? "hex-tile-dev-move-target" : "",
                        hqFlashing ? "hex-tile-hq-flash" : "",
                        !isDev && landmarkHexSite?.siteKind === "major-hub"
                          ? "hex-tile-major-hub-site"
                          : "",
                        !isDev && landmarkHexSite?.siteKind === "gov"
                          ? "hex-tile-gov-site"
                          : "",
                        !isDev && landmarkHexSite?.siteKind === "commercial-lot"
                          ? "hex-tile-landmark-site hex-tile-commercial-lot-site"
                          : "",
                        !isDev &&
                        landmarkHexSite?.siteKind === "unique"
                          ? "hex-tile-landmark-site"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      style={{ cursor: "pointer" }}
                    />
                    {hqFlashing ? (
                      <circle
                        key={`hq-flash-${hqFlashSeq}`}
                        cx={x}
                        cy={y}
                        r={hexTileR * 0.92}
                        className="map-hq-focus-ring"
                        pointerEvents="none"
                      />
                    ) : null}
                  </g>
                );
              })}

              {!isDev ||
              state.settings.mapDevPreviewPoliceAura ||
              isPoliceAuraTimerActive(state, now) ? (
                <PolicePrecinctMapOverlay state={state} now={now} />
              ) : null}

              {!isDev ? null : (
                <MapLandmarkArtLayer
                  settings={state.settings}
                  instances={playerLandmarkArtInstances}
                />
              )}

              {isDev
                ? authoredHqMarkers.map((site) => {
                    const { x, y } = worldMapPresentationPixel(
                      site.coord,
                      state.settings,
                    );
                    const isMyHq = axialEquals(site.coord, myHqCoord);
                    return (
                      <MapPlayerHq3DMarker
                        key={`hq-3d-${site.id}`}
                        x={x}
                        y={y}
                        zoomRel={mapZoomRel}
                        variant={site.id}
                        flashing={hqFlashActive && isMyHq}
                      />
                    );
                  })
                : null}

              {peerMarkers.map((marker) => {
                const { x, y } = worldMapPresentationPixel(
                  marker.coord,
                  state.settings,
                );
                return (
                  <g key={marker.key} className="map-peer-marker">
                    <circle
                      cx={x}
                      cy={y}
                      r={PLAYER_HIT_RADIUS * 0.82}
                      className="map-peer-node"
                    />
                  </g>
                );
              })}

              <g className="map-task-layer" pointerEvents="none">
                {activeEngagements.map((engagement) => {
                  const { from, to } = jobSiteCoordsForEngagement(
                    state,
                    engagement,
                  );
                  const origin = engagement.phase === "returning" ? to : from;
                  const dest = engagement.phase === "returning" ? from : to;
                  const pathCoords = isDev
                    ? hexPath(origin, dest)
                    : [origin, dest];
                  const pixels = pathCoords.map((c) =>
                    worldMapPresentationPixel(c, state.settings),
                  );
                  const pointsAttr = pixels
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ");
                  const isTraveling =
                    engagement.phase === "outbound" ||
                    engagement.phase === "returning";
                  const pos = isTraveling
                    ? pointAlongPolyline(
                        pixels,
                        travelProgress(engagement, now),
                      )
                    : null;
                  return (
                    <g key={engagement.id}>
                      <polyline
                        points={pointsAttr}
                        className="map-travel-path map-travel-path-halo"
                        fill="none"
                      />
                      <polyline
                        points={pointsAttr}
                        className={`map-travel-path${
                          isDev
                            ? " map-travel-path-hex"
                            : " map-travel-path-straight"
                        } map-travel-path-${engagement.phase}`}
                        fill="none"
                      />
                      {pos ? <RunningIcon x={pos.x} y={pos.y} /> : null}
                    </g>
                  );
                })}
                {(state.intelTrips ?? []).map((trip) => {
                  const posting = state.jobPostings.find(
                    (entry) => entry.id === trip.postingId,
                  );
                  let target: AxialCoord | null = null;
                  if (posting) {
                    try {
                      const def = jobDefinitionForPosting(posting);
                      target = jobSiteCoordForPosting(posting, def, state.settings);
                    } catch {
                      target = null;
                    }
                  }
                  if (!target && trip.anchorHubId) {
                    try {
                      target = majorHubCoord(trip.anchorHubId, state.settings);
                    } catch {
                      target = null;
                    }
                  }
                  if (!target) return null;
                  const leg = jobSiteCoords(state, trip.officeId, target);
                  const origin = trip.phase === "returning" ? leg.to : leg.from;
                  const dest = trip.phase === "returning" ? leg.from : leg.to;
                  const pathCoords = isDev ? hexPath(origin, dest) : [origin, dest];
                  const pixels = pathCoords.map((c) =>
                    worldMapPresentationPixel(c, state.settings),
                  );
                  const pointsAttr = pixels.map((p) => `${p.x},${p.y}`).join(" ");
                  const pos = pointAlongPolyline(pixels, travelProgress(trip, now));
                  return (
                    <g key={trip.id}>
                      <polyline
                        points={pointsAttr}
                        className="map-travel-path map-travel-path-halo"
                        fill="none"
                      />
                      <polyline
                        points={pointsAttr}
                        className={`map-travel-path${
                          isDev
                            ? " map-travel-path-hex"
                            : " map-travel-path-straight"
                        } map-travel-path-${trip.phase}`}
                        fill="none"
                      />
                      {pos ? <RunningIcon x={pos.x} y={pos.y} /> : null}
                    </g>
                  );
                })}
                {branchEstablishmentTransits.map((transit) => {
                  const { from, to } = branchEstablishmentCoords(state, transit);
                  const phase = transit.phase ?? "outbound";
                  const pathCoords = isDev
                    ? hexPath(from, to)
                    : [from, to];
                  const pixels = pathCoords.map((c) =>
                    worldMapPresentationPixel(c, state.settings),
                  );
                  const pointsAttr = pixels
                    .map((p) => `${p.x},${p.y}`)
                    .join(" ");
                  const pos = pointAlongPolyline(
                    pixels,
                    branchEstablishmentTravelProgress(transit, now),
                  );
                  return (
                    <g key={transit.id}>
                      <polyline
                        points={pointsAttr}
                        className="map-travel-path map-travel-path-halo"
                        fill="none"
                      />
                      <polyline
                        points={pointsAttr}
                        className={`map-travel-path${
                          isDev
                            ? " map-travel-path-hex"
                            : " map-travel-path-straight"
                        } map-travel-path-${phase} map-travel-path-branch-establish`}
                        fill="none"
                      />
                      <RunningIcon x={pos.x} y={pos.y} />
                    </g>
                  );
                })}
                {workingSiteCoords.map((siteCoord) => {
                  const key = axialKey(siteCoord);
                  const { x, y } = worldMapPresentationPixel(
                    siteCoord,
                    state.settings,
                  );
                  return (
                    <g key={key}>
                      <WorkingIcon x={x} y={y - 14} />
                    </g>
                  );
                })}
              </g>
            </svg>
            {!isDev ? (
              <div
                className="map-hq-towers-layer-untilted map-landmark-overlay-layer"
                aria-hidden
              >
                <MapBakedLandmarkOverlayLayer
                  settings={state.settings}
                  mapViewBounds={mapViewBounds}
                  mapContentSize={mapContentSize}
                  mapSvgAspect={mapSvgAspect}
                  mapContentScale={mapZoom}
                  instances={mapOverlayLandmarkInstances}
                />
                {playerMapHighlightedHexes.length > 0 ? (
                  <svg
                    className="map-hex-selection-overlay"
                    viewBox={`${mapViewBounds.minX} ${mapViewBounds.minY} ${mapViewBounds.width} ${mapViewBounds.height}`}
                    width="100%"
                    height="100%"
                    preserveAspectRatio={mapSvgPreserveAspectRatio(
                      mapZoomRel,
                      playerMinZoomRel,
                    )}
                    aria-hidden
                  >
                    {playerMapHighlightedHexes.map(({ coord, x, y, r }) => (
                      <polygon
                        key={`sel-${axialKey(coord)}`}
                        points={hexPolygonPoints(x, y, r)}
                        className="map-hex-selection-ring"
                        fill="none"
                        stroke="#f7f3ec"
                        strokeWidth={0.5}
                        strokeDasharray="2 2"
                        vectorEffect="nonScalingStroke"
                        pointerEvents="none"
                      />
                    ))}
                  </svg>
                ) : null}
              </div>
            ) : null}
              </div>
            </div>
          </div>
        </div>
        </div>

        <MapJobDispatchContext.Provider value={setMapDispatchPostingId}>
          <MapIntelTripContext.Provider value={setIntelPostingId}>
          <MapIntelRecallContext.Provider value={recallIntelTrip}>
          <MapIntelReportContext.Provider value={openIntelReport}>
          {inspectedCoord && (
            <MapHexDrawer
              ref={mapHexDrawerRef}
              state={state}
              dispatch={dispatch}
              coord={inspectedCoord}
              side="right"
              onClose={closeDrawer}
              highlightPostingId={selectedMapPostingId}
              landmarkInstance={inspectedLandmarkInstance}
            />
          )}
          </MapIntelReportContext.Provider>
          </MapIntelRecallContext.Provider>
          </MapIntelTripContext.Provider>
        </MapJobDispatchContext.Provider>
      </div>
      {mapInfoOpen ? (
        <ProgressionCatalogInfoDialog
          kind="worldMap"
          onClose={() => setMapInfoOpen(false)}
        />
      ) : null}
      {engageDialogPosting ? (
        <MapWorldJobEngageDialog
          state={state}
          dispatch={dispatch}
          posting={engageDialogPosting}
          onClose={() => {
            if (mapJobEngagePosting) {
              dispatch({ type: "GOV_CANCEL_MAP_JOB_ENGAGE" });
            }
            setMapDispatchPostingId(null);
          }}
          onEngaged={() => setMapDispatchPostingId(null)}
        />
      ) : null}
      {intelDialogPosting ? (
        <MapIntelTripDialog
          state={state}
          dispatch={dispatch}
          posting={intelDialogPosting}
          onClose={() => setIntelPostingId(null)}
        />
      ) : null}
    </div>
  );
}
