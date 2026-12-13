import { useEffect, useState, type Dispatch } from "react";
import {
  RESEARCH,
  RESEARCH_CATEGORY_LABELS,
  RESEARCH_CATEGORY_ORDER,
  canAffordAtOffice,
  isResearchQueueFull,
  isResearchQueued,
  isResearchUnlocked,
  MAX_RESEARCH_QUEUE,
  projectedResearchLevels,
  researchDisplayDescription,
  researchJobsAtOffice,
} from "../game/constants";
import { researchCost } from "../game/engine";
import { researchBuildTimeHours } from "../game/researchBalance";
import {
  researchCompletedResultLines,
  researchUpgradePreviewLines,
} from "../game/researchPreview";
import { formatQueueTimeHours } from "../game/timers";
import {
  formatPreviewDelta,
  formatPreviewText,
  formatCompactBonus,
} from "./upgradePreviewFormat";
import { ProgressionCatalogInfoDialog } from "./ProgressionCatalogInfoDialog";
import { ProgressionCatalogToolbar } from "./ProgressionCatalogToolbar";
import { GovProgramLiveCue } from "./GovProgramLiveCue";
import {
  govResearchCoachPickActive,
  govResearchCoachQueueTargetId,
} from "../game/govProgram";
import { GovProgramResearchQueueIntro } from "./GovProgramResearchQueueIntro";
import { ProgressionTabStickyChrome } from "./ProgressionTabStickyChrome";
import { CompactQueueHeading } from "./CompactQueueHeading";
import { StructureCostLine } from "./StructureCostLine";
import { TabPortraitLayout } from "./TabPortraitLayout";
import { HubSyncedTabBackground } from "./HubSyncedTabBackground";
import { HubSyncedTabScrollBody } from "./HubSyncedTabScrollBody";
import {
  RESEARCH_RESOURCES_CATEGORY_BANNER,
  researchResourcesPortrait,
} from "../game/researchResourcesArt";
import {
  RESEARCH_PAYOUTS_CATEGORY_BANNER,
  researchPayoutsPortrait,
} from "../game/researchPayoutsArt";
import {
  RESEARCH_DISCOVER_CATEGORY_BANNER,
  researchDiscoverPortrait,
} from "../game/researchDiscoverArt";
import {
  RESEARCH_OPERATIONS_CATEGORY_BANNER,
  researchOperationsPortrait,
} from "../game/researchOperationsArt";
import { officeDisplayName, ownedOfficeIds } from "../game/mapWorld";
import {
  getResearchCategoryOpen,
  setResearchCategoryOpen,
} from "../game/officeCategoryOpen";
import { researchProgressionLockNav } from "../game/progressionLockNav";
import { scrollProgressionCardIntoViewWhenReady } from "../utils/progressionFocusScroll";
import {
  isAllOfficesSelected,
  resolveOfficeLocation,
} from "../game/officeSelection";
import { ProgressionDetailDialog } from "./ProgressionDetailDialog";
import { buildResearchDetailModel } from "./progressionDetailModel";
import {
  ProgressionCategorySection,
  ProgressionMaxedCard,
  ProgressionNameButton,
} from "./progressionUi";
import { SceneBanner } from "./SceneBanner";
import { StructureCardPortrait } from "./StructureCardPortrait";
import { ProgressionCardPortraitColumn } from "./ProgressionCardPortraitColumn";
import { ProgressionLockRequirements } from "./ProgressionLockRequirements";
import { ResearchQueueList } from "./StructureBuildQueueList";
import type {
  GameAction,
  GameState,
  OfficeLocationId,
  ResearchCategory,
  ResearchDefinition,
} from "../game/types";

interface ResearchViewProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
}

const RESEARCH_CATEGORY_SCENE: Record<
  ResearchCategory,
  {
    src: string;
    storageKey: string;
    panZoomFactor: number;
    focalYPercent?: number;
    focalXPercent?: number;
  }
