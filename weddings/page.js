const list = WORK.filter(w => w.show && TOURS[w.id]), $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(hover:none)').matches;
const LEAN = [-3, 2, -1.6, 2.6, -2.2, 1.8, -2.8], DROP = [8, -10, 6, -6, 10, -8, 5], SIZE = { clementine: '1.3rem', starlite: '1.1rem', swan: '1.75rem', limoni: '1.4rem', playhouse: '1.2rem', naranjos: '1.45rem' };
const face = w => w.arabic ? 'f-arabic' : 'f-' + w.id;
document.body.style.setProperty('--n', list.length);
$('#cards').innerHTML = list.map((w, i) => `<li style="--i:${i}"><button data-i="${i}" aria-label="Pick up ${w.names}, ${w.kind}" style="--r:${LEAN[i % 7]}deg;--y:${DROP[i % 7]}px;--f:${face(w)};--fs:${SIZE[w.id] || "1.5rem"}"><span class="pic"><img src="media/${w.id}_closed.webp" width="585" height="1266" alt="" loading="lazy"></span><span class="nm">${w.names}</span></button></li>`).join('');

// ---- one invitation. The visitor's scroll drives a recording of the real thing, so none of its code is here.
const V = $('#v'), film = V.querySelector('video'), roll = $('#roll'), long = $('#long'), tip = $('#tip'), thumb = $('#thumb');
let w, T, stops = [], card, live = false, opened = false, moved = false, job = 0, hold = -1, move = -1, idle, touching = false, lastY = 0, dir = 1, back = false;
// stops[i] = { y: scroll position, a..b: seconds the film spends moving there, end: when it has settled }
function plan() {
  const k = roll.clientHeight / 844; let y = 0; const g = T.go;
  stops = [{ y: 0, a: T.open, b: T.open, end: g[0][0] - .04 }];
  g.forEach(([a, b, d], i) => { y += Math.max(90, Math.min(700, Math.abs(d))) * k; stops.push({ y, a, b, end: (g[i + 1]?.[0] ?? T.end) - .04 }); });
  long.style.height = y + roll.clientHeight + 'px';
}
const near = y => { let i = 0; while (i < stops.length - 1 && stops[i + 1].y <= y + 1.5) i++; return i; };
function say(t, kind) { tip.className = kind; tip.lastElementChild.textContent = t; void tip.offsetWidth; tip.classList.add('on'); }
const hush = () => tip.classList.remove('on');

