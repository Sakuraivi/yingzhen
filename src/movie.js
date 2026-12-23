import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  canEncodeAudio,
  canEncodeVideo,
} from "mediabunny";
import { registerAacEncoder } from "@mediabunny/aac-encoder";
import { canvas, renderer, fps, dims } from "./story.js";
import { score } from "./music.js";
const rate = 44100;
// The library, storyboard and exported video share the same mixer.
export function soundtrack(seconds, music, input, volume, start = 0) {
  if (music === "无配乐") return null;
  const out = new AudioBuffer({
    length: Math.ceil(seconds * rate),
    sampleRate: rate,
    numberOfChannels: 2,
  });
  const l = out.getChannelData(0),
    r = out.getChannelData(1);
  if (music === "我的音乐") {
    if (!input) throw Error("请先选择音乐文件");
    const first = Math.floor(start * input.sampleRate);
    if (!Number.isFinite(first) || first < 0 || first >= input.length)
      throw Error("配乐起点超出音频范围，请重新选取");
    const length = input.length - first;
    // Blend the tail into the next attack so a cut mid-wave never clicks.
    const overlap = Math.min(
      Math.floor(input.sampleRate * 0.045),
      Math.floor(length / 8),
    );
    const cycle = length - overlap;
    for (let k = 0; k < 2; k++) {
      const from = input.getChannelData(
          Math.min(k, input.numberOfChannels - 1),
        ),
        to = out.getChannelData(k);
      for (let i = 0; i < l.length; i++) {
        const n = Math.floor((i * input.sampleRate) / rate);
        const j = n % cycle;
        const x = from[first + j];
        if (n >= cycle && j < overlap) {
          const w = j / overlap;
          to[i] = from[first + cycle + j] * (1 - w) + x * w;
        } else to[i] = x;
      }
    }
  } else if (music !== "海岸微光") {
    score(music, out);
  } else {
    // 海岸微光 uses its original four-bar arrangement.
    const chords = [
      [41, 57, 60, 64, 67],
      [48, 55, 59, 64, 72],
      [45, 52, 60, 64, 67],
      [43, 50, 59, 62, 69],
    ];
    const order = [1, 2, 3, 4, 2, 3, 4, 3, 1, 3, 4, 2, 1, 3, 2, 3];
    function note(freq, when, amp, decay, pan) {
      const a = 2 * Math.PI * 440 * Math.pow(2, (freq - 69) / 12);
      let offset = Math.round(rate * when);
      for (let j = 0; j < rate * 4 && offset + j < l.length; j++) {
        const t = j / rate;
        const v =
          amp *
          (1 - Math.exp(-42 * t)) *
          Math.exp(-t * decay) *
          (Math.sin(a * t) +
            0.26 * Math.sin(2.002 * a * t) +
            0.08 * Math.sin(3.007 * a * t));
        l[offset + j] += v * (1 - pan);
        r[offset + j] += v * (1 + pan);
      }
    }
    for (let bar = 0; bar < seconds / 3; bar++) {
      const a = chords[bar % 4];
      note(a[0], bar * 3, 0.18, 0.84, 0);
      for (let j = 0; j < 8; j++)
        note(
          a[order[(bar * 8 + j) % 16]] + (j === 6 ? 12 : 0),
          bar * 3 + j * 0.375,
          j % 2 ? 0.107 : 0.16,
          1.8,
          j % 2 ? 0.2 : -0.2,
        );
    }
    for (let i = 24255; i < l.length; i++) {
      l[i] += 0.23 * r[i - 24255];
      r[i] += 0.23 * l[i - 24255];
    }
  }
  for (let i = 0; i < l.length; i++) {
    const v =
      (volume / 100) *
      Math.min(1, i / (rate * 0.16), (l.length - i) / (rate * 1.1));
    l[i] *= v;
    r[i] *= v;
  }
  return out;
}
export async function preflight(d, seconds = 0) {
  const [width, height] = dims(d);
  const bitrate = Math.min(
    33500000,
    width * height * 6,
    Math.floor(7100000000 / Math.max(1, seconds)),
  );
  if (seconds > 300 || (seconds * (bitrate + 160000)) / 8 > 940000000)
    throw Error("短片过长，请缩短文案或降低分辨率。单条上限 300 秒、约 1 GB。");
  if (!(await canEncodeVideo("avc", { width, height, bitrate })))
    throw Error(
      "本机浏览器无法编码 " +
        width +
        "×" +
        height +
        "。可改用 1080p，或在新版 Chrome / Edge 启用硬件加速。",
    );
  return { width, height, bitrate };
}
export async function encode(d, pics, track, tick, cancelled) {
  const frames = d.spans
    ? d.spans.reduce((a, b) => a + b, 0)
    : d.seconds * pics.length * fps;
  const seconds = frames / fps;
  const { width: w, height: h, bitrate } = await preflight(d, seconds);
  const dest = new BufferTarget(),
    out = new Output({
      format: new Mp4OutputFormat({ fastStart: false }),
      target: dest,
    });
  const frame = canvas(w, h),
    draw = renderer(frame, pics, d);
  const src = new CanvasSource(frame, {
    codec: "avc",
    bitrate,
    keyFrameInterval: 2,
  });
  out.addVideoTrack(src, { frameRate: fps });

  let audio, buffer;
  if (d.mixed || d.music !== "无配乐") {
    if (!(await canEncodeAudio("aac"))) registerAacEncoder();
    audio = new AudioBufferSource({ codec: "aac", bitrate: 160000 });
    out.addAudioTrack(audio);
    buffer =
      d.mixed || soundtrack(seconds, d.music, track, d.volume, d.musicStart);
  }
  await out.start();
  try {
    if (audio) {
      await audio.add(buffer);
      audio.close();
    }
    for (let n = 0; n < frames; n++) {
      if (cancelled()) throw Error("已停止本地导出");
      draw(n);
      await src.add(n / fps, 1 / fps);
      if (n % 6 === 0) {
        tick(n / frames);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    src.close();
    await out.finalize();
    return new Blob([dest.buffer], { type: "video/mp4" });
  } catch (e) {
    await out.cancel().catch(() => {});
    throw e;
  }
}
