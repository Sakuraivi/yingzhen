import { splitStories } from "./chapters.js";

class ImportError extends Error {}

// Keep PDF.js item order and join adjacent runs when a line changes font.
function pageLines(items) {
  const lines = [];
  let text = "",
    size = 0,
    y;
  function flush() {
    if (text.trim()) lines.push({ text: text.trim(), size });
    text = "";
    size = 0;
  }
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    const baseline = item.transform[5];
    if (text && Math.abs(baseline - y) > Math.max(1, size * 0.5)) flush();
    text += item.str;
    size = Math.max(size, item.height);
    y = baseline;
    if (item.hasEOL) flush();
  }
  flush();
  return lines;
}

export async function readPDF(file, onProgress = () => {}) {
  if (!file?.size) throw new ImportError("请选择非空的 PDF 文件。");
  if (file.size > 50 * 1024 * 1024)
    throw new ImportError("PDF 超过 50 MB，请拆成小文件后再导入。");
  const base = new URL("/pdfjs/", location.href);
  const pdf = await import(new URL("pdf.js", base).href).catch(() => {
    throw new ImportError(
      "无法加载本地 PDF 组件。请使用新版 Chrome 或 Edge，并检查应用是否完整。",
    );
  });
  pdf.GlobalWorkerOptions.workerSrc = new URL("worker.js", base).href;
  const pages = [];
  let task,
    length = 0;
  try {
    task = pdf.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: new URL("cmaps/", base).href,
      standardFontDataUrl: new URL("standard_fonts/", base).href,
      useWorkerFetch: true,
      disableWorkerRendering: true,
      disableFontFace: true,
      useWasm: false,
      enableXfa: false,
      verbosity: 0,
    });
    const doc = await task.promise;
    if (doc.numPages > 500)
      throw new ImportError("PDF 超过 500 页，请分卷导入。");
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const { items } = await page.getTextContent();
      for (const item of items) length += item.str?.length || 0;
      if (length > 1_000_000)
        throw new ImportError("PDF 文字超过 100 万字，请分卷导入。");
      pages.push(pageLines(items));
      page.cleanup();
      onProgress(i, doc.numPages);
    }
  } catch (error) {
    if (error instanceof ImportError) throw error;
    if (error.name === "PasswordException")
      throw new ImportError("PDF 有密码保护，请先解锁后再导入。");
    throw new ImportError(
      "无法读取 PDF，请检查文件是否损坏，或重新导出后再试。",
    );
  } finally {
    await task?.destroy().catch(() => {});
  }
  return { pages: pages.length, ...splitStories(pages) };
}
