const song = 'YZSong,"Songti SC",SimSun,serif';
const ink = "YZInk,KaiTi,serif";
const sans = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
export const themes = [
  "暗金书影",
  "手写来信",
  "醒目黑体",
  "白字描边",
  "深色底",
  "仅 SRT",
];
export async function ensureType(d) {
  if (d.subtitles === "仅 SRT") return;
  const family =
    d.subtitles === "手写来信"
      ? "YZInk"
      : d.subtitles === "暗金书影"
        ? "YZSong"
        : "";
  if (family) {
    const loaded = await document.fonts.load("36px " + family, "夜色归来");
    if (!loaded.length)
      throw Error("内置字体未加载，请重新打开应用或更换字幕样式");
  }
}
const clamp = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => 1 - (1 - clamp(t)) ** 3;
const segmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh-CN", { granularity: "word" })
    : null;
export function wordBreaks(text) {
  if (!segmenter) return null;
  const offsets = new Set([0]);
  let i = 0;
  for (const { segment } of segmenter.segment(text)) {
    i += Array.from(segment).length;
    offsets.add(i);
  }
  return offsets;
}
export function lineBreak(text, focus, max, measure) {
  if (measure(text) <= max) return [text];
  const chars = Array.from(text);
  const offsets = wordBreaks(text);
  let best = [text],
    cost = Infinity;
  for (let i = 1; i < chars.length; i++) {
    const a = chars.slice(0, i).join(""),
      b = chars.slice(i).join("");
    if (/^[，。！？：；、…,.!?”’》」）]/.test(b) || /[“（《「]$/.test(a))
      continue;
    const x = measure(a),
      y = measure(b);
    let score = Math.max(0, x - max, y - max) * 50 + Math.abs(x - y) * 0.6;
    if (
      focus &&
      text.includes(focus) &&
      !a.includes(focus) &&
      !b.includes(focus)
    )
      score += max * 8;
    if (offsets && !offsets.has(i)) score += max * 0.8;
    if (/[，、：。！？；, !?]/.test(a.at(-1))) score -= max * 0.34;
    if (/[a-z0-9]/i.test(a.at(-1)) && /^[a-z0-9]/i.test(b)) score += max;
    if (score < cost) {
      cost = score;
      best = [a, b];
    }
  }
  return best;
}
function fade(ctx, cy, radius, strength) {
  const { width: w, height: h } = ctx.canvas;
  const shade = ctx.createLinearGradient(0, cy - radius, 0, cy + radius);
  shade.addColorStop(0, "#07040700");
  shade.addColorStop(0.5, "rgba(9,6,10," + strength + ")");
  shade.addColorStop(1, "#07040700");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
}
function titleMark(ctx, d, shot) {
  const { width: w, height: h } = ctx.canvas,
    u = Math.min(w, h);
  const x = 0.055 * w,
    y = h * (w < h ? 0.102 : 0.107);
  const font = u * (w < h ? 0.034 : 0.03);
  ctx.save();
  ctx.font = font + "px " + (d.subtitles === "暗金书影" ? song : ink);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.shadowColor = "#130908";
  ctx.shadowBlur = u * 0.009;
  ctx.shadowOffsetY = u * 0.002;
  ctx.fillStyle = "#fbe3ae";
  ctx.fillRect(x, y - font * 0.56, u * 0.004, font * 1.1);
  ctx.fillText(d.title, x + font * 0.55, y, w * 0.55);
  if (d.literary && d.author) {
    ctx.font = font * 0.72 + "px " + song;
    ctx.fillStyle = "#edddbe";
    ctx.fillText(d.author, x + font * 0.55, y + font * 1.38, w * 0.55);
  }
  ctx.textAlign = "right";
  ctx.font = "500 " + font * 0.84 + "px Georgia,serif";
  ctx.fillStyle = "#ffefcf";
  const pad = (i) => String(i).padStart(2, "0");
  ctx.fillText(pad(shot + 1) + "   /   " + pad(d.shots.length), w - x, y);
  ctx.restore();
}
function displayWord(ctx, word, d, cue, frame, face, baseY) {
  const { width: w, height: h } = ctx.canvas,
    u = Math.min(w, h);
  const t = ease((frame - cue.start + 1) / 14),
    out = clamp((cue.end - frame) / 6);
  const y = h * (baseY < 0.65 ? 0.25 : 0.34) + u * 0.027 * (1 - t);
  const len = Array.from(word).length;
  const size =
    Math.min(u * 0.181, (w * 0.79) / (len * 1.13)) * (0.957 + 0.043 * t);
  ctx.save();
  ctx.globalAlpha *= t * out;
  fade(ctx, y, size * 2.1, 0.43);
  ctx.font = (face === sans ? "800 " : "") + size + "px " + face;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if ("letterSpacing" in ctx) ctx.letterSpacing = size * 0.092 + "px";
  ctx.shadowColor = "#180803bc";
  ctx.shadowBlur = size * 0.11;
  ctx.shadowOffsetY = size * 0.046;
  const g = ctx.createLinearGradient(0, y - size * 0.56, 0, y + size * 0.56);
  g.addColorStop(0, "#fff9d8");
  g.addColorStop(0.38, "#fff0c6");
  g.addColorStop(1, "#d4964c");
  ctx.fillStyle = g;
  ctx.fillText(word, w * 0.5, y, w * 0.84);
  ctx.restore();
}
export function typeset(ctx, d) {
  const { width: w, height: h } = ctx.canvas,
    u = Math.min(w, h),
    portrait = w < h;
  const mode = d.subtitles,
    letter = mode === "手写来信",
    book = mode === "暗金书影",
    bold = mode === "醒目黑体";
  const face = book ? song : letter ? ink : sans;
  const unit =
    u * (portrait ? 0.063 : 0.054) * (d.fontSize || 1) * (letter ? 1.09 : 1);
  const max = w * (portrait ? 0.805 : 0.84);
  const baseY =
    d.placement === "画面中部"
      ? 0.525
      : d.placement === "中下方"
        ? 0.675
        : portrait
          ? 0.77
          : 0.819;
  const accent = book ? "#ff795f" : letter ? "#ffe094" : "#ffda54";
  const cache = new Map();
  function layout(cue) {
    if (cache.has(cue)) return cache.get(cue);
    let fs = unit;
    const font = () => {
      ctx.font =
        (face === sans ? (bold ? "900 " : "650 ") : "") + fs + "px " + face;
    };
    font();
    const measure = (str) => ctx.measureText(str).width;
    const lines = lineBreak(cue.text, cue.focus, max, measure);
    const widest = Math.max(...lines.map(measure));
    if (widest > max) {
      fs *= max / widest;
      font();
    }
    const rows = lines.map((line) => {
      const a = Array.from(line);
      const gap = (letter ? 0.04 : 0.013) * fs;
      let x = 0;
      const chars = a.map((ch, i) => {
        const pos = a.slice(0, i).join("").length,
          at = cue.focus ? line.lastIndexOf(cue.focus, pos) : -1;
        const hi = at >= 0 && pos < at + cue.focus.length;
        const width = measure(ch);
        x += width + gap;
        return { ch, x: x - width / 2 - gap, hi };
      });
      return { chars, width: x - gap };
    });
    const plan = { fs, rows, font: ctx.font };
    cache.set(cue, plan);
    return plan;
  }
  return (frame, shot) => {
    if (mode === "仅 SRT") return;
    const cue = d.cues.find((c) => c.start <= frame && frame < c.end);
    ctx.save();
    if ((book || letter) && d.title && d.look !== "画册")
      titleMark(ctx, d, shot);
    if (!cue) {
      ctx.restore();
      return;
    }
    const { fs, rows, font } = layout(cue);
    const y = h * baseY - (rows.length - 1) * fs * 0.68;
    const elapsed = frame - cue.start + 1;
    const alpha = clamp((cue.end - frame) / 4) * ease(elapsed / 5);
    ctx.globalAlpha = alpha;
    if (cue.punch) {
      const word =
        cue.heading || cue.focus || cue.text.replace(/[，。！？“”]/g, "");
      if (word) displayWord(ctx, word, d, cue, frame, face, baseY);
    }
    if (book || letter || bold) fade(ctx, y, Math.max(fs * 3, h * 0.208), 0.64);
    ctx.font = font;
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    let progress = 0;
    const n = Array.from(cue.text).length;
    for (const [i, row] of rows.entries()) {
      const cy =
        y +
        (i - (rows.length - 1) * 0.5) * fs * 1.36 +
        fs * 0.19 * (1 - ease(elapsed / 7));
      if (mode === "深色底") {
        ctx.fillStyle = "#100e12d9";
        ctx.beginPath();
        ctx.roundRect(
          (w - row.width - fs * 0.85) / 2,
          cy - 0.646 * fs,
          row.width + fs * 0.85,
          1.292 * fs,
          fs * 0.16,
        );
        ctx.fill();
      }
      ctx.shadowBlur = fs * 0.115;
      ctx.shadowOffsetY = fs * 0.063;
      ctx.shadowColor = "rgba(8,5,8,.92)";
      ctx.strokeStyle = "rgba(12,9,12,.9)";
      ctx.lineWidth = fs * (mode === "白字描边" ? 0.106 : bold ? 0.079 : 0.027);
      for (const c of row.chars) {
        const x = (w - row.width) / 2 + c.x;
        ctx.globalAlpha =
          alpha *
          (book || letter ? ease((elapsed - (progress * 6) / n) / 4) : 1);
        if (c.hi) {
          ctx.font = (face === sans ? "900 " : "") + fs * 1.045 + "px " + face;
        }
        ctx.fillStyle = c.hi ? accent : book || letter ? "#fff4dd" : "#fff";
        if (mode !== "深色底") ctx.strokeText(c.ch, x, cy);
        ctx.fillText(c.ch, x, cy);
        if (c.hi) ctx.font = font;
        progress++;
      }
    }
    ctx.restore();
  };
}
