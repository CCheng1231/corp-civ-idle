/**
 * Appends 12/15/2026 changelog — slice B intel report playtest desk.
 * Run: node scripts/append-changelog-dec15-intel-desk.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "Slice B intel desk playtest";

const NEW_ROWS = [
  [
    "12/15/2026",
    "SUMMARY — Slice B playtest, still not signed off. Intel report row shows completion time after Read, then Expired if the contract is gone. Map expiry does the same after its clock. Dispatch no longer shows the short-shift or security-covered notes; a crew with no security still warns. Finished job rows stay off the Intel report except during the government dismiss step. Secretary Job desk is one bar: Intel report, Job Log, Teams, each with a mark. Job board tab is hidden. Clear all sits with the reports, not on the bar. Job Log and Teams stay in that bar, and the bar does not jump when you open the log. Notes sit under the log. Teams shows the count again (Teams 0/3). Do not start slice C until Chris says B is good.",
  ],
  [
    "12/15/2026",
    `Cursor AI: SecretaryBriefing, SecretaryDeskTabs, OfficeView, LogbookView, MapHexDrawer, JobPostingCard — ${MARKER}.`,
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
  console.log("12/15/2026 intel desk changelog already present — skipping.");
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);
