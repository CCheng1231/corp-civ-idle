import {
  SAVE_KEY,
  createInitialState,
  emptyStructureLevels,
  emptyStructureQueues,
  emptyResearchQueues,
  recruitBatchCost,
  emptyUnitRoster,
  emptyContractorsByLocation,
  migrateLegacyCategoryRoster,
  isLegacyCategoryRoster,
  recomputeDerivedStats,
  computeNetWorth,
  computeLocationStats,
  WIN_NET_WORTH,
  staffAtLocation,
  clampUiScale,
} from "./constants";
import { DEFAULT_TIER1_UNIT, UNIT_IDS } from "./recruitmentData";
import { finalizeLoadedState, finalizeOnlineSyncState } from "./engine";
import { DEFAULT_CHIEF_OF_STAFF_ID, SECRETARY_IDS } from "./secretaryData";
import {
  normalizeChiefAgainstUnlocks,
  normalizeSecretaryProgressMap,
  normalizeSecretaryRecruitment,
  normalizeSecretaryUnlocks,
  syncLegacyGovUnlocks,
} from "./secretaryProgress";
import { normalizeSecretaryPostedOffice } from "./secretaryPosting";
import { normalizeSecretarySkins } from "./secretarySkins";
import { checkSecretaryRecruitmentMilestones } from "./secretaryRecruitment";
import {
  govFailsafeInterruptedGrowthCoach,
  lifetimeRecruitsFromRoster,
  normalizeGovProgram,
} from "./govProgram";
import { trimSecretaryJobReports } from "./logbook";
import { applyOnlineDevRestrictions } from "../multiplayer/playerHq";
import { structureUpgradeCostForTargetLevel } from "./structureBalance";
import { mergeMissingJobPostings } from "./jobs";
import { migrateIntelFields } from "./intelTrip";
import { isLegacyStaticDefinitionId } from "./jobSites";
import { seedProceduralJobWorld } from "./jobSlots";
import {
  migrateStructureId,
  migrateStructureLevelsMap,
} from "./structureIdMigration";
import { isCoordOnMapGrid, MAP_BRANCH } from "./hexLayout";
import {
  commercialSiteAt,
  defaultBranchSiteName,
  siteRateBonusesForState,
} from "./mapWorld";
import {
  branchOfficeIdForSite,
  branchSiteCoord,
  branchSiteForOfficeId,
  hasBranchOffices,
  isBranchOfficeId,
  isEstablishedBranchSiteOnMap,
} from "./branchSites";
import {
  migrateLegacyResources,
  hqStartStructureLevels,
  branchStartStructureLevels,
} from "./phaseA";
import type {
  AxialCoord,
  GameState,
  StructureId,
  EstablishedBranchSite,
  OfficeLocationId,
  ContractorRoster,
  ContractorsByLocation,
  MainView,
  ResearchId,
  HomePanel,
  HomeHubResume,
  SecretaryPanel,
  SecretaryHubResume,
  UnitId,
  UnitRoster,
  ContractorCategoryId,
  JobEngagement,
} from "./types";
import type { OnlineSession } from "../multiplayer/types";
import {
  offlineSaveKey,
  onlineCacheKey,
  deserializePrivateState,
  serializePrivateState,
} from "../multiplayer/companySave";
import type { PlayerId } from "../multiplayer/types";
import {
  localSaveBackupExists,
  quarantineFailedLoad,
  readRotatingBackup,
  rotateLocalBackup,
  writeProtectedLocalSaveBlob,
} from "./saveIntegrity";
import { MAP_Z1_LAYER_DEFAULTS, type MapZ1FilterGroup } from "./worldMapLayout";
import {
  resolveZ1RasterAlignment,
  resolveZ1RasterAlignmentForBake,
} from "./worldMapZ1Align";
import {
  applyDevMapZ1AlignToGameState,
  applyDevMapZ1AlignToSettings,
  syncDevMapZ1AlignFromSettings,
} from "./worldMapZ1AlignDevStore";
import {
  applyWorldMapDevLayoutToGameState,
  applyWorldMapDevLayoutToSettings,
  syncWorldMapDevLayoutFromSettings,
  type WorldMapDevLayoutStore,
} from "./worldMapDevLayoutStore";
import {
  applySharedWorldLayoutToGameState,
  latestSharedWorldMapLayout,
  sanitizeOnlinePrivateMapClientSettings,
  stripSharedWorldMapSettings,
} from "../multiplayer/sharedWorldMap";
import { parseMapZ1MajorHubMarkers } from "./worldMapZ1Markers";
import type { GameSettings, MapRegion } from "./types";

function parseMapZ1LayerFilters(
  raw: unknown,
): GameSettings["mapZ1LayerFilters"] {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Partial<Record<MapZ1FilterGroup, boolean>> = {};
  for (const key of Object.keys(MAP_Z1_LAYER_DEFAULTS) as MapZ1FilterGroup[]) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === "boolean") out[key] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parseMapZ1RasterAlign(
  raw: unknown,
): GameSettings["mapZ1RasterAlign"] {
  if (!raw || typeof raw !== "object") return undefined;
  return resolveZ1RasterAlignment(raw as Record<string, unknown>);
}

function parseMapZ1RasterAlignV6(
  raw: unknown,
): GameSettings["mapZ1RasterAlignV6"] {
  if (!raw || typeof raw !== "object") return undefined;
  return resolveZ1RasterAlignmentForBake(
    "v6-draft",
    raw as Record<string, unknown>,
  );
}

export const ALERT_AUTO_DISMISS_SEC_MIN = 2;
export const ALERT_AUTO_DISMISS_SEC_MAX = 30;
export const ALERT_AUTO_DISMISS_SEC_DEFAULT = 7;

export function clampAlertAutoDismissSec(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return ALERT_AUTO_DISMISS_SEC_DEFAULT;
  return Math.min(
    ALERT_AUTO_DISMISS_SEC_MAX,
    Math.max(ALERT_AUTO_DISMISS_SEC_MIN, Math.round(n)),
  );
}

const VALID_VIEWS = new Set<MainView>([
  "overview",
  "world",
  "operations",
  "recruitment",
  "research",
  "secretary",
  "office",
  "logbook",
  "settings",
]);

function normalizeView(view: unknown): MainView {
  if (view === "notes") return "logbook";
  if (typeof view === "string" && VALID_VIEWS.has(view as MainView)) {
    return view as MainView;
  }
  return "operations";
}

function normalizeChiefOfStaffId(
  id: unknown,
  unlocks: GameState["secretaryUnlocks"],
): GameState["chiefOfStaffId"] {
  let chief: GameState["chiefOfStaffId"] = DEFAULT_CHIEF_OF_STAFF_ID;
  if (
    typeof id === "string" &&
    SECRETARY_IDS.includes(id as GameState["chiefOfStaffId"])
  ) {
    chief = id as GameState["chiefOfStaffId"];
  }
  return normalizeChiefAgainstUnlocks(chief, unlocks);
}

function normalizeSecretaryPanel(panel: unknown): SecretaryPanel {
  if (panel === "roster" || panel === "roaster") return "roster";
  if (panel === "govProgram" || panel === "gov") return "govProgram";
  if (panel === "marketResearch" || panel === "market") return "marketResearch";
  if (panel === "log") return "log";
  return "landing";
}

