const list = WORK.filter(w => w.show), $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(hover:none)').matches;
const face = w => w.arabic ? 'f-arabic' : 'f-' + w.id;

// ---- one invitation: the real thing, running in the phone. site/i/<id> is made by tools/invites.mjs
const V = $('#v'), glass = $('.glass'), poster = $('#poster'), TALL = 844, THIN = 390;
let w, card, frame, live = false, job = 0;
// On a big screen the invitation is laid out for a real phone, then scaled to the drawn one, so nothing inside gets cramped.
function fit() { if (!frame) return; const k = innerWidth <= 820 ? 1 : glass.clientWidth / THIN; frame.style.cssText = `width:${glass.clientWidth / k}px;height:${glass.clientHeight / k}px;transform:scale(${k})`; }
// Every visit starts fresh: a reply sent last time would otherwise already be filled in.
function forget() { try { for (const k of Object.keys(localStorage)) if (/^(swan-|starlite\.|playhouse-)/.test(k)) localStorage.removeItem(k); } catch { } }

function pick(b) {
  window.lenis?.stop(); if (touch && innerWidth <= 600) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => { });
  const me = ++job; card = b; w = list[b.dataset.i]; live = true;
  for (const [k, v] of Object.entries({ '--bg': w.bg, '--fg': w.ink, '--b': w.btn, '--bi': w.btnInk, '--f': face(w), '--m': `url(media/names_${w.id}.webp)` })) V.style.setProperty(k, v);
  $('#v-n').textContent = w.names; const ar = V.querySelector('.ar'); ar.hidden = !w.arabic; ar.style.display = w.arabic ? '' : 'none'; ar.setAttribute('aria-label', w.arabic || '');
  V.querySelector('h3').textContent = w.kind; V.querySelector('.tx').textContent = w.text; V.querySelector('.lk').textContent = w.look;
  poster.src = `media/${w.id}_closed.webp`; V.classList.remove('on'); forget();
  const from = b.querySelector('.pic').getBoundingClientRect(); V.showModal(); document.documentElement.style.overflow = 'hidden'; b.classList.add('away');
  const wide = !calm && innerWidth > 600;
  if (wide) { fly(from, false); V.animate([{ clipPath: `circle(${from.width * .6}px at ${from.x + from.width / 2}px ${from.y + from.height / 2}px)` }, { clipPath: `circle(150vmax at ${from.x + from.width / 2}px ${from.y + from.height / 2}px)` }], { duration: 750, easing: 'cubic-bezier(.3,0,.2,1)' }); }
  setTimeout(() => { if (me === job && live) load(me); }, wide ? 700 : 0); // the phone lands first, then the invitation starts work
}
function load(me) {
  const f = frame = document.createElement('iframe'); f.title = `${w.names}, wedding invitation`; f.allow = 'autoplay; fullscreen; gyroscope; accelerometer; web-share; clipboard-write'; f.src = `i/${w.id}/index.html`; fit();
  f.onload = () => {
    if (me !== job) return; const d = f.contentDocument;
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && !e.defaultPrevented) put(); });
    d.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a && /^http/.test(a.protocol) && a.origin !== location.origin) { a.target = '_blank'; a.rel = 'noopener'; } }, true);
    Promise.race([d.fonts.ready, new Promise(r => setTimeout(r, 1500))]).then(() => setTimeout(() => { if (me === job) { V.classList.add('on'); f.focus({ preventScroll: true }); } }, 250));
  };
  glass.prepend(f);
}
function fly(r, out) { const p = V.querySelector('.phone'), q = p.getBoundingClientRect(), a = { transform: `translate(${r.x + r.width / 2 - q.x - q.width / 2}px,${r.y + r.height / 2 - q.y - q.height / 2}px) scale(${r.width / q.width})` }, z = { transform: 'none' }; return p.animate(out ? [z, a] : [a, z], { duration: out ? 380 : 900, easing: out ? 'cubic-bezier(.5,0,.8,.5)' : getComputedStyle(document.documentElement).getPropertyValue('--spring'), fill: out ? 'forwards' : 'none' }); }
addEventListener('resize', fit);
async function put() {
  if (!live) return; live = false; job++; if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  frame?.remove(); frame = null; V.classList.remove('on'); // taking the frame away also stops its music
  const b = card; if (!calm) { b.scrollIntoView({ block: 'nearest' }); const r = b.querySelector('.pic').getBoundingClientRect(); V.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 380, fill: 'forwards' }); if (innerWidth > 600) await fly(r, true).finished.catch(() => { }); else await new Promise(f => setTimeout(f, 380)); }
  V.close(); V.getAnimations({ subtree: true }).forEach(a => a.cancel()); document.documentElement.style.overflow = ''; b.classList.remove('away'); b.focus({ preventScroll: true }); window.lenis?.start();
}
$('#shut').onclick = put; V.addEventListener('cancel', e => { e.preventDefault(); put(); });
$('#cards').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b && !live) pick(document.querySelector(`.card[data-i="${b.dataset.i}"]`)); });
if (touch) $('#shut').textContent = 'Close';


// ---- the table: smooth scrolling, flowers that sit above the cloth, and cards laid as you reach them
const lenis = window.lenis = !calm && !touch && window.Lenis ? new Lenis({ lerp: .1, anchors: true }) : null;
const seats = document.querySelectorAll('.seat');
if (calm || !window.IntersectionObserver) seats.forEach(s => s.classList.add('in'));
else { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -22% 0px' }); seats.forEach(s => io.observe(s)); }
if (lenis) {
  const top = $('.flowers'), LIFT = 1.035, high = matchMedia('(min-width:1001px)'); // things nearer the eye grow from the middle of the screen
  const lift = () => { const c = scrollY + innerHeight / 2; top.style.transform = high.matches ? `translate3d(0,${(-c * (LIFT - 1)).toFixed(1)}px,0) scale(${LIFT})` : ''; };
  lenis.on('scroll', lift); addEventListener('resize', lift); lift();
  (function run(t) { lenis.raf(t); requestAnimationFrame(run); })(0);
}
