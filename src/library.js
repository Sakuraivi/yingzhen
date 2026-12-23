import { classics } from "./classics.js";
import {
  joinWrapped,
  classicFor,
  makeDraft,
  articleDraft,
  splitAt,
  joinNext,
} from "./literature.js";
import { readPlan } from "./script.js";
import { fps } from "./story.js";
import { readPDF } from "./pdf.js";
import { printThumb } from "./print.js";

export function mountLibrary({ icon, esc, refresh, api, create, fail }) {
  const modal = document.querySelector("#literature"),
    $ = (s) => modal.querySelector(s);
  let tab = "book",
    title = "飘",
    notes = "",
    pasted = "",
    source = "classic",
    pdf = null,
    index = 0,
    mode = "",
    ratio = "16:9",
    probe = null,
    working = false;
  const scratch = new Map();
  let controller;
  function switchTitle(value, shelf = false) {
    const id = (t) => t.trim().replace(/^《(.+)》$/, "$1");
    if (notes || pasted) scratch.set(id(title), { notes, pasted });
    else scratch.delete(id(title));
    title = value;
    const stored = scratch.get(id(title));
    notes = stored?.notes || "";
    pasted = stored?.pasted || "";
    if (shelf) source = "classic";
    else if (source !== "paste")
      source = notes || !classicFor(title) ? "codex" : "classic";
  }
  const current = () => pdf?.stories[index];
  const field = (name, label) =>
    '<button data-lit="' + name + '">' + label + "</button>";
  const note = (msg = "") => {
    $("#litAlert").textContent = msg;
    if (msg && modal.open) $("#litAlert").scrollIntoView({ block: "nearest" });
  };
  const duration = (d) => Math.round(readPlan(d.shots).total / fps);
  const label = (p) =>
    (p.adjusted ? "原 " : "") +
    "第 " +
    p.from +
    (p.from === p.to ? "" : "–" + p.to) +
    " 页";
  function footer() {
    const item = current(),
      book = classicFor(title),
      write =
        tab === "pdf" ? !!item && mode === "Codex 解说" : source === "codex";
    const ok =
      tab === "pdf"
        ? !!item
        : !!title.trim() &&
          (write ||
            (source === "paste" && !!pasted.trim()) ||
            (source === "classic" && !!book));
    const direct = ok && (!write || probe?.state === "ready");
    $("#litActions").innerHTML =
      "<div><b>" +
      (write ? "计入 Codex 用量" : "本地版画 · 0 AFP") +
      "</b><small>" +
      (write ? "本地版画 · 不调用方舟" : "宋体字幕与配乐 · 1080p") +
      '</small></div><span class="flex"></span><select id="litRatio" aria-label="成片画幅">' +
      ["16:9", "9:16", "1:1"]
        .map(
          (r, i) =>
            '<option value="' +
            r +
            '" ' +
            (ratio === r ? "selected" : "") +
            ">" +
            ["横屏", "竖屏", "方形"][i] +
            " " +
            r +
            "</option>",
        )
        .join("") +
      "</select>" +
      '<button data-lit="edit" ' +
      (!direct ? "disabled" : "") +
      ' class="' +
      (direct ? "" : "primary") +
      '">' +
      (write ? "写稿后审阅" : "先看分镜") +
      "</button>" +
      (direct
        ? '<button class="primary" data-lit="film">' +
          icon("clapperboard") +
          (write ? "写稿并成片" : "直接成片") +
          "</button>"
        : "");
    refresh();
  }
  function writer() {
    const material =
      tab === "pdf" ? "所选篇名与正文（最多 4,000 字）" : "书名与选填材料";
    return (
      '<div class="writer">' +
      '<div class="row"><b id="litStatus" role="status"></b><button type="button" data-lit="status" class="link">重新检测</button></div>' +
      "<p>点击写稿后，映帧才会将" +
      material +
      "发送给 OpenAI。写稿使用 ChatGPT 账号的 Codex 额度，可能按账号设置消耗额外积分。映帧不会自动重试。</p>" +
      "</div>"
    );
  }
  function displayWriter() {
    const status = $("#litStatus");
    if (status) {
      if (!probe) {
        checkWriter();
        return;
      }
      status.dataset.state = probe.state;
      status.textContent = probe.message;
      $('[data-lit="status"]').disabled = probe.state === "checking";
    }
    footer();
  }
  // Login probes contain no book or PDF data. Reuse the result across keystrokes.
  async function checkWriter() {
    if (probe?.state === "checking") return;
    const pending = {
      state: "checking",
      message: "正在检测本机 Codex 登录状态…",
    };
    probe = pending;
    displayWriter();
    let result;
    try {
      const { ready, message } = await api("writer", { op: "status" });
      result =
        ready === true
          ? { state: "ready", message: message || "Codex 已通过 ChatGPT 登录" }
          : {
              state: "unavailable",
              message:
                message || "请在终端运行 codex login，选择 ChatGPT 登录。",
            };
    } catch (e) {
      result = {
        state: "unavailable",
        message: e.message || "无法检测 Codex，请稍后重试。",
      };
    }
    if (probe !== pending) return;
    probe = result;
    if ($("#litStatus")) displayWriter();
  }
  function bookSide() {
    const book = classicFor(title);
    if (!book && source === "classic") source = "codex";
    modal
      .querySelectorAll("[data-book]")
      .forEach((el) =>
        el.classList.toggle("litActive", el.dataset.book === book?.title),
      );
    let html =
      '<div class="litSource">' +
      [
        ...(book ? [["classic", "内置解读"]] : []),
        ["codex", "Codex 写稿"],
        ["paste", "导入解说"],
      ]
        .map(
          ([k, v]) =>
            '<button class="' +
            (k === source ? "litActive" : "") +
            '" data-src="' +
            k +
            '">' +
            v +
            "</button>",
        )
        .join("") +
      "</div>";
    if (source === "classic") {
      const d = makeDraft(book, ratio);
      html +=
        '<div class="litCover"><img alt="" src="' +
        printThumb(d.shots[0].image, "16:9") +
        '"><div><h2>' +
        esc(d.title) +
        "</h2><span>" +
        esc(book.author) +
        "</span></div></div>" +
        '<div class="row litMeta">' +
        d.shots.length +
        " 镜　约 " +
        duration(d) +
        ' 秒<span class="flex"></span><a href="' +
        esc(book.source) +
        '" target="_blank" rel="noopener noreferrer">核对情节 ↗</a></div><h3>' +
        esc(book.angle) +
        '</h3><p class="opening">' +
        esc(book.shots[0].line) +
        "</p>";
    } else if (source === "codex") {
      html +=
        "<h3>" +
        (!book ? "从书名开始解读" : "为这本书写一篇新解说") +
        '</h3><p>同名作品建议补充作者。生成后请核对人物和情节。写稿材料会随项目保存在本机。</p><textarea id="litNotes" aria-label="作者或原作摘要" placeholder="选填作者、可靠梗概或原作片段，最多 4,000 字">' +
        esc(notes) +
        "</textarea>" +
        writer();
    } else {
      html +=
        '<h3>用自己的解说稿</h3><p>粘贴 1,000 字以内的解说，自动分镜。也可以复制写作要求，打开 <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT 网页版 ↗</a> 手动写稿，再把正文贴回来。外部工具可能消耗额度。</p>' +
        field("prompt", "复制写作要求") +
        '<textarea id="litPaste" aria-label="导入解说" placeholder="建议 6 到 9 段，一段一镜，超过 20 段自动合并分镜。">' +
        esc(pasted) +
        "</textarea>";
    }
    $("#litDetail").innerHTML = html;
    displayWriter();
  }
  function books() {
    $("#litBody").innerHTML =
      '<div class="litShelf"><label for="litName">输入书名</label><input type="text" id="litName" maxlength="60" placeholder="如《飘》" value="' +
      esc(title) +
      '"><small>内置书评 · 无需密钥</small><div class="litList">' +
      classics
        .map(
          (b) =>
            '<button data-book="' +
            esc(b.title) +
            '"><b>' +
            esc(b.title) +
            "</b><small>" +
            esc(b.author) +
            "</small></button>",
        )
        .join("") +
      '</div></div><section id="litDetail"></section>';
    bookSide();
  }
  function articleMode(reset = false) {
    const s = current(),
      n = s.text.trim().length;
    if (reset) mode = n > 1000 ? "提炼情节" : "全文展示";
    $("#articleCount").textContent = n.toLocaleString() + " 字";
    $("#litModes").innerHTML =
      '<div class="litSource">' +
      ["全文展示", "提炼情节", "Codex 解说"]
        .map(
          (v) =>
            '<button data-mode="' +
            v +
            '" class="' +
            (mode === v ? "litActive" : "") +
            '">' +
            v +
            "</button>",
        )
        .join("") +
      "</div>" +
      (mode === "Codex 解说"
        ? writer()
        : mode === "全文展示"
          ? "<p>按原文分镜，最多 1,000 字。较长的故事可改用提炼情节。</p>"
          : "<p>按发生顺序选取关键原句，最多处理 5 万字。超过 8,000 字时，项目只保留摘句。</p>");
    displayWriter();
  }
  function pdfs(reset = false) {
    let file =
      '<input type="file" hidden accept="application/pdf,.pdf" id="pdfInput">';
    if (!pdf) {
      $("#litBody").innerHTML =
        file +
        '<section class="litDrop">' +
        icon("file-text") +
        "<h2>一篇故事，一支短片</h2><p>单篇或合集都可以导入。核对篇名与正文后，每次只做选中的一篇。</p>" +
        field("pick", "选择 PDF 文件") +
        "<small>本机提取文字 · 50 MB / 500 页以内 · 扫描件需先识别文字</small></section>";
      footer();
      return;
    }
    const s = current();
    $("#litBody").innerHTML =
      file +
      '<div class="litShelf"><div class="row"><strong>' +
      pdf.stories.length +
      " 篇 · " +
      pdf.pages +
      ' 页</strong><span class="flex"></span><button class="link" data-lit="pick">换文件</button><button class="link" data-lit="forget">清空</button></div><small title="' +
      esc(pdf.name) +
      '">' +
      esc(pdf.name) +
      '</small><div class="litList pdfList">' +
      pdf.stories
        .map(
          (x, i) =>
            '<button class="' +
            (i === index ? "litActive" : "") +
            '" data-index="' +
            i +
            '"><b>' +
            esc(x.title) +
            "</b><small>" +
            label(x) +
            "</small><span>" +
            esc(x.text.slice(0, 46)) +
            "</span></button>",
        )
        .join("") +
      "</div><p>只保存当前选篇。其他篇目暂留在此页，刷新后需重新导入。</p></div>" +
      '<section id="litDetail"><div class="row"><b>核对第 ' +
      (index + 1) +
      ' 篇</b><span class="flex"></span><small>' +
      label(s) +
      '</small><small id="articleCount"></small></div>' +
      (pdf.warnings.length
        ? '<p class="litWarning">' + esc(pdf.warnings.join(" ")) + "</p>"
        : "") +
      '<input type="text" id="storyTitle" aria-label="篇名" maxlength="64" value="' +
      esc(s.title) +
      '"><textarea id="storyText" aria-label="所选故事正文">' +
      esc(s.text) +
      '</textarea><div class="row litAdjust">' +
      field("split", "从光标处分开") +
      '<button data-lit="merge" ' +
      (index + 1 === pdf.stories.length ? "disabled" : "") +
      '>合并下一篇</button></div><div id="litModes"></div></section>';
    articleMode(reset);
    $(".pdfList .litActive").scrollIntoView({ block: "nearest" });
  }
  function render() {
    modal.innerHTML =
      '<div class="row litHead">' +
      icon("book-open") +
      '<h2>文学成片</h2><div class="litSource"><button data-lit="book" class="' +
      (tab === "book" ? "litActive" : "") +
      '">书名成片</button><button data-lit="pdf" class="' +
      (tab === "pdf" ? "litActive" : "") +
      '">导入 PDF</button></div><span class="flex"></span><button class="icon ghost" data-lit="close" aria-label="关闭">' +
      icon("x") +
      '</button></div><div id="litBody"></div><div id="litActivity"><p id="litAlert" role="status"></p><button hidden data-lit="cancel">停止写稿</button></div><div id="litActions" class="row"></div>';
    if (tab === "book") books();
    else pdfs();
  }
  async function waitFor(fn, message) {
    if (working) return;
    working = true;
    note(message);
    try {
      $("#litBody").inert = $("#litActions").inert = $(".litHead").inert = true;
      await fn();
    } finally {
      controller = null;
      $('[data-lit="cancel"]').hidden = true;
      working = false;
      $("#litBody").inert =
        $("#litActions").inert =
        $(".litHead").inert =
          false;
    }
  }
  modal.addEventListener("cancel", (e) => {
    if (working) {
      e.preventDefault();
      controller?.abort();
    }
  });
  modal.oninput = (e) => {
    const el = e.target;
    note();
    switch (el.id) {
      case "litName":
        switchTitle(el.value);
        bookSide();
        break;
      case "litRatio":
        ratio = el.value;
        break;
      case "litNotes":
        notes = el.value;
        break;
      case "litPaste":
        pasted = el.value;
        footer();
        break;
      case "storyTitle":
        current().title = el.value;
        $(".pdfList .litActive b").textContent = el.value;
        break;
      case "storyText":
        current().text = el.value;
        $(".pdfList .litActive span").textContent = el.value.slice(0, 46);
        $("#articleCount").textContent =
          el.value.trim().length.toLocaleString() + " 字";
        break;
    }
  };
  modal.onchange = (e) => {
    if (e.target.id !== "pdfInput") return;
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    waitFor(async () => {
      const parsed = await readPDF(f, (p, n) =>
        note("在本机读取第 " + p + " / " + n + " 页"),
      );
      pdf = { ...parsed, name: f.name };
      index = 0;
      pdfs(true);
      note("请核对目录、分篇和页码。只制作当前选中的一篇。");
    }, "正在本机提取文字…").catch((e) => note(e.message));
  };
  async function draft() {
    if (tab === "book" && source === "classic")
      return makeDraft(classicFor(title), ratio);
    if (tab === "book" && source === "paste")
      return articleDraft(
        {
          title: "《" + title.trim().replace(/^《(.+)》$/, "$1") + "》",
          text: pasted,
          byParagraph: true,
        },
        "全文展示",
        ratio,
      );
    if (tab === "pdf" && mode !== "Codex 解说")
      return articleDraft(
        { ...current(), text: joinWrapped(current().text) },
        mode,
        ratio,
      );
    const name = tab === "pdf" ? current().title.trim() : title.trim(),
      text = (tab === "pdf" ? joinWrapped(current().text) : notes).trim();
    if (!name || (tab === "pdf" && !text)) throw Error("请补充篇名和正文。");
    if (text.length > 4000)
      throw Error("Codex 写稿一次最多接收 4,000 字，请精简材料或分篇。");
    if (probe?.state !== "ready")
      throw Error("请先确认 Codex 已通过 ChatGPT 登录。");
    note("Codex 正在写稿，最长约 5 分钟。停止后已用的额度可能仍会计入用量。");
    const cancel = $('[data-lit="cancel"]');
    controller = new AbortController();
    cancel.hidden = false;
    cancel.disabled = false;
    cancel.scrollIntoView({ block: "nearest" });
    let answer;
    try {
      answer = await api(
        "writer",
        { op: "write", title: name, text },
        controller.signal,
      );
      controller.signal.throwIfAborted();
    } catch (e) {
      if (controller.signal.aborted)
        throw Error(
          "已停止本次写稿，未创建项目。已提交的请求可能消耗 Codex 用量。",
        );
      throw e;
    } finally {
      cancel.hidden = true;
      controller = null;
    }
    return {
      ...makeDraft({ ...answer.draft, title: name }, ratio),
      excerpt: text,
    };
  }
  async function action(el) {
    const { lit, book, src, index: idx, mode: m } = el.dataset;
    note();
    if (book) {
      switchTitle(book, true);
      books();
      return;
    }
    if (src) {
      source = src;
      bookSide();
      return;
    }
    if (idx !== undefined) {
      index = +idx;
      pdfs(true);
      return;
    }
    if (m) {
      mode = m;
      articleMode();
      return;
    }
    switch (lit) {
      case "close":
        modal.close();
        break;
      case "book":
      case "pdf":
        tab = lit;
        render();
        break;
      case "pick":
        $("#pdfInput").click();
        break;
      case "forget":
        pdf = null;
        index = 0;
        pdfs();
        break;
      case "split":
        splitAt(pdf.stories, index, $("#storyText").selectionStart);
        index++;
        pdfs(true);
        $("#storyTitle").select();
        break;
      case "merge":
        joinNext(pdf.stories, index);
        pdfs(true);
        break;
      case "status":
        await checkWriter();
        break;
      case "prompt":
        if (!title.trim()) throw Error("请先填入书名。");
        await navigator.clipboard.writeText(
          "请为作品 " +
            JSON.stringify(title.trim()) +
            " 写一段 250 至 350 字的原创中文文学解说，用作无配音短片的字幕。若同名、无法确认作者或情节，请先询问我。抓住一个反常细节或贯穿全书的具体物件，从问题开场，用两处可核对的情节分析人物的选择与代价，提出一种不同解读，末尾回到开场意象。避免虚构引语和空泛励志。只给正文，6 至 9 个自然段，每段约 35 字，不要编号和画面说明。",
        );
        note("已复制写作要求，请把生成的解说粘贴到文本框。");
        break;
      case "edit":
      case "film":
        await waitFor(async () => {
          const d = await draft();
          if (readPlan(d.shots).total > 300 * fps)
            throw Error("阅读时间超过 5 分钟，请缩短或提炼情节。");
          await create(d, lit === "film");
        }, "正在准备解说与分镜…");
        break;
    }
  }
  modal.onclick = (e) => {
    const el = e.target.closest("button");
    if (el?.dataset.lit === "cancel") {
      el.disabled = true;
      controller?.abort();
      return;
    }
    if (!working && el)
      action(el).catch((e) => (modal.open ? note(e.message) : fail(e)));
  };
  return {
    open(name) {
      tab = name;
      probe = null;
      render();
      modal.showModal();
      if (tab === "book") $("#litName").select();
      else $(".pdfList .litActive")?.scrollIntoView({ block: "nearest" });
    },
    close() {
      modal.close();
    },
  };
}