function normalizeHomePanel(panel: unknown): HomePanel {
  return panel === "overview" ? "overview" : "landing";
}

const HOME_HUB_RESUME_IDS = new Set([
  "landing",
  "overview",
  "operations",
  "recruitment",
  "research",
]);

function normalizeHomeHubResume(resume: unknown): HomeHubResume {
  return typeof resume === "string" &&
    HOME_HUB_RESUME_IDS.has(resume)
    ? (resume as HomeHubResume)
    : "landing";
}

const SECRETARY_HUB_RESUME_IDS = new Set([
  "landing",
  "roster",
  "job",
  "log",
  "govProgram",
  "marketResearch",
]);

function normalizeSecretaryHubResume(resume: unknown): SecretaryHubResume {
  const normalized =
    resume === "roaster" ? "roster" : resume;
  return typeof normalized === "string" &&
    SECRETARY_HUB_RESUME_IDS.has(normalized)
    ? (normalized as SecretaryHubResume)
    : "landing";
}

function normalizeViewportPreview(
  value: unknown,
  fallback: GameState["settings"]["viewportPreview"] = "auto",
): GameState["settings"]["viewportPreview"] {
  if (
    value === "mobile" ||
    value === "desktop" ||
    value === "auto"
  ) {
    return value;
  }
  if (value === "galaxy-s24") return "mobile";
  return fallback;
}

/** Restore last tab from browser cache before Firestore bootstrap (online only). */
function hydrateOnlineNavigationFromCache(
  state: GameState,
  session: OnlineSession,
): GameState {
  if (typeof localStorage === "undefined") return state;
  try {
    const raw = localStorage.getItem(onlineCacheKey(session));
    if (!raw) return state;
    const cached = JSON.parse(raw) as Record<string, unknown>;
    const cachedSettings = cached.settings as
      | { viewportPreview?: unknown }
      | undefined;
    return {
      ...state,
      view: normalizeView(cached.view),
      homePanel: normalizeHomePanel(cached.homePanel),
      homeHubResume: normalizeHomeHubResume(cached.homeHubResume),
      secretaryPanel: normalizeSecretaryPanel(cached.secretaryPanel),
      secretaryHubResume: normalizeSecretaryHubResume(cached.secretaryHubResume),
      settings: {
        ...state.settings,
        viewportPreview: normalizeViewportPreview(
          cachedSettings?.viewportPreview,
          state.settings.viewportPreview,
        ),
      },
    };
  } catch {
    return state;
  }
}

function offlineStorageKeyForSession(session?: OnlineSession | null): string {
  return session?.accountId != null
    ? offlineSaveKey(session.accountId)
    : SAVE_KEY;
}

function readBackupRaw(session?: OnlineSession | null): string | null {
  return readRotatingBackup(offlineStorageKeyForSession(session));
}

/** True when a `-backup` entry exists for this offline account. */
export function hasOfflineSaveBackup(session?: OnlineSession | null): boolean {
  return localSaveBackupExists(offlineStorageKeyForSession(session));
}

function normalizeOfflineSaveRaw(
  raw: string,
  session?: OnlineSession | null,
  options?: { restoredFromBackup?: boolean },
): GameState {
  const parsed = JSON.parse(raw) as LegacySave;
  const normalized = normalizeSave(parsed);
  if (session) normalized.onlineSession = session;
  if (options?.restoredFromBackup) {
    normalized.saveRestoredFromBackup = true;
  }
  return applyWorldMapDevLayoutToGameState(
    applyDevMapZ1AlignToGameState(normalized),
  );
}

/** Load backup blob into playable state (does not write primary slot). */
export function loadOfflineSaveFromBackup(
  session?: OnlineSession | null,
): GameState | null {
  const raw = readBackupRaw(session);
  if (!raw) return null;
  try {
    return normalizeOfflineSaveRaw(raw, session, { restoredFromBackup: true });
  } catch (err) {
    console.error("Failed to load offline save backup", err);
    return null;
  }
}

/** Dev/local recovery: copy last online private cache into offline slot. */
export function hasOnlinePrivateCache(accountId: PlayerId): boolean {
  if (typeof localStorage === "undefined") return false;
  const key = onlineCacheKey({
    accountId,
    playMode: "online",
    worldId: "dev",
  });
  return Boolean(localStorage.getItem(key));
}

export function restoreOfflineFromOnlineCache(
  session: OnlineSession,
): GameState | null {
  if (session.playMode !== "offline") return null;
  if (typeof localStorage === "undefined") return null;
  const cacheKey = onlineCacheKey({
    accountId: session.accountId,
    playMode: "online",
    worldId: session.worldId ?? "dev",
  });
  const raw = localStorage.getItem(cacheKey);
  if (!raw) return null;
  try {
    const remote = JSON.parse(raw) as Record<string, unknown>;
    const partial = deserializePrivateState(remote, {
      ...session,
      playMode: "online",
    });
    const merged = normalizeSave({
      ...createInitialState(),
      ...partial,
    } as LegacySave);
    merged.onlineSession = session;
    const playable = applyWorldMapDevLayoutToGameState(
      applyDevMapZ1AlignToGameState(merged),
    );
    writeOfflineSaveBlob(
      offlineStorageKeyForSession(session),
      stripOfflinePersistable(playable) as Record<string, unknown>,
      { rejectStale: false, allowExplicitReset: true },
    );
    return playable;
  } catch (err) {
    console.error("Failed to restore offline save from online cache", err);
    return null;
  }
}

function readOfflineSaveRaw(session?: OnlineSession | null): string | null {
  if (typeof localStorage === "undefined") return null;
  const playerKey =
    session?.accountId != null ? offlineSaveKey(session.accountId) : null;
  if (playerKey) {
    const playerRaw = localStorage.getItem(playerKey);
    if (playerRaw) return playerRaw;
    const legacyRaw = localStorage.getItem(SAVE_KEY);
    if (legacyRaw) {
      localStorage.setItem(playerKey, legacyRaw);
      localStorage.removeItem(SAVE_KEY);
      return legacyRaw;
    }
    return null;
  }
  return localStorage.getItem(SAVE_KEY);
}

function migrateStructureQueues(
  parsed: LegacySave,
  structureLevelsByLocation: GameState["structureLevelsByLocation"],
): GameState["structureQueues"] {
  const queues = {
    ...emptyStructureQueues(),
    ...parsed.structureQueues,
  };
  for (const officeId of Object.keys(
    structureLevelsByLocation,
  ) as OfficeLocationId[]) {
    const built = {
      ...branchStartStructureLevels(),
      ...structureLevelsByLocation[officeId],
    };
    queues[officeId] = (queues[officeId] ?? []).map((job, index) => {
      const structureId = migrateStructureId(job.structureId);
      let targetLevel = job.targetLevel;
      if (targetLevel == null) {
        targetLevel = built[structureId] + 1;
      }
      built[structureId] = Math.max(built[structureId], targetLevel);
      return {
        ...job,
        id: job.id ?? `${officeId}-${structureId}-${index}`,
        structureId,
        targetLevel,
        spentCost:
          job.spentCost ??
          structureUpgradeCostForTargetLevel(job.structureId, targetLevel),
        completesAt: job.completesAt ?? null,
      };
    });
  }
  return queues;
}

