import { useMemo, useState, type Dispatch } from "react";
import { rosterAt } from "../game/constants";
import { formatContractPayout, intelBand, regionIntelModifier, solidRequirement } from "../game/contractIntel";
import { canEngageMoreJobs, jobDefinitionForPosting } from "../game/jobs";
import { formatLogTimeCellParts, officeLabel } from "../game/logbook";
import { REGION_LABELS } from "../game/mapWorld";
import {
  activePrivateScoutReports,
  officeScoutRegion,
  privateFindBand,
  PRIVATE_SCOUT_HOURS,
  type PrivateScoutHours,
  type PrivateTierPref,
} from "../game/privateScout";
import { intelSentFromAssignment, isPostingIntelSolid } from "../game/intelTrip";
import { resolveOfficeLocation } from "../game/officeSelection";
import { RECRUITMENT_UNITS } from "../game/recruitmentData";
import { secretaryJobSummary } from "../game/secretaryBriefing";
import { formatTimerRemaining } from "../game/timers";
import { formatAssignmentSummary, totalAssigned } from "../game/unitEffects";
import type { GameAction, GameState, UnitAssignment } from "../game/types";
import { MapWorldJobEngageDialog } from "./MapWorldJobEngageDialog";
import { emptyAssignmentForJob, MissionCrewPicker } from "./MissionCrewPicker";

const TIER_OPTIONS: { id: PrivateTierPref; label: string }[] = [
  { id: "any", label: "No preference" },
  { id: "up", label: "+1" },
  { id: "same", label: "+0" },
  { id: "down", label: "-1" },
];

