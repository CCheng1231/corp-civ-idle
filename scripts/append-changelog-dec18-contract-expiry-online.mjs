/**
 * Appends 12/18/2026 changelog — contract expiry labels, respawn fixes, online access errors.
 * Run: node scripts/append-changelog-dec18-contract-expiry-online.mjs
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import * as XLSXNS from "xlsx";
import { resolveWorkbookPath } from "./workbook-path.mjs";

const XLSX = XLSXNS.default ?? XLSXNS;
const workbookPath = resolveWorkbookPath();
const MARKER = "Contract expiry labels and job slot respawn Dec 18";

const NEW_ROWS = [
  [
    "12/18/2026",
    "SUMMARY — Public contracts: fixed misleading “Expires Finishing… · Expired” labels (contract expiry now uses its own countdown / “Expired”). Live board and map hex lists hide past-deadline postings. Offline and online maintenance free slots stuck on expired postings and respawn replacements (online reconciles Firestore jobSlots). Settings → Online shows the real access error; Firestore rules compare invite lockedEmail case-insensitively.",
  ],
  [
    "12/18/2026",
    `Cursor AI: jobBoard.ts, jobSlots.ts, sharedJobSlotSync.ts, SettingsView.tsx, onlineAccess.ts, firestore.rules — ${MARKER}.`,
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
  console.log("12/18/2026 contract expiry changelog already present — skipping.");
  process.exit(0);
}

rows.push(...NEW_ROWS);
wb.Sheets.ChangeLog = XLSX.utils.aoa_to_sheet(rows);
writeFileSync(workbookPath, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log(`Appended ${NEW_ROWS.length} rows to ChangeLog in ${workbookPath}`);