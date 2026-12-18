/**
 * Appends 12/17/2026 changelog — slice E private scout desk UI.
 * Run: node scripts/append-changelog-dec17-slice-e-ui.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "Slice E private scout desk UI Dec 17";

const NEW_ROWS = [
  [
    "12/17/2026",
    "SUMMARY — Slice E playtest polish (still not signed off). Private scout is a desk page, not a popup: Duration and Tier chips, Expected and Expected Intel Result, crew send, Active reports. Desk bar matches Intel report / Log / Teams. Log and intel share the same filter toolbar, card chrome, and title/time layout. Clear all warns when open scouted contracts remain. Dismissed intel reports still show on Private scout until contracts expire.",
  ],
  [
    "12/17/2026",
    `Cursor AI: PrivateScoutPanel, SecretaryBriefing, LogbookView, privateScout — ${MARKER}.`,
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
  console.log("12/17/2026 slice E UI changelog already present — skipping.");
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);