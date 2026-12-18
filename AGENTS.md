# Agent handoff (corp-civ-idle)

When working on **player-facing UI** or continuing a prior UI session, read first:

1. [`docs/ui-principles.md`](docs/ui-principles.md) — design rules, file map, resume checklist, recent state
2. [`.cursor/rules/player-view-ui.mdc`](.cursor/rules/player-view-ui.mdc) — auto-applied on `src/components/**` and `src/App.css`
3. [`.cursor/rules/cross-platform-layout.mdc`](.cursor/rules/cross-platform-layout.mdc) — Android / iOS / PC scaling, safe areas, 48px touch targets
4. **World map layout / zoom** — [`.cursor/rules/world-map-viewport.mdc`](.cursor/rules/world-map-viewport.mdc) when editing `WorldView`, `mapWorld`, or `mapViewport`; art direction **v0.1** — [`docs/world-map-v0.1.md`](docs/world-map-v0.1.md)
5. **Unit portrait art bank & skins** — [`docs/unit-art-bank.md`](docs/unit-art-bank.md) for banked higher-tier/Intel/Support contractor portraits (`src/game/unitPortraitAssets.ts`, switchable in **Secretary → Roster → Unit skins**).

**Balance numbers:** Committed in `src/game/structureBalanceData.ts`, `researchData.ts`, `jobHubData.ts` (code is source of truth). Optional reference sync: `node scripts/import-balance-from-workbook.mjs` (workbook: `Corp Idle Working.xlsx`). Metrics: `node scripts/balance-report.mjs` → `docs/balance-report.md`. See [`.cursor/rules/google-sheets-balance.mdc`](.cursor/rules/google-sheets-balance.mdc).

**Government Program quests:** Design [`docs/gov-program-spec.md`](docs/gov-program-spec.md). Excel sheets `Gov Program *` → `node scripts/build-gov-program-data.mjs` → `src/game/govProgramData.ts`. Patch sheets: `node scripts/patch-gov-program-excel.mjs` (close workbook first).

**Contracts, intel, and RFP (design locked Dec 13, 2026):** Next build is **slice A** only. Summary [`docs/contracts-intel-rfp-spec.md`](docs/contracts-intel-rfp-spec.md). Order: [`docs/contracts-implementation-phases.md`](docs/contracts-implementation-phases.md). Full design: `.cursor/plans/rfp_and_intel_d0716110.plan.md`. Word: `docs/rfp-and-intel-plan.docx`, `docs/contracts-intel-rfp-spec.docx` via `node scripts/export-plan-docx.mjs`. Likely touchpoints for A: `JobPostingCard.tsx`, `jobProcedural.ts`, `jobCatalog.ts`, `saveIntegrity.ts`. Later slices: `SecretaryBriefing.tsx`, `JobBoard.tsx`, `engineReducer`, `sharedJobSlotSync.ts`, `worldSync.ts`.

**Save integrity (mandatory):** [`docs/save-integrity.md`](docs/save-integrity.md) + [`src/game/saveIntegrity.ts`](src/game/saveIntegrity.ts). Never persist economy state outside `writeProtectedLocalSaveBlob` (offline/cache) or `savePrivateState` (Firestore). Load failures must set `saveLoadFailed` and quarantine — never auto-overwrite primary with `createInitialState()`.

**Agent learnings (repeat mistakes):** [`docs/agent-session-learnings.md`](docs/agent-session-learnings.md) — append after playtest corrections (shell, save, branch/map UI, process). Read at session start with this file.

**Session changelog:** **ChangeLog** tab in [`Corp Idle Working.xlsx`](Corp%20Idle%20Working.xlsx). Append via `scripts/append-changelog-*.mjs` (close Excel first if EBUSY).

**Online multiplayer:** Firestore `worlds/dev` — private saves, shared job board, map presence. Access via **access keys** (`src/multiplayer/onlineAccess.ts`) — playtester enters key once; browser binds via Anonymous Auth + `worlds/dev/bindings/{uid}`. Devs create keys in Settings or `scripts/create-access-key.mjs`. Read `useOnlineWorld.ts`, `worldSync.ts`, `browserLease.ts` before changing sync. **Firestore rules:** `firestore.rules` + [`docs/firestore-security.md`](docs/firestore-security.md). One browser tab per online account (lease on world meta).

