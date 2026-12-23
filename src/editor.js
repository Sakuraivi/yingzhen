import { musicOptions, recommendMusic } from "./music.js";
import { decodeMusic, saveMusic, cueTime } from "./musiclibrary.js";
import { storyboard, srt, readPlan } from "./script.js";
import { extractStory } from "./extract.js";
import { encode, preflight, soundtrack } from "./movie.js";
import { dims, fps } from "./story.js";
import { themes, ensureType } from "./captions.js";
import { previewClip } from "./preview.js";
import { mountLibrary } from "./library.js";
import { plateInfo, plateId, plates, articleDraft } from "./literature.js";
import { printCanvas, printThumb } from "./print.js";
const styles = [
  "光影剪影",
  "电影写实",
  "旅行插画",
  "清透水彩",
  "东方水墨",
  "产品摄影",
  "立体绘本",
  "书页版画",
];
const qualities = ["720p", "1080p", "1440p", "4K"];
const poses = ["9:16", "16:9", "1:1", "4:3", "3:4"];
const limits = [3, 4, 6, 8, 12, 16, 20];
const tag = (i) => String(i + 1).padStart(2, "0");
function blank() {
  return {
    title: "",
    script: "",
    source: "",
    style: styles[0],
    subject: "",
    anchor: true,
    watermark: true,
    limit: 6,
    shots: [],
    mode: "全文展示",
    fontSize: 1,
    placement: "靠下",
    musicId: "",
    musicStart: 0,
    musicName: "",
    rate: 1,
    music: "晚风来信",
    volume: 60,
    subtitles: "暗金书影",
    quality: "1080p",
    ratio: "9:16",
    motion: "交替",
    keep: false,
    fade: true,
    batch: false,
    look: "原色",
  };
}
function sample() {
  const text = [
    "渡口停航的第十年，我回到了小镇。",
    "天一黑，父亲还是去点亮了灯塔。",
    "我问他还在等谁。他笑了。“你不是回来了吗？”",
  ];
  const pics = [
    "海湾远景，阳光落在白帆与青绿的海面上。",
    "黄昏，镜头转向海岸，红白灯塔坐落在松林旁。",
    "夜色中，湖畔小屋亮着暖灯，弯月挂在远山上。",
  ];
  return {
    ...blank(),
    ratio: "16:9",
    style: "旅行插画",
    title: "等灯的人",
    script: text.join("\n"),
    source: text.join("\n"),
    shots: text.map((line, i) => ({
      line,
      visual: pics[i],
      focus: ["十年", "灯塔", "回来"][i],
      punch: i === 2,
      image: ["sample1", "sample0", "sample2"][i],
    })),
  };
}
const asset = (id) => /^sample[012]$/.test(id);

function upgrade(data) {
  return {
    ...data,
    shots: data.shots || [],
    mode: data.mode || "全文展示",
    placement: data.placement || "靠下",
    fontSize: data.fontSize || 1,
    rate: data.mode ? data.rate || 1 : 1,
  };
}
function focusOf(t) {
  const nouns = t.match(
    /故乡|父亲|母亲|希望|勇气|秘密|真相|灯塔|回家|回来|重逢|约定|十年|再见|遗憾|自由|梦想|明天|承诺|最后一次|远方|失去|离开|一生|故人|重来|原谅|爱人|永远|记忆|消失|答案|星光|未来|归来|黄昏|黎明|自由|青春|意外|信封|陌生人/g,
  );
  return nouns?.at(-1) || "";
}

