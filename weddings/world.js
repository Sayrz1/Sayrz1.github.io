// The purple table in 3D. Scrolling moves the camera: envelope, whole table, one invitation at a time, then the visitor's own.
import * as T from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
const cv = $('#world'), N = list.length, body = document.body; let R;
try { if (calm) throw 0; R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch { body.classList.add('plain'); }
if (R) start();
function start() {
  const lerp = T.MathUtils.lerp, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); }, V3 = (x, y, z) => new T.Vector3(x, y, z);
  let dirty = 60, pop = 0; const wake = (n = 50) => { dirty = Math.max(dirty, n); };
  let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  R.outputColorSpace = T.SRGBColorSpace; R.toneMapping = T.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 80); S.background = new T.Color('#5a1f55'); S.fog = new T.Fog('#5a1f55', 16, 34);
  const pm = new T.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), .04).texture; S.environmentIntensity = .34; pm.dispose();
  const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
  const tex = (c, srgb) => { const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };

  // low evening sun through a window with leaves outside
  const gobo = tex(paint(512, 512, (g, w) => { g.fillStyle = '#4a3a34'; g.fillRect(0, 0, w, w); g.filter = 'blur(5px)'; g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.fillRect(40 + i * 148, 40 + j * 148, 134, 134); g.fillStyle = '#4a3a34'; for (let i = 0; i < 70; i++) { const a = rnd(0, 6.3), x = rnd(230, 520), y = rnd(-10, 260) * (x / 520); g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, rnd(9, 15), rnd(26, 40), 0, 0, 7); g.fill(); g.restore(); } }), true);
  const sun = new T.SpotLight('#ffe2bd', 430, 0, .62, .5, 1.6); sun.position.set(-9, 10, -7); sun.target.position.set(.4, 0, .6); sun.map = gobo; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 4; sun.shadow.camera.far = 30; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 5;
  const fill = new T.HemisphereLight('#ffe9dc', '#3c1039', 1.15), key = new T.DirectionalLight('#fff4e8', 0); key.position.set(3, 9, 9); S.add(sun, sun.target, fill, key);

  // the cloth: soft folds and a linen weave
  const weave = tex(paint(256, 256, (g, w) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, w); for (let i = 0; i < w; i += 4) { const a = rnd(90, 175); g.fillStyle = `rgba(${a},${a},${a},.55)`; g.fillRect(i, 0, 2.4, w); const b = rnd(90, 175); g.fillStyle = `rgba(${b},${b},${b},.55)`; g.fillRect(0, i, w, 2.4); } })); weave.wrapS = weave.wrapT = T.RepeatWrapping; weave.repeat.set(34, 34);
  const cg = new T.PlaneGeometry(46, 46, 260, 260); cg.rotateX(-Math.PI / 2); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), far = clamp((Math.hypot(x * .8, z) - 4.4) / 5); const f = Math.sin(x * .55 + Math.sin(z * .34) * 1.9) * .5 + Math.sin(z * .8 + x * .42 + Math.sin(x * .7) * 1.2) * .5; p.setY(i, f * (.035 + far * .42) - .05 + Math.pow(Math.abs(Math.sin(x * .31 + z * .17)), 14) * .1 * far); } cg.computeVertexNormals(); }
  const cloth = new T.Mesh(cg, new T.MeshStandardMaterial({ color: '#5a1f55', roughness: .93, bumpMap: weave, bumpScale: 3 })); cloth.receiveShadow = true; S.add(cloth);

  // the phones
  const rr = (w, h, r) => { const s = new T.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return s; };
  const PW = 1.3, PH = PW * 844 / 390, bodyG = new T.ExtrudeGeometry(rr(PW + .05, PH + .05, .17), { depth: .06, bevelEnabled: true, bevelThickness: .025, bevelSize: .025, bevelSegments: 5, curveSegments: 14 }); bodyG.translate(0, 0, -.06);
  const scrG = new T.ShapeGeometry(rr(PW, PH, .15), 14); { const p = scrG.attributes.position, u = scrG.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / PW + .5, p.getY(i) / PH + .5); }
  const sqG = new T.PlaneGeometry(PW, PH);
  const caseM = new T.MeshStandardMaterial({ color: '#19161c', metalness: .85, roughness: .32 }), load = new T.TextureLoader();
  const SPOT = [[-4.5, -1.7, .16], [-1.65, -1.95, -.09], [1.25, -1.65, .1], [4.2, -1.9, -.14], [-4.25, 1.85, -.12], [-1.3, 1.6, .13], [1.6, 1.95, -.07], [4.45, 1.65, .11]], SPOTM = [[-.76, -4.72, .035], [.77, -4.5, -.03], [-.77, -1.6, -.03], [.76, -1.38, .035], [-.76, 1.52, .03], [.77, 1.74, -.035], [-.77, 4.64, -.03], [.76, 4.86, .03]];
  const DEAL = [[-1.2, -7.4, .1], [.75, -5.1, -.12], [2.5, -3.5, .12], [4.7, -3.0, -.1], [5.3, -.1, .16], [5.7, 3.0, -.2], [1.5, 4.55, .5], [-4.4, -8, -.2]], DEALM = [[-1.25, 6.1, .16], [.75, 6.5, -.12], [-5, 1, .5], [5, 0, -.5], [-5, 4, .6], [5, 4, -.6], [-5, 8, .4], [5, 8, -.4]];
  const phones = list.map((w, i) => { const g = new T.Group(), m = new T.MeshPhysicalMaterial({ color: '#fff', roughness: .5, clearcoat: 1, clearcoatRoughness: .06, emissive: '#fff', emissiveIntensity: .3 }), s = new T.Mesh(scrG, m), b = new T.Mesh(bodyG, caseM); s.position.z = .028; b.castShadow = s.receiveShadow = true; g.add(b, s); g.userData.i = i; S.add(g);
    const p = { g, m, s, b, i, w, hover: 0 }; load.load(`media/${w.id}_closed.webp`, t => { t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; p.still = t; m.map = m.emissiveMap = t; m.needsUpdate = true; R.initTexture(t); wake(); }); return p; });

  // the visitor's envelope, with a card inside
  const grain = tex(paint(256, 256, (g, w) => { const d = g.createImageData(w, w); for (let i = 0; i < d.data.length; i += 4) { const v = 118 + rnd(0, 34); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); })); grain.wrapS = grain.wrapT = T.RepeatWrapping; grain.repeat.set(.8, .8);
  const EW = 3.5, EH = 2.4, env = new T.Group(), paper = new T.MeshStandardMaterial({ roughness: .86, bumpMap: grain, bumpScale: .5 }), inner = new T.MeshStandardMaterial({ roughness: .9, side: T.DoubleSide }), wax = new T.MeshPhysicalMaterial({ roughness: .34, clearcoat: .6, clearcoatRoughness: .3 });
  const slab = (pts, d = .012, m = paper) => { const s = new T.Shape(); pts(s); const e = new T.Mesh(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .008, bevelThickness: .006, bevelSegments: 2, curveSegments: 24 }), m); e.castShadow = e.receiveShadow = true; return e; };
  const X = EW / 2, Y = EH / 2, back = slab(s => { s.moveTo(-X, -Y); s.lineTo(X, -Y); s.lineTo(X, Y); s.lineTo(-X, Y); }), lining = slab(s => { s.moveTo(-X + .1, -Y + .1); s.lineTo(X - .1, -Y + .1); s.lineTo(X - .1, Y - .02); s.lineTo(-X + .1, Y - .02); }, .002, inner); lining.position.z = .022;
  const sideL = slab(s => { s.moveTo(-X, -Y); s.lineTo(-.18, -.1); s.quadraticCurveTo(-.06, 0, -.18, .1); s.lineTo(-X, Y); }), sideR = sideL.clone(); sideR.geometry = sideL.geometry.clone().rotateY(Math.PI); sideL.position.z = .075; sideR.position.z = .087;
  const front = slab(s => { s.moveTo(-X, -Y); s.lineTo(X, -Y); s.lineTo(.2, .12); s.quadraticCurveTo(0, .26, -.2, .12); }); front.position.z = .1;
  const hinge = new T.Group(); hinge.position.set(0, Y, .12); const flapS = s => { s.moveTo(-X, 0); s.lineTo(-.24, -1.34); s.quadraticCurveTo(0, -1.52, .24, -1.34); s.lineTo(X, 0); }, flap = slab(flapS), flapIn = slab(s => { s.moveTo(-X + .22, -.05); s.lineTo(-.2, -1.24); s.quadraticCurveTo(0, -1.38, .2, -1.24); s.lineTo(X - .22, -.05); }, .002, inner); flapIn.position.z = -.012;
  const seal = new T.Group(); { const s = new T.Shape(); for (let i = 0; i <= 80; i++) { const a = i / 80 * Math.PI * 2, r = .33 + .018 * Math.sin(a * 3 + 1) + .014 * Math.sin(a * 7) + .009 * Math.sin(a * 11 + 2); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } const b = new T.Mesh(new T.ExtrudeGeometry(s, { depth: .03, bevelEnabled: true, bevelSize: .035, bevelThickness: .035, bevelSegments: 6 }), wax), ring = new T.Mesh(new T.TorusGeometry(.245, .016, 10, 60), wax); ring.position.z = .066; b.castShadow = true; seal.add(b, ring); }
  const heart = (() => { const s = new T.Shape(); s.moveTo(0, -.13); s.bezierCurveTo(-.2, .0, -.15, .15, -.06, .14); s.bezierCurveTo(-.02, .135, 0, .11, 0, .08); s.bezierCurveTo(0, .11, .02, .135, .06, .14); s.bezierCurveTo(.15, .15, .2, .0, 0, -.13); return new T.Mesh(new T.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelSize: .012, bevelThickness: .014, bevelSegments: 4 }), wax); })(); heart.position.z = .062; seal.add(heart); seal.position.set(0, -1.3, .02);
  hinge.add(flap, flapIn, seal);
  const cardT = tex(Design.cv, true), CW = 2.02, CH = CW * 1.3, card = new T.Mesh(new T.BoxGeometry(CW, CH, .018), [0, 0, 0, 0, 1, 0].map(f => new T.MeshStandardMaterial({ map: f ? cardT : null, color: '#fff', roughness: .8, bumpMap: f ? grain : null, bumpScale: .3 }))); card.position.z = .052; card.castShadow = card.receiveShadow = true;
  env.add(back, lining, card, sideL, sideR, front, hinge); S.add(env);
  let cd = new T.Color('#5a1f55'); Design.on((st, C) => { cardT.needsUpdate = true; paper.color.set(C.p).multiplyScalar(.97); inner.color.set(C.x[0]); C.w ? wax.color.set(C.w) : wax.color.set(C.i).lerp(new T.Color(C.x[0]), .25); card.material[0].color.set(C.p); cd.set(C.c); pop = 1; wake(); });

  // petals
  const pg = new T.PlaneGeometry(.26, .34, 5, 6); { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), v = (y + .17) / .34; p.setX(i, x * (.35 + Math.sin(v * 2.4) * .75)); p.setZ(i, x * x * 2.6 + (v - .4) ** 2 * .16); } pg.rotateX(-Math.PI / 2); pg.computeVertexNormals(); }
  const PN = 130, petals = new T.InstancedMesh(pg, new T.MeshStandardMaterial({ roughness: .7, side: T.DoubleSide }), PN), o = new T.Object3D(), PC = ['#ffd9d2', '#f78f8a', '#ffb35c', '#fff1e2', '#ec5a72'];
  for (let i = 0; i < PN; i++) { let px, pz; do { const r = Math.pow(rnd(), .7) * 9.5, a = rnd(0, 6.3); px = Math.cos(a) * r; pz = Math.sin(a) * r * .8 + .4; } while (innerWidth / innerHeight < .82 ? Math.abs(px) < (pz < -1 ? 9 : 1.62) && pz < 6.6 : px < .2 && px > -7 && pz > -2.6 && pz < 3.6); o.position.set(px, .03, pz); o.rotation.set(rnd(-.3, .3), rnd(0, 6.3), rnd(-.3, .3)); o.scale.setScalar(rnd(.6, 1.15)); o.updateMatrix(); petals.setMatrixAt(i, o.matrix); petals.setColorAt(i, new T.Color(PC[Math.floor(rnd(0, 5))])); } petals.castShadow = petals.receiveShadow = true; S.add(petals);

  // ---- where everything stands at each part of the page
  const ROW = -5.0, PAN = 9.6; // on a phone the camera travels down the two columns, this far
  let W, H, tall, full, sharp = 1, slow = .012, C = {}; const began = performance.now(); const rig = new T.PerspectiveCamera();
  const look = (p, t, fov) => { rig.position.copy(p); rig.up.set(0, 1, 0); rig.lookAt(t); return { p: p.clone(), q: rig.quaternion.clone(), fov }; };
  function size() { W = innerWidth; H = cv.clientHeight; tall = W / H < .82; full = tall && W <= 600; // on a phone the invitation itself fills the screen, with no phone drawn round it
    const asp = W / H, k = tall ? 1 : clamp(1.7 / asp, 1, 1.75); R.setPixelRatio(Math.min(devicePixelRatio, 2.5) * sharp); R.setSize(W, H, false); cam.aspect = asp;
    C.hero = tall ? look(V3(0, 9.2, 11.2), V3(0, 0, 1.7), 34) : look(V3(-.5, 5.2 * k, 9.2 * k), V3(-.35, 0, .1), 32);
    C.table = tall ? look(V3(0, 10.3, ROW + 1.5), V3(0, 0, ROW), 36) : look(V3(0, 13 * k, 6.6 * k), V3(0, 0, -.85), 32);
    C.pick = look(V3(0, 6.6, 10.4), V3(0, 1.2, 0), 32); C.mine = look(V3(0, 5.6, 10.8), V3(0, 1, 0), 32); wake(); }
  const M = new T.Matrix4(), one = V3(1, 1, 1), E = new T.Euler();
  // a pose given in front of a camera: x and y as parts of the visible half width and height, d away
  const inView = (c, x, y, d, ry = 0, rx = 0, rz = 0) => { const h = Math.tan(c.fov * Math.PI / 360) * d, w = h * cam.aspect; return { p: V3(x * w, y * h, -d).applyQuaternion(c.q).add(c.p), q: c.q.clone().multiply(new T.Quaternion().setFromEuler(E.set(rx, ry, rz))) }; };
  const flatPose = (x, z, a, y = .1) => ({ p: V3(x, y, z), q: new T.Quaternion().setFromEuler(E.set(-Math.PI / 2, 0, a)) });
  const mix = (a, b, t) => ({ p: a.p.clone().lerp(b.p, t), q: a.q.clone().slerp(b.q, t) });

  let secs; const measure = () => { const y = s => { const r = $(s).getBoundingClientRect(); return [r.top + scrollY, r.height]; }; secs = { all: y('#all'), pick: y('#pick'), yours: y('#yours') }; };
  const step = () => (secs.pick[1] - innerHeight) / N, at = i => secs.pick[0] + step() * (i + .5);
  let y = -1, cur = -1, mx = 0, my = 0, tx = 0, ty = 0, hov = -1, last = 0, idx = 0, film = null, shown = 1;
  const ink = new T.Color(), bg = new T.Color(), CLOTH = new T.Color('#4b1947');

  function show(i) { if (i === cur) return; cur = i; const w = list[i], c = $('.card'), s = c.parentElement.style; for (const [k, v] of Object.entries({ '--wi': w.ink, '--wbg': w.bg, '--wb': w.btn, '--wbi': w.btnInk, '--wf': face(w), '--m': `url(media/names_${w.id}.webp)` })) s.setProperty(k, v);
    $('#nm').textContent = w.names; $('#kd').textContent = w.kind; $('#tx').textContent = w.text; $('#openit').dataset.i = i; $('#openit').setAttribute('aria-label', `Open ${w.names}`); const a = $('.card .ar'); a.style.display = w.arabic ? '' : 'none'; a.setAttribute('aria-label', w.arabic || '');
    $('#prev').disabled = !i; $('#next').disabled = i === N - 1; c.classList.remove('swap'); void c.offsetWidth; c.classList.add('swap'); }
  // the invitation in front plays its opening once, silently
  function play(i) { if (film && film.i === i) return; if (film) { film.v.pause(); film.v.removeAttribute('src'); film.v.load(); film.t?.dispose(); const p = phones[film.i]; p.m.map = p.m.emissiveMap = p.still || null; film = null; } if (i < 0) return;
    const v = document.createElement('video'); v.muted = v.playsInline = true; v.src = `media/${list[i].id}_peek.mp4`; const f = film = { i, v }; v.onplaying = () => { if (film !== f || f.t) return; f.t = new T.VideoTexture(v); f.t.colorSpace = T.SRGBColorSpace; const m = phones[i].m; m.map = m.emissiveMap = f.t; m.needsUpdate = true; }; f.go = setTimeout(() => film === f && v.play().catch(() => { }), 650); }

  function frame(now) {
    requestAnimationFrame(frame); lenis?.raf(now); const dt = Math.min(.05, (now - last) / 1000); last = now;
    // if a phone cannot keep up, give away a little sharpness
    if (dirty > 2 && now - began > 4000 && dt < .05) { slow = slow * .95 + dt * .05; if (slow > .024 && sharp > .6) { sharp = Math.max(.6, sharp * .82); slow = .014; size(); } }
    if ($('#v').open || document.hidden) { film?.v.pause(); return; }
    if (film?.t && film.v.paused && !film.v.ended) film.v.play().catch(() => { });
    if (Math.abs(scrollY - y) > .2) { y = scrollY; wake(); } if (film?.t && !film.v.paused) wake(2); mx += (tx - mx) * Math.min(1, dt * 4); my += (ty - my) * Math.min(1, dt * 4); if (Math.abs(tx - mx) + Math.abs(ty - my) > .002) wake(2);
    if (dirty-- <= 0) { dirty = 0; return; }
    const vh = innerHeight, a = smooth((y - vh * .06) / (vh * .84)), b = smooth((y - (secs.pick[0] - vh * .95)) / (vh * .95)), c = smooth((y - (secs.yours[0] - vh * .9)) / (vh * .9));
    // each invitation holds still for a while before the next arrives
    const raw = clamp((y - secs.pick[0]) / step() - .5, 0, N - 1), fl = Math.floor(raw), fr = raw - fl; idx = fl + smooth((fr - .24) / .52); const near = Math.round(idx); show(near); play(b > .8 && c < .2 ? near : -1);
    S.fog.near = lerp(16, 30, a * (1 - b)); S.fog.far = lerp(34, 56, a * (1 - b)); const cs = clamp(1 - c * 4); if (cs !== shown) { shown = cs; for (const e of ['.card', '.turn']) { $(e).style.opacity = cs; $(e).style.visibility = cs ? '' : 'hidden'; } } const wd = $('#all .words').style; wd.opacity = clamp((a - .86) * 8) * clamp(1 - b * 7); wd.visibility = wd.opacity > 0 ? '' : 'hidden';
    // camera
    const A = C.hero, B = C.table, P = C.pick, Q = C.mine, pan = tall ? clamp((y - vh) / (secs.pick[0] - vh * 1.95)) * PAN : 0, p = A.p.clone().lerp(V3(B.p.x, B.p.y, B.p.z + pan), a).lerp(P.p, b).lerp(Q.p, c), q = A.q.clone().slerp(B.q, a).slerp(P.q, b).slerp(Q.q, c); cam.fov = lerp(lerp(lerp(A.fov, B.fov, a), P.fov, b), Q.fov, c); cam.updateProjectionMatrix();
    cam.position.copy(p).add(V3(mx * .32 * (1 - b * .6), -my * .16, 0).applyQuaternion(q)); cam.quaternion.copy(q); cam.rotateY(mx * .018); cam.rotateX(my * .01);
    // colours: the cloth takes each invitation's own colour
    bg.set(list[Math.floor(idx)].bg).lerp(ink.set(list[Math.min(N - 1, Math.ceil(idx))].bg), idx % 1); bg.lerp(CLOTH, 1 - b).lerp(cd, c); cloth.material.color.copy(bg); S.background.copy(bg).multiplyScalar(.8); S.fog.color.copy(S.background); fill.groundColor.copy(bg);
    sun.intensity = lerp(430, 330, b * (1 - c)); key.intensity = lerp(0, 1.1, Math.max(b, c)); fill.intensity = lerp(1.15, 1.6, b * (1 - c));
    cloth.position.y = petals.position.y = -2 * b * (1 - c); petals.position.y -= .5 * b * (1 - c); petals.visible = b < .98 || c > .02;
    // phones
    const spots = tall ? SPOTM : SPOT, deal = tall ? DEALM : DEAL, dn = tall ? 11 : 7.9;
    for (const f of phones) { const s0 = deal[f.i % 8], s1 = spots[f.i % 8], ad = smooth(a * 1.25 - f.i * .03), s = [0, 1, 2].map(j => lerp(s0[j], s1[j], ad)); if (c > 0) { s[0] *= 1 + c * .3; s[1] -= c * 6; } const k = f.i - idx, ak = Math.abs(k), sg = Math.sign(k), lag = smooth(b * 1.35 - Math.min(ak, 3) * .1), up = lag * (1 - smooth(c * 1.3));
      const near1 = Math.min(1, ak), x = tall ? sg * (near1 * .98 + Math.max(0, ak - 1) * .8) : .29 + sg * (near1 * (sg < 0 ? .4 : .5) + Math.max(0, ak - 1) * .34), front = full ? inView(P, sg * (near1 * 2.12 + Math.max(0, ak - 1) * 2), 0, Math.min(PW / cam.aspect, PH) / 2 / Math.tan(P.fov * Math.PI / 360) * .985, -sg * near1 * .2) : inView(P, x, (tall ? .19 : 0) - (sg < 0 && !tall ? smooth((ak - 1) * 1.4) * 2.4 : 0), dn + near1 * (tall ? 2.6 : 2.4) + Math.max(0, ak - 1) * 1.1, -sg * near1 * .62 + mx * .1 * (1 - near1), 0, 0);
      f.hover += ((hov === f.i ? 1 : 0) - f.hover) * Math.min(1, dt * 9); if (f.hover > .01 && f.hover < .99) wake(2);
      const flat = flatPose(s[0], s[1], s[2] * (1 - f.hover * .7), .1 + f.hover * .55 + Math.sin(ad * Math.PI) * (.25 + f.i * .13)), t = mix(flat, front, up); t.p.y += Math.sin(up * Math.PI) * 1.2;
      f.g.position.copy(t.p); f.g.quaternion.copy(t.q); f.g.scale.setScalar(1 + (1 - up) * f.hover * .05); f.m.emissiveIntensity = lerp(.3, .86, up) * lerp(1, full ? 1 : .8, near1 * up); f.m.color.setScalar(lerp(1, .3, up)); f.m.envMapIntensity = lerp(1, .12, up); f.m.clearcoat = lerp(1, .12, up); f.m.specularIntensity = lerp(1, .25, up); f.g.visible = up < .02 || ak < 3.4; const bare = full && up > .8; f.b.visible = !bare; f.s.geometry = bare ? sqG : scrG; }
    // the envelope: lying in front at the start, off the table for the middle, standing up at the end
    const he = tall ? flatPose(0, 3.1, .06, .06) : flatPose(2.15, 1.15, -.1, .06), gone = tall ? flatPose(-5.5, 9, .9, .06) : flatPose(4.5, 11, -1.1, .06), me = inView(Q, tall ? 0 : -.43, tall ? .24 : -.32, tall ? 13.6 : 10.2, tall ? 0 : .16 + mx * .12, -.04, tall ? 0 : .025);
    const e0 = mix(he, gone, smooth(a * 1.05)), et = c > 0 ? mix(gone, me, smooth(c * 1.08)) : e0; env.position.copy(et.p); env.quaternion.copy(et.q); env.scale.setScalar(tall ? lerp(.94, .93, c) : lerp(1.12, 1, c));
    pop *= Math.pow(.02, dt); if (pop > .01) wake(2); const op = smooth((c - .55) / .3), rise = smooth((c - .74) / .26); hinge.rotation.x = -op * Math.PI * 1.02; hinge.position.z = lerp(.12, .03, op); const hop = Math.sin(pop * Math.PI) * .07; card.position.y = lerp(-Y + CH / 2 + .06 - .32, Y + CH / 2 - 1.08, rise) + hop * rise; card.scale.y = 1; card.visible = c > .4; card.rotation.z = Math.sin(pop * 5) * .012 * pop;
    R.render(S, cam); window.__draws = (window.__draws || 0) + 1;
  }

  // ---- pointing, tapping and swiping
  const ray = new T.Raycaster(), pt = new T.Vector2(), hit = e => { pt.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(pt, cam); const h = ray.intersectObjects(phones.filter(p => p.g.visible).map(p => p.g), true)[0]; return h ? h.object.parent.userData.i : -1; };
  const go = i => { const t = at(Math.max(0, Math.min(N - 1, i))); lenis ? lenis.scrollTo(t, { duration: 1.1 }) : scrollTo({ top: t, behavior: 'smooth' }); }, inPick = () => y > secs.pick[0] - innerHeight * .3 && y < secs.yours[0] - innerHeight * .5;
  function openIt() { const p = phones[Math.round(idx)], q = [[-1, -1], [1, 1]].map(([a, b]) => V3(a * PW / 2, b * PH / 2, .03).applyMatrix4(p.g.matrixWorld).project(cam)), l = (q[0].x + 1) / 2 * W, r = (q[1].x + 1) / 2 * W, t = (1 - q[1].y) / 2 * H, bt = (1 - q[0].y) / 2 * H, s = $('#openit .pic').style; Object.assign(s, { left: l + 'px', top: t + 'px', width: r - l + 'px', height: bt - t + 'px' }); if (!live) pick($('#openit')); }
  $('#openit').onclick = openIt; $('#prev').onclick = () => go(Math.round(idx) - 1); $('#next').onclick = () => go(Math.round(idx) + 1);
  const main = $('main'); let d0 = null;
  main.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; tx = e.clientX / W * 2 - 1; ty = e.clientY / H * 2 - 1; const ui = e.target.closest('a,button,form'); const h = ui || y >= secs.yours[0] - innerHeight * .4 ? -1 : hit(e); if (h !== hov) { hov = h; main.style.cursor = h >= 0 ? 'pointer' : ''; wake(); } });
  main.addEventListener('pointerdown', e => { d0 = { x: e.clientX, y: e.clientY }; });
  main.addEventListener('pointercancel', () => { d0 = null; });
  main.addEventListener('pointerup', e => { if (!d0) return; const dx = e.clientX - d0.x, dy = e.clientY - d0.y; d0 = null; if (e.target.closest('a,button,form')) return; if (inPick() && Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) return go(Math.round(idx) + (dx < 0 ? 1 : -1)); if (Math.hypot(dx, dy) > 8 || y >= secs.yours[0] - innerHeight * .5) return; const i = hit(e); if (i < 0) return; inPick() && i === Math.round(idx) ? openIt() : go(i); });
  addEventListener('keydown', e => { if ($('#v').open || !inPick() || /INPUT/.test(document.activeElement.tagName)) return; const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (s) { e.preventDefault(); go(Math.round(idx) + s); } });
  const lenis = window.lenis = matchMedia('(hover:hover)').matches && window.Lenis ? new Lenis({ lerp: .11, autoRaf: false }) : null;
  document.querySelectorAll('main a[href^="#"]').forEach(l => l.onclick = e => { e.preventDefault(); const t = l.hash === '#pick' ? at(0) : secs.yours[0] + (tall ? innerHeight * .1 : 40); lenis ? lenis.scrollTo(t, { duration: 2.2 }) : scrollTo({ top: t, behavior: 'smooth' }); });
  $('#flat').remove(); let ow = 0; const fitAll = () => { if (innerWidth !== ow || !touch) { ow = innerWidth; size(); } measure(); wake(); }; fitAll(); addEventListener('resize', fitAll); document.fonts.ready.then(fitAll); addEventListener('load', fitAll); cv.addEventListener('webglcontextlost', () => location.reload());
  window.__w = { at, get idx() { return idx; }, secs: () => secs, info: R.info };
  requestAnimationFrame(frame);
}
