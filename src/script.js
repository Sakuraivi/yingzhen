import { wordBreaks } from "./captions.js";
// A local, deterministic segmenter. Keep spoken punctuation and protect decimals.
const end = /[。！？!?；;…]/u;
const weak = /[，,、：:—]/u;
const close = /[’”』」】）)》]/u;
const word = /[a-zA-Z0-9]/;
function boundaries(chars) {
  const edges = wordBreaks(chars.join(""));
  return chars.map((v, i) => {
    let next = chars[i + 1] ?? "",
      prev = chars[i - 1] ?? "";
    if (v === "\n") return 0;
    if (close.test(next)) return 90;
    if (
      end.test(v) ||
      (v === "." && !word.test(next)) ||
      (close.test(v) && end.test(prev))
    )
      return 1;
    if (/[.:,]/.test(v) && /\d/.test(prev) && /\d/.test(next)) return 400;
    if (weak.test(v)) return 4;
    if (/\s/.test(v)) return 6;
    if (
      (word.test(v) && word.test(next)) ||
      (v === "." && word.test(next)) ||
      (word.test(v) && next === ".")
    )
      return 200;
    return !edges || edges.has(i + 1) ? 22 : 45;
  });
}
// Weighted line breaking chooses the least disruptive breaks for a given frame budget.
function divide(text, count, forSubtitles = false) {
  const chars = Array.from(text.trim()),
    n = chars.length;
  if (!n) return [];
  if (count <= 1) return [text.trim()];
  const cost = boundaries(chars);
  const mean = n / count;
  const cuts = new Array(count + 1);
  let prev = new Float64Array(n + 1).fill(Infinity);
  prev[0] = 0;
  for (let k = 1; k <= count; k++) {
    const score = new Float64Array(n + 1).fill(Infinity);
    const pointers = (cuts[k] = new Int32Array(n + 1));
    for (let i = k; i <= n - (count - k); i++) {
      if (k === count && i !== n) continue;
      const penalty = i === n ? 0 : cost[i - 1];
      for (let j = Math.max(k - 1, i - Math.ceil(mean * 2.5)); j < i; j++) {
        if (!Number.isFinite(prev[j])) continue;
        const length = i - j;
        const value =
          prev[j] +
          penalty +
          ((length - mean) / mean) ** 2 * 12 +
          (forSubtitles && length > 28 ? (length - 28) ** 2 * 7 : 0);
        if (value < score[i]) {
          score[i] = value;
          pointers[i] = j;
        }
      }
    }
    prev = score;
  }
  const result = [];
  for (let k = count, i = n; k > 0; k--) {
    const j = cuts[k][i];
    result.unshift(chars.slice(j, i).join("").trim());
    i = j;
  }
  return result.filter(Boolean);
}
export function splitScenes(input, cap = 6) {
  const s = input
    .trim()
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n+/g, "\n");
  if (!s) return [];
  const paragraphs = s
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
  if (
    paragraphs.length > 1 &&
    paragraphs.length <= Math.min(20, cap) &&
    paragraphs.every((t) => Array.from(t).length <= 42)
  )
    return paragraphs;
  const chars = Array.from(s),
    chunks =
      boundaries(chars).filter(
        (b, i, all) => b <= 1 && i < chars.length - 1 && all[i + 1] > 1,
      ).length + 1;
  const auto = Math.max(
    Math.ceil(chars.length / 34),
    Math.min(chunks, Math.ceil(chars.length / 14)),
    s.split("\n").length,
  );
  return divide(s, Math.max(1, Math.min(20, cap, auto))).map((t) =>
    t.replace(/\n/g, " "),
  );
}
export function segments(s) {
  return divide(s, Math.ceil(Array.from(s).length / 22), true);
}

