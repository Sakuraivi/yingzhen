import test from "node:test";
import assert from "node:assert/strict";
import { soundtrack } from "../src/movie.js";

// Node lacks the Web Audio storage type; the actual score and mixer run unchanged.
globalThis.AudioBuffer = class {
  constructor({ sampleRate, numberOfChannels, length }) {
    Object.assign(this, { sampleRate, numberOfChannels, length });
    this.data = Array.from(
      { length: numberOfChannels },
      () => new Float32Array(length),
    );
  }
  getChannelData(i) {
    return this.data[i];
  }
};
const render = (name, seconds = 9.125, level = 100) =>
  soundtrack(seconds, name, null, level);
function checkScore(audio) {
  assert.equal(audio.sampleRate, 44100);
  assert.equal(audio.length, Math.ceil(9.125 * 44100));
  assert.equal(audio.numberOfChannels, 2);
  const [l, r] = audio.data;
  assert.ok(l.some((sample, i) => Math.abs(sample - r[i]) > 0.01));
  for (const channel of audio.data) {
    let power = 0;
    for (const x of channel) {
      assert.ok(Math.abs(x) < 0.96);
      power += x * x;
    }
    assert.ok(Math.sqrt(power / channel.length) > 0.045);
    assert.equal(Math.abs(channel[0]), 0);
    assert.ok(Math.abs(channel.at(-1)) < 0.0001);
  }
}
test("晚风来信有独立的立体声配乐，头尾淡化且满音量不过载", () => {
  const warm = render("晚风来信");
  const coast = render("海岸微光", 2);
  assert.ok(
    coast.data[0]
      .subarray(0, 20000)
      .some((x, i) => Math.abs(x - warm.data[0][i]) > 0.01),
  );
  checkScore(warm);
});
test("雾中来客可独立选择，悬念段落在不同乐句中变化", () => {
  const fog = render("雾中来客");
  const coast = render("海岸微光", 2),
    warm = render("晚风来信", 2);
  for (const other of [coast, warm]) {
    assert.ok(
      other.data[0]
        .subarray(0, 20000)
        .some((x, i) => Math.abs(x - fog.data[0][i]) > 0.01),
    );
  }
  checkScore(fog);
});
test("音乐音量线性变化，支持静音、无配乐和循环本地音频", () => {
  const full = render("晚风来信", 2);
  const half = render("晚风来信", 2, 50);
  for (let i = 0; i < full.length; i += 83)
    assert.equal(half.data[0][i], full.data[0][i] / 2);
  assert.ok(
    render("雾中来客", 2, 0).data.every((channel) =>
      channel.every((v) => v === 0),
    ),
  );
  assert.equal(render("无配乐"), null);
  const mono = new AudioBuffer({
    numberOfChannels: 1,
    length: 2,
    sampleRate: 44100,
  });
  mono.data[0].set([0.5, -0.25]);
  const file = soundtrack(3, "我的音乐", mono, 50);
  assert.deepEqual(
    [...file.data[1].subarray(44100, 44104)],
    [0.25, -0.125, 0.25, -0.125],
  );
});
test("长故事进入第二轮和声时改变织体", () => {
  for (const [name, period] of [
    ["晚风来信", 16.032],
    ["雾中来客", 20.608],
  ]) {
    const track = render(name, period + 9);
    let power = 0;
    const shift = Math.round(period * track.sampleRate);
    for (let i = 6 * track.sampleRate; i < 7 * track.sampleRate; i++) {
      power += (track.data[0][i] - track.data[0][i + shift]) ** 2;
    }
    assert.ok(Math.sqrt(power / track.sampleRate) > 0.02, name);
  }
});

test("两种成片模式共用曲目表，每首都能合成独立的双声道音乐", async () => {
  const { catalog } = await import("../src/music.js");
  assert.ok(catalog?.length >= 12);
  assert.ok(new Set(catalog.map((t) => t.mood)).size >= 5);
  const heard = [];
  for (const { name, sound } of catalog) {
    assert.ok(name && sound);
    const audio = render(name);
    checkScore(audio);
    const part = audio.data[0].slice(40000, 60000);
    for (const prior of heard)
      assert.ok(
        part.some((x, i) => Math.abs(x - prior[i]) > 0.015),
        name,
      );
    heard.push(part);
  }
});
test("从指定的起点取音并循环选段，跳过的部分不会再次播放", () => {
  const mono = new AudioBuffer({
    numberOfChannels: 1,
    length: 16000,
    sampleRate: 8000,
  });
  mono.data[0].fill(-0.25, 0, 8000);
  mono.data[0].fill(0.125, 8000);
  const mix = soundtrack(4, "我的音乐", mono, 100, 1);
  for (const channel of mix.data) {
    assert.ok(channel.every((x) => x >= 0));
    for (const t of [0.25, 1.5, 2.5])
      assert.equal(channel[Math.floor(44100 * t)], 0.125);
  }
  assert.throws(() => soundtrack(1, "我的音乐", mono, 100, 2), /起点/);
  assert.throws(() => soundtrack(1, "我的音乐", mono, 100, -1), /起点/);
});
test("按书名和故事线索推荐，不会返回未收录的曲名", async () => {
  const { recommendMusic, musicOptions } = await import("../src/music.js");
  assert.equal(recommendMusic({ title: "《飘》" }), "远山初醒");
  assert.equal(recommendMusic({ title: "小王子" }), "玻璃星球");
  assert.equal(
    recommendMusic({ script: "有人敲门，案情扑朔迷离。" }),
    "钟楼之后",
  );
  for (const title of ["", "故乡", "傲慢与偏见", "老人与海", "骆驼祥子"])
    assert.ok(musicOptions.includes(recommendMusic({ title })));
});
