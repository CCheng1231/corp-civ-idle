import {
  govExecutiveRosterReturnCoachCue,
  govExecutiveRosterReturnCoachVisible,
} from "../game/govProgram";
import type { GameState } from "../game/types";
import { GovProgramCoachSpotlight } from "./GovProgramCoachSpotlight";

interface GovProgramExecutiveRosterReturnCoachProps {
  state: GameState;
}

/** Roster panel — spotlight on Secretary shortcut + on-screen copy. */
export function GovProgramExecutiveRosterReturnCoach({
  state,
}: GovProgramExecutiveRosterReturnCoachProps) {
  if (!govExecutiveRosterReturnCoachVisible(state)) return null;

  const cue = govExecutiveRosterReturnCoachCue(state, "roster");
  if (!cue) return null;

  return (
    <GovProgramCoachSpotlight
      anchorId={cue.anchorId}
      message={cue.message}
      active
    />
  );
}