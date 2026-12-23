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
  assert.equal(await field("script").inputValue(), "");
  assert.equal(await field("title").inputValue(), "");
  assert.equal(await page.locator(".shot").count(), 0);
  assert.ok(await page.locator("[data-do=start]").isDisabled());
  assert.deepEqual(
    await page
      .locator("#director select:visible")
      .evaluateAll((all) => all.map((s) => s.dataset.edit).sort()),
    ["music", "ratio", "subtitles"],
  );
  assert.equal(
    await page.locator("#director input[type=range]:visible").count(),
    0,
  );
  assert.equal(await field("ratio").inputValue(), "9:16");
  assert.equal(await field("subtitles").inputValue(), "暗金书影");
  assert.equal(await page.locator("[data-do=sample]:visible").count(), 1);
  for (const command of ["clearArt", "split", "preview"])
    assert.equal(
      await page.locator("[data-do=" + command + "]:visible").count(),
      0,
    );

  await shot("empty");
  await act("sample");
  assert.equal(await field("title").inputValue(), "等灯的人");
  assert.ok(await page.locator("[data-do=preview]").isVisible());
  assert.equal(await page.locator(".shot").count(), 3);
  assert.equal(await page.locator("[data-visual]:visible").count(), 0);
  const description = page.locator(".shot summary").first();
  await description.click();
  assert.ok(await page.locator("[data-visual]").first().isVisible());
  await description.click();
  await shot("director");
  // An unchanged copy of the example can be opened from projects but must
  // not prefill the next session, even if a previous release saved it.
  await act("save");
  await page.getByText("已保存到我的项目").waitFor();
  const reopened = await browser.newPage();
  await reopened.goto(url);
  assert.equal(await reopened.locator("#script").inputValue(), "");
  await reopened.getByRole("button", { name: "我的项目", exact: true }).click();
  await reopened.getByRole("button", { name: "打开", exact: true }).click();
  await reopened.locator(".shot").first().waitFor();
  assert.equal(await reopened.locator(".shot").count(), 3);
  await reopened.close();
  await act("preview");
  await page.waitForSelector("#draftPreview", { timeout: 15000 });
  await page.waitForTimeout(650);
  await shot("preview");
  await act("close");
  await page.waitForSelector("dialog", { state: "hidden" });
  await act("spec");
  assert.equal(await field("rate").inputValue(), "1");
  assert.equal(await field("volume").inputValue(), "60");
  await field("volume").fill("25");
  await page.locator("[data-section=image]").click();
  await field("subject").fill("临时主体");
  await page.locator("[data-section=text]").click();
  assert.equal(await field("volume").inputValue(), "25");
  await page.keyboard.press("Escape");
  await act("spec");
  assert.equal(await field("volume").inputValue(), "60");
  assert.equal(await field("subject").inputValue(), "");
  await page.getByRole("button", { name: "视频导出", exact: true }).click();
  await shot("export-options");
  assert.equal(await field("motion").inputValue(), "交替");
  assert.ok(await field("fade").isChecked());
  if (process.env.MODE === "4k")
    await page.getByRole("button", { name: "4K", exact: true }).click();
  await page.getByRole("button", { name: "应用设置" }).click();
  await act("listen");
  await page.waitForSelector("[data-do=listen]:not([disabled])", {
    timeout: 15000,
  });
  assert.equal(await page.innerText("#boardMsg"), "");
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
  assert.equal(await field("script").inputValue(), "");
  assert.equal(await page.locator(".shot").count(), 0);
  await page
    .locator("#script")
    .fill(
      "早晨六点，我来到了这座古老的城。街角有个小小的花店，风吹着玫瑰的花瓣。最后，太阳升起，花苞绽开了。",
    );
  await page.waitForTimeout(120);
  const count = await page.locator(".shot").count();
  assert.ok(count >= 2);
  assert.equal(await page.locator("[data-visual]:visible").count(), count);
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
    await act("spec");
    await page.getByRole("button", { name: "视频导出", exact: true }).click();
    await field("batch").check();
    await page.getByRole("button", { name: "720p", exact: true }).click();
    await page.getByRole("button", { name: "应用设置" }).click();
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
