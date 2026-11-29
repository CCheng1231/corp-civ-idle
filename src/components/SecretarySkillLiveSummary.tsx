import type { SecretaryDefinition } from "../game/secretaryData";
import {
  effectiveChiefBonusLabel,
  effectiveTeamLeadBonusLabel,
} from "../game/secretaryEffects";
import { fmtSkillPct } from "../game/secretarySkillLogic";
import { rankedSkillBonusLines } from "../game/secretarySkillReset";
import { equippedSecretarySkinId } from "../game/secretarySkins";
import { SECRETARY_SKIN_CATALOG } from "../game/secretarySkinData";
import type { GameState, SecretaryProgress } from "../game/types";

type Props = {
  state: GameState;
  secretary: SecretaryDefinition;
  progress: SecretaryProgress;
};

function BonusSection({
  heading,
  identityLabel,
  lines,
}: {
  heading: string;
  identityLabel: string;
  lines: { label: string; pct: number }[];
}) {
  return (
    <section className="secretary-skill-live-section" aria-label={heading}>
      <p className="secretary-skill-live-heading">{heading}</p>
      <p className="secretary-skill-live-line secretary-skill-live-identity">
        {identityLabel}{" "}
        <span className="secretary-skill-live-tag">(identity)</span>
      </p>
      {lines.length > 0 ? (
        lines.map((line) => (
          <p key={line.label} className="secretary-skill-live-line secretary-skill-live-bonus">
            {line.label} <strong>{fmtSkillPct(line.pct)}</strong>
          </p>
        ))
      ) : (
        <p className="secretary-skill-live-line secretary-skill-live-muted">
          No skill ranks yet
        </p>
      )}
    </section>
  );
}

export function SecretarySkillLiveSummary({
  state,
  secretary,
  progress,
}: Props) {
  const chiefLines = rankedSkillBonusLines(secretary.id, progress, "chief");
  const leadLines = rankedSkillBonusLines(secretary.id, progress, "teamLead");
  const equipped = equippedSecretarySkinId(state, secretary.id);
  const skinMeta = equipped
    ? SECRETARY_SKIN_CATALOG.find((e) => e.id === equipped)
    : undefined;

  return (
    <div className="secretary-skill-live" aria-label="Effective bonuses">
      <BonusSection
        heading="If Chief of Staff"
        identityLabel={effectiveChiefBonusLabel(state, secretary.id)}
        lines={chiefLines}
      />
      <BonusSection
        heading="If team lead"
        identityLabel={effectiveTeamLeadBonusLabel(state, secretary.id)}
        lines={leadLines}
      />
      {(equipped || skinMeta) && (
        <section className="secretary-skill-live-section" aria-label="Wardrobe">
          <p className="secretary-skill-live-heading">Wardrobe</p>
          <p className="secretary-skill-live-line secretary-skill-live-identity">
            {skinMeta?.label ?? "Default look"} equipped
          </p>
        </section>
      )}
    </div>
  );
}