import { dims } from "./story.js";

const qualities = ["720p", "1080p", "1440p", "4K"];
const limits = [3, 4, 6, 8, 12, 16, 20];
const panels = { text: "分镜与字幕", image: "AI 生图", video: "视频导出" };

// Adjustments remain in the dialog until the user applies them. Switching
// sections keeps pending values, including any edits to a reference subject.
export function filmSettings({ b, styles, modal, dialog, pick, esc, apply }) {
  let quality = b.quality;
  const flag = (key, label) =>
    `<label class="toggle"><input type="checkbox" data-edit="${key}" ${b[key] ? "checked" : ""}>${label}</label>`;
  const slider = (key, label, min, max, step, unit) =>
    `<label class="specSlider">${label}<input type="range" min="${min}" max="${max}" step="${step}" data-edit="${key}" value="${b[key]}"><output>${b[key]}${unit}</output></label>`;
  const options = (obj, kind) =>
    Object.entries(obj)
      .map(
        ([id, title], i) =>
          `<button type="button" data-${kind}="${id}" aria-pressed="${kind === "section" ? i === 0 : id === quality}">${title}</button>`,
      )
      .join("");
  const pixels = () => dims({ ...b, quality }).join(" × ") + " · 24 fps";
  const available = limits.includes(b.limit)
    ? limits
    : [...limits, b.limit].sort((a, b) => a - b);
  modal(
    "更多设置",
    `<div id="specs">
    <div class="specTabs" role="group" aria-label="设置分类">${options(panels, "section")}</div>
    <div class="specPage" data-page="text">
      <div class="specCount">${pick("limit", available, "镜头上限", (n) => n + " 镜")}
      <p>按文案长度自动分镜。已有选图或手动编辑时，点「重新拆分」才会重排。</p></div>
      <div class="pgroup">
        ${pick("placement", ["靠下", "中下方", "画面中部"], "字幕位置")}
        ${pick("fontSize", [0.85, 1, 1.15, 1.3], "字幕字号", (n) => Math.round(n * 100) + "%")}
      </div>
      ${slider("rate", "阅读节奏", 0.7, 1.4, 0.05, "×")}
      ${b.music === "无配乐" ? "" : slider("volume", "配乐音量", 0, 100, 1, "%")}
    </div>
    <div class="specPage" data-page="image" hidden>
      <div class="specCount">${pick("style", styles, "画风")}
      <p>Seedream 5.0 Flash 仅生成缺图的镜头。更改画风不会重画已有图片。</p></div>
      <label class="pselect">全片主体与场景
        <input type="text" maxlength="200" data-edit="subject" value="${esc(b.subject)}" placeholder="可选，例如白色帆船，橙色三角旗">
      </label>
      <div class="specChecks">${flag("anchor", "首镜作参考")}${flag("watermark", "AI 生成水印")}</div>
      <p>首镜参考会将第一张图上传到方舟。水印只加在新图右下角。</p>
    </div>
    <div class="specPage" data-page="video" hidden>
      <div class="edRow"><b>分辨率</b><span class="flex"></span><small id="specSize">${pixels()}</small></div>
      <div class="specQuality" role="group" aria-label="分辨率">${options(Object.fromEntries(qualities.map((q) => [q, q])), "quality")}</div>
      <div class="pgroup">${pick("look", ["原色", "电影", "画册"], "成片风格")}${pick("motion", ["交替", "推进", "拉远", "固定"], "运镜")}</div>
      <div class="specChecks">${flag("keep", "保留完整画面")}${flag("fade", "淡化转场")}</div>
      ${flag("batch", "同时导出竖屏、横屏和方形")}
      <p>默认 1080p。4K 的画面细节取决于原图，导出需要本机支持。</p>
    </div>
    <div class="specActions"><button type="button" data-do="close">取消</button><button type="button" class="primary" data-apply>应用设置</button></div>
   </div>`,
  );
  const pane = dialog.querySelector("#specs");
  pane.oninput = ({ target }) => {
    if (target.type === "range")
      target.nextElementSibling.textContent =
        target.value + (target.dataset.edit === "volume" ? "%" : "×");
  };
  function select(button) {
    for (const choice of button.parentElement.children)
      choice.setAttribute("aria-pressed", choice === button);
  }
  pane.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.section) {
      select(button);
      for (const page of pane.querySelectorAll("[data-page]"))
        page.hidden = page.dataset.page !== button.dataset.section;
    } else if (button.dataset.quality) {
      select(button);
      quality = button.dataset.quality;
      pane.querySelector("#specSize").textContent = pixels();
    } else if (button.hasAttribute("data-apply")) {
      const changes = { quality };
      for (const field of pane.querySelectorAll("[data-edit]")) {
        const key = field.dataset.edit;
        changes[key] =
          field.type === "checkbox"
            ? field.checked
            : typeof b[key] === "number"
              ? Number(field.value)
              : field.value;
      }
      dialog.close();
      apply(changes);
    }
  };
}
