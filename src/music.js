// Original instrumental scores. Times in the score are subdivisions of a bar.
// Each row contains a bass and four harmony notes, followed by a melodic phrase.
// prettier-ignore
const letter = [
  [[38, 45, 54, 57, 64], [[.44, 69], [2, 74], [3.45, 73], [4, 69]]],
  [[37, 45, 52, 57, 61], [[.05, 76], [2.5, 73], [3, 69]]],
  [[35, 42, 50, 57, 62], [[.25, 66], [2, 69], [3.04, 71], [5, 69]]],
  [[43, 50, 55, 59, 64], [[0, 67], [2, 64]]],
  [[40, 47, 54, 55, 62], [[.1, 71], [1.5, 74], [2, 76], [4, 78]]],
  [[42, 50, 54, 57, 62], [[.05, 76], [1, 74], [3, 69], [5.5, 66]]],
  [[43, 50, 54, 59, 62], [[.06, 67], [1, 71], [3.5, 74], [5, 71]]],
  [[45, 52, 57, 61, 64], [[0, 69], [2, 64], [4, 73]]]
];

// A second 8-bar answer over the same harmony, starting in a lower register.
// prettier-ignore
const reply=[
 [[0,66],[1.5,69],[3,74],[5,76]],
 [[0,76],[1.5,73],[3.05,69],[4.5,64]],
 [[0,62],[2,66],[3,71]],
 [[0,71],[1,69],[2.5,67],[4,62]],
 [[.5,64],[2,67],[3,71],[4.5,74]],
 [[0,69],[2,66],[4,62]],
 [[0,67],[1,71],[3,74]],
 [[.25,73],[1.5,71],[3,69]]
];

// A damped oscillator for each partial, using a recurrence instead of evaluating
// sin and exp for every sample. Slightly stretched partials model piano strings.
function sample(midi, instrument, rate) {
  const hz = 440 * 2 ** ((midi - 69) / 12);
  const wave = new Float32Array(
    Math.ceil(rate * (instrument === "pulse" ? 0.6 : 3.4)),
  );
  function partial(ratio, weight, loss) {
    const angle = (2 * Math.PI * hz * ratio) / rate;
    const radius = Math.exp(-loss / rate);
    const a = 2 * radius * Math.cos(angle),
      b = radius * radius;
    let prev = (-weight * Math.sin(angle)) / radius,
      v = 0;
    for (let i = 0; i < wave.length; i++) {
      wave[i] += v;
      const next = a * v - b * prev;
      prev = v;
      v = next;
    }
  }
  if (instrument === "strings") {
    for (const detune of [0.994, 1.001, 1.006]) {
      partial(detune, 0.34, 0.1);
      partial(detune * 2, 0.122, 0.15);
      partial(detune * 3, 0.052, 0.27);
      partial(detune * 4, 0.018, 0.45);
    }
  } else if (instrument === "pulse") {
    partial(1, 0.95, 5.4);
    partial(2, 0.43, 7.8);
    partial(3.005, 0.24, 13);
    partial(4.009, 0.07, 19);
  } else if (instrument === "pluck") {
    partial(1, 0.8, 1.38);
    partial(1.002, 0.2, 1.91);
    partial(2.004, 0.49, 3.25);
    partial(3.008, 0.4, 4.8);
    partial(5.012, 0.23, 6);
    partial(6.035, 0.12, 14);
  } else if (instrument === "reed") {
    let phase = 0;
    const step = (2 * Math.PI) / rate;
    for (let i = 0; i < wave.length; i++) {
      const t = i / rate;
      phase +=
        step *
        hz *
        (1 - 0.012 * Math.exp(-14 * t) + 0.0028 * Math.sin(5.2 * step * i));
      wave[i] =
        (0.89 * Math.sin(phase) +
          0.13 * Math.sin(phase * 2) +
          0.081 * Math.sin(phase * 3)) *
        Math.exp(-0.28 * t);
    }
  } else if (instrument === "keys") {
    partial(1, 0.92, 0.94);
    partial(0.997, 0.14, 1.16);
    partial(2, 0.1, 1.8);
    partial(3, 0.15, 2.35);
    partial(7.006, 0.06, 4.6);
  } else if (instrument === "mallet") {
    partial(1, 1, 3.2);
    partial(3.991, 0.178, 6.2);
    partial(9.4, 0.068, 13);
  } else if (instrument === "kick") {
    for (let i = 0; i < Math.min(rate * 0.55, wave.length); i++) {
      const t = i / rate;
      wave[i] =
        Math.sin(2 * Math.PI * (54 * t + 2.25 * (1 - Math.exp(-35 * t)))) *
        Math.exp(-10 * t);
    }
  } else if (instrument === "brush") {
    let state = 491,
      last = 0;
    for (let i = 0; i < Math.min(rate * 0.33, wave.length); i++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const x = state / 2147483648 - 1;
      wave[i] = (x - 0.8 * last) * Math.exp((-22 * i) / rate);
      last = x;
    }
  } else if (instrument === "bell") {
    partial(1, 0.81, 0.88);
    partial(0.997, 0.19, 1.12);
    partial(2.007, 0.25, 1.77);
    partial(3.017, 0.1, 2.1);
    partial(4.2, 0.074, 4.4);
    partial(5.29, 0.02, 6.2);
  } else {
    const loss = 0.79 + hz / 1220;
    partial(0.99935, 0.57, loss);
    partial(1.0009, 0.43, loss * 1.17);
    partial(2.001, 0.39, loss * 1.54);
    partial(3.004, 0.21, loss * 2.06);
    partial(4.009, 0.1, loss * 2.94);
    partial(5.024, 0.063, loss * 4.32);
    partial(7.051, 0.035, loss * 6.15);
    partial(9.11, 0.015, loss * 13);
  }
  return wave;
}

