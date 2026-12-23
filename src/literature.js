import { classics as library } from "./classics.js";
import { extractStory } from "./extract.js";
import { storyboard } from "./script.js";
export const plates = {
  curtain: [
    "绿绒窗帘",
    "一幅墨绿丝绒帘垂落窗前，流金般的日光投在帘穗和窗框上",
    /窗帘|帷幕|流苏|(?:打开|推开|拉开)了?窗/,
  ],
  manor: [
    "暮色庄园",
    "夕阳照亮旧宅的长窗和烟囱，暮色中树影起伏",
    /家乡|故乡|庄园|房子|屋顶|小镇|家门|老宅/,
  ],
  ball: [
    "空舞厅",
    "烛光映在褪色的地板上，空旷大厅无人起舞",
    /舞|裙|宴|婚|音乐/,
  ],
  ember: [
    "余烬",
    "远城上空，烟霭与落日交织，残砖依稀可见",
    /战火|燃烧|废墟|灾|毁|火焰/,
  ],
  earth: [
    "红土地",
    "红土垄沟与田野，远处山丘投下长影",
    /农|田|土|种子|麦|耕|稻/,
  ],
  boat: [
    "暮色小舟",
    "一艘朱红色木舟停在朦胧的海湾，天光落在船舷上",
    /船|舟|桨|渡口|帆/,
  ],
  paper: [
    "窗前画纸",
    "窗畔的暖白纸张与几枝彩色蜡笔，柔光照亮纸面",
    /画纸|蜡笔|铅笔|画笔|作业|课本|写字|素描|绘画/,
  ],
  letter: [
    "灯下旧信",
    "烛光下未寄出的旧信，纸张泛黄卷边",
    /信|书|纸|写|笔|记忆|秘密/,
  ],
  window: [
    "雨窗",
    "窗前雨痕，远处朦胧的微光倒映在玻璃上",
    /雨|窗|孤独|眼泪|夜|等候|等待/,
  ],
  dawn: [
    "晨光",
    "初升的太阳照亮远山和河谷，晨雾散开",
    /太阳|晨|光|希望|黎明|明天|日出|天亮/,
  ],
  sea: [
    "海上微光",
    "海面辽阔，几道微光穿过海雾洒在浪尖上",
    /海|船|渡口|岸|帆|港|渔|灯塔/,
  ],
  tide: [
    "海潮",
    "深青色的浪卷起白色浪沫，礁石边涌动着粼粼波光",
    /海|岸|礁|浪|潮|沙滩/,
  ],
  forest: ["林间小径", "松林之间，蜿蜒山径伸向雾里的微光", /林|树|松|山|雪|鹿/],
  station: [
    "月台",
    "暮色中空旷的火车站，铁轨延伸到远方",
    /站|车|离开|出发|重逢|归来|回来|告别/,
  ],
};
const trimmed = (s) => (typeof s === "string" ? s.trim() : "");
const key = (s) =>
  trimmed(s)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s/g, "")
    .replace(/^《(.+)》$/, "$1");
export function classicFor(title) {
  return library.find((b) =>
    [b.title, ...b.aliases].some((t) => key(t) === key(title)),
  );
}
export const plateId = (scene, index) => "plate_" + scene + "_" + index;
export function plateInfo(id) {
  const m = /^plate_([a-z]+)_(\d{1,2})$/.exec(id);
  return m && Object.hasOwn(plates, m[1])
    ? { scene: m[1], index: +m[2], seed: id }
    : null;
}
function motif(line, i, n, previous, uses) {
  const found = Object.keys(plates)
    .filter((s) => s !== previous && plates[s][2].test(line))
    .sort((a, b) => (uses[a] || 0) - (uses[b] || 0))[0];
  if (found) return found;
  const suggestion =
    i === n - 1
      ? "dawn"
      : ["manor", "window", "letter", "forest", "station", "sea", "earth"][
          i % 7
        ];
  return previous === suggestion
    ? previous === "dawn"
      ? "sea"
      : "window"
    : suggestion;
}
function project(items, title, ratio) {
  let prev = "";
  const uses = {};
  const shots = items.map((item, i) => {
    const line = trimmed(item?.line);
    if (!line || line.length > 1000)
      throw Error("分镜缺少有效文案，请重新生成或检查原文。");
    const focus = trimmed(item.focus).slice(0, 10);
    const scene = Object.hasOwn(plates, trimmed(item.scene))
      ? trimmed(item.scene)
      : motif(line, i, items.length, prev, uses);
    uses[scene] = (uses[scene] || 0) + 1;
    prev = scene;
    return {
      line,
      focus: line.includes(focus) ? focus : "",
      punch: i === items.length - 1 && !!focus && line.includes(focus),
      visual: trimmed(item.visual).slice(0, 460) || plates[scene][1],
      image: plateId(scene, i),
    };
  });
  const script = shots.map((s) => s.line).join("\n");
  return {
    title: title.slice(0, 32),
    literary: true,
    script,
    source: script,
    shots,
    limit: shots.length <= 8 ? 8 : shots.length <= 12 ? 12 : 20,
    ratio,
    anchor: false,
    style: "书页版画",
    subject: "无人风景与静物，延续琥珀和暗绿的光影，保留纸张纹理",
    mode: "全文展示",
  };
}
export function makeDraft(book, ratio = "16:9") {
  if (
    !Array.isArray(book?.shots) ||
    book.shots.length < 3 ||
    book.shots.length > 12
  )
    throw Error("没有足够的情节生成分镜，请补充作者、梗概或原文。");
  const title = trimmed(book.title).replace(/^《(.+)》$/, "$1");
  if (!title) throw Error("请填写书名。");
  const d = project(book.shots, "《" + title.slice(0, 30) + "》", ratio);
  if (d.script.length > 1000)
    throw Error("解说超过 1,000 字，请精简文案后重试。");
  return {
    ...d,
    author: trimmed(book.author).slice(0, 40),
    angle: trimmed(book.angle).slice(0, 90),
  };
}
// Remove physical PDF wrapping inside a Chinese sentence, retaining paragraph endings.
export function joinWrapped(text) {
  return text.replace(
    /([\p{Script=Han}，、：；])\n(?=[\p{Script=Han}，。！？、；：])/gu,
    "$1",
  );
}
// Emphasize a concrete detail, or the last meaningful word in the closing sentence.
const emphasis =
  /明天|秘密|希望|父亲|故乡|母亲|回来|十年|再见|永远|等待|归来|重逢|离开|原谅|约定|青春|孤独|远方|灯塔|目光|声音|沉默|微笑|勇气|雨声|时光|车票|信封|名字|月亮|记忆|灯光|列车|亲人|窗帘|烛光|眼泪|海风|答案|真相|愿望|自由|遗憾|思念|家乡|梦想|来信|童年|记得|忘记/g;
