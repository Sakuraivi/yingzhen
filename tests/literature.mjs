import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
const root = mkdtempSync(
  resolve(process.env.TEST_PARENT || os.tmpdir(), "yingzhen-"),
);
const proc = spawn(resolve(process.env.APP || "../studio-test"), [], {
  env: { ...process.env, YINGZHEN_TEST_DIR: root },
});
proc.stderr.pipe(process.stderr);
const url = await new Promise((ok, fail) => {
  proc.stdout.once("data", (b) => ok(String(b).trim()));
  proc.on("error", fail);
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 836 } });
page.setDefaultTimeout(5500);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.error(m.text().slice(0, 200));
});
const shot = (name) => page.screenshot({ path: resolve(root, name + ".png") });
console.log(root);
try {
  await page.goto(url);
  const act = (a) =>
    page
      .locator('[data-do="' + a + '"]')
      .first()
      .click();
  const field = (a) => page.locator('[data-edit="' + a + '"]').first();
  await page.waitForSelector('[data-do="start"]');
  const requests = [];
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.pathname.includes("/api/")) requests.push(u.pathname);
  });
  const lit = (k) => page.locator('[data-lit="' + k + '"]').click();
  const projects = () =>
    readdirSync(resolve(root, ".studio"))
      .filter((s) => s.startsWith("board-"))
      .map((s) => JSON.parse(readFileSync(resolve(root, ".studio", s))));
  // Intercept even the automatic status probe before opening the library.
  const prompts = [],
    probes = [];
  let ready = false;
  await page.route("**/api/writer", async (route) => {
    const payload = route.request().postDataJSON();
    if (payload.op === "status") {
      probes.push(payload);
      return route.fulfill({
        json: {
          ready,
          message: ready
            ? "已通过 ChatGPT 登录 Codex"
            : "请使用 ChatGPT 登录 Codex",
        },
      });
    }
    prompts.push(payload);
    if (payload.title === "用量测试")
      return route.fulfill({
        status: 400,
        json: { error: "Codex 本次用量已耗尽" },
      });
    if (payload.title === "停止测试") {
      await new Promise((r) => setTimeout(r, 500));
      return route.fulfill({ json: { draft: { shots: [] } } }).catch(() => {});
    }
    return route.fulfill({
      json: {
        draft: {
          author: "测试作者",
          angle: "测试角度",
          shots: [1, 2, 3, 4, 5, 6].map((i) => ({
            line: "第" + i + "镜，灯火渐远。",
            visual: "一座灯塔",
            scene: "sea",
            focus: "灯火",
          })),
        },
      },
    });
  });
  await act("book");
  await page.waitForSelector(".litCover img");
  await page.evaluate(() => document.fonts.ready);
  await shot("book");
  if (process.env.FILM) {
    const fromPdf = process.env.FILM === "pdf";
    if (fromPdf) {
      await lit("pdf");
      await page
        .locator("#pdfInput")
        .setInputFiles(resolve("docs/stories.pdf"));
      await page.locator('[data-index="2"]').click();
      await page.locator("#litRatio").selectOption("9:16");
      await shot("collection");
    }
    await lit("film");
    await page.waitForSelector("#filmPreview", { timeout: 270000 });
    const b = projects()[0];
    assert.equal(b.title, fromPdf ? "借来的海" : "《飘》");
    if (!fromPdf) assert.equal(b.music, "远山初醒");
    assert.equal(b.ratio, fromPdf ? "9:16" : "16:9");
    assert.ok(!requests.some((s) => /writer|create/.test(s)));
    assert.equal(projects().length, 1);
    if (fromPdf) assert.doesNotMatch(b.script, /母亲|父亲|行车日志|石榴|小满/);
    const sub = readFileSync(
      resolve(
        root,
        readdirSync(root).find((f) => f.endsWith(".srt")),
      ),
      "utf8",
    );
    const body = sub
      .trim()
      .split(/\r?\n/)
      .filter((s) => s && !s.includes(" --> ") && !/^\d+$/.test(s))
      .join("");
    assert.equal(
      body.replace(/\s/g, ""),
      b.shots
        .map((s) => s.line)
        .join("")
        .replace(/\s/g, ""),
    );
    assert.deepEqual(errors, []);
    console.log("MP4 and subtitles verified", root);
  } else {
    const title = page.locator("#litName");
    await title.fill("《故乡》");
    assert.match(await page.locator("#litDetail").textContent(), /鲁迅/);
    assert.equal(probes.length, 0);
    assert.match(
      await page.locator('[data-src="codex"]').textContent(),
      /Codex 写稿/,
    );
    await title.fill("未收入的小说");
    await page.waitForSelector('#litStatus[data-state="unavailable"]');
    assert.match(await page.locator("#litStatus").textContent(), /ChatGPT/);
    assert.equal(await page.locator('[data-lit="edit"]').isDisabled(), true);
    assert.deepEqual(probes, [{ op: "status" }]);
    assert.equal(await page.locator('[data-lit="film"]').count(), 0);
    await shot("other");
    assert.match(await page.locator("#litDetail").textContent(), /OpenAI/);
    assert.match(await page.locator("#litActions").textContent(), /Codex 用量/);
    assert.doesNotMatch(
      await page.locator("#litActions").textContent(),
      /0 AFP/,
    );
    await page.locator("#litNotes").fill("第一本的材料");
    await title.fill("下一本");
    assert.equal(await page.locator("#litNotes").inputValue(), "");
    await title.fill("未收入的小说");
    assert.equal(await page.locator("#litNotes").inputValue(), "第一本的材料");
    await page.locator('[data-src="paste"]').click();
    await page.locator("#litPaste").fill("灯熄了。\n太阳升起了。");
    assert.equal(await page.locator('[data-lit="film"]').count(), 1);
    await title.fill("飘");
    assert.equal(await page.locator("#litPaste").inputValue(), "");
    await title.fill("未收入的小说");
    assert.match(await page.locator("#litPaste").inputValue(), /太阳/);
    await page.locator('[data-book="飘"]').click();
    await page.locator("#litRatio").selectOption("9:16");
    await lit("edit");
    await page.waitForSelector('.shot[data-shot="7"] img');
    assert.equal(await page.locator(".shot img").count(), 8);
    assert.equal(await field("ratio").inputValue(), "9:16");
    assert.match(await page.locator("#costBar").textContent(), /不调用方舟/);
    await shot("draft");
    await act("preview");
    await page.locator("#clipSeek").fill("157");
    await shot("preview");
    await page.keyboard.press("Escape");
    await act("empty:1");
    assert.match(await page.locator("#costBar").textContent(), /60 AFP/);
    await act("replace:1");
    await act("choose:plate_sea_1");
    await act("save");
    await page.reload();
    await page.waitForSelector('.shot[data-shot="7"] img');
    assert.equal(await page.locator(".shot img").count(), 8);
    assert.match(await field("author").inputValue(), /米切尔/);
    assert.equal(projects().length, 1);
    const pdf = await browser.newPage();
    await pdf.setContent(
      '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>@page{margin:80px} body{font:18px/2 sans-serif}h1{font-size:29px}section{break-before:page}</style><h1>《老钟》</h1>钟停了。爷爷换上了<section>新的电池。秒针不肯走，分针却忽然动了。</section><h1>《来信》</h1><p>月亮升起来的时候，她寄出一封信。</p><p>三年以后，她却在家门口捡到了它。</p><h1>《小船》</h1>船靠岸了。海风把灯塔的影子吹散了。</html>',
    );
    const file = resolve(root, "stories.pdf");
    await pdf.pdf({ path: file, format: "A4" });
    await pdf.close();
    await act("pdf");
    await shot("empty");
    await page.locator("#pdfInput").setInputFiles(resolve("docs/stories.pdf"));
    await page.waitForSelector('.pdfList [data-index="2"]', { timeout: 10000 });
    assert.deepEqual(await page.locator(".pdfList b").allTextContents(), [
      "末班车",
      "窗台上的信",
      "借来的海",
    ]);
    await page.locator('[data-index="2"]').click();
    await shot("example");
    assert.match(await page.locator("#storyText").inputValue(), /灯塔/);
    await lit("forget");
    await page.locator("#pdfInput").setInputFiles(file);
    await page.waitForSelector('.pdfList [data-index="2"]', { timeout: 10000 });
    assert.equal(await page.locator(".pdfList button").count(), 3);
    assert.match(await page.locator("#storyText").inputValue(), /电池/);
    await page.locator('[data-index="1"]').click();
    await shot("pdf");
    await lit("edit");
    await page.waitForFunction(
      () => document.querySelector("[data-edit=title]").value === "来信",
    );
    assert.equal(projects().length, 2);
    const story = projects().find((s) => s.title === "来信");
    assert.match(story.script, /月亮/);
    assert.doesNotMatch(JSON.stringify(story), /老钟|电池|小船|海风/);
    await act("pdf");
    assert.equal(await page.locator(".pdfList button").count(), 3);
    await lit("merge");
    assert.equal(await page.locator(".pdfList button").count(), 2);
    await page
      .locator("#storyText")
      .evaluate((e) =>
        e.setSelectionRange(e.value.indexOf("小船"), e.value.indexOf("小船")),
      );
    await lit("split");
    assert.equal(await page.locator(".pdfList button").count(), 3);
    await lit("forget");
    await page.locator("#pdfInput").setInputFiles({
      name: "corrupt.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("not pdf"),
    });
    await page.waitForFunction(() =>
      document.querySelector("#litAlert").textContent.includes("无法读取"),
    );
    await lit("close");
    await page.setViewportSize({ width: 390, height: 844 });
    await act("book");
    await shot("mobile");
    assert.ok(
      await page
        .locator("#literature")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await lit("close");
    assert.equal(projects().length, 2);
    assert.ok(!requests.some((s) => /create|complete/.test(s)));
    assert.equal(prompts.length, 0);
    assert.deepEqual(errors, []);
    await page.setViewportSize({ width: 1280, height: 836 });
    await act("book");
    await page.locator('[data-src="codex"]').click();
    await page.waitForSelector('#litStatus[data-state="unavailable"]');
    await title.fill("停止测试");
    await page.waitForSelector('#litStatus[data-state="unavailable"]');
    ready = true;
    await lit("status");
    await page.waitForSelector('#litStatus[data-state="ready"]');
    await page.locator('[data-book="飘"]').click();
    assert.equal(await page.locator(".litCover img").count(), 1);
    await page.locator('[data-src="codex"]').click();
    await shot("codex");
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(
      await page
        .locator("#literature")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await page.locator('[data-lit="film"]').scrollIntoViewIfNeeded();
    await shot("codex-mobile");
    await page.setViewportSize({ width: 1280, height: 836 });
    await title.fill("停止测试");
    assert.ok(
      probes.every((x) => Object.keys(x).length === 1 && x.op === "status"),
    );
    await page.locator("#litNotes").fill("长".repeat(4001));
    await lit("edit");
    await page.waitForFunction(() =>
      document.querySelector("#litAlert").textContent.includes("4,000"),
    );
    assert.equal(prompts.length, 0);
    await page.locator("#litNotes").fill("");
    const pending = page.waitForRequest(
      (req) =>
        req.url().endsWith("/api/writer") && req.postDataJSON().op === "write",
    );
    await lit("edit");
    await pending;
    await lit("cancel");
    await page.waitForFunction(() =>
      document.querySelector("#litAlert").textContent.includes("已停止"),
    );
    assert.equal(projects().length, 2);
    await title.fill("用量测试");
    await lit("edit");
    await page.waitForFunction(() =>
      document.querySelector("#litAlert").textContent.includes("用量已耗尽"),
    );
    assert.equal(projects().length, 2);
    await title.fill("只有书名");
    await lit("edit");
    await page.waitForFunction(
      () =>
        document.querySelector("[data-edit=title]").value === "《只有书名》",
    );
    assert.deepEqual(prompts.at(-1), {
      op: "write",
      title: "只有书名",
      text: "",
    });
    assert.deepEqual(
      prompts.map((p) => p.title),
      ["停止测试", "用量测试", "只有书名"],
    );
    assert.equal(await page.locator(".shot").count(), 6);
    await act("pdf");
    await page.locator("#pdfInput").setInputFiles(file);
    await page.locator('[data-index="1"]').click();
    await page.locator('[data-mode="Codex 解说"]').click();
    await page.waitForSelector('#litStatus[data-state="ready"]');
    assert.match(await page.locator("#litModes").textContent(), /所选/);
    assert.match(await page.locator("#litModes").textContent(), /OpenAI/);
    assert.equal(prompts.length, 3);
    await shot("codex-pdf");
    await lit("edit");
    await page.waitForFunction(
      () => document.querySelector("[data-edit=title]").value === "《来信》",
    );
    assert.match(prompts.at(-1).text, /月亮/);
    assert.doesNotMatch(prompts.at(-1).text, /电池|小船/);
    assert.match(
      projects().find((p) => p.title === "《来信》").excerpt,
      /月亮/,
    );
    assert.equal(projects().length, 4);
    assert.equal(prompts.length, 4);
    assert.ok(!requests.some((s) => /create|complete/.test(s)));
    assert.deepEqual(errors, []);
    console.log(
      "PASS local book + real PDF + per-story project + recovery + simulated title-only & isolated article writing",
    );
  }
} finally {
  console.log(errors);
  await shot("end");
  await browser.close();
  proc.kill();
}
