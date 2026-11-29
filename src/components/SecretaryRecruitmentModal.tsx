import { useEffect, type Dispatch } from "react";
import { SECRETARIES } from "../game/secretaryData";
import { GACHA_SECRETARY_IDS } from "../game/secretarySkillData";
import { secretaryRosterPortraitSrc } from "../game/secretaryAssets";
import { lockedGachaPool } from "../game/secretaryProgress";
import { recruitmentLoreIntro } from "../game/secretaryRecruitment";
import type { GameAction, GameState, SecretaryId } from "../game/types";

interface SecretaryRecruitmentModalProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
}

export function SecretaryRecruitmentModal({
  state,
  dispatch,
}: SecretaryRecruitmentModalProps) {
  const offer = state.secretaryRecruitment.pendingOffer;

  const offerPhase = offer?.phase;
  const offerRevealId = offer?.revealedId;
  const offerMilestone = offer?.milestoneId;

  useEffect(() => {
    if (offerPhase !== "animating") return undefined;
    // Portrait reveal: 0.7s delay + 0.5s animation — hold until it finishes.
    // Depend on stable offer fields only: game ticks structuredClone state, so
    // pendingOffer identity changes every second and must not reset this timer.
    const timer = window.setTimeout(() => {
      dispatch({ type: "SECRETARY_RECRUIT_ANIMATION_DONE" });
    }, 2100);
    return () => window.clearTimeout(timer);
  }, [dispatch, offerPhase, offerRevealId, offerMilestone]);

  if (!offer) return null;

  const pool = lockedGachaPool(state);
  const candidateIds = GACHA_SECRETARY_IDS.filter((id) => pool.includes(id));

  const revealedId =
    offer.phase === "revealed" || offer.phase === "animating"
      ? offer.revealedId
      : null;

  return (
    <div className="modal-backdrop secretary-recruit-backdrop" role="presentation">
      <div
        className="modal secretary-recruit-modal"
        role="dialog"
        aria-labelledby="secretary-recruit-title"
      >
        <header className="modal-header">
          <h2 id="secretary-recruit-title">Executive recruitment</h2>
        </header>
        <p className="secretary-recruit-lore">
          {recruitmentLoreIntro(state, offer.milestoneId)}
        </p>

        {offer.phase === "offer" ? (
          <div className="secretary-recruit-candidates">
            <p className="muted">Candidates still on the shortlist:</p>
            <ul className="secretary-recruit-candidate-grid">
              {candidateIds.map((id) => {
                const def = SECRETARIES.find((s) => s.id === id);
                if (!def) return null;
                return (
                  <li key={id} className="secretary-recruit-candidate-card">
                    <img
                      className="secretary-recruit-candidate-portrait"
                      src={secretaryRosterPortraitSrc(id)}
                      alt=""
                    />
                    <span>{def.name}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div
            className={[
              "secretary-recruit-reveal",
              offer.phase === "animating" ? "is-animating" : "",
              offer.phase === "revealed" ? "is-revealed" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div className="secretary-recruit-hr-folder" aria-hidden>
              <span className="secretary-recruit-hr-tab">HR</span>
            </div>
            {revealedId ? (
              <img
                className="secretary-recruit-reveal-portrait"
                src={secretaryRosterPortraitSrc(revealedId)}
                alt=""
              />
            ) : null}
          </div>
        )}

        {offer.phase === "revealed" && revealedId ? (
          <div className="secretary-recruit-welcome" role="status">
            <p className="secretary-recruit-welcome-name">
              {candidateLabel(revealedId)}
            </p>
            <p className="muted secretary-recruit-welcome-line">
              Added to your secretary roster. Review bonuses on Secretary →
              Roster.
            </p>
          </div>
        ) : null}

        <footer className="confirm-dialog-actions">
          {offer.phase === "offer" ? (
            <>
              <button
                type="button"
                className="btn"
                onClick={() => dispatch({ type: "SECRETARY_RECRUIT_DISMISS" })}
              >
                Later
              </button>
              <button
                type="button"
                className="btn primary"
                disabled={pool.length === 0}
                onClick={() => dispatch({ type: "SECRETARY_RECRUIT_COMMIT" })}
              >
                Recruit
              </button>
            </>
          ) : offer.phase === "animating" ? (
            <p className="muted secretary-recruit-reveal-wait" aria-live="polite">
              Opening the dossier…
            </p>
          ) : (
            <button
              type="button"
              className="btn primary"
              onClick={() => dispatch({ type: "SECRETARY_RECRUIT_DISMISS" })}
            >
              Welcome aboard
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function candidateLabel(id: SecretaryId): string {
  return SECRETARIES.find((s) => s.id === id)?.name ?? "New secretary";
}
