// Hand control. Thumb and forefinger apart: fly in. Pinched: fly out. Swipe: month view, then change month.
// In the month view, pinch and then open to dive back into the wall.
class Gestures {
  constructor() { this.reset(); }
  reset() { this.trail = []; this.gap = null; this.mode = "rest"; this.lastSwipe = -1e9; this.dir = 0; this.wasPinched = -1e9; this.seen = -1e9; this.first = null; }
  // points: 21 landmarks in 0..1 of the camera frame; aspect: width / height; t: ms.
  // Answers {fly: -1..1, swipe: -1 | 0 | 1, dive: bool, mode}. swipe is the way the person sees their own hand move.
  step(points, aspect, t) {
    if (!points) {
      if (t - this.seen > 250) { this.trail = []; this.gap = null; this.mode = "none"; this.first = null; }
      return {fly: 0, swipe: 0, dive: false, mode: this.mode === "none" ? "none" : "rest"};
    }
    const at = i => [(1 - points[i].x) * aspect, points[i].y], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const palm = Math.max(far(at(0), at(9)), far(at(5), at(17)) * 1.25, .04);     // a hand's own size, however near it is
    const raw = far(at(4), at(8)) / palm, mid = [0, 5, 9, 13, 17].map(at).reduce((a, p) => [a[0] + p[0] / 5, a[1] + p[1] / 5], [0, 0]);
    this.first ??= t; this.seen = t;
    this.gap = this.gap === null ? raw : this.gap + (raw - this.gap) * .45;
    if (t - this.first < 300) this.trail = [];                                    // raising a hand into view is not a swipe
    this.trail.push({t, x: mid[0], y: mid[1]});
    while (this.trail[0].t < t - 320) this.trail.shift();

    let swipe = 0;
    const from = this.trail[0], dx = mid[0] - from.x, dy = mid[1] - from.y, span = t - from.t;
    const speed = span > 60 ? Math.abs(dx) / palm / span * 1000 : 0;             // palms per second, sideways
    if (span > 90 && Math.abs(dx) > Math.max(.2, palm * .95) && Math.abs(dx) > Math.abs(dy) * 1.8) {
      const d = Math.sign(dx), since = t - this.lastSwipe;
      if (since > (d === this.dir ? 550 : 1300)) { swipe = d; this.dir = d; this.lastSwipe = t; }   // the hand coming back is not a second swipe
      this.trail = [this.trail[this.trail.length - 1]];
    }
    const moving = speed > 1.6 || t - this.lastSwipe < 450;

    const g = this.gap, was = this.mode;
    this.mode = moving ? "swipe" : g < (was === "out" ? .38 : .28) ? "out" : g > (was === "in" ? .52 : .64) ? "in" : "rest";
    let dive = false;
    if (this.mode === "out") this.wasPinched = t;
    else if (this.mode === "in" && t - this.wasPinched < 900) { dive = true; this.wasPinched = -1e9; }
    const fly = this.mode === "in" ? .35 + .65 * Math.min(1, Math.max(0, (g - .52) / .6)) : this.mode === "out" ? -.8 : 0;
    return {fly, swipe, dive, mode: this.mode};
  }
}
if (typeof module !== "undefined") module.exports = {Gestures};
else {
  const $ = id => document.getElementById(id), G = new Gestures();
  const btn = $("hands"), panel = $("handcam"), video = $("handvideo"), say = $("handsay"), line = $("handline").getContext("2d");
  let worker = null, stream = null, busy = false, on = false, lastT = 0, held = 0;
  const FLAG = "hoc-hands", flag = v => { try { v ? sessionStorage.setItem(FLAG, Date.now()) : sessionStorage.removeItem(FLAG); } catch {} };
  const wall = window.wall;
  btn.hidden = !(navigator.mediaDevices?.getUserMedia && window.Worker && window.createImageBitmap);
  try { if (Date.now() - sessionStorage.getItem(FLAG) < 6e4) wall.toast("Camera allowed. Press the hand icon once more to start."); } catch {}
  flag(false);

  const WORDS = {none: "Show me one hand", rest: "Holding still", in: "Flying in", out: "Flying out", swipe: "Swipe"};
  const tell = s => { if (say.textContent !== s) say.textContent = s; };
  function stop(why) {
    on = false; worker?.terminate(); worker = null; busy = false; wall.fly(0);
    stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null;
    panel.hidden = true; btn.setAttribute("aria-pressed", "false");
    if (why) wall.toast(why);
  }
  async function begin() {
    on = true; btn.setAttribute("aria-pressed", "true"); flag(true);
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({audio: false, video: {width: {ideal: 480}, height: {ideal: 360}, frameRate: {ideal: 30}, facingMode: "user"}}); }
    catch (e) {
      stop();                       // on the first yes the page reloads by itself, so wait before saying it failed
      setTimeout(() => { flag(false); wall.toast(e.name === "NotFoundError" ? "No camera found on this device." : "The camera isn't available here. Try the site in Chrome or Safari, and allow the camera."); }, 2500);
      return;
    }
    flag(false);
    if (!on) return s.getTracks().forEach(t => t.stop());
    stream = s; s.getVideoTracks()[0].addEventListener("ended", () => stop("The camera stopped."));
    video.srcObject = s; panel.hidden = false; tell("Loading hand tracking"); G.reset();
    video.play().catch(() => {});
    worker = new Worker("hands/worker.js", {type: "module"});
    let ready = false;
    worker.onerror = e => { console.error(e.message); stop("Hand tracking couldn't start in this browser."); };
    worker.onmessage = ({data: d}) => {
      if (d.progress !== undefined && !ready) return tell(`Loading hand tracking, ${Math.round(d.progress * 100)}%`);
      if (d.error) { console.error(d.error); return stop("Hand tracking couldn't start in this browser."); }
      if (d.ready) { ready = true; tell(WORDS.none); return next(); }
      busy = false; act(d.points, d.t);
    };
  }
  function next() {
    if (!on || !worker) return;
    const now = performance.now();
    if (!busy && video.readyState >= 2 && now - lastT > 30) {
      busy = true; lastT = now;
      createImageBitmap(video).then(f => worker ? worker.postMessage({frame: f, t: now}, [f]) : f.close()).catch(() => busy = false);
    }
    requestAnimationFrame(next);
  }
  function act(points, t) {
    const r = G.step(points, video.videoWidth / video.videoHeight || 4 / 3, t), sorted = wall.sorted();
    draw(points, r.mode);
    if (wall.reading()) { wall.fly(0); return tell("Close the day to use your hand"); }
    if (r.swipe) {
      held = t; wall.fly(0);
      tell(sorted ? (wall.month(-r.swipe) ? (r.swipe < 0 ? "Next month" : "Previous month") : "No more months that way") : (wall.sort(true), "Calendar"));
    } else if (sorted && r.dive) { held = t; wall.sort(false); tell("Back to BrainSpace"); }
    else {
      wall.fly(sorted ? 0 : r.fly);
      if (t - held > 1100) tell(sorted && (r.mode === "in" || r.mode === "rest") ? "Swipe to change month" : sorted && r.mode === "out" ? "Open your fingers to dive in" : WORDS[r.mode]);
    }
  }
  function draw(p, mode) {
    const c = line.canvas, w = c.width, h = c.height; line.clearRect(0, 0, w, h);
    if (!p) return;
    const vw = video.videoWidth, vh = video.videoHeight, k = Math.max(w / vw, h / vh);
    const xy = q => [w / 2 - (q.x - .5) * vw * k, h / 2 + (q.y - .5) * vh * k], a = xy(p[4]), b = xy(p[8]);
    line.strokeStyle = line.fillStyle = mode === "in" ? "#ffd21f" : mode === "out" ? "#ff4f8b" : "#fff"; line.lineWidth = 4; line.lineCap = "round";
    line.beginPath(); line.moveTo(...a); line.lineTo(...b); line.stroke();
    for (const q of [a, b]) { line.beginPath(); line.arc(...q, 8, 0, 7); line.fill(); }
  }
  btn.onclick = () => on ? stop() : begin();
  document.addEventListener("visibilitychange", () => { if (document.hidden && stream) stop("Camera off while you were away."); });
}
