import { useLayoutEffect, useRef, useState, type Dispatch } from "react";
import type { SecretaryId } from "../game/types";
import {
  MAX_SKILL_RANK,
  skillTreesFor,
  type SkillNodeDef,
  type SkillTreeDef,
} from "../game/secretarySkillData";
import {
  canIncreaseSkillRank,
  diagramTiers,
  gateLabel,
  perRankEffectLine,
  totalEffectLine,
  type SecretarySkillTreeKey,
} from "../game/secretarySkillLogic";
import type { GameAction, GameState, SecretaryProgress } from "../game/types";

type Props = {
  state: GameState;
  dispatch: Dispatch<GameAction>;
  secretaryId: SecretaryId;
  progress: SecretaryProgress;
};

function pointsInTree(
  tree: SkillTreeDef,
  ranks: Record<string, number>,
): number {
  return tree.nodes.reduce((sum, node) => sum + (ranks[node.id] ?? 0), 0);
}

function SkillNodeCard({
  tree,
  node,
  ranks,
  unspent,
  onSpend,
}: {
  tree: SkillTreeDef;
  node: SkillNodeDef;
  ranks: Record<string, number>;
  unspent: number;
  onSpend: () => void;
}) {
  const rank = ranks[node.id] ?? 0;
  const locked = rank === 0 && !canIncreaseSkillRank(tree, ranks, node, unspent);
  const maxed = rank >= node.maxRank || rank >= MAX_SKILL_RANK;
  const canUp = canIncreaseSkillRank(tree, ranks, node, unspent);
  const gate = gateLabel(tree, ranks, node);
  const detail = totalEffectLine(rank, node);

  return (
    <article
      className={`secretary-skill-node${locked ? " locked" : ""}${
        maxed ? " maxed" : ""
      }${canUp ? " can-level" : ""}`}
    >
      <button
        type="button"
        className="secretary-skill-node-hit"
        disabled={!canUp}
        onClick={onSpend}
      >
        <div className="name">
          {node.label}
          <span className="rank">
            Lv {rank}/{Math.min(node.maxRank, MAX_SKILL_RANK)}
          </span>
        </div>
        <div className="effect">
          <span className="effect-per">{perRankEffectLine(node)}</span>
          <span className="effect-detail">{detail}</span>
        </div>
        {gate ? (
          <div className="gate">{gate}</div>
        ) : (
          <div className="gate secretary-skill-gate-spacer" aria-hidden="true">
            &nbsp;
          </div>
        )}
      </button>
    </article>
  );
}