**Resume prompt:**

```
Continue corp-civ-idle. Read AGENTS.md and docs/ui-principles.md first.
Follow .cursor/rules/player-view-ui.mdc for tab UI; world-map-viewport.mdc for map/layout.
Online work: useOnlineWorld.ts, worldSync.ts, browserLease.ts — test single tab per account.
Task: [specific tab or change]
```

**Contracts / intel implementation resume:**

```
Continue corp-civ-idle. Contracts / intel / RFP design is locked (Dec 13, 2026).
Slices A–D are signed off (Dec 16, 2026). Slice E (private scout) is coded; desk UI playtest polish Dec 17 — still needs sign-off before slice F.

Read:
1. AGENTS.md (Contracts section + Recent state Dec 17)
2. docs/contracts-implementation-phases.md — slice E status, then slice F only after Chris says E is good
3. docs/contracts-intel-rfp-spec.md — Dec 16–17 playtest choices
4. docs/agent-session-learnings.md — Dec 16–17 desk / work / scout rows

Playtest slice E before building slice F:
- Secretary desk bar: Intel report, Log, Private scout, Teams. **Private scout** is its own page (Duration, Tier, Expected, crew, Active reports). Job board tab stays hidden.
- 4h / 8h / 12h. Lower tier (−1) finds more jobs than +0; +1 finds fewer. 12h finds more than 8h. Region is the selected office. Jobs land on your board only, for 48h, and stay off the map.
- Only intel units. Spent on arrival. Recall before arrival spends nothing. More INT improves the band, not the count.
- On arrival: Intel report lists the finds (gold card for private scout). Send opens dispatch. Clear all on intel warns if open scouted contracts remain; clearing intel does not hide Active reports on Private scout until those contracts expire.

Do not start RFP or Firestore feature work until Chris says E is good.
```

**Next focus (Nov 5, 2026 — Chris):** **Secretary system** (gameplay/logic, not hub UI polish). Progression + Secretary **hub tab UI pass is done** — see **Recent state (Nov 5, 2026 — hub UI pass complete)** below and `docs/ui-principles.md`. Start with `secretaryData.ts`, `secretaryRoles.ts`, `engineReducer` / job engagement paths, `SecretaryBriefing.tsx`, `JobBoard.tsx`; online job board in `worldSync.ts` if shared postings change.

**When implementing contracts/intel:** use **Contracts / intel implementation resume** above. Slices **A–D** are signed off. Slice **E** is coded and in playtest. Do not start slice **F** until Chris says E is good.

**Recent state (Dec 17, 2026 — slice E desk UI playtest):**

- **Private scout page:** Duration and Tier chips (No preference, +1, +0, −1), Expected contract count and tier, Expected Intel Result from crew, intel-only send, **Active reports** (dismissed intel on Intel report still lists here until contracts expire).
- **Desk parity:** Intel report and Log share filter toolbar placement, list card chrome (`rgba(8,12,18,0.88)`), title + time on one row, private scout gold reports/cards, expandable log detail for scout spend.
- **Intel list:** Filter (Private scout, Public intel, Read/Unread), Clear all warns on open scouted jobs.
- **Next:** Chris playtest sign-off on slice E. Slice F only if E is good.

**Recent state (Dec 16, 2026 — slices C and D signed off, slice E coded):**

- **Slice C:** Solid reports have **Deploy**, small, top-right of the expanded report. Thin and Workable do not. Engage at 0 security is allowed. Team cap blocks Deploy.
- **Slice D:** One shift, then the crew leaves. Headcount past the one-shift crew is not counted. Pay lands when the pool finishes. Early leave keeps the hours on the bar and pays later if the contract is still open.
- **Slice E:** Private scout is a desk-bar segment beside Log. 4h / 8h / 12h, several finds, 48h on your board only. 12h multiplier is 2.6. Scouts are spent on arrival.
- **Desk bar:** Intel report, Log, Private scout, Teams. Same segment size. Job board tab stays hidden. Clear all stays with the reports. Log shows crew-return rows only.
- **Next:** Playtest slice E. Slice F only if Chris says E is good.

**Recent state (Dec 15, 2026 — slice B desk playtest):**

