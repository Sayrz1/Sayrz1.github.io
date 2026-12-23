const list = WORK.filter(w => w.show && FILMS[w.id]), $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(hover:none)').matches;
const LEAN = [-3, 2, -1.6, 2.6, -2.2, 1.8, -2.8], DROP = [8, -10, 6, -6, 10, -8, 5], SIZE = { clementine: '1.3rem', starlite: '1.1rem', swan: '1.75rem', limoni: '1.4rem', playhouse: '1.2rem', naranjos: '1.45rem' };
const face = w => w.arabic ? 'f-arabic' : 'f-' + w.id;
document.body.style.setProperty('--n', list.length);
$('#cards').innerHTML = list.map((w, i) => `<li style="--i:${i}"><button data-i="${i}" aria-label="Pick up ${w.names}, ${w.kind}" style="--r:${LEAN[i % 7]}deg;--y:${DROP[i % 7]}px;--f:${face(w)};--fs:${SIZE[w.id] || "1.5rem"}"><span class="pic"><img src="media/${w.id}_closed.webp" width="585" height="1266" alt="" loading="lazy"></span><span class="nm">${w.names}</span></button></li>`).join('');

// ---- one invitation. The visitor's scroll picks the frame of a film of the real thing, so none of its code is here.
const V = $('#v'), roll = $('#roll'), long = $('#long'), tip = $('#tip'), thumb = $('#thumb');
let w, T, card, live = false, opened = false, free = false, moved = false, job = 0, t0 = 0, pos = 0, cue = 0;
const STEP = 7; // pixels of scroll per frame on an 844 high screen, as filmed by tools/film.mjs
const step = () => STEP * roll.clientHeight / 844;
function plan() { long.style.height = (T.n - T.open) * step() + roll.clientHeight + 'px'; }
function say(t, kind) { tip.className = kind; tip.lastElementChild.textContent = t; void tip.offsetWidth; tip.classList.add('on'); }
const hush = () => tip.classList.remove('on');

function pick(b) {
  window.lenis?.stop(); if (touch && innerWidth <= 600) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { });
  const me = ++job; card = b; w = list[b.dataset.i]; T = FILMS[w.id]; opened = moved = free = false; pos = cue = 0; live = true;
  for (const [k, v] of Object.entries({ '--bg': w.bg, '--fg': w.ink, '--b': w.btn, '--bi': w.btnInk, '--f': face(w), '--m': `url(media/names_${w.id}.webp)` })) V.style.setProperty(k, v);
  $('#v-n').textContent = w.names; const ar = V.querySelector('.ar'); ar.hidden = !w.arabic; ar.style.display = w.arabic ? '' : 'none'; ar.setAttribute('aria-label', w.arabic || '');
  V.querySelector('h3').textContent = w.kind; V.querySelector('.tx').textContent = w.text; V.querySelector('.lk').textContent = w.look; V.querySelector('.cr').textContent = w.credit ? `Inspired by ${w.credit}. New artwork, story and code.` : '';
  roll.setAttribute('aria-label', `${w.names} invitation. ${w.act} with Enter, then scroll.`); V.classList.remove('free'); hush();
  Film.open(T, `media/${w.id}_closed.webp`);
  const from = b.querySelector('.pic').getBoundingClientRect(); V.showModal(); document.documentElement.style.overflow = 'hidden'; b.classList.add('away'); roll.scrollTop = 0; plan(); roll.focus({ preventScroll: true });
  Sound.load(w.id);
  if (!calm && innerWidth > 600) { fly(from, false); V.animate([{ clipPath: `circle(${from.width * .6}px at ${from.x + from.width / 2}px ${from.y + from.height / 2}px)` }, { clipPath: `circle(150vmax at ${from.x + from.width / 2}px ${from.y + from.height / 2}px)` }], { duration: 750, easing: 'cubic-bezier(.3,0,.2,1)' }); }
  setTimeout(() => { if (me === job && !opened) say(w.act, 'tap'); }, calm ? 0 : 900); requestAnimationFrame(n => tick(me, n));
}
function fly(r, out) { const p = V.querySelector('.phone'), q = p.getBoundingClientRect(), a = { transform: `translate(${r.x + r.width / 2 - q.x - q.width / 2}px,${r.y + r.height / 2 - q.y - q.height / 2}px) scale(${r.width / q.width})` }, z = { transform: 'none' }; return p.animate(out ? [z, a] : [a, z], { duration: out ? 380 : 900, easing: out ? 'cubic-bezier(.5,0,.8,.5)' : getComputedStyle(document.documentElement).getPropertyValue('--spring'), fill: out ? 'forwards' : 'none' }); }
function open() { if (opened) return; opened = true; hush(); Sound.start(); Sound.cut(...T.start); t0 = 0; }
function ready() { free = true; V.classList.add('free'); say(touch ? 'Swipe up' : 'Scroll down', 'swipe'); if (!calm) nudge(); }
// The page itself bobs up a little, so it is clear that it moves.
function nudge() { const me = job, n0 = performance.now(), h = Math.min(110, roll.clientHeight * .14); let set = 0; (function f(n) { if (me !== job || moved || Math.abs(roll.scrollTop - set) > 3) return; const t = Math.min(1, Math.max(0, n - n0) / 1500); roll.scrollTop = h * Math.sin(Math.PI * t) ** 2; set = roll.scrollTop; if (t < 1) requestAnimationFrame(f); })(n0); }

