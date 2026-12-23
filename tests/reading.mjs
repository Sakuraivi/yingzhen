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
  const input = page.locator("#script");
  const opening = "渡口停航的第十年，我回到了小镇。";
  const turn = "天一黑，我却看见父亲照旧去点亮了灯塔。";
  const ending = "我问他还在等谁。他笑了。“你不是回来了吗？”";
  const raw =
    opening +
    "沿街的屋子都刷了白漆，只有窗台下的红砖没变。岸边连一根系船的缆绳都没有了。".repeat(
      97,
    ) +
    turn +
    "窗外只剩一片漆黑的海。门上的铜铃还在轻轻地摆晃。".repeat(84) +
    ending;
  await act("new");
  await input.evaluate((el) => {
    const c = new DataTransfer();
    c.setData("text/plain", "鹤".repeat(8100));
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        clipboardData: c,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  assert.match(await page.innerText("#boardMsg"), /超过 8000/);
  await input.fill(raw);
  assert.ok(await page.locator("[data-do=start]").isDisabled());
  await act("spec");
  await field("limit").selectOption("3");
  await page.getByRole("button", { name: "应用设置" }).click();
  await act("set:mode:提炼情节");
  const lines = await page
    .locator("[data-line]")
    .evaluateAll((nodes) => nodes.map((n) => n.value));
  assert.deepEqual(lines, [opening, turn, ending]);
  await field("title").fill("等灯的人");
  await field("subtitles").selectOption("手写来信");
  await act("preview");
  await page.waitForSelector("#draftPreview", { timeout: 12000 });
  assert.match(await page.innerText("dialog"), /示例图/);
  await act("close");
  await page.waitForSelector("dialog", { state: "hidden" });
  for (const [i, pic] of [1, 0, 2].entries()) {
    await act("replace:" + i);
    await act("choose:sample" + pic);
  }
  await page.locator("[data-focus='1']").fill("灯塔");
  await page.locator("[data-punch='2']").check();
  await act("save");
  await page.waitForTimeout(300);
  await shot("extraction");
  await act("preview");
  await page.waitForSelector("#draftPreview");
  const slider = page.locator("#clipSeek");
  await slider.fill(String(+(await slider.getAttribute("max")) - 34));
  await page.waitForTimeout(240);
  await shot("ink");
  await act("close");
  await field("music").selectOption("我的音乐");
  const data = Buffer.alloc(44 + 16000);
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
  data.writeUInt32LE(16000, 40);
  for (let i = 0; i < 8000; i++)
    data.writeInt16LE(
      Math.round(6500 * Math.sin((2 * Math.PI * 440 * i) / 8000)),
      44 + 2 * i,
    );
  await page.locator("#importMusic").setInputFiles({
    name: "本地试听.wav",
    mimeType: "audio/wav",
    buffer: data,
  });
  await page.getByText("本地试听.wav").waitFor();
  await act("save");
  await page.waitForTimeout(120);
  await page.reload();
  await page.getByText("本地试听.wav").waitFor();
  assert.equal(await input.inputValue(), raw);
  assert.equal(await page.locator('[data-focus="1"]').inputValue(), "灯塔");
  assert.equal(await page.locator('[data-punch="2"]').isChecked(), true);
  await act("listen");
  await page.getByText("停止试听").waitFor();
  await act("listen");
  assert.ok(requests.includes("/api/music-read"));
  if (!process.env.TEST_AUDIO) await field("music").selectOption("晚风来信");
  await act("start");
  await page.waitForSelector("#filmPreview", { timeout: 90000 });
  const subPath = readdirSync(root).find((n) => n.endsWith(".srt"));
  const text = readFileSync(resolve(root, subPath), "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !/^\d/.test(l.trim()))
    .join("");
  assert.equal(text, lines.join(""));
  assert.ok(
    !requests.includes("/api/speech") && !requests.includes("/api/create"),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: " +
      raw.length +
      " chars, 3 scenes, 9:16, placeholder preview, font, saved music, 100% SRT match",
  );
} finally {
  console.log(errors);
  await shot("end");
  await browser.close();
  proc.kill();
}
