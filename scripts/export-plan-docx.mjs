import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(__dirname, "..");

function stripFrontmatter(text) {
  if (!text.startsWith("---")) return text;
  const end = text.indexOf("\n---", 3);
  return end === -1 ? text : text.slice(end + 4).replace(/^\s+/, "");
}

function parseInline(line) {
  const runs = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m;
  while ((m = re.exec(line)) !== null) {
    if (m.index > last) runs.push(new TextRun(line.slice(last, m.index)));
    const token = m[0];
    if (token.startsWith("**")) runs.push(new TextRun({ text: token.slice(2, -2), bold: true }));
    else runs.push(new TextRun({ text: token.slice(1, -1), font: "Consolas" }));
    last = m.index + token.length;
  }
  if (last < line.length) runs.push(new TextRun(line.slice(last)));
  if (!runs.length) runs.push(new TextRun(""));
  return runs;
}

function mdToParagraphs(md) {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let inCode = false;
  let inMermaid = false;
  let codeBuf = [];
  const flush = () => {
    for (const cl of codeBuf) {
      out.push(
        new Paragraph({
          children: [new TextRun({ text: cl, font: "Consolas", size: 20 })],
          spacing: { after: 0 },
        }),
      );
    }
    if (codeBuf.length) out.push(new Paragraph({ text: "", spacing: { after: 120 } }));
    codeBuf = [];
  };
  for (const line of lines) {
    if (line.trim().startsWith("```mermaid")) {
      inMermaid = true;
      continue;
    }
    if (inMermaid) {
      if (line.trim().startsWith("```")) inMermaid = false;
      continue;
    }
    if (line.trim().startsWith("```")) {
      if (inCode) {
        inCode = false;
        flush();
      } else inCode = true;
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    if (!line.trim()) {
      out.push(new Paragraph({ text: "", spacing: { after: 80 } }));
      continue;
    }
    if (line.startsWith("# ")) {
      out.push(
        new Paragraph({
          text: line.slice(2).trim(),
          heading: HeadingLevel.TITLE,
          spacing: { after: 200 },
        }),
      );
      continue;
    }
    if (line.startsWith("## ")) {
      out.push(
        new Paragraph({
          text: line.slice(3).trim(),
          heading: HeadingLevel.HEADING_1,
          spacing: { before: 240, after: 120 },
        }),
      );
      continue;
    }
    if (line.startsWith("### ")) {
      out.push(
        new Paragraph({
          text: line.slice(4).trim(),
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 180, after: 100 },
        }),
      );
      continue;
    }
    if (line.startsWith("#### ")) {
      out.push(
        new Paragraph({
          text: line.slice(5).trim(),
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 140, after: 80 },
        }),
      );
      continue;
    }
    if (line.startsWith("- ")) {
      out.push(
        new Paragraph({
          children: parseInline(line.slice(2)),
          bullet: { level: 0 },
          spacing: { after: 60 },
        }),
      );
      continue;
    }
    if (/^\d+\.\s/.test(line)) {
      out.push(
        new Paragraph({
          children: parseInline(line.replace(/^\d+\.\s/, "")),
          spacing: { after: 60 },
        }),
      );
      continue;
    }
    if (line.startsWith("|")) continue;
    out.push(new Paragraph({ children: parseInline(line), spacing: { after: 100 } }));
  }
  if (inCode) flush();
  return out;
}

async function writeDocx({ title, kicker, inputPath, outputPath, stripYaml }) {
  let md = readFileSync(inputPath, "utf8");
  if (stripYaml) md = stripFrontmatter(md);
  const children = mdToParagraphs(md);
  const doc = new Document({
    title,
    sections: [
      {
        children: [
          new Paragraph({
            children: [new TextRun({ text: kicker, italics: true, size: 22 })],
            spacing: { after: 300 },
          }),
          ...children,
        ],
      },
    ],
  });
  writeFileSync(outputPath, await Packer.toBuffer(doc));
  console.log("Wrote", outputPath);
}

const kicker = "Corp Civ Idle · design · December 2026";

await writeDocx({
  title: "Contracts, Intel, and RFPs (full plan)",
  kicker: `${kicker} · full plan`,
  inputPath: "C:/Users/T/.cursor/plans/rfp_and_intel_d0716110.plan.md",
  outputPath: join(repoRoot, "docs", "rfp-and-intel-plan.docx"),
  stripYaml: true,
});

await writeDocx({
  title: "Contracts, Intel, and RFPs (spec)",
  kicker: `${kicker} · implementation spec summary`,
  inputPath: join(repoRoot, "docs", "contracts-intel-rfp-spec.md"),
  outputPath: join(repoRoot, "docs", "contracts-intel-rfp-spec.docx"),
  stripYaml: false,
});