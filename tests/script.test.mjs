import test from "node:test";
import assert from "node:assert/strict";
import { splitScenes, segments } from "../src/script.js";
const source =
  "清晨 6:30，我带上了 1.5 升水，走进山林。\n阳光从树梢落下。风掠过草地，把露珠摇醒。\n\n远处，第一艘船靠岸了。";
test("按语义标点换镜，不拆小数、时刻或漏字，场景上限可控", () => {
  const all = splitScenes(source, 3);
  assert.equal(all.length, 3);
  assert.match(all[0], /6:30.*1\.5/);
  assert.equal(all.join("").replace(/\s/g, ""), source.replace(/\s/g, ""));
  assert.equal(splitScenes("  ", 3).length, 0);
  assert.ok(splitScenes("日出。日落。".repeat(23), 5).length <= 5);
  assert.ok(
    splitScenes("无标点文案也可以按字数合理拆开".repeat(5), 5).length >= 2,
  );
});
test("长句拆成旁白片段，字幕不漏字", () => {
  const copy =
    "清晨，海风刚好。出发前带上地图，沿着长长的防波堤，慢慢走向海边的灯塔。";
  const lines = segments(copy);
  assert.ok(lines.length > 1);
  assert.ok(lines.every((x) => x.length <= 28));
  assert.equal(lines.join(""), copy);
});
import { timings, srt } from "../src/script.js";
test("以每段旁白的实测时长分配镜头和字幕，没有累积时间漂移", () => {
  const clips = [
    [
      { text: "第一句", duration: 1.1 },
      { text: "第二句", duration: 1.05 },
    ],
    [{ text: "回家了", duration: 4.57 }],
  ];
  const t = timings(clips);
  assert.equal(t.spans.length, 2);
  assert.ok(t.spans[0] < t.spans[1]);
  assert.equal(t.total, t.spans[0] + t.spans[1]);
  assert.ok(t.cues[2].start >= t.spans[0] && t.cues[2].end <= t.total);
  assert.ok(t.cues[2].end - t.cues[2].start >= 4.57 * 24);
  assert.ok(t.cues.slice(1).every((c, i) => c.start >= t.cues[i].end));
  assert.match(srt(t.cues), /1\r?\n00:00:00,\d{3} --> .*\r?\n第一句/);
});
test("每行短句视为一个镜头，句号加换行不能多扣一张图", () => {
  const lines = [
    "晨光穿过薄雾，海水泛起微光。",
    "远处的蓝船已经出发，驶向山谷。",
    "天黑之前，它会回到港口。",
  ];
  assert.deepEqual(splitScenes(lines.join("\n"), 6), lines);
});

import { readPlan } from "../src/script.js";
test("全文模式原字进入字幕，按标点分页，重点词不中断，语速控制停留时长", () => {
  const shots = [
    { line: "天一黑，父亲还是去点亮了灯塔。", focus: "灯塔" },
    {
      line: "我问他还在等谁。他笑了。“你不是回来了吗？”",
      focus: "回来",
      punch: true,
    },
  ];
  const plan = readPlan(shots, 1);
  assert.equal(
    plan.cues.map((x) => x.text).join(""),
    shots.map((x) => x.line).join(""),
  );
  assert.ok(
    plan.cues.some(
      (c) => c.text === "“你不是回来了吗？”" && c.focus === "回来" && c.punch,
    ),
  );
  assert.equal(plan.spans.length, 2);
  assert.ok(plan.total > readPlan(shots, 1.25).total);
  assert.ok(plan.total < readPlan(shots, 0.75).total);
  assert.ok(plan.cues.every((x) => x.end - x.start >= 30));
  assert.ok(plan.cues.filter((c) => c.punch).length === 1);
});
