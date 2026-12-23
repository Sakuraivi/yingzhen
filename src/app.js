import { musicOptions } from "./music.js";
import { mountMusicLibrary, cueTime } from "./musiclibrary.js";
import {
  createIcons,
  Mic,
  RotateCcw,
  ImagePlus,
  FileText,
  Plus,
  AudioLines,
  Save,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Clapperboard,
  Check,
  FolderOpen,
  Settings2,
  CircleHelp,
  RefreshCw,
  PanelTop,
  Music2,
  Subtitles,
  MonitorPlay,
  KeyRound,
  Folder,
  Power,
  Lock,
  Image as Picture,
  Video,
  Film,
  ChevronLeft,
  ChevronRight,
  ArrowUpLeft,
  PlusCircle,
  Layers,
  Trash2,
  Play,
  Pause,
  Download,
  BookOpen,
  Sparkles,
  Copy,
  X,
  ShieldCheck,
  Clock3,
} from "lucide";
import { canvas, renderer, fps, dims } from "./story.js";
import { mountEditor } from "./editor.js";
import { encode, soundtrack, preflight } from "./movie.js";
const icons = {
  Mic,
  RotateCcw,
  ImagePlus,
  FileText,
  Plus,
  AudioLines,
  Save,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Clapperboard,
  Check,
  FolderOpen,
  Settings2,
  CircleHelp,
  RefreshCw,
  PanelTop,
  Music2,
  Subtitles,
  MonitorPlay,
  KeyRound,
  Folder,
  Power,
  Lock,
  Image: Picture,
  Video,
  Film,
  ChevronLeft,
  ChevronRight,
  ArrowUpLeft,
  PlusCircle,
  Layers,
  Trash2,
  Play,
  Pause,
  Download,
  BookOpen,
  Sparkles,
  Copy,
  X,
  ShieldCheck,
  Clock3,
};
const refresh = () => createIcons({ icons });
const $ = (s) => document.querySelector(s);
const html = (s, v) => {
  $(s).innerHTML = v;
};
const icon = (n) => '<i data-lucide="' + n + '"></i>';
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (x) => "&#" + x.charCodeAt(0) + ";");
const btn = (act, title, cl = "", note = "") =>
  `<button class="${cl}" data-action="${act}" title="${esc(note)}">${title}</button>`;
const flex = '<div class="flex"></div>';
const row = (...s) => '<div class="row">' + s.join("") + "</div>";
const label = (s) => "<label>" + s + "</label>";
const link = (a, t) => btn(a, t, "link");
const small = (s) => "<small>" + esc(s) + "</small>";
const title = (s) => "<h2>" + esc(s) + "</h2>";
const dialog = $("#dialog");
const musicLibrary = mountMusicLibrary({ api, icon, esc, refresh });
function selectSlideMusic(initial) {
  endPlay();
  resetPlay();
  $("#preview video")?.pause();
  musicLibrary(
    d,
    "海岸微光",
    (name, entry, start) => {
      d.music = name;
      if (entry) {
        track = entry.buffer;
        trackName = entry.name;
        d.musicId = entry.id;
        d.musicStart = start;
      }
      local = !!d.refs.length;
      focus = "";
      render();
    },
    initial,
  );
}
const session = location.hash.slice(1) || sessionStorage.getItem("session");
if (session) sessionStorage.setItem("session", session);
history.replaceState(null, "", location.pathname);
const consoleLink =
  "https://ark.volcengine.com/region:cn-beijing/openManagement?LLM=%7B%7D&OpenModelVisible=false&advancedActiveKey=agentPlan";
const guide =
  "https://docs.volcengine.com/docs/ark/agent-plan-personal-plan-overview?lang=zh";
const names = ["落日灯塔", "晴海白帆", "月下木屋"];
const prompts = [
  "日落时分，远山层叠，红白灯塔立在松林旁。金色日轮映在紫色海面上，白帆掠过波光，几只飞鸟穿过晚霞。复古旅行海报，细腻纸张颗粒。",
  "晴朗的海湾，蓝绿色海面上飘着白帆，湖水倒映远山和浅金色的天空，松林从画面两侧伸入。清透的夏日旅行插画，平涂色块。",
  "夜幕下的湖边小屋亮着暖黄灯光，紫色远山上方挂着弯月，松树和白色小帆船倒映在湖面上。靛蓝色调，安静的丝网版画。",
];
const modes = { photo: "图片生成", slide: "图片成片", movie: "AI 视频" };
let editor;
function showView(v) {
  const script = v === "script";
  if (busy || editor?.running()) return;
  sessionStorage.setItem("studio-view", v);
  endPlay();
  $("main").hidden = script;
  $("#editor").hidden = !script;
  document
    .querySelectorAll("[data-view]")
    .forEach((x) => x.classList.toggle("on", x.dataset.view === v));
  if (script) {
    $("#preview video")?.pause();
    editor.refresh();
  } else {
    editor.stopSound();
    render();
  }
}