> = {
  resources: {
    src: RESEARCH_RESOURCES_CATEGORY_BANNER.src,
    storageKey: RESEARCH_RESOURCES_CATEGORY_BANNER.storageKey,
    panZoomFactor: RESEARCH_RESOURCES_CATEGORY_BANNER.crop.panZoomFactor,
    focalYPercent: RESEARCH_RESOURCES_CATEGORY_BANNER.crop.focalYPercent,
    focalXPercent: RESEARCH_RESOURCES_CATEGORY_BANNER.crop.focalXPercent,
  },
  mult: {
    src: RESEARCH_PAYOUTS_CATEGORY_BANNER.src,
    storageKey: RESEARCH_PAYOUTS_CATEGORY_BANNER.storageKey,
    panZoomFactor: RESEARCH_PAYOUTS_CATEGORY_BANNER.crop.panZoomFactor,
    focalYPercent: RESEARCH_PAYOUTS_CATEGORY_BANNER.crop.focalYPercent,
    focalXPercent: RESEARCH_PAYOUTS_CATEGORY_BANNER.crop.focalXPercent,
  },
  discover: {
    src: RESEARCH_DISCOVER_CATEGORY_BANNER.src,
    storageKey: RESEARCH_DISCOVER_CATEGORY_BANNER.storageKey,
    panZoomFactor: RESEARCH_DISCOVER_CATEGORY_BANNER.crop.panZoomFactor,
    focalYPercent: RESEARCH_DISCOVER_CATEGORY_BANNER.crop.focalYPercent,
    focalXPercent: RESEARCH_DISCOVER_CATEGORY_BANNER.crop.focalXPercent,
  },
  unlock: {
    src: RESEARCH_OPERATIONS_CATEGORY_BANNER.src,
    storageKey: RESEARCH_OPERATIONS_CATEGORY_BANNER.storageKey,
    panZoomFactor: RESEARCH_OPERATIONS_CATEGORY_BANNER.crop.panZoomFactor,
    focalYPercent: RESEARCH_OPERATIONS_CATEGORY_BANNER.crop.focalYPercent,
    focalXPercent: RESEARCH_OPERATIONS_CATEGORY_BANNER.crop.focalXPercent,
  },
};

function isResearchCompleted(
  state: GameState,
  research: ResearchDefinition,
): boolean {
  return state.researchLevels[research.id] >= research.maxLevel;
}

