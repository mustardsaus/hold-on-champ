// Turns what comes off a phone into something small enough to keep for a year.
const Media = (() => {
  const PHOTO = 1600, THUMB = 480, CLIP_SECONDS = 15, KEEP_AS_IS = 3 * 1048576;
  const once = (el, ok, ms = 20000) => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("timeout")), ms);
    el.addEventListener(ok, () => { clearTimeout(t); res(); }, {once: true});
    el.addEventListener("error", () => { clearTimeout(t); rej(new Error("unreadable")); }, {once: true});
  });
  const toJpeg = (src, w, h, max, square, q) => new Promise((res, rej) => {
    const c = document.createElement("canvas"), g = c.getContext("2d");
    if (square) {
      const s = Math.min(w, h), d = Math.min(max, s);
      c.width = c.height = d;
      g.fillStyle = "#fff"; g.fillRect(0, 0, d, d);
      g.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, d, d);
    } else {
      const k = Math.min(1, max / Math.max(w, h));
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(src, 0, 0, c.width, c.height);
    }
    c.toBlob(b => b ? res(b) : rej(new Error("unreadable")), "image/jpeg", q);
  });
  const isVideo = f => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm)$/i.test(f.name);

  async function photo(file) {
    const bmp = await createImageBitmap(file);
    try {
      return {kind: "image", type: "image/jpeg",
        full: await toJpeg(bmp, bmp.width, bmp.height, PHOTO, false, .82),
        thumb: await toJpeg(bmp, bmp.width, bmp.height, THUMB, true, .8)};
    } finally { bmp.close(); }
  }
  async function openVideo(file) {
    const v = document.createElement("video");
    v.playsInline = true; v.muted = true; v.preload = "auto";
    v.src = URL.createObjectURL(file);
    await once(v, "loadeddata");
    return v;
  }
  const close = v => { v.pause(); URL.revokeObjectURL(v.src); v.removeAttribute("src"); v.load(); };

  async function video(file, progress, audio) {
    const v = await openVideo(file);
    try {
      try { await v.play(); v.pause(); } catch {}
      const long = isFinite(v.duration) && v.duration > CLIP_SECONDS + .5;
      const seek = once(v, "seeked"); v.currentTime = Math.min(.4, (v.duration || 1) / 3); await seek;
      const thumb = await toJpeg(v, v.videoWidth, v.videoHeight, THUMB, true, .8);
      const plain = file.type === "video/mp4" || file.type === "video/webm";
      if (plain && !long && file.size <= KEEP_AS_IS) return {kind: "video", type: file.type, full: file, thumb};
      const back = once(v, "seeked"); v.currentTime = 0; await back;
      const full = await reencode(v, progress, audio);
      return {kind: "video", type: full.type, full, thumb, trimmed: long};
    } finally { close(v); }
  }
  async function reencode(v, progress, audio) {
    const type = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4;codecs=avc1.42E01F,opus", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(t => window.MediaRecorder?.isTypeSupported(t));
    if (!type) throw new Error("norecorder");
    const k = Math.min(1, 960 / Math.max(v.videoWidth, v.videoHeight)), even = n => Math.round(n * k / 2) * 2;
    const c = document.createElement("canvas"); c.width = even(v.videoWidth); c.height = even(v.videoHeight);
    const g = c.getContext("2d"), stream = c.captureStream(30);
    if (audio) try {
      const out = audio.createMediaStreamDestination();
      audio.createMediaElementSource(v).connect(out);
      out.stream.getAudioTracks().forEach(t => stream.addTrack(t));
      v.muted = false;
    } catch {}
    const rec = new MediaRecorder(stream, {mimeType: type, videoBitsPerSecond: 1600000, audioBitsPerSecond: 64000}), parts = [];
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    const stopped = new Promise((res, rej) => { rec.onstop = res; rec.onerror = () => rej(new Error("unreadable")); });
    const end = Math.min(CLIP_SECONDS, isFinite(v.duration) ? v.duration : CLIP_SECONDS);
    g.drawImage(v, 0, 0, c.width, c.height);
    rec.start(1000);
    try { await v.play(); } catch { v.muted = true; await v.play(); }
    let last = -1, still = 0;
    await new Promise(res => {
      const t = setInterval(() => {
        g.drawImage(v, 0, 0, c.width, c.height);
        progress(Math.min(1, v.currentTime / end));
        still = v.currentTime === last ? still + 1 : 0; last = v.currentTime;
        if (v.ended || v.currentTime >= end || still > 300) { clearInterval(t); res(); }
      }, 33);
    });
    const cut = still > 300;
    v.pause(); rec.stop(); await stopped;
    stream.getTracks().forEach(t => t.stop());
    if (cut) throw new Error("stalled");
    return new Blob(parts, {type: type.split(";")[0]});
  }
  return {isVideo, prepare: (f, progress, audio) => isVideo(f) ? video(f, progress, audio) : photo(f)};
})();
