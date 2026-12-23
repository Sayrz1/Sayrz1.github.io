// Each invitation's own music, plus its sound effects cut from one track recorded in time with the picture.
const Sound = (() => {
  let ac, out, id, fx, dj = {}, on = true, music = new Audio(), playing = null, talk = null, said, job = 0;
  music.preload = 'auto';
  const get = f => fetch('audio/' + f + '.mp3').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).catch(() => null);
  function wake() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.connect(ac.destination); } if (ac.state !== 'running') ac.resume(); }
  function drop(t = .3) { if (!playing) return; const { s, g } = playing; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setTargetAtTime(0, ac.currentTime, t / 3); s.stop(ac.currentTime + t); playing = null; }
  return {
    get on() { return on; }, get state() { return { id, on, music: !music.paused, at: music.currentTime, fx: !!fx, playing: !!playing, talk: !!talk, vol: music.volume }; },
    // Call from a tap, so phones allow the sound.
    async load(k) { wake(); const me = ++job; id = k; fx = null; said = new Set(); music.src = 'audio/' + k + '.mp3'; music.loop = !['khaleeji', 'egyptian'].includes(k); music.volume = 1; music.muted = !on; if (!ac) return; const b = await get(k + '_fx'); if (me === job) fx = b; if (k === 'starlite') for (let i = 1; i < 7; i++) dj[i] ||= get('dj' + i); },
    start() { wake(); music.currentTime = 0; music.play().catch(() => { }); },
    // Play the effects from a to b seconds of the film.
    cut(a, b) { if (!fx || !ac || b - a < .05 || a >= fx.duration) return; drop(); const s = ac.createBufferSource(), g = ac.createGain(), n = ac.currentTime; s.buffer = fx; s.connect(g).connect(out); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(1, n + .03); g.gain.setValueAtTime(1, n + b - a); g.gain.linearRampToValueAtTime(0, n + b - a + .35); s.start(n, a, b - a + .36); const me = playing = { s, g }; s.onended = () => { if (playing === me) playing = null; }; },
    drop,
    async speak(i) { if (!ac || said.has(i) || talk) return; said.add(i); const me = job, b = await dj[i]; if (!b || me !== job || talk) return; const s = ac.createBufferSource(); s.buffer = b; s.connect(out); s.start(); talk = s; music.volume = .35; s.onended = () => { if (talk === s) { talk = null; music.volume = 1; } }; },
    stop() { job++; music.pause(); if (ac) drop(); if (talk) { try { talk.stop(); } catch { } talk = null; } },
    set(v) { on = v; music.muted = !v; if (out) out.gain.setTargetAtTime(v ? 1 : 0, ac.currentTime, .03); },
    hide(h) { if (!id) return; if (h) { music.wasOn = !music.paused; music.pause(); ac?.suspend(); } else { ac?.resume(); if (music.wasOn) music.play().catch(() => { }); } }
  };
})();
document.addEventListener('visibilitychange', () => Sound.hide(document.hidden));
