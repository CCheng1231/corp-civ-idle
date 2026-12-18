import {
  createInitialState,
  addResources,
  isResearchUnlocked,
  recruitBatchCostForState,
  canAffordAtOffice,
  applyOfficeCost,
  applyOfficeRefund,
  canBuildStructure,
  isStructureUnlocked,
  isStructureQueueFull,
  isResearchQueueFull,
  isRecruitmentQueueFull,
  canSellStructureLevel,
  projectedStructureLevels,
  projectedResearchLevels,
  MAX_STRUCTURE_QUEUE,
  MAX_RESEARCH_QUEUE,
  MAX_RECRUIT_QUEUE,
  unitAvailableAt,
  contractorTransferDurationMs,
  contractorTransferSupplyCost,
  contractorTransferTravelHexes,
  officeSiteLabel,
  MAX_RECRUIT_BATCH,
  OFFICE_EXPANSION_STRUCTURE_ID,
  recruitmentOrderDurationMsForState,
  recruitmentOrderBuildTimeHours,
  clampUiScale
} from "./constants";
import {
  isHomeHubActiveView,
  isHomeHubMainView,
  isSecretaryHubActiveView,
  snapshotHomeHubResume,
  snapshotSecretaryHubResume,
} from "./hubNavigation";
import { resolveOfficeLocation } from "./officeSelection";
import {
  cancelRefundFromSpent,
  recruitmentCancelRefund,
} from "./refunds";
import { researchBuildTimeMs } from "./researchBalance";
import { SECRETARY_IDS, secretaryById } from "./secretaryData";
import {
  jobWorkDurationSec,
  secretaryVisibleOnRoster,
} from "./secretaryEffects";
import {
  checkSecretaryRecruitmentMilestones,
  commitSecretaryRecruitment,
  dismissSecretaryRecruitment,
  resumeSecretaryRecruitment,
  finishRecruitmentAnimation,
} from "./secretaryRecruitment";
import { spendSecretarySkillPoint } from "./secretaryProgress";
import { resetSecretarySkillRanks } from "./secretarySkillReset";
import {
  checkSecretarySkinOffers,
  commitSecretarySkinUnlock,
  deferSecretarySkinOffer,
  devMaxSecretaryProgress,
  equipSecretarySkin,
  resumeSecretarySkinOffer,
} from "./secretarySkins";
import { secretarySkinCatalogEntry } from "./secretarySkinData";
import { formatQueueTimeHours } from "./timers";
import {
  cancelJobEngagement,
  engageJobPosting,
  handleOnlinePostingCompleted,
  jobDefinitionForEngagement
} from "./jobs";
import {
  dismissIntelReport,
  recallIntelTrip,
  startIntelTrip,
} from "./intelTrip";
import { startPrivateScout } from "./privateScout";
import {
  applyOnlineDevRestrictions,
  canonicalCompanyPresenceMap,
  isOnlineMode
} from "../multiplayer/playerHq";
import {
  applySharedWorldLayoutToGameState,
  applySharedWorldMapSettings,
  latestSharedWorldMapLayout,
} from "../multiplayer/sharedWorldMap";
import {
  branchOpeningCostForPad,
  branchManagementResearched,
  canEstablishBranchPad,
  commercialSiteAt,
} from "./mapWorld";
import {
  applySendBranchEstablishment,
  cancelBranchEstablishment,
} from "./branchEstablishment";
import { processBranchEstablishmentTransits } from "./branchEstablishmentProcess";
import { normalizeCommercialLotBranchSlots } from "./branchCommercial";
import {
  branchOfficeIdForSite,
  branchSiteForOfficeId,
  hasBranchOffices,
  isBranchOwnedByActivePlayer,
  isBranchOfficeId
} from "./branchSites";
import {
  formatAssignmentSummary,
  totalAssigned,
  unitDefinition
} from "./unitEffects";
import { jobSiteCoordForDefinition } from "./mapWorld";
import {
  jobTravelHexesToCoord,
  roundTripTravelSupplyCost
} from "./mapTravel";
import { appendActivityLogs, cloneResourceCost, queueCancelLogFields } from "./logbook";
import {
  govAfterDismissJobReport,
  govAfterEngageJob,
  govAfterResearchQueue,
  govAfterStructureQueueChange,
  govAcceptGrowthProgram,
  govClaimDailyQuest,
  govDeclineGrowthProgram,
  govDismissIntroModal,
  govEngageCharter,
  govClearExecutiveCharterFocus,
  govOpenGovProgramPanel,
  govOpenSecretaryJobReportsTab,
  govEngageLockActive,
  govGrowthJobTutorialEngage,
  govOnChiefSelected,
  govOnMapSiteInspected,
  govOnOpenGovProgram,
  govEnsureExecutiveRosterCoach,
  govReconcileResearchCoachTarget,
  govOnOpenRoster,
  govOnSecretaryLandingAfterRosterCoach,
  govAdvanceMapCoachTier,
  govAdvanceMapDrawerCoach,
  govOnEnterWorldView,
  govOnMapJobFocused,
  govOnJobSendFromMap,
  govAdvanceJobEngageCoach,
  govAdvanceMapTravelCoach,
  govCancelMapJobEngage,
  govAfterGrowthPathCoachViewChange,
  govAfterJobCoachViewChange,
  govAdvanceGrowthPathCoach,
  govStartBmHiredCoach,
  govStartReportCoach,
  govStartResearchCoach,
  govResetGrowthTrack,
  govResetGrowthTrackAtStep,
  govStartMapCoach,
  govStartJobCoach,
  govSkipCharter,
  govAfterStructureCoachViewChange,
  govAfterResearchDeptRndCoachViewChange,
  govReleaseStructureCoach,
  govStartStructureCoach,
  govStartRecruitCoach,
  govAdvanceRecruitCoach,
  govAfterRecruitmentQueueChange,
  govAfterSimulatedTime,
} from "./govProgram";
import {
  structureBuildTimeMs,
  structureSellRefundCost,
  structureUpgradeCostForTargetLevel,
  getStructureLevelRow
} from "./structureBalance";
import {
  scheduleTimerAt
} from "./timers";
import type {
  GameAction,
  GameState,
  HomeHubResume,
  ResourceCost,
} from "./types";
import {
  getResearchDef,
  getStructureDef,
  newQueueJobId,
  recruitmentJobsForOffice,
  researchCost,
  setRecruitmentJobsForOffice,
  structureCost,
  withDerivedStats
} from "./engineQueues";
import {
  advanceSimulatedTime,
  devSkipTime,
  finalizeLoadedState,
  finalizeOnlineSyncState,
  mergeOnlineRemoteState,
  onlineLoadAlreadyCaughtUp,
} from "./engineTick";
import { removeBranchOfficeForDev } from "./devRemoveBranch";