function pick(b) {
  window.lenis?.stop(); if (touch && innerWidth <= 600) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { });
  const me = ++job; card = b; w = list[b.dataset.i]; T = TOURS[w.id]; opened = moved = back = false; hold = move = -1; live = true;
  for (const [k, v] of Object.entries({ '--bg': w.bg, '--fg': w.ink, '--b': w.btn, '--bi': w.btnInk, '--f': face(w), '--m': `url(media/names_${w.id}.webp)` })) V.style.setProperty(k, v);
  $('#v-n').textContent = w.names; const ar = V.querySelector('.ar'); ar.hidden = !w.arabic; ar.style.display = w.arabic ? '' : 'none'; ar.setAttribute('aria-label', w.arabic || '');
  V.querySelector('h3').textContent = w.kind; V.querySelector('.tx').textContent = w.text; V.querySelector('.lk').textContent = w.look; V.querySelector('.cr').textContent = w.credit ? `Inspired by ${w.credit}. New artwork, story and code.` : '';
  roll.setAttribute('aria-label', `${w.names} invitation. ${w.act} with Enter, then scroll.`); V.classList.remove('free'); hush();
  film.poster = `media/${w.id}_closed.webp`; film.src = `media/${w.id}_tour.mp4`; film.onloadedmetadata = () => { if (me === job && !opened) film.currentTime = T.open; };
  const from = b.querySelector('.pic').getBoundingClientRect(); V.showModal(); document.documentElement.style.overflow = 'hidden'; b.classList.add('away'); roll.scrollTop = 0; plan(); roll.focus({ preventScroll: true });
  Sound.load(w.id);
  if (!calm && innerWidth > 600) { fly(from, false); V.animate([{ clipPath: `circle(${from.width * .6}px at ${from.x + from.width / 2}px ${from.y + from.height / 2}px)` }, { clipPath: `circle(150vmax at ${from.x + from.width / 2}px ${from.y + from.height / 2}px)` }], { duration: 750, easing: 'cubic-bezier(.3,0,.2,1)' }); }
  setTimeout(() => { if (me === job && !opened) say(w.act, 'tap'); }, calm ? 0 : 900); requestAnimationFrame(() => tick(me));
}
function fly(r, out) { const p = V.querySelector('.phone'), q = p.getBoundingClientRect(), a = { transform: `translate(${r.x + r.width / 2 - q.x - q.width / 2}px,${r.y + r.height / 2 - q.y - q.height / 2}px) scale(${r.width / q.width})` }, z = { transform: 'none' }; return p.animate(out ? [z, a] : [a, z], { duration: out ? 380 : 900, easing: out ? 'cubic-bezier(.5,0,.8,.5)' : getComputedStyle(document.documentElement).getPropertyValue('--spring'), fill: out ? 'forwards' : 'none' }); }
function open() { if (opened) return; opened = true; hush(); Sound.start(); film.play().catch(() => { }); }
function ready() { V.classList.add('free'); if (!moved) { say(touch ? 'Swipe up' : 'Scroll down', 'swipe'); if (!calm) nudge(); } }
// The page itself bobs up a little, so it is clear that it moves.
function nudge() { const me = job, t0 = performance.now(), h = Math.min(130, stops[1].y * .5); let set = 0; (function f(n) { if (me !== job || moved || Math.abs(roll.scrollTop - set) > 3) return; const t = Math.min(1, (n - t0) / 1500); roll.scrollTop = h * Math.sin(Math.PI * t) ** 2; set = roll.scrollTop; if (t < 1) requestAnimationFrame(f); })(t0); }
const glide = y => roll.scrollTo({ top: y, behavior: calm ? 'instant' : 'smooth' });

