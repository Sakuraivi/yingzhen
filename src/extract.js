// Every selected passage is an unmodified, contiguous slice of the source.
const endings = /[。！？!?；;…]/u;
const tail = /[。！？!?；;….，,、：:）)」』”’"]/u;
const quotes = {
  "“": "”",
  "‘": "’",
  "「": "」",
  "『": "』",
  "（": "）",
  "(": ")",
  '"': '"',
};
const letters = /[\p{L}\p{N}]/u;
const key = (s) => s.replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
const twist =
  /没想到|不料|竟然|居然|谁知|突然|忽然|直到|意外|那一刻|然而|可是|却|反而|原来|才知道|才明白|才发现|真相|转身|认出|终于|从此|再也/;
const event =
  /发现|得知|决定|答应|离开|出发|赶到|赶回|遇到|收到|打开|消失|回来|回到|赶上|找到|想起|看见|听见|明白|醒来|拒绝|失去|救下|于是|后来|那天|第二天|多年后|一天|[0-9]+年/;
function sentences(paragraph) {
  const stack = [],
    result = [];
  let start = 0;
  for (let i = 0; i < paragraph.length; i++) {
    const ch = paragraph[i],
      next = paragraph[i + 1] || "";
    const closed = stack.at(-1) === ch;
    if (closed) stack.pop();
    else if (quotes[ch]) stack.push(quotes[ch]);
    if (stack.length || (tail.test(next) && next !== '"')) continue;
    const stop = endings.test(ch) || (ch === "." && !/[\da-z]/i.test(next));
    const dialogue = closed && /[。！？!?….]/u.test(paragraph[i - 1]);
    if (!stop && !dialogue) continue;
    if (
      dialogue &&
      /^['"“「『]/.test(paragraph.slice(start).trimStart()) &&
      /^(?:他|她|我|它|老人|母亲|父亲)(?:说|问|笑|答|抬|摇|喊|哭|叫|低头)/.test(
        paragraph.slice(i + 1, i + 7),
      )
    )
      continue;
    result.push(paragraph.slice(start, i + 1).trim());
    start = i + 1;
  }
  if (start < paragraph.length) result.push(paragraph.slice(start).trim());
  return result.filter((s) => letters.test(s));
}

// Keep whole sentences whenever possible. For run-ons, prefer clause breaks,
// balance the last two fragments and never cut through a Unicode code point.
function splitLong(text) {
  const chunks = [];
  while (text.length > 76) {
    const ideal = Math.round(text.length / Math.ceil(text.length / 48));
    let cut = 0,
      score = -Infinity;
    for (let i = 16; i <= Math.min(76, text.length - 16); i++) {
      const left = text[i - 1],
        right = text[i];
      if (/[\ud800-\udbff]/.test(left) || tail.test(right)) continue;
      if (/\d[.,:]?\d/.test(text[i - 2] + left + right) && /\d/.test(right))
        continue;
      const weight = /[，,：:；;—。！？]/.test(left)
        ? 50
        : /\s/.test(left)
          ? 25
          : /[a-z0-9.]/i.test(left + right)
            ? -20
            : 0;
      const value = weight - Math.abs(i - ideal);
      if (value > score) {
        score = value;
        cut = i;
      }
    }
    if (!cut) cut = /[\ud800-\udbff]/.test(text[ideal - 1]) ? ideal + 1 : ideal;
    chunks.push(text.slice(0, cut).trim());
    text = text.slice(cut).trim();
  }
  chunks.push(text);
  return chunks.filter((s) => letters.test(s));
}
function passages(paragraph, compact) {
  const out = [];
  for (const text of sentences(paragraph).flatMap(splitLong)) {
    const prev = out.at(-1);
    if (prev && prev.text === text) continue;
    const start = paragraph.indexOf(text, prev?.end ?? 0);
    const end = start + text.length;
    const tiny = prev && (key(text).length < 4 || key(prev.text).length < 4);
    const reply =
      prev &&
      /^[“「『"]/.test(text) &&
      /问|谁|答|[？?]|笑了|喊道/.test(prev.text) &&
      end - prev.start <= 42;
    if (
      reply ||
      (prev &&
        end - prev.start <= (tiny ? 65 : compact ? 40 : 0) &&
        (tiny || (!twist.test(text) && !twist.test(prev.text))))
    ) {
      prev.text = paragraph.slice(prev.start, end);
      prev.end = end;
    } else out.push({ text, start, end });
  }
  return out.map((x) => x.text);
}

function features(text) {
  const normalized = key(text);
  const pairs = new Set();
  for (let i = 1; i < normalized.length; i++)
    pairs.add(normalized.slice(i - 1, i + 1));
  const score =
    (twist.test(text) ? 4 : 0) +
    (event.test(text) ? 1.5 : 0) +
    (/[“「『"]/.test(text) ? 0.5 : 0) +
    Math.min(1, normalized.length / 20);
  return { text, pairs, score };
}

function similarity(a, b) {
  let matches = 0;
  for (const word of a) if (b.has(word)) matches++;
  return matches / Math.max(1, a.size + b.size - matches);
}

export function extractStory(raw, cap = 6) {
  const source = raw.trim();
  if (!source) return "";
  const count = Math.min(8, Math.max(1, Math.trunc(Number(cap)) || 1));
  const parts = source
    .split(/[\r\n]+/)
    .flatMap((p) =>
      passages(p.trim(), count > 3 && source.length > count * 40),
    );
  if (!parts.length) return "";
  // A repeated closing line belongs to the resolution, not the middle.
  const endKey = key(parts.at(-1)),
    seen = new Set();
  const items = [];
  for (const [index, text] of parts.entries()) {
    const k = key(text);
    if (seen.has(k) || (index > 0 && index < parts.length - 1 && k === endKey))
      continue;
    seen.add(k);
    items.push(features(text));
  }
  if (!items.length) return "";
  const last = items.length - 1;
  const selected = new Set([0]);
  if (count > 1) selected.add(last);
  // Greedily cover unrepresented stretches of the story, rewarding turns
  // and actions while penalising sentences too similar to selected material.
  while (selected.size < Math.min(count, items.length)) {
    let best = -1,
      maximum = -Infinity;
    for (let i = 1; i < last; i++) {
      if (selected.has(i)) continue;
      const item = items[i];
      let distance = last,
        overlap = 0;
      for (const j of selected) {
        distance = Math.min(distance, Math.abs(i - j));
        overlap = Math.max(overlap, similarity(item.pairs, items[j].pairs));
      }
      const score =
        item.score +
        Math.min(4, (6 * selected.size * distance) / last) -
        5 * overlap;
      if (score > maximum) {
        maximum = score;
        best = i;
      }
    }
    if (best < 0) break;
    selected.add(best);
  }
  return [...selected]
    .sort((a, b) => a - b)
    .map((i) => items[i].text)
    .join("\n");
}