const photoModels = [
  "doubao-seedream-5.0-flash",
  "doubao-seedream-5.5",
  "doubao-seedream-5.0-pro",
];
const videoModels = [
  "doubao-seedance-2.5-flash",
  "doubao-seedance-2.5",
  "doubao-seedance-2.0",
  "doubao-seedance-2.0-fast",
  "doubao-seedance-2.0-mini",
];
const nice = (s) =>
  s
    .replace("doubao-", "")
    .replaceAll("-", " ")
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
const defaults = {
  ratio: "16:9",
  refs: [],
  prompt: "",
  watermark: true,
  audio: true,
  seconds: 5,
};
const drafts = {
  photo: { ...defaults, refs: [], quality: "2K", model: photoModels[0] },
  movie: { ...defaults, refs: [], quality: "720p", model: videoModels[0] },
  slide: {
    ratio: "9:16",
    refs: [],
    seconds: 3,
    quality: "1080p",
    look: "原色",
    motion: "交替",
    title: "",
    keep: true,
    fade: true,
    music: "无配乐",
    volume: 65,
    batch: false,
  },
};
const ratios = ["16:9", "9:16", "1:1", "4:3", "3:4"];
let mode = "photo",
  d = drafts.photo,
  state = { tier: "Medium", jobs: [] },
  focus = "",
  sample = 0,
  local = false,
  busy = false,
  stop = false,
  track = null,
  trackName = "",
  audioContext,
  sound,
  anim,
  toastTimer,
  watch = "";
const unlocked = () => ["Large", "Max"].includes(state.tier);
const locked = () => mode === "movie" && !unlocked();
const limit = () => ({ photo: 10, slide: 20, movie: 2 })[mode];
const url = (j) => "/media/" + j.id + "?t=" + state.media;
const selected = () => state.jobs.find((j) => j.id === focus);
const toast = (s) => {
  const t = $("#toast");
  t.textContent = s;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 4200);
};
async function api(path, data = {}, signal) {
  const raw = data instanceof Blob || data instanceof FormData;
  const res = await fetch("/api/" + path, {
    method: "POST",
    signal,
    headers: {
      "X-Studio": session,
      ...(data instanceof FormData
        ? {}
        : { "Content-Type": raw ? data.type : "application/json" }),
    },
    body: raw ? data : JSON.stringify(data),
  });
  if (res.status === 403) throw Error("会话失效，请从应用重新打开");
  if (path === "music-read" && res.ok) return res.arrayBuffer();
  const json = await res.json();
  if (!res.ok) throw Error(json.error);
  return json;
}
function choice(k, text, items) {
  return (
    "<div>" +
    label(text) +
    '<div class="choices">' +
    items
      .map((v) => {
        const [w, h] = v.split(":").map(Number),
          a = 19 / Math.max(w, h);
        const shape =
          k === "ratio"
            ? `<span><i style="width:${a * w}px;height:${a * h}px"></i></span>`
            : "";
        return btn("set:" + k + ":" + v, shape + v, d[k] === v ? "on" : "");
      })
      .join("") +
    "</div></div>"
  );
}
function select(k, items, val = d[k]) {
  return `<select class="${k}" id="${k}" data-field="${k}">${items.map((x) => `<option value="${x}" ${val === x ? "selected" : ""}>${nice(x)}</option>`).join("")}</select>`;
}
const toggle = (k, s) =>
  `<label class="toggle"><input type="checkbox" data-field="${k}" ${d[k] ? "checked" : ""}>${s}</label>`;
