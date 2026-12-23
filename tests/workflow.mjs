import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const target = process.env.LOCAL_TEST_PAGE;
if (!target || new URL(target).hostname !== "127.0.0.1")
  throw Error("Use TEST_BROWSER=1 go test -run TestDirectorWeb");
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1230, height: 776 },
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const confirms = [];
  page.on("dialog", async (d) => {
    confirms.push(d.message());
    await d.accept();
  });
  const item = (q) => page.locator(q).first(),
    act = (k) => item('[data-do="' + k + '"]').click();
  await page.goto(target);
  await act("new");
  await item("#script").fill(
    "晨光穿过薄雾，海水泛起微光。\n远处的蓝船已经出发，驶向山谷。\n天黑之前，它会回到港口。",
  );
  await act("spec");
  await page.getByRole("button", { name: "AI 生图", exact: true }).click();
  await item("[data-edit=subject]").fill("一艘蓝船");
  await item("[data-edit=watermark]").uncheck();
  await page.getByRole("button", { name: "视频导出", exact: true }).click();
  await page.getByRole("button", { name: "720p", exact: true }).click();
  await page.getByRole("button", { name: "应用设置" }).click();
  assert.equal(await page.locator(".shot").count(), 3);
  assert.match(await page.innerText("#costBar"), /180 AFP/);
  await act("start");
  await item("#secret").fill("example-only");
  await item("[data-action=saveKey]").click();
  await page.waitForSelector("dialog", { state: "hidden" });
  await act("start");
  await page.waitForSelector(".shotIssue", { timeout: 45000 });
  assert.match(await page.innerText(".shotIssue"), /429/);
  assert.equal(await page.locator(".still img").count(), 1);
  assert.equal(await item("[data-do=start]").isDisabled(), true);
  await page.reload();
  await page.waitForSelector(".shotIssue");
  assert.equal(await item("[data-do=start]").isDisabled(), true);
  await act("split");
  await act("set:mode:提炼情节");
  assert.equal(await item("[data-do=start]").isDisabled(), true);
  assert.equal(await page.locator(".still img").count(), 1);
  await act("retry:1");
  assert.match(await page.innerText("#costBar"), /120 AFP/);
  await act("start");
  await page.waitForSelector("#filmPreview", { timeout: 80000 });
  await act("back");
  assert.equal(await page.locator(".still img").count(), 3);
  assert.match(await page.innerText("#costBar"), /不调用方舟/);
  await act("start");
  await page.waitForSelector("#filmPreview", { timeout: 80000 });
  assert.equal(confirms.filter((s) => s.includes("AFP")).length, 2);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: split, references, 429 stops batch, resume, one-click export and quota-free rendering",
  );
} finally {
  await browser.close();
}