// Keep the cache local to a render, so switching music releases all note buffers.
function instruments(left, right, rate) {
  const cache = new Map();
  return function play(key, time, duration, gain, pan = 0, voice = "piano") {
    const start = Math.round(time * rate);
    if (start >= left.length) return;
    const id = key + voice;
    if (!cache.has(id)) cache.set(id, sample(key, voice, rate));
    const tone = cache.get(id);
    const length = Math.min(tone.length, Math.round(duration * rate));
    const attack =
      rate * (voice === "strings" ? 0.56 : voice === "reed" ? 0.094 : 0.006);
    const release = Math.min(
      length * 0.47,
      rate * (voice === "strings" ? 0.65 : 0.18),
    );
    const end = Math.min(length, left.length - start);
    for (let j = 0; j < end; j++) {
      const envelope = Math.min(1, j / attack, (length - j) / release);
      const v = gain * tone[j] * envelope * (2 - envelope);
      left[start + j] += v * (1 - pan);
      right[start + j] += v * (1 + pan);
    }
  };
}

function evening(play, seconds) {
  const unit = 0.334;
  for (let bar = 0; bar * 6 * unit < seconds; bar++) {
    const phrase = bar % letter.length;
    const [notes, theme] = letter[phrase];
    const melody = Math.floor(bar / letter.length) % 2 ? reply[phrase] : theme;
    const start = bar * 6 * unit;
    const lift = bar % 8 >= 4 ? 1.08 : 0.94;
    play(notes[0], start, 2.25, 0.154 * lift, -0.055);
    play(notes[1], start + 0.352, 1.64, 0.093, -0.26);
    play(notes[2], start + 0.653, 1.6, 0.082, 0.17);
    play(notes[bar % 2 ? 4 : 3], start + 1.03, 1.7, 0.08, 0.19);
    if (bar % 4 !== 3) play(notes[1], start + 1.66, 1.23, 0.057, -0.18);
    play(notes[3], start + 0.048, 2.53, 0.081 * lift, -0.32, "strings");
    play(notes[4], start + 0.11, 2.44, 0.067 * lift, 0.37, "strings");
    for (const [i, [step, key]] of melody.entries()) {
      play(
        key,
        start + step * unit + 0.009,
        2.36,
        (i === 0 ? 0.224 : 0.177) * lift,
        0.095,
      );
    }
  }
}

