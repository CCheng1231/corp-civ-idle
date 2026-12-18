/**
 * Appends 12/14/2026 changelog — contract slice A and public intel slice B.
 * Run: node scripts/append-changelog-dec14-slice-a-b.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "Contract slice A card + slice B public intel";

const NEW_ROWS = [
  [
    "12/14/2026",
    "SUMMARY — Contract slice A: T2 card shows shift, Pool Hidden, a once-rolled payout range (low −30% to 0, high 0 to +20%), and a bonus word. T1 stays exact. Size is off the player card. Band math tested (Thin / Workable / Solid; Greenbelt 1 through Core 4; tutorial Greenbelt solid requirement 2). Slice B coded, playtest still open: public intel trip from the map. Only intel units have INT (T1 = 1, T2 = 5). Spent on arrival; recall before arrival spends nothing. Report on Secretary → Job → Intel report. Thin/Workable do not change the card. Intel stacks. No second trip while scouts are still traveling, and none after Solid. Solid reveals that player's pool, rate, and bonus. Map Send stays on the world map (Dispatch team). Deploy, private scout, and RFP are not in this pass.",
  ],
  [
    "12/14/2026",
    `Cursor AI: contractIntel.ts, intelTrip.ts, JobPostingCard, JobBoard, MapHexDrawer, MapIntelTripDialog, SecretaryBriefing, save migration — ${MARKER}.`,
  ],
];

if (!existsSync(workbookPath)) {
  console.error("Workbook not found:", workbookPath);
  process.exit(1);
}

const wb = XLSX.read(readFileSync(workbookPath), { type: "buffer" });
const rows = XLSX.utils.sheet_to_json(wb.Sheets.ChangeLog, {
  header: 1,
  defval: "",
});

if (rows.some((r) => String(r[1] ?? "").includes(MARKER))) {
  console.log("12/14/2026 slice A/B changelog already present — skipping.");
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);
