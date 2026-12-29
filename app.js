{
'use strict';
/* ============================================================
   1. Money maths. Everything is an integer in the smallest unit
      (cents), so no rounding error can creep into a balance.
   ============================================================ */
const decimals = cur => new Intl.NumberFormat('en', {style:'currency', currency:cur}).resolvedOptions().maximumFractionDigits;
const fmt = (c, cur) => new Intl.NumberFormat(undefined, {style:'currency', currency:cur}).format(c / 10 ** decimals(cur));

// "12.50", "12,50", "1.234,56" and "1,234.56" all work. NaN when unreadable.
function parseMoney(str, cur) {
  const s = String(str).replace(/[\s'’]/g, ''), d = decimals(cur);
  if (!/^\d[\d.,]*$|^[.,]\d+$/.test(s)) return NaN;
  const at = Math.max(s.lastIndexOf('.'), s.lastIndexOf(',')), tail = at < 0 ? '' : s.slice(at + 1);
  const isDecimal = at >= 0 && tail.length <= d && s.split(s[at]).length === 2;
  if (at >= 0 && !isDecimal && !/^\d{1,3}([.,]\d{3})+$/.test(s)) return NaN;
  const whole = (isDecimal ? s.slice(0, at) : s).replace(/[.,]/g, '') || '0';
  const n = Number(whole) * 10 ** d + (isDecimal ? Number(tail.padEnd(d, '0') || 0) : 0);
  return n <= 1e11 ? n : NaN;
}

// Shares out `total` by weight; leftover cents go to the largest remainders.
function byWeight(total, weights) {
  const ids = Object.keys(weights).filter(i => weights[i] > 0), sum = ids.reduce((a, i) => a + weights[i], 0);
  if (!sum) return {};
  const out = {}, rest = [];
  let left = total;
  ids.forEach((i, k) => { const x = total * weights[i] / sum; out[i] = Math.floor(x); left -= out[i]; rest.push([x - out[i], k, i]); });
  rest.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; k < left; k++) out[rest[k][2]]++;
  return out;
}

// Net balance per member: positive is owed money, negative owes it.
function balances(members, items) {
  const b = Object.fromEntries(members.map(m => [m.id, 0]));
  for (const e of items) { b[e.payer] += e.amount; for (const i in e.shares) b[i] -= e.shares[i]; }
  return b;
}

// Biggest debtor pays biggest creditor until done: at most (people - 1) payments.
function simplify(b) {
  const d = [], c = [], out = [];
  for (const i in b) b[i] < 0 ? d.push([i, -b[i]]) : b[i] > 0 && c.push([i, b[i]]);
  while (d.length && c.length) {
    d.sort((x, y) => y[1] - x[1]); c.sort((x, y) => y[1] - x[1]);
    const n = Math.min(d[0][1], c[0][1]);
    out.push({from:d[0][0], to:c[0][0], amount:n});
    if (!(d[0][1] -= n)) d.shift();
    if (!(c[0][1] -= n)) c.shift();
  }
  return out;
}

// Who owes whom directly, with both directions of a pair netted.
function direct(items) {
  const p = {};
  for (const e of items) for (const i in e.shares) if (i !== e.payer) {
    const [a, z] = [i, e.payer].sort(), k = a + '|' + z;
    p[k] = (p[k] || 0) + (i === a ? 1 : -1) * e.shares[i];
  }
  return Object.entries(p).filter(x => x[1]).map(([k, n]) => {
    const [a, z] = k.split('|');
    return n > 0 ? {from:a, to:z, amount:n} : {from:z, to:a, amount:-n};
  }).sort((x, y) => y.amount - x.amount);
}

/* ============================================================
   2. Small helpers and constants
   ============================================================ */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const day = (ago = 0) => { const d = new Date(); d.setDate(d.getDate() - ago); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const showDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(undefined, {weekday:'short', day:'numeric', month:'short', ...(y !== new Date().getFullYear() && {year:'numeric'})}); };
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const COLORS = ['#2f4be0', '#e0317a', '#0a7d8c', '#8a35c9', '#c14a0b', '#3d7a1f', '#a12a2a', '#4a5568', '#0b6bcb', '#946200'];
const CURRENCIES = ['EUR','USD','GBP','CHF','INR','PKR','BDT','JPY','AUD','CAD','SEK','NOK','DKK','PLN','CZK','TRY','AED','SGD','BRL','ZAR'];
const CATS = {
  food:['Eating out','M7 3v7a2.5 2.5 0 0 0 5 0V3M9.500 3v18M17 21v-7M17 14c-2 0-2.500-2-2.500-5S16 3 17 3z'],
  groceries:['Groceries','M4 9h16l-2 11H6zM8 9l3-6M16 9l-3-6M10 13v3M14 13v3'],
  stay:['Stay','M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6M7 12.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3'],
  travel:['Travel','M5 16V10l2-5h10l2 5v6zM5 10h14M7 16v3M17 16v3M8 13h.01M16 13h.01'],
  fun:['Fun','M3 9V6h18v3a3 3 0 0 0 0 6v3H3v-3a3 3 0 0 0 0-6zM14 6v12'],
  bills:['Bills','M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'],
  other:['Other','M4 8l8-5 8 5v8l-8 5-8-5zM4 8l8 5 8-5M12 13v8']
};
const PAY = 'M4 8h15l-4-4M20 16H5l4 4';
const icon = d => `<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg></span>`;

/* ============================================================
   3. Saving. On claude.ai groups live in the page's database and
      update live for everyone; opened as a file they live in
      this browser.
   ============================================================ */
const COLS = ['groups', 'items', 'meta'];
const data = {groups:{}, items:{}, meta:{}};
const latest = {};                // last answer from the shared store, per collection
let db = null, demo = false, busy = 0, chain = Promise.resolve();
const LS = 'spliteasy.data', PREF = 'spliteasy.prefs';
const readLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch { return d; } };
const writeLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const prefs = readLS(PREF, {me:{}, simple:true});
prefs.me ||= {};
const savePrefs = () => writeLS(PREF, prefs);

function write(list) {            // list of [collection, id, doc or null]
  if (demo) {                     // first change to the sample keeps the sample, too
    const own = list.some(([c, id, d]) => c === 'groups' && d && !data.groups[id]);
    if (own) { data.groups = {}; data.items = {}; }
    else list = [...Object.values(data.groups).map(g => ['groups', g.id, g]), ...Object.values(data.items).map(e => ['items', e.id, e]), ...list];
    list.push(['meta', 'app', {started:true}]);
    demo = false;
  }
  for (const [c, id, d] of list) d ? data[c][id] = d : delete data[c][id];
  if (db) {
    busy++;
    chain = chain.then(async () => { for (let k = 0; k < list.length; k += 6) await Promise.all(list.slice(k, k + 6).map(([c, id, d]) => d ? db.doc(c + '/' + id).set(d) : db.doc(c + '/' + id).delete())); })
      .catch(() => toast('That change could not be saved. You may only have view access.'))
      .finally(() => { if (!--busy) { COLS.forEach(c => data[c] = {...latest[c]}); refresh(); } });
  } else if (!writeLS(LS, data)) toast('This browser is blocking storage, so changes last until you close the page.');
}

function sample() {
  const m = (names, p) => names.map((name, i) => ({id:p + i, name, color:COLORS[i]}));
  const A = m(['Mia', 'Jonas', 'Aylin', 'Tom', 'Priya'], 'a'), B = m(['Mia', 'Leo', 'Sofia'], 'b');
  const G = [{id:'demo1', name:'Lisbon weekend', cur:'EUR', members:A, created:1}, {id:'demo2', name:'Flat 12B', cur:'EUR', members:B, created:2}];
  const all = l => Object.fromEntries(l.map(x => [x.id, 1]));
  const X = [
    ['demo1','Apartment, three nights',48600,'stay','a0',6,'equal',all(A)],
    ['demo1','Airport taxi',3250,'travel','a1',6,'equal',all(A)],
    ['demo1','Dinner at the harbour',14820,'food','a2',5,'equal',all(A)],
    ['demo1','Breakfast groceries',6135,'groceries','a3',5,'equal',all(A)],
    ['demo1','Surf lesson',13500,'fun','a4',4,'shares',{a0:1,a1:1,a4:1}],
    ['demo1','Tram day passes',3400,'travel','a1',4,'equal',all(A)],
    ['demo1','Wine bar',7240,'food','a2',3,'percent',{a0:25,a1:25,a2:30,a4:20}],
    ['demo1','Tile museum tickets',4000,'fun','a4',3,'equal',all(A)],
    ['demo2','Electricity',8460,'bills','b0',12,'equal',all(B)],
    ['demo2','Internet',3999,'bills','b1',9,'equal',all(B)],
    ['demo2','Weekly shop',7215,'groceries','b2',2,'shares',{b0:1,b1:1,b2:2}]
  ].map(([gid, title, amount, cat, payer, ago, mode, input], i) => ({id:'d' + i, gid, type:'exp', title, amount, cat, payer, date:day(ago), mode, input,
    shares:byWeight(amount, input), note:'', created:i}));
  X.push({id:'d99', gid:'demo1', type:'pay', title:'', amount:5000, payer:'a3', date:day(1), shares:{a0:5000}, created:99});
  data.groups = Object.fromEntries(G.map(g => [g.id, g])); data.items = Object.fromEntries(X.map(e => [e.id, e]));
  demo = true;
}

async function connect() {
  const local = () => { Object.assign(data, readLS(LS, {})); for (const c of COLS) data[c] ||= {}; begin(); };
  if (!window.claude?.use) return local();
  const api = await Promise.race([window.claude.use('db').catch(() => null), new Promise(r => setTimeout(r, 12000, null))]);
  if (!api) { local(); return toast('Shared saving is unavailable here, so changes stay in this browser.'); }
  const seen = new Set(); let on = false;
  const fail = () => { if (on) return toast('Live updates stopped. Reopen the page to see the latest.'); on = true; clearTimeout(timer);
    $('#head').textContent = 'Your groups did not load'; $('#sub').textContent = 'Check your connection, then reopen the page.'; $('#lead').textContent = ''; };
  const timer = setTimeout(fail, 15000);
  for (const c of COLS) api.collection(c).onSnapshot(s => {
    if (s.metadata?.fromCache && !s.docs.length) return;
    latest[c] = Object.fromEntries(s.docs.map(d => [d.id, {...d.data(), ...(c !== 'meta' && {id:d.id})}]));
    seen.add(c);
    if (busy || (demo && !s.docs.length)) return;   // applied when our own writes are through
    if (demo) { demo = false; data.groups = {}; data.items = {}; }
    data[c] = {...latest[c]};
    if (on && db) refresh();
    else if (!on && seen.size === COLS.length) { on = true; clearTimeout(timer); db = api; begin(); }
  }, fail);
}

/* ============================================================
   4. The 3D balance chart (three.js). Columns rise above the
      glass plate for money owed to someone and drop below it for
      money they owe. Arcs are the payments that settle the group.
   ============================================================ */
function makeScene(canvas) {
  const T = window.THREE;
  if (!T) return null;
  let R; try { R = new T.WebGLRenderer({canvas, alpha:true, antialias:true}); } catch { return null; }
  T.ColorManagement.legacyMode = false;
  R.outputEncoding = T.sRGBEncoding; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, 1, 90), root = new T.Group(), GAP = 1.8, UP = 2.3;
  scene.add(root);

  // A small photo studio, baked into reflections: soft boxes on a grey room
  const studio = new T.Scene(), panel = (c, k, w, h, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k), side:T.DoubleSide})); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
  studio.background = new T.Color('#aab0ba');
  panel('#ffffff', 5, 7, 4, 0, 9, 1); panel('#ffffff', 4, 2.500, 8, -8, 2, 4); panel('#dfe8ff', 2.500, 2, 8, 8, 2, 3); panel('#30343c', 1, 14, 5, 0, -8, 0);
  const pm = new T.PMREMGenerator(R); scene.environment = pm.fromScene(studio, .03).texture; pm.dispose();

  const sun = new T.DirectionalLight('#ffffff', 1.1);
  sun.position.set(-4, 10, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 6; sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  scene.add(sun);
  const floor = new T.Mesh(new T.PlaneGeometry(80, 40), new T.ShadowMaterial({color:'#0b1020', opacity:.13}));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -UP - .35; floor.receiveShadow = true; scene.add(floor);

  // Rounded block standing on y = 0, one unit tall
  function block(w, d, h, r, bevel) {
    const s = new T.Shape(), x = w / 2 - bevel, y = d / 2 - bevel; r = Math.min(r, x, y);
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5);
    const g = new T.ExtrudeGeometry(s, {depth:h - bevel * 2, bevelThickness:bevel, bevelSize:bevel, bevelSegments:5, curveSegments:8});
    g.translate(0, 0, bevel); g.rotateX(-Math.PI / 2); return g;
  }
  const slabMat = new T.MeshPhysicalMaterial({transparent:true, opacity:.62, roughness:.12, clearcoat:1, side:T.FrontSide, depthWrite:false});
  const arcMat = new T.MeshStandardMaterial({roughness:.4}), dotGeo = new T.SphereGeometry(.075, 20, 14), dotMat = new T.MeshStandardMaterial({roughness:.2});
  const BLUE = new T.Color('#1648e6'), RED = new T.Color('#ea4a22'), GREY = new T.Color('#9aa1ad');
  let slab, bars = [], arcs = [], sent = [], tags = [], dirty = 6, yaw = 0, goal = 0, home = .42, drag = null, moved = 0, W = 0, H = 0, t0 = 0, sel = null, px = 0, sway = 0, flowKey = '';
  const xOf = i => (i - (bars.length - 1) / 2) * GAP;

  function paint() { const c = getComputedStyle(canvas.parentElement), probe = document.createElement('i'); probe.style.color = 'var(--slab)'; canvas.parentElement.append(probe); slabMat.color.setStyle(getComputedStyle(probe).color); probe.style.color = 'var(--ink)'; arcMat.color.setStyle(getComputedStyle(probe).color); dotMat.color.copy(arcMat.color); probe.remove(); dirty = 6; }
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', paint);
  const mo = new MutationObserver(paint); mo.observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});

  // Moves only the far end of the block, so its rounded edges never stretch
  function shape(b) { const h = Math.max(.07, Math.abs(b.h)), p = b.mesh.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (b.base[i] > .5) p.setY(i, b.base[i] - 1 + h); p.needsUpdate = true;
    const down = b.h < -.005; b.mesh.scale.y = down ? -1 : 1; b.mesh.position.y = down ? -.16 : 0; }
  function curve(a, b) { const y = i => Math.max(0, bars[i].to) + .06, A = new T.Vector3(xOf(a), y(a), 0), B = new T.Vector3(xOf(b), y(b), 0), top = Math.max(A.y, B.y) + .35 + Math.abs(xOf(a) - xOf(b)) * .16;
    return new T.CubicBezierCurve3(A, new T.Vector3(A.x, top, .55), new T.Vector3(B.x + (A.x - B.x) * .12, top + .25, .55), B); }
  function clearArcs() { arcs.forEach(a => { root.remove(a.tube, a.dot); a.tube.geometry.dispose(); }); arcs = []; }

  function update(list, flows) {
    if (list.map(p => p.id).join() !== bars.map(b => b.id).join()) {
      clearArcs(); sent.forEach(s => root.remove(s.dot)); sent = []; flowKey = '';
      bars.forEach(b => { root.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); });
      if (slab) { root.remove(slab); slab.geometry.dispose(); slab = null; }
      bars = list.map((p, i) => { const g = block(.86, .86, 1, .16, .045), m = new T.Mesh(g, new T.MeshPhysicalMaterial({color:'#9aa1ad', roughness:.34, clearcoat:.7, clearcoatRoughness:.18, transparent:true}));
        m.castShadow = m.receiveShadow = true; root.add(m); return {id:p.id, mesh:m, h:0, v:0, to:0, wait:i * .07, base:Float32Array.from({length:g.attributes.position.count}, (_, k) => g.attributes.position.getY(k))}; });
      bars.forEach((b, i) => b.mesh.position.x = xOf(i));
      if (bars.length) { slab = new T.Mesh(block(bars.length * GAP + .5, 1.9, .16, .28, .03), slabMat); slab.position.y = -.16; slab.receiveShadow = true; slab.renderOrder = 2; root.add(slab); }
      resize();
    }
    list.forEach((p, i) => { const b = bars[i]; b.to = p.level * UP; b.col = !p.level ? GREY : p.level > 0 ? BLUE : RED; if (calm) { b.h = b.to; b.mesh.material.color.copy(b.col); shape(b); } });
    const key = JSON.stringify([flows, list.map(p => p.level.toFixed(3))]);
    if (key !== flowKey) { flowKey = key; clearArcs();
      flows.forEach((f, k) => { const a = bars.findIndex(b => b.id === f.from), b = bars.findIndex(x => x.id === f.to); if (a < 0 || b < 0) return;
        const c = curve(a, b), tube = new T.Mesh(new T.TubeGeometry(c, 56, .017, 8), arcMat), dot = new T.Mesh(dotGeo, dotMat); tube.castShadow = true; dot.visible = !calm; if (!calm) tube.geometry.setDrawRange(0, 0); root.add(tube, dot); arcs.push({c, tube, dot, k, age:-.5 - k * .12}); }); }
    dirty = 6;
  }
  function flow(from, to) { if (calm) return; const a = bars.findIndex(b => b.id === from), b = bars.findIndex(x => x.id === to); if (a < 0 || b < 0 || a === b) return;
    const m = new T.Mesh(dotGeo, new T.MeshStandardMaterial({color:BLUE, roughness:.2})); m.scale.setScalar(2.2); m.castShadow = true; root.add(m); sent.push({c:curve(a, b), dot:m, t:0}); }

  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    const narrow = W < 620, pad = narrow ? .3 : .22; home = narrow ? .24 : .42; if (drag === null) goal = home;
    R.setSize(W, H, false); cam.aspect = W / H;
    const th = Math.tan(cam.fov / 2 * Math.PI / 180), wide = Math.max(3, bars.length) * GAP / 2 + .75, d = Math.max((UP + .95) / (th * (1 - pad)), wide / (th * cam.aspect) + 1.4), el = .3;
    cam.position.set(0, Math.sin(el) * d, Math.cos(el) * d); cam.lookAt(0, 0, 0); cam.setViewOffset(W, H, W > 760 ? -W * .07 : 0, -H * pad * .32, W, H); cam.updateProjectionMatrix();
    Object.assign(sun.shadow.camera, {left:-wide - 2, right:wide + 2, top:6, bottom:-6, near:1, far:26}); sun.shadow.camera.updateProjectionMatrix();
    px = GAP * H / (2 * th * d); canvas.parentElement.classList.toggle('slim', px < 58); tags.forEach(t => t.style.maxWidth = Math.max(30, px * 1.05) + 'px'); dirty = 6;
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  let seen = true; const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; dirty = 6; }); io.observe(canvas);

  const clamp = v => Math.max(-1.1, Math.min(1.1, v));
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (drag === null) { sway = (e.offsetX / W - .5) * .16; return; } const d = e.clientX - drag; drag = e.clientX; moved += Math.abs(d); goal = clamp(goal + d * .006); if (calm) yaw = goal; dirty = 6; });
  canvas.addEventListener('pointerleave', () => sway = 0);
  const up = e => { if (drag === null) return; drag = null; if (moved > 4 || e.type !== 'pointerup') return;
    const q = canvas.getBoundingClientRect(), ray = new T.Raycaster(); ray.setFromCamera({x:(e.clientX - q.left) / q.width * 2 - 1, y:1 - (e.clientY - q.top) / q.height * 2}, cam);
    bars.forEach(b => b.mesh.geometry.computeBoundingSphere()); const hit = ray.intersectObjects(bars.map(b => b.mesh))[0]; api.pick?.(hit ? bars.find(b => b.mesh === hit.object).id : null); };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);

  const v = new T.Vector3();
  function frame(ms) {
    requestAnimationFrame(frame);
    const dt = Math.min(.034, (ms - t0) / 1000 || .016); t0 = ms;
    if (!seen || document.hidden || !W || (calm && dirty-- <= 0)) return;
    yaw = calm ? goal : yaw + (goal + (drag === null ? sway : 0) - yaw) * (1 - Math.exp(-dt * 5)); root.rotation.y = yaw;
    for (const b of bars) {
      const m = b.mesh.material, fade = sel && sel !== b.id ? .22 : 1; m.opacity += (fade - m.opacity) * (calm ? 1 : Math.min(1, dt * 9)); m.depthWrite = m.opacity > .9;
      if (calm) continue;
      if ((b.wait -= dt) > 0) { shape(b); continue; }
      b.v += ((b.to - b.h) * 90 - b.v * 13) * dt; b.h += b.v * dt; m.color.lerp(Math.abs(b.h) < .02 ? GREY : b.h > 0 ? BLUE : RED, Math.min(1, dt * 10));
      if (Math.abs(b.v) + Math.abs(b.to - b.h) > .0005) shape(b);
    }
    for (const a of arcs) { if (calm) break; a.age += dt; const g = Math.max(0, Math.min(1, a.age / .8)), n = a.tube.geometry.index.count; a.tube.geometry.setDrawRange(0, Math.floor(n * g / 6) * 6);
      const q = Math.max(0, a.age - .8) / 2.6 % 1; a.dot.visible = a.age > .8; a.c.getPoint(q * q * (3 - 2 * q), a.dot.position); a.dot.scale.setScalar(Math.min(1, Math.sin(q * Math.PI) * 3)); }
    sent = sent.filter(s => { s.t += dt * .9; if (s.t >= 1) { root.remove(s.dot); s.dot.material.dispose(); return false; } s.c.getPoint(s.t * s.t * (3 - 2 * s.t), s.dot.position); return true; });
    R.render(scene, cam);
    tags.forEach((el, i) => { const b = bars[i]; if (!b) return; const dn = b.to < 0, x = xOf(i);
      v.set(x * Math.cos(yaw), dn ? b.h - .16 : b.h, -x * Math.sin(yaw)).project(cam);
      el.style.transform = `translate(${(v.x + 1) / 2 * W}px,${(1 - v.y) / 2 * H + (dn ? 16 : -20)}px) translate(-50%,${dn ? '0' : '-100%'})`; });
  }
  paint(); resize(); yaw = home; requestAnimationFrame(frame);
  const api = {update, flow, select:id => { sel = id; dirty = 6; }, spin:() => { if (!calm) { yaw = home - 1.3; bars.forEach((b, i) => { b.h = 0; b.v = 0; b.wait = i * .07; }); } }, setTags:l => { tags = l; resize(); }};
  return api;
}

