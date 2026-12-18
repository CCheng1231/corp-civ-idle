# Contracts, intel, and RFP — implementation phases

**Planning complete:** Dec 13, 2026 (Chris). **Dec 16, 2026:** slices **A–D** are signed off. Slice **E** (private scout) is coded; **Dec 17, 2026** desk UI playtest polish (Private scout page, Log/Intel alignment). **Next:** Chris signs off E. Slice **F** only if E is good.

## Planning record (artifacts)

| Artifact | Location |
|----------|----------|
| Design summary | [`contracts-intel-rfp-spec.md`](contracts-intel-rfp-spec.md) |
| Full design + examples | `.cursor/plans/rfp_and_intel_d0716110.plan.md` |
| This implementation order | `contracts-implementation-phases.md` |
| Agent handoff | [`AGENTS.md`](../AGENTS.md) — Contracts section + Recent state Dec 11 |
| Word (share/review) | `rfp-and-intel-plan.docx`, `contracts-intel-rfp-spec.docx` — `node scripts/export-plan-docx.mjs` |
| Session pitfalls | [`agent-session-learnings.md`](agent-session-learnings.md) — Contracts / intel planning |

**Locked scope (implement from spec/plan; tune at playtest):** public / private / RFP umbrella; intel bands; Intel report + Deploy (Solid); Deal Craft after Solid (not RFP); private scout 4/8/12h; RFP bid math; region table for later proc gen. **Out of this pass:** named-business scout, intel guards, PvP on RFP crews, secretary stamina, exact rival bids.

**Design:** [`contracts-intel-rfp-spec.md`](contracts-intel-rfp-spec.md) · `.cursor/plans/rfp_and_intel_d0716110.plan.md` (Cursor plan; exported as [`rfp-and-intel-plan.docx`](rfp-and-intel-plan.docx)).

Ship **one playable step per slice**. Decide that slice’s open numbers at the start, then build. Do not start the next slice in the same PR.

| Slice | Player can… | Decide at the start | Leave for later |
|-------|-------------|---------------------|-----------------|
| **A** (done Dec 14) | Read a T2 card: shift, hidden pool, payout range, bonus as a word. Band math exists in tests. Today’s map regions supply `regionIntelModifier` (Greenbelt 1 … Core 4). | Payout band: low end −30% to 0, high end 0 to +20%. Rolled once per posting. | Trips, reports, Deploy |
| **B** (signed off) | Send a **public** intel trip. On complete, units are spent and an **Intel report** appears. Solid fills in that player’s card. Recall before arrival spends nothing. | Thin/Workable leave the card unchanged. Intel stacks. Block a second trip only while one is still traveling. After Solid, stop. Only intel units have INT. | Private scout, RFP, online reveal, Deploy |
| **C** (signed off Dec 16) | From a Solid public report, **Deploy** into the real engage flow, including a short crew and a full team cap | Engage at **0 security** is allowed. The no-security warning stays. Team cap blocks Deploy. | Deal Craft |
| **D** (signed off Dec 16) | Work one shift and get paid when the pool finishes. A short crew leaves when the shift ends. Anyone past the one-shift crew is not counted. | Recall or shift-end before the pool finishes: no cash yet. Those hours pay if the pool later finishes. Expiry drops that pay. | RFP |
| **E** (coded Dec 16, UI Dec 17) | Run a 4 / 8 / 12 hour **private** scout onto your board only. **Private scout** desk page: chips, crew, Expected + Intel Result, **Active reports**. Intel/Log share toolbar + card layout. | Several finds; tier −1 quantity **×1.55**, +1 **×0.65**. 12h **×2.6**. Fixed **48h** expiry. Clear intel warns if open scouts remain. | Named businesses, map pins; slice F until E signed off |
| **F** | On one machine: send a **PR team**, hold, add units, send a **project team** (slot 1 → 2 → 1), withdraw with no lock, or let the RFP expire. Win, work the job, or cancel after the win (24h lock, no pay). Government score ignores PR | Proposal Desk as research or structure. Award against a stand-in rival so a single player can win and lose | Other players, 30-minute tick |
| **G** | Online: other players’ PR teams move room pressure. Report refreshes every 30 minutes. Score uses the true count at close | What second-highest / second-lowest do with **one** qualifying bid | Exact rival packages |
| **H** | **Deal Craft** on a public or private contract after Solid | The success-chance table. "~70%" stays the pay you keep on a miss | Connection as an odds boost |
| **I** | Regions roll the future job mix (T3 / T4) | Proc-gen weights | New map art |

**Playtest gates:** after **B** (send scouts and read a report), after **D** (deploy and get paid), after **F** (one player runs an RFP), after **G** (two players move room pressure).

Open questions are decided at the start of the slice that needs them, not in a separate design pass.

## High-risk integrations (read before coding)

- [`saveIntegrity.ts`](../src/game/saveIntegrity.ts) — version new per-posting intel / private-find fields; never overwrite primary on load failure.
- [`sharedJobSlotSync.ts`](../src/multiplayer/sharedJobSlotSync.ts) — do **A–D** offline/local before attaching shared postings.
- RFP — separate reducer/UI path from in-place `JobPosting` refactor.

## Pure logic modules (unit-test first)

- Intel bands: `intelSent`, `solidReq`, band tier
- Recommended crew: `recommendedWork`, cheapest farming + min security (`jobSecurity.ts`)
- RFP (later): `bidScore`, WEI effective

## MVP cheats (allowed)

- Fixed **48h** private TTL before 24–48 random
- Greenbelt tutorial: `solidReq = 2` as **code special case**
- Regions: modifier **1** until `jobProcedural.ts` grows
- Negotiate UI stub until **D** feels good

## Related code today

See **Related code** table in [`contracts-intel-rfp-spec.md`](contracts-intel-rfp-spec.md).

**Regenerate Word exports:** `node scripts/export-plan-docx.mjs`