function migrateResearchQueues(parsed: LegacySave): GameState["researchQueues"] {
  return {
    ...emptyResearchQueues(),
    ...(parsed.researchQueues ?? {}),
  };
}

function migrateRecruitmentJobs(parsed: LegacySave): GameState["recruitmentJobs"] {
  return (parsed.recruitmentJobs ?? []).map((job, index) => {
    const unitId = migrateUnitId(
      (job as { unitId?: UnitId; contractorType?: ContractorCategoryId }).unitId ??
        (job as { contractorType?: ContractorCategoryId }).contractorType,
    );
    const count = Math.max(1, (job as { count?: number }).count ?? 1);
    return {
      ...job,
      id: job.id ?? `recruit-${index}-${job.officeId}`,
      unitId,
      count,
      spentCost: job.spentCost ?? recruitBatchCost(unitId, count),
      completesAt: job.completesAt ?? null,
      startedAt: job.startedAt ?? null,
    };
  });
}

type LegacySave = Omit<
  Partial<GameState>,
  "selectedOffice" | "lastSelectedOffice"
> & {
  upgradeLevels?: Record<StructureId, number>;
  structureLevels?: Record<StructureId, number>;
  contractors?: number | ContractorRoster;
  maxContractors?: number;
  branchEstablished?: boolean;
  branchCoord?: AxialCoord | null;
  branchName?: string | null;
  branchSlotIndex?: number | null;
  branchOfficeSpaceBase?: number | null;
  selectedOffice?: GameState["selectedOffice"] | "branch";
  lastSelectedOffice?: GameState["lastSelectedOffice"] | "branch";
};

const LEGACY_OFFICE_KEYS = ["hq", "branch"] as const;

const LEGACY_STRUCTURE_IDS = [
  "office_power",
  "market_research",
  "grid_upgrade",
] as const;

function isLegacyStructureSave(parsed: LegacySave): boolean {
  const check = (levels: Partial<Record<string, number>> | undefined) => {
    if (!levels) return false;
    return LEGACY_STRUCTURE_IDS.some((id) => (levels[id] ?? 0) > 0);
  };
  if (parsed.structureLevels && check(parsed.structureLevels)) return true;
  if (parsed.upgradeLevels && check(parsed.upgradeLevels)) return true;
  if (parsed.structureLevelsByLocation) {
    for (const officeId of LEGACY_OFFICE_KEYS) {
      if (check(parsed.structureLevelsByLocation[officeId])) return true;
    }
  }
  return false;
}

function migrateResearchLevels(
  parsed: LegacySave,
  base: GameState,
): GameState["researchLevels"] {
  const levels = { ...base.researchLevels };
  const old = parsed.researchLevels as Record<string, number> | undefined;
  if (!old) return levels;

  if (old.efficiency_manuals) {
    levels.eff_manuals_cash = Math.max(
      levels.eff_manuals_cash,
      old.efficiency_manuals,
    );
  }

  for (const [key, val] of Object.entries(old)) {
    if (key in levels && typeof val === "number") {
      levels[key as ResearchId] = Math.max(levels[key as ResearchId], val);
    }
  }

  return levels;
}

function migrateStructureLevels(parsed: LegacySave): GameState["structureLevelsByLocation"] {
  if (isLegacyStructureSave(parsed)) {
    return {
      hq: hqStartStructureLevels(),
      branch: branchStartStructureLevels(),
    };
  }

  const base: GameState["structureLevelsByLocation"] = {
    hq: branchStartStructureLevels(),
    branch: branchStartStructureLevels(),
  };

  if (parsed.structureLevelsByLocation) {
    const result: GameState["structureLevelsByLocation"] = {
      hq: migrateStructureLevelsMap(
        parsed.structureLevelsByLocation.hq ?? {},
      ),
    };
    for (const [officeId, levels] of Object.entries(
      parsed.structureLevelsByLocation,
    )) {
      if (officeId === "hq") continue;
      result[officeId as OfficeLocationId] = migrateStructureLevelsMap(
        levels as Partial<Record<string, number>>,
      );
    }
    return result;
  }

  const legacy =
    parsed.structureLevels ?? parsed.upgradeLevels ?? emptyStructureLevels();
  base.hq = migrateStructureLevelsMap(legacy as Partial<Record<string, number>>);
  return base;
}

function foldLegacyNightWatchman(roster: UnitRoster): UnitRoster {
  const legacy = (roster as Record<string, number>).night_watchman ?? 0;
  if (legacy <= 0) return roster;
  const next = { ...roster, mall_cop: (roster.mall_cop ?? 0) + legacy };
  delete (next as Record<string, number>).night_watchman;
  return next;
}

function normalizeUnitRoster(raw: unknown): UnitRoster {
  if (isLegacyCategoryRoster(raw)) {
    return foldLegacyNightWatchman(migrateLegacyCategoryRoster(raw));
  }
  return foldLegacyNightWatchman({
    ...emptyUnitRoster(),
    ...(raw as Partial<UnitRoster>),
  });
}

function migrateContractors(parsed: LegacySave): ContractorsByLocation {
  if (parsed.contractorsByLocation) {
    const result: ContractorsByLocation = {
      hq: normalizeUnitRoster(parsed.contractorsByLocation.hq),
    };
    for (const [officeId, roster] of Object.entries(
      parsed.contractorsByLocation,
    )) {
      if (officeId === "hq") continue;
      result[officeId as OfficeLocationId] = normalizeUnitRoster(roster);
    }
    if (!result.hq) {
      result.hq = emptyUnitRoster({ fresh_graduate: 2 });
    }
    return result;
  }
  if (
    parsed.contractors &&
    typeof parsed.contractors === "object" &&
    "farming" in parsed.contractors
  ) {
    return emptyContractorsByLocation({
      hq: migrateLegacyCategoryRoster(parsed.contractors),
    });
  }
  if (typeof parsed.contractors === "number") {
    return emptyContractorsByLocation({
      hq: emptyUnitRoster({
        [DEFAULT_TIER1_UNIT.farming]: parsed.contractors,
      }),
    });
  }
  return emptyContractorsByLocation({
    hq: emptyUnitRoster({ fresh_graduate: 2 }),
  });
}

function migrateUnitId(
  raw: unknown,
  fallbackCategory?: ContractorCategoryId,
): UnitId {
  if (typeof raw === "string") {
    if (raw === "night_watchman") return "mall_cop";
    if (UNIT_IDS.includes(raw as UnitId)) return raw as UnitId;
    if (
      raw === "farming" ||
      raw === "defense" ||
      raw === "intel" ||
      raw === "support"
    ) {
      return DEFAULT_TIER1_UNIT[raw];
    }
  }
  return DEFAULT_TIER1_UNIT[fallbackCategory ?? "farming"];
}