// Sparse calls over a minor pedal. The second four bars move the bass
// down under the repeated high note before resolving the suspended chord.
// prettier-ignore
const mist=[
 [[38,45,53,64],[[.5,69],[3,76]]],
 [[34,41,53,62],[[2.5,74],[4,69],[5,65]]],
 [[31,38,50,58],[[.5,67],[2,69],[4,74]]],
 [[33,40,49,55],[[3.5,73]]],
 [[38,45,53,64],[[.5,69],[3,76],[5,77],[6,76]]],
 [[36,43,52,62],[[2,74],[3.5,76],[5,67]]],
 [[34,41,50,57],[[.5,69],[2,74],[4,77]]],
 [[33,40,49,55],[[.5,76],[2,73]]]
];
function visitor(play, seconds) {
  const unit = 0.322;
  for (let bar = 0; bar * 8 * unit < seconds; bar++) {
    const [[bass, fifth, inner, high], calls] = mist[bar % mist.length];
    const distant = Math.floor(bar / mist.length) % 2;
    const start = bar * 8 * unit;
    play(bass, start, 3.07, 0.152, 0, "strings");
    play(inner, start + 0.025, 2.91, 0.097, 0.32, "strings");
    play(high, start + 0.227, 2.73, 0.09, -0.29, "strings");
    for (const [beat, amp] of [
      [0, 0.244],
      [1, 0.11],
      [3, 0.144],
      [4, 0.218],
      [6.5, 0.12],
    ]) {
      if (bar % 4 === 3 && beat > 3) break;
      play(
        beat === 3 || beat === 6.5 ? fifth : bass,
        start + unit * beat,
        0.59,
        amp,
        0,
        "pulse",
      );
    }
    for (const [i, [step, key]] of calls.entries()) {
      const time = start + step * unit;
      if (distant) {
        if (i !== 1) play(key - 12, time, 2.05, i ? 0.117 : 0.178, -0.135);
        play(key, time + unit, 2.37, 0.074, 0.22, "bell");
        continue;
      }
      play(key, time, 2.92, i ? 0.137 : 0.185, 0.19, "bell");
      play(key, time + 1.5 * unit, 1.94, 0.035, -0.45, "bell");
    }
    if (bar % 2) play(fifth + 12, start + 0.679, 1.55, 0.112, -0.1);
  }
}