- **Intel report row:** completion time after Read. If the contract is gone, **Expired** follows the clock (map expiry does the same).
- **Dispatch:** short-shift and “security covered” notes are gone. No-security warning stays.
- **Desk bar:** Intel report, Job Log, Teams. Job board tab is hidden. Clear all sits with the reports. Finished jobs are not on the intel list. Notes sit under the log. Teams shows **0/3**. The bar does not jump between those three pages.
- **Next:** Slice B is not signed off. Slice C only if Chris says B is good.

**Recent state (Dec 14, 2026 — slice A done, slice B coded):**

- **Slice A:** T2 card hides the pool, shows a rolled payout range (−30% to 0 on the low end, 0 to +20% on the high end) and a bonus word. T1 stays exact. Size is off the player card. Band math is tested. Region modifiers are Greenbelt 1 through Core 4.
- **Slice B:** Public intel trip from the map. Only intel-category units have INT (T1 = 1, T2 = 5). Spent on arrival; recall before arrival spends nothing. Intel report is on Secretary → Job. Thin/Workable leave the card unchanged. Intel stacks. No second trip while scouts for that posting are still traveling, and none after Solid. Solid reveals that player’s pool, rate, and bonus. Deploy is not built.
- **Map:** Send stays on the world map and opens Dispatch team. Contract cards use tier colors, Dur/Payout/Bonus colors, and an underline on a known bonus. Jobs and zoom sit on the measured bottom nav.
- **Next:** Playtest slice B, then slice C (Deploy Recommended) only if Chris says B is good.

**Recent state (Dec 11, 2026 — contracts / intel / RFP design pass):**

- **Docs:** `docs/contracts-intel-rfp-spec.md`, `docs/contracts-implementation-phases.md`, plan `.cursor/plans/rfp_and_intel_d0716110.plan.md`, Word via `scripts/export-plan-docx.mjs`.
- **Locked:** public/private/RFP umbrella; intel bands; Intel report + Deploy (Solid); Deal Craft after Solid; RFP bid math; private scout 4/8/12h; map region table (proc gen later). Policy: no intel guards, no PvP on RFP crews, no secretary stamina.
- **Dec 12, 2026 — RFP crews:** **PR team** (Team A) stays after the report; spent on withdraw or expiry. **Project team** goes home unspent on withdraw (no lock). **Cancel** (24h RFP lock, no pay) is only after you won and are working. Room pressure = other players’ PR teams; report every 30 minutes; score uses the true count at close. One on-site slot; two while a reinforcement is traveling.
- **Open:** playtest numbers (`tripMinFactor`, bid constants, negotiate fail × tier); named-business scout = future.
- **Code:** unchanged until explicit build request.

**World map landmark art (player view):** Mixed art — **baked PNG** (unique/heroes) + **inline SVG** (simple repeats); HQ/office **CSS 3D** stays overlay. Registry `mapLandmarkArtRegistry.ts`, sites `mapLandmarkInstances.ts`, policy `mapLandmarkPolicy.ts`.

