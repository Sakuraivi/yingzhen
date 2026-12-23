import { dims, renderer, fps } from "./story.js";
const mm = (sec) =>
  Math.floor(sec / 60) + ":" + String(Math.floor(sec % 60)).padStart(2, "0");
export function previewClip({
  data,
  pics,
  audio,
  missing,
  modal,
  icon,
  refresh,
}) {
  const [w, h] = dims({ ...data, quality: "720p" });
  const end = data.total;
  modal(
    "成片预览",
    `<div class="clipWindow"><canvas id="draftPreview" width="${w}" height="${h}"></canvas></div>
 <div class="edRow clipControls"><button id="clipPlay" type="button" aria-label="播放或暂停"></button><input type="range" min="0" max="${end - 1}" step="1" id="clipSeek" aria-label="预览进度"><small id="clipTime"></small></div>
 <p>${missing ? "有 " + missing + " 个镜头借用示例图预览，导出前可换成自己的图片。" : "预览使用当前分镜和配乐。"}预览不调用方舟。</p>`,
    true,
  );
  const el = (s) => document.getElementById(s);
  const target = el("draftPreview"),
    play = el("clipPlay"),
    seek = el("clipSeek"),
    label = el("clipTime");
  const draw = renderer(target, pics, data);
  let active = false,
    frame = 0,
    start = 0,
    sound,
    request;
  function show(f) {
    frame = Math.min(end - 1, Math.max(0, Math.trunc(f)));
    seek.value = frame;
    draw(frame);
    label.textContent = mm(frame / fps) + " / " + mm(Math.round(end / fps));
  }
  function pause() {
    active = false;
    if (sound) {
      sound.stop();
      sound.disconnect();
      sound = null;
    }
    cancelAnimationFrame(request);
    play.innerHTML = icon("play");
    refresh();
  }
  function loop() {
    if (!active) return;
    const f = Math.floor((audio.currentTime - start) * fps);
    if (f !== frame) show(f);
    if (f >= end - 1) {
      pause();
      return;
    }
    request = requestAnimationFrame(loop);
  }
  function resume() {
    active = true;
    if (frame >= end - 1) frame = 0;
    start = audio.currentTime - frame / fps;
    if (data.mixed) {
      sound = audio.createBufferSource();
      sound.buffer = data.mixed;
      sound.connect(audio.destination);
      sound.start(0, frame / fps);
    }
    play.innerHTML = icon("pause");
    refresh();
    loop();
  }
  play.onclick = () => (active ? pause() : resume());
  seek.oninput = () => {
    pause();
    show(Number(seek.value));
  };
  show(0);
  resume();
  return pause;
}