export function mountEditor({
  api,
  toast,
  icon,
  esc,
  refresh,
  settings,
  getState,
  setState,
  showView,
  url,
  dialog,
  canRun,
  musicLibrary,
}) {
  const $ = (s) => document.querySelector(s);
  const root = $("#editor");
  const board = (q) => api("board", q);
  let b = sample(),
    demo = true,
    busy = false,
    stopped = false,
    dirty = false,
    timer,
    writing = null,
    audio,
    player,
    closePreview,
    localTrack,
    audition = 0,
    revisionIssue = false,
    active = -1;
  let output = [],
    screen = "shots",
    lastProblem = "";
  const btn = (id, label, cl = "", help = "") =>
    `<button type="button" data-do="${id}" class="${cl}" title="${esc(help)}" aria-label="${esc(help || label.replace(/<[^>]*>/g, ""))}">${label}</button>`;
  const pick = (field, items, name, pretty = (x) => x) =>
    `<label class="pselect"><span>${name}</span><select data-edit="${field}">${items.map((x) => `<option value="${esc(x)}" ${b[field] === x ? "selected" : ""}>${esc(pretty(x))}</option>`).join("")}</select></label>`;
  const check = (key, name) =>
    `<label class="toggle"><input type="checkbox" data-edit="${key}" ${b[key] ? "checked" : ""}>${name}</label>`;
  const choices = (key, options) =>
    `<div class="choices">${options.map((v) => btn("set:" + key + ":" + v, v, b[key] === v ? "on" : "")).join("")}</div>`;
  const library = mountLibrary({
    api,
    icon,
    esc,
    refresh,
    fail,
    create: async (d, auto) => {
      await flush();
      const draft = { ...blank(), music: recommendMusic(d), ...d };
      const savedBoard = await board({ op: "save", board: draft });
      b = upgrade(savedBoard);
      demo = false;
      manual = true;
      dirty = revisionIssue = false;
      lastProblem = "";
      library.close();
      showBoard(true);
      if (auto) await run();
    },
  });
  const thumb = (id) =>
    plateInfo(id)
      ? printThumb(id, b.ratio)
      : asset(id)
        ? "scene" + id[6] + ".jpg"
        : url({ id });
  const missing = () => b.shots.filter((s) => !s.image);
  const paused = () => b.shots.some((s) => s.pending);
  function stopSound() {
    audition++;
    if (closePreview) {
      closePreview();
      closePreview = null;
    }
    const listenBtn = $("[data-do=listen]");
    if (listenBtn) listenBtn.innerHTML = icon("audio-lines") + "试听";

    if (player) {
      try {
        player.stop();
      } catch {}
      player = null;
    }
    $("#filmPreview")?.pause();
  }
  function mark() {
    dirty = true;
    clearTimeout(timer);
    if (!revisionIssue) timer = setTimeout(() => flush().catch(fail), 650);
    saved();
  }
  function saved() {
    const el = $("#saveHint");
    if (el)
      el.textContent = revisionIssue
        ? "保存未完成"
        : dirty || writing
          ? "正在保存…"
          : b.id
            ? "已保存到本机"
            : demo
              ? "内置示例"
              : "本机草稿";
  }
  async function flush() {
    clearTimeout(timer);
    if (writing) await writing;
    if (!dirty) return;
    const current = b;
    dirty = false;
    writing = board({ op: "save", board: b })
      .then((v) => {
        if (current === b) {
          Object.assign(b, {
            id: v.id,
            revision: v.revision,
            modified: v.modified,
          });
          revisionIssue = false;
        }
      })
      .catch((e) => {
        dirty = true;
        revisionIssue = true;
        throw e;
      })
      .finally(() => {
        writing = null;
        saved();
      });
    await writing;
    if (dirty) await flush();
  }
  function updateCost() {
    const el = $("#costBar");
    if (!el) return;
    const n = missing().length,
      has = b.shots.length;
    let label = has
      ? n
        ? "需生 " + n + " 张图 · 预计 " + n * 60 + " AFP"
        : "已备齐 " + has + " 张图 · 不调用方舟"
      : "输入文案后自动拆分";
    const plan = readPlan(b.shots, b.rate);
    const length = Number((plan.total / fps).toFixed(1));
    if (length > 300) label = "超过 5 分钟，请提炼或缩短文案";
    if (paused()) label = "有未确认的生图记录，请先核对";
    if (b.source !== b.script) label = "文案已修改，请先重新拆分";
    if (b.mode === "全文展示" && b.script.length > 1000)
      label = "超过 1,000 字，请切换「提炼情节」";
    const action =
      n && !getState().configured ? "配置密钥" : n ? "生图并成片" : "一键成片";
    el.innerHTML =
      `<div class="edRow"><div class="totals"><b>${esc(label)}</b><small>${length} 秒 · ${b.batch ? "横竖方三版" : b.ratio} · ${b.quality}</small></div><span class="flex"></span>${btn("spec", icon("settings-2") + "导出设置", "link")}</div>` +
      btn("start", icon("clapperboard") + action, "primary");
    $("[data-do=start]").disabled =
      busy ||
      !has ||
      paused() ||
      b.source !== b.script ||
      plan.total > 300 * fps ||
      (b.mode === "全文展示" && b.script.length > 1000);
    const count = $("#sceneCount");
    if (count)
      count.textContent =
        b.shots.length +
        " 镜 · " +
        b.shots.reduce((n, x) => n + x.line.length, 0) +
        " 字 · " +
        plan.cues.length +
        " 句";
    const summary = $("#modeHint");
    if (summary)
      summary.textContent =
        b.mode === "提炼情节"
          ? "按原文顺序选取开头、转折和结尾，在右侧修改摘句。"
          : "短文按原文分镜，超过 1,000 字请选「提炼情节」。";

    refresh();
  }
  function panel() {
    const size = dims(b);
    return `<div id="editForm">
   <div class="edRow"><h3>创作文案</h3><span class="flex"></span>${btn("new", "新建", "link")}${btn("sample", "示例", "link")}</div>
   <div class="litOpen">${btn("book", icon("book-open") + "书名成片")}${btn("pdf", icon("file-text") + "导入 PDF")}</div>
   ${b.literary ? '<div class="litAngle">' + (b.angle ? "<p>" + esc(b.angle) + "</p>" : "") + '<input type="text" data-edit="author" aria-label="原作作者" maxlength="40" placeholder="原作作者（可留空）" value="' + esc(b.author) + '"></div>' : ""}
   ${b.excerpt ? '<details class="litOriginal"><summary>核对写稿材料</summary><p>' + esc(b.excerpt) + "</p></details>" : ""}
   <div class="textMode">${choices("mode", ["全文展示", "提炼情节"])}</div>
   <small id="modeHint"></small>
   <textarea id="script" data-edit="script" placeholder="粘贴一段文案，按段落和标点自动拆分。每段都能单独编辑。" maxlength="8000">${esc(b.script)}</textarea>
   <div class="edRow scriptMeta"><small id="count">${b.script.length} / 8000</small><span class="flex"></span>
    ${pick("limit", limits, "最多", (x) => x + " 镜")}${btn("split", "重新拆分", "mini")}</div>
   <div id="resplit"></div>
   <div class="part">
    <div class="edRow"><h3>字幕与配乐</h3><span class="flex"></span>${btn("musicLibrary", icon("music-2") + "配乐库", "link")}${b.music === "无配乐" ? "" : btn("listen", icon("audio-lines") + "试听", "link")}</div>
    <div class="pgroup">${pick("subtitles", themes, "字幕样式")}${pick("music", musicOptions, "背景音乐")}</div>
    ${b.music === "我的音乐" ? `<div class="edRow myBgm"><span>${esc(b.musicName || "尚未选择音乐")}</span>${btn("addMusic", b.musicId ? "更换" : "导入", "mini")}</div><input type="file" accept=".mp3,.wav,.m4a,.ogg,.aac" hidden id="importMusic"><small>${b.musicId ? "起点 " + cueTime(b.musicStart) + " · 在配乐库中调整" : "导入本机曲库，单首小于 40 MB。"}</small>` : ""}
    <div class="pgroup">${pick("placement", ["靠下", "中下方", "画面中部"], "字幕位置")}${pick("fontSize", [0.85, 1, 1.15, 1.3], "字号", (s) => Math.round(s * 100) + "%")}</div>
    <label class="edRow level">阅读节奏<input data-edit="rate" type="range" value="${b.rate}" step=".05" min=".7" max="1.4"><span id="rateText">${b.rate}×</span></label>
    ${b.music === "无配乐" ? "" : `<label class="edRow level">配乐音量<input data-edit="volume" type="range" value="${b.volume}" min="0" max="100"><span id="volumeText">${b.volume}%</span></label>`}
   </div>
   <div class="part"><div class="edRow"><h3>画面一致性</h3><span class="flex"></span><small>Seedream 5.0 Flash</small></div>
    <div class="pgroup">${pick("style", styles, "画风")}${pick("ratio", poses, "画幅")}</div>
    <input type="text" maxlength="200" data-edit="subject" value="${esc(b.subject)}" placeholder="固定主体，如白色帆船，橙色三角旗" aria-label="全片主体与场景设定">
    <div class="edRow spaced">${check("anchor", "首镜作参考")}${check("watermark", "AI 生成水印")}</div>
    <small>首镜参考会上传第一张图。水印只加在新图右下角。</small>
   </div>
   <div class="part" id="specs"><div class="edRow"><h3>导出规格</h3><span class="flex"></span><small>${size.join(" × ")} · 24 fps</small></div>
    ${choices("quality", qualities)}
    <div class="pgroup">${pick("look", ["原色", "电影", "画册"], "成片风格")}${pick("motion", ["交替", "推进", "拉远", "固定"], "运镜")}</div>
    <div class="edRow spaced">${check("keep", "保留完整画面")}${check("fade", "淡化转场")}</div>
    ${check("batch", "一次导出竖屏、横屏和方形")}
    <p class="help">4K 指输出尺寸。清晰度取决于原图和本机编码能力。</p>
    <p class="help">文案按标点和长度在本机拆分。仅缺图时调用方舟订阅接口，按每张 60 AFP 估算，实际以控制台为准。</p>
   </div>
  </div>`;
  }
  function scene(s, i) {
    const label = plateInfo(s.image)
      ? "本地版画"
      : asset(s.image)
        ? "内置插画"
        : s.image
          ? "已就绪"
          : s.pending
            ? "待核对"
            : "待生成";
    const pic = s.image
      ? `<img src="${thumb(s.image)}" alt="镜头 ${tag(i)}">`
      : icon("image-plus");
    const controls = [
      i ? btn("up:" + i, icon("arrow-up"), "icon ghost", "上移") : "",
      i < b.shots.length - 1
        ? btn("down:" + i, icon("arrow-down"), "icon ghost", "下移")
        : "",
      btn("del:" + i, icon("trash-2"), "icon ghost", "删除此镜"),
    ].join("");
    return `<section class="shot" data-shot="${i}">
   <div class="shotImage"><button class="still" data-do="replace:${i}" title="更换图片">${pic}<span class="stateLabel">${label}</span><span class="replaceLabel">替换图片</span></button>
     <div class="edRow thumbActions">${btn("replace:" + i, "选图", "link")}${s.image ? btn("empty:" + i, "换成生图", "link") : "<small>按画面描述生成</small>"}</div>
   </div>
   <div class="shotBody">
    <div class="edRow"><span class="number">${tag(i)}</span><b>字幕</b><span class="flex"></span>${controls}</div>
    <textarea data-line="${i}" maxlength="1000" aria-label="第 ${i + 1} 镜字幕">${esc(s.line)}</textarea>
    <div class="edRow focal"><span>重点词</span><input type="text" maxlength="10" placeholder="从本镜字幕选词" value="${esc(s.focus || "")}" data-focus="${i}" aria-label="第 ${i + 1} 镜重点词"><span class="flex"></span><label title="用金色大字展示重点词。词不在字幕中时于本镜末尾显示，留空时强调末句。"><input data-punch="${i}" type="checkbox" ${s.punch ? "checked" : ""}>大字强调</label></div>
    <label>${plateInfo(s.image) ? "换成生图时的画面描述" : "画面描述"}</label>
    <textarea class="visual" data-visual="${i}" maxlength="460" aria-label="第 ${i + 1} 镜画面">${esc(s.visual)}</textarea>
   </div>
   ${s.pending ? `<div class="shotIssue">${esc(s.issue || "上次生成被中断，无法确认是否已扣量。")}${btn("retry:" + i, "核对后允许重试", "mini")}</div>` : ""}
  </section>`;
  }
  function sceneList() {
    if (!$("#shots")) return;
    $("#shots").innerHTML =
      b.shots.map(scene).join("") +
      (b.shots.length
        ? btn("add", icon("plus") + "添加镜头", "addShot")
        : `<div class="emptyBoard">${icon("file-text")}<h3>从一段文案开始</h3><p>在左侧输入文案，这里会生成可编辑的分镜。<br>也可以先用三张内置插画试做短片。</p>${btn("sample", "使用本地示例")}</div>`);
    $("#shots")
      .querySelectorAll("img")
      .forEach((img) => {
        img.onerror = () => {
          img.alt = "原图丢失，请重新选图";
          img.parentElement.classList.add("lost");
        };
      });
    $("#resplit").innerHTML =
      b.script !== b.source
        ? '<div class="noticeMini">文案有改动，重新拆分会替换当前分镜。</div>'
        : "";
    updateCost();
  }
  function toolbar() {
    return `<div class="edRow boardHead">
  <div class="heading"><input type="text" data-edit="title" value="${esc(b.title)}" placeholder="未命名短片" aria-label="视频片名" maxlength="32"><small id="saveHint"></small></div>
  <div class="flex"></div>${btn("preview", icon("play") + "预览成片", "previewBtn")}${btn("projects", icon("folder-open") + "我的项目")}${btn("save", icon("save"), "icon", "保存到本机")}</div>`;
  }
  function message() {
    const bar = $("#boardMsg");
    if (!bar) return;
    bar.innerHTML = lastProblem
      ? `<span>${esc(lastProblem)}</span>${btn("dismiss", icon("x"), "icon ghost", "关闭提示")}`
      : "";
  }
  function showBoard(reset = false) {
    const scroll = reset ? 0 : $("#editForm")?.scrollTop || 0,
      top = reset ? 0 : $("#shots")?.scrollTop || 0;
    root.innerHTML = `<aside id="director">${panel()}<div id="costBar"></div></aside><section id="storyPane">
  ${toolbar()}<div id="boardMsg"></div>
  <div class="edRow counter"><h3>分镜脚本</h3><span id="sceneCount" class="badge"></span><span class="flex"></span>${btn("clearArt", "全部改用生图", "link")}${btn("recentFilms", "成片记录", "link")}</div>
  <div id="shots"></div></section>`;
    sceneList();
    message();
    saved();
    $("#editForm").scrollTop = scroll;
    $("#shots").scrollTop = top;
    screen = "shots";
    if ($("#importMusic"))
      $("#importMusic").onchange = (e) =>
        importMusic(e.target.files[0]).catch(fail);
    refresh();
  }
  function problem(msg) {
    lastProblem = msg;
    if ($("#boardMsg")) message();
    else toast(msg);
  }
  function fail(err) {
    if (dialog.open) dialog.close();
    problem(err.message || String(err));
    refresh();
  }
  function autoSplit() {
    const full = b.mode === "全文展示";
    const text = full ? b.script : extractStory(b.script, b.limit);
    if (full && text.length > 1000) {
      b.source = b.script;
      b.shots = [];
      return;
    }
    if (b.literary && text.trim()) {
      b.shots = articleDraft(
        { text: b.script, title: b.title.trim() || "新故事" },
        b.mode,
        b.ratio,
        b.limit,
      ).shots;
      b.source = b.script;
      return;
    }
    b.source = b.script;
    b.shots = storyboard(text, b.limit).map((s, i, all) => {
      const focus = focusOf(s.line);
      return { ...s, focus, punch: !!focus && i === all.length - 1 };
    });
  }
  function changed(el) {
    if (busy) return;
    if (el.hasAttribute("data-focus") || el.hasAttribute("data-punch")) {
      manual = true;
      if (el.dataset.focus !== undefined)
        b.shots[+el.dataset.focus].focus = el.value;
      else b.shots[+el.dataset.punch].punch = el.checked;
      mark();
      updateCost();
      return;
    }
    if (el.hasAttribute("data-line")) {
      b.shots[+el.dataset.line].line = el.value;
      updateCost();
      mark();
      return;
    }
    if (el.hasAttribute("data-visual")) {
      b.shots[+el.dataset.visual].visual = el.value;
      mark();
      return;
    }
    const k = el.dataset.edit;
    if (!k) return;
    const val =
      el.type === "checkbox"
        ? el.checked
        : ["rate", "fontSize", "limit", "volume"].includes(k)
          ? Number(el.value)
          : el.value;
    if (k === "script" && demo && !manual) {
      manual = false;
      demo = false;
      b = { ...b, id: "", revision: 0, title: "", source: "", shots: [] };
      $("[data-edit=title]").value = "";
    }
    if (k === "music" || k === "volume") stopSound();
    b[k] = val;
    if (k === "script" || k === "limit") {
      if (lastProblem.startsWith("粘贴后超过")) {
        lastProblem = "";
        message();
      }
      $("#count").textContent = b.script.length + " / 8000";
      if (
        !b.shots.length ||
        (!b.shots.some((s) => s.image || s.pending) && !manual)
      )
        autoSplit();
      sceneList();
    } else if (k === "rate") $("#rateText").textContent = b.rate + "×";
    else if (k === "volume") $("#volumeText").textContent = b.volume + "%";
    else if (
      k !== "title" &&
      k !== "author" &&
      k !== "subject" &&
      el.type !== "checkbox" &&
      el.type !== "range"
    ) {
      showBoard();
    }
    mark();
    updateCost();
  }
  let manual = false;
  root.addEventListener("paste", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLTextAreaElement) || el.maxLength < 1) return;
    const incoming = e.clipboardData
      ?.getData("text/plain")
      ?.replace(/\r\n?/g, "\n");
    if (
      incoming &&
      incoming.length +
        el.value.length -
        (el.selectionEnd - el.selectionStart) >
        el.maxLength
    ) {
      e.preventDefault();
      problem(
        "粘贴后超过 " +
          el.maxLength +
          " 字，已保留现有内容。请分段粘贴到不同项目，避免丢掉结尾。",
      );
    }
  });
  root.addEventListener("input", (e) => {
    if (
      e.target.hasAttribute("data-line") ||
      e.target.hasAttribute("data-visual")
    )
      manual = true;
    changed(e.target);
  });
  function modal(heading, body, wide = false) {
    dialog.className = wide ? "wide" : "";
    dialog.innerHTML = `<div class="edRow"><h2>${esc(heading)}</h2><span class="flex"></span>${btn("close", icon("x"), "icon ghost", "关闭")}</div>${body}`;
    if (!dialog.open) dialog.showModal();
    refresh();
  }
  async function load(id) {
    if (!revisionIssue) await flush();
    b = upgrade(await board({ op: "load", id }));
    demo = false;
    manual = true;
    lastProblem = "";
    revisionIssue = dirty = false;
    if (dialog.open) dialog.close();
    showBoard(true);
  }
  async function projects() {
    if (!revisionIssue) await flush();
    const { items } = await board({ op: "list" });
    modal(
      "我的项目",
      '<p>自动保存在这台电脑上。删除项目仍保留图片和短片文件。</p><div class="records">' +
        (items
          .map(
            (item) =>
              `<div class="edRow"><div class="desc"><b>${esc(item.title || item.script.slice(0, 24) || "未命名短片")}</b><br><small>${item.shots.length} 镜 · ${new Date(item.modified).toLocaleString()}</small></div>${btn("open:" + item.id, "打开")}${btn("remove:" + item.id + ":" + item.revision, icon("trash-2"), "icon ghost", "删除项目")}</div>`,
          )
          .join("") || "<small>还没有已保存的项目</small>") +
        "</div>",
    );
  }
  async function replace(i) {
    active = i;
    const images = getState().jobs.filter(
      (j) => j.status === "done" && j.kind === "photo",
    );
    const tile = (id, name) =>
      btn(
        "choose:" + id,
        `<img src="${thumb(id)}"><span>${esc(name)}</span>`,
        "pickTile",
      );
    modal(
      "选择第 " + (i + 1) + " 镜的画面",
      '<p>可用自己的图片、历史作品或内置插画，不消耗额度。导入会在作品目录保存 PNG 副本。启用首镜参考时，第一张图会随后续生图请求发给方舟。</p><input type="file" id="importStill" accept="image/png,image/jpeg,image/webp" hidden>' +
        btn("import", icon("image-plus") + "从电脑导入") +
        '<div class="pickGrid">' +
        images.map((j) => tile(j.id, j.prompt)).join("") +
        Object.entries(plates)
          .map(([scene, [name]]) => tile(plateId(scene, i), name))
          .join("") +
        [0, 1, 2]
          .map((i) =>
            tile("sample" + i, ["落日灯塔", "晴海白帆", "月下木屋"][i]),
          )
          .join("") +
        "</div>",
      true,
    );
    $("#importStill").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      dialog.querySelectorAll("button").forEach((x) => (x.disabled = true));
      try {
        const pic = await createImageBitmap(f);
        const a = Math.min(1, 3840 / Math.max(pic.width, pic.height));
        const el = document.createElement("canvas");
        el.width = pic.width * a;
        el.height = pic.height * a;
        el.getContext("2d").drawImage(pic, 0, 0, el.width, el.height);
        pic.close();
        const file = await new Promise((r) => el.toBlob(r, "image/png"));
        if (!file) throw Error("文件无法读取");
        await flush();
        const saved = await api("import", file);
        setState(saved);
        choose(saved.jobs[0].id);
      } catch (e) {
        fail(e);
      }
    };
  }
  function choose(id) {
    const s = b.shots[active];
    if (!s) return;
    s.image = id;
    s.pending = "";
    s.issue = "";
    demo = false;
    dialog.close();
    mark();
    sceneList();
  }
  function result(job) {
    const file = url(job),
      name = "映帧-" + job.id;
    return `<div class="filmInfo"><div class="edRow"><div class="desc"><b>${esc(job.prompt)}</b><br><small>${esc(job.ratio)} · ${esc(job.quality)} · 本机合成</small></div>
  <a class="down" href="${file}" download="${name}.mp4">另存 MP4</a>
  ${job.hasSRT ? `<a class="down" href="${file}&sub=1" download="${name}.srt">下载 SRT</a>` : ""}</div></div>`;
  }
  function showResults() {
    screen = "results";
    root.innerHTML = `<div id="finalPane"><div class="edRow"><h2>短片已保存</h2><span class="badge">MP4 + SRT</span><div class="flex"></div>${btn("back", "返回分镜")}${btn("folder", icon("folder") + "作品目录", "primary")}</div>
  <video controls playsinline id="filmPreview" src="${url(output[0])}#t=0.1"></video>
  <div class="outputList">${output.map((j, i) => `<div class="edRow">${btn("view:" + i, icon("play"), "icon", "播放此版")}${result(j)}</div>`).join("")}</div></div>`;
    refresh();
  }
  function recentFilms() {
    const items = getState().jobs.filter(
      (j) => j.kind === "script" && j.status === "done",
    );
    modal(
      "成片记录",
      '<div class="records">' +
        (items
          .map(
            (j) =>
              '<div class="edRow">' +
              btn("film:" + j.id, icon("play"), "icon", "预览") +
              result(j) +
              btn("open:" + j.boardId, "项目") +
              "</div>",
          )
          .join("") || "<p>完成的文案短片会显示在这里。</p>") +
        "</div>",
      true,
    );
  }
  function lock(v) {
    busy = v;
    $("#views").inert = v;
    $("#plan").disabled = $("#key").disabled = v;
    if (v) stopSound();
  }
  function progress(name, detail, ratio) {
    if (!$("#workProgress")) {
      root.innerHTML = `<div class="progressBody"><div class="progressCard"><div class="edRow"><span class="badge">映帧</span><span id="progressNum"></span></div><h2 id="workName"></h2><progress id="workProgress" max="1"></progress><p id="workDetail"></p><div id="workingShots"></div>${btn("stop", "停止后续步骤")}</div></div>`;
    }
    $("#workName").textContent = name;
    $("#workDetail").textContent = detail;
    $("#workProgress").value = ratio;
    $("#progressNum").textContent = Math.floor(100 * ratio) + "%";
    const changes = b.shots.map((s) => s.image || "-").join(",");
    if ($("#workingShots").dataset.images !== changes) {
      $("#workingShots").dataset.images = changes;
      $("#workingShots").innerHTML = b.shots
        .map((s, i) =>
          s.image ? `<img src="${thumb(s.image)}">` : `<span>${tag(i)}</span>`,
        )
        .join("");
    }
  }
  function checkStop() {
    if (stopped) throw Error("已停止后续步骤。完成的图片已保留。");
  }
  dialog.addEventListener("close", stopSound);
  async function importMusic(file) {
    if (!file) return;
    if (file.size >= 40e6) throw Error("请使用小于 40 MB 的音频");
    lock(true);
    root.inert = true;
    const button = $("[data-do=addMusic]");
    button.textContent = "导入中…";
    try {
      const { id, buffer } = await saveMusic(api, file);
      b.musicStart = 0;
      localTrack = { id, buffer };
      b.musicId = id;
      b.musicName = file.name;
      mark();
    } finally {
      root.inert = false;
      lock(false);
      showBoard();
    }
  }
  async function mix(seconds) {
    const { music, musicId, volume } = b;
    if (music === "我的音乐") {
      if (!musicId) throw Error("请先导入音乐文件");
      if (localTrack?.id !== musicId) {
        const buffer = await decodeMusic(
          await api("music-read", { id: musicId }),
        );
        localTrack = { id: musicId, buffer };
      }
    }
    return soundtrack(seconds, music, localTrack?.buffer, volume, b.musicStart);
  }
  async function prepare() {
    const spec = readPlan(b.shots, b.rate);
    if (spec.total > fps * 300)
      throw Error("超过 5 分钟，请提炼情节、提高阅读速度或缩短字幕");
    if (!spec.cues.length) throw Error("请先填写字幕");
    await ensureType(b);
    spec.mixed = await mix(spec.total / fps);
    return spec;
  }
  async function listen() {
    const wasPlaying = player;
    stopSound();
    if (wasPlaying) return;
    if (b.music === "无配乐") throw Error("请先选择背景音乐");
    const current = audition;
    audio ??= new AudioContext();
    await audio.resume();
    const mixed = await mix(14);
    if (current !== audition) return;
    player = audio.createBufferSource();
    player.buffer = mixed;
    player.connect(audio.destination);
    player.onended = () => {
      if (current === audition) {
        stopSound();
        refresh();
      }
    };
    player.start();
    $("[data-do=listen]").textContent = "停止试听";
  }
  async function preview() {
    if (
      !b.shots.length ||
      b.source !== b.script ||
      b.shots.some((s) => !s.line.trim())
    )
      throw Error("请先完成分镜并填写各镜字幕");
    const current = audition;
    audio ??= new AudioContext();
    await audio.resume();
    modal("成片预览", "<p>准备本地素材、字体与配乐…</p>", true);
    const spec = await prepare();
    const pics = await Promise.all(
      b.shots.map((s, i) => read(s.image || "sample" + [1, 0, 2][i % 3], 1280)),
    );
    if (current !== audition || !dialog.open) return;
    closePreview = previewClip({
      data: { ...b, ...spec },
      pics,
      audio,
      missing: missing().length,
      modal,
      btn,
      icon,
      refresh,
    });
  }
  async function read(id, edge = 1920) {
    if (plateInfo(id)) return printCanvas(id, b.ratio, edge);
    const pic = new Image();
    pic.dataset.asset = id;
    pic.src = thumb(id);
    try {
      await pic.decode();
    } catch {
      throw Error("有图片找不到或损坏，请在分镜中重新选图。");
    }
    return pic;
  }
  async function run() {
    if (busy || dialog.open || screen !== "shots") return;
    stopSound();
    if (!canRun()) throw Error("请先等待其他任务完成，或暂停 AI 视频查询。");
    if (b.mode === "全文展示" && b.script.length > 1000)
      throw Error("超过 1,000 字，请选择提炼情节或分段制作");
    if (!b.shots.length || b.source !== b.script)
      throw Error("请先输入文案并完成分镜");
    if (paused()) throw Error("有未核对的请求，请先检查对应镜头");
    if (b.shots.length > b.limit) throw Error("请提高镜头上限或减少镜头");
    for (const s of b.shots)
      if (!s.line.trim() || (!s.image && !s.visual.trim()))
        throw Error("请补全字幕和待生成的画面描述");
    const need = missing().length;
    if (need && b.anchor && plateInfo(b.shots[0]?.image))
      throw Error("首镜是本地版画，请关闭「首镜作参考」或换成一张图片。");
    if (need && !getState().configured) {
      settings();
      return;
    }
    if (
      need &&
      !confirm(
        "将用 Agent Plan 的 Seedream 5.0 Flash 生成 " +
          need +
          " 张图，预计 " +
          60 * need +
          " AFP。\n\n只提交空缺镜头，已有图片不会重做。" +
          (b.anchor && b.shots.length > 1
            ? "第一张图片会作为后续镜头的参考图提交。"
            : "") +
          (b.literary
            ? "画风、场景设定和待生图镜头的画面描述会发给方舟。"
            : "文案和画面描述会发给方舟。") +
          "\n\n配乐与导出在本机完成。实际扣量以订阅控制台为准。",
      )
    )
      return;
    lock(true);
    stopped = false;
    lastProblem = "";
    try {
      if (!b.id) mark();
      await flush();
      const versions = b.batch ? ["9:16", "16:9", "1:1"] : [b.ratio];
      const pics = [];
      progress(
        "检查本地素材",
        "确认所有已选图片可用，尚未发出生图请求。",
        0.01,
      );
      for (const shot of b.shots) {
        checkStop();
        pics.push(shot.image ? await read(shot.image) : null);
        if (plateInfo(shot.image)) await new Promise((r) => setTimeout(r, 0));
      }
      progress("准备字幕与配乐", "核对阅读时长、内置字体与本地音频。", 0.08);
      const spec = await prepare();
      const seconds = spec.total / fps;
      for (const ratio of versions) await preflight({ ...b, ratio }, seconds);
      let made = 0;
      for (const [i, shot] of b.shots.entries()) {
        checkStop();
        if (shot.image) continue;
        progress(
          "生成第 " + (i + 1) + " 镜",
          "Seedream 5.0 Flash · " +
            (made + 1) +
            " / " +
            need +
            " 张。停止后当前请求仍可能扣量。",
          0.14 + (0.48 * made) / need,
        );
        b = await board({
          op: "frame",
          id: b.id,
          revision: b.revision,
          index: i,
        });
        setState(await api("state"));
        const now = b.shots[i];
        if (!now.image)
          throw Error(
            "第 " + (i + 1) + " 镜未完成。已暂停后续请求，请查看该镜头的提示。",
          );
        made++;
        pics[i] = await read(now.image);
      }
      const base = need ? 0.62 : 0.15;
      output = [];
      for (const [i, ratio] of versions.entries()) {
        checkStop();
        const d = { ...b, ...spec, ratio };
        if (ratio !== (i ? versions[i - 1] : b.ratio)) {
          for (const [j, shot] of b.shots.entries()) {
            if (!plateInfo(shot.image)) continue;
            checkStop();
            pics[j].width = 1;
            pics[j] = printCanvas(shot.image, ratio);
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        const movie = await encode(
          d,
          pics,
          null,
          (p) =>
            progress(
              "本机导出 " + ratio + " 短片",
              "第 " +
                (i + 1) +
                " / " +
                versions.length +
                " 版 · " +
                dims(d).join(" × ") +
                " · " +
                seconds.toFixed(1) +
                " 秒",
              base + ((1 - base) * (i + p)) / versions.length,
            ),
          () => stopped,
        );
        checkStop();
        const body = new FormData();
        body.append(
          "info",
          JSON.stringify({
            id: b.id,
            revision: b.revision,
            ratio,
            frames: spec.total,
            srt: srt(spec.cues),
          }),
        );
        body.append("movie", movie, "movie.mp4");
        const state = await api("complete", body);
        setState(state);
        output.push(state.jobs[0]);
      }
      showResults();
    } catch (e) {
      showBoard();
      fail(e);
    } finally {
      lock(false);
      if (screen === "shots") updateCost();
    }
  }
  async function click(cmd) {
    const [name, arg, extra] = cmd.split(":"),
      i = Number(arg);
    if (name === "stop") {
      stopped = true;
      const t = $("[data-do=stop]");
      t.disabled = true;
      t.textContent = "当前步骤结束后停止";
      return;
    }
    if (busy) return;
    if (name !== "listen") stopSound();
    switch (name) {
      case "book":
      case "pdf":
        await flush();
        library.open(name);
        return;
      case "musicLibrary":
        musicLibrary(b, recommendMusic(b), (music, track, start) => {
          b.music = music;
          if (track) {
            b.musicId = track.id;
            b.musicName = track.name;
            b.musicStart = start;
            localTrack = track;
          }
          mark();
          showBoard();
        });
        return;
      case "addMusic":
        $("#importMusic").click();
        return;
      case "preview":
        await preview();
        return;
      case "spec":
        $("#specs").scrollIntoView({ behavior: "smooth", block: "nearest" });
        return;
      case "start":
        await run();
        return;
      case "listen":
        await listen();
        return;
      case "close":
        dialog.close();
        return;
      case "folder":
        await api("folder");
        return;
      case "projects":
        await projects();
        return;
      case "recentFilms":
        recentFilms();
        return;
      case "film":
        dialog.close();
        output = [getState().jobs.find((j) => j.id === arg)];
        showResults();
        return;
      case "view":
        $("#filmPreview").src = url(output[i]);
        $("#filmPreview").play();
        return;
      case "back":
        showBoard();
        return;
      case "open":
        await load(arg);
        return;
      case "save":
        mark();
        await flush();
        toast("已保存到我的项目");
        return;
      case "remove":
        if (!confirm("删除该项目的脚本和分镜？图片和成片仍会保留。")) return;
        await board({ op: "remove", id: arg, revision: Number(extra) });
        if (arg === b.id) {
          b = blank();
          demo = manual = dirty = revisionIssue = false;
          showBoard();
        }
        await projects();
        return;
      case "sample":
      case "new":
        if (!revisionIssue) await flush();
        b = name === "sample" ? sample() : blank();
        demo = name === "sample";
        manual = dirty = revisionIssue = false;
        lastProblem = "";
        showBoard(true);
        if (!demo) $("#script").focus();
        return;
      case "dismiss":
        lastProblem = "";
        message();
        return;
      case "split":
        if (paused())
          throw Error(
            "有待核对的请求，请先检查用量，选用本地图片或确认重试后再拆分。",
          );
        if (
          (manual || b.shots.some((s) => s.image || s.pending)) &&
          !confirm("重新拆分会刷新分镜和选图，已保存的文件不受影响。继续？")
        )
          return;
        manual = false;
        demo = false;
        autoSplit();
        break;
      case "set":
        if (arg === "mode") {
          if (extra === b.mode) return;
          if (paused())
            throw Error(
              "有待核对的请求，请先检查用量，选用本地图片或确认重试后再切换。",
            );
          if (
            (manual || (!demo && b.shots.some((s) => s.image || s.pending))) &&
            !confirm(
              "切换模式会按原文重做分镜并取消手动选图。已保存的图片仍可选用。继续？",
            )
          )
            return;
          b.mode = extra;
          if (!demo || manual) {
            demo = false;
            manual = false;
            autoSplit();
          } else if (extra === "提炼情节") {
            const text = extractStory(b.script, b.limit);
            if (text !== b.script) {
              autoSplit();
              demo = false;
            }
          }
          mark();
          showBoard();
          return;
        }
        b[arg] = cmd.slice(name.length + arg.length + 2);
        mark();
        showBoard();
        return;
      case "replace":
        await replace(i);
        return;
      case "import":
        $("#importStill").click();
        return;
      case "choose":
        choose(arg);
        return;
      case "empty":
        b.shots[i].image = "";
        demo = false;
        break;
      case "clearArt":
        if (!b.shots.some((s) => s.image)) return toast("当前没有已选图片");
        if (
          !confirm(
            "将所有镜头改为待生成。原文件保留，点击「生图并成片」前不调用方舟。",
          )
        )
          return;
        for (const s of b.shots) s.image = "";
        demo = false;
        break;
      case "retry":
        if (
          !confirm(
            "请先核对方舟控制台用量。若上次任务已经扣量，重新提交可能再次消耗额度。允许下一次成片时重试？",
          )
        )
          return;
        b.shots[i].pending = "";
        b.shots[i].issue = "";
        lastProblem = "";
        message();
        break;
      case "add":
        if (b.shots.length >= b.limit)
          throw Error("已达到镜头上限，可在文案下方调整");
        manual = true;
        b.shots.push({ line: "", visual: "", image: "" });
        break;
      case "del":
        if (!confirm("移除当前镜头？原图文件会保留。")) return;
        manual = true;
        b.shots.splice(i, 1);
        break;
      case "up":
      case "down": {
        const j = i + (name === "up" ? -1 : 1);
        manual = true;
        [b.shots[i], b.shots[j]] = [b.shots[j], b.shots[i]];
        break;
      }
      default:
        return;
    }
    mark();
    sceneList();
    if (name === "add")
      $("#shots").lastElementChild.scrollIntoView({ block: "nearest" });
  }
  const action = (e) => {
    const el = e.target.closest("[data-do]");
    if (el) click(el.dataset.do).catch(fail);
  };
  root.addEventListener("click", action);
  dialog.addEventListener("click", action);
  window.addEventListener("beforeunload", (e) => {
    if (busy || dirty || writing) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  return {
    async init() {
      const { items } = await board({ op: "list" });
      if (items.length) {
        b = upgrade(items[0]);
        demo = false;
        manual = true;
      }
      showBoard();
    },
    load,
    flush,
    updateCost,
    stopSound,
    start: run,
    running: () => busy,
    refresh() {
      if (screen === "shots") {
        sceneList();
        saved();
      }
    },
  };
}