function tick(me, now) {
  if (me !== job || !live) return; requestAnimationFrame(n => tick(me, n));
  if (!opened) return Film.show(0);
  if (!free) { // the opening plays by itself, and waits if the film is still arriving
    const want = t0 ? (now - t0) * .03 : 0; if (!t0 || want > Film.loaded + 1) { t0 = now - pos / .03; } else pos = want;
    if (pos >= T.open - 1) { pos = T.open - 1; ready(); } return Film.show(pos);
  }
  const y = roll.scrollTop, was = pos; pos = T.open - 1 + y / step(); Film.show(pos); if (pos > was) sounds(was);
  const m = roll.scrollHeight - roll.clientHeight; thumb.style.transform = `translateY(${(roll.clientHeight - 80) * (m ? y / m : 0)}px)`;
}
function sounds(was) { const over = f => f > was && f <= pos; if (pos - was < 40) { const c = T.cue.filter(c => over(c[0])).pop(); if (c) Sound.cut(c[1], c[2]); } for (const [f, d] of T.say) if (over(f)) Sound.speak(d); }
const used = () => { if (free && !moved) { moved = true; hush(); } };
roll.addEventListener('wheel', e => { if (!opened && e.deltaY > 0) return open(); used(); }, { passive: true });
roll.addEventListener('touchmove', () => { opened ? used() : open(); }, { passive: true });
// With a mouse you can also drag the page, like a finger, and throw it.
let drag = null, coast = 0; roll.addEventListener('pointerdown', e => { coast++; if (e.pointerType === 'mouse' && free) { drag = { y: e.clientY, s: roll.scrollTop, far: 0, v: 0, l: e.clientY, t: e.timeStamp }; roll.setPointerCapture(e.pointerId); } });
roll.addEventListener('pointermove', e => { if (!drag) return; const d = drag.y - e.clientY, dt = e.timeStamp - drag.t; drag.far = Math.max(drag.far, Math.abs(d)); if (dt > 0) { drag.v = drag.v * .5 + (drag.l - e.clientY) / dt * .5; drag.l = e.clientY; drag.t = e.timeStamp; } if (drag.far > 5) { used(); roll.scrollTop = drag.s + d; } });
for (const e of ['pointerup', 'pointercancel']) roll.addEventListener(e, ev => { if (!drag) return; roll.far = drag.far; let v = ev.timeStamp - drag.t < 80 && drag.far > 5 ? drag.v : 0, y = roll.scrollTop, l = performance.now(); drag = null; const me = ++coast; if (Math.abs(v) > .1) requestAnimationFrame(function f(n) { if (me !== coast || !live) return; const dt = Math.max(0, n - l); l = n; roll.scrollTop = y += v * dt; v *= Math.exp(-dt / 325); if (Math.abs(v) > .02) requestAnimationFrame(f); }); });
roll.addEventListener('wheel', () => { coast++; }, { passive: true });
roll.addEventListener('click', () => { if (roll.far > 5) { roll.far = 0; return; } if (!opened) return open(); if (free && roll.scrollTop < 40) { say(touch ? 'Swipe up' : 'Scroll down', 'swipe'); moved = false; } });
roll.addEventListener('scroll', () => { if (free && !moved && roll.scrollTop > 160) used(); }, { passive: true });
roll.addEventListener('keydown', e => { const go = ['ArrowDown', 'PageDown', ' ', 'ArrowUp', 'PageUp', 'End', 'Home'].includes(e.key); if (!opened && (e.key === 'Enter' || go)) { e.preventDefault(); return open(); } if (go) used(); });
addEventListener('resize', () => { if (!live) return; const p = pos; plan(); if (free) roll.scrollTop = (p - T.open + 1) * step(); });

async function put() { if (!live) return; if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); live = false; job++; Sound.stop(); hush(); const b = card; if (!calm) { if (b.id !== 'openit') b.scrollIntoView({ block: 'nearest' }); const r = b.querySelector('.pic').getBoundingClientRect(); V.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 380, fill: 'forwards' }); if (innerWidth > 600) await fly(r, true).finished.catch(() => { }); else await new Promise(f => setTimeout(f, 380)); } V.close(); V.getAnimations({ subtree: true }).forEach(a => a.cancel()); Film.close(); document.documentElement.style.overflow = ''; b.classList.remove('away'); b.focus({ preventScroll: true }); window.lenis?.start(); }
$('#shut').onclick = put; V.addEventListener('cancel', e => { e.preventDefault(); put(); });
$('#snd').onclick = () => { const v = !Sound.on; Sound.set(v); $('#snd').setAttribute('aria-pressed', v); $('#snd').textContent = v ? 'Sound on' : 'Sound off'; };
$('#cards').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !live) pick(b); });
if (touch) $('#shut').textContent = 'Close';
