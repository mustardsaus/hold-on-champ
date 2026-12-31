/* The tunnel: the inside of a shell. Evenly spaced curves wind inward around the screen, with fine curved ribs between them.
   Everything follows from how far in we are, so scrolling back winds up exactly what scrolling in drew. */
window.makeTunnel = canvas => {
  const pen = canvas.getContext("2d");
  // Distances from the middle are kept as logarithms, like a real shell: every turn is the same shape, only smaller.
  const RIM = .36, DEEP = -1.02, RIB = .078, WIND = 1.75, PACE = 1 / 1050, LEVELS = 16, THREAD = 3;
  let W = 1, H = 1, rx = 1, ry = 1, arms = 16, sig = "";
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const ink = dark => Array.from({length: LEVELS}, (_, i) => `rgb(${Array(3).fill(Math.round(255 - (255 - dark) * ((i + .7) / LEVELS))).join()})`);
  const strong = ink(84), soft = ink(158);

  return {
    size(w, h) {
      const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(w * dpr), ch = Math.round(h * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; sig = ""; }
      pen.setTransform(dpr, 0, 0, dpr, 0, 0);
      W = w; H = h; arms = w <= 760 ? 12 : 16;
      const m = Math.sqrt(W * H) * .6, k = (W / H) ** .35; rx = m * k; ry = m / k;
    },
    // cam: how far in we are. show: 0 to 1. sprout: 0 to 1 while the first curves come up. clear: how visible the title is, and its half width
    draw(cam, show, sprout, px, py, clear, half) {
      canvas.style.opacity = show; canvas.style.visibility = show ? "" : "hidden";
      if (!show) return;
      const now = [cam.toFixed(1), sprout.toFixed(3), px.toFixed(3), py.toFixed(3), clear.toFixed(2), W, H].join();
      if (now === sig) return;
      sig = now;
      pen.clearRect(0, 0, W, H);
      const at = (a, u) => {
        const r = Math.exp(u), q = Math.min(1.6, r); a += (u - cam * PACE) * WIND;
        return [W / 2 + Math.cos(a) * rx * r - px * 30 * q, H / 2 + Math.sin(a) * ry * r - py * 21 * q];
      };
      const level = u => Math.max(0, Math.min(LEVELS - 1, (u - DEEP) / (.1 - DEEP) * LEVELS | 0));
      const make = () => Array.from({length: LEVELS}, () => new Path2D()), main = make(), ribs = make();
      // the inner end of every curve: near the edges at the entrance, winding further in as you go
      const drawn = 1 - (1 - clamp(cam / 4200)) ** 2, tip = RIM + (-.2 + (DEEP + .2) * drawn - RIM) * sprout, gap = Math.PI * 2 / arms;
      for (let i = 0; i < arms; i++) {
        const a = i * gap;
        for (let u = RIM, p = at(a, u); u > tip;) {
          const n = Math.max(tip, u - .035), b = at(a, n), path = main[level(n)];
          path.moveTo(p[0], p[1]); path.lineTo(b[0], b[1]); p = b; u = n;
        }
        // ribs: arcs from each curve to the next, stepped so that together they make one long thread around the shell
        const shift = (cam * PACE + RIB * THREAD * i / arms) % RIB;
        for (let u = RIM - RIB + shift; u > tip; u -= RIB) {
          const grown = clamp((u - tip) / .2), n = Math.max(2, Math.ceil(10 * grown)), path = ribs[level(u)];
          for (let s = 0; s <= n; s++) { const t = s / n * grown, p = at(a + gap * t, u + RIB * THREAD / arms * t + .055 * Math.sin(Math.PI * t)); s ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]); }
        }
      }
      pen.lineCap = pen.lineJoin = "round";
      for (let lv = 0; lv < LEVELS; lv++) {
        const f = (lv + .5) / LEVELS;
        pen.strokeStyle = soft[lv]; pen.lineWidth = .45 + .5 * f; pen.stroke(ribs[lv]);
        pen.strokeStyle = strong[lv]; pen.lineWidth = .5 + 1.1 * f * f; pen.stroke(main[lv]);
      }
      // keep the middle open: the far end of the tunnel is light
      pen.globalCompositeOperation = "destination-out";
      hole(rx * .5, ry * .5, 1);
      if (clear) hole(half * 1.5, 92, clear);
      pen.globalCompositeOperation = "source-over";
    }
  };
  function hole(x, y, k) {
    pen.save(); pen.translate(W / 2, H / 2); pen.scale(x, y);
    const g = pen.createRadialGradient(0, 0, .35, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(.5, `rgba(0,0,0,${k * .7})`); g.addColorStop(1, "rgba(0,0,0,0)");
    pen.fillStyle = g; pen.fillRect(-1, -1, 2, 2); pen.restore();
  }
};