function migrateEngagementRow(engagement: JobEngagement): JobEngagement {
  let endsAt = engagement.endsAt;
  if (!endsAt) {
    try {
      endsAt = engagement.startedAt + 3600 * 1000;
    } catch {
      endsAt = engagement.startedAt + 3600 * 1000;
    }
  }
  const phase = engagement.phase ?? "working";
  const crewRaw = { ...engagement.crewAssigned } as Record<string, number>;
  const legacyWatch = crewRaw.night_watchman ?? 0;
  if (legacyWatch > 0) {
    crewRaw.mall_cop = (crewRaw.mall_cop ?? 0) + legacyWatch;
    delete crewRaw.night_watchman;
  }
  return {
    ...engagement,
    endsAt,
    phase,
    crewAssigned: crewRaw as JobEngagement["crewAssigned"],
    travelStartedAt: engagement.travelStartedAt ?? null,
    travelArrivesAt: engagement.travelArrivesAt ?? null,
    shiftPaid: engagement.shiftPaid ?? false,
  };
}

function hasLegacyStaticJobs(parsed: LegacySave): boolean {
  return (parsed.jobPostings ?? []).some((p) =>
    isLegacyStaticDefinitionId(p.definitionId),
  );
}

function parseDeferredPoolPayouts(raw: unknown): GameState["deferredPoolPayouts"] {
  if (!Array.isArray(raw)) return [];
  const out: GameState["deferredPoolPayouts"] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const postingId = (row as { postingId?: unknown }).postingId;
    const cash = (row as { cash?: unknown }).cash;
    if (typeof postingId !== "string" || typeof cash !== "number" || !(cash > 0)) continue;
    out.push({ postingId, cash });
  }
  return out;
}

function migrateJobFields(
  parsed: LegacySave,
  now: number,
): Pick<GameState, "jobPostings" | "jobEngagements" | "jobSiteSlots"> {
  const engagements = (parsed.jobEngagements ?? []).map(migrateEngagementRow);
  const postings = parsed.jobPostings ?? [];
  const procedural =
    postings.length > 0 &&
    postings.every((p) => !isLegacyStaticDefinitionId(p.definitionId));

  if (hasLegacyStaticJobs(parsed) || (!procedural && postings.length === 0)) {
    const seeded = seedProceduralJobWorld(
      { settings: parsed.settings as GameState["settings"] },
      now,
    );
    return {
      jobPostings: seeded.jobPostings,
      jobSiteSlots: seeded.jobSiteSlots,
      jobEngagements: engagements.filter((e) =>
        seeded.jobPostings.some((p) => p.id === e.postingId),
      ),
    };
  }

  // Online private saves omit shared jobPostings — still restore field teams.
  if (engagements.length > 0) {
    return {
      jobPostings: postings.length
        ? mergeMissingJobPostings(postings, now)
        : [],
      jobEngagements: engagements,
      jobSiteSlots: parsed.jobSiteSlots,
    };
  }

  if (postings.length) {
    return {
      jobPostings: mergeMissingJobPostings(postings, now),
      jobEngagements: engagements,
      jobSiteSlots: parsed.jobSiteSlots,
    };
  }

  const seeded = seedProceduralJobWorld(
    { settings: parsed.settings as GameState["settings"] },
    now,
  );
  return {
    jobPostings: seeded.jobPostings,
    jobSiteSlots: seeded.jobSiteSlots,
    jobEngagements: [],
  };
}

function resolveMapReferenceOfficeId(
  parsed: LegacySave,
  state: GameState,
): OfficeLocationId {
  const raw = parsed.settings?.mapReferenceOfficeId;
  if (raw === "hq") return "hq";
  if (
    typeof raw === "string" &&
    isBranchOfficeId(raw as OfficeLocationId) &&
    branchSiteForOfficeId(state, raw as OfficeLocationId)
  ) {
    return raw as OfficeLocationId;
  }
  if (
    parsed.settings?.mapMainOffice === "branch" &&
    state.branchSites.length > 0
  ) {
    const last = state.lastSelectedOffice;
    if (isBranchOfficeId(last) && branchSiteForOfficeId(state, last)) {
      return last;
    }
    return branchOfficeIdForSite(state.branchSites[0]!);
  }
  return "hq";
}

function migrateBranchFields(
  parsed: LegacySave,
  merged: GameState,
): Pick<GameState, "branchSites" | "selectedTowerId" | "selectedCommercialHex"> {
  // Modern saves (including online) always persist branchSites — skip legacy inference.
  if (Array.isArray(parsed.branchSites)) {
    return {
      branchSites: parsed.branchSites as EstablishedBranchSite[],
      selectedTowerId: null,
      selectedCommercialHex: parsed.selectedCommercialHex ?? null,
    };
  }

  let branchEstablished = parsed.branchEstablished;
  if (branchEstablished === undefined) {
    const legacyBranch = merged.structureLevelsByLocation.branch;
    branchEstablished =
      Boolean(legacyBranch) ||
      staffAtLocation(merged, "branch" as OfficeLocationId) > 0 ||
      parsed.selectedOffice === "branch";
  }

  if (!branchEstablished) {
    return {
      branchSites: [],
      selectedTowerId: null,
      selectedCommercialHex: parsed.selectedCommercialHex ?? null,
    };
  }

  const branchCoord = parsed.branchCoord ?? MAP_BRANCH;
  const commercial = commercialSiteAt(branchCoord);
  const commercialLotId =
    commercial?.id ??
    ("suburban_strip" as EstablishedBranchSite["commercialLotId"]);
  const slotIndex =
    typeof parsed.branchSlotIndex === "number" ? parsed.branchSlotIndex : 1;
  const site: EstablishedBranchSite = {
    commercialLotId,
    slotIndex,
    name:
      typeof parsed.branchName === "string" && parsed.branchName.trim()
        ? parsed.branchName.trim().slice(0, 48)
        : defaultBranchSiteName(commercialLotId!, slotIndex, 1),
    officeSpaceBase:
      typeof parsed.branchOfficeSpaceBase === "number"
        ? parsed.branchOfficeSpaceBase
        : commercial?.branchSlots[slotIndex]?.officeSpace ?? 12,
  };
  const officeId = branchOfficeIdForSite(site);

  if (merged.structureLevelsByLocation.branch) {
    merged.structureLevelsByLocation[officeId] =
      merged.structureLevelsByLocation.branch;
    delete merged.structureLevelsByLocation.branch;
  }
  if (merged.contractorsByLocation.branch) {
    merged.contractorsByLocation[officeId] = merged.contractorsByLocation.branch;
    delete merged.contractorsByLocation.branch;
  }
  if (merged.structureQueues.branch) {
    merged.structureQueues[officeId] = merged.structureQueues.branch;
    delete merged.structureQueues.branch;
  }
  if (merged.researchQueues.branch) {
    merged.researchQueues[officeId] = merged.researchQueues.branch;
    delete merged.researchQueues.branch;
  }

  return {
    branchSites: [site],
    selectedTowerId: null,
    selectedCommercialHex: parsed.selectedCommercialHex ?? null,
  };
}

