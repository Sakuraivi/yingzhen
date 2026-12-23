import test from "node:test";
import assert from "node:assert/strict";
import { classics } from "../src/classics.js";
import { readPlan } from "../src/script.js";

test("内置书目可独立检索，标题和别名不冲突，每篇有原作或情节来源", () => {
  const names = new Set();
  for (const { title, aliases, author, angle, source } of classics) {
    assert.ok(author.trim() && angle.trim(), title);
    assert.equal(new URL(source).protocol, "https:", title);
    for (const name of [title, ...aliases]) {
      const key = name.toLowerCase().replace(/[《》\s]/g, "");
      assert.ok(key && !names.has(key), name);
      names.add(key);
    }
  }
  for (const title of [
    "飘",
    "老人与海",
    "小王子",
    "骆驼祥子",
    "傲慢与偏见",
    "故乡",
  ]) {
    assert.ok(names.has(title), title);
  }
});

const scenes = new Set([
  "manor",
  "curtain",
  "boat",
  "paper",
  "tide",
  "ball",
  "ember",
  "earth",
  "letter",
  "window",
  "dawn",
  "sea",
  "forest",
  "station",
]);

test("每篇解说配六至九幅不同的连续景物镜头，正文保持短片篇幅", () => {
  for (const { title, shots } of classics) {
    const copy = shots.map((s) => s.line).join("");
    const chars = copy.match(/\p{Script=Han}/gu).length;
    assert.ok(chars >= 220 && copy.length <= 350, title + " " + chars + " 字");
    assert.ok(shots.length >= 6 && shots.length <= 9, title);
    shots.forEach(({ scene, visual }, i) => {
      assert.ok(scenes.has(scene), title + scene);
      assert.notEqual(scene, shots[i - 1]?.scene, title);
      assert.ok(visual.trim(), title);
      assert.doesNotMatch(visual, /人物|角色|台词|文字|标志|肖像|电影|剪影/);
    });
  }
});

test("每镜重点词完整进入字幕，保留全文，仅在末镜出现一次大字", () => {
  for (const { title, shots } of classics) {
    for (const { line, focus, punch } of shots) {
      assert.ok(focus.trim() && line.includes(focus), title + line);
      assert.equal(typeof punch, "boolean");
      assert.ok(
        readPlan([{ line, focus, punch }]).cues.some((c) => c.focus === focus),
        focus,
      );
    }
    assert.deepEqual(
      shots.filter((s) => s.punch),
      [shots.at(-1)],
      title,
    );
    const { cues } = readPlan(shots);
    assert.equal(cues.filter((c) => c.punch).length, 1, title);
    assert.equal(
      cues.map((c) => c.text).join(""),
      shots.map((s) => s.line).join(""),
      title,
    );
  }
});