// Eight bars of bass, inner voices and melody. Each melody note is placed
// on an eighth-note grid. Two bars can share a chord but have different calls.
// prettier-ignore
const pieces = [
 {name:"纸上冬天",mood:"遗憾",sound:"钢琴 · 低弦",use:"旧信与告别",tempo:63,lead:"piano",texture:"slow",
 chords:[[33,45,52,60],[41,48,57,60],[36,48,55,64],[40,47,55,62],[38,45,53,60],[33,48,52,59],[41,48,55,57],[40,47,56,62]],
 tune:[[0,72,1.5,71,3,69,6,64],[2,65,5,69],[.5,67,3,64,5,62],[1,59,3,64],[0,65,2.5,69,4,72,6,74],[0,72,3,71,5,69],[1,67,2,65,4,60],[0,64,3,68]]},
 {name:"远山初醒",mood:"希望",sound:"弦乐群 · 钢琴",use:"从失去到重建",tempo:85,lead:"piano",texture:"rise",
 chords:[[35,42,50,57],[31,43,50,59],[38,45,54,62],[33,45,52,61],[40,47,55,62],[31,43,50,59],[38,45,54,62],[33,45,52,61]],
 tune:[[0,66,2,69,3,71,6,74],[0,71,3,69,5,67],[0,66,1,69,4,74,5,76],[0,73,4,69],[0,67,2,71,3,74,6,76],[0,79,3,78,4,74],[0,78,2,76,5,74],[0,76,3,73,5.5,69]]},
 {name:"钟楼之后",mood:"悬疑",sound:"木琴 · 低音脉冲",use:"倒叙与反转",tempo:105,lead:"mallet",texture:"clock",
 chords:[[36,43,51,55],[36,43,49,55],[32,39,48,55],[31,38,47,53],[36,43,51,55],[34,41,50,56],[32,39,48,55],[31,38,47,50]],
 tune:[[.5,75,2,72,3,67,5.5,74],[.5,73,3,67,6,72],[1,68,2,72,3.5,75,6,79],[0,77,3,71],[.5,75,2,72,3,67,6,79],[.5,77,2.5,74,4,70,7,68],[0,67,3,72,5,68],[0,71,4.5,67]]},
 {name:"渡口月白",mood:"古风",sound:"竹笛音色 · 拨弦",use:"江南与乡愁",tempo:67,lead:"reed",texture:"river",
 chords:[[38,45,50,57],[36,43,52,55],[33,40,48,55],[38,45,50,57],[41,48,55,60],[36,43,52,55],[33,40,48,55],[38,45,50,57]],
 tune:[[.5,69,2,72,3,74,6,76],[0,74,2,72,4,67],[1,64,2,67,5,69],[0,62,3,69],[.25,72,2,74,3,76,6,79],[0,76,3,74,5,72],[1,69,3,67,5,64],[0,62,4,57]]},
 {name:"空庭雪",mood:"古风",sound:"弹拨 · 远钟",use:"古典短篇与留白",tempo:59,lead:"pluck",texture:"snow",
 chords:[[40,47,52,59],[38,45,50,57],[36,43,52,55],[35,42,50,57],[33,40,48,55],[36,43,52,59],[38,45,50,57],[40,47,52,59]],
 tune:[[0,64,3,67,4,71,5,74],[1,69,3,62],[0,67,4,64,5,62],[2,59,5,62],[0,64,1.5,69,3,74,6,76],[0,74,2,71,5,67],[1,69,4,62,6,67],[.5,64]]},
 {name:"玻璃星球",mood:"温暖",sound:"八音盒 · 轻柔电钢",use:"童年与童话",tempo:82,lead:"bell",texture:"waltz",beats:6,
 chords:[[41,48,57,60],[36,43,52,60],[38,45,53,60],[33,40,48,55],[34,41,50,57],[41,48,57,60],[31,38,50,58],[36,43,52,58]],
 tune:[[0,72,2,77,3,76,4,72],[0,67,3,72],[0,69,2,74,3,72,4,69],[0,64,2,67],[0,65,2,70,3,74,4,77],[0,76,2,72,4,69],[0,70,2,69,4,67],[0,64,2,67,3.5,72]]},
 {name:"雨巷蓝调",mood:"遗憾",sound:"爵士电钢 · 轻鼓刷",use:"夜读与独白",tempo:74,lead:"keys",texture:"jazz",
 chords:[[38,45,53,60],[31,38,53,59],[36,43,52,59],[33,40,49,55],[38,45,53,60],[31,38,53,59],[40,47,55,62],[33,40,49,55]],
 tune:[[1.28,65,2,69,3.28,72,5.28,76],[0,74,3.28,71,6,65],[0,64,1.28,67,2,71,5.28,69],[0,67,4,64],[1.28,65,2,69,4,72,6,76],[0,77,3.28,74,5.28,71],[0,67,2,71,3.28,74,6,71],[0,69,3.28,67,6,64]]},
 {name:"南风列车",mood:"轻快",sound:"木琴 · 切分节奏",use:"旅途与日常",tempo:108,lead:"mallet",texture:"travel",
 chords:[[43,50,59,62],[38,45,54,62],[40,47,55,62],[36,43,52,59],[33,40,48,55],[38,45,54,60],[43,50,59,62],[38,45,54,60]],
 tune:[[0,71,1,74,3,76,4,74,6,67],[0,69,3,66,6,62],[0,64,1,67,3,71,5,74,6,71],[0,67,3,64],[0,69,1,71,3,72,4,76,7,72],[0,74,3,69,5,66],[0,67,2,71,3,74,5,79,6,74],[0,69,2,66,4,62]]},
 {name:"灯火重燃",mood:"希望",sound:"低鼓 · 弦乐渐强",use:"抉择与结尾",tempo:96,lead:"keys",texture:"march",
 chords:[[33,40,48,55],[41,48,57,60],[36,43,52,60],[31,38,50,59],[38,45,53,60],[41,48,57,60],[36,43,52,60],[31,38,50,59]],
 tune:[[0,64,3,67,4,69,7,72],[0,72,4,69,6,65],[0,67,2,72,3,76,6,79],[0,74,3,71],[0,69,2,72,4,74,7,76],[0,77,3,76,4,72,6,69],[0,67,2,72,4,76,6,79],[0,74,3,72,4,71]]},
];

export const catalog = [
  {
    name: "晚风来信",
    mood: "温暖",
    sound: "钢琴 · 弦乐",
    use: "家书与重逢",
    tempo: 90,
  },
  {
    name: "雾中来客",
    mood: "悬疑",
    sound: "低弦 · 钟声",
    use: "未知与伏笔",
    tempo: 93,
  },
  {
    name: "海岸微光",
    mood: "轻快",
    sound: "合成器 · 琶音",
    use: "风景与旅行",
    tempo: 80,
  },
  ...pieces.map(({ name, mood, sound, use, tempo }) => ({
    name,
    mood,
    sound,
    use,
    tempo,
  })),
];

