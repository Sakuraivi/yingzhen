import { Input, MP4, BufferSource } from "mediabunny";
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
  const external = [];
  page.on("request", (req) => {
    const u = new URL(req.url());
    if (u.protocol.startsWith("http") && u.origin !== new URL(url).origin)
      external.push(u.origin);
    if (u.pathname.includes("/api/")) requests.push(u.pathname);
  });
  const library = page.locator("#musicLibrary");
  const select = (s) => library.locator(s);
  const tab = (s) => select('[data-tab="' + s + '"]').click();
  await act("sample");
  await act("musicLibrary");
  assert.equal(await select("[data-tune]").count(), 12);
  assert.equal(
    await library.getByRole("button", { name: /无配乐/ }).count(),
    0,
  );
  await shot("scores");
  await page.setViewportSize({ width: 540, height: 680 });
  assert.ok(
    await library.evaluate(
      (m) =>
        m.scrollWidth <= m.clientWidth &&
        m.querySelector("#mlBody").scrollWidth <=
          m.querySelector("#mlBody").clientWidth,
    ),
  );
  await page.setViewportSize({ width: 1280, height: 836 });
  await select('[data-mood="希望"]').click();
  assert.equal(await select("[data-tune]").count(), 2);
  await select('[data-preview="远山初醒"]').click();
  await select('[aria-label="停止试听"]').waitFor();
  await select('[data-tune="远山初醒"]').click();
  assert.equal(await field("music").inputValue(), "远山初醒");
  await act("musicLibrary");
  await tab("sources");
  await shot("sources");
  const links = await select("a").evaluateAll((all) =>
    all.map((a) => [a.host, a.rel, a.target]),
  );
  assert.ok(links.some((l) => l[0] === "www.douyin.com"));
  assert.ok(links.some((l) => l[0] === "mixkit.co"));
  assert.ok(
    links.every((l) => l[1].includes("noreferrer") && l[2] === "_blank"),
  );
  await tab("local");
  const data = Buffer.alloc(44 + 64000);
  data.write("RIFF");
  data.writeUInt32LE(data.length - 8, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(16000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(64000, 40);
  for (let i = 0; i < 32000; i++)
    data.writeInt16LE(
      Math.round(
        (i < 16000 ? 3800 : 10400) *
          Math.sin((2 * Math.PI * (i < 16000 ? 220 : 660) * i) / 8000),
      ),
      44 + 2 * i,
    );
  const file = (name) => ({ name, mimeType: "audio/wav", buffer: data });
  await select("#addTracks").setInputFiles([
    file("纸船.wav"),
    file("第二段 & 一起.wav"),
  ]);
  await select("[data-local]").first().waitFor();
  assert.equal(await select("[data-local]").count(), 2);
  await select("#mlSearch").fill("纸船");
  assert.equal(await select("[data-local]").count(), 1);
  await library.getByText("纸船.wav", { exact: true }).first().click();
  await select("#mlSearch").fill("");
  await select("#musicStart").fill("2");
  await select("#clipListen").click();
  await select('[aria-label="停止试听"]').waitFor();
  await shot("segment");
  await select("#useLocal").click();
  assert.equal(await field("music").inputValue(), "我的音乐");
  await act("spec");
  await page.getByRole("button", { name: "视频导出", exact: true }).click();
  await page.getByRole("button", { name: "720p", exact: true }).click();
  await page.getByRole("button", { name: "应用设置" }).click();
  await act("save");
  await page.waitForTimeout(300);
  await page.reload();
  await page.getByText("纸船.wav", { exact: true }).waitFor();
  await act("musicLibrary");
  assert.equal(await select("#musicStart").inputValue(), "2");
  await page.keyboard.press("Escape");
  await act("start");
  await page.waitForSelector("#filmPreview", { timeout: 90000 });
  console.log(
    "local film",
    readdirSync(root).filter((f) => f.endsWith(".mp4")),
  );
  await page.reload();
  await field("music").selectOption("无配乐");
  assert.equal(await field("music").inputValue(), "无配乐");
  await act("start");
  await page.waitForSelector("#filmPreview", { timeout: 90000 });
  assert.equal(readdirSync(root).filter((f) => f.endsWith(".mp4")).length, 2);
  assert.equal(readdirSync(root).filter((f) => f.endsWith(".srt")).length, 2);
  await page.locator('[data-view="tools"]').click();
  await page.locator('[data-action="mode:slide"]').click();
  await page.locator('[data-action="samples"]').click();
  await page.locator('[data-action="musicLibrary"]').click();
  await tab("local");
  await select("[data-local]").first().waitFor();
  await select("#useLocal").click();
  assert.equal(await page.locator("#music").inputValue(), "我的音乐");
  await page.locator('[data-action="play"]').click();
  await page.waitForTimeout(250);
  await page.locator('[data-action="musicLibrary"]').click();
  await tab("built");
  await select('[data-tune="南风列车"]').click();
  assert.equal(await page.locator("#music").inputValue(), "南风列车");
  await page.locator("#music").selectOption("无配乐");
  await page.locator('[data-field="seconds"]').fill("1");
  await page.locator('[data-action="go"]').click();
  await page.waitForSelector("#preview video", { timeout: 90000 });
  assert.ok(
    !requests.some((x) =>
      ["/api/create", "/api/writer", "/api/speech"].includes(x),
    ),
  );
  assert.deepEqual(external, []);
  const files = readdirSync(root);
  const read = (f) => readFileSync(resolve(root, f));
  const subtitles = files.filter((f) => f.endsWith(".srt"));
  assert.deepEqual(read(subtitles[0]), read(subtitles[1]));
  const trackCounts = [];
  for (const f of files.filter((f) => f.endsWith(".mp4"))) {
    const input = new Input({
      source: new BufferSource(read(f)),
      formats: [MP4],
    });
    try {
      trackCounts.push((await input.getAudioTracks()).length);
    } finally {
      input.dispose();
    }
  }
  assert.deepEqual(trackCounts.sort(), [0, 0, 1]);
  assert.deepEqual(errors, []);
  console.log(
    "PASS music library, import, cue, restore, both editors, MP4 and SRT",
  );
} finally {
  await shot("last");
  await browser.close();
  proc.kill();
}