export function PrivateScoutPanel({
  state,
  dispatch,
}: {
  state: GameState;
  dispatch: Dispatch<GameAction>;
}) {
  const officeId = resolveOfficeLocation(state);
  const officeRoster = rosterAt(state, officeId);
  const [hours, setHours] = useState<PrivateScoutHours>(8);
  const [tierPref, setTierPref] = useState<PrivateTierPref>("any");
  const [crew, setCrew] = useState<UnitAssignment>({});
  const [openReportId, setOpenReportId] = useState<string | null>(null);
  const [sendPostingId, setSendPostingId] = useState<string | null>(null);
  const assignment = useMemo(() => {
    const base = Object.keys(crew).length
      ? crew
      : emptyAssignmentForJob(state, "private-scout", officeRoster, {
          "private-scout": crew,
        });
    const intelOnly: UnitAssignment = {};
    for (const unit of RECRUITMENT_UNITS) {
      if (unit.category !== "intel") continue;
      const count = base[unit.id] ?? 0;
      if (count > 0) intelOnly[unit.id] = count;
    }
    if (Object.keys(intelOnly).length > 0) return intelOnly;
    const first = RECRUITMENT_UNITS.find(
      (unit) => unit.category === "intel" && (officeRoster[unit.id] ?? 0) > 0,
    );
    return first ? { [first.id]: 1 } : {};
  }, [state, officeRoster, crew]);

  const band = privateFindBand(hours, tierPref);
  const teamFull = !canEngageMoreJobs(state);
  const { active, cap } = secretaryJobSummary(state);
  const canSend = totalAssigned(assignment) > 0 && !teamFull;
  const baseTier = regionIntelModifier(officeScoutRegion(state));
  const resultTier = Math.max(
    1,
    baseTier + (tierPref === "up" ? 1 : tierPref === "down" ? -1 : 0),
  );
  const outcomeCount =
    band.low === band.high
      ? `${band.low} contracts`
      : `${band.low}–${band.high} contracts`;
  const outcome = `${outcomeCount} · ${tierPref === "any" ? "any tier" : `T${resultTier}`}`;
  const intelResult = intelBand(
    intelSentFromAssignment(assignment),
    solidRequirement({
      jobTier: resultTier,
      regionIntelModifier: baseTier,
    }),
  );
  const trips = (state.intelTrips ?? []).filter((trip) => trip.kind === "private");
  const now = Date.now();
  const activeReports = activePrivateScoutReports(state, now);
  const sendPosting =
    state.jobPostings.find(
      (row) => row.id === sendPostingId && row.status === "open" && row.expiresAt > now,
    ) ?? null;

  return (
    <section className="private-scout-page" aria-label="Private scout">
      {trips.length > 0 ? (
        <div className="private-scout-group">
          <p className="private-scout-group-label">En route</p>
          <ul className="private-scout-out">
            {trips.map((trip) => {
              const clock = formatTimerRemaining(state, trip.travelArrivesAt, now);
              const place = trip.region ? REGION_LABELS[trip.region] : "Scout";
              const status =
                trip.phase === "returning" ? `Returning · ${clock}` : `En route · ${clock}`;
              return (
                <li key={trip.id} className="private-scout-out-row">
                  <div className="private-scout-out-copy">
                    <span className="private-scout-out-title">
                      {officeLabel(trip.officeId, state)} · {place}
                      {trip.hours ? ` · ${trip.hours}h` : ""}
                    </span>
                    <span className="private-scout-out-crew">
                      {formatAssignmentSummary(trip.crewAssigned)}
                    </span>
                    <span className="private-scout-out-status">{status}</span>
                  </div>
                  {trip.phase === "outbound" ? (
                    <button
                      type="button"
                      className="map-hex-job-send queue-cancel-btn"
                      onClick={() =>
                        dispatch({ type: "RECALL_INTEL_TRIP", tripId: trip.id })
                      }
                    >
                      Recall
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      <div className="private-scout-group">
        <p className="private-scout-group-label">Duration</p>
        <div className="private-scout-choice private-scout-choice--hours" role="radiogroup" aria-label="Duration">
          {PRIVATE_SCOUT_HOURS.map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={hours === option}
              className={`private-scout-chip${hours === option ? " is-selected" : ""}`}
              onClick={() => setHours(option)}
            >
              {option}h
            </button>
          ))}
        </div>
        <div className="private-scout-subgroup">
          <div className="private-scout-label-row">
            <p className="private-scout-group-label">Tier</p>
            <p className="private-scout-label-note">
              {officeLabel(officeId, state)} · T{baseTier}
            </p>
          </div>
          <div className="private-scout-choice" role="radiogroup" aria-label="Tier">
            {TIER_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={tierPref === option.id}
                className={`private-scout-chip${tierPref === option.id ? " is-selected" : ""}`}
                onClick={() => setTierPref(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="private-scout-results">
        <div className="private-scout-group">
          <p className="private-scout-group-label">Expected</p>
          <p className="private-scout-outcome">{outcome}</p>
        </div>
        <div className="private-scout-group">
          <p className="private-scout-group-label">Expected Intel Result</p>
          <p className={`private-scout-outcome private-scout-band--${intelResult.toLowerCase()}`}>
            {intelResult}
          </p>
        </div>
      </div>

      <div className="map-world-job-engage-body private-scout-crew">
        <div className="job-posting-card job-posting-card--map-engage">
          <MissionCrewPicker
            job={{ tier: 1, minUnitTier: 1 } as never}
            officeId={officeId}
            roster={officeRoster}
            assignment={assignment}
            dispatch={dispatch}
            onChange={setCrew}
            compactLayout
            category="intel"
          />
          <div className="private-scout-send-row">
            <span className="private-scout-slots">
              Teams {active}/{cap}
            </span>
            <button
              type="button"
              className="btn primary job-posting-engage-btn"
              disabled={!canSend}
              onClick={() => {
                if (!canSend) return;
                dispatch({
                  type: "START_PRIVATE_SCOUT",
                  crewAssigned: assignment,
                  hours,
                  tierPref,
                });
                setCrew({});
              }}
            >
              {teamFull ? "Team cap" : canSend ? "Send" : "Pick scouts"}
            </button>
          </div>
        </div>
      </div>

      {activeReports.length > 0 ? (
        <section className="private-scout-active" aria-label="Active private scout reports">
          <p className="private-scout-group-label">Active reports</p>
          <ul className="secretary-job-reports-list">
            {activeReports.map((report) => {
              const live = (report.findPostingIds ?? [])
                .map((id) => state.jobPostings.find((row) => row.id === id))
                .filter(
                  (posting): posting is NonNullable<typeof posting> =>
                    posting != null && posting.status === "open" && posting.expiresAt > now,
                );
              const stamp = report.createdAt ? formatLogTimeCellParts(report.createdAt) : null;
              const open = openReportId === report.id;
              return (
                <li
                  key={report.id}
                  className={`secretary-job-report secretary-job-report--private${
                    open ? " secretary-job-report--expanded" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="secretary-job-report-toggle"
                    aria-expanded={open}
                    onClick={() => setOpenReportId(open ? null : report.id)}
                  >
                    <span className="secretary-job-report-topline">
                      <span className="secretary-job-report-line1">
                        Private scout · {report.title}
                      </span>
                      {stamp ? (
                        <time className="secretary-job-report-time">
                          {stamp.date} {stamp.time}
                        </time>
                      ) : null}
                    </span>
                    <span className="secretary-job-report-line2">
                      {live.length} contract{live.length === 1 ? "" : "s"} · {report.band}
                    </span>
                  </button>
                  {open ? (
                    <ul className="private-scout-finds">
                      {live.map((find) => {
                        let label = find.title ?? "Contract";
                        let pay = "";
                        try {
                          label = jobDefinitionForPosting(find).title;
                          pay = formatContractPayout(
                            find,
                            "compact",
                            isPostingIntelSolid(state, find.id),
                          );
                        } catch {
                          pay = "";
                        }
                        return (
                          <li key={find.id} className="private-scout-find">
                            <span className="private-scout-find-copy">
                              <span className="private-scout-find-title">
                                T{find.tier ?? 1} · {label}
                              </span>
                              {pay ? <span className="private-scout-find-pay">{pay}</span> : null}
                            </span>
                            <button
                              type="button"
                              className="map-hex-job-send"
                              onClick={() => setSendPostingId(find.id)}
                            >
                              Send
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      {sendPosting ? (
        <MapWorldJobEngageDialog
          state={state}
          dispatch={dispatch}
          posting={sendPosting}
          onClose={() => setSendPostingId(null)}
        />
      ) : null}
    </section>
  );
}