function settings() {
  dialog.className = "";
  dialog.innerHTML =
    row(
      title("火山方舟订阅设置"),
      flex,
      btn("close", icon("x"), "icon ghost"),
    ) +
    row(
      label("Agent Plan 专属 Key"),
      flex,
      `<a href="${consoleLink}" target="_blank" rel="noreferrer">去控制台获取 ↗</a>`,
    ) +
    `<input id="secret" type="password" spellcheck="false" autocomplete="off" placeholder="${state.configured ? "已配置，留空保留原密钥" : "粘贴订阅页的专属 Key"}">
 <label class="toggle"><input type="checkbox" id="remember" ${state.remember ? "checked" : ""}>存入这台电脑的系统凭据库</label>
 <p>默认仅本次启动有效。保存设置不会调用模型或校验额度。</p>` +
    row(
      label("当前套餐"),
      flex,
      select("tier", ["Small", "Medium", "Large", "Max"], state.tier),
    ) +
    '<p>这里只调整工具界面，不会更改订阅。AI 视频需要 Large 或 Max 权限。</p><div class="note">' +
    row(icon("shield-check"), "固定使用订阅接口") +
    'https://ark.cn-beijing.volces.com/api/plan/v3<br>文案成片只为缺图请求方舟。配乐、字幕和视频导出均在本机完成。</div><p id="issue"></p>' +
    row(
      state.configured || state.remember ? link("clearKey", "清除密钥") : "",
      flex,
      btn("close", "取消"),
      btn("saveKey", "保存设置", "primary"),
    );
  dialog.showModal();
  refresh();
}
function images() {
  const r = d.refs;
  const names =
    mode === "photo" ? "参考图" : mode === "slide" ? "图片顺序" : "首帧与尾帧";
  return (
    "<div>" +
    row(
      label(names),
      mode === "slide" ? "" : small("可选"),
      flex,
      r.length ? link("clear", "清空") : "",
      small(r.length + " / " + limit()),
    ) +
    (r.length
      ? '<div class="thumbs">' +
        r
          .map(
            (p, i) =>
              `<div class="thumb"><img src="${esc(p.src)}" alt="图${i + 1}">${mode === "slide" ? btn("replace:" + i, "替换", "swap", "替换此镜头") : ""}${btn("remove:" + i, "×", "x", "移除")}<div class="actions">${i ? btn("left:" + i, "‹", "", "前移") : ""}<span>${mode === "movie" ? (i ? "尾帧" : "首帧") : i + 1}</span>${i + 1 < r.length ? btn("right:" + i, "›", "", "后移") : ""}</div></div>`,
          )
          .join("") +
        "</div>"
      : "") +
    (r.length < limit()
      ? `<button id="drop" data-action="pick">${icon("plus-circle")}${r.length ? "继续添加图片" : "点击或拖入图片"}</button>`
      : "") +
    "</div>"
  );
}
function fields() {
  html(
    "#modes",
    Object.entries(modes)
      .map(([k, v]) =>
        btn(
          "mode:" + k,
          icon(
            k === "photo"
              ? "image"
              : k === "slide"
                ? "film"
                : unlocked()
                  ? "video"
                  : "lock",
          ) + v,
          mode === k ? "on" : "",
        ),
      )
      .join(""),
  );
  const slide = mode === "slide",
    video = mode === "movie";
  let el = "";
  if (locked()) {
    el = `<div class="notice">${icon("lock")}${title(state.tier + " 暂不支持 AI 视频")}<p>Seedance 文生视频和图生视频需要 Large 或 Max 套餐。已有权限时，请在密钥设置中更新套餐。</p>${btn("key", "打开密钥设置")}<hr><h3>用现有图片做短片</h3><p>在电脑上为照片添加运镜、转场和音乐，无需调用模型。</p>${btn("mode:slide", "切换到图片成片", "primary")}</div>`;
  } else {
    if (slide) {
      el =
        row(
          "<h3>本地短片</h3>",
          flex,
          link("browse", "从作品选"),
          link("samples", "加入示例图"),
        ) +
        images() +
        choice("look", "画面风格", ["原色", "电影", "画册"]) +
        `<div class="help">${{ 原色: "保留原图色彩，片名出现在第一张图的左下角。", 电影: "宽银幕遮幅、柔和暗角和居中片名。", 画册: "暖白留边，片名和页码跟随画面。" }[d.look]}<input type="text" data-field="title" id="caption" maxlength="32" value="${esc(d.title)}" placeholder="片名（可选）"></div>` +
        row(toggle("keep", "保留完整画面"), toggle("fade", "淡化转场"));
    } else {
      el =
        row(label("模型"), select("model", video ? videoModels : photoModels)) +
        "<div>" +
        row(
          label("提示词"),
          flex,
          link("erase", "清空"),
          link("example", icon("sparkles") + "用示例"),
        ) +
        `<textarea data-field="prompt" maxlength="3000" placeholder="${video ? "描述动作、镜头运动和声音…" : "描述画面的主体、环境、光线和风格…"}">${esc(d.prompt)}</textarea></div>` +
        images();
    }
    const options = slide
      ? ["720p", "1080p", "1440p", "4K"]
      : video
        ? ["doubao-seedance-2.5", "doubao-seedance-2.0"].includes(d.model)
          ? ["480p", "720p", "1080p"]
          : ["480p", "720p"]
        : ["1K", "1.5K", "2K"];
    if (!options.includes(d.quality)) d.quality = options[0];
    el +=
      (video && d.refs.length
        ? '<div class="help">视频比例跟随首帧</div>'
        : choice("ratio", slide ? "预览比例" : "画面比例", ratios)) +
      choice("quality", "分辨率", options);
    if (slide)
      el +=
        '<div class="help">' +
        dims(d).join(" × ") +
        " 像素 · 24 fps。4K 导出不会补出原图缺失的细节。</div>";
    if (slide || video) {
      const min = slide ? 1 : 4,
        max = slide ? 10 : d.model.includes("2.5") ? 30 : 15;
      d.seconds = Math.min(max, d.seconds);
      el += row(
        label(slide ? "每张时长" : "视频时长"),
        flex,
        `<input data-field="seconds" type="range" min="${min}" max="${max}" value="${d.seconds}"><span id="duration">${d.seconds} 秒</span>`,
      );
    }
    if (slide) {
      el +=
        choice("motion", "镜头运动", ["交替", "推进", "拉远", "固定"]) +
        row(
          label("配乐"),
          flex,
          link("musicLibrary", icon("music-2") + "配乐库"),
          select("music", musicOptions),
        ) +
        (d.music === "我的音乐"
          ? row(
              link("music", track ? "更换音频" : "选择音频"),
              small(
                track
                  ? trackName.slice(0, 14) + " · " + cueTime(d.musicStart)
                  : "",
              ),
            )
          : "") +
        (d.music !== "无配乐"
          ? row(
              label("音量"),
              flex,
              `<input type="range" min="0" max="100" value="${d.volume}" data-field="volume"><span id="vol">${d.volume}%</span>`,
            )
          : "") +
        '<div class="note">' +
        toggle("batch", "同时导出竖屏、横屏和方形") +
        "<p>使用同一组图片制作 9:16、16:9 和 1:1 三个 MP4。</p></div>";
    } else
      el +=
        row(
          toggle("watermark", video ? "方舟视频水印" : "右下角「AI 生成」水印"),
          flex,
          video ? toggle("audio", "生成声音") : small("单张 PNG"),
        ) +
        (video
          ? ""
          : '<div class="help">方舟生成新图时生效，关闭不影响已有图片。映帧导出时不加软件标志。</div>');
  }
  html("#fields", el);
  const drop = $("#drop");
  if (drop) {
    drop.ondragover = (e) => {
      e.preventDefault();
      drop.classList.add("over");
    };
    drop.ondragleave = () => drop.classList.remove("over");
    drop.ondrop = (e) => {
      e.preventDefault();
      replaceAt = -1;
      addFiles([...e.dataTransfer.files]).catch(fail);
    };
  }
}
function chrome() {
  $("#plan").textContent = "Agent Plan  ·  " + state.tier;
  html(
    "#key",
    icon("key-round") +
      (state.configured ? "密钥设置" : "配置密钥") +
      '<span class="dot ' +
      (state.configured ? "yes" : "") +
      '"></span>',
  );
  $("#go").disabled = busy || state.busy;
  $("#fields").inert = busy;
  $("#modes").inert = busy;
  $("#key").disabled = $("#plan").disabled = busy || !!editor?.running();
  const slide = mode === "slide";
  html(
    "#go",
    busy || state.busy
      ? "任务进行中"
      : locked()
        ? icon("book-open") + "查看套餐说明"
        : slide
          ? icon("film") + (d.batch ? "导出 3 个版本" : "导出 MP4")
          : !state.configured
            ? icon("key-round") + "配置订阅密钥"
            : icon("sparkles") + (mode === "photo" ? "生成图片" : "生成视频"),
  );
  $("#sub").textContent = locked()
    ? "当前套餐不包含 Seedance"
    : slide
      ? "每版 " + d.seconds * d.refs.length + " 秒  ·  本机处理  ·  不消耗额度"
      : mode === "photo"
        ? "1 张 PNG   ·   使用订阅额度"
        : "按视频规格抵扣订阅额度";
}
function card(j) {
  const media =
    j.status === "done"
      ? j.kind === "photo"
        ? `<img loading="lazy" src="${url(j)}">`
        : `<video muted preload="metadata" src="${url(j)}#t=0.1"></video>` +
          icon("play")
      : icon("clock-3");
  return btn(
    "show:" + j.id,
    media,
    "card " + (j.id === focus ? "on" : ""),
    j.prompt,
  );
}
function recent() {
  html("#all", state.jobs.length ? "全部记录 ›" : "");
  html(
    "#list",
    state.jobs.length
      ? state.jobs.slice(0, 12).map(card).join("")
      : '<div class="empty">' +
          icon("layers") +
          "生成的图片和视频会出现在这里</div>",
  );
}
function library() {
  dialog.className = "wide";
  dialog.innerHTML =
    row(title("创作记录"), flex, btn("close", "完成")) +
    '<input id="filter" type="text" placeholder="搜索提示词或模型"><div class="records"></div>';
  const show = () => {
    const f = $("#filter").value.toLowerCase();
    html(
      ".records",
      state.jobs
        .filter((j) => (j.prompt + nice(j.model)).toLowerCase().includes(f))
        .map((j) =>
          row(
            card(j),
            '<div class="desc">' +
              small(
                (j.kind === "script" ? "文案成片" : modes[j.kind]) +
                  " · " +
                  j.ratio +
                  " · " +
                  new Date(j.date).toLocaleString(),
              ) +
              "<br>" +
              esc(j.prompt) +
              "</div>",
            btn("forget:" + j.id, icon("trash-2"), "icon", "移除记录"),
          ),
        )
        .join("") || small("暂无匹配记录"),
    );
    refresh();
  };
  show();
  $("#filter").oninput = show;
  dialog.showModal();
}
function endPlay() {
  if (anim) cancelAnimationFrame(anim);
  if (sound) {
    try {
      sound.stop();
    } catch {}
    sound = null;
  }
  anim = null;
}
let frameDraw,
  replaceAt = -1;
