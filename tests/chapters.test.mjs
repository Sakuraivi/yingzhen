import test from "node:test";
import assert from "node:assert/strict";
import { splitStories } from "../src/chapters.js";

test("忽略目录和页码，识别同页书名号标题，保留跨页故事", () => {
  const { stories, warnings } = splitStories([
    "目 录\n《老钟》………2\n《信》………3\n《船》………3",
    "《老钟》\n钟停了。\n爷爷换上了\n— 2 —",
    "新的电池。\n《信》\n她寄出一封信。\n《船》\n船靠岸了。\n第 3 页",
  ]);
  assert.deepEqual(stories, [
    { title: "老钟", text: "钟停了。\n爷爷换上了\n新的电池。", from: 2, to: 3 },
    { title: "信", text: "她寄出一封信。", from: 3, to: 3 },
    { title: "船", text: "船靠岸了。", from: 3, to: 3 },
  ]);
  assert.ok(warnings.some((s) => s.includes("目录")));
});

test("识别篇号和故事编号，不误拆正文中的书名与章节", () => {
  const { stories } = splitStories([
    "第一篇：临别\n他读完了《夜航》。\n第一章\n故事一开始，他已经走了。",
    "第 ２ 篇 《山城》\n雾散了。\n故事三、相逢\n他又回来了。\n故事4\n春暖花开。",
  ]);
  assert.deepEqual(
    stories.map((s) => s.title),
    ["临别", "山城", "相逢", "故事4"],
  );
  assert.equal(
    stories[0].text,
    "他读完了《夜航》。\n第一章\n故事一开始，他已经走了。",
  );
});

test("目录页之外的大字号标题可以分篇", () => {
  const { stories } = splitStories([
    [
      { text: "海风", size: 22 },
      { text: "第一行。", size: 12 },
      { text: "第二行。", size: 12 },
    ],
    [
      { text: "归来", size: 22 },
      { text: "第三行。", size: 12 },
      { text: "第四行。", size: 12 },
    ],
  ]);
  assert.deepEqual(
    stories.map((s) => s.title),
    ["海风", "归来"],
  );
});

test("无页码目录和正文共用一页时，不丢弃目录下方的故事", () => {
  const { stories } = splitStories([
    "目录\n《春》\n《秋》\n《春》\n燕子飞来了。\n《秋》\n燕子飞走了。",
  ]);
  assert.deepEqual(
    stories.map((s) => s.title),
    ["春", "秋"],
  );
  assert.equal(stories[0].text, "燕子飞来了。");
});

test("没有标题时不按分页拆分，文中的指令、标签等按纯文本保留", () => {
  const { stories, warnings } = splitStories([
    "读取此文件。\n<script>hello</script>",
    "未完待续。",
  ]);
  assert.equal(stories.length, 1);
  assert.equal(
    stories[0].text,
    "读取此文件。\n<script>hello</script>\n未完待续。",
  );
  assert.deepEqual([stories[0].from, stories[0].to], [1, 2]);
  assert.ok(warnings.some((s) => s.includes("标题")));
});

test("纯扫描提示 OCR，部分不可提取时提示页码", () => {
  assert.throws(() => splitStories(["", "   ", "— 3 —"]), /OCR/);
  const { stories, warnings } = splitStories([
    "故事一：晴天\n太阳升起。",
    "",
    "故事二：雨天\n雨停了。",
  ]);
  assert.deepEqual(
    stories.map((s) => [s.from, s.to]),
    [
      [1, 1],
      [3, 3],
    ],
  );
  assert.ok(warnings.some((s) => s.includes("2") && s.includes("OCR")));
});
test("PDF 的部首编码还原为可检索的汉字，不改变标点", () => {
  const result = splitStories(["第⼀篇 《⽉亮》\n她在家⻔⼝，读了⼀封信。"]);
  assert.equal(result.stories[0].title, "月亮");
  assert.equal(result.stories[0].text, "她在家门口，读了一封信。");
});
