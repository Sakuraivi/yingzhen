import test from "node:test";
import assert from "node:assert/strict";
import { timeline, box } from "../src/story.js";
test("3 pictures, 2 seconds apiece, 6 seconds including two transitions", () => {
  const t = timeline(42, 2, 3, true);
  assert.equal(t.total, 144);
  assert.equal(t.i, 0);
  assert.ok(t.blend > 0 && t.blend < 1);
  assert.equal(timeline(143, 2, 3, true).blend, 0);
});
test("keep full composition even with zoom motion", () => {
  for (const p of [0, 0.5, 1]) {
    const b = box(900, 1600, { x: 0, y: 0, w: 1920, h: 1080 }, p, true);
    assert.ok(b.x >= 0 && b.y >= 0 && b.h <= 1080.01);
  }
});
import { dims } from "../src/story.js";
test("横竖屏 4K 与 2K，三版方形输出使用同样短边", () => {
  assert.deepEqual(dims({ ratio: "16:9", quality: "4K" }), [3840, 2160]);
  assert.deepEqual(dims({ ratio: "9:16", quality: "4K" }), [2160, 3840]);
  assert.deepEqual(dims({ ratio: "16:9", quality: "1440p" }), [2560, 1440]);
  assert.deepEqual(dims({ ratio: "1:1", quality: "4K" }), [2160, 2160]);
});
test("变长镜头在真实边界处切换，转场不占用下一句字幕", () => {
  const spans = [59, 101, 72];
  const a = timeline(58, spans, 3, true),
    b = timeline(59, spans, 3, true);
  assert.equal(a.i, 0);
  assert.ok(a.blend > 0.8);
  assert.equal(b.i, 1);
  assert.equal(b.blend, 0);
  assert.equal(timeline(160, spans, 3, true).i, 2);
  assert.equal(timeline(231, spans, 3, true).total, 232);
  assert.equal(timeline(231, spans, 3, true).p, 1);
});

import { lineBreak } from "../src/captions.js";
test("窄屏换行保留所有字，不拆开重点词，逗号和句号不放行首", () => {
  const input = "天一黑，父亲还是去点亮了灯塔。";
  const lines = lineBreak(input, "点亮", 9, (s) => Array.from(s).length);
  assert.ok(lines.length === 2);
  assert.equal(lines.join(""), input);
  assert.ok(lines.every((l) => l.length <= 9 && !/^[，。！？]/.test(l)));
  assert.ok(lines.some((l) => l.includes("点亮")));
});
test("竖屏重构图时保住偏右的灯塔，左右均无黑边", () => {
  const area = { x: 0, y: 0, w: 1080, h: 1920 };
  const b = box(1920, 1080, area, 0, false, 0.69);
  assert.ok(Math.abs(b.x + 0.69 * b.w - 540) < 1);
  assert.ok(b.x <= 0 && b.x + b.w >= area.w);
});
test("窄屏优先按中文词组折行", () => {
  const lines = lineBreak(
    "我却看见父亲照旧去点亮了灯塔。",
    "灯塔",
    11,
    (s) => Array.from(s).length,
  );
  assert.ok(lines.some((l) => l.includes("照旧")));
  assert.ok(lines.some((l) => l.includes("父亲")));
});