function normalizeSave(
  parsed: LegacySave,
  options?: { skipFinalize?: boolean; skipLocalWorldMap?: boolean },
): GameState {
  const base = createInitialState();
  const now = Date.now();
  const rawSelectedOffice = parsed.selectedOffice;
  const rawLastSelectedOffice = parsed.lastSelectedOffice;
  const structureLevelsByLocation = migrateStructureLevels(parsed);
  const researchLevels = migrateResearchLevels(parsed, base);
  const contractorsByLocation = migrateContractors(parsed);

  const merged: GameState = {
    ...base,
    ...parsed,
    resources: migrateLegacyResources({
      ...parsed.resources,
      cash: parsed.resources?.cash,
      money: (parsed.resources as { money?: number } | undefined)?.money,
      supply: parsed.resources?.supply,
      connection: parsed.resources?.connection,
      influence: (parsed.resources as { influence?: number } | undefined)
        ?.influence,
      mood: parsed.resources?.mood,
      reputation: parsed.resources?.reputation,
      govReputation: parsed.resources?.govReputation,
    }),
    settings: {
      ...base.settings,
      ...parsed.settings,
      uiScale: clampUiScale(parsed.settings?.uiScale ?? base.settings.uiScale),
      notifications: parsed.settings?.notifications ?? true,
      alertAutoDismiss: parsed.settings?.alertAutoDismiss ?? true,
      alertAutoDismissSec: clampAlertAutoDismissSec(
        parsed.settings?.alertAutoDismissSec,
      ),
      viewportPreview: normalizeViewportPreview(
        parsed.settings?.viewportPreview,
        base.settings.viewportPreview,
      ),
      officeSiteSections: {
        hq: {
          structuresOpen:
            parsed.settings?.officeSiteSections?.hq?.structuresOpen ?? false,
        },
      },
      mapPresentation:
        parsed.settings?.mapPresentation === "player" ||
        parsed.settings?.mapPresentation === "dev"
          ? parsed.settings.mapPresentation
          : "dev",
      mapPlayerGround:
        parsed.settings?.mapPlayerGround === "streets" ||
        parsed.settings?.mapPlayerGround === "terrain" ||
        parsed.settings?.mapPlayerGround === "hybrid"
          ? parsed.settings.mapPlayerGround
          : "hybrid",
      mapRegionOutlines: parsed.settings?.mapRegionOutlines ?? true,
      mapMainOffice:
        parsed.settings?.mapMainOffice === "branch" &&
        (parsed.branchEstablished ?? (parsed.branchSites?.length ?? 0) > 0)
          ? "branch"
          : "hq",
      mapZ1AlignGuide:
        parsed.settings?.mapZ1AlignGuide === true ? true : undefined,
      mapZ1AlignDrag:
        parsed.settings?.mapZ1AlignDrag === true ? true : undefined,
      mapZ1RasterAlign: parseMapZ1RasterAlign(parsed.settings?.mapZ1RasterAlign),
      mapZ1RasterAlignV6: parseMapZ1RasterAlignV6(
        parsed.settings?.mapZ1RasterAlignV6,
      ),
      mapZ1PlaceMajorHubs:
        parsed.settings?.mapZ1PlaceMajorHubs === true ? true : undefined,
      mapZ1MajorHubMarkers: (() => {
        const m = parseMapZ1MajorHubMarkers(parsed.settings?.mapZ1MajorHubMarkers);
        return m.length > 0 ? m : undefined;
      })(),
      mapDevPreviewPoliceAura:
        parsed.settings?.mapDevPreviewPoliceAura === true ? true : undefined,
      mapDevHexEdit:
        parsed.settings?.mapDevHexEdit === true ? true : undefined,
      mapDevHexEditMode:
        parsed.settings?.mapDevHexEditMode === "create" ||
        parsed.settings?.mapDevHexEditMode === "move" ||
        parsed.settings?.mapDevHexEditMode === "region"
          ? parsed.settings.mapDevHexEditMode
          : undefined,
      mapDevRegionBrush: (() => {
        const b = parsed.settings?.mapDevRegionBrush;
        return b === "metropolis" ||
          b === "suburban" ||
          b === "rural" ||
          b === "countryside"
          ? b
          : undefined;
      })(),
      mapDevRegionOverrides: (() => {
        const raw = parsed.settings?.mapDevRegionOverrides;
        if (!raw || typeof raw !== "object") return undefined;
        const out: Record<string, MapRegion> = {};
        for (const [key, value] of Object.entries(raw)) {
          if (
            value === "metropolis" ||
            value === "suburban" ||
            value === "rural" ||
            value === "countryside"
          ) {
            out[key] = value;
          }
        }
        return Object.keys(out).length > 0 ? out : undefined;
      })(),
      mapDevHexEditLandmark: (() => {
        const k = parsed.settings?.mapDevHexEditLandmark;
        if (typeof k !== "string" || k === "gov") {
          return undefined;
        }
        return k;
      })(),
      mapDevExtraHexes: Array.isArray(parsed.settings?.mapDevExtraHexes)
        ? parsed.settings.mapDevExtraHexes
            .filter(
              (c: unknown) =>
                c &&
                typeof c === "object" &&
                typeof (c as { q?: unknown }).q === "number" &&
                typeof (c as { r?: unknown }).r === "number",
            )
            .map((c: { q: number; r: number }) => ({ q: c.q, r: c.r }))
        : undefined,
      mapDevLandmarkCoords:
        parsed.settings?.mapDevLandmarkCoords &&
        typeof parsed.settings.mapDevLandmarkCoords === "object"
          ? (parsed.settings.mapDevLandmarkCoords as Record<
              string,
              { q: number; r: number }
            >)
          : undefined,
      mapDevGridNudge: (() => {
        const g = parsed.settings?.mapDevGridNudge;
        if (!g || typeof g !== "object") return undefined;
        const dx = (g as { dx?: unknown }).dx;
        const dy = (g as { dy?: unknown }).dy;
        if (typeof dx !== "number" || typeof dy !== "number") return undefined;
        if (dx === 0 && dy === 0) return undefined;
        return { dx, dy };
      })(),
      mapDevHexNudges:
        parsed.settings?.mapDevHexNudges &&
        typeof parsed.settings.mapDevHexNudges === "object"
          ? (parsed.settings.mapDevHexNudges as Record<
              string,
              { dx: number; dy: number }
            >)
          : undefined,
      mapDevHexNudgeTarget: (() => {
        const t = parsed.settings?.mapDevHexNudgeTarget;
        if (!t || typeof t !== "object") return undefined;
        const q = (t as { q?: unknown }).q;
        const r = (t as { r?: unknown }).r;
        if (typeof q !== "number" || typeof r !== "number") return undefined;
        return { q, r };
      })(),
      mapDevSiteNudges:
        parsed.settings?.mapDevSiteNudges &&
        typeof parsed.settings.mapDevSiteNudges === "object"
          ? (parsed.settings.mapDevSiteNudges as Record<
              string,
              { dx: number; dy: number }
            >)
          : undefined,
      mapZ1LayerFilters: parseMapZ1LayerFilters(
        parsed.settings?.mapZ1LayerFilters,
      ),
      mapShowWorldLandmarkArt:
        parsed.settings?.mapShowWorldLandmarkArt === false ? false : undefined,
      showPoliceAuraOnMap:
        parsed.settings?.showPoliceAuraOnMap === false ? false : undefined,
      unitPortraitSkins:
        parsed.settings?.unitPortraitSkins &&
        typeof parsed.settings.unitPortraitSkins === "object"
          ? (parsed.settings.unitPortraitSkins as Partial<Record<UnitId, string>>)
          : undefined,
      mapZ1BakeVariant:
        parsed.settings?.mapZ1BakeVariant === "v6-draft"
          ? "v6-draft"
          : parsed.settings?.mapZ1BakeVariant === "v5"
            ? "v5"
            : undefined,
    },
    structureLevelsByLocation,
    structureQueues: migrateStructureQueues(parsed, structureLevelsByLocation),
    researchQueues: migrateResearchQueues(parsed),
    researchLevels,
    contractorsByLocation,
    contractorTransfers: (parsed.contractorTransfers ?? []).map((transfer) => {
      const unitId = migrateUnitId(
        (transfer as { unitId?: UnitId; contractorType?: ContractorCategoryId })
          .unitId ??
          (transfer as { contractorType?: ContractorCategoryId }).contractorType,
      );
      return { ...transfer, unitId };
    }),
    recruitmentJobs: migrateRecruitmentJobs(parsed),
    selectedOffice:
      rawSelectedOffice === "all" || rawSelectedOffice === "hq"
        ? rawSelectedOffice
        : rawSelectedOffice === "branch"
          ? "hq"
          : typeof rawSelectedOffice === "string" &&
              rawSelectedOffice.startsWith("branch:")
            ? (rawSelectedOffice as OfficeLocationId)
            : "hq",
    lastSelectedOffice:
      rawLastSelectedOffice === "hq"
        ? "hq"
        : rawLastSelectedOffice === "branch"
          ? "hq"
          : typeof rawLastSelectedOffice === "string" &&
              rawLastSelectedOffice.startsWith("branch:")
            ? (rawLastSelectedOffice as OfficeLocationId)
            : rawSelectedOffice === "hq"
              ? "hq"
              : typeof rawSelectedOffice === "string" &&
                  rawSelectedOffice.startsWith("branch:")
                ? (rawSelectedOffice as OfficeLocationId)
                : "hq",
    playerNotes: parsed.playerNotes ?? "",
    activityLog: parsed.activityLog ?? [],
    dismissedJobReportIds: parsed.dismissedJobReportIds ?? [],
    chiefOfStaffId: DEFAULT_CHIEF_OF_STAFF_ID,
    secretaryPanel:
      normalizeView(parsed.view) === "logbook"
        ? "log"
        : normalizeSecretaryPanel(parsed.secretaryPanel),
    homePanel: normalizeHomePanel(parsed.homePanel),
    homeHubResume: normalizeHomeHubResume(parsed.homeHubResume),
    secretaryHubResume: normalizeSecretaryHubResume(parsed.secretaryHubResume),
    logbookFilterId:
      typeof parsed.logbookFilterId === "string" ? parsed.logbookFilterId : "all",
    lastTickAt:
      typeof parsed.lastTickAt === "number" && Number.isFinite(parsed.lastTickAt)
        ? parsed.lastTickAt
        : now,
    persistRevision:
      typeof parsed.persistRevision === "number" &&
      Number.isFinite(parsed.persistRevision)
        ? parsed.persistRevision
        : Math.max(
            0,
            Math.floor(
              (typeof parsed.lastTickAt === "number" &&
              Number.isFinite(parsed.lastTickAt)
                ? parsed.lastTickAt
                : now) / 1000,
            ),
          ),
    worldPersistRevision:
      typeof parsed.worldPersistRevision === "number" &&
      Number.isFinite(parsed.worldPersistRevision)
        ? parsed.worldPersistRevision
        : 0,
    view:
      normalizeView(parsed.view) === "logbook"
        ? "secretary"
        : normalizeView(parsed.view),
    won: parsed.won ?? false,
  };

  Object.assign(merged, migrateBranchFields(parsed, merged));
  merged.branchEstablishmentTransits =
    parsed.branchEstablishmentTransits ?? merged.branchEstablishmentTransits ?? [];
  merged.worldBranchNameSeq =
    typeof parsed.worldBranchNameSeq === "number"
      ? parsed.worldBranchNameSeq
      : merged.worldBranchNameSeq;
  merged.officeSwitchAvailableAt =
    typeof parsed.officeSwitchAvailableAt === "number"
      ? parsed.officeSwitchAvailableAt
      : merged.officeSwitchAvailableAt;
  Object.assign(merged, migrateJobFields(parsed, now));
  Object.assign(merged, migrateIntelFields(parsed));
  merged.deferredPoolPayouts = parseDeferredPoolPayouts(parsed.deferredPoolPayouts);

  const legacyOfficeSections = parsed.settings?.officeSiteSections as
    | Record<string, { structuresOpen?: boolean }>
    | undefined;
  const legacyBranchSectionsOpen =
    legacyOfficeSections?.branch?.structuresOpen ?? false;
  merged.settings.officeSiteSections = {
    hq: {
      structuresOpen: legacyOfficeSections?.hq?.structuresOpen ?? false,
    },
  };
  for (const site of merged.branchSites) {
    const officeId = branchOfficeIdForSite(site);
    merged.settings.officeSiteSections[officeId] = {
      structuresOpen:
        legacyOfficeSections?.[officeId]?.structuresOpen ??
        (merged.branchSites.length === 1 ? legacyBranchSectionsOpen : false),
    };
  }

  if (rawSelectedOffice === "branch") {
    merged.selectedOffice =
      merged.branchSites.length > 0
        ? branchOfficeIdForSite(merged.branchSites[0])
        : "hq";
  }
  if (rawLastSelectedOffice === "branch") {
    merged.lastSelectedOffice =
      merged.branchSites.length > 0
        ? branchOfficeIdForSite(merged.branchSites[0])
        : "hq";
  }
  if (merged.selectedOffice === "all" && !hasBranchOffices(merged)) {
    merged.selectedOffice = "hq";
  }
  if (
    merged.lastSelectedOffice !== "hq" &&
    isBranchOfficeId(merged.lastSelectedOffice) &&
    !branchSiteForOfficeId(merged, merged.lastSelectedOffice)
  ) {
    merged.lastSelectedOffice =
      merged.branchSites.length > 0
        ? branchOfficeIdForSite(merged.branchSites[0])
        : "hq";
  }
  if (
    merged.selectedOffice !== "all" &&
    merged.selectedOffice !== "hq" &&
    isBranchOfficeId(merged.selectedOffice) &&
    !branchSiteForOfficeId(merged, merged.selectedOffice)
  ) {
    merged.selectedOffice = "hq";
  }

  merged.settings = {
    ...merged.settings,
    mapReferenceOfficeId: resolveMapReferenceOfficeId(parsed, merged),
    mapMainOffice:
      resolveMapReferenceOfficeId(parsed, merged) === "hq" ? "hq" : "branch",
  };

  merged.locationStats = computeLocationStats({
    structureLevelsByLocation: merged.structureLevelsByLocation,
    contractorsByLocation: merged.contractorsByLocation,
    previous: parsed.locationStats,
    branchSites: merged.branchSites,
  });

  merged.govProgram = normalizeGovProgram(
    parsed.govProgram,
    lifetimeRecruitsFromRoster(merged),
  );
  merged.secretaryUnlocks = normalizeSecretaryUnlocks(
    parsed.secretaryUnlocks,
    merged.govProgram.xaihiUnlocked,
  );
  merged.secretaryProgress = normalizeSecretaryProgressMap(
    parsed.secretaryProgress,
    merged.secretaryUnlocks,
  );
  merged.secretaryPostedOffice = normalizeSecretaryPostedOffice(
    parsed.secretaryPostedOffice,
    merged.structureLevelsByLocation,
  );
  merged.chiefOfStaffId = normalizeChiefOfStaffId(
    parsed.chiefOfStaffId,
    merged.secretaryUnlocks,
  );

  const derived = recomputeDerivedStats({
    structureLevelsByLocation: merged.structureLevelsByLocation,
    contractorsByLocation: merged.contractorsByLocation,
    researchLevels: merged.researchLevels,
    chiefOfStaffId: merged.chiefOfStaffId,
    secretaryProgress: merged.secretaryProgress,
    secretaryUnlocks: merged.secretaryUnlocks,
    secretaryPostedOffice: merged.secretaryPostedOffice,
    siteRateBonusByOffice: siteRateBonusesForState(merged),
  });
  merged.rates = derived.rates;
  merged.netWorth = computeNetWorth(merged.resources, merged.locationStats);
  if (merged.netWorth >= WIN_NET_WORTH) {
    merged.won = true;
  }

  for (const officeId of Object.keys(
    merged.structureLevelsByLocation,
  ) as OfficeLocationId[]) {
    if (!merged.structureQueues[officeId]) {
      merged.structureQueues[officeId] = [];
    }
    if (!merged.researchQueues[officeId]) {
      merged.researchQueues[officeId] = [];
    }
    if (!merged.contractorsByLocation[officeId]) {
      merged.contractorsByLocation[officeId] = emptyUnitRoster();
    }
  }

  const legacyBranchLevels = merged.structureLevelsByLocation.branch;
  if (legacyBranchLevels && merged.branchSites.length === 0) {
    delete merged.structureLevelsByLocation.branch;
    delete merged.structureQueues.branch;
    delete merged.researchQueues.branch;
    delete merged.contractorsByLocation.branch;
  }

  if (options?.skipLocalWorldMap || merged.onlineSession?.playMode === "online") {
    merged.settings = stripSharedWorldMapSettings(merged.settings);
  } else {
    merged.settings = applyWorldMapDevLayoutToSettings(
      applyDevMapZ1AlignToSettings(merged.settings),
    );
  }

  merged.secretaryRecruitment = normalizeSecretaryRecruitment(
    parsed.secretaryRecruitment,
  );
  merged.secretarySkins = normalizeSecretarySkins(parsed.secretarySkins);
  const afterGovSync = syncLegacyGovUnlocks(merged);
  Object.assign(merged, afterGovSync);

  const trimmed = govFailsafeInterruptedGrowthCoach(
    checkSecretaryRecruitmentMilestones(trimSecretaryJobReports(merged)),
  );
  if (options?.skipFinalize) return trimmed;
  return finalizeLoadedState(trimmed, Date.now());
}

