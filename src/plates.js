// Local landscape plates. All geometry is drawn once, before video encoding.
// Coordinates have a fixed 900-unit height and a responsive horizontal field.
export function drawPlate(
  canvas,
  { scene = "dawn", index = 0, title = "", seed = "" } = {},
) {
  const c = canvas.getContext("2d");
  const w = (900 * canvas.width) / canvas.height;
  const m = w / 2,
    fit = Math.min(1, w / 900);
  let state = 2166136261;
  for (const ch of [scene, index, title, seed].join("/"))
    state = Math.imul(state ^ ch.codePointAt(0), 16777619);
  function rnd(a = 0, b = 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return a + (b - a) * (state / 4294967296);
  }
  const PI = Math.PI;
  const { sin, cos } = Math;
  function setStops(g, colors) {
    colors.forEach((v, i) =>
      Array.isArray(v)
        ? g.addColorStop(v[0], v[1])
        : g.addColorStop(i / (colors.length - 1), v),
    );
    return g;
  }
  const grad = (y, until, ...colors) =>
    setStops(c.createLinearGradient(0, y, 0, until), colors);
  const side = (x, until, ...colors) =>
    setStops(c.createLinearGradient(x, 0, until, 0), colors);
  function box(x, y, width, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, width, h);
  }
  function sky(...colors) {
    box(0, 0, w, 900, grad(0, 900, ...colors));
  }
  function orb(x, y, r, color, ry = r, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, r, ry, angle, 0, 2 * PI);
    c.fillStyle = color;
    c.fill();
  }
  function glow(x, y, r, color) {
    const g = setStops(c.createRadialGradient(x, y, 0, x, y, r), [
      color,
      color.slice(0, 7) + "00",
    ]);
    box(x - r, y - r, r * 2, r * 2, g);
  }
  function shape(points, fill, stroke, width = 1) {
    let p;
    if (typeof points === "string") p = new Path2D(points);
    else {
      p = new Path2D();
      p.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2)
        p.lineTo(points[i], points[i + 1]);
    }
    if (fill) {
      c.fillStyle = fill;
      c.fill(p);
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke(p);
    }
    return p;
  }
  const line = (p, color, width) => shape(p, null, color, width);
  function here(x, y, scale, draw, sx = scale) {
    c.save();
    c.translate(x, y);
    c.scale(sx, scale);
    draw();
    c.restore();
  }
  function sparks(n, y1, y2, color, size = 1.5) {
    for (let i = 0; i < n; i++) {
      let x = rnd(0, w),
        y = rnd(y1, y2),
        s = rnd(0.28, size);
      box(x, y, s, s, color);
      if (i % 15 === 0) glow(x, y, 6 * s, color.slice(0, 7) + "42");
    }
  }
  function clouds(y, height, color, n = 24) {
    for (let i = 0; i < n; i++) {
      const x = rnd(-0.3 * w, w),
        a = rnd(y, y + height),
        l = rnd(60, 420),
        b = rnd(3, 26);
      const p = [x, a];
      for (let j = 1; j < 16; j++)
        p.push(x + (l * j) / 16, a - b * sin((j * PI) / 16) * rnd(0.55, 1));
      p.push(x + l, a + 1, x + l * 0.45, a + rnd(0, 4));
      shape(p, color);
    }
  }
  function sun(x, y, r, body = "#fff4b3") {
    glow(x, y, r * 4, "#ffbf598c");
    glow(x, y, r * 1.45, "#fff1a9a1");
    orb(x, y, r, body);
    orb(x, y, r * 0.87, "#ffefba71");
  }
  function flock(x, y, s = 1, amount = 7) {
    for (let i = 0; i < amount; i++) {
      const size = rnd(0.44, 1.3) * s;
      here(x + rnd(-90, 87) * s, y + rnd(-34, 34) * s, size, () => {
        c.rotate(rnd(-0.4, 0.4));
        shape(
          "M-16 -4 Q-5 -5 0 1 Q5 -7 15 -7 Q6 -5 1 4 L-1 4 Q-7 -2 -16 -4",
          "#30202b",
        );
      });
    }
  }
  function ridge(y, amp, fill, rough = 1) {
    const k = rnd(0, 7),
      j = rnd(0, 9);
    const top = (x) =>
      y +
      amp *
        (0.53 * sin(x / 117 + k) +
          0.21 * sin(x / 54 + j) +
          0.12 * sin(x / 24 + k) +
          0.06 * sin(x / 7));
    const p = [-5, 930];
    for (let x = -5; x < w + 7; x += 4) p.push(x, top(x) + rnd(-rough, rough));
    p.push(w + 8, 930);
    shape(p, fill);
    return top;
  }
  function tree(x, y, s, wood, leaf = wood, mirror = false, bare = false) {
    here(
      x,
      y,
      s,
      () => {
        // Recursively tapered twigs and small ragged masses of foliage.
        function stem(a, b, angle, length, r, depth) {
          const u = a + cos(angle) * length,
            v = b + sin(angle) * length;
          const dx = sin(angle) * r,
            dy = -cos(angle) * r;
          shape(
            [
              a - dx,
              b - dy,
              rnd(0.4, 0.6) * (u - a) + a - dx * 0.5,
              rnd(0.4, 0.6) * (v - b) + b - dy * 0.5,
              u - dx * 0.57,
              v - dy * 0.57,
              u + dx * 0.57,
              v + dy * 0.57,
              (u + a) / 2 + dx * 0.9,
              (v + b) / 2 + dy * 0.9,
              a + dx,
              b + dy,
            ],
            wood,
          );
          if (depth > 0) {
            for (const dir of [-1, 1])
              stem(
                u,
                v,
                angle + dir * rnd(0.25, 0.83),
                length * rnd(0.58, 0.85),
                r * 0.61,
                depth - 1,
              );
            if (depth > 3)
              stem(
                u,
                v,
                angle + rnd(-0.2, 0.16),
                length * 0.74,
                r * 0.55,
                depth - 1,
              );
          } else if (!bare) {
            for (let i = 0; i < 9; i++) {
              const X = u + rnd(-24, 24),
                Y = v + rnd(-13, 13),
                R = rnd(5, 19);
              orb(X, Y, R, leaf, R * 0.59, rnd(-0.28, 0.28));
              for (let k = 0; k < 8; k++)
                orb(
                  X + rnd(-R, R),
                  Y + rnd(-R * 0.67, R * 0.67),
                  rnd(0.8, 3.3),
                  leaf,
                  1.4,
                  rnd(-1, 1),
                );
            }
          }
        }
        shape("M-44 3 Q-12 -7 -10 -70 L8 -66 Q6 -7 49 3Z", wood);
        stem(0, 0, -1.65, 89, 14, 5);
      },
      mirror ? -s : s,
    );
  }
  function fir(x, y, h, color) {
    here(x, y, h / 100, () => {
      box(-1.4, -92, 2.8, 92, color);
      for (let i = 0; i < 12; i++) {
        const b = -100 + i * 6,
          r = 4 + i * 1.09;
        const p = [0, b - 3];
        for (let k = -7; k <= 7; k++) {
          const t = k / 7;
          p.push(
            t * r * rnd(0.8, 1.27),
            b + 12 + Math.abs(t) * 7 + rnd(-2.5, 2.5),
          );
        }
        shape(p, color);
      }
    });
  }
  function grass(x, y, h, col) {
    const r = rnd(-h * 0.54, h * 0.54);
    shape(
      [
        x,
        y,
        x + r * 0.4,
        y - h * 0.45,
        x + r,
        y - h,
        x + r * 0.47 + 1.3,
        y - h * 0.48,
        x + 2,
        y,
      ],
      col,
    );
  }
  function grasses(y, maxH, color) {
    for (let i = 0; i < w * 1.25; i++) {
      let x = rnd(0, w);
      const v = y(x) + rnd(0, 28);
      grass(x, v, rnd(2, maxH), color);
    }
  }
  function water(y, fill, highlight, x, rough = 1) {
    box(0, y, w, 900 - y, fill);
    for (let i = 0; i < w * 1.45; i++) {
      const t = rnd(),
        X = rnd(0, w),
        Y = y + t * (900 - y);
      box(
        X,
        Y,
        rnd(2, 12 + t * 65),
        rnd(0.8, 2.3 + t * 2) * rough,
        i % 2 ? "#b2d9d80e" : "#12142329",
      );
    }
    for (let i = 0; i < 480; i++) {
      const t = rnd(),
        r = 38 + 150 * t,
        Y = y + (900 - y) * t;
      box(
        x + (rnd() - rnd()) * r,
        Y,
        rnd(2, 13 + t * 36),
        rnd(0.6, 2.3),
        highlight,
      );
    }
  }
  function manor() {
    sky("#342038", "#9f3230", "#ef763e", "#ffc968", "#e8994c", "#452330");
    const X = m + w * 0.15,
      Y = 325;
    sun(X, Y, 101);
    clouds(180, 239, "#f6b1573d");
    clouds(30, 245, "#491c3228", 20);
    ridge(413, 43, "#bb5035", 3);
    ridge(453, 32, "#8d3d35", 8);
    ridge(483, 24, "#552533", 18);
    box(0, 518, w, 382, grad(518, 812, "#e97138", "#9b3128", "#441e29"));
    for (let i = 0; i < 14; i++) {
      const b = 518 + i * i * 1.6;
      shape(
        [0, b, m * 1.4, b + 4, w, b - 24, w, b + 1, m * 0.9, b + 8, 0, b + 11],
        i % 2 ? "#ffbe5b56" : "#420f2299",
      );
    }
    // Orange gravel lane curving towards the porch.
    here(
      m,
      0,
      1,
      () => {
        shape(
          "M-46 515 Q275 540 76 592 C-86 627 -219 633 -140 749 L60 752 Q-112 663 109 602 Q292 537 -46 515",
          "#f3af54",
        );
        line(
          "M-40 518 Q235 545 73 592 C-86 627 -219 633 -140 749",
          "#893129",
          4,
        );
      },
      fit,
    );
    const hX = m - w * 0.068,
      scale = Math.min(1, w / 718);
    tree(w * 0.85, 518, scale * 0.7, "#3b1723", "#502027");
    if (w < 775) tree(w * 0.047, 517, w / 646, "#211420", "#2e1725", true);
    here(hX, 520, scale, () => {
      const wall = grad(-222, 0, "#ffd295", "#f4b474", "#99533d");
      box(-166, -170, 336, 162, wall);
      for (const x of [-118, 121]) {
        box(x - 12, -258, 25, 69, "#45202b");
        box(x - 15, -260, 31, 9, "#251827");
        box(x + 8, -251, 5, 46, "#ef9662");
      }
      shape([-197, -163, -132, -231, 135, -231, 202, -163], "#361a27");
      for (let x = -148; x <= 149; x += 52) {
        for (let y = -149; y < -30; y += 74) {
          box(x - 1, y - 1, 29, 48, "#ffca7a");
          box(x, y, 27, 46, "#341d2a");
          box(x + 4, y + 4, 19, 38, rnd() < 0.45 ? "#fcc266" : "#a45f49");
          box(x + 12, y, 2, 46, "#321929");
          box(x, y + 21, 27, 3, "#351a26");
          for (let j = -1; j <= 1; j += 2)
            box(x + (j > 0 ? 29 : -9), y + 1, 7, 44, "#512332");
        }
      }
      box(-104, -164, 208, 157, grad(-164, 0, "#361723", "#8c4234"));
      box(-26, -81, 52, 74, "#361626");
      box(-17, -75, 34, 66, "#ffcd6d");
      box(-1, -76, 2, 66, "#411828");
      box(-23, -58, 44, 3, "#361626");
      for (let i = -3; i <= 3; i++)
        if (i) box(i * 27 - 5, -137, 11, 35, "#f6a84f");
      box(-101, -99, 202, 10, "#f1b978");
      for (let x = -100; x <= 100; x += 8) box(x, -111, 2, 14, "#f2b677");
      box(-102, -112, 206, 3, "#edbe83");
      for (const x of [-102, -65, -34, 34, 65, 102]) {
        box(
          x - 7,
          -163,
          14,
          151,
          side(x - 7, x + 7, "#a75d4c", "#f4ca89", "#ffebae"),
        );
        box(x - 11, -165, 22, 10, "#ffd78d");
        box(x - 10, -20, 20, 12, "#ffd18a");
      }
      box(-182, -172, 365, 10, "#ffda9e");
      shape([-129, -169, 0, -250, 129, -169], "#ffdfa0", "#562237", 4);
      shape([-101, -176, 0, -237, 101, -176], "#be6848");
      orb(0, -202, 16, "#f5c786");
      orb(0, -202, 12, "#52222a");
      for (let i = 0; i < 4; i++)
        box(
          -131 - i * 4,
          -10 + i * 4,
          262 + i * 8,
          3,
          i % 2 ? "#7e3a2b" : "#f8bb6d",
        );
      for (let i = 0; i < 34; i++)
        orb((i % 2 ? 1 : -1) * rnd(108, 228), -7, rnd(5, 25), "#421f28");
    });
    if (w >= 775)
      tree(w * 0.065, 551, Math.min(1.67, w / 673), "#211420", "#2e1725", true);
    tree(w * 0.995, 571, scale * 1.16, "#251421", "#36121f");
    glow(X, Y, 233, "#f69b483a");
    flock(m - 0.05 * w, 183, fit * 0.91, 5);
    const ground = ridge(708, 69, "#291623");
    grasses(ground, 59, "#291623");
    ridge(797, 58, "#110f18", 5);
  }
  function curtain() {
    sky("#88512d", "#ffb94e", "#ffdf81", "#edaa3c", "#5d321f");
    const xSun = w * 0.655;
    sun(xSun, 282, 118);
    clouds(199, 158, "#ffe6998f", 17);
    ridge(396, 52, "#d78036", 8);
    ridge(433, 38, "#995128", 17);
    ridge(474, 32, "#67602a", 11);
    tree(w * 0.764, 546, 1.12 * fit, "#513624", "#58441e", true);
    tree(w * 0.438, 520, 0.73 * fit, "#8c431a", "#796320");
    ridge(522, 29, grad(520, 700, "#d7962c", "#714119", "#3a241c"), 5);
    for (let j = 0; j < 370; j++) {
      let x = rnd(0, w),
        y = rnd(295, 541);
      orb(x, y, rnd(1, 9), j % 3 ? "#fff8b03f" : "#ffdf7679");
    }
    const width = Math.min(194, w * 0.235);
    for (let j = -4; j < 5; j++) {
      const x = xSun + (j + 0.5) * width;
      box(
        x - 9,
        0,
        18,
        657,
        side(x - 9, x + 9, "#ad7738", "#3e291c", "#482b1b", "#ecbb62"),
      );
    }
    for (const y of [152, 391, 594]) {
      box(
        0,
        y,
        w,
        18,
        grad(y, y + 18, "#e7a64b", "#4c2c1e", "#341e15", "#714019"),
      );
    }
    box(0, 616, w, 300, grad(613, 675, "#df9245", "#2a1c16", "#19151c"));
    glow(xSun, 292, 286, "#fff6b5ba");
    for (let i = 0; i < 16; i++) {
      const x = rnd(-0.6 * w, w);
      shape(
        [xSun, 281, x, 786, x + rnd(5, 168), 786],
        grad(291, 780, "#ffe9a930", "#ffe7a00a"),
      );
    }
    // Broad folds converge in a gold tieback, then fan out over the sill.
    for (const dir of [1, -1]) {
      const W = dir === 1 ? w * 0.39 : w * 0.105;
      here(
        dir === 1 ? 0 : w,
        0,
        1,
        () => {
          for (let j = 9; j >= 0; j--) {
            const t = j / 9,
              x = t * W;
            const seam = new Path2D();
            seam.moveTo(x * 1.64, -12);
            seam.bezierCurveTo(x * 1.61, 111, x * 1.16, 274, x, 377);
            seam.bezierCurveTo(x * 1.1, 489, x * 1.48, 618, x * 1.58, 912);
            seam.lineTo(-1, 912);
            seam.lineTo(-1, -12);
            c.fillStyle =
              j % 2
                ? grad(
                    0,
                    756,
                    "#2a6151",
                    "#337450",
                    "#0c372f",
                    "#0e4832",
                    "#0d211e",
                  )
                : grad(
                    0,
                    700,
                    "#091f20",
                    "#113b2a",
                    "#052321",
                    "#16381e",
                    "#0a1b17",
                  );
            c.fill(seam);
            c.strokeStyle = j === 9 ? "#e9bf66" : "#7b9d5c71";
            c.lineWidth = j === 9 ? 4 : 1.2;
            c.stroke(seam);
            if (j % 2) {
              const ridge = new Path2D();
              ridge.moveTo((x - W * 0.036) * 1.64, -12);
              ridge.bezierCurveTo(
                x * 1.52,
                111,
                x * 1.12,
                274,
                x - W * 0.025,
                377,
              );
              ridge.bezierCurveTo(x * 1.08, 489, x * 1.43, 618, x * 1.54, 912);
              c.lineWidth = W * 0.035;
              c.strokeStyle = "#c7ed9b25";
              c.stroke(ridge);
            }
          }
          box(0, 0, W * 0.87, 900, side(0, W * 0.87, "#041618e0", "#05201b00"));
        },
        dir,
      );
    }
    const tie = w * 0.39,
      L = tie * 0.97;
    for (let j = 0; j < 3; j++) {
      const y = (t) => 415 + 12 * j - 58 * t + 13 * sin(t * PI);
      const points = [];
      for (let u = -4; u <= L + 5; u += 2) points.push(u, y(u / L));
      line(points, "#522a0d", 13);
      line(points, "#ce8730", 9);
      for (let u = 0; u < L; u += 6)
        line([u - 2, y(u / L) + 2, u + 2, y(u / L) - 4], "#ffe790", 2.8);
    }
    here(L, 363, Math.min(1.14, w / 478), () => {
      const gold = side(
        -29,
        30,
        "#552616",
        "#c37525",
        "#ffdc73",
        "#7b3514",
        "#df9134",
      );
      for (let j = 0; j < 4; j++) {
        const path = new Path2D();
        path.moveTo(-4, j * 6);
        path.bezierCurveTo(24, 5 + j * 3, 26, 56, 8, 75);
        c.strokeStyle = j % 2 ? "#934111" : "#ffce58";
        c.lineWidth = 4;
        c.stroke(path);
      }
      here(9, 74, 1, () => {
        for (let i = 0; i < 79; i++) {
          const x = rnd(-26, 26),
            y = rnd(122, 138);
          line(
            [x * 0.68, 36, x * 0.8, 79, x * 1.21, y],
            i % 3 === 0 ? "#ffce60" : "#9c591a",
            2,
          );
        }
        orb(0, 8, 19, gold, 26);
        orb(0, 34, 25, gold, 13);
        for (const [y, r] of [
          [-12, 12],
          [-4, 16],
          [17, 19],
          [23, 19],
          [41, 26],
          [47, 25],
        ]) {
          box(-r, y, r * 2, 5, gold);
          box(-r, y, r * 2, 1, "#ffcf6a");
        }
      });
    });
    sparks(360, 63, 589, "#ffeb957e", 2.3);
  }
  function ball() {
    const green = index === 2;
    sky("#160f19", "#642331", "#cd6a36", "#e99a52", "#48212a", "#140f19");
    const s = Math.min(1.18, w / 590);
    const span = 114 * s;
    for (let k = -10; k <= 10; k++) {
      const x = m + k * span;
      if (x < -span || x > w + span) continue;
      here(x, 578, s, () => {
        shape(
          "M-48 0 L-48 -199 A48 48 0 0 1 48 -199 L48 0Z",
          grad(-237, 0, "#a84830", "#ffc871", "#ffe19d"),
          "#692827",
          7,
        );
        for (const x of [-23, 0, 23]) box(x - 1, -213, 3, 216, "#943b2b");
        for (let y = -197; y < 0; y += 40) box(-48, y, 96, 3, "#783027");
        for (let a = PI; a < 2 * PI; a += PI / 6)
          line([0, -197, 45 * cos(a), -197 + 45 * sin(a)], "#783027", 3);
      });
    }
    box(0, 577, w, 325, grad(577, 770, "#9c4330", "#3c1a24", "#150f18"));
    for (let i = 0; i < 600; i++)
      box(
        m + (rnd() - rnd()) * 410,
        rnd(580, 815),
        rnd(1, 50),
        rnd(0.5, 2.7),
        "#ffd58833",
      );
    for (let k = -15; k < 16; k++)
      line([m + k * 89, 577, m + k * 314, 890], "#461323cd", 1.4);
    glow(m, 368, 317, "#ffda8594");
    // The proscenium and the draped velvet folds.
    for (const dir of [-1, 1])
      here(
        dir < 0 ? w : 0,
        0,
        1,
        () => {
          const W = w * 0.41;
          const curtain = shape(
            [
              0,
              0,
              W,
              0,
              W * 0.9,
              127,
              W * 0.68,
              249,
              W * 0.37,
              391,
              W * 0.59,
              613,
              W * 0.8,
              750,
              0,
              770,
            ],
            green ? "#0b392a" : "#630e26",
          );
          c.save();
          c.clip(curtain);
          for (let j = 14; j >= 0; j--) {
            const f = j / 14;
            let x = W * f;
            const p = new Path2D();
            p.moveTo(x + W * 0.17, 0);
            p.quadraticCurveTo(x * 0.76 + W * 0.13, 252, x * 0.37, 398);
            p.quadraticCurveTo(x * 0.85, 676, x, 778);
            p.lineTo(0, 780);
            p.lineTo(0, 0);
            c.fillStyle = green
              ? j % 2
                ? grad(0, 693, "#124636", "#398656", "#214933", "#092119")
                : grad(0, 760, "#051f1d", "#0f3a26", "#09161c")
              : j % 2
                ? grad(0, 693, "#ab1327", "#ea3e2d", "#97221e", "#460c20")
                : grad(0, 760, "#420e23", "#8a0d1c", "#47081b");
            c.fill(p);
          }
          box(
            0,
            0,
            W,
            763,
            green
              ? side(0, W, "#041310fa", "#16281839", "#f2b4390d")
              : side(0, W, "#100a13fa", "#2d071859", "#eb3b1b05"),
          );
          c.restore();
          for (let i = 0; i < 4; i++)
            line([0, 397 + 5 * i, W * 0.41, 370 + 6 * i], "#c78842", 3);
          line([W * 0.38, 383, W * 0.43, 451], "#f1b048", 5);
          orb(W * 0.43, 452, 10, "#edb749");
          shape(
            [W * 0.4, 456, W * 0.45, 456, W * 0.49, 502, W * 0.4, 502],
            "#d48631",
          );
        },
        dir,
      );
    here(m, 302, s, () => {
      const gold = grad(-240, 200, "#ffce6d", "#511c1c", "#cb7426", "#5f241d");
      for (let k = 0; k < 16; k++) {
        const y = -122 - k * 21;
        c.beginPath();
        c.ellipse(0, y, 5, 14, 0, 0, PI * 2);
        c.lineWidth = 3;
        c.strokeStyle = "#b37a3a";
        c.stroke();
      }
      for (let y = -127; y < 121; y += 7) {
        const r = 12 + 7 * cos(y * 0.093);
        orb(0, y, r, gold, 9);
      }
      function drop(x, y, size) {
        here(x, y, size, () => {
          shape([0, 0, 5, 14, 0, 27, -5, 14], "#ffe2a5", "#a35b29", 0.9);
          shape([0, 1, 5, 14, 0, 27], "#d98231");
        });
      }
      for (let layer = 0; layer < 2; layer++)
        for (let dir of [-1, 1]) {
          here(
            0,
            layer ? -65 : 50,
            layer ? 0.72 : 1,
            () => {
              for (let i = 4; i >= 1; i--) {
                let x = i * 39,
                  y = -64 + i * 15;
                const p = new Path2D();
                p.moveTo(0, 2);
                p.bezierCurveTo(40, 13, x - 20, y + 108, x, y);
                c.strokeStyle = "#612224";
                c.lineWidth = 7;
                c.stroke(p);
                c.strokeStyle = "#f7ae44";
                c.lineWidth = 3;
                c.stroke(p);
                for (let j = 1; j < 13; j++)
                  orb(
                    (x * j) / 13,
                    -129 + (y + 137) * sin((j * PI) / 26),
                    2.8,
                    "#ffe1a1",
                  );
                drop(x - 16, y + 38, 0.97);
                drop(x - 5, y + 20, 0.72);
                box(x - 4, y - 27, 8, 29, "#fff1bd");
                glow(x, y - 34, 39, "#ffc24b98");
                orb(x, y - 36, 4.7, "#fffbd3", 10);
                orb(x, y, 15, gold, 5);
              }
            },
            dir * (layer ? 0.72 : 1),
          );
        }
      for (let j = -6; j <= 6; j++) {
        const x = j * 12,
          y = 98 + cos(j * 0.24) * 41;
        line([x, 95, x, y], "#ffc971", 2);
        drop(x, y, 1.12);
      }
      orb(0, 96, 81, side(-81, 81, "#6a2719", "#ffd67c", "#a45023"), 9);
      drop(0, 164, 1.27);
    });
    sparks(270, 110, 619, "#ffe4969e", 2.4);
    for (let x = 0; x < w; x += 17) box(x, 563, 6, 49, "#38121f");
    box(0, 558, w, 8, "#48131d");
    box(0, 604, w, 9, "#280f1b");
  }
  function roofs(y, size, wall, lit, light, trim) {
    for (let x = -120; x < w;) {
      let b = y + rnd(-61, 32) * size,
        r = rnd(34, 98) * size;
      const roof = rnd(22, 66) * size;
      box(x, b, r, 910 - b, wall);
      box(x + r * 0.7, b - roof - 6, 9 * size, roof + 10, wall);
      shape([x - 6, b + 2, x + r * 0.58, b - roof, x + r + 5, b + 2], wall);
      line([x - 6, b, x + r * 0.58, b - roof, x + r + 4, b], trim, 2 * size);
      for (let u = x + 6 * size; u < x + r - 8 * size; u += 15 * size) {
        for (let j = 0; j < 5; j++) {
          if (rnd() < lit) {
            box(u, b + (9 + j * 25) * size, 6 * size, 12 * size, light);
            box(u, b + (12 + j * 25) * size, 6 * size, 1.8 * size, wall);
          }
        }
      }
      x += r - 0.5;
    }
  }
  function ember() {
    sky("#190f22", "#672333", "#f1481d", "#ffb732", "#a62818", "#1e0f1b");
    const blazeX = m + w * 0.09;
    for (let i = 0; i < 11; i++) {
      let X = rnd(-0.24 * w, w),
        H = rnd(80, 480);
      for (let j = 0; j < 40; j++) {
        const t = j / 40,
          u = X + H * t * 0.79 + rnd(-34, 28),
          v = 390 - H * t + rnd(-21, 26),
          r = 24 + t * 112;
        orb(u, v, r, i % 2 ? "#3512267e" : "#30102175", r * 0.85);
        orb(u + 28, v + 8, r * 0.9, "#160f1d5f", r * 0.81);
      }
    }
    glow(blazeX, 435, 368, "#ff5027eb");
    roofs(406, 0.55, "#99231f", 0.48, "#ffb636", "#fc7134");
    for (let i = 0; i < 340; i++) {
      let x = rnd(-12, w + 16),
        b = rnd(432, 515);
      const h =
        rnd(46, 111) +
        Math.max(0, 152 - Math.abs(x - blazeX) * 0.64) * rnd(0.6, 1.24);
      here(
        x,
        b,
        h / 100,
        () => {
          c.rotate(0.23);
          shape(
            "M-24 5 Q-25 -28 -15 -49 Q-17 -29 -9 -31 Q-16 -76 7 -104 Q1 -90 10 -68 Q14 -56 10 -41 Q22 -55 19 -72 Q46 -18 17 5",
            grad(-104, 0, "#ff481119", "#ff8a21bb", "#fffebc"),
          );
        },
        rnd(0.44, 0.99),
      );
    }
    glow(blazeX, 422, 153, "#fff792f0");
    roofs(484, 0.98, "#541721", 0.62, "#ff8b29", "#ff8738");
    here(m - w * 0.145, 478, Math.min(1, w / 590), () => {
      box(-32, -148, 64, 180, "#35131f");
      for (let x = -17; x <= 17; x += 17) {
        box(x - 5, -137, 10, 34, "#f75322");
        orb(x, -137, 5, "#f75322");
      }
      box(-40, -151, 80, 10, "#2a101b");
      box(-38, -98, 76, 8, "#2a101b");
      shape([-37, -148, -15, -183, 0, -270, 16, -185, 38, -148], "#361020");
      line([0, -270, 16, -185, 38, -148], "#fb7a28", 2);
      orb(0, -61, 17, "#fd8837");
      line([0, -77, 0, -60, 10, -53], "#451021", 4);
    });
    roofs(564, 1.46, "#1c111c", 0.24, "#ff7a21", "#b83924");
    tree(w * 0.041, 590, 1.36 * fit, "#160e17", undefined, true, true);
    tree(w * 0.978, 656, 1.13 * fit, "#160e17", undefined, false, true);
    for (let j = 0; j < 764; j++) {
      const h = rnd(13, 639),
        l = rnd(1, 9);
      orb(
        rnd(0, w),
        h,
        l,
        h < 320 ? "#ec6925b5" : "#ffb33ace",
        rnd(0.35, 1.5),
        rnd(-1.27, -0.48),
      );
    }
  }
  function earth() {
    sky("#102128", "#415442", "#d1a04a", "#ffe594", "#722419", "#101a1d");
    sun(m, 422, 158, "#fff0a6");
    for (let j = 0; j < 57; j++) {
      const x = rnd(-w, w * 2);
      shape(
        [m, 480, x, 0, x + rnd(5, 76), 0],
        grad(0, 480, "#ffe67f00", "#ffe67f25", "#fff8ba03"),
      );
    }
    ridge(466, 43, "#c6732c", 5);
    ridge(494, 42, "#8f3720", 5);
    const ground = (x) =>
      525 + Math.min(96, (x - m) ** 2 / 691) + 4 * sin(x / 19) + 2 * sin(x / 4);
    const p = [-2, 931];
    for (let x = -2; x < w + 8; x += 4) p.push(x, ground(x) + rnd(-6, 5));
    p.push(w + 7, 931);
    shape(p, grad(522, 700, "#c35225", "#641e18", "#230f17"), "#ffb338", 2);
    for (let i = 0; i < w * 1.9; i++) {
      const x = rnd(0, w),
        y = ground(x) + rnd(1, 153),
        r = rnd(2, 18);
      const points = [
        x - r,
        y,
        x - r * 0.45,
        y - r * 0.58,
        x + r * 0.58,
        y - r * 0.53,
        x + r,
        y - 1,
        x + r * 0.75,
        y + r * 0.3,
        x - r * 0.3,
        y + r * 0.41,
      ];
      shape(points, i % 3 ? "#45171a93" : "#240f1888");
      line(
        points.slice(0, 6),
        y < ground(x) + 14 ? "#ff9c33ae" : "#f1662744",
        rnd(0.48, 2),
      );
    }
    sparks(468, 27, 580, "#ffeb96c0", 2.1);
    here(m, 526, Math.min(1.11, w / 552), () => {
      shape(
        "M-9 3 C8 -85 -58 -145 11 -271 C-40 -151 19 -97 8 4",
        side(-22, 4, "#364117", "#161f14", "#555322"),
        "#643516",
        1.6,
      );
      function leaf(x, y, s, a, dir) {
        here(
          x,
          y,
          s,
          () => {
            c.rotate(a);
            const outline = shape(
              "M0 0 Q28 -103 195 -99 C147 -33 122 29 0 0",
              grad(-117, 19, "#ffce4e", "#979534", "#414d21", "#10271a"),
              "#ffe273",
              3,
            );
            c.clip(outline);
            shape(
              "M-4 2 Q91 -60 196 -99 L200 40 L-1 40",
              grad(-101, 25, "#c8b33a", "#69721f", "#182418"),
            );
            for (let k = 0; k < 17; k++) {
              const x = k * 11,
                y = -0.668 * x + 0.00083 * x * x;
              line([x, y, x + 11, y - 22, x + 44, y - 52], "#fff8a63f", 1.4);
              line([x, y, x + 33, y + 6, x + 69, y + 1], "#ffdd774d", 1.5);
            }
            line("M0 0 Q91 -60 196 -99", "#ffdf72", 2.8);
            for (let i = 0; i < 700; i++)
              orb(rnd(0, 198), rnd(-105, 12), rnd(0.5, 1.4), "#ffe79327");
          },
          s * dir,
        );
      }
      leaf(-16, -172, 1, -0.14, -1);
      leaf(-8, -230, 1.12, -0.12, 1);
      leaf(11, -263, 0.45, -0.78, -1);
      for (const [x, y, r] of [
        [-121, -207, 8],
        [129, -362, 6],
        [98, -336, 4],
      ]) {
        orb(x, y, r, "#263b27");
        orb(x + 2, y + 2, r * 0.78, "#bec464");
        orb(x - 2, y - 3, r * 0.37, "#fffcd0");
      }
      for (let j = 0; j < 34; j++)
        orb(rnd(-34, 31), rnd(1, 16), rnd(3, 10), "#411318", 5);
    });
  }
  function letter() {
    sky("#160e1e", "#472733", "#613124", "#1f111d");
    for (let x = 0; x < w; x += 23) {
      const y = rnd(0, 136);
      box(x, y, 21, 433 - y, rnd() > 0.5 ? "#1b1321" : "#2b121a");
      for (const b of [y + 22, y + 35, 362, 368]) box(x, b, 21, 3, "#9651276e");
    }
    box(0, 414, w, 500, grad(414, 765, "#55291c", "#38151e", "#170e19"));
    for (let i = 0; i < 639; i++)
      box(rnd(-60, w), rnd(426, 850), rnd(10, 186), rnd(0.6, 1.8), "#ffb0471c");
    const s = Math.min(w / 663, 1.16),
      xLamp = m - 132 * s;
    glow(xLamp, 323, 411, "#ff892291");
    orb(xLamp, 447, 278, "#ff953127", 39);
    here(xLamp, 437, s, () => {
      const metal = side(
        -77,
        76,
        "#5a2419",
        "#a75725",
        "#321716",
        "#1a0c12",
        "#e27924",
      );
      line("M-61 -182 C-142 -435 139 -424 61 -182", "#170f15", 6);
      line("M-66 -182 C-147 -437 139 -424 61 -182", "#e4994f", 2);
      shape(
        "M-46 -22 Q-87 -54 -44 -191 L44 -191 Q88 -53 46 -22",
        grad(-208, -21, "#af3816", "#ff9619", "#fff7a9", "#ea6420"),
        "#ffffbd",
        4,
      );
      for (let dir of [-1, 1])
        here(
          0,
          0,
          1,
          () => {
            line(
              "M23 -217 Q85 -215 76 -157 L76 -55 Q75 -29 47 -23",
              "#321413",
              13,
            );
            line(
              "M23 -217 Q85 -215 76 -157 L76 -55 Q75 -29 47 -23",
              "#f58e36",
              2,
            );
            line([65, -183, -56, -39], "#68250b", 2);
            line([44, -167, 52, -95], "#fffcccac", 4);
          },
          dir,
        );
      for (const [y, r, h] of [
        [-6, 76, 21],
        [-24, 63, 12],
        [-37, 31, 10],
        [-196, 67, 17],
        [-213, 46, 13],
        [-228, 37, 12],
        [-246, 26, 15],
        [-261, 29, 7],
      ]) {
        box(-r, y - h, r * 2, h + 4, metal);
        orb(0, y - h, r, metal, 6);
        orb(0, y, r, metal, 6);
        box(-r, y, r * 2, 1, "#d8802d");
      }
      glow(0, -99, 145, "#ffb92894");
      shape(
        "M-10 -48 Q-32 -92 -1 -141 Q-2 -121 11 -104 Q28 -75 9 -48",
        "#fffec9",
      );
    });
    here(m + 74 * s, 504, s, () => {
      c.rotate(-0.155);
      c.transform(1, 0, 0.45, 0.8, 0, 0);
      box(-169, -103, 356, 233, "#1e0d18bb");
      box(
        -174,
        -110,
        348,
        220,
        side(-174, 175, "#ffda81", "#e59b50", "#c47837"),
      );
      shape([-174, 110, 0, -29, 174, 110], "#e9ac5f", "#965526", 2);
      shape([-174, -110, 0, 38, 174, -110], "#60311761");
      shape(
        [-174, -110, 0, 26, 174, -110],
        grad(-110, 26, "#ffe19d", "#ffc876"),
        "#b37130",
        2,
      );
      for (let i = 0; i < 19; i++)
        orb(27 * cos(i * 0.33), 18 + 25 * sin(i * 0.33), rnd(7, 14), "#771018");
      orb(0, 18, 28, "#b92519");
      orb(0, 18, 22, "#72101f");
      orb(0, 18, 19, "#a51d18");
      line("M-12 6 Q-1 -3 13 6", "#ed5f29", 2);
    });
    sparks(125, 97, 543, "#ffbb50ae", 2);
  }
  function window() {
    sky("#101724", "#183347", "#296071", "#c59d74", "#132438");
    const lightX = m + w * 0.19;
    glow(lightX, 302, 235, "#fbd69663");
    roofs(416, 0.76, "#213647", 0.31, "#ffbb69", "#85401d");
    roofs(484, 1.21, "#101e31", 0.25, "#f78d49", "#50323b");
    for (let i = 0; i < 155; i++) {
      const x = rnd(0, w),
        y = rnd(378, 529),
        r = rnd(2, 16);
      orb(x, y, r, i % 2 ? "#ffb8644a" : "#689bad40");
      glow(x, y, r * 2.4, "#f9a24d67");
    }
    box(0, 0, w, 583, grad(0, 582, "#2359711f", "#34637d46", "#3a60804f"));
    for (let i = 0; i < w * 1.75; i++) {
      const x = rnd(-26, w + 50),
        y = rnd(-22, 583),
        r = rnd(0.55, 2.75);
      line([x, y, x - r * 6, y + 14 * r], "#c8f7fc33", 0.94);
      orb(x, y, r, "#051e2c6f", r * 1.55, 0.34);
      orb(x + 0.27 * r, y + r * 0.55, r * 0.58, "#d1f8f898");
    }
    for (let j = 0; j < 49; j++) {
      let x = rnd(0, w),
        y = rnd(-20, 430),
        p = [x, y];
      for (let i = 0; i < 12; i++) {
        x += rnd(-5, 4);
        y += rnd(2, 10);
        p.push(x, y);
      }
      line(p, "#bef3f559", 1.4);
      orb(x, y, 2, "#eaf8fbaf", 4);
    }
    const span = Math.min(412, w * 0.46);
    for (let i = -4; i < 4; i++) {
      const x = m + (i + 0.5) * span;
      box(x - 10, 0, 27, 600, "#08111d");
      box(x - 9, 0, 2, 600, "#c9d7d57c");
      box(x + 11, 0, 5, 600, "#365463");
    }
    for (const y of [93, 324, 563]) {
      box(0, y, w, 21, "#0c1523");
      box(0, y, w, 3, "#577c8e");
      box(0, y + 15, w, 4, "#1f3140");
    }
    box(0, 583, w, 325, grad(583, 746, "#416577", "#150f1d", "#110d17"));
    for (let i = 0; i < 200; i++)
      box(rnd(-12, w), rnd(587, 691), rnd(1, 94), rnd(0.6, 2), "#dedabf2f");
    here(m - span * 0.05, 598, Math.min(1.1, w / 665), () => {
      orb(3, 0, 128, "#0b101ee1", 18);
      orb(0, -4, 114, "#a4b7b6", 14);
      orb(0, -1, 111, "#182633", 13);
      line("M59 -96 C132 -121 103 -29 52 -36", "#7896a0", 17);
      line("M59 -96 C132 -121 103 -29 52 -36", "#1b2e3a", 12);
      shape(
        "M-73 -110 Q-69 -14 -43 -4 Q-2 7 43 -4 Q69 -14 73 -110",
        side(-77, 74, "#738990", "#263746", "#213444", "#426777", "#e3ae61"),
      );
      orb(0, -110, 73, "#edc588", 12);
      orb(0, -109, 70, "#152130", 10);
      orb(2, -106, 64, "#45251e", 7);
      for (let i = 0; i < 33; i++) {
        let x = rnd(-41, 43);
        const p = [x, -111];
        for (let j = 0; j < 60; j++)
          p.push(x + sin(j * 0.18 + i * 0.12) * 14 - j * 0.6, -111 - j * 3);
        line(p, grad(-291, -111, "#ffffff00", "#d8eff920"), 3);
      }
    });
  }
  function dawn() {
    sky("#173844", "#77968b", "#ffd88a", "#ffb348", "#b35423", "#522427");
    const xSun = m + w * 0.071;
    sun(xSun, 356, 96);
    clouds(87, 213, "#ffeac734", 17);
    clouds(298, 128, "#fff69a4a", 11);
    ridge(407, 52, "#dd853c", 2);
    ridge(427, 36, "#bb5934", 3);
    ridge(469, 43, "#773835", 6);
    const ground = ridge(
      488,
      24,
      grad(461, 757, "#ffc74c", "#d17a26", "#652229"),
      2,
    );
    for (let i = 0; i < 140; i++) {
      const x = rnd(-0.1 * w, w);
      shape(
        [
          x,
          ground(x),
          x + 9,
          ground(x),
          x * 3.5 - m * 2.5 + rnd(20, 60),
          917,
          x * 3.5 - m * 2.5,
          917,
        ],
        i % 3 ? "#76311959" : "#ffbf553a",
      );
    }
    glow(xSun, 404, 243, "#ffcd5da6");
    here(
      m,
      483,
      1,
      () => {
        shape(
          "M8 0 Q-219 29 28 61 C179 78 176 107 13 141 C-247 199 -229 243 -421 420 L85 420 C-109 268 -16 211 89 164 C247 97 165 70 28 53 Q-190 29 8 0",
          grad(0, 284, "#ffdf75", "#ffcd6b", "#c37b4e"),
        );
        line(
          "M8 0 Q-214 29 28 60 C183 78 176 107 13 141 C-247 199 -229 243 -421 420",
          "#833928",
          2,
        );
        line(
          "M15 56 C186 78 189 117 48 150 C-142 190 -170 260 -298 420",
          "#c9813d",
          7,
        );
      },
      fit,
    );
    tree(0.225 * w, 516, Math.min(0.81, w / 940), "#5a3022", "#552b20");
    tree(w * 0.865, 495, fit * 0.47, "#8e4224", "#773d23", true);
    flock(m - 0.099 * w, 201, 0.7 + fit * 0.4);
    for (let i = 0; i < 200; i++) {
      const x = rnd(0, w),
        y = rnd(490, 710);
      if (Math.abs(x - m) > w * 0.25) grass(x, y, rnd(12, 63), "#7a3b1c8f");
    }
    for (let j = 0; j < 18; j++) {
      const x = rnd(0, w);
      if (Math.abs(x - m) > w * 0.3)
        here(x, 700, rnd(0.68, 1), () => {
          c.rotate(rnd(-0.55, 0.55));
          line([0, 0, 0, -208], "#53221b", 1.7);
          for (let k = 0; k < 12; k++)
            orb(
              k % 2 ? -4 : 4,
              -160 - k * 4,
              3,
              "#95411e",
              8,
              k % 2 ? -0.48 : 0.48,
            );
        });
    }
  }
  function boat() {
    sky("#152638", "#675169", "#e87546", "#f8ab5d", "#1c2139");
    const sx = m - w * 0.093;
    sun(sx, 281, 91);
    clouds(134, 210, "#f2985733", 25);
    clouds(24, 180, "#29213724", 18);
    ridge(363, 34, "#ad4840", 2);
    ridge(386, 28, "#622e3b", 3);
    for (const dir of [1, -1]) {
      here(
        dir === 1 ? 0 : w,
        0,
        1,
        () => {
          const p = [-6, 431, -6, 288];
          for (let x = 0; x < w * 0.36; x += 4)
            p.push(
              x,
              315 + (91 * x) / (w * 0.36) + 11 * sin(x / 42) + rnd(-5, 4),
            );
          p.push(w * 0.36, 426);
          shape(p, "#292539");
          for (let i = 0; i < 40; i++) {
            const x = rnd(0, w * 0.27);
            box(
              x,
              342 + (81 * x) / (w * 0.36) + rnd(0, 20),
              rnd(2, 5),
              2,
              "#ffab4d",
            );
          }
        },
        dir,
      );
    }
    water(
      406,
      grad(406, 793, "#d78965", "#625062", "#303450", "#151b35"),
      "#ffd080bd",
      sx,
    );
    glow(sx, 321, 223, "#ffaa5370");
    flock(m + w * 0.112, 176, fit, 5);
    here(m, 526, Math.min(1.26, w / 547), () => {
      orb(-11, -1, 211, "#110e1d99", 15);
      for (let i = 0; i < 233; i++) {
        let y = rnd(0, 48);
        box(
          rnd(-166, 137),
          y,
          rnd(1, 47),
          rnd(0.6, 2.8),
          i % 2 ? "#8f271e6b" : "#f0562681",
        );
      }
      const hull = shape(
        "M-204 -89 Q-49 -75 208 -123 Q182 -24 122 -3 Q-3 8 -164 -9 Z",
        grad(-102, 2, "#ff6b2e", "#cb281c", "#761221", "#320f1e"),
        "#451628",
        3,
      );
      c.save();
      c.clip(hull);
      for (let j = 0; j < 8; j++) {
        here(0, 13 * j, 1, () => {
          line("M-204 -80 Q0 -25 208 -111", "#540e1b9e", 2);
          line("M-204 -78 Q0 -23 208 -109", "#f4743367", 2);
        });
      }
      for (let i = 0; i < 135; i++)
        box(rnd(-184, 159), rnd(-87, -2), rnd(1, 22), 0.93, "#ffae5044");
      c.restore();
      shape(
        "M-204 -89 Q-61 -133 208 -123 Q0 -30 -204 -89",
        grad(-117, -55, "#422233", "#261627", "#ab4626"),
        "#ffca77",
        6,
      );
      for (let x = -140; x < 109; x += 86)
        shape(
          [
            x,
            -98 - x * 0.08,
            x + 25,
            -102 - x * 0.08,
            x + 41,
            -70 - x * 0.05,
            x + 12,
            -68 - x * 0.05,
          ],
          "#bb673a",
          "#482125",
          2,
        );
      line("M-204 -84 Q0 -23 208 -120", "#fcd783", 5);
      line([54, -120, -99, -14], "#471c1f", 10);
      line([54, -122, -99, -16], "#d78342", 5);
      shape(
        [-79, -35, -111, -28, -158, 7, -147, 16, -126, 16, -88, -15],
        "#a14f2c",
        "#411321",
        3,
      );
      line("M205 -126 C214 -50 193 -22 237 5", "#321928", 4);
      for (let i = 0; i < 11; i++)
        box(rnd(-200, -97), rnd(9, 23), rnd(7, 57), rnd(0.5, 2.3), "#ffc88893");
    });
  }
  function paper() {
    sky("#183432", "#51826a", "#c1bc77", "#5b332a");
    const xSun = m - w * 0.062;
    sun(xSun, 190, 86);
    for (let i = 0; i < w * 0.49; i++) {
      const x = rnd(0, w),
        y = rnd(33, 287),
        r = rnd(2, 29);
      orb(x, y, r, i % 3 ? "#fcffae32" : "#21312348");
    }
    for (let k = -4; k < 5; k++) {
      const x = m + (k + 0.48) * Math.min(352, w * 0.49);
      box(
        x - 12,
        0,
        24,
        278,
        side(x - 12, x + 12, "#674531", "#321c1a", "#e7b76e"),
      );
    }
    for (let y of [89, 253])
      box(0, y, w, 23, grad(y, y + 23, "#d29753", "#543124", "#412222"));
    box(
      0,
      276,
      w,
      627,
      grad(276, 750, "#d9964c", "#8e4926", "#461d1d", "#281422"),
    );
    for (let i = 0; i < 578; i++)
      box(
        rnd(-140, w),
        rnd(283, 688),
        rnd(28, 240),
        rnd(0.5, 2.2),
        "#ffcf702e",
      );
    for (let j = -3; j <= 4; j++) {
      let x = m + j * 299;
      shape([x, 280, x + 18, 280, x + 383, 775, x + 344, 775], "#34141b54");
    }
    glow(xSun, 182, 304, "#fff6a592");
    here(m, 449, Math.min(1, w / 654), () => {
      for (let i = 2; i >= 0; i--)
        here(0, i * 7, 1, () => {
          c.rotate(-0.154 + i * 0.125);
          const edge = "M-227 -136 L221 -136 L270 135 Q178 122 -300 144 Z";
          here(12, 18, 1, () => shape(edge, "#3012146c"));
          shape(
            edge,
            side(
              -211,
              188,
              i ? "#d7944f" : "#ffdb8e",
              "#fff3cb",
              i ? "#af6329" : "#ffe6ba",
            ),
            "#d89357",
            1,
          );
        });
      function crayon(x, y, angle, shade, lit) {
        here(x, y, 1, () => {
          c.rotate(angle);
          box(-14, 0, 42, 172, "#5926144b");
          shape(
            [-15, 11, -6, -18, 6, -18, 15, 11, 15, 155, -15, 155],
            side(-15, 15, shade, lit, shade),
          );
          orb(0, 155, 15, shade, 4);
          orb(0, 11, 15, "#2c0e173d", 4);
          box(-15, 26, 30, 107, side(-15, 15, lit, "#fff8c467", lit));
          for (const y of [30, 36, 120, 126]) box(-15, y, 30, 4, shade);
          box(-10, 17, 4, 135, "#fffabc59");
          orb(0, -17, 6, lit, 2.3);
        });
      }
      crayon(-167, -85, 0.46, "#6c1822", "#ef3f23");
      crayon(-124, -46, 0.35, "#133e39", "#41ae61");
      crayon(114, -111, -0.69, "#123360", "#3786cd");
      crayon(89, -60, -0.475, "#8c4313", "#ffb425");
    });
    sparks(183, 115, 507, "#ffdf9c81");
  }
  function tide() {
    sky("#123044", "#4d7983", "#ffce93", "#435963", "#15394d");
    const xSun = m + w * 0.193;
    glow(xSun, 314, 300, "#ffd797bb");
    clouds(160, 147, "#fce1a831", 15);
    ridge(339, 32, "#58647a", 2);
    water(
      357,
      grad(357, 787, "#f2cb96", "#326578", "#072c46"),
      "#ffe2a997",
      xSun,
    );
    const scale = Math.min(1.31, w / 640);
    here(m, 551, scale, () => {
      const swell =
        "M-920 93 L-920 -73 C-430 -12 -336 -299 -108 -282 Q7 -269 62 -172 Q-7 -197 -49 -142 Q-109 -53 81 -36 C221 -22 253 -156 464 -84 L925 -41 L920 299 L-920 299Z";
      const wave = shape(
        swell,
        grad(-280, 49, "#83cbb9", "#196875", "#11344c", "#081f34"),
      );
      c.save();
      c.clip(wave);
      for (let j = 0; j < 62; j++) {
        c.save();
        c.translate(-j * 7, j * 3);
        line(
          "M54 -168 C-104 -388 -533 -79 50 -29",
          j % 3 ? "#c3ffff38" : "#06162747",
          rnd(1, 4),
        );
        c.restore();
      }
      c.restore();
      line(
        "M-920 -73 C-430 -12 -336 -299 -108 -282 Q7 -269 62 -172",
        "#e8e5bdad",
        8,
      );
      for (let i = 0; i < 653; i++) {
        // Sample the same two Bézier segments as the crest.
        const t = rnd(),
          u = 1 - t;
        const atCurl = i % 3 === 0;
        const x = atCurl
          ? -108 * u * u + 14 * t * u + 62 * t * t
          : -920 * u ** 3 - 1290 * t * u * u - 1008 * t * t * u - 108 * t ** 3;
        const y =
          (atCurl
            ? -282 * u * u - 538 * t * u - 172 * t * t
            : -73 * u ** 3 - 36 * t * u * u - 897 * t * t * u - 282 * t ** 3) +
          rnd(-18, 24);
        const r = rnd(1, 12);
        orb(x, y, r, i % 5 ? "#f9f4d496" : "#91e3d9b3", r * rnd(0.62, 1.55));
        if (i % 4 === 0)
          orb(x + rnd(0, 62), y - rnd(11, 61), rnd(1, 3.4), "#fffbddba");
      }
      for (let j = 0; j < 650; j++) {
        const x = rnd(-46, 607),
          y = -35 - 63 * Math.exp(-((x - 362) ** 2) / 22023) + rnd(-18, 25);
        orb(x, y, rnd(2, 11), "#bbebe0a1", rnd(2, 9));
        orb(x + rnd(-12, 23), y - rnd(2, 29), rnd(0.5, 2.7), "#f2ffdcab");
      }
      for (let i = 0; i < 125; i++) {
        const x = rnd(-621, 577),
          y = rnd(9, 139);
        box(x, y, rnd(6, 87), rnd(0.53, 2.4), "#e0f8d173");
      }
    });
    for (let i = 0; i < 24; i++) {
      const x = rnd(0, w * 0.36),
        y = rnd(515, 619) + (x / w) * 234;
      const r = rnd(29, 112);
      shape(
        [
          x - r,
          y + 66,
          x - 0.5 * r,
          y - r * 0.57,
          x + r * 0.24,
          y - r * 0.93,
          x + r,
          y + 11,
          x + r * 0.29,
          y + 102,
        ],
        "#0d1b2a",
        "#28424e",
        3,
      );
    }
  }
  function sea() {
    sky("#0d2032", "#355675", "#e6a67d", "#724944", "#0b1327");
    clouds(110, 163, "#2c3d5759", 42);
    clouds(273, 123, "#f6b16c58", 18);
    ridge(391, 103, "#4f4251", 3);
    ridge(426, 78, "#30354a", 4);
    const x = m + w * 0.119;
    water(443, grad(444, 793, "#778278", "#26485e", "#151a27"), "#ffc06397", x);
    here(x, 468, Math.min(1.1, w / 639), () => {
      shape(
        [-24, -238, -1202, -404, -1202, 112, -24, -208],
        side(-673, -23, "#ffe57f00", "#fff39765", "#ffdb83dc"),
      );
      const tower = shape(
        [-42, 3, -23, -199, 23, -199, 42, 3],
        side(-41, 43, "#fabc61", "#f4b878", "#885849", "#282338"),
      );
      c.save();
      c.clip(tower);
      for (let y = -181; y < -13; y += 72)
        box(-44, y, 86, 34, side(-41, 42, "#e86942", "#912832", "#371a2c"));
      box(-11, -44, 20, 48, "#22182a");
      for (let y = -167; y < -48; y += 49) box(7, y, 7, 15, "#171926");
      c.restore();
      box(-22, -250, 44, 51, "#ffea8b");
      for (let x = -22; x <= 22; x += 11) box(x - 1, -250, 3, 51, "#422534");
      box(-36, -205, 72, 8, "#261929");
      box(-27, -250, 54, 7, "#482332");
      shape([-32, -250, 0, -275, 32, -250], "#32162a");
      box(-2, -290, 4, 18, "#211524");
      for (let x = -35; x < 38; x += 7) box(x, -223, 2, 19, "#211828");
      box(-36, -222, 74, 2, "#211828");
      glow(-10, -228, 102, "#ffd35bbf");
      orb(-10, -228, 15, "#fff7c1");
    });
    for (let j = 0; j < 163; j++) {
      const a = rnd(-182, 172),
        r = rnd(12, 54),
        b = 481 + Math.abs(a) * 0.48 + rnd(-21, 48);
      shape(
        [
          x + a - r,
          b + 11,
          x + a - 7,
          b - r,
          x + a + r,
          b - 6,
          x + a + r * 0.9,
          b + 21,
          x + a - 6,
          b + 29,
        ],
        j % 3 ? "#191929" : "#221e2b",
        "#453343",
        1.7,
      );
    }
    for (let k = 0; k < 230; k++)
      box(
        x + rnd(-248, 218),
        rnd(561, 656),
        rnd(4, 78),
        rnd(0.5, 2.8),
        "#a2cecb61",
      );
    flock(m - w * 0.21, 288, fit * 0.78, 4);
  }
  function forest() {
    sky("#09141f", "#214854", "#9bc4b0", "#2d5b61", "#111429");
    sparks(558, 25, 279, "#ffedb8be");
    glow(m, 288, 254, "#84e1eb7e");
    orb(m, 288, 91, "#fff2c4");
    clouds(205, 154, "#24454e3b", 12);
    for (let k = 0; k < 3; k++) {
      const col = ["#588083", "#325967", "#153644"][k];
      const b = ridge(405 + k * 39, 43, col, 5);
      for (let x = 0; x < w + 10; x += rnd(3, 12))
        fir(x, b(x) + 13, rnd(34, 88) + k * 15 * (Math.abs(x - m) / w), col);
      glow(m, 405, 242, "#a6e3cd4d");
    }
    water(488, grad(487, 774, "#4d827f", "#0b2131", "#07151f"), "#fbfcaa58", m);
    for (let dir of [-1, 1]) {
      for (let k = 0; k < 34; k++) {
        let r = rnd(0, w * 0.32),
          x = dir < 0 ? r : w - r;
        const y = 583 - (r / w) * 124;
        orb(x, y, 37, "#091e26", 14);
        fir(x, y, rnd(0.52, 1) * (578 - (r / w) * 1290), "#081f27");
      }
    }
    sparks(234, 384, 665, "#f5da7ac4", 3);
  }
  function station() {
    sky("#120f1c", "#573742", "#dd8244", "#ffce67", "#6c3229");
    const vanishing = m - w * 0.071;
    glow(vanishing, 467, 298, "#ffdc85f8");
    box(0, 464, w, 445, grad(464, 820, "#d07c3b", "#49232b", "#100f1d"));
    for (let i = 1; i < 42; i++) {
      const d = i * i * 0.29;
      line(
        [vanishing - d * 0.95, 464 + d, vanishing + d * 0.95, 464 + d],
        "#291120",
        d * 0.039,
      );
    }
    for (const dir of [-1, 1]) {
      for (const k of [0.69, 1.15, 1.26]) {
        const x = vanishing + dir * 450 * k;
        shape(
          [vanishing, 464, x, 915, x + dir * (k === 1.26 ? w : 30), 915],
          "#291923",
        );
        line([vanishing, 464, x, 915], "#ffb15e", 2.4);
      }
      here(
        vanishing,
        465,
        1,
        () => {
          shape([33, -87, 1007, -1456, 1130, -1456, 1120, -391], "#211622");
          for (let k = 0; k < 10; k++) {
            let r = 1.44 ** k;
            here(43 * r, 26 * r, 0.21 * r, () => {
              box(-6, -648, 12, 648, "#231424");
              box(-6, -648, 2, 648, "#dc793b");
              line([-88, -582, 0, -471, 68, -560], "#2b1725", 7);
              line([-88, -582, 63, -582], "#2b1725", 9);
              box(-56, -578, 3, 103, "#231223");
              glow(-55, -467, 51, "#ffb343b8");
              orb(-55, -468, 8, "#ffe191", 16);
            });
          }
        },
        dir,
      );
    }
    const x = m + w * 0.13;
    here(x, 247, Math.min(1, w / 731), () => {
      box(-10, -530, 20, 437, "#17131e");
      orb(0, -122, 21, "#452832");
      for (const [r, color] of [
        [122, "#1e101f"],
        [115, "#ab7136"],
        [111, "#31202b"],
        [101, "#efb97a"],
      ])
        orb(0, 0, r, color);
      glow(0, 0, 109, "#fff5b2dd");
      for (let i = 0; i < 60; i++) {
        c.rotate(PI / 30);
        box(i % 5 ? -1 : -2.5, -95, i % 5 ? 2 : 5, i % 5 ? 7 : 16, "#362023");
      }
      line([-44, -31, 0, 0, 51, -63], "#1a1221", 7);
      orb(0, 0, 8, "#341d25");
    });
    sparks(194, 230, 567, "#ffdd8f7a");
  }
  function finish() {
    here(
      m,
      450,
      1,
      () => {
        const vignette = setStops(c.createRadialGradient(0, 0, 79, 0, 0, 654), [
          "#10071800",
          "#10071810",
          "#080414b2",
        ]);
        box(-450, -450, 900, 900, vignette);
      },
      w / 900,
    );
    box(
      0,
      0,
      w,
      900,
      grad(
        0,
        900,
        [0, "#11091961"],
        [0.24, "#11091900"],
        [0.57, "#11091900"],
        [0.74, "#080715bb"],
        [1, "#050516ed"],
      ),
    );
    // Fine, neutral paper grain. Seeded separately per pixel, no network inputs.
    const pixels = c.getImageData(0, 0, canvas.width, canvas.height);
    const data = pixels.data;
    for (let i = 0; i < data.length; i += 4) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const delta = ((state >>> 24) + ((state >>> 12) & 255) - 255) * 0.071;
      data[i] += delta;
      data[i + 1] += delta;
      data[i + 2] += delta;
    }
    c.putImageData(pixels, 0, 0);
  }
  c.save();
  try {
    c.setTransform(canvas.height / 900, 0, 0, canvas.height / 900, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    c.filter = "none";
    c.shadowColor = "transparent";
    c.setLineDash([]);
    c.lineJoin = "round";
    c.lineCap = "round";
    const plates = {
      manor,
      curtain,
      ball,
      ember,
      earth,
      letter,
      window,
      dawn,
      sea,
      boat,
      paper,
      tide,
      forest,
      station,
    };
    const draw = Object.hasOwn(plates, scene) ? plates[scene] : dawn;
    draw();
    finish();
  } finally {
    c.restore();
  }
  return canvas;
}
