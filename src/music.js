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
    const attack = rate * (voice === "strings" ? 0.56 : 0.006);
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
  const arrange = name === "晚风来信" ? evening : visitor;
  arrange(play, left.length / rate);
  finish(left, right, rate);
}
