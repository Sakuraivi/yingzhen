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
  const act = (a) =>
    page
      .locator('[data-do="' + a + '"]')
      .first()
      .click();
  const field = (a) => page.locator('[data-edit="' + a + '"]').first();
  await page.waitForSelector('[data-do="start"]');
  const outbound = [];
  page.on("request", (r) => {
    if (
      new URL(r.url()).origin !== new URL(url).origin &&
      !r.url().startsWith("blob:")
    )
      outbound.push(r.url());
  });
  await page.waitForTimeout(380);
  assert.equal(await page.locator("[data-edit=voice]").count(), 0);
  await shot("director");
  await act("preview");
  await page.waitForSelector("#draftPreview", { timeout: 15000 });
  await page.waitForTimeout(650);
  await shot("preview");
  await act("close");
  await page.waitForSelector("dialog", { state: "hidden" });
  await act("spec");
  await page.waitForTimeout(550);
  await shot("export-options");
  await act("listen");
  await page.waitForSelector("[data-do=listen]:not([disabled])", {
    timeout: 15000,
  });
  assert.equal(await page.innerText("#boardMsg"), "");
  if (process.env.MODE === "4k") await act("set:quality:4K");
  if (process.env.RATIO) await field("ratio").selectOption(process.env.RATIO);
  await act("start");
  await page.waitForFunction(
    () =>
      !!document.querySelector("#filmPreview") ||
      document.querySelector("#boardMsg")?.textContent.length > 0,
    null,
    { timeout: 220000 },
  );
  if (await page.locator("#boardMsg").count())
    throw Error(await page.innerText("#boardMsg"));
  await page.waitForFunction(
    () => document.querySelector("#filmPreview").duration > 1,
  );
  await page.waitForFunction(
    () => document.querySelector("#filmPreview").readyState >= 2,
  );
  await page.locator("#filmPreview").evaluate((el) => {
    el.currentTime = 1.25;
  });
  await page.waitForFunction(
    () => !document.querySelector("#filmPreview").seeking,
  );
  await page.waitForTimeout(250);
  await shot("short");
  console.log(
    "seconds",
    await page.locator("#filmPreview").evaluate((el) => el.duration),
  );
  assert.deepEqual(outbound, []);
  assert.equal(readdirSync(root).filter((f) => f.endsWith(".srt")).length, 1);
  await act("back");
  await act("new");
  await page
    .locator("#script")
    .fill(
      "早晨六点，我来到了这座古老的城。街角有个小小的花店，风吹着玫瑰的花瓣。最后，太阳升起，花苞绽开了。",
    );
  await page.waitForTimeout(120);
  const count = await page.locator(".shot").count();
  assert.ok(count >= 2);
  await act("save");
  await page.waitForTimeout(450);
  await shot("draft");
  await page.reload();
  await page.waitForSelector('[data-do="start"]');
  assert.equal(await page.locator(".shot").count(), count);
  assert.match(
    await page.innerText("#costBar"),
    new RegExp(String(count * 60) + " AFP"),
  );
  await act("start");
  await page.waitForSelector("#secret");
  await click("close");
  await page.waitForTimeout(120);
  await act("replace:0");
  await act("choose:sample2");
  await page.waitForTimeout(150);
  assert.match(
    await page.innerText("#costBar"),
    new RegExp(String((count - 1) * 60) + " AFP"),
  );
  if (process.env.EXTENDED) {
    await act("replace:1");
    await page.locator("#importStill").setInputFiles(resolve("ui/scene1.jpg"));
    await page.waitForSelector("dialog", { state: "hidden" });
    await page.waitForSelector('[data-shot="1"] img');
    for (let i = 2; i < count; i++) {
      await act("replace:" + i);
      await act("choose:sample0");
    }

    await field("music").selectOption("无配乐");
    await field("subtitles").selectOption("仅 SRT");
    await field("batch").check();
    await act("set:quality:720p");
    await act("start");
    await page.waitForSelector("#filmPreview", { timeout: 90000 });
    assert.equal(await page.locator(".outputList .filmInfo").count(), 3);
    assert.equal(readdirSync(root).filter((f) => f.endsWith(".srt")).length, 4);
    await act("back");
    await page.reload();
    await page.waitForSelector('[data-shot="1"] img');
    assert.match(await page.innerText("#costBar"), /不调用方舟/);
    assert.deepEqual(outbound, []);
    console.log(
      "PASS: JPG import, 3 silent formats with SRT, persisted imported image",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: captions, image + local AAC, SRT, restore, edit + estimate, Medium gate",
  );
} finally {
  console.log(errors);
  await shot("end");
  await browser.close();
  proc.kill();
}
