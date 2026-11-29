# Secretary progression

## Roster

- **Surtr** — start unlocked (`secretary_01`).
- **Xaihi** — Government Program (10 lifetime recruits); synced via `govProgram.xaihiUnlocked`.
- **Skadi, Fang Yi, Tang Tang** — milestone recruitment (random among remaining locked candidates).

## Roles

- One **Chief of Staff** (`chiefOfStaffId`) — company-wide chief tree bonuses + identity perk.
- **Team lead** per active `JobEngagement` (`teamLeadSecretaryId`) — unique identity perk per secretary (travel, work time, job income, travel supply, or unit-hours throughput) plus the shared team skill tree.

## Leveling & skills

- Max level **15**; **2 skill points** at roster unlock, then **2 skill points** per level gained.
- **Two skill tabs** (diagram UI in secretary detail): Chief of Staff and team lead — one shared point pool, prerequisites on.
- **Chief tree:** branched (cash/supply → build / research time & cost).
- **Team lead tree:** branched (work → travel/supply, payout/hours).
- Identity perks from the Secretary Stat sheet stack with allocated ranks (hybrid).
- **Paid skill reset:** `1000×level + 500×ranks spent` cash, clamped **$1,000–$25,000**. Refunds all spent skill points; identity perks unchanged. Paid from company cash (same pool as structure/recruitment costs).

### EXP sources

| Event | Recipient |
|-------|-----------|
| Structure complete | Chief |
| Research complete | Chief |
| Branch opened | Chief |
| Job shift complete | Team lead on that engagement (scales with crew size) |

## Recruitment milestones

| ID | Trigger |
|----|---------|
| `recruit_first_branch` | First branch site established |
| `recruit_net_worth_250k` | Net worth ≥ 250,000 |
| `recruit_secretary_mastery` | Any unlocked secretary at max level with **either** chief or team-lead tree fully ranked |

Offers use a random pick from `secretary_03`–`secretary_05` still locked. See also [gov-program-spec.md](./gov-program-spec.md) for Xaihi.

**Later on the modal** defers the offer (milestone stays eligible). Re-open: **Secretary → Roster** → **Open executive recruitment**.

## Code map

- State: `types.ts` (`secretaryUnlocks`, `secretaryProgress`, `secretaryRecruitment`)
- Skills: `secretarySkillData.ts`, `secretaryEffects.ts`, `secretarySkillReset.ts`
- EXP: `secretaryExp.ts`
- Gacha: `secretaryRecruitment.ts`, `SecretaryRecruitmentModal.tsx`