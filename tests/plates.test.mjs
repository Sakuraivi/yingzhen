import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { drawPlate } from "../src/plates.js";

const scenes = [
  "curtain",
  "manor",
  "ball",
  "ember",
  "earth",
  "letter",
  "window",
  "dawn",
  "sea",
  "boat",
  "paper",
  "tide",
  "forest",
  "station",
];

test("本地插画适配横竖构图，保持暗色字幕区与种子稳定性", async (t) => {
  let browser;
  try {
    browser = await chromium.launch({ channel: "chrome", headless: true });
  } catch (error) {
    if (/not found|doesn.t exist/i.test(error.message))
      return t.skip("未安装 Chrome");
    throw error;
  }
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.context().setOffline(true);
  await page.addScriptTag({ content: drawPlate.toString() });
  const results = await page.evaluate((names) => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const rows = [];
    for (const [w, h] of [
      [640, 360],
      [360, 640],
    ]) {
      canvas.width = w;
      canvas.height = h;
      for (const scene of names) {
        const original = drawPlate(canvas, {
          scene,
          title: "书名",
          seed: "test",
        });
        let bright = 0,
          dark = 0,
          opaque = true;
        const { data } = ctx.getImageData(0, 0, w, h);
        for (let y = 0; y < h; y += 5)
          for (let x = 0; x < w; x += 5) {
            const i = (y * w + x) * 4;
            const value = (data[i] + 2 * data[i + 1] + data[i + 2]) / 4;
            opaque &&= data[i + 3] === 255;
            if (y >= h * 0.7 && y < h * 0.88) dark = Math.max(value, dark);
            if (y >= h * 0.15 && y < h * 0.6) bright = Math.max(value, bright);
          }
        rows.push({
          name: scene + " " + w + "×" + h,
          correct:
            original === canvas && w === canvas.width && h === canvas.height,
          opaque,
          dark,
          bright,
        });
      }
    }
    const snapshot = (scene, seed) => {
      drawPlate(canvas, { scene, seed });
      return canvas.toDataURL();
    };
    const a = snapshot("manor", "A");
    const b = snapshot("manor", "B");
    snapshot("__proto__", "A");
    return { rows, repeat: a === snapshot("manor", "A"), distinct: b !== a };
  }, scenes);
  assert.equal(results.repeat, true);
  assert.equal(results.distinct, true);
  for (const { name, opaque, correct, dark, bright } of results.rows) {
    assert.ok(correct && opaque, name);
    assert.ok(
      bright > 160 && dark < 145,
      name + " 高光 " + bright + "，字幕区峰值 " + dark,
    );
  }
});