export const musicOptions = [
  ...catalog.map((t) => t.name),
  "我的音乐",
  "无配乐",
];

function arrangePiece(
  play,
  seconds,
  { tempo, beats = 8, texture, lead, chords, tune },
) {
  const unit = 30 / tempo;
  for (let bar = 0; bar * beats * unit < seconds; bar++) {
    const index = bar % chords.length,
      answer = Math.floor(bar / chords.length) % 2;
    const c = chords[index],
      line = tune[index];
    const lift = 0.91 + 0.022 * index + 0.06 * answer;
    const note = (beat, key, length, amp, pan = 0, voice = "piano") =>
      play(
        key,
        (bar * beats + beat) * unit,
        length * unit,
        amp * lift,
        pan,
        voice,
      );
    const pad = (amp) => {
      note(0, c[2], beats + 1, amp, -0.29, "strings");
      note(0.25, c[3], beats + 0.5, amp * 0.92, 0.32, "strings");
    };
    const bass = (amp, voice = "keys") => note(0, c[0], beats, amp, 0, voice);
    const keys = (beat, len, amp) => {
      note(beat, c[2], len, amp, -0.23, "keys");
      note(beat + 0.06, c[3], len, amp, 0.17, "keys");
    };
    const arp = (pattern, amp, voice = "piano") => {
      for (const [i, n] of pattern.entries())
        if (n)
          note(
            i,
            c[n],
            4,
            amp * (i % 2 ? 0.79 : 1),
            i % 2 ? 0.24 : -0.22,
            voice,
          );
    };
    const kick = (...times) =>
      times.forEach((t) => note(t, 36, 1.3, 0.16, 0, "kick"));
    const brush = (...times) =>
      times.forEach((t) => note(t, 60, 0.7, 0.042, 0.29, "brush"));
    switch (texture) {
      case "slow":
        bass(0.21, "strings");
        note(0.04, c[0], 6, 0.15);
        note(1.6, c[1], 4, 0.11, -0.21);
        keys(3, 5, 0.11);
        if (answer || index > 3) pad(0.06);
        if (index % 2 === 0) note(6, c[2], 3, 0.069, -0.23);
        break;
      case "rise":
        bass(0.185);
        pad(0.102);
        arp(
          answer ? [1, 2, 3, 2, 1, 3, 2, 3] : [0, 1, 2, 3, 0, 1, 3, 2],
          0.094,
        );
        if (index >= 4 || answer) note(4, c[0] + 12, 4, 0.13, -0.08);
        break;
      case "clock":
        bass(0.16, "strings");
        for (const i of [0, 1.5, 3, 4, 5.5, 6, 7])
          note(
            i,
            i === 3 || i === 6 ? c[1] : c[0],
            1.5,
            i % 4 === 0 ? 0.235 : 0.109,
            -0.05,
            "pulse",
          );
        note(0, c[2], 8, 0.12, -0.33, "strings");
        note(2, c[3], 6, 0.097, 0.32, "strings");
        brush(1, 3, 5, 7);
        if (answer) kick(0, 4);
        break;
      case "river":
        bass(0.18);
        note(0.1, c[1], 5, 0.13, -0.32, "pluck");
        note(2, c[2], 3, 0.1, -0.16, "pluck");
        note(4, c[1], 4, 0.131, 0.25, "pluck");
        note(5.5, c[3], 4, 0.081, 0.29, "pluck");
        if (index % 2 === 1) note(6, c[3] + 12, 3, 0.065, -0.3, "bell");
        if (answer) pad(0.074);
        break;
      case "snow":
        bass(0.17, "pluck");
        pad(0.104);
        note(2, c[1], 4, 0.157, -0.3, "pluck");
        if (index % 2 === 0) note(4, c[3] + 12, 6, 0.086, -0.34, "bell");
        if (index % 2 === 1 || answer) note(5, c[2], 4, 0.106, 0.27, "pluck");
        break;
      case "waltz":
        bass(0.183);
        keys(2, 2.8, 0.131);
        keys(4, 2.5, 0.106);
        if (index > 3 || answer) pad(0.071);
        note(1, c[1], 3, 0.081, -0.32, "keys");
        break;
      case "jazz":
        bass(0.155);
        note(4, c[1], 3.8, 0.173, -0.08, "keys");
        keys(0.08, 3.5, 0.123);
        keys(3.28, 2, 0.109);
        keys(6.12, 2, 0.092);
        kick(0, 4);
        brush(1.28, 2, 5.28, 6, 7.28);
        break;
      case "travel":
        bass(0.161);
        note(3, c[1], 2, 0.153, 0.09, "pulse");
        note(4, c[0] + 12, 2, 0.169, -0.02, "pulse");
        for (const i of [1, 2.5, 4.5, 6]) keys(i, 1.35, 0.118);
        kick(0, 3, 4);
        brush(1, 2, 3.5, 5, 6, 7);
        break;
      case "march":
        bass(0.19, "strings");
        pad(0.089);
        arp([1, 2, 3, 2, 1, 3, 2, 3], 0.093, "pluck");
        kick(0, 3, 4);
        if (index > 3 || answer) {
          kick(6);
          brush(1, 2, 5, 6, 7);
        }
        break;
    }
    for (let n = 0; n < line.length; n += 2) {
      const time = line[n],
        key = line[n + 1],
        gap = (line[n + 2] ?? beats) - time;
      const held = lead === "reed";
      note(
        time,
        key,
        held ? gap + 0.16 : 5,
        (held ? 0.146 : lead === "mallet" ? 0.29 : 0.205) *
          (n === 0 ? 1.09 : 0.94),
        0.12,
        lead,
      );
      // The second pass adds a lower counterpoint and delayed responses.
      if (answer && n % 4 === 0)
        note(time + 0.16, key - 12, 3, 0.105, -0.29, "keys");
      if ((answer || texture === "snow") && gap >= 2)
        note(time + 1.5, key, 3, 0.06, -0.36, held ? "pluck" : lead);
    }
  }
}