/** Economy/world actions — trigger immediate online Firestore sync (not UI nav). */
export const WORLD_PERSIST_ACTIONS = new Set<GameAction["type"]>([
  "ESTABLISH_BRANCH",
  "SEND_BRANCH_ESTABLISH",
  "CANCEL_BRANCH_ESTABLISHMENT",
  "START_BRANCH_CLOSE",
  "CANCEL_BRANCH_CLOSE",
  "RENAME_BRANCH",
  "DEV_REMOVE_BRANCH",
  "BUY_STRUCTURE",
  "CANCEL_STRUCTURE_JOB",
  "DOWNGRADE_STRUCTURE",
  "BUY_RESEARCH",
  "CANCEL_RESEARCH_JOB",
  "RECRUIT_CONTRACTOR",
  "START_RECRUITMENT",
  "CANCEL_RECRUITMENT_JOB",
  "START_CONTRACTOR_TRANSFER",
  "ENGAGE_JOB",
  "CANCEL_JOB_ENGAGEMENT",
  "START_PROJECT",
  "COMPLETE_PROJECT",
  "ONLINE_HANDLE_COMPLETED_POSTING",
]);

export function shouldBumpWorldPersistRevision(action: GameAction): boolean {
  return WORLD_PERSIST_ACTIONS.has(action.type);
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  let next = reduceGameState(state, action);
  if (next === state) return next;

  if (shouldBumpPersistRevision(action)) {
    const baseRev = Math.max(state.persistRevision ?? 0, next.persistRevision ?? 0);
    next = { ...next, persistRevision: baseRev + 1 };
  }
  if (shouldBumpWorldPersistRevision(action)) {
    const baseRev = Math.max(
      state.worldPersistRevision ?? 0,
      next.worldPersistRevision ?? 0,
    );
    next = { ...next, worldPersistRevision: baseRev + 1 };
  }
  return next;
}

const PERSIST_NEUTRAL_ACTIONS = new Set<GameAction["type"]>([
  "TICK",
  "LOAD",
  "SET_ONLINE_SESSION",
  "SET_ONLINE_CONNECTION_STATUS",
  "SET_ONLINE_RESET_GENERATION",
  "SET_ONLINE_SAVE_SESSION",
  "SYNC_SHARED_JOBS",
  "SYNC_COMPANY_PRESENCE",
  "SYNC_MARKET_LEADERBOARD",
  "SYNC_WORLD_BRANCHES",
  "SYNC_SHARED_WORLD_MAP_LAYOUT",
  "CLEAR_PENDING_SYNC",
  "MARK_POSTING_PAYOUT_DONE",
]);

function shouldBumpPersistRevision(action: GameAction): boolean {
  return !PERSIST_NEUTRAL_ACTIONS.has(action.type);
}

