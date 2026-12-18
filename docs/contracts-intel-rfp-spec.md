# Contracts, intel, and RFP — design spec

**Status:** Design locked (Dec 11, 2026). **RFP PR team update:** Dec 12, 2026. **Implementation:** not started — use [`contracts-implementation-phases.md`](contracts-implementation-phases.md).  
**Canonical detail + examples:** `.cursor/plans/rfp_and_intel_d0716110.plan.md`  
**Word:** [`rfp-and-intel-plan.docx`](rfp-and-intel-plan.docx) (full plan) · [`contracts-intel-rfp-spec.docx`](contracts-intel-rfp-spec.docx) (this summary). Regenerate: `node scripts/export-plan-docx.mjs`

---

## Umbrella

| Lane | Summary |
|------|---------|
| **Public contract** | Shared board; staff and work; shared progress bar |
| **Private contract** | Office area scout → finder’s board only, 24–48h |
| **RFP** | Competitive bid; no rate negotiation |

**Deal Craft** (ex–Bid Modeling): negotiate on public/private **after Solid intel** only.  
**Proposal Desk:** unlocks RFPs on the board.

---

## Map regions (future proc gen)

| Region | Region tier / intel modifier | Public job mix (target) |
|--------|------------------------------|-------------------------|
| Greenbelt | 1 | T1 only |
| County | 2 | 30% T1 · 70% T2 |
| Metro fringe | 3 | 30% T2 · 70% T3 |
| Core | 4 | 30% T3 · 70% T4 |

**Card visibility:** All accounts see the **same** fields for a posting tier. T2 uses per-post **payout ranges** so cards are not identical. No veteran/new-account split.

Today: [`jobProcedural.ts`](../src/game/jobProcedural.ts) is T1/T2 only; region wiring later.

---

## Public contract cards

- **Contract info:** one line — shift + pool (T1 full; T2 pool hidden until intel).
- **T2 payout:** range until intel; pool hidden until intel; bonus = word until intel.
- **Size** not on player card (internal proc gen may keep size bands).

---

## Intel bands (Thin / Workable / Solid)

```
intelSent = sum(INT per intel-category unit on trip)   // T1=1, T2=5 per unit (MVP)
// Resource gathering, defense, support, and special units have no INT.
solidReq = (jobTier × 5) × regionIntelModifier
```

| Band | Rule |
|------|------|
| Solid | intelSent ≥ solidReq |
| Workable | ≥ 50% of solidReq |
| Thin | < 50% of solidReq |

Show band on dispatch confirm. Units **spent on trip complete**; recalled before complete = not spent.

**Dec 14, 2026 — slice B playtest choices:**

- **Thin and Workable** do not change the contract card. They only appear on the Intel report.
- **Solid** fills in that player’s pool, rate, and bonus numbers.
- A later public trip **adds** INT. Block another trip only while scouts for that posting are still traveling. After Solid, no more trips on it.
- Only **intel** units can be sent. T1 intel = 1 INT, T2 intel = 5 INT.

**Tutorial:** T1 Greenbelt quest only: `solidReq = 2` (1 INT Workable, 2 INT Solid).

### Private scout

- Desk tab **Private scout** (page, not modal): Duration/Tier chips, Expected count, Intel Result from crew, **Active reports** (survives Intel report **Clear all** until contracts expire). Dec 17, 2026.
- Office sets region; 4 / 8 / 12 h trips.
- Tier pref quantity: no pref ×1.1, +1 ×0.65, +0 ×1, −1 ×1.55. A lower tier finds more contracts, and the shown range moves. Dec 17, 2026.
- `durationMult`: 4h=1.0, 8h=1.9, 12h=2.6. The old 1.8 made a 12h trip find fewer jobs than 8h. Dec 16, 2026.
- **~3 ± 1** private finds at minimal (4h, tier 0), then × duration × tier pref.
- `tripMinFactor`: **same** for all hour lengths (playtest); more intel → better band, not lower min per hour.
- Intel trips: **no guards** (units consumed).