// Crossfeed with different room delays per channel. Leave headroom for AAC.
function finish(left, right, rate) {
  const a = Math.round(0.089 * rate),
    b = Math.round(0.117 * rate);
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    if (i >= a) left[i] += 0.23 * right[i - a];
    if (i >= b) right[i] += 0.21 * left[i - b];
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const scale = Math.min(1.52, 0.87 / peak);
  for (let i = 0; i < left.length; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }
}

export function score(name, out) {
  const left = out.getChannelData(0),
    right = out.getChannelData(1),
    rate = out.sampleRate;
  const play = instruments(left, right, rate);
  const piece = pieces.find((p) => p.name === name);
  if (piece) arrangePiece(play, left.length / rate, piece);
  else (name === "雾中来客" ? visitor : evening)(play, left.length / rate);
  finish(left, right, rate);
}

// Use only the local title and text, without sending a prompt or changing an
// existing project. The editor can always override this suggestion.
export function recommendMusic({ title = "", script = "", shots = [] }) {
  const known = new Map([
    ["飘", "远山初醒"],
    ["老人与海", "灯火重燃"],
    ["小王子", "玻璃星球"],
    ["骆驼祥子", "纸上冬天"],
    ["傲慢与偏见", "雨巷蓝调"],
    ["故乡", "渡口月白"],
  ]);
  const book = known.get(title.replace(/[《》]/g, "").trim());
  if (book) return book;
  const text =
    title + " " + (shots?.length ? shots.map((s) => s.line).join("") : script);
  for (const [rule, name] of [
    [/凶手|谋杀|案情|推理|敲门|罪证/, "钟楼之后"],
    [/悬疑|秘密|疑云|失踪|真相|陌生人/, "雾中来客"],
    [/古寺|长安|宫墙|江湖|剑客|王朝/, "空庭雪"],
    [/江南|乡愁|故乡|小舟|竹林|客栈/, "渡口月白"],
    [/童年|童话|精灵|星球|孩子们/, "玻璃星球"],
    [/黎明|希望|明天|重新开始|重建/, "远山初醒"],
    [/战争|抗争|拼搏|勇气|逆境/, "灯火重燃"],
    [/永别|告别|遗憾|离世|失去|离别/, "纸上冬天"],
    [/雨夜|咖啡|夜色|霓虹/, "雨巷蓝调"],
    [/旅行|列车|出发|夏日/, "南风列车"],
    [/海岸|海滩|海面/, "海岸微光"],
  ])
    if (rule.test(text)) return name;
  return "晚风来信";
}
