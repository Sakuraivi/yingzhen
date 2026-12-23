import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classicFor,
  makeDraft,
  articleDraft,
  splitAt,
  joinNext,
  plateId,
  plateInfo,
} from "../src/literature.js";
import { readPlan } from "../src/script.js";

test("输入带书名号或别名的书名，建独立本地分镜，不猜测近似书名", () => {
  const book = classicFor(" 《 飘 》 ");
  assert.equal(book.title, "飘");
  assert.equal(classicFor(book.aliases[0]), book);
  assert.equal(classicFor("飘雪"), undefined);
  assert.equal(classicFor(""), undefined);
  const a = makeDraft(book, "9:16"),
    b = makeDraft(book, "16:9");
  assert.equal(a.title, "《飘》");
  assert.ok(a.author);
  assert.equal(a.ratio, "9:16");
  assert.equal(a.limit >= a.shots.length, true);
  assert.equal(a.script, a.source);
  assert.equal(a.anchor, false);
  assert.ok(a.shots.every((s) => plateInfo(s.image)));
  assert.ok(readPlan(a.shots).total < 300 * 24);
  a.shots[0].line = "修改";
  assert.notEqual(b.shots[0].line, "修改");
});
test("仅使用模型文本，拒绝空稿、错误分镜和外来素材、任务标识", () => {
  const book = classicFor("飘");
  const shots = book.shots.map((s) => ({
    ...s,
    image: "secret",
    pending: "pending",
    scene: "__proto__",
    focus: "反查该词不存在",
  }));
  const draft = makeDraft({ ...book, shots }, "16:9");
  assert.ok(
    draft.shots.every((s) => plateInfo(s.image) && !s.pending && !s.focus),
  );
  assert.throws(() => makeDraft({ ...book, shots: [] }), /情节|文案|分镜/);
  assert.throws(() => makeDraft({ ...book, shots: [{}] }), /情节|文案|分镜/);
  assert.equal(plateInfo("externalfile"), null);
  assert.equal(plateInfo(plateId("sea", 2)).scene, "sea");
});
test("一篇一项目，短篇全文，长篇摘句，不自动把整本书当作一篇", () => {
  const item = {
    title: "渡口",
    text: "海风吹过灯塔。\n小船回来了。",
    from: 1,
    to: 2,
  };
  const a = articleDraft(item, "全文展示", "16:9");
  assert.equal(a.script, item.text);
  assert.equal(
    a.shots.map((s) => s.line).join(""),
    item.text.replace("\n", ""),
  );
  assert.ok(a.shots.every((s) => plateInfo(s.image)));
  const long = {
    ...item,
    text: "起初。" + "风吹了很久。".repeat(2500) + "他忽然回来了。",
  };
  assert.throws(() => articleDraft(long, "全文展示"), /1,000/);
  const b = articleDraft(long, "提炼情节");
  assert.ok(
    b.script.length <= 1000 &&
      b.script.startsWith("起初") &&
      b.script.endsWith("他忽然回来了。"),
  );
  assert.throws(() => articleDraft({ ...item, text: " " }, "提炼情节"));
});
test("边界修正，手动拆与合时保留其余故事、题目和正文", () => {
  const items = [
    { title: "甲", text: "一。\n二。", from: 1, to: 3 },
    { title: "丙", text: "三。", from: 3, to: 4 },
  ];
  assert.throws(() => splitAt(items, 0, 0));
  splitAt(items, 0, 3);
  assert.equal(items.length, 3);
  assert.equal(items[0].text, "一。");
  assert.equal(items[1].text, "二。");
  items[1].title = "乙";
  joinNext(items, 0);
  assert.equal(items.length, 2);
  assert.match(items[0].text, /一。\n乙\n二。/);
  assert.equal(items[1].title, "丙");
});
import { joinWrapped } from "../src/literature.js";
test("PDF 页尾半句和下一行合并，同时保留段落分界", () => {
  assert.equal(
    joinWrapped("钟停了。\n爷爷换上了\n新的电池。"),
    "钟停了。\n爷爷换上了新的电池。",
  );
});
test("导入解说按用户原分段分镜，超过 42 字的段落仍独立成镜", () => {
  const lines = classicFor("飘").shots.map((s) => s.line);
  const d = articleDraft(
    { title: "飘", text: lines.join("\n"), byParagraph: true },
    "全文展示",
  );
  assert.deepEqual(
    d.shots.map((s) => s.line),
    lines,
  );
});
test("原文分镜选择对应的静物，不重复使用同一幅海景，尾句有可读的重点", () => {
  const story = {
    title: "远方",
    byParagraph: true,
    text: "灯塔亮了。\n她摊开画纸。\n小船出港了。\n推开了窗。\n远处的海传来声音。",
  };
  const draft = articleDraft(story, "全文展示");
  assert.deepEqual(
    draft.shots.map((s) => plateInfo(s.image).scene),
    ["sea", "paper", "boat", "curtain", "tide"],
  );
  assert.equal(draft.shots.at(-1).focus, "声音");
  assert.ok(draft.shots.at(-1).punch);
});
