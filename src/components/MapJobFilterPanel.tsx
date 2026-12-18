import { useMemo } from "react";
import {
  DEFAULT_JOB_BOARD_FILTERS,
  activeJobBoardFilterSummaries,
  countActiveJobBoardFilters,
  filterAndSortJobPostings,
  JOB_SITE_KIND_FILTER_LABELS,
  jobBoardFilterOptions,
  openWorldPostings,
  sortJobPostingsByDistanceFromMainOffice,
  type JobBoardFilters,
} from "../game/jobBoard";
import { jobDefinitionForPosting } from "../game/jobs";
import { formatContractPayout } from "../game/contractIntel";
import { isPostingIntelSolid } from "../game/intelTrip";
import {
  hexDistanceFromMainOfficeForState,
  jobSiteCoordForPosting,
  jobSiteLabelForPosting,
  jobSiteRegionForPosting,
} from "../game/mapWorld";
import { formatJobPostingExpiresRemaining } from "../game/jobBoard";
import type { GameState, JobPosting } from "../game/types";

interface MapJobFilterPanelProps {
  state: GameState;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  filters: JobBoardFilters;
  onFiltersChange: (filters: JobBoardFilters) => void;
  onFocusPosting: (posting: JobPosting) => void;
  selectedPostingId: string | null;
  coachPostingId?: string | null;
}

