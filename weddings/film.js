// Shows any frame of an invitation's film the moment it is asked for, forwards or backwards.
// Frames are decoded in short groups that each start with a complete picture, so there is no seeking and no waiting.
// Browsers without VideoDecoder fall back to stepping through an ordinary video.
const Film = (() => {
  const GROUP = 12, KEEP = 3, cv = document.querySelector('.glass canvas'), g = cv.getContext('2d', { alpha: false }), vid = document.querySelector('.glass video');
  let F, data, have, stop, dec, job = 0, cache = new Map(), full = new Map(), busy = 0, shown = -1, at = 0, before = 0, off = 0, drawn = 0, speed = 0, hard = false, ptr = [];
  // On a computer the processor decodes these small films far more evenly than the graphics card. Phones keep their own video chip.
  let how = 'no-preference', lag = 16; { const f = Object.values(FILMS)[0], want = 'prefer-software'; if (f && window.VideoDecoder && matchMedia('(hover:hover)').matches) VideoDecoder.isConfigSupported({ codec: f.codec, codedWidth: f.w, codedHeight: f.h, hardwareAcceleration: want }).then(r => { if (r.supported) how = want; }, () => { }); }
  const bytes = i => ptr[i + 1], end = gp => Math.min(F.n, (gp + 1) * GROUP);
  const free = b => b?.close?.();
  function wipe() { for (const b of cache.values()) free(b); cache.clear(); full.clear(); busy = 0; shown = -1; }
  function setup(me) {
    dec = new VideoDecoder({
      output: v => { if (me !== job) return v.close(); const i = Math.round(v.timestamp / 1000); if (i % (full.get(Math.floor(i / GROUP)) || 1)) return v.close(); createImageBitmap(v).then(b => { v.close(); if (me !== job) return free(b); free(cache.get(i)); cache.set(i, b); }, () => { if (me === job) cache.set(i, v); else v.close(); }); },
      error: () => { if (me === job) plain(); } });
    dec.configure({ codec: F.codec, codedWidth: F.w, codedHeight: F.h, description: Uint8Array.from(atob(F.avcc), c => c.charCodeAt(0)), optimizeForLatency: true, hardwareAcceleration: how });
  }
  // the fallback
  function plain() { hard = true; wipe(); cv.style.visibility = 'hidden'; vid.src = F.src; vid.load(); }
  // Reads only a little ahead of the guest, to spare their data, and picks up again if the connection drops.
  async function fetchAll(me) {
    const total = ptr[F.n], AHEAD = 7e6, wait = ms => new Promise(r => setTimeout(r, ms));
    for (let tries = 0; have < total && tries < 6; tries++) try {
      const from = have, r = await fetch(F.src, { signal: stop.signal, headers: from ? { Range: `bytes=${from}-` } : {} }); if (!r.ok) throw 0; if (from && r.status !== 206) have = 0;
      for (const rd = r.body.getReader(); ;) { if (me !== job) return; if (have > ptr[Math.min(F.n, Math.ceil(at) + 1)] + AHEAD) { await wait(120); continue; } const { done, value } = await rd.read(); if (me !== job) return; if (done) break; data.set(value, have); have += value.length; tries = 0; }
    } catch { if (me !== job) return; await wait(400 * (tries + 1)); }
    if (me === job && have < total) plain();
  }
  // every: keep one frame in this many. Copying frames to the graphics card is the slow part, so fast scrolling keeps fewer.
  function decode(gp, every) {
    const a = gp * GROUP, b = every === GROUP ? a + 1 : end(gp), me = job; if (gp < 0 || a >= F.n || full.get(gp) <= every || have < bytes(b - 1)) return false;
    full.set(gp, every); for (let i = a; i < b; i++) dec.decode(new EncodedVideoChunk({ type: i === a ? 'key' : 'delta', timestamp: i * 1000, data: data.subarray(ptr[i], ptr[i + 1]) }));
    busy++; dec.flush().then(() => { if (me === job) busy--; }, () => { }); return true;
  }
  return {
    get loaded() { return hard ? F.n - 1 : lastWhole(); }, get frame() { return shown; }, get plain() { return hard; },
    open(f, poster) {
      this.close(); F = f; const me = job; at = before = speed = 0; hard = false; ptr = [f.at]; for (const s of f.sizes) ptr.push(ptr[ptr.length - 1] + s);
      cv.width = f.w; cv.height = f.h; cv.style.visibility = ''; g.imageSmoothingQuality = 'medium'; const im = new Image(); im.onload = () => { if (me === job && shown < 0) g.drawImage(im, 0, 0, f.w, f.h); }; im.src = poster;
      stop = new AbortController(); have = 0;
      if (!window.VideoDecoder || Film.off) return plain();
      try { setup(me); } catch { return plain(); } data = new Uint8Array(ptr[ptr.length - 1] + 4096 + f.tail); fetchAll(me);
    },
    // p: the frame wanted, with a fraction. The fraction slides the picture so slow scrolling is smooth between frames.
    show(p) {
      const n = performance.now(); if (!F || n - drawn < 12.5) return; const gap = Math.min(100, n - drawn); drawn = n; // about 70 pictures a second: more only clogs the graphics card
      p = Math.max(0, Math.min(this.loaded, p)); if (p < 0) return;
      const i = Math.round(p); before = at; at = p;
      if (hard) { if (vid.readyState > 0 && !vid.seeking && i !== shown) { shown = i; vid.currentTime = (i + .5) / 30; } return; }
      if (dec.state === 'closed') return;
      const gp = Math.floor(i / GROUP), v = at - before, dir = v < 0 ? -1 : 1; speed += (Math.abs(v) / gap * 16.7 - speed) * .5;
      lag += (gap - lag) * .1; const every = speed > 11 ? GROUP : speed > 5 ? 4 : speed > 2 || speed > .3 && lag > 26 ? 2 : 1; // lag: a phone that is falling behind
      if (busy < 2 && !decode(gp, every)) decode(gp + dir, every) || speed < 1 && decode(gp - dir, 1);
      // the wanted frame, or the closest one there is
      let best = -1, d = 1e9; for (const k of cache.keys()) { const q = Math.abs(k - i); if (q < d) { d = q; best = k; } }
      if (best >= 0 && (shown < 0 || d <= Math.abs(shown - i))) { const slide = d ? 0 : (p - i) * F.px * (F.move[i] || 0) / 9; if (best !== shown || Math.abs(slide - off) > .05) { off = slide; shown = best; const o = F.px / 2, k = 1 + F.px / F.h; g.drawImage(cache.get(best), -o * F.w / F.h, -o - slide, F.w * k, F.h * k); } }
      for (const k of cache.keys()) if (Math.abs(Math.floor(k / GROUP) - gp) > (k % GROUP ? 1 : KEEP)) { free(cache.get(k)); cache.delete(k); }
      for (const k of full.keys()) if (Math.abs(k - gp) > 1) full.delete(k);
    },
    close() { job++; stop?.abort(); if (dec && dec.state !== 'closed') dec.close(); dec = null; wipe(); F = data = null; vid.removeAttribute('src'); vid.load(); }
  };
  function lastWhole() { let a = 0, b = F.n; while (a < b) { const m = (a + b) >> 1; bytes(m) <= have ? a = m + 1 : b = m; } return a - 1; }
})();
