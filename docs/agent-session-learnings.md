# Agent session learnings (corp-civ-idle)

Living notes from Chris playtests and corrections. **Append after sessions** so new chats avoid repeating the same mistakes. Read with [`AGENTS.md`](../AGENTS.md) and [`docs/save-integrity.md`](save-integrity.md).

---

## Environment & shell (2026-11-05)

| Mistake | Do instead |
|---------|------------|
| `cd repo && git pull` on Windows **PowerShell** | Use `;` as separator: `cd repo; git pull origin main` (or run commands separately). |

---

## Save data — highest priority (2026-11-04 incident)

| Mistake | Do instead |
|---------|------------|
| Booting **fresh state** after a load/migration error, then **auto-save overwriting** the real Tim slot | Follow [`save-integrity.md`](save-integrity.md): set `saveLoadFailed`, quarantine, **never write** primary until user recovers. No `createInitialState()` overwrite on failed load. |
| Assuming “reset” without checking **account slot** (Tim vs Chris), **online vs offline**, or **port/origin** | Diagnose keys `corp-civ-idle-save-v2-{tim\|chris}` and gate mode before blaming code. |
| Touching persistence without reading `saveIntegrity.ts` | Any save-shape or migration change: backups, regression guards, online + offline paths. |

---

## Branch / open-office design (2026-11-03–04)

| Mistake | Do instead |
|---------|------------|
| Hiding establish UI when blocked (e.g. cost only) | **Still show** pad/establish flow; blockers belong on cost/button, not disappearance. |
| Dev map: **creating** a branch for testing | Dev enables **hex + pads** so **players** run establish flow (`mapDevOpenOffices` in shared layout). |
| Office cap label `branches/maxBranches` only | Use **company office sites**: **1/1** before Branch Management research; **1/2** with Branch Management; **1/3** after Massive Expansion L1, etc. (`companyOfficeSiteFraction`). |
| Treating pads as single-player-only | Pads are **shared-world slots per hex**; multiple players; pad frees when branch closes; Massive Expansion caps **company** branch count, not pad count alone. |
| Asking whether players see **other players’ research** | Out of scope — players never see others’ research; don’t clutter Q&A. |
| Missing **BM travel time**, log, and UI while in transit | Establish sends BM from **selected office**; consumed **on arrival**; show transit like jobs/teams. |
| Map **Home** button renamed to current branch | Label stays **Home**; click **centers map on selected office** (HQ or any branch). |
| Establish confirm: huge empty layout, wrong palette, square grey overlay | Match **world map tab** tokens; compact type scale; overlay respects **same border-radius** as panel (full cover). |
| Establish copy too long / wrong order | Title **Establish New branch**; BM cost **below** cash line; “Consumed when branch opens” — drop redundant “not returned to HQ”. |
| `Send` to Secretary without scrolling | Navigate **and** scroll to team / crew picker so player doesn’t hunt. |

---

## Player UI habits (2026-11-04)

| Mistake | Do instead |
|---------|------------|
| Unit totals as **4.0** | Integer display for unit counts on Home/overview. |
| Job map filter axis labeled like single **tower** | Filter dimension **Type**: tower, major hub, commercial lot, gov't. |
| **Contracts** block when hex has none | Omit section entirely. |
| Commercial lot pad labels: **space** vs **cost** hard to read | Fix contrast/size in hex drawer (map tab CSS). |
| Violating [`player-view-ui.mdc`](../.cursor/rules/player-view-ui.mdc): redundant blockers, intro fluff | Cost line = affordability; button = state; queue first. |

---

## Code & process

| Mistake | Do instead |
|---------|------------|
| Editing **`researchData.ts` / balance** casually during feature work (e.g. accidental build-time tweak) | Balance lives in committed data files only when **intentionally** tuning; run `npm run build` after. |
| Wiring map coords / visibility to **per-player save** without asking | Canon geography + shared branches → shared layout/Firestore; player-only toggles in **private settings** — **ask Chris** if unsure ([`AGENTS.md`](../AGENTS.md) landmark policy). |
| Large UI reads without **`git status` / `git diff`** | Repo often has WIP on `main`. |
| **Commit / push** without Chris asking | User rule: commit only on explicit request. |
| **`docs-pages.yml`** without enabling **Settings → Pages → GitHub Actions** | `deploy-pages` fails every `docs/**` push; remove workflow if public review links aren’t needed. |
| Full-repo grep instead of handoff **read order** | `AGENTS.md` → `docs/ui-principles.md` → target view + `progressionUi.tsx` + relevant CSS. |

---

## Progression hub UI — freeze header (2026-11-05)

| Mistake | Do instead |
|---------|------------|
| **`position: sticky` + solid `--bg`** on progression chrome | **Split pane:** `ProgressionTabStickyChrome` in `.progression-tab-frozen-header` **above** `HubSyncedTabScrollBody`; class `hub-synced-tab-view--progression-freeze`; transparent + optional hairline only. |
| Gap under resource bar on progression views | Override view **`gap: 0`** (`.operations-view` etc. had `gap: 0.85rem` between flex children). |
| Blur / heavy shadow on freeze row | Chris rejected; use scroll clip (content scrolls under fixed row boundary), not overlay mask. |

---

## Online map looked brighter on one account (2026-11-07)

