// Input is plain text per page or an array of { text, size } lines per page.
// A page break alone never starts a new story.
const pageNumber =
  /^(?:(?:第\s*)?\d{1,3}\s*页(?:\s*共\s*\d+\s*页)?|[-—–·]?\s*\d{1,3}\s*[-—–·]?|\d+\s*\/\s*\d+)$/;
const contentsTitle = /^(?:目\s*[录錄]|contents|table of contents)$/i;
const contentsEntry = /(?:[.．…⋯·]{2,}|\s+)\s*\d{1,3}\s*$/;
const quoted = /^《([^《》]{1,50})》$/;
const numbered =
  /^(第\s*[0-9０-９一二三四五六七八九十百千零〇两]+\s*篇|(?:小?故事)\s*[0-9０-９一二三四五六七八九十百千零〇两]+)(?=$|[\s:：、.．—\-《])(?:[\s:：、.．—\-]*)(.*)$/;

// Some embedded Chinese PDF fonts map glyphs to radical code points.
// Fold those alone, leaving punctuation and numbered titles untouched.
const simplified = {
  "⻅": "见",
  "⻉": "贝",
  "⻋": "车",
  "⻓": "长",
  "⻔": "门",
  "⻚": "页",
  "⻛": "风",
  "⻜": "飞",
  "⻢": "马",
  "⻥": "鱼",
  "⻦": "鸟",
  "⻨": "麦",
  "⻩": "黄",
  "⻬": "齐",
  "⻮": "齿",
  "⻰": "龙",
  "⻳": "龟",
};
function normalizeText(str) {
  return str
    .trim()
    .replace(/[⺀-⻳⼀-⿕]/gu, (ch) => simplified[ch] || ch.normalize("NFKC"));
}
function cleanPage(page) {
  const lines = (typeof page === "string" ? page.split(/[\r\n]+/) : page)
    .map((line) =>
      typeof line === "string"
        ? { text: normalizeText(line) }
        : { ...line, text: normalizeText(line.text) },
    )
    .filter((line) => line.text);
  if (pageNumber.test(lines[0]?.text)) lines.shift();
  if (pageNumber.test(lines.at(-1)?.text)) lines.pop();
  return lines;
}

function skipContents(lines) {
  const marker = lines.findIndex((l, i) => i < 3 && contentsTitle.test(l.text));
  let i = marker + 1;
  while (i < lines.length && contentsEntry.test(lines[i].text)) i++;
  if (marker >= 0 && i === marker + 1) {
    // A one-page collection can start its first story directly under the index.
    while (i < lines.length && heading(lines[i])) i++;
    if (i === lines.length) return [];
    return lines.slice(Math.max(marker + 1, i - 1));
  }
  return marker >= 0 || i >= 2 ? lines.slice(i) : lines;
}

function bodySize(pages) {
  const counts = new Map();
  for (const page of pages)
    for (const { size, text } of page) {
      if (!size) continue;
      const pt = Math.round(size);
      counts.set(pt, (counts.get(pt) || 0) + text.length);
    }
  return [...counts].sort(([a, x], [b, y]) => y - x || a - b)[0]?.[0];
}

function heading({ text, size }, body) {
  if (text.length > 64) return null;
  const match = text.match(numbered);
  if (match) return match[2].match(quoted)?.[1] || match[2] || match[1];
  const title = text.match(quoted);
  if (title) return title[1].trim();
  if (
    size >= body * 1.25 &&
    text.length <= 28 &&
    !/[。；，！？.!?,;]/.test(text)
  )
    return text;
  return null;
}

export function splitStories(pages) {
  const warnings = [],
    missing = [],
    stories = [];
  let directories = 0;
  const cleaned = pages.map((raw, i) => {
    const lines = cleanPage(raw);
    if (!lines.length) missing.push(i + 1);
    const body = skipContents(lines);
    if (body !== lines) directories++;
    return body;
  });
  const body = bodySize(cleaned);
  let title = "",
    from = 0,
    to = 0,
    lines = [],
    untitled = false;
  function finish() {
    if (!lines.length) return;
    if (!title) untitled = true;
    stories.push({
      title: title || "未分篇正文",
      text: lines.join("\n"),
      from,
      to,
    });
    lines = [];
  }

  for (const [i, page] of cleaned.entries()) {
    for (const [row, line] of page.entries()) {
      const candidate = heading(line, body);
      if (candidate) {
        if (row === 0 && title === candidate) continue;
        finish();
        from = i + 1;
        title = candidate;
      } else {
        if (!from) from = i + 1;
        to = i + 1;
        lines.push(line.text);
      }
    }
  }
  finish();

  if (!stories.length)
    throw new Error(
      "未提取到正文。扫描件请先用 OCR 识别文字，再导入可复制文本的 PDF。",
    );
  if (directories) warnings.push("已略过疑似目录，请核对分篇。");
  if (missing.length)
    warnings.push(
      "第 " +
        missing.slice(0, 8).join("、") +
        (missing.length > 8 ? " 等" : "") +
        " 页没有文字，可能为空白或扫描页，请检查是否需要 OCR。",
    );
  if (untitled)
    warnings.push("有正文未识别到标题，已按连续内容保留，请检查分篇。");
  return { stories, warnings };
}