export function loadOnlineStateFromRemote(
  session: OnlineSession,
  remote: Record<string, unknown>,
  _knownResetAt?: number,
  expectedSessionId?: string,
  fallbackNavigation?: Pick<
    GameState,
    "view" | "homePanel" | "secretaryPanel"
  >,
  sharedLayout?: WorldMapDevLayoutStore | null,
): GameState {
  const partial = deserializePrivateState(remote, session);
  const merged = normalizeSave(
    {
      ...createInitialState(),
      ...partial,
      view:
        remote.view !== undefined ? remote.view : fallbackNavigation?.view,
      homePanel:
        remote.homePanel !== undefined
          ? remote.homePanel
          : fallbackNavigation?.homePanel,
      secretaryPanel:
        remote.secretaryPanel !== undefined
          ? remote.secretaryPanel
          : fallbackNavigation?.secretaryPanel,
    } as LegacySave,
    { skipFinalize: true, skipLocalWorldMap: true },
  );
  merged.onlineSession = session;
  merged.branchSites = [];
  merged.worldBranchNameSeq = 1;
  merged.onlineResetGeneration = Math.max(
    Number(remote.resetGeneration ?? 0),
    _knownResetAt ?? 0,
  );
  const remoteSessionId = remote.onlineSaveSessionId;
  merged.onlineSaveSessionId =
    typeof remoteSessionId === "string" ? remoteSessionId : expectedSessionId;
  const sanitized = sanitizeOnlineMapAnchors(merged);
  sanitized.settings = sanitizeOnlinePrivateMapClientSettings(sanitized.settings);
  const layout = sharedLayout ?? latestSharedWorldMapLayout();
  const savedAt = Number(remote.updatedAt ?? 0);
  const awayAnchorAt =
    savedAt > 0
      ? Math.min(sanitized.lastTickAt, savedAt)
      : sanitized.lastTickAt;
  return applySharedWorldLayoutToGameState(
    applyOnlineDevRestrictions(
      finalizeOnlineSyncState(sanitized, Date.now(), { awayAnchorAt }),
    ),
    layout,
  );
}