import { fps } from "./story.js";
export function timings(tracks) {
  const spans = [],
    cues = [];
  let pos = 0;
  for (const track of tracks) {
    const startOfShot = pos;
    pos += 5;
    for (const part of track) {
      const frames = Math.max(15, Math.ceil(part.duration * fps));
      cues.push({ start: pos, end: pos + frames, text: part.text });
      pos += frames + 3;
    }
    pos = Math.max(pos + 5, startOfShot + fps * 1.65);
    pos = Math.ceil(pos);
    spans.push(pos - startOfShot);
  }
  return { spans, cues, total: pos };
}
function timecode(frame) {
  const ms = Math.round((1000 * frame) / fps);
  return (
    [
      Math.floor(ms / 3600000),
      Math.floor(ms / 60000) % 60,
      Math.floor(ms / 1000) % 60,
    ]
      .map((v) => String(v).padStart(2, "0"))
      .join(":") +
    "," +
    String(ms % 1000).padStart(3, "0")
  );
}
export function srt(cues) {
  return (
    cues
      .map((c, i) =>
        [
          i + 1,
          timecode(c.start) + " --> " + timecode(c.end),
          c.text.replace(/\s+/g, " "),
        ].join("\r\n"),
      )
      .join("\r\n\r\n") + "\r\n"
  );
}
export function storyboard(text, cap = 6) {
  const items = splitScenes(text, cap);
  return items.map((line, i) => {
    const lens =
      items.length === 1
        ? "主视觉，清晰主体与环境层次"
        : i === 0
          ? "广角远景，建立地点和气氛"
          : i === items.length - 1
            ? "收束全景，留白和余韵"
            : [
                "中景，突出主体的动作",
                "细节特写，表现材质和光影",
                "越肩视角，突出前后景关系",
                "侧面中近景，让情绪落在动作上",
              ][(i - 1) % 4];
    return { line, visual: lens + "。" + line, image: "" };
  });
}

// Break a single still into reading beats. Quotes stay with the punctuation.
// Height and font settings do not affect timing, so all formats share one SRT.
export function pages(line, focus = "") {
  const s = Array.from(line.trim());
  const costs = boundaries(s);
  if (focus) {
    const n = Array.from(focus).length;
    for (let i = 0; i <= s.length - n; i++) {
      if (s.slice(i, i + n).join("") === focus)
        for (let j = i; j < i + n - 1; j++) costs[j] += 500;
    }
  }
  const spans = [];
  let from = 0;
  while (from < s.length) {
    let best = s.length,
      penalty = Infinity;
    for (let to = from + 1; to <= Math.min(from + 20, s.length); to++) {
      const length = to - from,
        left = s.length - to;
      if (
        left > 0 &&
        (length < 4 ||
          left < 4 ||
          /^[，。！？、：；”』」》…,.!?]/.test(s[to]) ||
          /^[“「『《]/.test(s[to - 1]))
      )
        continue;
      const price = left === 0 ? 0 : costs[to - 1];
      const fit =
        price +
        (length - 13) ** 2 * 0.045 +
        (length > 16 ? (length - 16) ** 2 * 0.9 : 0) +
        (left && left < 6 ? 2 : 0);
      if (fit < penalty) {
        penalty = fit;
        best = to;
      }
    }
    if (!Number.isFinite(penalty)) best = Math.min(s.length, from + 16);
    const text = s.slice(from, best).join("").trim();
    if (text) spans.push(text);
    from = best;
  }
  return spans;
}
export function readPlan(shots, rate = 1) {
  const tracks = shots.map((shot) => {
    const word = shot.focus?.trim() || "";
    const items = pages(shot.line, word);
    const last = items.findLastIndex((p) => word && p.includes(word));
    return items.map((text, i) => {
      const focus = word && text.includes(word) ? word : "";
      const punch = !!shot.punch && i === (last < 0 ? items.length - 1 : last);
      let duration = 0.38;
      for (const ch of text) {
        duration += /[\s]/.test(ch)
          ? 0.034
          : /[\x20-\x7e]/.test(ch)
            ? 0.092
            : /[“”‘’《》]/.test(ch)
              ? 0.025
              : /[，、。！？：；]/.test(ch)
                ? 0.16
                : 0.203;
      }
      return {
        text,
        focus,
        punch,
        heading: punch ? word : "",
        duration: Math.max(
          1.4,
          (duration + (punch ? 0.79 : 0)) /
            Math.max(0.6, Math.min(1.6, rate || 1)),
        ),
      };
    });
  });
  const spec = timings(tracks);
  const pieces = tracks.flat();
  spec.cues.forEach((cue, i) => {
    cue.punch = pieces[i].punch;
    cue.heading = pieces[i].heading;
    cue.focus = pieces[i].focus;
  });
  return spec;
}