| Mistake | Do instead |
|---------|------------|
| Assuming Tim vs Chris see the same map because they share `worlds/dev` | **Brightness/busyness** can differ when one save has **Map filter → landmark art off** and/or **Z1 layer filters**, while the other uses defaults (full baked landmarks = “brighter”). |
| Letting **map layout dev fields** live in each player’s private save online | Canon geometry comes from Firestore `shared/mapLayout` only (`SHARED_WORLD_MAP_SETTING_KEYS`); online **load + sync** strip those keys from private blobs and apply shared layout (`mergeOnlineSettings` / `applySharedWorldLayoutToGameState`). |
| Carrying **per-account dimming** into online co-play | `sanitizeOnlinePrivateMapClientSettings`: drop `mapZ1LayerFilters`; clear `mapShowWorldLandmarkArt: false` so online uses default **landmarks on** for everyone. |

---

## Map contract cards and intel trips (2026-12-14)

| Mistake | Do instead |
|---------|------------|
| Map **Send** jumps to Secretary → Job board | Stay on the world map and open the **Dispatch team** dialog there. |
| Intel send list uses the contract’s **work-crew tier** and lists farming units | Intel trips list **intel** units only. Resource gathering, defense, support, and special units have **no INT**. |
| Desktop device preview with touch emulation skips the S24 URL bar | A Windows/Mac platform is still a desktop preview. Show the phone frame and address bar. |
| Map Jobs/zoom use a fixed offset **plus** panel padding | Measure the bottom nav and pin those controls to its real height. |
| Thin/Workable rewrite the contract card | Card stays as it is until **Solid**. The band lives on the Intel report. |

---

## Contracts / intel planning (2026-12-11)

| Mistake | Do instead |
|---------|------------|
| Treating the plan checklist as **one implementation epic** | Ship **vertical slices** A→I in [`contracts-implementation-phases.md`](contracts-implementation-phases.md); first playtest after **C/D**. |
| Changing `JobPosting` + Firestore + Secretary UI in **one PR** | Offline intel loop first; RFP online after `sharedJobSlotSync.ts` path is stable. |
| Tuning RFP bid constants before intel/Deploy feels good | Bands + Deploy + work pay first; bid placeholders stay in plan until playtest. |
| Forgetting doc handoff after design sessions | Update `AGENTS.md`, spec md, run `node scripts/export-plan-docx.mjs` for Word. |

---

## Secretary intel desk (2026-12-15)

| Mistake | Do instead |
|---------|------------|
| Finished crew rows live on the Intel report | That list is intel only. Finished jobs stay in **Job Log**. Show a crew note there only while the government tutorial asks the player to dismiss it. |
| Job board, Open job log, and Clear all share one chip row | The desk is one bar: **Intel report**, **Job Log**, **Teams**. Clear all belongs with the report list. The Job board tab stays hidden until Chris asks for it. |
| An empty government cue slot stays in the Job header | Hide an empty cue row. Otherwise Job Log sits higher than Intel report and Teams, and the bar jumps. |
| Shift-size and “security covered” lines under Engage | Do not show those. Keep **Warning: This team does not have any security** when the crew has no defense and no police aura. |

---

## Secretary desk, work pay, and private scout (2026-12-16)

| Mistake | Do instead |
|---------|------------|
| A short crew stays until the pool drains, or a larger crew finishes the pool faster | One shift, then they leave. Headcount above the one-shift crew is **not counted**. There is no diminishing-returns curve on time. |
| Pay the crew when the shift ends or when they are recalled | Pay only when the **pool finishes**. Hours from an early leave stay on the bar and pay later if the contract is still open. Expiry drops that pay. |
| Deploy is a large “Deploy Recommended” control with a “Can send” line | The word is **Deploy**. Small button, top-right of the expanded Solid report. |
| Private scout is a text link under the intel reports | It is a segment on the desk bar, beside Log, same size as Intel report, Log, and Teams. It opens the dialog and does not switch the page. |
| Native spinner arrows on crew counts | Use **−** and **+**. Hide the browser arrows. |
| Teams count only job engagements | The heading counts every crew out: work, intel, and branch travel. Each row shows the composition. |
| “Go to report”, “Home” beside Send, and a dense map contract card | Intel action is **Report**, same size as Send. No “Home” label. Title is largest, expiry is smaller, and tier, duration, pay, and bonus share one line. |

---

## Secretary private scout page and desk parity (2026-12-17)

| Mistake | Do instead |
|---------|------------|
| Private scout as a modal | **Private scout** is a desk tab page: `PrivateScoutPanel` in `OfficeView`, same chrome as intel reports. |
| Lower tier should not change job count visibly | Tier **−1** uses a stronger quantity multiplier than +0; show range on Expected. |
| Clearing intel reports removes private finds from Private scout | `activePrivateScoutReports` ignores dismiss; only **expired** private postings drop off Active reports. |
| Log and Intel report use different filter positions or flat text rows | Share `logbook-activity-toolbar` width/inset; log rows use the same **visible card** as `.secretary-job-report` (`0.88` panel on portrait). |
| Clear all on intel with no warning | Confirm when `openIntelJobIds` still has open scouted postings; copy notes intel dismiss vs Private scout Active reports. |

---

## How to update this file

After a session where Chris corrects the agent twice on the same theme, add a row under the right section with date. Keep rows **actionable** (mistake → fix), not narrative.