/** Drop off-grid branch anchors and force HQ focus when saves predate HQ coord fixes. */
function sanitizeOnlineMapAnchors(state: GameState): GameState {
  const onGridBranches = state.branchSites.filter(
    (site) =>
      isEstablishedBranchSiteOnMap(site) &&
      isCoordOnMapGrid(branchSiteCoord(site)),
  );
  const hadOffGridBranch = onGridBranches.length !== state.branchSites.length;
  const mapMainOffice =
    state.settings.mapMainOffice === "branch" &&
    onGridBranches.length === 0
      ? "hq"
      : state.settings.mapMainOffice;
  let mapReferenceOfficeId = state.settings.mapReferenceOfficeId ?? "hq";
  if (
    mapReferenceOfficeId !== "hq" &&
    isBranchOfficeId(mapReferenceOfficeId) &&
    !onGridBranches.some(
      (site) => branchOfficeIdForSite(site) === mapReferenceOfficeId,
    )
  ) {
    mapReferenceOfficeId = "hq";
  }
  const resolvedMainOffice =
    mapReferenceOfficeId === "hq" ? "hq" : ("branch" as const);
  const selectedCommercialHex =
    state.selectedCommercialHex &&
    !isCoordOnMapGrid(state.selectedCommercialHex)
      ? null
      : state.selectedCommercialHex;
  if (
    !hadOffGridBranch &&
    mapMainOffice === state.settings.mapMainOffice &&
    mapReferenceOfficeId === (state.settings.mapReferenceOfficeId ?? "hq") &&
    selectedCommercialHex === state.selectedCommercialHex
  ) {
    return state;
  }
  return {
    ...state,
    branchSites: onGridBranches,
    selectedCommercialHex,
    settings: {
      ...state.settings,
      mapMainOffice: resolvedMainOffice,
      mapReferenceOfficeId,
    },
  };
}