function reduceGameState(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "LOAD":
      if (isOnlineMode(action.state) || isOnlineMode(state)) {
        const now = Date.now();
        let merged = mergeOnlineRemoteState(state, action.state);
        if (!onlineLoadAlreadyCaughtUp(action.state, now)) {
          merged = finalizeOnlineSyncState(merged, now);
        }
        merged = applyOnlineDevRestrictions(merged);
        const layout = latestSharedWorldMapLayout();
        if (layout) {
          merged = applySharedWorldLayoutToGameState(merged, layout);
        }
        return merged;
      }
      return finalizeLoadedState(
        {
          ...action.state,
          onlineSession: action.state.onlineSession ?? state.onlineSession
},
        Date.now(),
      );

    case "SET_VIEW": {
      if (action.view === "logbook") {
        return {
          ...state,
          view: "secretary",
          secretaryPanel: "log",
          secretaryHubResume: "log",
          ...(action.logbookFilter !== undefined
            ? { logbookFilterId: action.logbookFilter }
            : {}),
          logbookHighlightEntryId: action.logbookHighlightEntryId ?? null,
          recruitFocusUnitId: null,
          jobFocusPostingId: null,
        };
      }

      const wasHome = isHomeHubActiveView(state.view);
      const willBeHome =
        action.view === "overview" || isHomeHubMainView(action.view);
      const homeHubResume: HomeHubResume =
        wasHome && !willBeHome
          ? snapshotHomeHubResume(state)
          : isHomeHubMainView(action.view)
            ? action.view
            : action.view === "overview"
              ? state.homePanel === "overview"
                ? "overview"
                : "landing"
              : state.homeHubResume;

      const wasSecretary = isSecretaryHubActiveView(state.view);
      const willBeSecretary =
        action.view === "secretary" || action.view === "office";
      const secretaryHubResume =
        wasSecretary && !willBeSecretary
          ? snapshotSecretaryHubResume(state)
          : action.view === "office"
            ? "job"
            : action.view === "secretary"
              ? state.secretaryPanel === "roster"
                ? "roster"
                : state.secretaryPanel === "log"
                  ? "log"
                  : state.secretaryPanel === "govProgram"
                    ? "govProgram"
                    : state.secretaryPanel === "marketResearch"
                      ? "marketResearch"
                      : "landing"
              : state.secretaryHubResume;

      let next: GameState = {
        ...state,
        view: action.view,
        homeHubResume,
        secretaryHubResume,
        ...(action.logbookFilter !== undefined
          ? { logbookFilterId: action.logbookFilter }
          : {}),
        recruitFocusUnitId:
          action.view === "recruitment"
            ? (action.recruitFocusUnitId ?? null)
            : null,
        logbookHighlightEntryId: null,
        jobFocusPostingId:
          action.view === "office"
            ? (action.jobFocusPostingId ?? null)
            : null,
        structureFocusStructureId:
          action.view === "operations"
            ? (action.structureFocusStructureId ?? null)
            : null,
        researchFocusResearchId:
          action.view === "research"
            ? (action.researchFocusResearchId ?? null)
            : null,
      };
      next =
        action.view === "world"
          ? govOnEnterWorldView(next)
          : next;
      next = govAfterStructureCoachViewChange(state, next);
      next = govAfterResearchDeptRndCoachViewChange(state, next);
      next = govAfterJobCoachViewChange(state, next);
      next = govAfterGrowthPathCoachViewChange(state, next);
      return govReconcileResearchCoachTarget(next);
    }

    case "CLEAR_JOB_FOCUS":
      return { ...state, jobFocusPostingId: null };

    case "SET_LOGBOOK_FILTER":
      return { ...state, logbookFilterId: action.filterId };

    case "CLEAR_LOGBOOK_HIGHLIGHT":
      return { ...state, logbookHighlightEntryId: null };

    case "CLEAR_ACTIVITY_LOG":
      return {
        ...state,
        activityLog: [],
        logbookHighlightEntryId: null
};

    case "DISMISS_JOB_REPORT": {
      const dismissed = state.dismissedJobReportIds ?? [];
      if (dismissed.includes(action.logEntryId)) {
        return state;
      }
      return govAfterDismissJobReport({
        ...state,
        dismissedJobReportIds: [...dismissed, action.logEntryId],
      });
    }

    case "CLEAR_ALL_JOB_REPORTS": {
      const dismissed = new Set(state.dismissedJobReportIds ?? []);
      for (const entry of state.activityLog) {
        if (
          entry.category === "job_complete" ||
          entry.category === "job_cancel"
        ) {
          dismissed.add(entry.id);
        }
      }
      return govAfterDismissJobReport({
        ...state,
        dismissedJobReportIds: [...dismissed],
      });
    }

    case "SECRETARY_SPEND_SKILL_POINT": {
      let next = spendSecretarySkillPoint(
        state,
        action.secretaryId,
        action.tree,
        action.nodeId,
      );
      if (next === state) return state;
      next = checkSecretarySkinOffers(next, state, action.secretaryId);
      return checkSecretaryRecruitmentMilestones(next, state);
    }

    case "SECRETARY_RESET_SKILL_RANKS": {
      const next = resetSecretarySkillRanks(state, action.secretaryId);
      return next === state ? state : next;
    }

    case "SECRETARY_SKIN_UNLOCK": {
      const entry = secretarySkinCatalogEntry(action.skinId);
      if (!entry.unlockable) return state;
      return commitSecretarySkinUnlock(state, action.skinId);
    }

    case "SECRETARY_SKIN_DEFER":
      return deferSecretarySkinOffer(state);

    case "SECRETARY_SKIN_RESUME":
      return resumeSecretarySkinOffer(state);

    case "SECRETARY_SKIN_EQUIP":
      return equipSecretarySkin(state, action.secretaryId, action.skinId);

    case "DEV_MAX_SECRETARY_PROGRESS": {
      if (isOnlineMode(state)) return state;
      const target = action.secretaryId ?? state.chiefOfStaffId;
      return devMaxSecretaryProgress(state, target);
    }

    case "SECRETARY_RECRUIT_COMMIT": {
      return commitSecretaryRecruitment(state);
    }

    case "SECRETARY_RECRUIT_ANIMATION_DONE": {
      return finishRecruitmentAnimation(state);
    }

    case "SECRETARY_RECRUIT_DISMISS": {
      return dismissSecretaryRecruitment(state);
    }

    case "SECRETARY_RECRUIT_RESUME": {
      return resumeSecretaryRecruitment(state);
    }

    case "SELECT_CHIEF_OF_STAFF": {
      if (!SECRETARY_IDS.includes(action.secretaryId)) return state;
      if (!secretaryVisibleOnRoster(
        secretaryById(action.secretaryId),
        state.secretaryUnlocks,
      )) {
        return state;
      }
      if (state.chiefOfStaffId === action.secretaryId) return state;
      let next = withDerivedStats({
        ...state,
        chiefOfStaffId: action.secretaryId,
      });
      return govOnChiefSelected(next);
    }

    case "SET_SECRETARY_PANEL": {
      let next: GameState = {
        ...state,
        view: "secretary",
        secretaryPanel: action.panel,
        secretaryHubResume:
          action.panel === "roster"
            ? "roster"
            : action.panel === "log"
              ? "log"
              : action.panel === "govProgram"
                ? "govProgram"
                : action.panel === "marketResearch"
                  ? "marketResearch"
                  : "landing",
        ...(action.logbookFilter !== undefined
          ? { logbookFilterId: action.logbookFilter }
          : {}),
        ...(action.logbookHighlightEntryId !== undefined
          ? { logbookHighlightEntryId: action.logbookHighlightEntryId }
          : {}),
      };
      if (action.panel === "govProgram") {
        next = govOnOpenGovProgram(next);
      }
      if (action.panel === "roster") {
        next = govOnOpenRoster(next);
      }
      return govAfterGrowthPathCoachViewChange(state, next);
    }

    case "GOV_ACCEPT_GROWTH":
      return govAcceptGrowthProgram(state);

    case "GOV_DECLINE_GROWTH":
      return govDeclineGrowthProgram(state);

    case "GOV_SKIP_CHARTER":
      return govSkipCharter(state);

    case "GOV_DISMISS_MODAL":
      return govDismissIntroModal(state);

    case "GOV_CLEAR_EXECUTIVE_CHARTER_FOCUS":
      return govClearExecutiveCharterFocus(state);

    case "GOV_ENSURE_GOVT_PROG_OPEN":
      if (state.secretaryPanel === "govProgram" && state.view === "secretary") {
        return govOnOpenGovProgram(state);
      }
      return govOpenGovProgramPanel(state);

    case "GOV_OPEN_SECRETARY_JOB_REPORTS":
      return govOpenSecretaryJobReportsTab(state);

    case "GOV_ENSURE_EXECUTIVE_ROSTER_COACH":
      return govEnsureExecutiveRosterCoach(state);

    case "GOV_RECONCILE_RESEARCH_COACH_TARGET":
      return govReconcileResearchCoachTarget(state);

    case "GOV_ENGAGE_CHARTER": {
      const officeId = action.officeId ?? resolveOfficeLocation(state);
      return govEngageCharter(state, officeId);
    }

    case "GOV_CLAIM_DAILY":
      return govClaimDailyQuest(state, action.now);

    case "GOV_MAP_SITE_INSPECTED":
      return govOnMapSiteInspected(state);

    case "GOV_START_MAP_COACH":
      return govStartMapCoach(state);

    case "GOV_ADVANCE_MAP_COACH_TIER":
      return govAdvanceMapCoachTier(state, action.postingId);

    case "GOV_MAP_JOB_FOCUSED":
      return govOnMapJobFocused(state, action.postingId);

    case "GOV_ADVANCE_MAP_DRAWER_COACH":
      return govAdvanceMapDrawerCoach(state);

    case "GOV_START_JOB_COACH":
      return govStartJobCoach(state);

    case "GOV_ON_JOB_SEND_FROM_MAP":
      return govOnJobSendFromMap(state, action.postingId);

    case "GOV_ADVANCE_JOB_ENGAGE_COACH":
      return govAdvanceJobEngageCoach(state);

    case "GOV_ADVANCE_MAP_TRAVEL_COACH":
      return govAdvanceMapTravelCoach(state);

    case "GOV_CANCEL_MAP_JOB_ENGAGE":
      return govCancelMapJobEngage(state);

    case "GOV_RESET_GROWTH_TRACK":
      return action.stepId
        ? govResetGrowthTrackAtStep(state, action.stepId)
        : govResetGrowthTrack(state);

    case "GOV_START_STRUCTURE_COACH":
      return govStartStructureCoach(state);

    case "GOV_RELEASE_STRUCTURE_COACH":
      return govReleaseStructureCoach(state);

    case "GOV_START_RECRUIT_COACH":
      return govStartRecruitCoach(state);

    case "GOV_ADVANCE_RECRUIT_COACH":
      return govAdvanceRecruitCoach(state);

    case "GOV_START_REPORT_COACH":
      return govStartReportCoach(state);

    case "GOV_START_RESEARCH_COACH":
      return govStartResearchCoach(state);

    case "GOV_START_BM_HIRED_COACH":
      return govStartBmHiredCoach(state);

    case "GOV_ADVANCE_GROWTH_PATH_COACH":
      return govAdvanceGrowthPathCoach(state);

    case "SET_HOME_PANEL": {
      const homeHubResume =
        action.panel === "overview" ? ("overview" as const) : ("landing" as const);
      let next: GameState = {
        ...state,
        view: "overview",
        homePanel: action.panel,
        homeHubResume,
      };
      next = govAfterStructureCoachViewChange(state, next);
      return govAfterResearchDeptRndCoachViewChange(state, next);
    }

    case "GO_HOME_LANDING": {
      let next: GameState = {
        ...state,
        view: "overview" as const,
        homePanel: "landing" as const,
        homeHubResume: "landing" as const,
      };
      next = govAfterStructureCoachViewChange(state, next);
      return govAfterResearchDeptRndCoachViewChange(state, next);
    }

    case "RESTORE_HOME_HUB": {
      const target = state.homeHubResume;
      let next: GameState;
      if (target === "landing") {
        next = {
          ...state,
          view: "overview",
          homePanel: "landing",
        };
      } else if (target === "overview") {
        next = {
          ...state,
          view: "overview",
          homePanel: "overview",
        };
      } else {
        next = {
          ...state,
          view: target,
        };
      }
      next = govAfterStructureCoachViewChange(state, next);
      return govAfterResearchDeptRndCoachViewChange(state, next);
    }

    case "GO_SECRETARY_LANDING": {
      const next: GameState = {
        ...state,
        view: "secretary",
        secretaryPanel: "landing",
        secretaryHubResume: "landing",
      };
      return govOnSecretaryLandingAfterRosterCoach(next);
    }

    case "RESTORE_SECRETARY_HUB": {
      const target = state.secretaryHubResume;
      if (target === "job") {
        return { ...state, view: "office" };
      }
      if (target === "roster") {
        return govEnsureExecutiveRosterCoach({
          ...state,
          view: "secretary",
          secretaryPanel: "roster",
        });
      }
      if (target === "log") {
        return {
          ...state,
          view: "secretary",
          secretaryPanel: "log",
        };
      }
      if (target === "govProgram") {
        return govOnOpenGovProgram({
          ...state,
          view: "secretary",
          secretaryPanel: "govProgram",
        });
      }
      if (target === "marketResearch") {
        return {
          ...state,
          view: "secretary",
          secretaryPanel: "marketResearch",
        };
      }
      return {
        ...state,
        view: "secretary",
        secretaryPanel: "landing",
      };
    }

    case "DISMISS_OFFLINE_SUMMARY":
      if (!state.pendingOfflineSummary) return state;
      return { ...state, pendingOfflineSummary: null };

    case "DISMISS_COMPLETION_ALERT": {
      const pending = state.pendingCompletionAlerts ?? [];
      if (!pending.some((alert) => alert.id === action.alertId)) {
        return state;
      }
      return {
        ...state,
        pendingCompletionAlerts: pending.filter(
          (alert) => alert.id !== action.alertId,
        )
};
    }

    case "SELECT_OFFICE": {
      if (action.officeId === "all" && !hasBranchOffices(state)) {
        return state;
      }
      if (
        action.officeId !== "all" &&
        action.officeId !== "hq" &&
        isBranchOfficeId(action.officeId) &&
        !branchSiteForOfficeId(state, action.officeId)
      ) {
        return state;
      }
      if (
        action.officeId === "hq" ||
        (action.officeId !== "all" && isBranchOfficeId(action.officeId))
      ) {
        return {
          ...state,
          selectedOffice: action.officeId,
          lastSelectedOffice: action.officeId
};
      }
      return { ...state, selectedOffice: "all" };
    }

    case "SELECT_TOWER":
      return { ...state, selectedTowerId: action.towerId };

    case "SELECT_COMMERCIAL_HEX":
      return { ...state, selectedCommercialHex: action.coord };

    case "SEND_BRANCH_ESTABLISH": {
      const { coord, padIndex, fromOfficeId, openingCost, branchName } = action;
      const now = Date.now();
      const applied = applySendBranchEstablishment(state, {
        coord,
        padIndex,
        fromOfficeId,
        openingCost,
        plannedBranchName: branchName,
        now,
      });
      if (!applied) return state;
      return processBranchEstablishmentTransits(applied, now);
    }

    case "CANCEL_BRANCH_ESTABLISHMENT":
      return cancelBranchEstablishment(state, action.transitId);

    case "SYNC_WORLD_BRANCHES":
      return withDerivedStats({
        ...state,
        branchSites: action.branchSites,
        worldBranchNameSeq: action.worldBranchNameSeq,
      });

    case "SYNC_SHARED_WORLD_MAP_LAYOUT": {
      const settings = applySharedWorldMapSettings(
        state.settings,
        action.layout ?? undefined,
      );
      if (settings === state.settings) return state;
      return { ...state, settings };
    }

    case "SET_ACTIVE_OFFICE": {
      const now = Date.now();
      if (now < state.officeSwitchAvailableAt) return state;
      const officeId = action.officeId;
      if (isBranchOfficeId(officeId) && !branchSiteForOfficeId(state, officeId)) {
        return state;
      }
      const cooldownMs = 24 * 60 * 60 * 1000;
      return {
        ...state,
        selectedOffice: officeId,
        lastSelectedOffice: officeId,
        officeSwitchAvailableAt: now + cooldownMs,
        settings: {
          ...state.settings,
          mapMainOffice: officeId === "hq" ? "hq" : "branch",
          mapReferenceOfficeId: officeId,
        },
      };
    }

    case "ESTABLISH_BRANCH": {
      const pick = action.coord ?? state.selectedCommercialHex;
      const site = pick ? commercialSiteAt(pick, state.settings) : undefined;
      if (!site || !pick) return state;

      const slotIndex = Math.min(
        normalizeCommercialLotBranchSlots(site.branchSlots).length - 1,
        Math.max(0, action.slotIndex ?? 0),
      );
      if (!canEstablishBranchPad(state, site.id, slotIndex, pick)) return state;

      const openingCost = branchOpeningCostForPad(site.id, slotIndex);
      const now = Date.now();
      const applied = applySendBranchEstablishment(state, {
        coord: pick,
        padIndex: slotIndex,
        fromOfficeId: "hq",
        openingCost,
        plannedBranchName: action.branchName,
        now,
      });
      if (!applied) return state;
      return processBranchEstablishmentTransits(
        { ...applied, selectedOffice: "all" },
        now,
      );
    }

    case "RENAME_BRANCH": {
      const officeId =
        action.officeId ??
        (isBranchOfficeId(state.lastSelectedOffice)
          ? state.lastSelectedOffice
          : null);
      if (!officeId || !isBranchOfficeId(officeId)) return state;
      const site = branchSiteForOfficeId(state, officeId);
      if (!site || !isBranchOwnedByActivePlayer(site, state)) return state;
      const name = action.name.trim().slice(0, 48);
      if (!name) return state;
      return {
        ...state,
        branchSites: state.branchSites.map((s) =>
          branchOfficeIdForSite(s) === officeId ? { ...s, name } : s,
        ),
        worldPersistRevision: (state.worldPersistRevision ?? 0) + 1,
      };
    }

    case "UPDATE_SETTINGS": {
      const patch = isOnlineMode(state)
        ? (() => {
            const { ignoreCosts: _c, ignoreTimers: _t, ...rest } =
              action.settings;
            return { ...rest };
          })()
        : action.settings;
      const settings = { ...state.settings, ...patch };
      if (patch.uiScale !== undefined) {
        settings.uiScale = clampUiScale(patch.uiScale);
      }
      const next = {
        ...state,
        settings
};
      if (action.settings.ignoreTimers !== undefined) {
        const now = Date.now();
        const finalized = finalizeLoadedState(next, now);
        return processBranchEstablishmentTransits(finalized, now);
      }
      return next;
    }

    case "UPDATE_PLAYER_NOTES":
      return { ...state, playerNotes: action.notes };

    case "TICK": {
      const now = action.now;
      const deltaSec = (now - state.lastTickAt) / 1000;
      if (deltaSec <= 0) return state;

      const advanced = advanceSimulatedTime(state, {
        productionDeltaSec: deltaSec,
        eventNow: now,
        lastTickAt: now,
      });
      return govAfterSimulatedTime(state, advanced);
    }

    case "DEV_SKIP_TIME": {
      if (isOnlineMode(state)) return state;
      const skipped = devSkipTime(state, action.minutes);
      return govAfterSimulatedTime(state, skipped);
    }

    case "DEV_REMOVE_BRANCH": {
      const removed = removeBranchOfficeForDev(state, action.officeId);
      return removed ?? state;
    }

    case "BUY_STRUCTURE": {
      const def = getStructureDef(action.structureId);
      if (!isStructureUnlocked(state, action.structureId)) return state;
      const projected = projectedStructureLevels(
        state,
        action.locationId,
      )[action.structureId];
      if (projected >= def.maxLevel) return state;
      if (isStructureQueueFull(state, action.locationId)) {
        return state;
      }
      if (!canBuildStructure(state, action.locationId, action.structureId)) {
        return state;
      }
      const cost = structureCost(state, action.locationId, action.structureId);
      if (!canAffordAtOffice(state, action.locationId, cost)) return state;
      const spentSnapshot = cloneResourceCost(cost) ?? cost;
      let next = applyOfficeCost(state, action.locationId, cost);

      const targetLevel = projected + 1;
      const buildMs = structureBuildTimeMs(action.structureId, targetLevel);
      const queue = [...next.structureQueues[action.locationId]];
      const now = Date.now();
      const queuedJobId = newQueueJobId();
      queue.push({
        id: queuedJobId,
        structureId: action.structureId,
        targetLevel,
        spentCost: spentSnapshot,
        startedAt: queue.length === 0 ? now : null,
        completesAt:
          queue.length === 0
            ? scheduleTimerAt(next, now, buildMs)
            : null
});
      next.structureQueues[action.locationId] = queue;
      const buildHours =
        getStructureLevelRow(action.structureId, targetLevel)?.buildTimeHours ??
        0;
      const isExpansion =
        action.structureId === OFFICE_EXPANSION_STRUCTURE_ID;
      return govAfterStructureQueueChange(
        appendActivityLogs(next, [
          {
            category: "structure_upgrade",
            summary: isExpansion
              ? `Queued ${def.name} at ${officeSiteLabel(next, action.locationId)}`
              : `Queued ${def.name} at ${officeSiteLabel(next, action.locationId)}`,
            officeId: action.locationId,
            spent: spentSnapshot,
            impacts: [
              `Queue ${queue.length}/${MAX_STRUCTURE_QUEUE}`,
              queue.length === 1
                ? `Build time ${buildHours} game hr (real-time)`
                : "Waiting behind earlier queued builds",
            ],
          },
        ]),
        action.locationId,
        { jobId: queuedJobId, structureId: action.structureId },
      );
    }

    case "CANCEL_STRUCTURE_JOB": {
      const queue = state.structureQueues[action.locationId];
      const index = queue.findIndex((j) => j.id === action.jobId);
      if (index < 0) return state;
      const job = queue[index];
      const spent =
        job.spentCost ??
        structureUpgradeCostForTargetLevel(
          job.structureId,
          job.targetLevel ??
            projectedStructureLevels(state, action.locationId)[
              job.structureId
            ] + 1,
        );
      const refund = cancelRefundFromSpent(spent);
      const def = getStructureDef(job.structureId);
      let next = applyOfficeRefund(state, action.locationId, refund);
      next = structuredClone(next);
      next.structureQueues[action.locationId] = queue.filter(
        (j) => j.id !== action.jobId,
      );
      return appendActivityLogs(withDerivedStats(next), [
        {
          category: "structure_cancel",
          summary: `Cancelled ${def.name} at ${officeSiteLabel(next, action.locationId)}`,
          officeId: action.locationId,
          ...queueCancelLogFields(spent, refund)
},
      ]);
    }

    case "DOWNGRADE_STRUCTURE": {
      if (
        !canSellStructureLevel(
          state,
          action.locationId,
          action.structureId,
        )
      ) {
        return state;
      }
      const level =
        state.structureLevelsByLocation[action.locationId][action.structureId];
      const def = getStructureDef(action.structureId);
      const refund = structureSellRefundCost(action.structureId, level);
      const powerRefund = refund.electricity ?? 0;
      const resourceRefund = { ...refund };
      delete resourceRefund.electricity;

      const next = structuredClone(state);
      next.structureLevelsByLocation[action.locationId][action.structureId] -= 1;
      next.resources = addResources(next.resources, resourceRefund);
      if (powerRefund > 0) {
        next.locationStats[action.locationId].powerUsed = Math.max(
          0,
          next.locationStats[action.locationId].powerUsed - powerRefund,
        );
      }
      const updated = withDerivedStats(next);
      const newLevel =
        updated.structureLevelsByLocation[action.locationId][action.structureId];
      const gained: ResourceCost = { ...refund };
      return appendActivityLogs(updated, [
        {
          category: "structure_sell",
          summary: `Sold ${def.name} level at ${officeSiteLabel(next, action.locationId)}`,
          officeId: action.locationId,
          gained,
          impacts: [
            `Now level ${newLevel}`,
            powerRefund > 0
              ? `${powerRefund} Power returned to site pool`
              : "Office space freed at site",
          ]
},
      ]);
    }

    case "BUY_RESEARCH": {
      const officeId = resolveOfficeLocation(
        state,
        action.officeId,
      );
      const def = getResearchDef(action.researchId);
      if (!isResearchUnlocked(state, def)) return state;
      const projected = projectedResearchLevels(state)[action.researchId];
      if (projected >= def.maxLevel) return state;
      if (isResearchQueueFull(state, officeId)) return state;
      const cost = researchCost(state, action.researchId);
      if (!canAffordAtOffice(state, officeId, cost)) return state;
      const spentSnapshot = cloneResourceCost(cost) ?? cost;
      let next = applyOfficeCost(state, officeId, cost);
      const targetLevel = projected + 1;
      const buildMs = researchBuildTimeMs(action.researchId, targetLevel);
      const queue = [...(next.researchQueues[officeId] ?? [])];
      const now = Date.now();
      queue.push({
        id: newQueueJobId(),
        researchId: action.researchId,
        officeId,
        targetLevel,
        spentCost: spentSnapshot,
        startedAt: queue.length === 0 ? now : null,
        completesAt:
          queue.length === 0 ? scheduleTimerAt(next, now, buildMs) : null
});
      next.researchQueues = { ...next.researchQueues, [officeId]: queue };
      const buildHours = buildMs / (3600 * 1000);
      const queuedJob = queue[queue.length - 1];
      return govAfterResearchQueue(
        appendActivityLogs(next, [
          {
            category: "research",
            summary: `Queued ${def.name} at ${officeSiteLabel(next, officeId)}`,
            officeId,
            spent: spentSnapshot,
            impacts: [
              `Queue ${queue.length}/${MAX_RESEARCH_QUEUE}`,
              queue.length === 1
                ? `Research time ${buildHours.toFixed(2)} game hr (real-time)`
                : "Waiting behind earlier queued research",
            ],
          },
        ]),
        officeId,
        queuedJob ? { jobId: queuedJob.id } : undefined,
      );
    }

    case "CANCEL_RESEARCH_JOB": {
      const queue = state.researchQueues[action.officeId] ?? [];
      const job = queue.find((j) => j.id === action.jobId);
      if (!job) return state;
      const spent = job.spentCost ?? {};
      const refund = cancelRefundFromSpent(spent);
      const def = getResearchDef(job.researchId);
      let next = applyOfficeRefund(state, action.officeId, refund);
      next = structuredClone(next);
      next.researchQueues = {
        ...next.researchQueues,
        [action.officeId]: queue.filter((j) => j.id !== action.jobId)
};
      return appendActivityLogs(next, [
        {
          category: "research_cancel",
          summary: `Cancelled ${def.name} at ${officeSiteLabel(next, action.officeId)}`,
          officeId: action.officeId,
          ...queueCancelLogFields(spent, refund)
},
      ]);
    }

    case "RECRUIT_CONTRACTOR": {
      if (state.selectedOffice === "all") return state;
      const inner = gameReducer(state, {
        type: "START_RECRUITMENT",
        officeId: state.selectedOffice,
        unitId: action.unitId,
        count: 1
});
      return inner;
    }

    case "START_RECRUITMENT": {
      const count = Math.floor(action.count);
      if (count < 1 || count > MAX_RECRUIT_BATCH) return state;
      const { officeId, unitId } = action;
      if (unitId === "branch_manager" && !branchManagementResearched(state)) {
        return state;
      }
      if (isRecruitmentQueueFull(state, officeId)) return state;
      const officeJobs = recruitmentJobsForOffice(state, officeId);
      if (officeJobs.some((j) => j.unitId === unitId)) return state;
      const cost = recruitBatchCostForState(state, officeId, unitId, count);
      if (!canAffordAtOffice(state, officeId, cost)) return state;

      const now = Date.now();
      const active = officeJobs.length === 0;
      const spentSnapshot = cloneResourceCost(cost) ?? cost;
      const job = {
        id: newQueueJobId(),
        officeId,
        unitId,
        count,
        spentCost: spentSnapshot,
        startedAt: active ? now : null,
        completesAt: active
          ? scheduleTimerAt(
              state,
              now,
              recruitmentOrderDurationMsForState(state, officeId, count),
            )
          : null
};
      const merged = setRecruitmentJobsForOffice(
        applyOfficeCost(state, officeId, cost),
        officeId,
        [...officeJobs, job],
      );

      const unit = unitDefinition(unitId);
      const orderHours = recruitmentOrderBuildTimeHours(count);
      return govAfterRecruitmentQueueChange(
        appendActivityLogs(merged, [
          {
            category: "recruit",
            summary: `Queued order: ${count}× ${unit.name} at ${officeSiteLabel(merged, officeId)}`,
            officeId,
            spent: spentSnapshot,
            impacts: [
              `Queue ${officeJobs.length + 1}/${MAX_RECRUIT_QUEUE} orders`,
              active
              ? `Arrives in ${formatQueueTimeHours(orderHours)}`
              : "Waiting behind earlier orders",
            ],
          },
        ]),
        officeId,
        { jobId: job.id },
      );
    }

    case "CANCEL_RECRUITMENT_JOB": {
      const job = state.recruitmentJobs.find((j) => j.id === action.jobId);
      if (!job) return state;
      const spent = job.spentCost ?? {};
      const refund = recruitmentCancelRefund(spent, job);
      const unit = unitDefinition(job.unitId);
      let next = applyOfficeRefund(state, job.officeId, refund);
      next = structuredClone(next);
      const officeJobs = recruitmentJobsForOffice(next, job.officeId).filter(
        (j) => j.id !== action.jobId,
      );
      next = setRecruitmentJobsForOffice(next, job.officeId, officeJobs);
      return appendActivityLogs(next, [
        {
          category: "recruit_cancel",
          summary: `Cancelled hire: ${job.count ?? 1}× ${unit.name} at ${officeSiteLabel(next, job.officeId)}`,
          officeId: job.officeId,
          ...queueCancelLogFields(spent, refund)
},
      ]);
    }

    case "START_CONTRACTOR_TRANSFER": {
      const { from, to, unitId } = action;
      const count = action.count ?? 1;
      if (from === to || count < 1) return state;
      if (isBranchOfficeId(from) && !branchSiteForOfficeId(state, from)) {
        return state;
      }
      if (isBranchOfficeId(to) && !branchSiteForOfficeId(state, to)) {
        return state;
      }
      if (unitAvailableAt(state, from, unitId) < count) {
        return state;
      }
      const travelHexes = contractorTransferTravelHexes(
        state,
        from,
        to,
        unitId,
        count,
      );
      const supplyCost = contractorTransferSupplyCost(
        state,
        from,
        to,
        unitId,
        count,
      );
      if (!canAffordAtOffice(state, from, { supply: supplyCost })) {
        return state;
      }

      const now = Date.now();
      let next = structuredClone(state);
      if (supplyCost > 0) {
        next = applyOfficeCost(next, from, { supply: supplyCost });
      }
      next.contractorsByLocation[from][unitId] -= count;
      next.contractorTransfers.push({
        id: `${now}-${from}-${to}-${unitId}-${Math.random().toString(36).slice(2, 9)}`,
        from,
        to,
        unitId,
        count,
        arrivesAt: scheduleTimerAt(
          state,
          now,
          contractorTransferDurationMs(state, from, to, unitId, count),
        )
});
      const unit = unitDefinition(unitId);
      const travelSec =
        contractorTransferDurationMs(state, from, to, unitId, count) / 1000;
      return appendActivityLogs(next, [
        {
          category: "transfer",
          summary: `Relocated ${count}× ${unit.name} toward ${officeSiteLabel(next, to)}`,
          officeId: from,
          impacts: [
            `Left ${officeSiteLabel(next, from)}`,
            `${travelHexes} hex · ${travelSec}s`,
            supplyCost > 0 ? `${supplyCost} supply` : null,
          ].filter((line): line is string => Boolean(line))
},
      ]);
    }

    case "ENGAGE_JOB": {
      if (
        govEngageLockActive(state) &&
        !govGrowthJobTutorialEngage(state, action.postingId)
      ) {
        return state;
      }
      const now = Date.now();
      const before = state.jobEngagements.length;
      let next = engageJobPosting(
        state,
        action.postingId,
        action.crewAssigned,
        now,
        action.teamLeadSecretaryId,
      );
      if (next.jobEngagements.length <= before) return state;
      next = govAfterEngageJob(next);
      const engagement = next.jobEngagements[next.jobEngagements.length - 1];
      const def = jobDefinitionForEngagement(state, engagement);
      const travelHexes = jobTravelHexesToCoord(
        state,
        engagement.officeId,
        jobSiteCoordForDefinition(def),
      );
      const travelSupply = roundTripTravelSupplyCost(
        travelHexes,
        totalAssigned(engagement.crewAssigned),
      );
      return appendActivityLogs(next, [
        {
          category: "job_engage",
          summary: `Engaged: ${def.title}`,
          officeId: engagement.officeId,
          spent: travelSupply > 0 ? { supply: travelSupply } : undefined,
          impacts: [
            formatAssignmentSummary(engagement.crewAssigned),
            travelSupply > 0
              ? `${travelSupply} supply · ${travelHexes} hex round trip`
              : `${travelHexes} hex round trip`,
            "Crew en route — work starts on arrival",
            `Shift ~${Math.round(jobWorkDurationSec(state, def.durationSec) / 3600)} hr once on site`,
          ]
},
      ]);
    }

    case "CANCEL_JOB_ENGAGEMENT": {
      const now = Date.now();
      return cancelJobEngagement(state, action.engagementId, now);
    }

    case "START_INTEL_TRIP":
      return startIntelTrip(
        state,
        action.postingId,
        action.crewAssigned,
        Date.now(),
      );

    case "START_PRIVATE_SCOUT":
      return startPrivateScout(
        state,
        action.crewAssigned,
        action.hours,
        action.tierPref,
        Date.now(),
      );

    case "RECALL_INTEL_TRIP":
      return recallIntelTrip(state, action.tripId, Date.now());

    case "DISMISS_INTEL_REPORT":
      return dismissIntelReport(state, action.reportId);

    case "START_PROJECT":
    case "COMPLETE_PROJECT":
      return state;

    case "SYNC_SHARED_JOBS":
      return {
        ...state,
        jobPostings: action.jobPostings
};

    case "SYNC_COMPANY_PRESENCE":
      return {
        ...state,
        companyPresence: canonicalCompanyPresenceMap(
          action.companyPresence,
          state.settings,
        ),
      };

    case "SYNC_MARKET_LEADERBOARD":
      return {
        ...state,
        marketLeaderboard: action.marketLeaderboard,
      };

    case "SET_ONLINE_SESSION":
      return applyOnlineDevRestrictions({
        ...state,
        onlineSession: action.session
});

    case "SET_ONLINE_CONNECTION_STATUS":
      return {
        ...state,
        onlineConnectionStatus: action.status
};

    case "SET_ONLINE_RESET_GENERATION":
      return {
        ...state,
        onlineResetGeneration: action.generation
};

    case "SET_ONLINE_SAVE_SESSION":
      return {
        ...state,
        onlineSaveSessionId: action.sessionId
};

    case "SYNC_POLICE_PRECINCT": {
      const charges = Math.max(0, Math.floor(action.policePrecinctCharges));
      const aura =
        action.policeAuraExpiresAt == null || action.policeAuraExpiresAt <= 0
          ? null
          : action.policeAuraExpiresAt;
      if (
        state.policePrecinctCharges === charges &&
        (state.policeAuraExpiresAt ?? null) === aura
      ) {
        return state;
      }
      return {
        ...state,
        policePrecinctCharges: charges,
        policeAuraExpiresAt: aura,
      };
    }

    case "ONLINE_HANDLE_COMPLETED_POSTING":
      return handleOnlinePostingCompleted(
        state,
        action.postingId,
        action.now,
      );

    case "MARK_POSTING_PAYOUT_DONE":
      if (state.completedPostingPayouts?.includes(action.postingId)) {
        return state;
      }
      return {
        ...state,
        completedPostingPayouts: [
          ...(state.completedPostingPayouts ?? []),
          action.postingId,
        ]
};

    case "CLEAR_PENDING_SYNC": {
      const idx = state.jobEngagements.findIndex(
        (e) => e.id === action.engagementId,
      );
      if (idx < 0) return state;
      const engagement = state.jobEngagements[idx];
      const remaining = Math.max(
        0,
        (engagement.pendingSyncUnitHours ?? 0) - action.hours,
      );
      const next = structuredClone(state);
      next.jobEngagements[idx] = {
        ...engagement,
        pendingSyncUnitHours: remaining
};
      return next;
    }

    default:
      return state;
  }
}

export function createGameState(): GameState {
  return createInitialState();
}