export function ResearchView({ state, dispatch }: ResearchViewProps) {
  const showAll = isAllOfficesSelected(state.selectedOffice);
  const office: OfficeLocationId = resolveOfficeLocation(state);
  const actionsLocked = showAll;
  const researchQueue = researchJobsAtOffice(state, office);
  const queueFull = isResearchQueueFull(state, office);
  const projected = projectedResearchLevels(state);
  const now = Date.now();
  const [hideCompleted, setHideCompleted] = useState(false);
  const [tabInfoOpen, setTabInfoOpen] = useState(false);
  const [detailResearch, setDetailResearch] = useState<ResearchDefinition | null>(
    null,
  );
  const researchQueueIntro =
    state.govProgram?.pendingModal === "research_queue_intro";
  const researchQueueCoachJobId =
    state.govProgram?.structureQueueCoachJobId ?? null;
  const [categoryOpen, setCategoryOpen] = useState<
    Partial<Record<ResearchCategory, boolean>>
  >(() => {
    const seeded: Partial<Record<ResearchCategory, boolean>> = {};
    for (const category of RESEARCH_CATEGORY_ORDER) {
      const remembered = getResearchCategoryOpen(office, category);
      if (remembered !== undefined) seeded[category] = remembered;
    }
    return seeded;
  });
  const researchCompletedCount = RESEARCH.filter((research) =>
    isResearchCompleted(state, research),
  ).length;
  const researchTotalCount = RESEARCH.length;
  const progressLabel = `${researchCompletedCount}/${researchTotalCount} completed`;

  useEffect(() => {
    const seeded: Partial<Record<ResearchCategory, boolean>> = {};
    for (const category of RESEARCH_CATEGORY_ORDER) {
      const remembered = getResearchCategoryOpen(office, category);
      if (remembered !== undefined) seeded[category] = remembered;
    }
    setCategoryOpen(seeded);
  }, [office]);

  useEffect(() => {
    dispatch({ type: "GOV_RECONCILE_RESEARCH_COACH_TARGET" });
  }, [dispatch]);

  const focusResearchId = state.researchFocusResearchId ?? null;
  const focusResearchCategory = focusResearchId
    ? (RESEARCH.find((r) => r.id === focusResearchId)?.category ?? null)
    : null;
  const focusCategoryReady =
    focusResearchCategory != null &&
    categoryOpen[focusResearchCategory] === true;

  useEffect(() => {
    if (!focusResearchId || !focusResearchCategory) return;
    setCategoryOpen((prev) => ({ ...prev, [focusResearchCategory]: true }));
    setResearchCategoryOpen(office, focusResearchCategory, true);
  }, [focusResearchId, focusResearchCategory, office]);

  useEffect(() => {
    if (!focusResearchId || !focusCategoryReady) return;

    const cancelScroll = scrollProgressionCardIntoViewWhenReady(
      `research-card-${focusResearchId}`,
      { align: "comfortable" },
    );
    const clearId = window.setTimeout(() => {
      dispatch({
        type: "SET_VIEW",
        view: "research",
        researchFocusResearchId: null,
      });
    }, 2800);
    return () => {
      cancelScroll();
      window.clearTimeout(clearId);
    };
  }, [focusResearchId, focusCategoryReady, dispatch]);

  const researchCoachTargetId = govResearchCoachQueueTargetId(state);
  const researchCoachCategory = researchCoachTargetId
    ? (RESEARCH.find((r) => r.id === researchCoachTargetId)?.category ?? null)
    : null;
  const researchCoachCategoryReady =
    researchCoachCategory != null &&
    categoryOpen[researchCoachCategory] === true;

  useEffect(() => {
    if (!researchCoachTargetId || !researchCoachCategory) return;
    setCategoryOpen((prev) => ({ ...prev, [researchCoachCategory]: true }));
    setResearchCategoryOpen(office, researchCoachCategory, true);
  }, [researchCoachTargetId, researchCoachCategory, office]);

  useEffect(() => {
    if (!researchCoachTargetId || !researchCoachCategoryReady) return;

    const anchorId = `gov-coach-anchor-research-queue-${researchCoachTargetId}`;
    const cancelAnchor = scrollProgressionCardIntoViewWhenReady(anchorId, {
      align: "comfortable",
      behavior: "auto",
    });
    const cancelCard = scrollProgressionCardIntoViewWhenReady(
      `research-card-${researchCoachTargetId}`,
      { align: "comfortable", behavior: "auto" },
    );
    return () => {
      cancelAnchor();
      cancelCard();
    };
  }, [researchCoachTargetId, researchCoachCategoryReady, hideCompleted]);

  function openResearchDetail(research: ResearchDefinition) {
    setDetailResearch(research);
  }

  function collapseAllResearchCategories() {
    for (const category of RESEARCH_CATEGORY_ORDER) {
      setResearchCategoryOpen(office, category, false);
    }
    setCategoryOpen((prev) => {
      const next = { ...prev };
      for (const category of RESEARCH_CATEGORY_ORDER) {
        next[category] = false;
      }
      return next;
    });
  }

  function renderResearchCard(research: ResearchDefinition) {
    const focused = focusResearchId === research.id;
    const lockLines = researchProgressionLockNav(state, research);
    const portraitArt =
      researchResourcesPortrait(research.id) ??
      researchPayoutsPortrait(research.id) ??
      researchDiscoverPortrait(research.id) ??
      researchOperationsPortrait(research.id);
    const portraitEl = portraitArt ? (
      <StructureCardPortrait src={portraitArt.src} crop={portraitArt.crop} />
    ) : null;
    const withPortrait = Boolean(portraitEl);
    const portraitCardClasses = withPortrait
      ? " recruitment-card-compact recruitment-card-with-portrait"
      : " recruitment-card-compact";

    const level = state.researchLevels[research.id];
    const projectedLevel = projected[research.id];
    const maxed = isResearchCompleted(state, research);
    const inProgress = isResearchQueued(state, research.id) && !maxed;
    const unlocked = isResearchUnlocked(state, research);
    const cost = researchCost(state, research.id);
    const affordable = canAffordAtOffice(state, office, cost);
    const queueBlocked = queueFull && !inProgress;
    const researchCoachQueue = govResearchCoachPickActive(state, research.id);
    const disabled =
      actionsLocked ||
      !unlocked ||
      maxed ||
      inProgress ||
      !affordable ||
      queueBlocked;
    const targetLevel = inProgress
      ? projectedLevel
      : Math.min(level + 1, research.maxLevel);
    const buildHours = researchBuildTimeHours(research.id, targetLevel);
    const previewLines =
      maxed || inProgress || !unlocked
        ? []
        : researchUpgradePreviewLines(research, level, targetLevel).filter(
            (line) => line.label !== "Build time",
          );
    const completedLines = maxed
      ? researchCompletedResultLines(research, level)
      : [];
    const description = researchDisplayDescription(research);
    const compactBonus = formatCompactBonus(completedLines);
    const levelLabel =
      research.maxLevel > 1 ? `Lv ${level}/${research.maxLevel}` : `Lv ${level}`;

    const queueButtonLabel = !unlocked
      ? "Locked"
      : actionsLocked
        ? "Pick an office"
        : inProgress
          ? "In progress"
          : queueBlocked
            ? "Queue full"
            : "Queue research";

    function renderPortraitCompactActiveBody() {
      const headBlock = (
        <div className="structure-head">
          <ProgressionNameButton
            name={research.name}
            onClick={() => openResearchDetail(research)}
          />
          {unlocked ? (
            <div className="structure-level-meta">
              <span className="structure-level-current">
                Lv {level} → {targetLevel}
              </span>
              {research.maxLevel > 1 ? (
                <span className="structure-level-max">
                  Max: {research.maxLevel}
                </span>
              ) : null}
            </div>
          ) : (
            <span>Locked</span>
          )}
        </div>
      );

      const showQueueMeta = unlocked && !inProgress;

      const actionsRow = (
        <div className="recruitment-hire-actions structure-build-actions">
          <span className="recruitment-queue-btn-hint-wrap">
            <button
              type="button"
              id={
                researchCoachQueue
                  ? `gov-coach-anchor-research-queue-${research.id}`
                  : undefined
              }
              className="btn primary recruitment-queue-btn"
              disabled={disabled}
              onClick={() =>
                dispatch({
                  type: "BUY_RESEARCH",
                  researchId: research.id,
                  officeId: office,
                })
              }
            >
              {queueButtonLabel}
            </button>
          </span>
        </div>
      );

      const metaBlock = (
        <div className="recruitment-hire-meta">
          {showQueueMeta ? (
            <div className="recruitment-hire-meta-cost">
              <StructureCostLine
                state={state}
                officeId={office}
                cost={cost}
                layout="line"
                prefix=""
                inline
              />
              {buildHours > 0 ? (
                <>
                  <span className="structure-cost-sep">·</span>
                  <span className="recruitment-time-inline">
                    {formatQueueTimeHours(buildHours)}
                  </span>
                </>
              ) : null}
            </div>
          ) : null}
          {actionsRow}
        </div>
      );

      return (
        <>
          {headBlock}
          {metaBlock}
          <p
            className="structure-desc muted recruitment-role recruitment-role-footer"
            title={description}
          >
            {description}
          </p>
        </>
      );
    }

    if (maxed) {
      const maxedBody = (
        <>
          <ProgressionMaxedCard
            name={research.name}
            levelLabel={levelLabel}
            compactBonus={compactBonus}
            onNameClick={() => openResearchDetail(research)}
          >
            {completedLines.length > 0 ? (
              <ul className="structure-upgrade-preview-effects">
                {completedLines.map((line) => (
                  <li key={line.label}>
                    <span className="structure-upgrade-preview-label">
                      {line.label}
                    </span>
                    <span className="structure-upgrade-preview-value">
                      {line.text
                        ? formatPreviewText(line.text)
                        : formatPreviewDelta(
                            line.from,
                            line.to,
                            line.unit,
                            line.label,
                          )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {!withPortrait ? (
              <p className="structure-desc muted">{description}</p>
            ) : null}
          </ProgressionMaxedCard>
          {withPortrait ? (
            <p
              className="structure-desc muted recruitment-role recruitment-role-footer"
              title={description}
            >
              {description}
            </p>
          ) : null}
        </>
      );

    return (
      <li
        key={research.id}
        id={`research-card-${research.id}`}
        className={`structure-card structure-card-upgrade research-card-completed progression-card-maxed${portraitCardClasses}${
          focused ? " progression-focus-target" : ""
        }`}
        >
          {withPortrait ? (
            <div className="recruitment-card-split">
              {portraitEl}
              <div className="recruitment-card-main">{maxedBody}</div>
            </div>
          ) : (
            maxedBody
          )}
        </li>
      );
    }

    const activeInner = withPortrait ? (
      renderPortraitCompactActiveBody()
    ) : (
      <>
        <div className="structure-head">
          <ProgressionNameButton
            name={research.name}
            onClick={() => openResearchDetail(research)}
          />
          <span className="research-level-line">
            Lv {level} → {targetLevel}
            {research.maxLevel > 1 ? (
              <span className="research-level-max"> · max {research.maxLevel}</span>
            ) : null}
          </span>
        </div>
        {!inProgress && unlocked && (
          <div className="structure-upgrade-preview">
            {previewLines.length > 0 ? (
              <ul className="structure-upgrade-preview-effects">
                {previewLines.map((line) => (
                  <li key={line.label}>
                    <span className="structure-upgrade-preview-label">
                      {line.label}
                    </span>
                    <span className="structure-upgrade-preview-value">
                      {line.text
                        ? formatPreviewText(line.text)
                        : formatPreviewDelta(
                            line.from,
                            line.to,
                            line.unit,
                            line.label,
                          )}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="structure-upgrade-preview-foot">
              <StructureCostLine
                state={state}
                officeId={office}
                cost={cost}
                layout="stack"
                heading="Cost"
              />
              {buildHours > 0 ? (
                <div className="structure-upgrade-time">
                  <span className="structure-upgrade-preview-label">
                    Time
                  </span>
                  <span className="structure-upgrade-preview-value">
                    {formatQueueTimeHours(buildHours)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        )}
        <p className="structure-desc muted">{description}</p>
        {!unlocked && lockLines.length > 0 ? (
          <ProgressionLockRequirements
            lines={lockLines}
            dispatch={dispatch}
          />
        ) : null}
        <button
          type="button"
          id={
            researchCoachQueue
              ? `gov-coach-anchor-research-queue-${research.id}`
              : undefined
          }
          className="btn"
          disabled={disabled}
          onClick={() =>
            dispatch({
              type: "BUY_RESEARCH",
              researchId: research.id,
              officeId: office,
            })
          }
        >
          {queueButtonLabel}
        </button>
      </>
    );

    return (
      <li
        key={research.id}
        id={`research-card-${research.id}`}
        className={`structure-card structure-card-upgrade${unlocked ? "" : " progression-locked"}${portraitCardClasses}${
          focused ? " progression-focus-target" : ""
        }`}
      >
        {withPortrait ? (
          <div className="recruitment-card-split">
            <ProgressionCardPortraitColumn
              portrait={portraitEl}
              lockLines={lockLines}
              dispatch={dispatch}
              showLockOverlay={!unlocked}
            />
            <div className="recruitment-card-main">{activeInner}</div>
          </div>
        ) : (
          activeInner
        )}
      </li>
    );
  }

  const researchQueuesBelowBanner = (
    <div className="tab-hero-queues">
      {showAll ? (
        ownedOfficeIds(state).map((siteId) => {
          const siteQueue = researchJobsAtOffice(state, siteId);
          return (
            <section
              key={siteId}
              className="location-view-section tab-queue-section tab-compact-queue"
            >
              <div className="tab-queue-heading">
                <h3>{officeDisplayName(state, siteId)}</h3>
                <span
                  className="tab-queue-count muted"
                  aria-label={`Research queue ${siteQueue.length} of ${MAX_RESEARCH_QUEUE}`}
                >
                  {siteQueue.length}/{MAX_RESEARCH_QUEUE}
                </span>
              </div>
              <ResearchQueueList
                state={state}
                jobs={siteQueue}
                officeId={siteId}
                dispatch={dispatch}
                now={now}
                compact
                emptyLabel=""
              />
            </section>
          );
        })
      ) : (
        <section
          id="gov-program-research-queue-anchor"
          className={`location-view-section tab-queue-section tab-compact-queue${
            researchQueueIntro ? " gov-program-coach-queue-highlight" : ""
          }`}
        >
          <CompactQueueHeading
            title="Research in progress"
            count={`${researchQueue.length}/${MAX_RESEARCH_QUEUE}`}
            countAriaLabel={`Research queue ${researchQueue.length} of ${MAX_RESEARCH_QUEUE}`}
          />
          <ResearchQueueList
            state={state}
            jobs={researchQueue}
            officeId={office}
            dispatch={dispatch}
            now={now}
            compact
            emptyLabel=""
            highlightJobId={researchQueueCoachJobId}
          />
        </section>
      )}
      {researchQueueIntro ? (
        <GovProgramResearchQueueIntro dispatch={dispatch} key="research-queue-intro" />
      ) : null}
    </div>
  );

  const researchBelowPortrait = (
    <>
      <div
        className="research-progress-banner"
        aria-label={`Firm-wide ${progressLabel}`}
      >
        <span className="research-progress-label">Firm-wide</span>
        <span className="research-progress-value">{progressLabel}</span>
      </div>
      {researchQueuesBelowBanner}
      <ProgressionCatalogToolbar
        onCollapseAll={collapseAllResearchCategories}
        filterToggle={{
          label: "Hide completed",
          checked: hideCompleted,
          onChange: setHideCompleted,
        }}
      />
      {RESEARCH_CATEGORY_ORDER.map((category) => {
        const items = RESEARCH.filter(
          (research) => research.category === category,
        ).filter(
          (research) =>
            !hideCompleted || !isResearchCompleted(state, research),
        );
        if (items.length === 0) return null;

        const maxedCount = items.filter((research) =>
          isResearchCompleted(state, research),
        ).length;
        const open = categoryOpen[category] ?? false;

        return (
          <ProgressionCategorySection
            key={category}
            title={RESEARCH_CATEGORY_LABELS[category]}
            defaultOpen={false}
            open={open}
            onOpenChange={(next) => {
              if (next === open) return;
              setResearchCategoryOpen(office, category, next);
              setCategoryOpen((prev) => ({ ...prev, [category]: next }));
            }}
            maxedCount={maxedCount}
            totalCount={items.length}
            bannerInSummary
            banner={
              <SceneBanner
                src={RESEARCH_CATEGORY_SCENE[category].src}
                storageKey={RESEARCH_CATEGORY_SCENE[category].storageKey}
                panZoomFactor={RESEARCH_CATEGORY_SCENE[category].panZoomFactor}
                focalYPercent={RESEARCH_CATEGORY_SCENE[category].focalYPercent}
                focalXPercent={RESEARCH_CATEGORY_SCENE[category].focalXPercent}
              />
            }
          >
            <ul className="structure-list recruitment-grid">
              {items.map(renderResearchCard)}
            </ul>
          </ProgressionCategorySection>
        );
      })}
    </>
  );

  return (
    <div className="main-view-panel location-view-panel research-view hub-synced-tab-view hub-synced-tab-view--progression-freeze">
      <HubSyncedTabBackground chiefId={state.chiefOfStaffId} />
      <div className="progression-tab-frozen-header">
        <ProgressionTabStickyChrome
          homeHubTab="research"
          state={state}
          dispatch={dispatch}
          onInfo={() => setTabInfoOpen(true)}
        >
          <GovProgramLiveCue
            state={state}
            dispatch={dispatch}
            screen="research"
          />
        </ProgressionTabStickyChrome>
      </div>
      <HubSyncedTabScrollBody>
        <TabPortraitLayout
          storageKey="corp-civ-idle-research-portrait-size"
          portraitSpacer
          portraitLayout="stretch"
          parallaxScroll={false}
          portraitLocked={false}
          allowPortraitResize={false}
          className="tab-portrait-fit"
        >
          {null}
        </TabPortraitLayout>
        <div className="tab-below-portrait">{researchBelowPortrait}</div>
      </HubSyncedTabScrollBody>
      {tabInfoOpen ? (
        <ProgressionCatalogInfoDialog
          kind="research"
          onClose={() => setTabInfoOpen(false)}
        />
      ) : null}
      {detailResearch && (
        <ProgressionDetailDialog
          {...buildResearchDetailModel(state, detailResearch)}
          onClose={() => setDetailResearch(null)}
        />
      )}
    </div>
  );
}