export function MapJobFilterPanel({
  state,
  open,
  onOpenChange,
  expanded,
  onExpandedChange,
  filters,
  onFiltersChange,
  onFocusPosting,
  selectedPostingId,
  coachPostingId = null,
}: MapJobFilterPanelProps) {
  const options = jobBoardFilterOptions();
  const now = Date.now();
  const allOpen = openWorldPostings(state);
  const visible = useMemo(() => {
    const filtered = filterAndSortJobPostings(allOpen, filters, "expires_soon");
    return sortJobPostingsByDistanceFromMainOffice(state, filtered);
  }, [allOpen, filters, state]);
  const activeCount = countActiveJobBoardFilters(filters);
  const activeSummaries = activeJobBoardFilterSummaries(filters);

  const siteTypeOptions = options.siteTypes.map(([id]) => id);

  function updateFilter<K extends keyof JobBoardFilters>(
    key: K,
    value: JobBoardFilters[K],
  ) {
    onFiltersChange({ ...filters, [key]: value });
  }

  function resetFilters() {
    onFiltersChange({ ...DEFAULT_JOB_BOARD_FILTERS });
  }

  return (
    <aside
      className={`map-job-filter-panel${open ? " is-open" : ""}${
        expanded ? " is-expanded" : ""
      }`}
      aria-label="Job map filters"
    >
      <div
        id="gov-coach-anchor-map-job-filter"
        className="map-job-filter-head"
      >
        <button
          type="button"
          className="map-job-filter-toggle-jobs"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
        >
          Jobs
        </button>
        {open ? (
          <button
            type="button"
            className="map-job-filter-expand linkish"
            aria-expanded={expanded}
            onClick={() => onExpandedChange(!expanded)}
          >
            {expanded ? "Collapse" : "Expand"}
          </button>
        ) : null}
        <button
          type="button"
          className="map-job-filter-toggle-meta"
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
        >
          <span
            className={`map-job-filter-toggle-count${
              activeCount > 0 ? " is-filtered" : ""
            }`}
          >
            {visible.length}
            <span className="sr-only"> matching postings</span>
          </span>
          <span className="map-job-filter-toggle-caret" aria-hidden>
            {open ? "▾" : "▸"}
          </span>
        </button>
      </div>

      {open ? (
        <div className="map-job-filter-body">
          {activeSummaries.length > 0 ? (
            <div className="map-job-filter-chips" aria-label="Active filters">
              {activeSummaries.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  className="map-job-filter-chip"
                  onClick={() =>
                    updateFilter(key, DEFAULT_JOB_BOARD_FILTERS[key])
                  }
                >
                  {label} ×
                </button>
              ))}
              <button
                type="button"
                className="map-job-filter-reset linkish"
                onClick={resetFilters}
              >
                Reset
              </button>
            </div>
          ) : null}

          <div className="map-job-filter-grid">
            <label className="map-job-filter-field">
              <span>Region</span>
              <select
                value={filters.region}
                onChange={(e) =>
                  updateFilter(
                    "region",
                    e.target.value as JobBoardFilters["region"],
                  )
                }
              >
                <option value="all">All</option>
                {options.regions.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="map-job-filter-field map-job-filter-field--select-long">
              <span>Location</span>
              <select
                value={filters.locationType}
                onChange={(e) =>
                  updateFilter(
                    "locationType",
                    e.target.value as JobBoardFilters["locationType"],
                  )
                }
              >
                <option value="all">All</option>
                {options.locationTypes.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="map-job-filter-field">
              <span>Tier</span>
              <select
                id="gov-coach-anchor-map-tier"
                value={filters.tier === "all" ? "all" : String(filters.tier)}
                onChange={(e) =>
                  updateFilter(
                    "tier",
                    e.target.value === "all"
                      ? "all"
                      : (Number(e.target.value) as JobBoardFilters["tier"]),
                  )
                }
              >
                <option value="all">All</option>
                {options.tiers.map((tier) => (
                  <option key={tier} value={tier}>
                    T{tier}
                  </option>
                ))}
              </select>
            </label>
            <label className="map-job-filter-field map-job-filter-field--select-long">
              <span>Type</span>
              <select
                value={filters.siteType}
                onChange={(e) =>
                  updateFilter(
                    "siteType",
                    e.target.value as JobBoardFilters["siteType"],
                  )
                }
              >
                <option value="all">All</option>
                {siteTypeOptions.map((kind) => (
                  <option key={kind} value={kind}>
                    {JOB_SITE_KIND_FILTER_LABELS[kind]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <ul className="map-job-filter-list" aria-label="Matching job postings">
            {visible.length === 0 ? (
              <li className="map-job-filter-empty muted">
                No jobs match — widen filters or check Secretary board.
              </li>
            ) : (
              (expanded ? visible : visible.slice(0, 12)).map((posting) => {
                let def;
                try {
                  def = jobDefinitionForPosting(posting);
                } catch {
                  return null;
                }
                const region = jobSiteRegionForPosting(posting, def);
                const selected = posting.id === selectedPostingId;
                const coached =
                  coachPostingId != null && posting.id === coachPostingId;
                const payout = formatContractPayout(
                  posting,
                  "compact",
                  isPostingIntelSolid(state, posting.id),
                );
                const roleLabel =
                  def.locationType != null
                    ? JOB_SITE_KIND_FILTER_LABELS[def.locationType]
                    : "Job site";
                const towerLabel = jobSiteLabelForPosting(posting, def);
                const distanceHx = hexDistanceFromMainOfficeForState(
                  state,
                  jobSiteCoordForPosting(posting, def, state.settings),
                );
                return (
                  <li key={posting.id}>
                    <button
                      type="button"
                      id={
                        coached
                          ? `gov-coach-anchor-map-job-${posting.id}`
                          : undefined
                      }
                      className={`map-job-filter-row${
                        selected ? " is-selected" : ""
                      }${coached ? " map-job-filter-row--coach gov-program-coach-target" : ""}`}
                      onClick={() => onFocusPosting(posting)}
                    >
                      <span className="map-job-filter-row-coach-anchor">
                        <span
                          className={`map-job-filter-region map-job-filter-region-${region}`}
                          aria-hidden
                        />
                        <span className="map-job-filter-row-main">
                        <span className="map-job-filter-row-title">
                          {def.title}
                        </span>
                        <span className="map-job-filter-row-meta">
                          <span className="map-job-filter-row-meta-role-tower">
                            {roleLabel} · {towerLabel}
                          </span>
                          <span className="map-job-filter-row-meta-payout">
                            T{def.tier} · {payout} ·{" "}
                            {distanceHx} Hx · Exp{" "}
                            {formatJobPostingExpiresRemaining(
                              posting.expiresAt,
                              now,
                              { compact: true },
                            )}
                          </span>
                        </span>
                      </span>
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </aside>
  );
}
