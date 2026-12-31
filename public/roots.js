/* The tunnel: roots that push in from the edges of the screen and grow deeper as you fly in.
   Every root is seeded by its place along the way, so scrolling back retracts exactly what scrolling in drew. */
window.makeRoots = canvas => {
  const pen = canvas.getContext("2d");
  const CELL = 620, LONG = 4300, TRAVEL = 1900, FOG = 4700, PERS = 900, BACK = 640, LEVELS = 14;
  const cells = new Map();
  let W = 1, H = 1, sig = "", few = false;

  const seeded = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // a rounded square instead of a circle, so the corners of the screen fill up too
  const wall = (a, r) => { const c = Math.cos(a), s = Math.sin(a), k = r / (c ** 4 + s ** 4) ** .25; return [c * k, s * k]; };

  // One line: points of [depth, x, y, distance grown to get here, thickness]. Forks start their own lines.
  function grow(out, rnd, o) {
    const {steps, len, kind} = o, p = new Float32Array((steps + 1) * 5), step = len / steps;
    let {z, a, r, s, turn} = o, bend = 0, lean = 0;
    const wave = rnd() * 6.28, beat = 380 + rnd() * 420;
    let next = kind === 0 ? 4 + rnd() * 4 : 2 + rnd() * 3, side = rnd() < .5 ? -1 : 1;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps, w = o.w * (kind === 0 ? (1 - f) ** .8 * (1 + .16 * Math.sin(i * .9 + wave)) : (1 - f) ** .65) + .35;
      const [x, y] = wall(a, r);
      p.set([z, x, y, s, w], i * 5);
      if (kind < 3 && i > next && f < .93) {
        const small = kind === 0 ? .3 + rnd() * .34 : .5 + rnd() * .25, n = kind === 0 ? 11 + rnd() * 13 | 0 : kind === 1 ? 6 + rnd() * 6 | 0 : 3 + rnd() * 3 | 0;
        if (rnd() < (few ? .66 : kind ? .72 : 1)) grow(out, rnd, {kind: kind + 1, steps: n, len: n * (kind === 0 ? 58 : kind === 1 ? 44 : 30), z, a, r, s, w: w * small, turn: side * (kind === 0 ? .025 : .036) * (.6 + rnd() * .9), dive: rnd() < .42 ? -1 : .5});
        next = i + (kind === 0 ? 2.6 + rnd() * 3.8 : 1.9 + rnd() * 2.6); side = rnd() < .78 ? -side : side;
      }
      bend += (rnd() - .5) * (kind === 0 ? .016 : .02); bend *= .86;
      lean += (rnd() - .5) * .02; lean *= .85;
      if (kind === 0) {
        a += bend + Math.sin(z / beat + wave) * .02 + turn;
        r += lean + (o.home - r) * .1;
      } else {
        turn *= .93; a += turn + bend; r += lean + o.dive * .011 * (1 - f * .5);
        r = Math.max(.66, r);
      }
      z += step * (kind === 0 ? 1 : .72); s += step;
    }
    out.push({p, n: steps + 1, kind, s0: o.s, z1: z});
  }
  function cell(j) {
    let c = cells.get(j); if (c) return c;
    const rnd = seeded(j * 7919 + 2027), n = few ? 2 : 3; c = [];
    for (let i = 0; i < n; i++) {
      const z = (j + i / n) * CELL, a = (j * n + i) * 2.399963 + (rnd() - .5) * .5, w = 7 + rnd() ** 2 * 15, lines = [];
      const o = {kind: 0, steps: 74, len: LONG * (.72 + rnd() * .28), z, a, r: 1.62, s: 0, w, turn: (rnd() - .5) * .012, home: .96 + rnd() * .2};
      grow(lines, rnd, o);
      // thin roots that wind around the thick one
      for (let q = 0; q < (few ? 1 : 2); q++) grow(lines, rnd, {...o, kind: 0, a: a + (rnd() - .5) * .1, w: 2 + rnd() * 3, home: o.home + (rnd() - .5) * .09, len: o.len * (.7 + rnd() * .25)});
      c.push({z, lines});
    }
    cells.set(j, c);
    if (cells.size > 40) for (const k of cells.keys()) if (Math.abs(k - j) > 14) cells.delete(k);
    return c;
  }

  const inks = Array.from({length: LEVELS}, (_, i) => { const f = ((i + .5) / LEVELS) ** 1.25, v = c => Math.round(255 + (c - 255) * f); return `rgb(${v(44)},${v(34)},${v(30)})`; });
  const pale = Array.from({length: LEVELS}, (_, i) => { const f = ((i + .5) / LEVELS) ** 1.25, v = c => Math.round(255 + (c - 255) * f); return `rgb(${v(150)},${v(132)},${v(120)})`; });

  return {
    size(w, h) {
      const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; sig = ""; }
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (few !== w <= 760) { few = w <= 760; cells.clear(); }
      W = w; H = h;
    },
    // cam: how far in we are. show: 0 to 1. sprout: 0 to 1 while the first roots come up. clear: how visible the title is, and its half width
    draw(cam, show, sprout, px, py, clear, half) {
      canvas.style.opacity = show; canvas.style.visibility = show ? "" : "hidden";
      if (!show) return;
      const now = [cam.toFixed(1), sprout.toFixed(3), px.toFixed(3), py.toFixed(3), clear.toFixed(2), W, H].join();
      if (now === sig) return;
      sig = now;
      pen.clearRect(0, 0, W, H);
      const bins = Array.from({length: LEVELS}, () => new Map()), grain = Array.from({length: LEVELS}, () => null);
      const scale = few ? .62 : clampW(W / 1500);
      // the entrance already has some roots up; the rest wait for you to come in
      for (let j = Math.max(-3, Math.floor((cam - LONG - BACK) / CELL)), end = Math.floor((cam + 60) / CELL); j <= end; j++) for (const root of cell(j)) {
        const grown = (cam + 60 - root.z) / TRAVEL * LONG * sprout;
        if (grown <= 0) continue;
        for (const l of root.lines) {
          if (l.s0 >= grown || l.z1 < cam - BACK) continue;
          const p = l.p; let X = 0, Y = 0, had = false;
          for (let i = 0, k = 0; i < l.n; i++, k += 5) {
            let z = p[k], x = p[k + 1], y = p[k + 2], s = p[k + 3], last = false;
            if (z - cam < -BACK) continue;
            if (s > grown) {                      // the tip stops part way along this step
              if (!i) break;
              const f = (grown - p[k - 2]) / (s - p[k - 2]);
              z = p[k - 5] + (z - p[k - 5]) * f; x = p[k - 4] + (x - p[k - 4]) * f; y = p[k - 3] + (y - p[k - 3]) * f; s = grown; last = true;
            }
            const d = z - cam; if (d > FOG) break;
            const q = PERS / (PERS + d), ring = q > 1 ? q : .34 + .66 * q;
            const sx = W / 2 + x * W / 2 * ring - px * 34 * q, sy = H / 2 + y * H / 2 * ring - py * 24 * q;
            if (had && !((sx < -40 && X < -40) || (sx > W + 40 && X > W + 40) || (sy < -40 && Y < -40) || (sy > H + 40 && Y > H + 40))) {
              const age = Math.min(1, (grown - s) / 1100), w = p[k + 4] * q * scale * (.22 + .78 * age);
              const lv = Math.min(LEVELS - 1, (1 - Math.max(0, d) / FOG) * LEVELS | 0), key = Math.max(-10, Math.round(Math.log(Math.max(.3, w)) * 10));
              let path = bins[lv].get(key); if (!path) bins[lv].set(key, path = new Path2D());
              path.moveTo(X, Y); path.lineTo(sx, sy);
              if (w > 4.5) {                      // bark: fine pale lines along the thick roots
                const L = Math.hypot(sx - X, sy - Y) || 1, nx = -(sy - Y) / L * w, ny = (sx - X) / L * w, g = grain[lv] ??= new Path2D();
                for (const e of [-.27, .02, .25]) { const a = e + Math.sin(i * .8 + e * 9) * .07, b = e + Math.sin((i + 1) * .8 + e * 9) * .07; if ((i + (e * 40 | 0)) % 5) { g.moveTo(X + nx * a, Y + ny * a); g.lineTo(sx + nx * b, sy + ny * b); } }
              }
            }
            X = sx; Y = sy; had = true;
            if (last) break;
          }
        }
      }
      pen.lineCap = "round";
      bins.forEach((b, lv) => {
        pen.strokeStyle = inks[lv];
        for (const [key, path] of b) { pen.lineWidth = Math.exp(key / 10); pen.stroke(path); }
        if (grain[lv]) { pen.strokeStyle = pale[lv]; pen.lineWidth = .8; pen.stroke(grain[lv]); }
      });
      // keep the middle open: the far end of the tunnel is light
      pen.globalCompositeOperation = "destination-out";
      hole(W * .25, H * .25, 1);
      if (clear) hole(half * 1.5, 92, clear);
      pen.globalCompositeOperation = "source-over";
    }
  };
  function clampW(v) { return Math.max(.75, Math.min(1.25, v)); }
  function hole(rx, ry, k) {
    pen.save(); pen.translate(W / 2, H / 2); pen.scale(rx, ry);
    const g = pen.createRadialGradient(0, 0, .35, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(.5, `rgba(0,0,0,${k * .7})`); g.addColorStop(1, "rgba(0,0,0,0)");
    pen.fillStyle = g; pen.fillRect(-1, -1, 2, 2); pen.restore();
  }
};
