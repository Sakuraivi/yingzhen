import { catalog } from "./music.js";
import { soundtrack } from "./movie.js";

export async function decodeMusic(data) {
  try {
    const ctx = new OfflineAudioContext(2, 1, 44100);
    const buffer = await ctx.decodeAudioData(data);
    if (!buffer.length) throw Error();
    return buffer;
  } catch {
    throw Error("本机无法解码这段音乐，请换一个 MP3 或 WAV 文件");
  }
}
export async function saveMusic(api, file) {
  if (!file.size || file.size >= 40e6)
    throw Error("请使用小于 40 MB 的有效音频");
  const buffer = await decodeMusic(await file.arrayBuffer());
  const query = new URLSearchParams({
    name: file.name,
    duration: buffer.duration.toFixed(3),
  });
  const entry = await api("music?" + query, file);
  return { ...entry, buffer };
}
export function cueTime(seconds) {
  const n = Math.round((seconds || 0) * 10);
  return (
    Math.floor(n / 600) +
    ":" +
    String(Math.floor(n / 10) % 60).padStart(2, "0") +
    "." +
    (n % 10)
  );
}

const tabs = { built: "内置配乐", local: "我的曲库", sources: "找音乐" };
const moods = ["全部", ...new Set(catalog.map((t) => t.mood))];
const link = (url, title) =>
  `<a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`;
const mixkit = "https://mixkit.co/free-stock-music/";
function sources() {
  return `<div class="mlSource">
  <div><b>发布时用抖音音乐</b><p>选「无配乐」后正常导出，保留画面和字幕。发布时在抖音内添加可用的音乐，商用内容需另核对授权。</p>
  ${link("https://www.douyin.com/qishui/playlist/7456953055192696858", "汽水音乐 · 抖音热歌歌单")}</div>
  <div><b>按情绪找配乐</b><p>可在爱给网或 Mixkit 试听。下载前核对单曲的使用范围、署名要求和费用。下载后在「我的曲库」导入。</p>
  ${link("https://www.aigei.com/music/", "爱给网配乐")}${link(mixkit + "instrument/piano/", "Mixkit 钢琴")}${link(mixkit + "tag/cinematic/", "电影感")}${link(mixkit + "mood/hopeful/", "希望")}${link(mixkit + "mood/mysterious/", "神秘")}${link(mixkit + "mood/sad/", "伤感")}${link("https://mixkit.co/license/modal/musicFree/", "Mixkit 许可")}</div>
  <div><b>购买授权或接入商业曲库</b><p>确认允许剪辑、混入 MP4 和在目标平台发布，保存授权凭证。请勿仅凭听歌会员身份使用歌曲。</p>
  ${link("https://open.haifanwu.com/programme/online", "HIFIVE 在线工具方案")}${link("https://www.vfinemusic.com/access", "VFine 曲库接入")}</div>
  <p>以上链接会在浏览器新标签页打开。映帧不会读取平台账号、下载歌曲或代为购买。</p>
 </div>`;
}

function drawWave(canvas, buffer) {
  const data = buffer.getChannelData(0);
  const right = buffer.getChannelData(Math.min(1, buffer.numberOfChannels - 1));
  const ctx = canvas.getContext("2d");
  const cols = 144;
  canvas.width = cols * 5;
  canvas.height = 112;
  ctx.fillStyle = "#c6b2ff";
  for (let i = 0; i < cols; i++) {
    const end = Math.floor(((i + 1) * data.length) / cols);
    let peak = 0;
    for (let j = Math.floor((i * data.length) / cols); j < end; j++)
      peak = Math.max(peak, Math.abs(data[j]), Math.abs(right[j]));
    const h = Math.min(54, 2 + 52 * Math.sqrt(peak));
    ctx.fillRect(i * 5, 56 - h, 3, h * 2);
  }
}