const stopWord =
  /^(?:自己|那个|这个|这么|那么|最后|那天|有人|他们|她们|一个|所有|已经|没有|就是|不能|因为|什么|这样|我们|但是|好像|那时|一次|孩子|还是|不是|可以|怎么|起来|下去|时候|哪里|哪儿|突然|终于|一刻|原来|以后|还有|一样|然后)$/;
const tokenizer =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh-CN", { granularity: "word" })
    : null;
function keyword(line, ending) {
  const text = ending
    ? line
        .split(/[。！？]/)
        .filter((s) => s.trim())
        .at(-1) || line
    : line;
  const highlighted = text.match(emphasis)?.at(-1);
  if (highlighted) return highlighted;
  if (!tokenizer) return "";
  const candidates = Array.from(
    tokenizer.segment(text),
    (s) => s.segment,
  ).filter(
    (s) =>
      /^[\p{Script=Han}]{2,6}$/u.test(s) &&
      !stopWord.test(s) &&
      !/^一[本座把双根个段扇张只封种场件片条支任节]/.test(s),
  );
  return candidates.at(-1) || "";
}
export function articleDraft(story, mode, ratio = "16:9", cap) {
  const raw = story.text.trim(),
    title = story.title.trim();
  if (!title || !raw) throw Error("请补全篇名和正文。");
  const full = mode === "全文展示";
  if (full && raw.length > 1000)
    throw Error("全文展示上限 1,000 字，请改用提炼情节。");
  if (raw.length > 50000)
    throw Error("单篇超过 5 万字，请在光标处拆成小篇后制作。");
  const clip = full ? raw : extractStory(raw, cap || 8);
  if (!clip) throw Error("没有找到可用正文，请检查选中的故事。");
  const paragraphs = clip
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const lines =
    story.byParagraph && paragraphs.length > 1 && paragraphs.length <= 20
      ? paragraphs.map((line) => ({ line }))
      : storyboard(clip, cap || (full ? 12 : 8));
  const items = lines.map(({ line }, i) => ({
    line,
    focus: keyword(line, i === lines.length - 1),
  }));
  const d = project(items, title, ratio);
  // The editor retains up to 8,000 characters. For longer articles keep the actual excerpt.
  d.script = d.source = raw.length <= 8000 ? raw : clip;
  d.mode = raw.length <= 8000 ? mode : "全文展示";
  return d;
}
export function splitAt(stories, index, pos) {
  const item = stories[index],
    left = item.text.slice(0, pos).trim(),
    right = item.text.slice(pos).trim();
  if (!left || !right) throw Error("请把光标放在两篇故事之间。");
  item.text = left;
  stories.splice(index + 1, 0, {
    ...item,
    title: "未命名故事",
    text: right,
    adjusted: true,
  });
  item.adjusted = true;
}
export function joinNext(stories, index) {
  const item = stories[index],
    next = stories[index + 1];
  if (!next) throw Error("已是最后一篇。");
  item.text = [
    item.text,
    next.title === "未命名故事" ? "" : next.title,
    next.text,
  ]
    .filter(Boolean)
    .join("\n");
  item.to = next.to;
  item.adjusted = true;
  stories.splice(index + 1, 1);
}
