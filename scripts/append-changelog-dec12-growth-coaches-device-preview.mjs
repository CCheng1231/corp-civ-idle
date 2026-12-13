/**
 * Appends 12/12/2026 changelog — Growth Program coach polish + device preview layout.
 * Run: node scripts/append-changelog-dec12-growth-coaches-device-preview.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "Growth coaches R&D gate + device preview";

const NEW_ROWS = [
  [
    "12/12/2026",
    "SUMMARY — Government Program growth polish: Step 4 After-action routes to Secretary → Job → Reports tab (not Gov't Prog only); dismiss-report coach scrolls highlight to ×. Executive roster — post–Xaihi coach to double-click/tap Secretary shortcut back to landing; roster layout drops empty Chief spacer and duplicate gold banner. Step 5 R&D — require Department of R&D Lv 1 upgrade coach (Home → Structure → dept_rnd) before Research queue; queue spotlight targets only unlocked+affordable projects; reconcile on Research mount. Settings/device preview — container-query CSS gen, layout viewport hooks, production preview styles.",
  ],
  [
    "12/12/2026",
    `Cursor AI: govProgram.ts, types, engineReducer, govProgramCoachScroll, GovProgramExecutiveRosterReturnCoach, GovProgramStructureNavCoach, OfficeView, SecretaryRosterView, ResearchView, GovProgramCoachSpotlight, device preview hooks/CSS, govProgramFailsafe.test — ${MARKER}.`,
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
  console.log(
    "12/12/2026 growth coaches / device preview changelog already present — skipping.",
  );
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);