/** Blank online save before Firestore bootstrap (Firestore is source of truth). */
export function createFreshOnlineState(
  session: OnlineSession,
  resetGeneration = 0,
  saveSessionId?: string,
): GameState {
  const fresh = createInitialState();
  fresh.onlineSession = session;
  fresh.jobPostings = [];
  fresh.companyPresence = {};
  fresh.marketLeaderboard = {};
  fresh.completedPostingPayouts = [];
  fresh.onlineResetGeneration = resetGeneration;
  fresh.onlineSaveSessionId = saveSessionId;
  return applyOnlineDevRestrictions(fresh);
}

export function loadGameState(session?: OnlineSession | null): GameState {
  if (session?.playMode === "online") {
    // Firestore bootstrap is authoritative — avoid stale economy cache on first paint.
    // Navigation (view / hub panels) hydrates from local cache until bootstrap completes.
    return hydrateOnlineNavigationFromCache(
      createFreshOnlineState(session),
      session,
    );
  }

  try {
    const raw = readOfflineSaveRaw(session);
    if (raw) {
      try {
        return normalizeOfflineSaveRaw(raw, session);
      } catch (primaryErr) {
        console.error("Failed to load offline save — trying backup", primaryErr);
        quarantineFailedLoad(
          offlineStorageKeyForSession(session),
          raw,
          primaryErr,
        );
        const fromBackup = loadOfflineSaveFromBackup(session);
        if (fromBackup) return fromBackup;
        throw primaryErr;
      }
    }

    const fromBackup = loadOfflineSaveFromBackup(session);
    if (fromBackup) return fromBackup;

    const fresh = createInitialState();
    if (session) fresh.onlineSession = session;
    return applyWorldMapDevLayoutToGameState(
      applyDevMapZ1AlignToGameState(fresh),
    );
  } catch (err) {
    console.error("Failed to load offline save — starting fresh", err);
    const storageKey = offlineStorageKeyForSession(session);
    quarantineFailedLoad(storageKey, readOfflineSaveRaw(session), err);
    let persistRevision = 0;
    let worldPersistRevision = 0;
    try {
      const raw = readOfflineSaveRaw(session);
      if (raw) {
        const parsed = JSON.parse(raw) as LegacySave;
        if (
          typeof parsed.persistRevision === "number" &&
          Number.isFinite(parsed.persistRevision)
        ) {
          persistRevision = parsed.persistRevision;
        }
        if (
          typeof parsed.worldPersistRevision === "number" &&
          Number.isFinite(parsed.worldPersistRevision)
        ) {
          worldPersistRevision = parsed.worldPersistRevision;
        }
      }
    } catch {
      /* ignore secondary parse errors */
    }
    const fresh = createInitialState();
    fresh.persistRevision = persistRevision;
    fresh.worldPersistRevision = worldPersistRevision;
    fresh.saveLoadFailed = true;
    if (session) fresh.onlineSession = session;
    return applyWorldMapDevLayoutToGameState(
      applyDevMapZ1AlignToGameState(fresh),
    );
  }
}

function writeOfflineSaveBlob(
  key: string,
  blob: Record<string, unknown>,
  options?: { rejectStale?: boolean; allowExplicitReset?: boolean },
): import("./saveIntegrity").LocalSaveWriteResult {
  return writeProtectedLocalSaveBlob(key, blob, options);
}

export function restoreOfflineSaveFromBackup(
  session?: OnlineSession | null,
): GameState | null {
  const restored = loadOfflineSaveFromBackup(session);
  if (!restored) return null;
  const key = offlineStorageKeyForSession(session);
  writeOfflineSaveBlob(
    key,
    stripOfflinePersistable(restored) as Record<string, unknown>,
    { rejectStale: false, allowExplicitReset: true },
  );
  return restored;
}

function stripOfflinePersistable(state: GameState): Partial<GameState> {
  const {
    pendingOfflineSummary: _welcome,
    pendingCompletionAlerts: _alerts,
    recruitFocusUnitId: _recruitFocus,
    structureFocusStructureId: _structureFocus,
    researchFocusResearchId: _researchFocus,
    logbookHighlightEntryId: _logHighlight,
    jobFocusPostingId: _jobFocus,
    companyPresence: _presence,
    onlineConnectionStatus: _conn,
    onlineSession: _session,
    saveLoadFailed: _saveLoadFailed,
    saveRestoredFromBackup: _backupFlag,
    ...persistable
  } = state;
  return persistable;
}

export function saveGameState(
  state: GameState,
  sessionOverride?: OnlineSession | null,
): import("./saveIntegrity").LocalSaveWriteResult | undefined {
  if (state.saveLoadFailed) return undefined;
  const session = sessionOverride ?? state.onlineSession;
  if (session?.playMode !== "online") {
    syncDevMapZ1AlignFromSettings(state.settings);
    syncWorldMapDevLayoutFromSettings(state.settings);
  }
  if (session?.playMode === "online") {
    // Firestore bootstrap starts from a blank shell; do not touch the online
    // localStorage cache until remote load completes (see useOnlineWorld).
    if (state.onlineConnectionStatus !== "connected") {
      return undefined;
    }
    const cacheKey = onlineCacheKey(session);
    const blob = serializePrivateState(
      state,
      Date.now(),
      state.onlineResetGeneration ?? 0,
    );
    return writeOfflineSaveBlob(cacheKey, blob, { rejectStale: true });
  }

  const key =
    session?.accountId != null
      ? offlineSaveKey(session.accountId)
      : SAVE_KEY;

  const {
    pendingOfflineSummary: _welcome,
    pendingCompletionAlerts: _alerts,
    recruitFocusUnitId: _recruitFocus,
    structureFocusStructureId: _structureFocus,
    researchFocusResearchId: _researchFocus,
    logbookHighlightEntryId: _logHighlight,
    jobFocusPostingId: _jobFocus,
    companyPresence: _presence,
    onlineConnectionStatus: _conn,
    onlineSession: _session,
    saveLoadFailed: _saveLoadFailed,
    saveRestoredFromBackup: _backupFlag,
    ...persistable
  } = state;
  return writeOfflineSaveBlob(key, persistable as Record<string, unknown>, {
    rejectStale: true,
  });
}

export function resetGameState(
  preserveSettings?: GameState["settings"],
  accountId?: string,
): GameState {
  const key = accountId ? offlineSaveKey(accountId) : SAVE_KEY;
  if (typeof localStorage !== "undefined") {
    const existing = localStorage.getItem(key);
    if (existing) {
      rotateLocalBackup(key, existing);
    }
    localStorage.removeItem(key);
  }
  const fresh = createInitialState();
  if (preserveSettings) {
    fresh.settings = {
      ...fresh.settings,
      ...preserveSettings,
      officeSiteSections: {
        ...fresh.settings.officeSiteSections,
        ...preserveSettings.officeSiteSections,
        hq: {
          ...fresh.settings.officeSiteSections.hq,
          ...preserveSettings.officeSiteSections?.hq,
        },
      },
    };
  }
  return fresh;
}
