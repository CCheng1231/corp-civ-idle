/**
 * Appends 12/16/2026 changelog — slices C, D, and E.
 * Run: node scripts/append-changelog-dec16-slices-c-d-e.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "Slices C D E Dec 16";

const NEW_ROWS = [
  [
    "12/16/2026",
    "SUMMARY — Slices C and D signed off. Slice E coded, not signed off. Deploy is a small top-right button on a Solid report. A crew works one shift and leaves; extra people past that crew are not counted. Pay waits until the pool finishes. Private scout sits on the Secretary desk bar beside Log and finds several contracts for your board only, 48h. A 12h trip finds more than 8h (multiplier 2.6). Do not start slice F until Chris says E is good.",
  ],
  [
    "12/16/2026",
    `Cursor AI: SecretaryBriefing, PrivateScoutDialog, privateScout, jobEngagementSim, OfficeView, LogbookView, MapHexDrawer — ${MARKER}.`,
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
  console.log("12/16/2026 changelog already present — skipping.");
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);