function SkillTreeDiagram({
  treeKey,
  tree,
  ranks,
  unspent,
  onSpend,
}: {
  treeKey: SecretarySkillTreeKey;
  tree: SkillTreeDef;
  ranks: Record<string, number>;
  unspent: number;
  onSpend: (nodeId: string) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const tiers = diagramTiers(tree);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const draw = () => {
      const diagram = root.querySelector(".secretary-skill-diagram");
      const svg = root.querySelector("svg");
      if (!(diagram instanceof HTMLElement) || !(svg instanceof SVGSVGElement)) {
        return;
      }
      const w = diagram.clientWidth;
      const h = diagram.clientHeight;
      if (w < 1 || h < 1) return;
      // Screen pixels include ancestor CSS transforms (the phone preview
      // scale). Fit the viewBox to the diagram, then map through the SVG
      // CTM so connectors stay in the gaps between cards.
      svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
      svg.setAttribute("preserveAspectRatio", "none");
      svg.removeAttribute("width");
      svg.removeAttribute("height");
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const toSvg = (x: number, y: number) => {
        const p = new DOMPoint(x, y).matrixTransform(ctm.inverse());
        return { x: p.x, y: p.y };
      };

      const paths: string[] = [];
      for (const item of tree.nodes) {
        if (!item.requires) continue;
        const fromEl = diagram.querySelector(
          `[data-node-id="${item.requires}"] .secretary-skill-node`,
        );
        const toEl = diagram.querySelector(
          `[data-node-id="${item.id}"] .secretary-skill-node`,
        );
        if (!(fromEl instanceof HTMLElement) || !(toEl instanceof HTMLElement)) {
          continue;
        }
        const f = fromEl.getBoundingClientRect();
        const t = toEl.getBoundingClientRect();
        const p1 = toSvg(f.left + f.width / 2, f.bottom);
        const p2 = toSvg(t.left + t.width / 2, t.top);
        const x1 = p1.x;
        const y1 = p1.y + 2;
        const x2 = p2.x;
        const y2 = p2.y - 2;
        const mid = y1 + (y2 - y1) * 0.45;
        paths.push(
          `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x1.toFixed(1)} ${mid.toFixed(1)} L ${x2.toFixed(1)} ${mid.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        );
      }
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (const d of paths) {
        const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
        path.setAttribute("d", d);
        svg.appendChild(path);
      }
    };

    const scheduleDraw = () => {
      draw();
      requestAnimationFrame(draw);
    };
    scheduleDraw();
    const diagram = root.querySelector(".secretary-skill-diagram");
    const ro =
      diagram instanceof HTMLElement
        ? new ResizeObserver(() => scheduleDraw())
        : null;
    if (diagram instanceof HTMLElement) ro?.observe(diagram);

    const scrollEl = root.closest(".secretary-skill-sheet-scroll");
    scrollEl?.addEventListener("scroll", scheduleDraw, { passive: true });

    window.addEventListener("resize", scheduleDraw);
    return () => {
      ro?.disconnect();
      scrollEl?.removeEventListener("scroll", scheduleDraw);
      window.removeEventListener("resize", scheduleDraw);
    };
  }, [tree, ranks, unspent]);

  return (
    <section className="secretary-skill-tree-panel" ref={rootRef}>
      <p className="secretary-skill-leveling-note">
        <strong>Leveling:</strong> Each tap spends <strong>1 skill point</strong> and
        adds <strong>1 rank</strong>. Ranks stack (e.g. 3× −2%/rank = −6% total).
        {treeKey === "chief" ? ` Bonuses apply while she is Chief of Staff.` : ""}
        {treeKey === "teamLead"
          ? ` Bonuses apply while she leads a field team.`
          : ""}
      </p>
      <p className="muted secretary-skill-tree-note">{tree.note}</p>
      <div className="secretary-skill-diagram">
        <svg className="secretary-skill-diagram-svg" aria-hidden="true" />
        <div className="secretary-skill-diagram-tiers">
          {tiers.map((tier) => (
            <div
              key={tier.map((n) => n.id).join("-")}
              className={`secretary-skill-tier${
                tier.length > 1 ? " secretary-skill-tier--spread" : ""
              }`}
            >
              {tier.map((node) => (
                <div
                  key={node.id}
                  className="secretary-skill-node-wrap"
                  data-node-id={node.id}
                >
                  <SkillNodeCard
                    tree={tree}
                    node={node}
                    ranks={ranks}
                    unspent={unspent}
                    onSpend={() => onSpend(node.id)}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SecretarySkillWorkbook({
  dispatch,
  secretaryId,
  progress,
}: Props) {
  const trees = skillTreesFor(secretaryId);
  const [tab, setTab] = useState<SecretarySkillTreeKey>("chief");

  const chiefPts = pointsInTree(trees.chief, progress.chiefSkillRanks);
  const leadPts = pointsInTree(trees.teamLead, progress.teamLeadSkillRanks);

  function spend(tree: SecretarySkillTreeKey, nodeId: string) {
    dispatch({
      type: "SECRETARY_SPEND_SKILL_POINT",
      secretaryId,
      tree,
      nodeId,
    });
  }

  const tabBtn = (
    id: SecretarySkillTreeKey,
    label: string,
    spent: number,
  ) => (
    <button
      type="button"
      className={`secretary-skill-tab${tab === id ? " is-active" : ""}`}
      onClick={() => setTab(id)}
      aria-selected={tab === id}
      aria-label={`${label} — ${spent} points spent`}
    >
      <span className="secretary-skill-tab-label">{label}</span>
      <span className="secretary-skill-tab-pts">
        <span className="secretary-skill-tab-pts-sep" aria-hidden="true">
          {" "}
          ·{" "}
        </span>
        {spent} pt
      </span>
    </button>
  );

  return (
    <div className="secretary-skill-workbook">
      <div className="secretary-skill-tabs" role="tablist">
        {tabBtn("chief", "Chief of Staff", chiefPts)}
        {tabBtn("teamLead", "Team lead", leadPts)}
      </div>
      {tab === "chief" ? (
        <SkillTreeDiagram
          treeKey="chief"
          tree={trees.chief}
          ranks={progress.chiefSkillRanks}
          unspent={progress.unspentSkillPoints}
          onSpend={(nodeId) => spend("chief", nodeId)}
        />
      ) : null}
      {tab === "teamLead" ? (
        <SkillTreeDiagram
          treeKey="teamLead"
          tree={trees.teamLead}
          ranks={progress.teamLeadSkillRanks}
          unspent={progress.unspentSkillPoints}
          onSpend={(nodeId) => spend("teamLead", nodeId)}
        />
      ) : null}
    </div>
  );
}