export function mountMusicLibrary({ api, esc, icon, refresh }) {
  const modal = document.querySelector("#musicLibrary");
  const $ = (s) => modal.querySelector(s);
  let ctx,
    playing,
    ticket = 0,
    revision = 0,
    mood,
    selection,
    onPick,
    recommended,
    entries = [],
    loaded,
    offset = 0,
    importing = false;
  const note = (msg) => {
    $("#mlNote").textContent = msg;
  };
  function stop() {
    ticket++;
    if (!playing) return;
    const { button, node, content, label } = playing;
    playing = null;
    if (node) {
      node.onended = null;
      node.stop();
      node.disconnect();
    }
    button.classList.remove("mlPlaying");
    button.innerHTML = content;
    button.setAttribute("aria-label", label);
  }
  async function audition(button, name, buffer = null, cue = 0) {
    const same = playing?.button === button;
    stop();
    if (same) return;
    const id = ticket;
    ctx ??= new AudioContext();
    const playback = {
      button,
      content: button.innerHTML,
      label: button.getAttribute("aria-label"),
    };
    playing = playback;
    button.classList.add("mlPlaying");
    button.setAttribute("aria-label", "停止试听");
    button.innerHTML = icon("pause") + (buffer ? "停止试听" : "");
    refresh();
    try {
      await ctx.resume();
      if (id !== ticket) return;
      const sound = soundtrack(16, name, buffer, selection.volume ?? 60, cue);
      const node = ctx.createBufferSource();
      node.buffer = sound;
      node.connect(ctx.destination);
      node.onended = () => {
        if (id === ticket) stop();
      };
      playback.node = node;
      node.start();
    } catch (e) {
      if (id === ticket) {
        stop();
        note(e.message);
      }
    }
  }
  function built() {
    stop();
    const songs = catalog.filter((t) => mood === "全部" || t.mood === mood);
    songs.sort(
      (a, b) => Number(b.name === recommended) - Number(a.name === recommended),
    );
    $("#mlBody").innerHTML =
      `<div class="mlFilters">${moods.map((m) => `<button data-mood="${m}" aria-pressed="${m === mood}">${m}</button>`).join("")}</div>
    <div class="mlGrid">${songs
      .map(
        (
          t,
        ) => `<div class="mlSong ${selection.music === t.name ? "mlChosen" : ""}" data-color="${t.mood}">
     <button class="mlPlay" data-preview="${t.name}" aria-label="试听${t.name}" title="试听${t.name}">${icon("play")}</button>
     <div><b>${t.name}</b> <span>${t.name === recommended ? "推荐" : t.mood}</span>
      <small>${t.use} · ${t.sound}</small></div>
     <button data-tune="${t.name}" class="mlUse">${selection.music === t.name ? "已选" : "选用"}</button>
    </div>`,
      )
      .join("")}</div>`;
    note(
      selection.volume === 0
        ? "当前音量为零，先在编辑页调整音量"
        : "试听 16 秒 · 本机合成，按成片时长编排",
    );
    refresh();
  }
  function drawLocalList() {
    const query = $("#mlSearch").value.trim().toLowerCase();
    $("#mlTracks").innerHTML =
      entries
        .filter((t) => t.name.toLowerCase().includes(query))
        .map(
          (
            t,
          ) => `<button data-local="${esc(t.id)}" aria-pressed="${t.id === loaded?.id}">
    <span>${esc(t.name)}</span><small>${t.duration ? cueTime(t.duration) : ""}</small></button>`,
        )
        .join("") ||
      (query ? "<p>没有匹配的曲目</p>" : "<p>曲库里还没有音乐。</p>");
  }
  async function showClip(id, buffer) {
    stop();
    const entry = entries.find((t) => t.id === id);
    loaded = null;
    if (!entry) return;
    const seq = ++revision;
    const body = $("#mlClip");
    body.innerHTML = "<p>正在读取本机音频…</p>";
    drawLocalList();
    try {
      buffer ??= await decodeMusic(await api("music-read", { id }));
      if (seq !== revision) return;
      loaded = { ...entry, buffer };
      const max = Math.max(0, (Math.floor(buffer.duration * 10) - 1) / 10);
      offset =
        id === selection.musicId ? Math.min(max, selection.musicStart || 0) : 0;
      drawLocalList();
      body.innerHTML = `<b>${esc(entry.name)}</b>
        <div class="mlCue"><label for="musicStart">从这里开始</label><output id="cueLabel">${cueTime(offset)}</output><small> / ${cueTime(buffer.duration)}</small></div>
        <div class="mlWave"><canvas aria-hidden="true"></canvas><input id="musicStart" type="range" min="0" max="${max}" value="${offset}" step="0.1"></div>
        <p>拖动起点跳过前奏。剩余音乐不够长时，从起点循环，片尾淡出。</p>
        <div class="row"><button id="clipListen" aria-label="试听选段">${icon("play")}试听选段</button><button id="useLocal" class="primary">使用这段</button></div>`;
      drawWave($("#mlClip canvas"), buffer);
      const cue = $("#musicStart");
      cue.oninput = () => {
        stop();
        offset = Number(cue.value);
        $("#cueLabel").textContent = cueTime(offset);
        cue.setAttribute("aria-valuetext", cueTime(offset));
        $(".mlWave").style.setProperty(
          "--cut",
          (max ? offset / max : 0) * 100 + "%",
        );
      };
      cue.oninput();
      $("#clipListen").onclick = (e) =>
        audition(e.currentTarget, "我的音乐", buffer, offset);
      $("#useLocal").onclick = () => pick("我的音乐", loaded, offset);
      refresh();
    } catch (e) {
      if (seq === revision) body.textContent = e.message;
    }
  }

  async function add(files) {
    if (!files.length || importing) return;
    stop();
    importing = true;
    revision++;
    $("#mlBody").inert = true;
    const errors = [];
    let last;
    try {
      for (const [i, f] of [...files].entries()) {
        note(`正在导入 ${i + 1} / ${files.length}`);
        try {
          last = await saveMusic(api, f);
          const { buffer, ...row } = last;
          entries.unshift(row);
        } catch (e) {
          errors.push(f.name + " · " + e.message);
        }
      }
      $("#mlSearch").value = "";
      drawLocalList();
      if (last) await showClip(last.id, last.buffer);
      else if (!loaded && entries.length) await showClip(entries[0].id);
      const count = files.length - errors.length;
      note(
        "已导入 " +
          count +
          " 首" +
          (errors.length
            ? "，" + errors.length + " 首失败。" + errors[0]
            : "，可在其他项目中使用"),
      );
    } finally {
      importing = false;
      $("#mlBody").inert = false;
      $("#addTracks").value = "";
    }
  }
  async function local() {
    const seq = revision;
    $("#mlBody").innerHTML =
      `<div id="mlDrop"><button id="mlUpload">${icon("plus")}导入音乐</button><p>可多选或拖到这里 · 单首小于 40 MB<br>MP3、WAV、M4A、AAC、OGG</p>
   <input hidden type="file" id="addTracks" multiple accept=".mp3,.wav,.m4a,.ogg,.aac"></div>
   <div class="mlLocal"><div><input type="search" id="mlSearch" placeholder="搜索本机曲名" aria-label="搜索本机曲名"><div id="mlTracks"></div></div>
     <div id="mlClip"><p>从左侧选择歌曲，设定配乐起点。<br>也可以到「找音乐」浏览曲库和授权说明。</p></div></div>`;
    refresh();
    note(
      selection.volume === 0
        ? "当前音量为零，先在编辑页调整音量"
        : "导入时仅在本机保留副本，请确认你有权使用",
    );
    const input = $("#addTracks");
    const drop = $("#mlDrop");
    $("#mlUpload").onclick = () => input.click();
    input.onchange = () => add([...input.files]);
    drop.ondragover = (e) => {
      e.preventDefault();
      drop.classList.add("mlHover");
    };
    drop.ondragleave = () => drop.classList.remove("mlHover");
    drop.ondrop = (e) => {
      e.preventDefault();
      drop.classList.remove("mlHover");
      add([...e.dataTransfer.files]);
    };
    $("#mlSearch").oninput = drawLocalList;
    entries = [];
    $("#mlBody").inert = true;
    try {
      const list = await api("music-list");
      if (seq !== revision) return;
      entries = list;
      drawLocalList();
      const entry =
        entries.find((t) => t.id === selection.musicId) || entries[0];
      if (entry) await showClip(entry.id);
    } catch (e) {
      if (seq === revision) note(e.message);
    } finally {
      if ($("#addTracks") === input && !importing) $("#mlBody").inert = false;
    }
  }
  function change(view) {
    if (importing) return;
    revision++;
    stop();
    loaded = null;
    $("#mlBody").inert = false;
    $("#mlBody").scrollTop = 0;
    modal
      .querySelectorAll("[data-tab]")
      .forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === view));
    if (view === "built") built();
    else if (view === "local") local();
    else {
      $("#mlBody").innerHTML = sources();
      note("发布时再到抖音选曲，不会自动发布");
    }
  }
  function close() {
    revision++;
    stop();
    loaded = null;
    entries = [];
    selection = onPick = null;
    modal.close();
    modal.innerHTML = "";
  }
  function pick(music, track, start) {
    const apply = onPick;
    close();
    apply(music, track, start);
  }
  modal.oncancel = (e) => {
    e.preventDefault();
    if (!importing) close();
  };
  modal.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button || importing) return;
    const tag = button.dataset;
    if (tag.tab) change(tag.tab);
    if (tag.mood) {
      mood = tag.mood;
      built();
    }
    if (tag.preview) audition(button, tag.preview);
    if (tag.local) showClip(tag.local);
    if (tag.tune) pick(tag.tune);
    if ("silent" in tag) pick("无配乐");
    if ("exit" in tag) close();
  };
  return (current, suggest, apply, initial) => {
    selection = current;
    onPick = apply;
    recommended = suggest;
    mood = "全部";
    modal.innerHTML = `<div class="mlTop"><h2>${icon("music-2")}配乐库</h2>
   <div class="mlTabs">${Object.entries(tabs)
     .map(([k, v]) => `<button data-tab="${k}">${v}</button>`)
     .join("")}</div>
   <button data-exit class="icon ghost" aria-label="关闭配乐库">${icon("x")}</button></div>
   <div id="mlBody"></div>
   <div class="mlBottom"><span id="mlNote" role="status"></span><button data-silent>发抖音 · 选无配乐</button></div>`;
    modal.showModal();
    change(initial || (current.music === "我的音乐" ? "local" : "built"));
    refresh();
  };
}
