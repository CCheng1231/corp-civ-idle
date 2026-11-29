/**
 * Appends 11/28/2026 changelog — job security attrition + shared police precinct aura.
 * Run: node scripts/append-changelog-nov28-job-security-police-aura.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "jobSecurity.ts + police precinct 5-charge 24h aura";

const NEW_ROWS = [
  [
    "11/28/2026",
    "SUMMARY — Job crews lose ~20% headcount when leaving an unprotected site (tier demand/coverage, Mall Cop / ex-bouncer / corporate security); police station shared 5-charge meter → 24h map aura waives security in 3-hex radius (offline save + online WorldMeta). Night Watchman removed, saves migrate to Mall Cop. Map: blue wash, outer white outline, station badge, drawer meter/toggle, dev Preview precinct aura.",
  ],
  [
    "11/28/2026",
    `Cursor AI: jobSecurity.ts, policePrecinct.ts, jobEngagementSim attrition, sharedJobSync charge, PolicePrecinctMapOverlay, engage-card warnings, jobSecurity tests — ${MARKER}.`,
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
  console.log("11/28/2026 job security / police aura changelog already present — skipping.");
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);