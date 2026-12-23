// Local text extraction only. The PDF viewer, renderer and scripting sandbox are unused.
import { copyFileSync, cpSync, mkdirSync } from "node:fs";

const source = new URL("../node_modules/pdfjs-dist/", import.meta.url);
const target = new URL("../ui/pdfjs/", import.meta.url);
mkdirSync(target, { recursive: true });
for (const [input, output] of [
  ["build/pdf.min.mjs", "pdf.js"],
  ["build/pdf.worker.min.mjs", "worker.js"],
]) {
  copyFileSync(new URL(input, source), new URL(output, target));
}
for (const folder of ["cmaps", "standard_fonts"]) {
  cpSync(new URL(folder, source), new URL(folder, target), { recursive: true });
}
