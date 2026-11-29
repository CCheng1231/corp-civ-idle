import {
  applyOfficeCost,
  canAffordAtOffice,
} from "./constants";
import {
  emptyChiefSkillRanks,
  emptyTeamLeadSkillRanks,
  skillTreesFor,
} from "./secretarySkillData";
import type { GameState, SecretaryId, SecretaryProgress } from "./types";
import { secretaryPostedOffice } from "./secretaryPosting";

export const SKILL_RESET_BASE_PER_LEVEL = 1000;
export const SKILL_RESET_PER_RANK = 500;
export const SKILL_RESET_COST_MIN = 1000;
export const SKILL_RESET_COST_MAX = 25_000;

export function secretarySkillRanksSpent(progress: SecretaryProgress): number {
  let spent = 0;
  for (const val of Object.values(progress.chiefSkillRanks)) {
    spent += Math.max(0, val);
  }
  for (const val of Object.values(progress.teamLeadSkillRanks)) {
    spent += Math.max(0, val);
  }
  return spent;
}

export function secretarySkillResetCost(progress: SecretaryProgress): number {
  const spent = secretarySkillRanksSpent(progress);
  if (spent <= 0) return 0;
  const raw =
    SKILL_RESET_BASE_PER_LEVEL * progress.level + SKILL_RESET_PER_RANK * spent;
  return Math.min(
    SKILL_RESET_COST_MAX,
    Math.max(SKILL_RESET_COST_MIN, Math.floor(raw)),
  );
}

export function canResetSecretarySkillRanks(
  state: GameState,
  secretaryId: SecretaryId,
): boolean {
  if (!state.secretaryUnlocks[secretaryId]) return false;
  const progress = state.secretaryProgress[secretaryId];
  if (!progress) return false;
  const cost = secretarySkillResetCost(progress);
  if (cost <= 0) return false;
  const officeId = secretaryPostedOffice(state, secretaryId);
  return canAffordAtOffice(state, officeId, { cash: cost });
}

export function resetSecretarySkillRanks(
  state: GameState,
  secretaryId: SecretaryId,
): GameState {
  if (!state.secretaryUnlocks[secretaryId]) return state;
  const current = state.secretaryProgress[secretaryId];
  if (!current) return state;
  const cost = secretarySkillResetCost(current);
  const refund = secretarySkillRanksSpent(current);
  if (cost <= 0 || refund <= 0) return state;
  const officeId = secretaryPostedOffice(state, secretaryId);
  if (!canAffordAtOffice(state, officeId, { cash: cost })) return state;

  const nextProgress: SecretaryProgress = {
    ...current,
    unspentSkillPoints: current.unspentSkillPoints + refund,
    chiefSkillRanks: emptyChiefSkillRanks(),
    teamLeadSkillRanks: emptyTeamLeadSkillRanks(),
  };
  const withProgress: GameState = {
    ...state,
    secretaryProgress: {
      ...state.secretaryProgress,
      [secretaryId]: nextProgress,
    },
  };
  return applyOfficeCost(withProgress, officeId, { cash: cost });
}

/** Ranked skill nodes for live summary UI. */
export function rankedSkillBonusLines(
  secretaryId: SecretaryId,
  progress: SecretaryProgress,
  treeKey: "chief" | "teamLead",
): { label: string; pct: number }[] {
  const trees = skillTreesFor(secretaryId);
  const tree = trees[treeKey];
  const rankMap: Record<string, number> =
    treeKey === "chief"
      ? progress.chiefSkillRanks
      : progress.teamLeadSkillRanks;
  const lines: { label: string; pct: number }[] = [];
  for (const node of tree.nodes) {
    const rank = rankMap[node.id] ?? 0;
    if (rank <= 0) continue;
    lines.push({ label: node.label, pct: node.pctPerRank * rank });
  }
  return lines;
}