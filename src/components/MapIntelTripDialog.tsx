import { useMemo, useState, type Dispatch } from "react";
import { rosterAt } from "../game/constants";
import { jobDefinitionForPosting } from "../game/jobs";
import { RECRUITMENT_UNITS } from "../game/recruitmentData";
import { previewIntelDispatch } from "../game/intelTrip";
import { resolveOfficeLocation } from "../game/officeSelection";
import { totalAssigned } from "../game/unitEffects";
import type { GameAction, GameState, JobPosting, UnitAssignment } from "../game/types";
import { emptyAssignmentForJob, MissionCrewPicker } from "./MissionCrewPicker";

interface MapIntelTripDialogProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  posting: JobPosting;
  onClose: () => void;
}

export function MapIntelTripDialog({
  state,
  dispatch,
  posting,
  onClose,
}: MapIntelTripDialogProps) {
  const officeId = resolveOfficeLocation(state);
  const officeRoster = rosterAt(state, officeId);
  const [crewByPosting, setCrewByPosting] = useState<
    Record<string, UnitAssignment>
  >({});
  const def = jobDefinitionForPosting(posting);
  // Scout tier is the unit's own INT tier, not the contract's work-crew gate.
  const pickerJob = { ...def, tier: 1 as const, minUnitTier: 1 };

  const assignment = useMemo(() => {
    const base = emptyAssignmentForJob(
      state,
      posting.id,
      officeRoster,
      crewByPosting,
    );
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
  }, [state, posting.id, officeRoster, crewByPosting]);

  const preview = previewIntelDispatch(state, posting, assignment);
  const canSend = totalAssigned(assignment) > 0 && preview.tripIntel > 0;

  return (
    <div
      className="modal-backdrop map-world-job-engage-backdrop"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="modal map-world-job-engage-dialog map-intel-trip-dialog"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-labelledby="map-intel-trip-title"
      >
        <header className="map-world-job-engage-head">
          <h2 id="map-intel-trip-title">Send intel</h2>
          <button
            type="button"
            className="map-world-job-engage-close map-intel-trip-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <div className="map-world-job-engage-body">
          <div className="job-posting-card job-posting-card--map-engage">
          <p className="map-intel-trip-title">{def.title}</p>
          <p className="map-intel-trip-band">
            Current INT: {preview.totalIntel} / {preview.solidReq} · {preview.band}
          </p>
          <p className="map-intel-trip-note">
            Scouts are spent when they arrive.
          </p>
          <MissionCrewPicker
            job={pickerJob}
            officeId={officeId}
            roster={officeRoster}
            assignment={assignment}
            dispatch={dispatch}
            onChange={(next) =>
              setCrewByPosting((prev) => ({ ...prev, [posting.id]: next }))
            }
            compactLayout
            category="intel"
          />
          <button
            type="button"
            className="btn primary job-posting-engage-btn"
            disabled={!canSend}
            onClick={() => {
              if (!canSend) return;
              dispatch({
                type: "START_INTEL_TRIP",
                postingId: posting.id,
                crewAssigned: assignment,
              });
              onClose();
            }}
          >
            {canSend ? `Send · ${preview.band}` : "Pick scouts"}
          </button>
          </div>
        </div>
      </div>
    </div>
  );
}
