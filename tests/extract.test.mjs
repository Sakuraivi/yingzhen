import test from "node:test";
import assert from "node:assert/strict";
import { extractStory } from "../src/extract.js";

// Each excerpt must still be findable verbatim after the preceding one.
function checked(text, cap) {
  const out = extractStory(text, cap);
  let pos = 0;
  const lines = out.split("\n");
  for (const line of lines) {
    assert.ok(line.trim());
    const idx = text.indexOf(line, pos);
    assert.ok(idx >= pos, line);
    pos = idx + line.length;
  }
  assert.ok(out.length <= 650);
  assert.ok(lines.length <= Math.min(8, cap));
  return lines;
}

test("按原文顺序保留开端、转折、结局，不改写或扩写", () => {
  const setup = "那年春天，我搬进一间废弃的钟表铺。";
  const turn = "直到有一天，我却发现每一只钟都比墙上的挂钟慢了三分钟。";
  const ending = "最后，我把店里的钟都拨回了爷爷回家的那一刻。";
  const story =
    setup +
    "邻居们每周都来这里晒太阳。街口的铺子每天下午六点就关门了。过路的人偶尔也会在门口歇脚。" +
    turn +
    "二楼还留着一把竹椅。椅子上散着几本旧画报。冬天的街道总是安安静静的。" +
    ending;
  assert.deepEqual(checked(story, 3), [setup, turn, ending]);
  assert.equal(extractStory(story, 6), extractStory(story, 6));
});

test("不把时间、小数、带多句对白的引号和省略号切碎", () => {
  const lines = [
    "6:30，天气预报说今天有 2.5 毫米的雨。",
    "他问：“船呢？是不是又晚了……”",
    "她摇摇头，说：「你看！它回来了。」",
    "“真的？！”他抬头看见了白帆。",
  ];
  assert.deepEqual(checked(lines.join(""), 6), lines);
  assert.deepEqual(checked(lines.join("\r\n\r\n"), 6), lines);
});

test("去掉复读和无意义的换行，保护具体转折", () => {
  const setup = "雨水漫过了旧车站。";
  const filler = "风一阵一阵地吹着。";
  const turn = "没想到，失联多年的弟弟就站在站台尽头。";
  const ending = "兄弟俩撑着同一把伞回到了家。";
  const story = [
    setup,
    filler.repeat(100),
    turn,
    filler.repeat(90),
    ending,
  ].join("\n");
  const result = checked(story, 6);
  assert.ok(result.includes(turn));
  assert.ok(result.filter((v) => v.includes("风一阵")).length <= 1);
  assert.equal(result[0], setup);
  assert.equal(result.at(-1), ending);
  assert.equal(extractStory("  \n "), "");
  assert.equal(extractStory("……\n!!!"), "");
});

test("无标点长段、超长句和非 BMP 字符不会令输出超长或截断末尾", () => {
  const story =
    "清晨我爬上山坡" +
    "山谷里的雾🌅在缓缓散开".repeat(600) +
    "山脚下那排橘红色的灯也渐渐暗了下去";
  const lines = checked(story, 20);
  assert.ok(lines[0].startsWith("清晨"));
  assert.ok(lines.at(-1).endsWith("渐渐暗了下去"));
  assert.ok(lines.every((t) => t.length >= 10 && !/[\uD800-\uDFFF]/u.test(t)));
  assert.ok(
    checked(
      "春天，" + "河岸的柳树随着风摆动，".repeat(300) + "他终于平安到家。",
      4,
    )
      .at(-1)
      .endsWith("他终于平安到家。"),
  );
});

test("短稿和镜头数处理", () => {
  assert.equal(extractStory(" 一封信。 "), "一封信。");
  const story = Array.from(
    { length: 90 },
    (_, i) =>
      "第" +
      i +
      "天早上，女孩都偷偷跑到楼下老旧的邮筒旁，看看那封盼望已久的信到了没有。",
  ).join("");
  for (const n of [1, 2, 3, 4, 6, 8, 20])
    assert.equal(checked(story, n).length, Math.min(8, n));
  const chosen = checked(story, 6);
  assert.ok(chosen.join("").length >= 200 && chosen.join("").length <= 380);
});

test("结尾呼应前文时，保留重复句在故事末尾的位置", () => {
  const start = "十年前，姐姐送我去外地读书。";
  const repeat = "姐姐在家门口等我。";
  const middle = "后来，阔别十年的我乘着末班列车回乡。";
  const story = start + repeat + middle + repeat;
  assert.deepEqual(checked(story, 3), [start, middle, repeat]);
});

test("篇幅较长时在分句处择录，保留数字完整", () => {
  const text =
    "老陈在货架角落里翻出了一直珍藏了十多年的发票，上面赫然写着这台相机当时的价格是 1,234.50 元，二十年前这笔钱可是他将近一整年的积蓄，每每看到这张发票，都让他想起那年为了帮他买到相机冒着大雪跑遍全城的父亲。";
  const lines = checked(text, 6);
  assert.ok(lines.some((l) => l.includes("1,234.50")));
});
test("结尾是简短回答时保留与它相邻的问题和动作", () => {
  const start = "渡口停航的第十年，我回到了小镇。";
  const change = "天一黑，我却看见父亲照旧去点亮了灯塔。";
  const answer = "我问他还在等谁。他笑了。“你不是回来了吗？”";
  const raw =
    start +
    "沿街的屋子都刷了白漆，只有窗台下的红砖没变。岸边连一根系船的缆绳都没有了。" +
    change +
    "窗外只剩一片漆黑的海。门上的铜铃还在轻轻地摆晃。" +
    answer;
  assert.deepEqual(checked(raw, 3), [start, change, answer]);
});
