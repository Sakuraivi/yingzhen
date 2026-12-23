import { drawPlate } from "./plates.js";
import { plateInfo } from "./literature.js";
const cache = new Map();
export function printCanvas(id, ratio, edge = 1920) {
  const [w, h] = ratio.split(":").map(Number),
    scale = edge / Math.max(w, h);
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  drawPlate(c, plateInfo(id));
  c.dataset.asset = id;
  return c;
}
export function printThumb(id, ratio) {
  const key = id + ":" + ratio;
  if (!cache.has(key)) {
    if (cache.size >= 80) cache.delete(cache.keys().next().value);
    cache.set(key, printCanvas(id, ratio, 480).toDataURL("image/jpeg", 0.9));
  }
  return cache.get(key);
}