/* ============================================================
   5. App state and drawing
   ============================================================ */
const ui = {gid:prefs.gid || null, q:'', cat:'', who:null, view:'list', draft:null};
let three = null, shownHead = null, toastTimer;
const group = () => data.groups[ui.gid];
const items = () => Object.values(data.items).filter(e => e.gid === ui.gid);
const groups = () => Object.values(data.groups).sort((a, b) => a.created - b.created);
const member = id => group().members.find(m => m.id === id) || {name:'Former member'};
const me = () => group().members.some(m => m.id === prefs.me[ui.gid]) ? prefs.me[ui.gid] : group().members[0].id;
const name = (id, start) => id === me() ? (start ? 'You' : 'you') : member(id).name;
const dot = id => `<span class="dot" aria-hidden="true">${esc([...member(id).name].slice(0, 2).join(''))}</span>`;
const money = c => fmt(c, group().cur);

function toast(msg, undo) {
  const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span><button type="button">${undo ? 'Undo' : 'Close'}</button>`;
  el.lastChild.onclick = () => { el.classList.remove('on'); undo?.(); };
  el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), undo ? 8000 : 5000);
}
function begin() {
  if (!Object.keys(data.groups).length && !data.meta.app?.started) sample();
  if (!group()) ui.gid = groups()[0]?.id || null;
  drawAll();
}
function refresh() {              // new data arrived: never disturb a form in progress
  if (!group()) { ui.gid = groups()[0]?.id || null; ui.view = 'list'; ui.draft = null; }
  const q = document.activeElement?.id === 'q', at = q && $('#q').selectionStart;
  drawTop(); drawTable(); drawList(); if (ui.view === 'list') drawPanel();
  if (q) { $('#q')?.focus(); $('#q')?.setSelectionRange(at, at); }
}
const drawAll = () => { drawTop(); drawTable(); drawList(); drawPanel(); };

function drawTop() {
  const g = group();
  $('#groups').innerHTML = groups().map(g => `<button type="button" data-act="group" data-id="${esc(g.id)}" aria-pressed="${g.id === ui.gid}">${esc(g.name)}</button>`).join('');
  $('#top').innerHTML = g ? `<h2>${esc(g.name)}</h2><button type="button" class="sec" data-act="edit-group">Edit group</button><button type="button" class="pri" data-act="new-exp">Add expense</button>` : '<h2>Get started</h2>';
}
function drawTable() {
  const g = group();
  $('#hint').hidden = $('#kpi').hidden = !g;
  if (!g) { $('#lead').textContent = ''; $('#head').textContent = 'No groups yet'; $('#sub').textContent = 'Create one for a trip, a flat or a dinner.'; $('#tags').innerHTML = ''; $('#tags').dataset.k = ''; three?.setTags([]); three?.update([], []); shownHead = null; return; }
  // While a form is open, the chart shows how things would stand after saving
  const p = ui.view === 'list' ? null : draftItem(), list = items().filter(e => !p || e.id !== p.id);
  if (p) list.push(p);
  const b = balances(g.members, list), max = Math.max(1, ...Object.values(b).map(Math.abs)), ex = list.filter(e => e.type === 'exp');
  const pays = prefs.simple === false ? direct(list) : simplify(b), order = [...g.members].sort((x, y) => b[x.id] - b[y.id]);
  const box = $('#tags'), k = order.map(m => m.id).join();
  three?.update(order.map(m => ({id:m.id, level:b[m.id] / max})), pays); three?.select(ui.who);
  if (box.dataset.k !== k) { box.dataset.k = k; box.innerHTML = order.map(m => `<button type="button" class="tag" data-act="who" data-id="${esc(m.id)}"><span></span><b></b></button>`).join(''); three?.setTags([...box.children]); }
  order.forEach((m, i) => { const el = box.children[i], n = b[m.id]; el.firstChild.textContent = m.id === me() ? 'You' : m.name; el.lastChild.textContent = (n > 0 ? '+' : n < 0 ? '−' : '') + money(Math.abs(n)); el.classList.toggle('owe', n < 0); el.setAttribute('aria-pressed', ui.who === m.id); });
  box.hidden = !three;
  $('#lead').textContent = (b[me()] > 0 ? 'You are owed' : b[me()] < 0 ? 'You owe' : 'You are settled up') + (p ? ' once this is saved' : '');
  countTo(b[me()]);
  $('#sub').innerHTML = `Viewing as <select id="me" aria-label="Which member are you?">${opts(me(), g.members.map(m => [m.id, m.name]))}</select>`;
  $('#hint').textContent = three ? 'Up is owed money, down owes it. Lines show who pays whom.' : '';
  const sum = f => money(ex.reduce((a, e) => a + f(e), 0));
  $('#kpi').innerHTML = [['Total spent', sum(e => e.amount)], ['You paid', sum(e => e.payer === me() ? e.amount : 0)], ['Your share', sum(e => e.shares[me()] || 0)], ['Payments to settle', pays.length]].map(([a, n]) => `<div><dt>${a}</dt><dd>${esc(n)}</dd></div>`).join('');
}
let raf;
function countTo(to) {
  const key = ui.gid + me(), from = shownHead?.key === key ? shownHead.n : 0, t = performance.now(), say = n => $('#head').textContent = money(Math.abs(n));
  shownHead = {key, n:to}; cancelAnimationFrame(raf);
  if (calm || from === to) return say(to);
  (function step(now) { const k = Math.min(1, Math.max(0, (now - t) / 700)); say(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step); })(t);
}

// The form drawer swings in from the right; the chart stays visible beside it
function drawPanel() {
  const c = $('#drawer'), on = ui.view !== 'list';
  document.body.classList.toggle('open', on);
  for (const s of ['#nav', '#top', '#lower']) $(s).inert = on;
  if (ui.view === 'exp') drawExpForm(c); else if (ui.view === 'pay') drawPayForm(c); else if (ui.view === 'grp') drawGroupForm(c);
}
function drawList() {
  const g = group();
  if (!g) { $('#side').innerHTML = ''; $('#list').innerHTML = '<div class="empty"><p>Add the people, then record what each of you paid. SplitEasy works out who owes whom.</p><button type="button" class="pri" data-act="new-group">New group</button></div>'; return; }
  const all = items(), used = Object.keys(CATS).filter(k => all.some(e => e.cat === k));
  $('#list').innerHTML = `<h3>Expenses</h3>${demo ? '<p class="note">Sample data with made-up names and prices. It goes away when you create your own group.</p>' : ''}` + (all.length ? `<div class="tools"><input class="fld" id="q" type="search" placeholder="Search expenses" aria-label="Search expenses" value="${esc(ui.q)}">
    <select class="fld" id="q-cat" aria-label="Category">${opts(ui.cat, [['', 'All categories'], ...used.map(k => [k, CATS[k][0]])])}</select><select class="fld" id="q-who" aria-label="Person">${opts(ui.who || '', [['', 'Everyone'], ...people()])}</select></div><div id="rows">${rows()}</div>`
    : '<div class="empty"><p>Nothing spent yet. Add the first expense to see the balances.</p></div>');
  drawSide();
}
function rows() {
  const q = ui.q.trim().toLowerCase(), my = me();
  const l = items().filter(e => (!ui.cat || e.cat === ui.cat) && (!ui.who || e.payer === ui.who || e.shares[ui.who]) &&
    (!q || [e.title, e.note, member(e.payer).name, e.type === 'pay' ? 'payment ' + member(Object.keys(e.shares)[0]).name : CATS[e.cat]?.[0]].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  if (!l.length) return '<div class="empty"><p>No expenses match. Clear the search or pick another filter.</p></div>';
  let last = '';
  return l.map(e => {
    const head = e.date !== last ? `<p class="day">${esc(showDay(last = e.date))}</p>` : '', pay = e.type === 'pay', n = Object.keys(e.shares).length;
    const net = (e.payer === my ? e.amount : 0) - (e.shares[my] || 0), side = pay ? ['', ''] : net > 0 ? ['You lent', money(net)] : net < 0 ? ['You owe', money(-net)] : ['Not split', 'with you'];
    return head + `<button type="button" class="it" data-act="edit" data-id="${esc(e.id)}">${icon(pay ? PAY : (CATS[e.cat] || CATS.other)[1])}<span><strong>${esc(pay ? `${name(e.payer, 1)} paid ${name(Object.keys(e.shares)[0])}` : e.title)}</strong><small>${pay ? 'Payment' : esc(name(e.payer, 1)) + ' paid, split ' + (n === 1 ? 'to 1 person' : n + ' ways')}</small></span><span class="r part"><small>${side[0]}</small><small class="${net < 0 ? 'owe' : ''}">${esc(side[1])}</small></span><span class="r num">${esc(money(e.amount))}</span></button>`;
  }).join('');
}
function transfers() { return prefs.simple === false ? direct(items()) : simplify(balances(group().members, items())); }
function drawSide() {
  const t = transfers(), ex = items().filter(e => e.type === 'exp'), total = ex.reduce((a, e) => a + e.amount, 0), by = {};
  ex.forEach(e => by[e.cat] = (by[e.cat] || 0) + e.amount);
  const cats = Object.entries(by).sort((a, b) => b[1] - a[1]), pp = group().members.map(m => [m, ex.reduce((a, e) => a + (e.payer === m.id ? e.amount : 0), 0), ex.reduce((a, e) => a + (e.shares[m.id] || 0), 0)]), mx = Math.max(1, ...pp.flatMap(x => [x[1], x[2]]));
  $('#side').innerHTML = `<section><h3>Settle up</h3><label class="sw"><input type="checkbox" id="simple"${prefs.simple === false ? '' : ' checked'}><span>Combine into fewer payments</span></label>
  ${t.length ? `<ul>${t.map((x, i) => `<li class="pr">${dot(x.from)}<span class="gr">${esc(name(x.from, 1))} ${x.from === me() ? 'pay' : 'pays'} ${esc(name(x.to))}<br><span class="num">${esc(money(x.amount))}</span></span><button type="button" class="sec" data-act="settle" data-id="${i}">Record</button></li>`).join('')}</ul>` : '<p style="padding:10px 0">All settled. Nobody owes anyone in this group.</p>'}
  <div class="row" style="margin-top:14px"><button type="button" class="sec" data-act="new-pay">Other payment</button><button type="button" class="sec" data-act="copy">Copy summary</button><button type="button" class="sec" data-act="csv">Export CSV</button></div></section>
  ${total ? `<section><h3>By category</h3>${cats.map(([k, n]) => `<div class="br"><span>${(CATS[k] || CATS.other)[0]} <span class="mini">${Math.round(n / total * 100)}%</span></span><span class="num">${esc(money(n))}</span><i><b style="width:${n / cats[0][1] * 100}%"></b></i></div>`).join('')}</section>
  <section><h3>By person</h3><p class="note">Blue is what they paid, grey is their share of the costs.</p>${pp.map(([m, p, s]) => `<div class="br"><span>${esc(name(m.id, 1))}</span><span class="mini">${esc(money(p))} / ${esc(money(s))}</span><i><b style="width:${p / mx * 100}%"></b></i><i><b class="u" style="width:${s / mx * 100}%"></b></i></div>`).join('')}</section>` : ''}`;
}

/* ============================================================
   6. Forms
   ============================================================ */
const plain = (c, cur) => { const d = decimals(cur); return (c / 10 ** d).toFixed(d); };
const opts = (sel, l) => l.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
const people = () => group().members.map(m => [m.id, m.id === me() ? m.name + ' (you)' : m.name]);

function expDraft(e) {
  const ids = group().members.map(m => m.id);
  const d = {kind:'exp', id:e?.id || uid(), old:!!e, title:e?.title || '', amount:e ? plain(e.amount, group().cur) : '', date:e?.date || day(), touched:!!e, cat:e?.cat || 'food', payer:e?.payer || me(), mode:e?.mode || 'equal', note:e?.note || '', created:e?.created || Date.now(), on:{}, val:{exact:{}, percent:{}, shares:{}}};
  ids.forEach(i => { d.on[i] = e ? !!e.input[i] : true; d.val.shares[i] = '1'; });
  if (e && e.mode !== 'equal') ids.forEach(i => d.val[e.mode][i] = e.input[i] ? (e.mode === 'exact' ? plain(e.input[i], group().cur) : String(e.input[i])) : '');
  return d;
}
// Turns what is typed into {shares, input, msg}; msg says what is missing
function solve(d) {
  const cur = group().cur, total = parseMoney(d.amount, cur), ids = group().members.map(m => m.id);
  if (!(total > 0)) return {msg:d.amount ? 'Enter the amount as a number, like 24.50' : 'Enter an amount to see each share', wait:!d.amount};
  const input = {};
  if (d.mode === 'equal') ids.forEach(i => d.on[i] && (input[i] = 1));
  else for (const i of ids) {
    const s = (d.val[d.mode][i] || '').trim(); if (!s) continue;
    const n = d.mode === 'exact' ? parseMoney(s, cur) : /^\d+([.,]\d{1,2})?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
    if (Number.isNaN(n) || n > 1e11) return {total, msg:`Check the value for ${member(i).name}`};
    if (n) input[i] = n;
  }
  if (!Object.keys(input).length) return {total, msg:'Choose at least one person'};
  const sum = Object.values(input).reduce((a, n) => a + n, 0);
  if (d.mode === 'exact' && sum !== total) return {total, shares:input, msg:sum < total ? fmt(total - sum, cur) + ' left to assign' : fmt(sum - total, cur) + ' too much assigned'};
  if (d.mode === 'percent' && Math.round(sum * 100) !== 10000) return {total, msg:sum < 100 ? +(100 - sum).toFixed(2) + '% left to assign' : +(sum - 100).toFixed(2) + '% too much assigned'};
  const w = Object.fromEntries(Object.entries(input).map(([i, n]) => [i, Math.round(n * 100)]));
  return {total, input, ok:true, shares:d.mode === 'exact' ? input : byWeight(total, w)};
}
function draftItem() {
  const d = ui.draft; if (!d || !group()) return null;
  if (d.kind === 'exp') { const s = solve(d); return s.ok ? {id:d.id, gid:ui.gid, type:'exp', title:d.title.trim(), amount:s.total, cat:d.cat, payer:d.payer, date:d.date, mode:d.mode, input:s.input, shares:s.shares, note:d.note.trim(), created:d.created} : null; }
  if (d.kind === 'pay') { const n = parseMoney(d.amount, group().cur); return n > 0 && d.from !== d.to ? {id:d.id, gid:ui.gid, type:'pay', title:'', amount:n, payer:d.from, date:d.date, shares:{[d.to]:n}, note:'', created:d.created} : null; }
  return null;
}
const foot = (d, label, del) => `<div class="ft">${d.old ? `<button type="button" class="sec owe" data-act="${del}">Delete</button>` : ''}<button type="submit" form="form" class="pri">${label}</button></div>`;
const formHead = t => `<div class="hd"><div class="row"><h2 class="gr">${t}</h2><button type="button" class="sec" data-act="cancel">Cancel</button></div></div>`;

function drawExpForm(c) {
  const d = ui.draft;
  c.innerHTML = formHead(d.old ? 'Edit expense' : 'Add expense') + `<div class="bd" id="bd"><form id="form" novalidate autocomplete="off">
    <label class="f">Amount in ${esc(group().cur)}<input class="fld big" id="f-amount" inputmode="decimal" placeholder="0" value="${esc(d.amount)}"></label>
    <label class="f">What was it for?<input class="fld" id="f-title" maxlength="80" placeholder="Pizza night" value="${esc(d.title)}"></label>
    <div class="two"><label class="f">Paid by<select class="fld" id="f-payer">${opts(d.payer, people())}</select></label><label class="f">Date<input class="fld" id="f-date" type="date" value="${esc(d.date)}"></label></div>
    <label class="f">Category<select class="fld" id="f-cat">${opts(d.cat, Object.entries(CATS).map(([k, x]) => [k, x[0]]))}</select></label>
    <div><div class="tabs" role="group" aria-label="How to split">${[['equal','Equally'],['exact','Amounts'],['percent','Percent'],['shares','Shares']].map(([k, l]) => `<button type="button" data-act="mode" data-id="${k}" aria-pressed="${d.mode === k}">${l}</button>`).join('')}</div><div id="split" style="margin-top:8px"></div><p class="msg" id="msg" role="status"></p></div>
    <label class="f">Note, optional<input class="fld" id="f-note" maxlength="200" value="${esc(d.note)}"></label>
  </form></div>` + foot(d, d.old ? 'Save changes' : 'Add expense', 'delete');
  drawSplit();
}
function drawSplit() {
  const d = ui.draft;
  $('#split').innerHTML = group().members.map(m => `<div class="sp">${d.mode === 'equal' ? `<input type="checkbox" class="ck" id="s-${esc(m.id)}" data-on="${esc(m.id)}"${d.on[m.id] ? ' checked' : ''}>` : `<input class="fld" id="s-${esc(m.id)}" data-val="${esc(m.id)}" inputmode="decimal" placeholder="0" value="${esc(d.val[d.mode][m.id] || '')}">`}<label for="s-${esc(m.id)}">${esc(m.name)}</label><span class="num" data-out="${esc(m.id)}"></span></div>`).join('');
  live();
}
function live() {                 // updates results only, so typing is never interrupted
  const d = ui.draft;
  if (d?.kind === 'exp' && $('#msg')) {
    const s = solve(d), n = s.shares ? Object.keys(s.shares).length : 0;
    $('#msg').textContent = s.ok ? `Split between ${n} ${n === 1 ? 'person' : 'people'}` : s.msg; $('#msg').classList.toggle('owe', !s.ok && !s.wait);
    document.querySelectorAll('[data-out]').forEach(o => o.textContent = s.shares?.[o.dataset.out] ? money(s.shares[o.dataset.out]) : '');
  }
  drawTable();
}
function drawPayForm(c) {
  const d = ui.draft;
  c.innerHTML = formHead(d.old ? 'Edit payment' : 'Record payment') + `<div class="bd" id="bd"><form id="form" novalidate autocomplete="off">
    <p class="note">This notes a payment made outside SplitEasy, in cash or by bank transfer. No money moves here.</p>
    <label class="f">Amount in ${esc(group().cur)}<input class="fld big" id="f-amount" inputmode="decimal" placeholder="0" value="${esc(d.amount)}"></label>
    <div class="two"><label class="f">From<select class="fld" id="f-from">${opts(d.from, people())}</select></label><label class="f">To<select class="fld" id="f-to">${opts(d.to, people())}</select></label></div>
    <label class="f">Date<input class="fld" id="f-date" type="date" value="${esc(d.date)}"></label><p class="msg" id="msg2" role="status"></p>
  </form></div>` + foot(d, d.old ? 'Save changes' : 'Record payment', 'delete');
}
function drawGroupForm(c) {
  const d = ui.draft, used = d.old && Object.values(data.items).some(e => e.gid === d.id);
  c.innerHTML = formHead(d.old ? 'Edit group' : 'New group') + `<div class="bd" id="bd"><form id="form" novalidate autocomplete="off">
    <label class="f">Group name<input class="fld" id="f-name" maxlength="40" placeholder="Ski trip" value="${esc(d.name)}"></label>
    <label class="f">Currency<select class="fld" id="f-cur"${used ? ' disabled' : ''}>${opts(d.cur, CURRENCIES.map(x => [x, x + ', ' + (new Intl.DisplayNames(undefined, {type:'currency'}).of(x))]))}</select></label>
    ${used ? '<p class="note">The currency is fixed once a group has expenses.</p>' : ''}
    <div><b style="font-size:15px;font-weight:500">People</b><div id="mem" style="display:grid;gap:8px;margin-top:6px"></div></div>
    <button type="button" class="sec" data-act="add-mem">Add person</button><p class="msg owe" id="msg2" role="status"></p>
  </form></div>` + foot(d, d.old ? 'Save changes' : 'Create group', 'delete-group');
  drawMembers();
}
function drawMembers() {
  const d = ui.draft;
  $('#mem').innerHTML = d.members.map((m, i) => { const busy = d.old && Object.values(data.items).some(e => e.gid === d.id && (e.payer === m.id || e.shares[m.id]));
    return `<div class="row"><input class="fld gr" id="m-${esc(m.id)}" data-mem="${i}" maxlength="24" aria-label="Name of person ${i + 1}" placeholder="${i ? 'Name' : 'Your name'}" value="${esc(m.name)}">${busy ? '<span class="mini">has expenses</span>' : `<button type="button" class="sec" data-act="rm-mem" data-id="${i}" aria-label="Remove person ${i + 1}">Remove</button>`}</div>`; }).join('');
}
const newMember = l => ({id:uid(), name:'', color:COLORS.find(c => !l.some(m => m.color === c)) || COLORS[0]});

function open(view, draft) {
  ui.view = view; ui.draft = draft; drawPanel(); drawTable();
  if (view === 'list') drawList(); else $('#drawer').querySelector('input')?.focus({preventScroll:true});
}

function save() {
  const d = ui.draft;
  const bad = (sel, id, msg) => { const m = $(sel); m.textContent = msg; m.classList.add('owe'); $(id)?.focus(); };
  if (d.kind === 'grp') {
    const mem = d.members.map(m => ({...m, name:m.name.trim()})).filter(m => m.name);
    if (!d.name.trim()) return bad('#msg2', '#f-name', 'Give the group a name');
    if (d.old && d.members.some(m => !m.name.trim() && Object.values(data.items).some(e => e.gid === d.id && (e.payer === m.id || e.shares[m.id])))) return bad('#msg2', '', 'Everyone with expenses needs a name');
    if (mem.length < 2) return bad('#msg2', '', 'Add at least two people');
    if (new Set(mem.map(m => m.name.toLowerCase())).size < mem.length) return bad('#msg2', '', 'Two people share a name. Add an initial to tell them apart.');
    write([['groups', d.id, {id:d.id, name:d.name.trim(), cur:d.cur, members:mem, created:d.created}]]);
    pickGroup(d.id); toast(d.old ? 'Group saved' : 'Group created');
    return;
  }
  if (d.kind === 'exp') { const s = solve(d); if (!s.ok) return bad('#msg', s.total ? '' : '#f-amount', s.msg); if (!d.title.trim()) return bad('#msg', '#f-title', 'Say what it was for'); }
  if (!d.date) return bad(d.kind === 'exp' ? '#msg' : '#msg2', '#f-date', 'Pick a date');
  const e = draftItem();
  if (!e) return bad('#msg2', d.from === d.to ? '#f-to' : '#f-amount', d.from === d.to ? 'Pick two different people' : 'Enter the amount as a number, like 24.50');
  const before = data.items[e.id];
  write([['items', e.id, e]]);
  open('list', null);
  if (e.type === 'pay') three?.flow(e.payer, Object.keys(e.shares)[0]);
  else if (!before) Object.keys(e.shares).filter(i => i !== e.payer).forEach(i => three?.flow(i, e.payer));
  toast(before ? 'Changes saved' : e.type === 'pay' ? 'Payment recorded' : 'Expense added', () => { write([['items', e.id, before || null]]); refresh(); });
}
function pickGroup(id) { const other = id !== ui.gid; Object.assign(ui, {gid:id, who:null, cat:'', q:''}); prefs.gid = id; savePrefs(); shownHead = null; if (other) three?.spin(); drawTop(); open('list', null); }

function summary() {
  const t = transfers();
  return [`${group().name}: total spent ${money(items().filter(e => e.type === 'exp').reduce((a, e) => a + e.amount, 0))}`, ...(t.length ? t.map(x => `${member(x.from).name} pays ${member(x.to).name} ${money(x.amount)}`) : ['Everyone is settled up'])].join('\n');
}
async function csv() {
  const g = group(), q = s => '"' + String(s).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"';
  const out = [['Date', 'Type', 'Title', 'Category', 'Paid by', 'Amount', 'Currency', ...g.members.map(m => 'Share of ' + m.name), 'Note'].map(q).join(',')];
  items().sort((a, b) => a.date.localeCompare(b.date)).forEach(e => out.push([q(e.date), q(e.type === 'pay' ? 'Payment' : 'Expense'), q(e.title), q(CATS[e.cat]?.[0] || ''), q(member(e.payer).name), plain(e.amount, g.cur), g.cur, ...g.members.map(m => plain(e.shares[m.id] || 0, g.cur)), q(e.note || '')].join(',')));
  const file = g.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() + ' expenses.csv', text = '\ufeff' + out.join('\r\n');
  if (window.claude?.use) {
    const dl = await window.claude.use('downloads').catch(() => null);
    if (!dl) return toast('Downloads are not available in this view.');
    return dl.save({filename:file, data:text}).then(() => toast('CSV exported'), () => toast('The export was cancelled.'));
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:'text/csv'})); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/* ============================================================
   7. Events
   ============================================================ */
const act = {
  group:id => id !== ui.gid && pickGroup(id),
  who:id => { ui.who = ui.who === id ? null : id; drawTable(); if (ui.view === 'list') drawList(); },
  'new-exp':() => open('exp', expDraft()),
  'new-pay':() => { const o = group().members.find(m => m.id !== me()); open('pay', {kind:'pay', id:uid(), from:me(), to:o.id, amount:'', date:day(), created:Date.now()}); },
  settle:i => { const x = transfers()[i]; open('pay', {kind:'pay', id:uid(), from:x.from, to:x.to, amount:plain(x.amount, group().cur), date:day(), created:Date.now()}); },
  edit:id => { const e = data.items[id]; open(e.type, e.type === 'exp' ? expDraft(e) : {kind:'pay', id, old:true, from:e.payer, to:Object.keys(e.shares)[0], amount:plain(e.amount, group().cur), date:e.date, created:e.created}); },
  cancel:() => open('list', null),
  mode:id => { const d = ui.draft; if (id === 'percent' && !Object.values(d.val.percent).some(Boolean)) { const on = group().members.filter(m => d.on[m.id]), w = byWeight(10000, Object.fromEntries(on.map(m => [m.id, 1]))); on.forEach(m => d.val.percent[m.id] = String(w[m.id] / 100)); }
    d.mode = id; document.querySelectorAll('[data-act=mode]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.id === id); }); drawSplit(); },
  delete:() => { const e = data.items[ui.draft.id]; write([['items', e.id, null]]); open('list', null); toast(e.type === 'pay' ? 'Payment deleted' : 'Expense deleted', () => { write([['items', e.id, e]]); refresh(); }); },
  'new-group':() => { const a = newMember([]), b = newMember([a]), c = newMember([a, b]); open('grp', {kind:'grp', id:uid(), name:'', cur:group()?.cur || 'EUR', members:[a, b, c], created:Date.now()}); },
  'edit-group':() => { const g = group(); open('grp', {kind:'grp', old:true, id:g.id, name:g.name, cur:g.cur, members:g.members.map(m => ({...m})), created:g.created}); },
  'add-mem':() => { const l = ui.draft.members; if (l.length >= 10) return $('#msg2').textContent = 'The table seats up to 10 people'; l.push(newMember(l)); drawMembers(); $('#mem').lastChild.querySelector('input').focus(); },
  'rm-mem':i => { ui.draft.members.splice(i, 1); drawMembers(); },
  'delete-group':() => { const g = group(), l = items(); write([...l.map(e => ['items', e.id, null]), ['groups', g.id, null], ['meta', 'app', {started:true}]]); ui.gid = groups()[0]?.id || null; ui.who = null; shownHead = null; drawTop(); open('list', null);
    toast(`${g.name} deleted`, () => { write([['groups', g.id, g], ...l.map(e => ['items', e.id, e])]); pickGroup(g.id); }); },
  copy:() => navigator.clipboard.writeText(summary()).then(() => toast('Summary copied'), () => toast('Copying is blocked in this browser.')),
  csv
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) act[b.dataset.act](b.dataset.id); });
document.addEventListener('submit', e => { e.preventDefault(); save(); });
document.addEventListener('input', e => {
  const t = e.target, d = ui.draft;
  if (t.id === 'q') { ui.q = t.value; $('#rows').innerHTML = rows(); return; }
  if (t.id === 'q-cat') { ui.cat = t.value; $('#rows').innerHTML = rows(); return; }
  if (t.id === 'q-who') { ui.who = t.value || null; $('#rows').innerHTML = rows(); drawTable(); return; }
  if (t.id === 'me') { prefs.me[ui.gid] = t.value; savePrefs(); shownHead = null; drawTable(); drawList(); $('#me').focus(); return; }
  if (t.id === 'simple') { prefs.simple = t.checked; savePrefs(); drawTable(); drawSide(); $('#simple').focus(); return; }
  if (!d) return;
  if (t.dataset.mem) d.members[t.dataset.mem].name = t.value;
  else if (t.dataset.on) d.on[t.dataset.on] = t.checked;
  else if (t.dataset.val) d.val[d.mode][t.dataset.val] = t.value;
  else if (t.id.startsWith('f-')) d[t.id.slice(2)] = t.value;
  if (d.kind !== 'grp') live();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && ui.view !== 'list') return act.cancel();
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || ui.view !== 'list' || !group()) return;
  if (e.key === 'n') { e.preventDefault(); act['new-exp'](); }
  if (e.key === '/' && $('#q')) { e.preventDefault(); $('#q').focus(); }
});

/* ============================================================
   8. Start
   ============================================================ */
three = makeScene($('#gl'));
$('#flat').hidden = !!three;
if (three) three.pick = id => id ? act.who(id) : ui.who && act.who(ui.who);
const hot = window.claude?.hot;
hot?.snapshot?.(() => JSON.parse(JSON.stringify(ui)));
const start = s => { if (s && s.view) Object.assign(ui, s); connect(); };
hot?.ready ? hot.ready(start) : start(hot?.data);
window.SplitEasy = {parseMoney, byWeight, balances, simplify, direct};   // the maths, open for tests
}