function stage() {
  endPlay();
  html("#tools", "");
  const j = selected();
  if (local && d.refs.length && mode === "slide") {
    html(
      "#top",
      title("成片预览") +
        flex +
        small(
          d.look +
            "  ·  " +
            d.ratio +
            "  ·  " +
            d.seconds * d.refs.length +
            " 秒",
        ) +
        btn("art", "看示例"),
    );
    html("#preview", "<canvas></canvas>");
    const el = $("#preview canvas"),
      [w, h] = dims({ ...d, quality: "720p" });
    el.width = w;
    el.height = h;
    frameDraw = renderer(
      el,
      d.refs.map((x) => x.pic),
      d,
    );
    frameDraw(0);
    html(
      "#tools",
      row(
        btn("play", icon("play") + "播放预览"),
        '<input id="seek" class="flex" type="range" min="0" max="' +
          (d.seconds * d.refs.length * fps - 1) +
          '" value="0">',
        '<span id="elapsed">0.0 秒</span>',
        btn(
          "batch",
          d.batch ? "✓ 三版同出" : "横竖方三版",
          d.batch ? "primary" : "",
          "9:16、16:9 和 1:1",
        ),
      ),
    );
    $("#seek").oninput = () => {
      endPlay();
      seek(Number($("#seek").value));
      resetPlay();
    };
  } else if (!j) {
    html(
      "#top",
      title("灵感示例") +
        flex +
        btn("prev", icon("chevron-left"), "icon", "上一张") +
        btn("next", icon("chevron-right"), "icon", "下一张"),
    );
    html(
      "#preview",
      `<img class="art" alt="${names[sample]}" src="scene${sample}.jpg"><div class="art-label">内置插画　/　0${sample + 1}</div><div class="copy"><h1>${names[sample]}</h1><p>${prompts[sample]}</p>` +
        row(
          btn(
            "example",
            icon("arrow-up-left") +
              (mode === "slide"
                ? "加入短片"
                : locked()
                  ? "用于生图"
                  : "使用提示词"),
            "primary",
          ),
          flex,
          ...[0, 1, 2].map(
            (i) =>
              '<span class="pip ' + (i === sample ? "on" : "") + '"></span>',
          ),
        ) +
        "</div>",
    );
  } else {
    html(
      "#top",
      title("作品预览") +
        flex +
        small(nice(j.model) + "  ·  " + j.quality + "  ·  " + j.ratio) +
        btn("art", "看示例"),
    );
    let actions = [];
    if (j.kind !== "slide" && j.kind !== "script" && j.model !== "本地导入")
      actions.push(btn("reuse", "复用参数"));
    if (j.status === "done") {
      const img = j.kind === "photo";
      html(
        "#preview",
        img
          ? `<img src="${url(j)}">`
          : `<video src="${url(j)}" controls playsinline></video>`,
      );
      const media = $("#preview img,#preview video");
      media.onerror = () =>
        html("#preview", small("文件已移动或无法预览，请检查作品目录"));
      if (img) {
        actions.push(
          btn("reference", "作参考图"),
          btn("include", "加入短片", "primary"),
        );
        if (unlocked()) actions.push(btn("first", "作首帧"));
      }
      if (j.kind === "script") {
        actions.push(btn("board:" + j.boardId, "查看分镜", "primary"));
        if (j.hasSRT)
          actions.push(
            '<a href="' +
              url(j) +
              '&sub=1" download="映帧-' +
              j.id +
              '.srt">下载字幕</a>',
          );
      }
      if (j.story) {
        actions.push(btn("manifest", "分镜清单"));
        if (j.story.shots.every(resolveShot))
          actions.push(btn("restore", "恢复分镜", "primary"));
        else if (drafts.slide.refs.length)
          actions.push(btn("mode:slide", "继续编辑"));
      }
      actions.push(
        flex,
        `<a href="${url(j)}" download="映帧-${j.id}.${img ? "png" : "mp4"}">${icon("download")} 另存为</a>`,
      );
    } else {
      const waiting = j.status === "waiting";
      const action = j.remote
        ? watch === j.id
          ? btn("pause", "暂停查询")
          : btn("resume", "继续查询", "primary")
        : "";
      html(
        "#preview",
        '<div class="center">' +
          icon("clock-3") +
          "<p>" +
          esc(
            j.error ||
              (waiting
                ? "视频已提交，暂停查询不会取消云端任务。"
                : "正在处理…"),
          ) +
          "</p>" +
          action +
          "</div>",
      );
    }
    html("#tools", "<p>" + esc(j.prompt) + "</p>" + row(...actions));
  }
}
function seek(n) {
  frameDraw(n);
  $("#seek").value = n;
  $("#elapsed").textContent = (n / fps).toFixed(1) + " 秒";
}
function resetPlay() {
  if ($("[data-action=play]")) {
    $("[data-action=play]").innerHTML = icon("play") + "播放预览";
    refresh();
  }
}
async function play() {
  if (anim) {
    endPlay();
    resetPlay();
    return;
  }
  const el = $("#seek");
  let first = Number(el.value);
  if (first >= Number(el.max)) first = 0;
  const secs = d.refs.length * d.seconds;
  if (d.music !== "无配乐") {
    audioContext ??= new AudioContext();
    await audioContext.resume();
    const buffer = soundtrack(secs, d.music, track, d.volume, d.musicStart);
    sound = audioContext.createBufferSource();
    sound.buffer = buffer;
    sound.connect(audioContext.destination);
    sound.start(0, first / fps);
  }
  const start = performance.now();
  $("[data-action=play]").innerHTML = icon("pause") + "暂停预览";
  refresh();
  let last = -1;
  const run = (t) => {
    const n = Math.min(
      Number(el.max),
      first + Math.max(0, Math.floor(((t - start) * fps) / 1000)),
    );
    if (n !== last) seek(n);
    last = n;
    if (n >= Number(el.max)) {
      endPlay();
      resetPlay();
      return;
    }
    anim = requestAnimationFrame(run);
  };
  anim = requestAnimationFrame(run);
}
function render() {
  fields();
  chrome();
  stage();
  recent();
  refresh();
}
function switchTo(k) {
  replaceAt = -1;
  mode = k;
  d = drafts[k];
  local = k === "slide" && d.refs.length > 0;
  if (local) focus = "";
  render();
  $("#fields").scrollTop = 0;
}
function fail(e) {
  toast(e.message || String(e));
}
async function addFiles(files) {
  const current = d,
    slot = replaceAt,
    max = slot >= 0 ? current.refs.length + 1 : limit(),
    kind = mode;
  replaceAt = -1;
  if (files.length + current.refs.length > max)
    toast("最多添加 " + max + " 张图片");
  for (const file of files.slice(0, max - current.refs.length)) {
    const isFile = file instanceof File;
    if (
      isFile &&
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    )
      throw Error("请选择 PNG、JPEG 或 WebP 图片");
    const src = isFile ? URL.createObjectURL(file) : file;
    const pic = new Image();
    pic.src = src;
    try {
      await pic.decode();
    } catch {
      throw Error("图片无法读取，请检查文件");
    }
    if (!pic.width || pic.width * pic.height > 50000000)
      throw Error("单张图片请控制在 5000 万像素以内");
    if (slot >= 0 && current.refs[slot]) {
      release(current.refs[slot]);
      current.refs[slot] = { pic, src };
    } else current.refs.push({ pic, src });
  }
  if (d === current) {
    if (kind === "slide" && d.refs.length) {
      focus = "";
      local = true;
    }
    render();
  }
}
function release(p) {
  if (p.src.startsWith("blob:")) URL.revokeObjectURL(p.src);
}
function encodePhoto({ pic }) {
  const f = Math.min(1, 3072 / Math.max(pic.width, pic.height)),
    el = canvas(
      Math.max(1, Math.round(pic.width * f)),
      Math.max(1, Math.round(pic.height * f)),
    );
  el.getContext("2d").drawImage(pic, 0, 0, el.width, el.height);
  const str = el.toDataURL("image/png");
  return str.length > 9e6 ? el.toDataURL("image/jpeg", 0.92) : str;
}
function loading(msg, cancel = false) {
  endPlay();
  html("#tools", "");
  html("#top", title(msg));
  html(
    "#preview",
    '<div class="center"><progress max="100"></progress><p id="status">' +
      esc(msg) +
      "</p>" +
      (cancel ? btn("cancel", "停止导出") : "") +
      "</div>",
  );
}
async function exportLocal() {
  if (!d.refs.length) throw Error("请先加入图片或使用示例图");
  if (d.music === "我的音乐" && !track) throw Error("请选择一段配乐");
  const list = d.batch ? ["9:16", "16:9", "1:1"] : [d.ratio];
  const pics = d.refs.map((p) => p.pic);
  for (const ratio of list)
    await preflight({ ...d, ratio }, pics.length * d.seconds);
  for (const [i, ratio] of list.entries()) {
    loading("正在本机导出 · " + ratio, true);
    const blob = await encode(
      { ...d, ratio },
      pics,
      track,
      (p) => {
        $("progress").value = Math.round(p * 100);
        $("#status").textContent =
          "第 " +
          (i + 1) +
          " / " +
          list.length +
          " 版　" +
          ratio +
          "　" +
          Math.round(p * 100) +
          "%";
      },
      () => stop,
    );
    if (stop) throw Error("已停止本地导出");
    let text =
      (d.title.trim() || d.look + "短片") +
      " · " +
      pics.length +
      " 张 · " +
      d.seconds * pics.length +
      " 秒 · " +
      ratio;
    state = await api(
      "export?" +
        new URLSearchParams({
          title: text,
          ratio,
          q: d.quality,
          story: JSON.stringify(recipe()),
        }),
      blob,
    );
    if (state.jobs[0].error) throw Error(state.jobs[0].error);
    if (stop) break;
  }
  toast("已保存到作品目录");
}
async function generate() {
  if (locked()) {
    window.open(guide, "_blank", "noopener,noreferrer");
    return;
  }
  if (mode !== "slide" && !state.configured) {
    settings();
    return;
  }
  if (mode !== "slide" && !d.prompt.trim()) {
    toast("请先填写提示词或使用示例");
    return;
  }
  if (
    mode === "movie" &&
    !confirm(
      "将提交 " +
        d.seconds +
        " 秒 " +
        d.quality +
        " 视频并消耗订阅额度。确认生成？",
    )
  )
    return;
  stop = false;
  busy = true;
  watch = "";
  chrome();
  try {
    if (mode === "slide") {
      await exportLocal();
    } else {
      const body = { ...d, kind: mode, refs: d.refs.map(encodePhoto) };
      if (body.refs.join("").length > 46e6)
        throw Error("参考图总量较大，请减少图片或降低尺寸");
      loading(mode === "photo" ? "正在生成图片" : "正在提交视频");
      state = await api("create", body);
    }
    focus = state.jobs[0]?.id || "";
    local = false;
    if (selected()?.status === "waiting") {
      watch = focus;
      setTimeout(poll, 4000);
    }
  } finally {
    busy = false;
    render();
  }
}
function recipe() {
  const { title, seconds, motion, look, keep, fade, music, volume, refs } = d;
  return {
    title,
    seconds,
    motion,
    look,
    keep,
    fade,
    music,
    volume,
    shots: refs.map((p) =>
      p.src.startsWith("/media/")
        ? p.src.slice(7).split("?")[0]
        : p.src.startsWith("scene")
          ? "sample" + p.src[5]
          : "external",
    ),
  };
}
function resolveShot(id) {
  if (/^sample[012]$/.test(id)) return "scene" + id[6] + ".jpg";
  const item = state.jobs.find(
    (j) => j.id === id && j.kind === "photo" && j.status === "done",
  );
  return item ? url(item) : "";
}
function manifest(j) {
  const data = j.story;
  const shots = data.shots.map((id, i) => {
    const item = state.jobs.find((k) => k.id === id);
    const sample = /^sample[012]$/.test(id);
    const details = item
      ? "映帧-" +
        id +
        ".png  ·  " +
        nice(item.model) +
        "  ·  " +
        item.ratio +
        "  ·  " +
        item.quality +
        "\n" +
        item.prompt
      : sample
        ? "内置插画 · " + names[id[6]] + "\n" + prompts[id[6]]
        : id === "external"
          ? "本机导入图片"
          : "原图记录已移除";
    return (
      "镜头 " +
      (i + 1) +
      "   " +
      i * data.seconds +
      "–" +
      (i + 1) * data.seconds +
      " 秒\n" +
      details
    );
  });
  const text = [
    j.prompt,
    data.look +
      "  ·  " +
      data.motion +
      "  ·  " +
      (data.keep ? "保留原图" : "居中裁剪") +
      "  ·  " +
      data.music,
    ...shots,
  ].join("\n\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = "分镜-" + j.id + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
async function restore(j) {
  const { shots, ...opts } = j.story;
  const urls = shots.map(resolveShot);
  if (urls.some((x) => !x))
    throw Error("短片含本地导入图或已移除的作品，请下载分镜清单后手动补图");
  const refs = await Promise.all(
    urls.map(async (src) => {
      const pic = new Image();
      pic.src = src;
      await pic.decode();
      return { pic, src };
    }),
  );
  drafts.slide.refs.forEach(release);
  Object.assign(drafts.slide, opts, {
    refs,
    ratio: j.ratio,
    quality: j.quality,
    batch: false,
  });
  if (opts.music === "我的音乐") {
    track = null;
    trackName = "";
    drafts.slide.musicId = "";
    drafts.slide.musicStart = 0;
    toast("请从配乐库重新选择本地配乐");
  }
  switchTo("slide");
}
let polling = false;
async function poll() {
  const id = watch;
  if (!id || polling) return;
  if (busy) {
    setTimeout(poll, 2000);
    return;
  }
  polling = true;
  try {
    state = await api("poll", { id });
    const j = state.jobs.find((j) => j.id === id);
    if (j?.status !== "waiting") watch = "";
    if (focus === id) stage();
    recent();
    chrome();
    refresh();
  } catch (e) {
    watch = "";
    fail(e);
    stage();
    refresh();
  } finally {
    polling = false;
    if (watch) setTimeout(poll, 8000);
  }
}
async function action(a) {
  const [cmd, k, ...args] = a.split(":"),
    i = Number(k);
  if (editor?.running() && cmd !== "folder")
    return toast("请先等待成片完成或停止");
  if (cmd === "cancel") {
    stop = true;
    return;
  }
  if (cmd === "folder") {
    await api("folder");
    return;
  }
  if (busy) return toast("任务完成后即可切换");
  switch (cmd) {
    case "board":
      await editor.load(k);
      showView("script");
      return;
    case "mode":
      switchTo(k);
      return;
    case "key":
      await editor.flush();
      settings();
      return;
    case "exit":
      if (confirm("退出本机服务？已保存的作品会保留。")) {
        await editor.flush();
        await api("exit");
        document.body.innerHTML =
          '<p style="padding:36px">映帧已退出，可以关闭此页。</p>';
      }
      return;
    case "close":
      replaceAt = -1;
      dialog.close();
      return;
    case "saveKey":
    case "clearKey":
      try {
        state = await api("settings", {
          key: $("#secret").value,
          tier: $("#tier").value,
          remember: $("#remember").checked,
          forget: cmd === "clearKey",
        });
        $("#secret").value = "";
        dialog.close();
        editor?.updateCost();
        toast(cmd === "clearKey" ? "密钥已清除" : "已保存设置，尚未调用模型");
      } catch (e) {
        $("#issue").textContent = e.message;
        return;
      }
      break;
    case "batch":
      d.batch = !d.batch;
      break;
    case "browse":
    case "replace": {
      replaceAt = cmd === "replace" ? i : -1;
      const photos = state.jobs.filter(
        (j) => j.kind === "photo" && j.status === "done",
      );
      dialog.className = "wide";
      dialog.innerHTML =
        row(
          title(replaceAt < 0 ? "添加镜头" : "替换第 " + (i + 1) + " 个镜头"),
          flex,
          btn("close", "完成"),
        ) +
        "<p>选择本机图片或已有的方舟作品。只改变当前短片，原图保留。</p>" +
        btn("browseFile", "从电脑选择") +
        '<div class="records">' +
        (photos
          .map((j) =>
            row(
              btn("choose:" + j.id, '<img src="' + url(j) + '">', "card"),
              '<div class="desc">' + esc(j.prompt) + "</div>",
              link("choose:" + j.id, "选择"),
            ),
          )
          .join("") || small("还没有已生成的图片")) +
        "</div>";
      dialog.showModal();
      return;
    }
    case "choose":
      dialog.close();
      await addFiles([url(state.jobs.find((j) => j.id === k))]);
      return;
    case "pick":
      replaceAt = -1;
      $("#files").multiple = true;
      $("#files").click();
      return;
    case "browseFile":
      dialog.close();
      $("#files").multiple = replaceAt < 0;
      $("#files").click();
      return;
    case "samples":
      replaceAt = -1;
      await addFiles([0, 1, 2].map((i) => "scene" + i + ".jpg"));
      return;
    case "example":
      replaceAt = -1;
      if (mode === "slide") {
        await addFiles(["scene" + sample + ".jpg"]);
        return;
      }
      if (locked()) switchTo("photo");
      d.prompt =
        prompts[sample] +
        (mode === "movie" ? " 镜头缓缓前移，微风吹过水面，帆船驶向远方。" : "");
      break;
    case "erase":
      d.prompt = "";
      break;
    case "clear":
      d.refs.forEach(release);
      d.refs = [];
      break;
    case "remove":
      release(d.refs.splice(i, 1)[0]);
      break;
    case "left":
    case "right": {
      const to = i + (cmd === "left" ? -1 : 1);
      [d.refs[i], d.refs[to]] = [d.refs[to], d.refs[i]];
      break;
    }
    case "set":
      d[k] = args.join(":");
      break;
    case "prev":
    case "next":
      sample = (sample + (cmd === "prev" ? 2 : 1)) % 3;
      break;
    case "art":
      local = false;
      focus = "";
      break;
    case "show":
      focus = k;
      local = false;
      dialog.close();
      break;
    case "go":
      if (!polling) await generate();
      else toast("正在查询视频，请稍后提交");
      return;
    case "manifest":
      manifest(selected());
      return;
    case "restore":
      await restore(selected());
      return;
    case "play":
      await play();
      return;
    case "resume":
      if (!state.configured) {
        settings();
        return;
      }
      watch = focus;
      await poll();
      return;
    case "pause":
      watch = "";
      break;
    case "history":
      library();
      return;
    case "forget":
      if (
        confirm("仅移除这条记录，保留作品文件。移除后将无法继续查询此任务。")
      ) {
        state = await api("forget", { id: k });
        dialog.close();
      }
      break;
    case "reuse": {
      const j = selected();
      switchTo(j.kind);
      for (const p of [
        "model",
        "ratio",
        "prompt",
        "quality",
        "seconds",
        "watermark",
        "audio",
      ])
        if (p in j) d[p] = j[p];
      d.refs.forEach(release);
      d.refs = [];
      toast("已复用参数，如需参考图请重新添加");
      break;
    }
    case "include":
    case "first":
    case "reference": {
      const file = url(selected());
      switchTo(
        cmd === "include" ? "slide" : cmd === "first" ? "movie" : "photo",
      );
      if (cmd === "first") {
        d.refs.forEach(release);
        d.refs = [];
      }
      await addFiles([file]);
      return;
    }
    case "musicLibrary":
      selectSlideMusic();
      return;
    case "music":
      selectSlideMusic("local");
      return;
  }
  if (
    mode === "slide" &&
    ["set", "remove", "clear", "left", "right"].includes(cmd)
  ) {
    local = !!d.refs.length;
    focus = "";
  }
  render();
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (el) action(el.dataset.action).catch(fail);
});
document.addEventListener("keydown", (e) => {
  if (
    (e.metaKey || e.ctrlKey) &&
    e.key === "Enter" &&
    !document.querySelector("dialog[open]")
  ) {
    e.preventDefault();
    if ($("#editor").hidden) action("go").catch(fail);
    else editor.start().catch(fail);
  }
});
$("#files").oncancel = () => {
  replaceAt = -1;
};
$("#files").onchange = (e) => {
  addFiles([...e.target.files]).catch(fail);
  e.target.value = "";
};
$("#fields").oninput = (e) => {
  const el = e.target,
    k = el.dataset.field;
  if (!k || busy) return;
  d[k] =
    el.type === "checkbox"
      ? el.checked
      : el.type === "range"
        ? Number(el.value)
        : el.value;
  if (k === "prompt") return;
  if (mode === "slide") {
    local = !!d.refs.length;
    focus = "";
  }
  if (k === "seconds" || k === "title" || k === "volume") {
    if (k === "seconds") $("#duration").textContent = d.seconds + " 秒";
    if (k === "volume") $("#vol").textContent = d.volume + "%";
    stage();
    chrome();
    refresh();
  } else {
    render();
    if (k === "music" && d.music === "我的音乐" && !track)
      selectSlideMusic("local");
  }
};
dialog.oncancel = () => {
  replaceAt = -1;
};
dialog.onclose = () => {
  dialog.innerHTML = "";
};
async function init() {
  state = await api("state");
  focus = state.jobs[0]?.id || "";
  render();
  editor = mountEditor({
    musicLibrary,
    api,
    toast,
    icon,
    refresh,
    esc,
    settings,
    getState: () => state,
    setState: (v) => {
      state = v;
      recent();
      chrome();
      refresh();
    },
    showView,
    folder: () => api("folder"),
    url,
    dialog,
    canRun: () => !busy && !polling && !watch,
  });
  document
    .querySelectorAll("[data-view]")
    .forEach((el) => (el.onclick = () => showView(el.dataset.view)));
  await editor.init();
  if (sessionStorage.getItem("studio-view") === "tools") showView("tools");
  setInterval(async () => {
    if (busy || polling || !document.querySelector("main")) return;
    try {
      const latest = await api("state");
      if (
        !editor?.running() &&
        (state.busy || latest.jobs.length !== state.jobs.length)
      ) {
        state = latest;
        recent();
        chrome();
        if (!local) stage();
        refresh();
      }
    } catch {
      toast("本机服务已退出，请重新打开映帧");
    }
  }, 30000);
}
init().catch(fail);
