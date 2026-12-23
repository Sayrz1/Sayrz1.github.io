// "Make it yours": draws the visitor's card, and writes their choices into the email.
const Design = (() => {
  const COLS = [
    { n: 'Plum and lilac', c: '#4a1b52', p: '#e9d3f7', i: '#4a1b52', x: ['#9c4fb0', '#f2769b', '#6d57c4'] },
    { n: 'Cherry and cream', c: '#b52b15', p: '#fff0e4', i: '#a3230f', x: ['#e8694a', '#f2a93b', '#5d7a3a'] },
    { n: 'Forest and blush', c: '#14493a', p: '#ffdcd6', i: '#14493a', w: '#1f6b50', x: ['#d9536b', '#f08a7a', '#2f7a5c'] },
    { n: 'Cobalt and lemon', c: '#1d46b4', p: '#ffe574', i: '#1a3a9c', x: ['#ffffff', '#f58a2c', '#2f6fe0'] },
    { n: 'Pink and red', c: '#ef86a8', p: '#fff4f2', i: '#c11d3a', x: ['#c11d3a', '#f7a8bd', '#f0683c'] },
    { n: 'Midnight and gold', c: '#171c3f', p: '#f4c95d', i: '#171c3f', x: ['#fff2cc', '#2c3a86', '#d9762b'] }
  ];
  const LETS = [['Round', 'Calistoga', 150], ['Script', 'pick-script', 210], ['Theatre', 'pick-theatre', 142], ['Plain', 'Plex', 128]], PATS = ['Flowers', 'Sunbursts', 'Tiles', 'Stripes'];
  const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 1300; cv.setAttribute('role', 'img'); const g = cv.getContext('2d'), subs = [];
  const st = { a: 'Amelia', b: 'Noah', col: 0, let: 0, pat: 0 };
  const radios = (id, name, items, html) => { document.getElementById(id).innerHTML = items.map((v, i) => `<label>${`<input type="radio" name="${name}" value="${i}"${i ? '' : ' checked'}>`}${html(v, i)}</label>`).join(''); };
  radios('cols', 'col', COLS, v => `<span style="--c:${v.c};--p:${v.p}"></span>`); document.querySelectorAll('#cols input').forEach((e, i) => e.setAttribute('aria-label', COLS[i].n));
  radios('lets', 'let', LETS, v => `<span style="font-family:${v[1]}">${v[0]}</span>`); radios('pats', 'pat', PATS, v => `<span>${v}</span>`);
  function flower(x, y, r, c, m, k) { g.save(); g.translate(x, y); g.rotate(k); const n = 6; for (let j = 0; j < 2; j++) for (let i = 0; i < n; i++) { g.save(); g.rotate((i + j * .5) / n * Math.PI * 2); g.beginPath(); g.ellipse(0, -r * (.6 - j * .24), r * (.34 - j * .1), r * (.46 - j * .14), 0, 0, 7); g.fillStyle = j ? m : c; g.globalAlpha = j ? .75 : 1; g.fill(); g.restore(); } g.globalAlpha = 1; g.beginPath(); g.arc(0, 0, r * .17, 0, 7); g.fillStyle = m; g.fill(); g.restore(); }
  function leaf(x, y, r, c, k) { g.save(); g.translate(x, y); g.rotate(k); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(r * .5, -r * .55, 0, -r * 1.35); g.quadraticCurveTo(-r * .5, -r * .55, 0, 0); g.fillStyle = c; g.fill(); g.restore(); }
  // one repeat of the pattern in a band s wide, centred on x,y
  function motif(x, y, s, i, k) { const C = COLS[st.col], c = C.x[i % 3], d = C.x[(i + 1) % 3];
    if (st.pat === 0) { leaf(x, y, s * .55, C.x[2], i * 1.7); leaf(x, y, s * .55, C.x[2], i * 1.7 + 2.4); flower(x, y, s * (.52 + .12 * (i % 3 === 0)), C.x[i % 2], i % 2 ? C.x[0] : C.i, i); }
    else if (st.pat === 1) { g.save(); g.translate(x, y); g.rotate(k); for (let j = 0; j < 16; j++) { g.rotate(Math.PI / 8); g.beginPath(); g.moveTo(-s * .05, -s * .2); g.lineTo(0, -s * (j % 2 ? .5 : .38)); g.lineTo(s * .05, -s * .2); g.fillStyle = j % 2 ? c : C.i; g.fill(); } g.beginPath(); g.arc(0, 0, s * .16, 0, 7); g.fillStyle = d; g.fill(); g.restore(); }
    else if (st.pat === 2) { g.save(); g.translate(x, y); g.fillStyle = i % 2 ? C.i : c; g.fillRect(-s / 2, -s / 2, s + 1, s + 1); g.fillStyle = C.p; for (let j = 0; j < 4; j++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * .42, -s * .06, s * .44, -s * .44); g.quadraticCurveTo(s * .06, -s * .42, 0, 0); g.fill(); } g.beginPath(); g.arc(0, 0, s * .1, 0, 7); g.fillStyle = d; g.fill(); g.restore(); }
    else { g.save(); g.translate(x, y); g.rotate(k); for (let j = 0; j < 4; j++) { g.fillStyle = j % 2 ? C.p : (i % 2 ? C.i : c); g.fillRect(-s / 2 + j * s / 4, -s / 2, s / 4 + 1, s); } g.restore(); } }
  function draw() {
    const C = COLS[st.col], [, face, size] = LETS[st.let], W = 1000, H = 1300, s = 100; g.fillStyle = C.p; g.fillRect(0, 0, W, H);
    let i = 0; for (let x = s / 2; x < W; x += s) motif(x, s / 2, s, i++, 0); for (let y = s * 1.5; y < H; y += s) motif(W - s / 2, y, s, i++, Math.PI / 2); for (let x = W - s * 1.5; x > 0; x -= s) motif(x, H - s / 2, s, i++, 0); for (let y = H - s * 1.5; y > s; y -= s) motif(s / 2, y, s, i++, Math.PI / 2);
    g.strokeStyle = C.i; g.lineWidth = 4; g.strokeRect(s + 22, s + 22, W - 2 * s - 44, H - 2 * s - 44);
    g.fillStyle = C.i; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const fit = (t, y, z) => { g.font = `${face === 'Plex' ? 600 : 400} ${z}px ${face},Plex,sans-serif`; const w = g.measureText(t).width; if (w > 690) g.font = g.font.replace(/[\d.]+px/, z * 690 / w + 'px'); g.fillText(t, W / 2, y); };
    fit(st.a || 'Your name', 400, size); fit('&', 545, size * .72); fit(st.b || 'Your love', 710, size);
    g.font = '500 44px Plex,sans-serif'; g.fillText('are getting married', W / 2, 850); g.fillText('and you are invited', W / 2, 912);
    cv.setAttribute('aria-label', `A card reading ${st.a} and ${st.b} are getting married`);
    document.getElementById('mail').href = `mailto:s.ayrzpersonal@gmail.com?subject=${encodeURIComponent(`Our wedding invitation: ${st.a} and ${st.b}`)}&body=${encodeURIComponent(`Hello Sama,\n\nWe tried a design on your site:\nNames: ${st.a} and ${st.b}\nColours: ${COLS[st.col].n}\nLettering: ${LETS[st.let][0]}\nPattern: ${PATS[st.pat]}\n\nOur wedding date is:\nWe would also like to change:\n`)}`;
    for (const f of subs) f(st, C);
  }
  const form = document.getElementById('make'); form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('input', () => { st.a = form.a.value.trim(); st.b = form.b.value.trim(); for (const k of ['col', 'let', 'pat']) st[k] = +form.elements[k].value; draw(); });
  document.getElementById('flat').append(cv);
  Promise.all(LETS.map(l => document.fonts.load(`${l[1] === 'Plex' ? 600 : 400} 60px ${l[1]}`, 'Aa&'))).then(draw, draw); draw();
  return { cv, st, COLS, on(f) { subs.push(f); draw(); } };
})();