**World landmark policy (Chris, Oct 2026):**
- **Canon world-building** — Gov, hubs, multi-hex structures: fixed map geography for **everyone** (layout/canonical JSON + providers), not per-player save.
- **Same canon art** — Gov/hubs/uniques: one shared asset set for the world (not per-save builds).
- **Per-player show/hide** — `settings.mapShowWorldLandmarkArt` in **private save only** (Tim off ≠ Chris off; online = follows that account's devices). **Filter** below HQ. When off, hide landmark art + site rings on that client.
- **Future cosmetics** — world landmarks stay shared; player skins (e.g. own HQ/office) affect **only that player's view** of their assets, not what others see on the map.
- **Agent habit:** if unsure canon vs player-owned or shared vs private visibility, **ask Chris** before wiring coords to `GameState`.

**Recent state (Nov 5, 2026 — hub UI pass complete):**

- **Progression tabs (Structure / Recruit / Research):** Catalog toolbar — dark chips; **Info** + **Hide locked/maxed/completed** + **Collapse all** on one row. **Overview** firm-wide research deduped vs queue. Structure cards: no `Max: N` line; buttons **Max** / **Queue max**; maxed portrait cards compact.
- **Freeze header (Excel-style):** `ProgressionTabStickyChrome` + `hub-synced-tab-view--progression-freeze` — Section/Office (+ Info on home tabs) **outside** scroll; transparent + hairline; no solid sticky mask. Applied to Structure, Recruit, Research, **Secretary Roster / Job / Log**.
- **World map:** Info top-left (same band as Home); copy in `progressionCatalogInfoContent.ts` (`worldMap`).
- **Naming:** Secretary tab **Roster** (id `roster`); save + localStorage migrate legacy `roaster`. Assets `Secretary_*_Roster.jpg`.
- **Changelog (Excel):** `append-changelog-nov5-structure-reorg.mjs`, `append-changelog-nov5-roster-spelling.mjs` (+ earlier Nov UI rows if present). **Do not reopen hub UI unless Chris asks.**

**Recent state (Oct 30, 2026 — Build + Research category art):**

- **Build tab:** Pass 2 wired — Essentials v4, Departments v4, Power & research v4, Recruitment structures v1 (`structure*Art.ts`, `OfficeStructurePanel`). Review: `docs/structure-category-review/`.
- **Research tab:** Pass 2 wired — Resources v2, Payouts v4, Discover v1, Operations v1 (`research*Art.ts`, `ResearchView`). Review: `docs/research-category-review/`.
- **Category banners:** Structure / Recruit / Research summary strips **9.5×2.82rem** (`06-job-board.css`).
- **Recruit tab roster cards:** All 17 roles wired — `unitPortraitAssets.ts`, `UnitCardPortrait.tsx`, `unitPortraitCardFraming.ts`. Review: `docs/unit-portrait-review/` (+ `unit-wire-defaults.js`). Structure recruitment category: `structureRecruitmentArt.ts`.

**Recent state (Oct 28, 2026 — map filter + landmark pipeline):**

- **Multi-hex (dormant):** enable sites in `mapLandmarkCanonSites.ts` (`canonMultiHexLandmarkProviders`); helpers `landmarkArtInstanceMultiHex`, `playerLandmarkArtInstanceAtCoord`.
- **Top-right Filter:** world landmarks only (`MapWorldLandmarkFilterControl.tsx`). Z1 overlay code remains (`WorldMapZ1ProceduralOverlay`, `mapZ1LayerFilters` in settings) for later — no player UI yet.
- **Gov bake:** lazy chunk `mapLandmarkBakedAssets.ts`; regen via `node scripts/key-gov-capitol-bake.mjs` (`--master` PNG when ready).
- **Inspect:** hex drawer shows landmark site id / footprint when landmark art is on.

**Recent state (Oct 28, 2026 — map landmark art registry):**

- **Gov + major hubs** drawn through `MapLandmarkArtLayer` (not one-off markers in `WorldView`).

**Recent state (Oct 27, 2026 — major hub + Gov capitol on map):**

- **Major hubs + Gov:** site providers in `mapLandmarkInstances.ts`; art via `MapLandmarkArtLayer` (`major-hub-supertall` vector, `gov-capitol` baked `@2x`).

**Prior (Oct 9 — player map 3D towers):**

- **Player HQ 3D:** `MapPlayerHqTower3D.tsx` — solarpunk **canopy A** (glass core + garden pods); `variant` mine (green) / peer (blue); overlay in `map-hq-towers-layer-untilted` (counter-tilt vs map tilt); hex HQ/branch fill hidden on player view at authored HQ coords.
- **Office towers 3D:** `MapOfficeTower3D.tsx` — per-tower styles from `hq-tower-solarpunk-demos.html` (`officeTowerVisualStyle` / `OFFICE_TOWER_VISUAL_STYLE` in `mapWorld.ts`); coords via `officeTowerMapSites(settings)`; same overlay layer; `hex-tile-tower` hidden on player view at tower hexes.
- **Sizing / tilt:** `mapHqTowerDimensionsFromHexScreenPx`, `mapHqTowerPresentationTiltDeg` in `mapViewport.ts`.
- **Dev map:** schematic hex colors + `MapPlayerHq3DMarker` SVG; no HTML office/HQ extrusion overlay.

**Prior (Oct 7 — Z1 frame + Z2 + plate v2):** Z1 base v5 + `z1-layout-canonical.json`; Z1 plate viewBox + haze; Z1→Z2 crossfade 100–120%; world-plate AI rim v2; hub lock in `mapLayoutLock.ts`. See `docs/z1-world-extend-gen-spec.md`.

Before large UI reads, check `git status` / `git diff` — this repo often has in-progress work on `main`.
