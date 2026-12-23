import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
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
const click = (name) =>
  page
    .locator('[data-action="' + name + '"]')
    .first()
    .click();
const shot = (name) => page.screenshot({ path: resolve(root, name + ".png") });
console.log(root);
try {
  await page.goto(url);
  await page.locator('[data-view="tools"]').click();
  await page.waitForSelector("img.art");
  await shot("main");
  await click("go");
  await page.waitForSelector("#secret");
  await page.locator("#secret").fill("not-a-real-key-for-test");
  await click("saveKey");
  await page.waitForSelector("dialog", { state: "hidden" });
  await click("mode:movie");
  assert.match(await page.innerText("#fields"), /暂不支持/);
  await click("mode:slide");
  await click("samples");
  await page.waitForSelector("canvas");
  if (process.env.MODE === "4k") await click("set:quality:4K");
  await click("set:look:电影");
  await page.locator("#caption").fill("去有风的地方");
  await page.locator("#music[data-field]").selectOption("海岸微光");
  await page.locator("[data-field=batch]").check();
  await page.locator("[data-field=seconds]").fill("2");
  await click("play");
  await page.waitForTimeout(700);
  await click("play");
  await page.locator("#fields").evaluate((el) => (el.scrollTop = 0));
  await shot("edit");
  await click("go");
  await page.waitForFunction(
    () =>
      !!document.querySelector("#preview video") ||
      (!document.querySelector("#toast").hidden &&
        document.querySelector("#toast").innerText !==
          "已保存设置，尚未调用模型"),
    null,
    { timeout: 250000 },
  );
  console.log(await page.innerText("#toast"));
  await shot("result");
  assert.equal(readdirSync(root).filter((f) => f.endsWith("mp4")).length, 3);
  await page.reload();
  await page.waitForSelector("#preview video");
  await click("restore");
  await page.waitForSelector("canvas");
  assert.equal(await page.locator("#caption").inputValue(), "去有风的地方");
  assert.equal(await page.locator(".thumb").count(), 3);
  await click("set:look:画册");
  await click("set:ratio:16:9");
  await page.locator("#caption").fill("沿海漫游");
  await shot("album");
  assert.deepEqual(errors, []);
  console.log("PASS: key panel, guard, preview, 3 MP4s, restored library");
} finally {
  console.log(errors);
  await shot("end");
  await browser.close();
  proc.kill();
}
