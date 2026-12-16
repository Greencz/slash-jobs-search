import test from "node:test";
import assert from "node:assert/strict";
import * as pdf from "pdfjs-dist/legacy/build/pdf.mjs";
import { collect, extractPdf } from "../src/imports.js";

function syntheticCV() {
  const stream = "BT /F1 14 Tf 50 650 Td (Skills: Writing, Editing) Tj ET";
  let text = "%PDF-1.4\n";
  const offsets = [];
  for (const body of [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
  ]) {
    offsets.push(text.length);
    text += offsets.length + " 0 obj\n" + body + "\nendobj\n";
  }
  const start = text.length;
  text += "xref\n0 6\n0000000000 65535 f \n";
  for (const o of offsets) text += String(o).padStart(10, "0") + " 00000 n \n";
  return new File(
    [
      text +
        "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" +
        start +
        "\n%%EOF",
    ],
    "sample.pdf",
  );
}
test("a local PDF yields pending suggestions only", async () => {
  const file = syntheticCV();
  const raw = await extractPdf(file, pdf);
  const { notes } = collect(raw, file.name, "profile");
  assert.deepEqual(
    notes.map((n) => n.label),
    ["Writing", "Editing"],
  );
  assert.ok(notes.every((n) => n.status === "pending"));
});