---

## Intel report (Secretary)

Replaces Job reports tab. Types: public intel, private scout, RFP intel, **RFP result** (win/loss).

**Solid only:** recommended crew and a **Deploy** button, top-right of the expanded report. The label is **Deploy**. Workable/Thin have no Deploy. Dec 16, 2026.

### Recommended crew (#5)

```
recommendedWork = ceil(unitHoursTotal / shiftHours)
```

- Prefill cheapest eligible **farming** unit; security = **minimum** to meet [`jobSecurity`](../src/game/jobSecurity.ts).
- Pool = `cashPerUnitHour × unitHoursTotal` ([`hiddenTotalCash`](../src/game/jobCatalog.ts)).
- Partial deploy: Engage allowed with warning; pay on **job finish** only.

---

## Work phase (#2)

- One shift, then the crew leaves, even if the pool is still open. Headcount past the one-shift crew is not counted. A larger crew does not finish faster. Dec 16, 2026.
- Pay when the pool finishes. Recall or shift-end before that: no cash yet, hours stay on the bar, and pay lands if the pool finishes before the contract expires. Expiry drops that pay.
- Public: **shared bar**; each player paid their share of unit-hours.

---

## Negotiation (Deal Craft)

| | |
|--|--|
| **Gate** | **Solid** intel on that posting |
| **Odds** | Intel tier + count; Deal Craft / research; connection optional later |
| **Success** | +10% → +50% on **your** hours only |
| **Fail (v1)** | ~**70%** on your hours; job tier may adjust later |
| **Intel** | Spent on engage lock |

Not on RFPs.

---

## RFP (summary)

In-game: **PR team** (Team A) and **project team** (Team B).

- **PR team** sits on the client, gathers Thin / Workable / Solid, and on a **corporate** RFP also adds sway. They stay after the report is in. They are spent on **withdraw** or **RFP expiry**, not when the report first completes. Time on site does not raise the band; more PR units do, when they arrive.
- **Report tick:** on arrival, then every **30 minutes** (playtest): other players’ PR teams, and bidder count. The corporate score uses the **true** other-PR count at close. Placeholder `P_room = min(1.25, 1 + 0.10 × otherPr)`.
- **Government:** PR team still reports. Score ignores them. Card copy says so in-world.
- **Slots:** PR on site = 1. A dispatch on the road = 2. Arrival merges back to 1. Extra PR units travel with the project team as one dispatch.
- **Withdraw** (window still open): PR team spent, project team goes home unspent, no lockout.
- **Cancel** (after you won, while the project team is working): crew goes home, no pay, no other RFP for 24 hours.
- You may bid with no PR team. Units still on the road when the window closes are not spent.
- **bidScore:** corporate `A_sway × B_effective`; government `B_effective`.
- **Pay:** only when the work pool finishes.

Bid constant **placeholders** in plan (w_c, k_A, P_room, …) — playtest tune.

---

## Policy (Chris Dec 2026)

- No PvP on RFP-locked crews. No exact rival bids. No secretary stamina (overworked downtime maybe later).
- RFP defense units only if **client requests** that type.
- Named-business scout = **future** (not area-only); see plan **Out of this pass**.

## Still tuning (playtest)

- `tripMinFactor` numeric, bid constants, office scale on `3±1`, negotiate fail × job tier, per-role INT on cards

---

## Related code (today)

| Area | File |
|------|------|
| Job pool / unit-hours | `jobCatalog.ts`, `jobProcedural.ts` |
| Engage / crew | `jobEngage.ts`, `MissionCrewPicker.tsx` |
| Cards | `JobPostingCard.tsx` |
| Secretary reports | `SecretaryBriefing.tsx`, `secretaryBriefing.ts` |
| Research | `researchData.ts` (`bid_modeling`) |