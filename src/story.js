import { typeset } from "./captions.js";
export const fps = 24;
export function timeline(frame, seconds, count, fade) {
  const variable = Array.isArray(seconds);
  const spans = variable ? seconds : Array(count).fill(seconds * fps);
  const total = spans.reduce((a, b) => a + b, 0);
  let i = 0,
    at = Math.max(0, Math.min(frame, total - 1));
  while (at >= spans[i] && i < count - 1) at -= spans[i++];
  const span = spans[i];
  const fadeLen = (index) =>
    !fade || index < 0
      ? 0
      : Math.min(variable ? 9 : 16, Math.floor(spans[index] * 0.3));
  const len = fadeLen(i),
    offset = fadeLen(i - 1);
  const t =
    i < count - 1 && at >= span - len ? (at - span + len + 1) / (len + 1) : 0;
  return {
    i,
    total,
    blend: t * t * (3 - 2 * t),
    p: (at + offset) / (span + offset - 1),
    next: (at - span + len) / ((spans[i + 1] || span) + len - 1),
  };
}
export function box(iw, ih, r, p, keep, anchor = 0.5) {
  const s = keep
    ? Math.min(r.w / iw, r.h / ih) * (0.94 + 0.06 * p)
    : Math.max(r.w / iw, r.h / ih) * (1 + 0.1 * p);
  const w = iw * s,
    h = ih * s;
  const dx = keep
    ? (r.w - w) / 2
    : Math.max(r.w - w, Math.min(0, r.w / 2 - anchor * w));
  return { w, h, x: r.x + dx, y: r.y + (r.h - h) / 2 };
}
export function dims(d) {
  const [w, h] = {
    "16:9": [1280, 720],
    "9:16": [720, 1280],
    "1:1": [720, 720],
    "4:3": [960, 720],
    "3:4": [720, 960],
  }[d.ratio];
  const factor = { "1080p": 1.5, "1440p": 2, "4K": 3 }[d.quality] || 1;
  return [w * factor, h * factor];
}
export function canvas(w, h) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}
const pad = (n) => String(n).padStart(2, "0");
function compose(ctx, pic, d, index, count, p) {
  const { width: w, height: h } = ctx.canvas,
    unit = Math.min(w, h);
  const paper = d.look === "画册",
    film = d.look === "电影";
  const gap = unit * 0.043,
    caption = unit * 0.114;
  const bar = film ? h * (w > h ? 0.071 : 0.04) : 0;
  const r = paper
    ? { x: gap, y: gap, w: w - 2 * gap, h: h - gap - caption }
    : { x: 0, y: bar, w, h: h - 2 * bar };
  const eased = 0.5 - 0.5 * Math.cos(Math.PI * p);
  const zoom =
    d.motion === "固定"
      ? d.keep
        ? 1
        : 0
      : d.motion === "拉远"
        ? 1 - eased
        : d.motion === "交替" && index % 2
          ? 1 - eased
          : eased;
  ctx.save();
  ctx.fillStyle = paper ? "#f5f1e8" : "#0c0b10";
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  if (d.keep && !paper) {
    const bg = box(pic.width, pic.height, r, 1, false);
    ctx.filter = "blur(" + unit * 0.032 + "px)";
    ctx.drawImage(pic, bg.x, bg.y, bg.w, bg.h);
    ctx.filter = "none";
    ctx.fillStyle = "rgba(12,12,24,.55)";
    ctx.fillRect(0, 0, w, h);
  }
  // Keep the main object of each sample visible when switching to portrait.
  const asset = d.shots?.[index]?.image || pic.dataset?.asset;
  const anchor = { sample0: 0.69, sample1: 0.38, sample2: 0.746 }[asset] ?? 0.5;
  const b = box(pic.width, pic.height, r, zoom, d.keep, anchor);
  ctx.imageSmoothingQuality = "high";
  if (film) ctx.filter = "contrast(1.055) saturate(.9)";
  ctx.drawImage(pic, b.x, b.y, b.w, b.h);
  ctx.filter = "none";
  if (film) {
    let v = ctx.createRadialGradient(
      w * 0.5,
      h * 0.46,
      unit * 0.27,
      w * 0.5,
      h * 0.46,
      Math.hypot(w, h) * 0.57,
    );
    v.addColorStop(0, "#ffdfad08");
    v.addColorStop(1, "#15142d6b");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  const title =
    d.cues && !paper && ["手写来信", "暗金书影"].includes(d.subtitles)
      ? ""
      : d.title.trim();
  if (paper) {
    ctx.fillStyle = "#363331";
    ctx.textBaseline = "middle";
    ctx.font = "500 " + unit * 0.041 + 'px "Songti SC","SimSun",serif';
    ctx.fillText(title, gap, h - caption * 0.51, w - gap * 2 - unit * 0.22);
    ctx.font = "500 " + unit * 0.024 + "px monospace";
    ctx.textAlign = "right";
    ctx.fillText(
      pad(index + 1) + " / " + pad(count),
      w - gap,
      h - caption * 0.51,
    );
  } else if (index === 0 && title) {
    const y = d.spans ? r.y + r.h * 0.19 : film ? r.y + r.h * 0.79 : r.h * 0.83;
    const scale = Math.min(
      unit * (film ? 0.07 : 0.06),
      (w * 0.8) / (title.length * 0.91),
    );
    const g = d.spans
      ? ctx.createLinearGradient(0, h * 0.42, 0, r.y)
      : ctx.createLinearGradient(0, h * 0.54, 0, r.y + r.h);
    g.addColorStop(0, "#0000");
    g.addColorStop(1, "#04030abd");
    ctx.fillStyle = g;
    if (d.spans) ctx.fillRect(0, r.y, w, h * 0.42 - r.y);
    else ctx.fillRect(0, h * 0.54, w, h * 0.46 - bar);
    ctx.fillStyle = "#fffaf2";
    ctx.textAlign = film ? "center" : "left";
    ctx.shadowColor = "#0008";
    ctx.shadowBlur = 5;
    ctx.font =
      (film ? "500 " : "600 ") +
      scale +
      "px " +
      (film ? '"Songti SC","SimSun",serif' : "system-ui,sans-serif");
    ctx.fillText(
      title,
      film ? w / 2 : w * 0.065,
      y + unit * 0.015 * (1 - eased),
      w * 0.86,
    );
    if (film) {
      ctx.fillStyle = "#efce9e";
      ctx.fillRect(
        w * 0.5 - unit * 0.058,
        y + unit * 0.035,
        unit * 0.116,
        unit * 0.002,
      );
    }
  }
  ctx.restore();
}
export function renderer(target, pics, d) {
  const ctx = target.getContext("2d", { alpha: false }),
    tmp = canvas(target.width, target.height).getContext("2d", {
      alpha: false,
    });
  const drawText = d.cues ? typeset(ctx, d) : null;
  return (frame) => {
    let { i, blend, p, next } = timeline(
      frame,
      d.spans || d.seconds,
      pics.length,
      d.fade,
    );
    compose(ctx, pics[i], d, i, pics.length, p);
    if (blend > 0) {
      compose(tmp, pics[i + 1], d, i + 1, pics.length, next);
      ctx.globalAlpha = blend;
      ctx.drawImage(tmp.canvas, 0, 0);
      ctx.globalAlpha = 1;
    }
    drawText?.(frame, i);
  };
}
