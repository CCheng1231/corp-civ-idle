import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const stylesDir = path.join(__dirname, "../src/styles");

function extractMaxWidthBlocks(css, width) {
  const needle = `@media (max-width: ${width}px)`;
  const blocks = [];
  let i = 0;
  while (true) {
    const idx = css.indexOf(needle, i);
    if (idx === -1) break;
    let j = idx + needle.length;
    while (j < css.length && css[j] !== "{") j++;
    if (j >= css.length) break;
    let depth = 1;
    const start = j + 1;
    j++;
    while (j < css.length && depth > 0) {
      if (css[j] === "{") depth++;
      else if (css[j] === "}") depth--;
      j++;
    }
    blocks.push(css.slice(start, j - 1).trim());
    i = j;
  }
  return blocks;
}

const sources = [
  { file: "05-hub-tabs.css", widths: [960] },
  { file: "07-portraits.css", widths: [960] },
  { file: "10-portraits-tall.css", widths: [960] },
  { file: "12-secretary-portrait.css", widths: [960, 768] },
  { file: "14-mobile.css", widths: [768] },
  { file: "06-job-board.css", widths: [720] },
];

const byWidth = new Map();
for (const { file, widths } of sources) {
  const css = fs.readFileSync(path.join(stylesDir, file), "utf8");
  for (const w of widths) {
    const blocks = extractMaxWidthBlocks(css, w);
    if (!byWidth.has(w)) byWidth.set(w, []);
    for (const b of blocks) {
      byWidth.get(w).push({ file, body: b });
    }
  }
}

let out =
  "/* Mirror viewport @media inside .device-preview-webview (@container s24-screen). */\n";
out += "/* Regenerate: node scripts/gen-device-preview-container-css.mjs */\n\n";
out +=
  "html.desktop-device-preview .device-preview-webview {\n" +
  "  --tab-hero-portrait-col-min: var(--tab-hero-portrait-col-min-narrow);\n" +
  "  --tab-hero-portrait-col-max: var(--tab-hero-portrait-col-max-narrow);\n" +
  "}\n\n";

const widths = [...byWidth.keys()].sort((a, b) => b - a);
for (const w of widths) {
  const entries = byWidth.get(w);
  out += `@container s24-screen (max-width: ${w}px) {\n`;
  for (const { file, body } of entries) {
    out += `  /* from ${file} */\n`;
    out +=
      body
        .split("\n")
        .map((line) => `  ${line}`)
        .join("\n") + "\n\n";
  }
  out += "}\n\n";
}

const outPath = path.join(stylesDir, "17-device-preview-container-queries.css");
fs.writeFileSync(outPath, out);
console.log("Wrote", outPath, "bytes", fs.statSync(outPath).size);