function tick(me) {
  if (me !== job || !live) return; requestAnimationFrame(() => tick(me));
  if (!opened || film.readyState < 1) return;
  const now = film.currentTime, y = roll.scrollTop, i = near(y), s = stops[i], n = stops[i + 1], at = !n || y - s.y < 2;
  if (i === 0 && at && !V.classList.contains('free')) { if (now >= s.end - .05) { film.pause(); ready(); } else if (film.paused && !film.seeking) film.play().catch(() => { }); sounds(now, 0, true); return; }
  const want = at ? s.b : n.a + (n.b - n.a) * (y - s.y) / (n.y - s.y), gap = want - now;
  if (gap > .03) { back = false; if (gap > 7) { film.currentTime = want - .6; return; } film.playbackRate = Math.max(.5, Math.min(8, gap * 6)); if (film.paused) film.play().catch(() => { }); }
  else if (at && !back && now < s.end - .03) { film.playbackRate = 1; if (film.paused) film.play().catch(() => { }); }
  else if (at && back && now > s.end + .03 || !at && gap < -.05) { back = true; if (!film.paused) film.pause(); if (!film.seeking) { const to = at ? s.end : want; film.currentTime = Math.max(to, now - Math.max(.08, (now - to) * .45)); } }
  else { if (!film.paused) film.pause(); if (at) back = back && now < s.end - .1; }
  sounds(now, i, at);
  const m = roll.scrollHeight - roll.clientHeight; thumb.style.transform = `translateY(${(roll.clientHeight - 80) * (m ? y / m : 0)}px)`;
}
function sounds(now, i, at) {
  if (film.paused) return; const s = stops[i];
  if (at && film.playbackRate === 1 && now >= s.b - .02) { if (hold !== i) { hold = move = i; Sound.cut(now, s.end); } }
  else if (!at && !back && move !== i + 1 && film.playbackRate < 4) { move = i + 1; hold = -1; Sound.cut(stops[i + 1].a, stops[i + 1].end); }
  for (const [t, d] of T.say) if (!back && now >= t && now < t + 1.5) Sound.speak(d);
}
// Let go between two parts and it slides on to the next one, so nothing is left half drawn.
function settle() { if (!moved || touching || !live) return; const y = roll.scrollTop, i = near(y), s = stops[i], n = stops[i + 1]; if (n && y - s.y > 2) glide(dir > 0 ? n.y : s.y); }
roll.addEventListener('scroll', () => { const y = roll.scrollTop; if (Math.abs(y - lastY) > .5) dir = y > lastY ? 1 : -1; lastY = y; clearTimeout(idle); idle = setTimeout(settle, 170); }, { passive: true });
const used = () => { if (V.classList.contains('free') && !moved) { moved = true; hush(); } };
roll.addEventListener('wheel', e => { if (!opened && e.deltaY > 0) return open(); used(); }, { passive: true });
roll.addEventListener('touchstart', () => { touching = true; }, { passive: true }); roll.addEventListener('touchmove', () => { opened ? used() : open(); }, { passive: true });
for (const e of ['touchend', 'touchcancel']) roll.addEventListener(e, () => { touching = false; clearTimeout(idle); idle = setTimeout(settle, 170); }, { passive: true });
// With a mouse you can also drag the page, like a finger.
let drag = null; roll.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && V.classList.contains('free')) { drag = { y: e.clientY, s: roll.scrollTop, far: 0 }; roll.setPointerCapture(e.pointerId); touching = true; } });
roll.addEventListener('pointermove', e => { if (!drag) return; const d = drag.y - e.clientY; drag.far = Math.max(drag.far, Math.abs(d)); if (drag.far > 5) { used(); roll.scrollTop = drag.s + d; } });
for (const e of ['pointerup', 'pointercancel']) roll.addEventListener(e, () => { if (!drag) return; roll.far = drag.far; drag = null; touching = false; settle(); });
roll.addEventListener('click', () => { if (roll.far > 5) { roll.far = 0; return; } if (!opened) return open(); if (V.classList.contains('free')) { say(touch ? 'Swipe up' : 'Scroll down', 'swipe'); moved = false; setTimeout(() => { if (roll.scrollTop > 40) hush(); }, 2600); } });
roll.addEventListener('keydown', e => { const step = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 }[e.key]; if (!opened && (e.key === 'Enter' || step > 0)) { e.preventDefault(); return open(); } if (step && V.classList.contains('free')) { e.preventDefault(); used(); const i = near(roll.scrollTop); glide(stops[Math.max(0, Math.min(stops.length - 1, i + step))].y); } });
addEventListener('resize', () => { if (!live) return; const i = near(roll.scrollTop); plan(); roll.scrollTop = stops[i].y; });

async function put() { if (!live) return; if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); live = false; job++; film.pause(); Sound.stop(); hush(); const b = card; if (!calm) { if (b.id !== 'openit') b.scrollIntoView({ block: 'nearest' }); const r = b.querySelector('.pic').getBoundingClientRect(); V.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 380, fill: 'forwards' }); if (innerWidth > 600) await fly(r, true).finished.catch(() => { }); else await new Promise(f => setTimeout(f, 380)); } V.close(); V.getAnimations({ subtree: true }).forEach(a => a.cancel()); film.removeAttribute('src'); film.load(); document.documentElement.style.overflow = ''; b.classList.remove('away'); b.focus({ preventScroll: true }); window.lenis?.start(); }
$('#shut').onclick = put; V.addEventListener('cancel', e => { e.preventDefault(); put(); });
$('#snd').onclick = () => { const v = !Sound.on; Sound.set(v); $('#snd').setAttribute('aria-pressed', v); $('#snd').textContent = v ? 'Sound on' : 'Sound off'; };
$('#cards').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !live) pick(b); });
if (touch) $('#shut').textContent = 'Close';
