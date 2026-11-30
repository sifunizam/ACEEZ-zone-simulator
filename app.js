/* ACEEZ Zone Simulator: map, live playback, panels, intro and validation views. */
(function () {
  'use strict';
  const S = window.ACEEZSim;
  const D = window.deck;
  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  const clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };

  // ---------------- constants ----------------
  const H = 18;
  const DISP_RATE = 40;               // display seconds per real second (aircraft & commutes)
  const START = { y: 2027, m: 0 };    // pilot Month 1 = Jan 2027
  // ≈2025 annual passengers (millions). KUL from MAHB 2025 full-year release; others
  // approximated from MAHB monthly releases. Editable in the site panel.
  const MY_PAX = { KUL: 63.3, PEN: 8.6, BKI: 8.6, KCH: 5.9, LGK: 3.0, JHB: 4.0, SZB: 2.0, KBR: 1.8, TWU: 1.5, MYY: 2.0, SBW: 1.4, KUA: 0.6, TGG: 0.8, AOR: 0.8, IPH: 0.3, SDK: 1.0, BTU: 0.6, LBU: 0.5, LDU: 0.2, MKZ: 0.1, TOD: 0.05, MZV: 0.05, LMN: 0.1, MUR: 0.05, BBN: 0.02, MKM: 0.03 };
  const FEATURED = ['PEN', 'KUL', 'BKI', 'KCH', 'LGK', 'JHB', 'SZB', 'KBR', 'TWU', 'MYY', 'SBW', 'TGG', 'KUA', 'AOR', 'IPH', 'SDK', 'BTU', 'LBU'];
  const LOCAL_LABELS = {
    PEN: [['Bayan Lepas', 100.262, 5.296], ['Batu Maung', 100.290, 5.283], ['Bayan Baru', 100.285, 5.325], ['Sungai Ara', 100.270, 5.327], ['Gelugor', 100.310, 5.370], ['Balik Pulau', 100.235, 5.350], ['Teluk Kumbar', 100.230, 5.290], ['Batu Kawan', 100.430, 5.240], ['Free Industrial Zone', 100.278, 5.312]],
  };
  const COL = {
    reg: [144, 133, 233], train: [201, 133, 0], cert: [57, 135, 229], place: [25, 158, 112], idle: [90, 104, 120],
    amber: [255, 166, 43], good: [47, 191, 113], warn: [242, 181, 68], bad: [239, 90, 90],
    smeReg: [90, 111, 214], smeReady: [57, 135, 229], smeWon: [25, 200, 140],
  };
  const SME_A = ['Mutiara', 'Seri', 'Bukit', 'Pelangi', 'Jaya', 'Harmoni', 'Cemerlang', 'Bestari', 'Gemilang', 'Kenanga', 'Delima', 'Nusa', 'Teguh', 'Murni', 'Setia', 'Indah', 'Permata', 'Wawasan'];
  const SME_B = [['Catering', 'F&B supply'], ['Facility Services', 'facilities maintenance'], ['Logistics', 'cargo logistics'], ['Engineering Works', 'minor works'], ['Cleaning Services', 'terminal cleaning'], ['Uniform Supply', 'uniform supply'], ['Ground Support', 'GSE servicing'], ['Pest Control', 'pest control'], ['Landscaping', 'landscaping'], ['IT Services', 'IT support'], ['Printing', 'signage & print'], ['Electrical', 'electrical servicing']];
  const ROLES = ['ramp agent', 'cargo handler', 'baggage handler', 'facilities technician', 'F&B crew', 'cleaning supervisor', 'logistics clerk', 'customer service agent', 'GSE assistant', 'warehouse operator'];
  const AIRLINES = ['MAS', 'AXM', 'MXD', 'FFM', 'SIA', 'CPA', 'AIQ', 'TGW', 'SJX', 'CES', 'QTR', 'UAE', 'JSA', 'BTK'];
  const LEAK_CITIES = [[103.99, 1.36], [100.75, 13.69], [113.92, 22.31], [113.81, 22.64], [55.36, 25.25], [106.65, -6.13], [139.78, 35.55], [121.81, 31.14], [77.10, 28.56], [151.18, -33.94]];

  // ---------------- state ----------------
  const st = {
    airports: [], tiles: {}, tileIndex: null, world: null,
    site: null, P: null, defaults: null, run: null, baseRun: null, mc: null,
    seed: 1, preset: 'baseline', clock: 0, playing: true, secPerMonth: 6,
    disp: 0, lastT: 0, layers: { flights: true, residents: true, commute: true, smes: true, money: true, city: true, heat: false },
    orbit: false, view: 'live', geo: null, resPos: [], smePos: [], city: [], flights: [], nextFlight: 0,
    feed: [], lastEvIdx: 0, lastWholeMonth: 0, pickMode: false, intro: null, vs: null, smeCum: [], commutes: [],
  };

  // ---------------- utilities ----------------
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mlon(lat) { return 111320 * Math.cos(lat * Math.PI / 180); }
  function off(lon, lat, dx, dy) { return [lon + dx / mlon(lat), lat + dy / 111320]; }
  function distM(a, b) { const dx = (a[0] - b[0]) * mlon((a[1] + b[1]) / 2), dy = (a[1] - b[1]) * 111320; return Math.sqrt(dx * dx + dy * dy); }
  function bearing(a, b) { const dx = (b[0] - a[0]) * mlon((a[1] + b[1]) / 2), dy = (b[1] - a[1]) * 111320; return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360; }
  function circle(lon, lat, r, n) { n = n || 120; const out = []; for (let i = 0; i <= n; i++) { const a = i / n * 2 * Math.PI; out.push(off(lon, lat, r * Math.sin(a), r * Math.cos(a))); } return out; }
  function inRing(pt, ring) { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; }
  function inPoly(pt, poly) { if (!inRing(pt, poly[0])) return false; for (let k = 1; k < poly.length; k++) if (inRing(pt, poly[k])) return false; return true; }
  function clipRing(ring, b) { // Sutherland–Hodgman against [minx,miny,maxx,maxy]
    const edges = [[0, b[0], 1], [0, b[2], -1], [1, b[1], 1], [1, b[3], -1]];
    let out = ring;
    edges.forEach(function (e) {
      const ax = e[0], v = e[1], sgn = e[2], inp = out; out = [];
      if (!inp.length) return;
      const ins = function (p) { return sgn > 0 ? p[ax] >= v : p[ax] <= v; };
      for (let i = 0; i < inp.length; i++) {
        const cur = inp[i], prev = inp[(i + inp.length - 1) % inp.length];
        const ci = ins(cur), pi = ins(prev);
        if (ci) { if (!pi) out.push(isect(prev, cur, ax, v)); out.push(cur); } else if (pi) out.push(isect(prev, cur, ax, v));
      }
    });
    return out;
  }
  function isect(a, b, ax, v) { const t = (v - a[ax]) / (b[ax] - a[ax]); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function polyBox(poly) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; poly[0].forEach(function (p) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }); return [a, b, c, d]; }
  function boxHit(p, q) { return !(p[2] < q[0] || p[0] > q[2] || p[3] < q[1] || p[1] > q[3]); }
  function fmtRM(v) { if (v >= 1e9) return 'RM' + (v / 1e9).toFixed(2) + 'b'; if (v >= 1e6) return 'RM' + (v / 1e6).toFixed(v >= 1e8 ? 0 : 2) + 'm'; if (v >= 1e3) return 'RM' + Math.round(v / 1e3) + 'k'; return 'RM' + Math.round(v); }
  function pct(v, d) { return v == null ? '–' : (v * 100).toFixed(d == null ? 0 : d) + '%'; }
  function mlabel(c) { return 'M' + String(clamp(Math.floor(c) + 1, 1, H)).padStart(2, '0'); }
  function smeName(id) { const r = hash('sme' + id + (st.site ? st.site.code : '')); return SME_A[r % SME_A.length] + ' ' + SME_B[(r >>> 8) % SME_B.length][0] + ' Sdn Bhd'; }
  function smeTrade(id) { const r = hash('sme' + id + (st.site ? st.site.code : '')); return SME_B[(r >>> 8) % SME_B.length][1]; }
  function isMobile() { return window.matchMedia('(max-width: 900px)').matches; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------------- data loading ----------------
  async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
  function tileKey(lon, lat) { return Math.floor((lon + 180) / 20) + '_' + Math.floor((lat + 90) / 20); }
  async function loadTilesAround(lon, lat) {
    const keys = new Set();
    for (let dx = -2; dx <= 2; dx += 2) for (let dy = -2; dy <= 2; dy += 2) keys.add(tileKey(lon + dx, clamp(lat + dy, -89, 89)));
    const want = Array.from(keys).filter(function (k) { return st.tileIndex.has(k) && !st.tiles[k]; });
    await Promise.all(want.map(async function (k) { st.tiles[k] = await getJSON('tiles/' + k + '.json'); }));
  }
  function loadedTiles() { return Object.keys(st.tiles).map(function (k) { return st.tiles[k]; }); }

  // ---------------- site geometry ----------------
  function buildGeo() {
    const s = st.site, R = st.P.radiusKm * 1000;
    const span = Math.max(R * 4, 45000);
    const bb = [off(s.lon, s.lat, -span, 0)[0], off(s.lon, s.lat, 0, -span)[1], off(s.lon, s.lat, span, 0)[0], off(s.lon, s.lat, 0, span)[1]];
    const land = [], urban = [], roads = [], places = [], landDraw = [], urbanDraw = [];
    loadedTiles().forEach(function (t) {
      t.land.forEach(function (p) { if (boxHit(polyBox(p), bb)) { landDraw.push(p); const r = clipRing(p[0], bb); if (r.length > 2) land.push([r].concat(p.slice(1).map(function (h) { return clipRing(h, bb); }).filter(function (h) { return h.length > 2; }))); } });
      t.urban.forEach(function (p) { if (boxHit(polyBox(p), bb)) { urbanDraw.push(p); const r = clipRing(p[0], bb); if (r.length > 2) urban.push([r]); } });
      t.roads.forEach(function (r) { const c = r[1]; for (let i = 0; i < c.length; i++) if (c[i][0] > bb[0] && c[i][0] < bb[2] && c[i][1] > bb[1] && c[i][1] < bb[3]) { roads.push({ t: r[0], path: c }); break; } });
      t.places.forEach(function (p) { if (distM([p[1], p[2]], [s.lon, s.lat]) < span && p[3] <= 8) places.push({ name: p[0], pos: [p[1], p[2]], rank: p[3] }); });
    });
    (LOCAL_LABELS[s.code] || []).forEach(function (l) { places.push({ name: l[0], pos: [l[1], l[2]], rank: 9 }); });
    st.geo = { land: land, urban: urban, roads: roads, places: places, bb: bb, landDraw: landDraw, urbanDraw: urbanDraw };
  }
  function onLand(pt) { const g = st.geo; if (!g.land.length) return true; for (let i = 0; i < g.land.length; i++) if (inPoly(pt, g.land[i])) return true; return false; }
  function inUrban(pt) { const g = st.geo; for (let i = 0; i < g.urban.length; i++) if (inPoly(pt, g.urban[i])) return true; return false; }
  function onRunway(pt) { return (st.site.rwPolys || []).some(function (p) { return inRing(pt, p); }) || distM(pt, [st.site.lon, st.site.lat]) < 900; }
  function samplePoints(n, R, seed, urbanBias) {
    const rnd = S.rng(seed), s = st.site, out = [];
    let guard = 0;
    while (out.length < n && guard < n * 60) {
      guard++;
      const a = rnd() * 2 * Math.PI, r = R * Math.sqrt(rnd());
      const p = off(s.lon, s.lat, r * Math.sin(a), r * Math.cos(a));
      if (onRunway(p) || !onLand(p)) continue;
      if (urbanBias && st.geo.urban.length && rnd() < urbanBias && !inUrban(p)) continue;
      out.push(p);
    }
    while (out.length < n) { const a = rnd() * 2 * Math.PI, r = R * Math.sqrt(rnd()); out.push(off(s.lon, s.lat, r * Math.sin(a), r * Math.cos(a))); }
    return out;
  }
  function buildAgents() {
    const R = st.P.radiusKm * 1000, code = st.site.code;
    const nRes = Math.min(900, Math.max(60, st.run.residents.length));
    const nSme = Math.min(400, Math.max(20, st.run.smes.length));
    st.resPos = samplePoints(nRes, R, hash(code + 'res' + st.P.radiusKm), 0.6);
    st.smePos = samplePoints(nSme, R, hash(code + 'sme' + st.P.radiusKm), 0.75);
    const cityR = Math.max(R * 1.35, 9000);
    const pts = st.geo.urban.length ? samplePoints(1500, cityR, hash(code + 'city'), 0.97) : samplePoints(500, cityR, hash(code + 'city'), 0);
    const rr = S.rng(hash(code + 'h'));
    st.city = pts.map(function (p) { const tall = rr() < 0.05; return { p: p, h: tall ? 90 + rr() * 140 : 10 + rr() * rr() * 70, r: 22 + rr() * 30, c: 20 + Math.floor(rr() * 18) }; });
  }
  function buildRunways() {
    const s = st.site; s.rw = []; s.rwPolys = [];
    let rws = (s.runways || []).filter(function (r) { return r[4] > 3000 || !r[4]; });
    if (!rws.length && s.paxM > 0) { const a = off(s.lon, s.lat, -1250, 0), b = off(s.lon, s.lat, 1250, 0); rws = [[a[1], a[0], b[1], b[0], 8200, 150, '09', '27']]; }
    rws.forEach(function (r) {
      const A = [r[1], r[0]], B = [r[3], r[2]], len = distM(A, B), w = (r[5] || 150) * 0.3048;
      const hd = bearing(A, B) * Math.PI / 180, px = Math.cos(hd) * w / 2, py = -Math.sin(hd) * w / 2;
      const poly = [off(A[0], A[1], px, py), off(B[0], B[1], px, py), off(B[0], B[1], -px, -py), off(A[0], A[1], -px, -py)];
      s.rw.push({ A: A, B: B, len: len, hdg: bearing(A, B), w: w, poly: poly, ids: [r[6], r[7]] });
      s.rwPolys.push(poly);
    });
    // apron / terminal point: beside the longest runway's midpoint
    if (s.rw.length) {
      const L = s.rw.slice().sort(function (a, b) { return b.len - a.len; })[0];
      const mid = [(L.A[0] + L.B[0]) / 2, (L.A[1] + L.B[1]) / 2], hd = L.hdg * Math.PI / 180;
      const side = hash(s.code) % 2 ? 1 : -1;
      s.apron = off(mid[0], mid[1], Math.cos(hd) * 420 * side, -Math.sin(hd) * 420 * side);
      s.activeEnd = hash(s.code + 'wind') % 2;
    } else s.apron = [s.lon, s.lat];
  }

  // ---------------- flights ----------------
  function makeFlight(now) {
    const s = st.site; if (!s.rw.length) return null;
    const rnd = Math.random;
    const rw = s.rw[Math.floor(rnd() * s.rw.length)];
    const fwd = s.activeEnd === 0;
    const thr = fwd ? rw.A : rw.B, end = fwd ? rw.B : rw.A, hdg = fwd ? rw.hdg : (rw.hdg + 180) % 360;
    const h = hdg * Math.PI / 180, ux = Math.sin(h), uy = Math.cos(h);
    const pts = [], ts = []; let t = now;
    const push = function (p, alt, dt) { t += dt; pts.push([p[0], p[1], alt]); ts.push(t); };
    const cs = AIRLINES[Math.floor(rnd() * AIRLINES.length)] + (100 + Math.floor(rnd() * 8900));
    const arr = rnd() < 0.5;
    if (arr) {
      const fin = off(thr[0], thr[1], -ux * 34000, -uy * 34000);
      const ib = rnd() * 2 * Math.PI; const ent = off(fin[0], fin[1], Math.sin(ib) * 30000, Math.cos(ib) * 30000);
      push(ent, 3400, 0);
      const mid = off(fin[0], fin[1], -ux * 9000 + Math.sin(ib) * 9000, -uy * 9000 + Math.cos(ib) * 9000);
      push(mid, 2600, distM(ent, mid) / 120);
      push(fin, 1800, distM(mid, fin) / 100);
      push(off(thr[0], thr[1], -ux * 10000, -uy * 10000), 540, 24000 / 75);
      push(thr, 15, 10000 / 72);
      const td = off(thr[0], thr[1], ux * 450, uy * 450); push(td, 0, 450 / 70);
      const ro = off(thr[0], thr[1], ux * Math.min(rw.len * 0.7, 2100), uy * Math.min(rw.len * 0.7, 2100)); push(ro, 0, distM(td, ro) / 32);
      push(s.apron, 0, distM(ro, s.apron) / 9);
    } else {
      push(s.apron, 0, 0);
      push(thr, 0, distM(s.apron, thr) / 9);
      const lo = off(thr[0], thr[1], ux * Math.min(rw.len * 0.6, 2200), uy * Math.min(rw.len * 0.6, 2200)); push(lo, 0, distM(thr, lo) / 38);
      const c1 = off(lo[0], lo[1], ux * 9000, uy * 9000); push(c1, 900, 9000 / 85);
      const ob = (hdg + (rnd() - 0.5) * 220 + 360) % 360 * Math.PI / 180;
      const c2 = off(c1[0], c1[1], (ux + Math.sin(ob)) * 7000, (uy + Math.cos(ob)) * 7000); push(c2, 2200, distM(c1, c2) / 110);
      const ex = off(c2[0], c2[1], Math.sin(ob) * 42000, Math.cos(ob) * 42000); push(ex, 5200, 42000 / 140);
    }
    return { cs: cs, arr: arr, pts: pts, ts: ts, end: ts[ts.length - 1] };
  }
  function flightState(f, t) {
    const ts = f.ts; if (t < ts[0] || t > f.end) return null;
    let i = 1; while (i < ts.length && ts[i] < t) i++;
    const a = f.pts[i - 1], b = f.pts[i], k = (t - ts[i - 1]) / Math.max(0.001, ts[i] - ts[i - 1]);
    const pos = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    const hd = bearing(a, b), d = distM(a, b), pitch = d > 1 ? Math.atan2(b[2] - a[2], d) * 180 / Math.PI : 0;
    return { pos: pos, hdg: hd, pitch: pitch };
  }
  function updateFlights() {
    const s = st.site; if (!s || !s.paxM) { st.flights = []; return; }
    const perDispSec = s.paxM * 1e6 / 165 / 8760 / 3600; // movements per display second
    while (st.nextFlight <= st.disp) {
      const f = makeFlight(st.nextFlight); if (f) st.flights.push(f);
      st.nextFlight += -Math.log(1 - Math.random()) / Math.max(perDispSec, 1e-6);
    }
    st.flights = st.flights.filter(function (f) { return f.end + 400 > st.disp; });
    if (st.flights.length > 80) st.flights = st.flights.slice(-80);
  }
  const PLANE = (function () { // simple low-poly airliner, nose along +x, metres
    const tris = [];
    const T = function (a, b, c) { tris.push(a, b, c); };
    const L = 38, W = 2.2, Hh = 2.4;
    const n = [L / 2, 0, 0], t0 = [-L / 2, 0, 1.2];
    const f = [[L / 2 - 6, W, 0], [L / 2 - 6, -W, 0], [L / 2 - 6, 0, Hh], [L / 2 - 6, 0, -Hh]];
    const r = [[-L / 2 + 4, W * 0.8, 0.6], [-L / 2 + 4, -W * 0.8, 0.6], [-L / 2 + 4, 0, Hh], [-L / 2 + 4, 0, -1]];
    [[0, 2], [2, 1], [1, 3], [3, 0]].forEach(function (e) { T(n, f[e[0]], f[e[1]]); T(f[e[0]], r[e[0]], r[e[1]]); T(f[e[0]], r[e[1]], f[e[1]]); T(r[e[0]], t0, r[e[1]]); });
    T([4, 0, 0], [-6, 18, 0.4], [-10, 18, 0.4]); T([4, 0, 0], [-10, 18, 0.4], [-8, 0, 0]);
    T([4, 0, 0], [-10, -18, 0.4], [-6, -18, 0.4]); T([4, 0, 0], [-8, 0, 0], [-10, -18, 0.4]);
    T([-L / 2 + 5, 0, 0.8], [-L / 2 - 1, 7, 1.2], [-L / 2 - 2, -7, 1.2]);
    T([-L / 2 + 6, 0, Hh], [-L / 2 + 1, 0, Hh + 7], [-L / 2 - 1, 0, Hh + 7]); T([-L / 2 + 6, 0, Hh], [-L / 2 - 1, 0, Hh + 7], [-L / 2, 0, 1]);
    const pos = new Float32Array(tris.length * 3), nor = new Float32Array(tris.length * 3);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      [a, b, c].forEach(function (p, j) { pos.set(p, (i + j) * 3); nor.set([nx, ny, nz], (i + j) * 3); });
    }
    return { positions: { value: pos, size: 3 }, normals: { value: nor, size: 3 }, texCoords: { value: new Float32Array(tris.length * 2), size: 2 } };
  })();

  // ---------------- simulation ----------------
  function currentPax() { return st.site.paxM || 0; }
  function rerun(reason) {
    st.run = S.run(st.P, st.seed);
    const def = Object.assign({}, st.defaults, { paxM: st.P.paxM });
    st.baseRun = S.run(def, st.seed);
    // per-SME cumulative award timeline
    st.smeCum = st.run.smes.map(function () { return []; });
    st.run.events.forEach(function (e) { if (e.type === 'award') st.smeCum[e.id].push([e.t, e.value]); });
    // commute paths for residents that will be placed
    const ap = st.site.apron;
    st.commutes = [];
    st.run.residents.forEach(function (r) {
      if (r.placed < 0 || r.id >= st.resPos.length || st.commutes.length > 260) return;
      const h = st.resPos[r.id], d = distM(h, ap), rr = S.rng(hash('c' + r.id));
      const mid = [(h[0] + ap[0]) / 2 + (rr() - 0.5) * 0.02, (h[1] + ap[1]) / 2 + (rr() - 0.5) * 0.02];
      const path = [], ts = [], t0 = rr() * 3000, dur = d / 9;
      for (let i = 0; i <= 12; i++) { const k = i / 12, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k; path.push([a * h[0] + b * mid[0] + c * ap[0], a * h[1] + b * mid[1] + c * ap[1]]); ts.push(t0 + dur * k); }
      st.commutes.push({ id: r.id, path: path, ts: ts });
    });
    if (reason) logSys(reason);
    st.lastEvIdx = st.run.events.findIndex(function (e) { return e.t > st.clock; }); if (st.lastEvIdx < 0) st.lastEvIdx = st.run.events.length;
    renderPanels(true);
    scheduleMC();
  }
  let mcTimer = 0;
  function scheduleMC() { clearTimeout(mcTimer); mcTimer = setTimeout(function () { st.mc = S.monteCarlo(st.P, 150, 900 + st.seed); renderOutlook(); }, 250); }

  // ---------------- feed ----------------
  function pushFeed(t, kind, text) { st.feed.push({ t: t, kind: kind, text: text }); if (st.feed.length > 200) st.feed.shift(); feedDirty = true; }
  let feedDirty = true;
  function logSys(text) { pushFeed(st.clock, 'sys', text); }
  function evText(e) {
    switch (e.type) {
      case 'mou': return ['sys', 'MoU SIGNED · MAHB + TVET partner + SME agency + local authority'];
      case 'cohort': return ['train', 'TRAINING · ' + e.text];
      case 'cohort_done': return ['cert', 'CERTIFICATION · ' + e.text];
      case 'placed': return ['placed', 'JOB · Resident R-' + String(e.id).padStart(4, '0') + ' hired as ' + ROLES[hash('r' + e.id) % ROLES.length]];
      case 'award': return ['award', 'CONTRACT ' + fmtRM(e.value) + ' → ' + smeName(e.id) + ' (' + smeTrade(e.id) + ')'];
      case 'fair': return ['sys', 'SUPPLIER FAIR · zone suppliers matched to airport tenants'];
      case 'delay': return ['gate-risk', 'RISK · ' + e.text];
      default: return null;
    }
  }
  function processEvents(prev, now) {
    const ev = st.run.events;
    if (now < prev) { rebuildFeed(); return; }
    while (st.lastEvIdx < ev.length && ev[st.lastEvIdx].t <= now) {
      const e = ev[st.lastEvIdx++]; const x = evText(e);
      if (x) pushFeed(e.t, x[0], x[1]);
    }
    // whole-month summaries and gates
    const wm = Math.floor(now);
    while (st.lastWholeMonth < wm) {
      st.lastWholeMonth++;
      const m = st.run.months[st.lastWholeMonth - 1];
      const pm = st.lastWholeMonth > 1 ? st.run.months[st.lastWholeMonth - 2] : { residents: 0, smes: 0 };
      pushFeed(st.lastWholeMonth - 0.001, 'sum', 'M' + String(st.lastWholeMonth).padStart(2, '0') + ' CLOSE · +' + (m.residents - pm.residents) + ' residents, +' + (m.smes - pm.smes) + ' SMEs registered · ' + m.placed + ' in airport jobs');
      const g = { 6: 'g1', 12: 'g2', 18: 'g3' }[st.lastWholeMonth];
      if (g) {
        const res = st.run.gates[g];
        const names = { g1: 'GATE 1 · partnership & registry', g2: 'GATE 2 · training results', g3: 'GATE 3 · scale-up assessment' };
        pushFeed(st.lastWholeMonth, 'gate-' + res, names[g] + ' → ' + { pass: 'PASS', risk: 'AT RISK', fail: 'FAIL' }[res] + (g === 'g3' ? ' · VERDICT: ' + st.run.verdict : ''));
      }
    }
  }
  function rebuildFeed() {
    st.feed = []; st.lastEvIdx = 0; st.lastWholeMonth = 0;
    const keep = st.clock; processEvents(0, keep);
  }
  function renderFeed() {
    if (!feedDirty) return; feedDirty = false;
    const items = st.feed.slice(-60).reverse();
    $('#feedlist').innerHTML = items.map(function (f) { return '<div class="k-' + f.kind + '"><span class="ft">' + mlabel(Math.min(f.t, H - 0.001)) + '.' + String(Math.floor((f.t % 1) * 30) + 1).padStart(2, '0') + '</span>' + esc(f.text) + '</div>'; }).join('');
    $('#feedcount').textContent = st.feed.length;
  }

  // ---------------- resident / SME state at clock ----------------
  function resState(r, c) {
    if (r.reg > c) return null;
    if (r.placed >= 0 && r.placed <= c) return 'place';
    if (r.certOk && r.cert <= c) return 'cert';
    if (r.cohort >= 0 && r.enrol <= c && !(r.cert >= 0 && r.cert <= c)) return 'train';
    if (r.cert >= 0 && r.cert <= c) return 'idle';
    return 'reg';
  }
  function smeValueAt(id, c) { let v = 0; const a = st.smeCum[id]; if (a) for (let i = 0; i < a.length && a[i][0] <= c; i++) v += a[i][1]; return v; }

  // ---------------- deck layers ----------------
  let deckgl = null;
  const lighting = new D.LightingEffect({
    amb: new D.AmbientLight({ color: [255, 255, 255], intensity: 1.15 }),
    dir: new D.DirectionalLight({ color: [255, 236, 210], intensity: 1.6, direction: [-1.2, -2.4, -3] }),
  });
  function layers() {
    const s = st.site, g = st.geo, c = st.clock, run = st.run, L = st.layers, intro = st.intro;
    const out = [];
    const bucket = Math.floor(c * 30);
    const showSim = !intro || intro.step >= 4;
    out.push(new D.SolidPolygonLayer({ id: 'world', data: st.world || [], visible: st.vs.zoom < 8, getPolygon: function (d) { return d; }, getFillColor: [20, 35, 50], pickable: false }));
    out.push(new D.SolidPolygonLayer({ id: 'land', data: g.landDraw, getPolygon: function (d) { return d; }, getFillColor: [22, 39, 56], pickable: false }));
    out.push(new D.SolidPolygonLayer({ id: 'urban', data: g.urbanDraw, getPolygon: function (d) { return d; }, getFillColor: [33, 56, 80], pickable: false }));
    out.push(new D.PathLayer({ id: 'roads', data: g.roads, getPath: function (d) { return d.path; }, getColor: function (d) { return d.t === 0 ? [122, 88, 34, 200] : d.t === 4 ? [40, 80, 110, 120] : [44, 70, 96, 190]; }, getWidth: function (d) { return d.t === 0 ? 3 : d.t === 1 ? 2 : 1.2; }, widthUnits: 'pixels', pickable: false }));
    // runways
    out.push(new D.SolidPolygonLayer({ id: 'rw', data: s.rw, getPolygon: function (d) { return d.poly; }, getFillColor: [52, 64, 78], extruded: false }));
    out.push(new D.PathLayer({ id: 'rwc', data: s.rw, getPath: function (d) { return [d.A, d.B]; }, getColor: [200, 210, 220, 140], getWidth: 1, widthUnits: 'pixels' }));
    // city blocks
    if (L.city) out.push(new D.ColumnLayer({ id: 'city', data: st.city, getPosition: function (d) { return d.p; }, getElevation: function (d) { return d.h; }, radius: 38, diskResolution: 4, angle: 45, extruded: true, getFillColor: function (d) { return [d.c, d.c + 16, d.c + 30, 255]; }, material: { ambient: 0.5, diffuse: 0.6, shininess: 20 }, pickable: false }));
    // zone
    const R = (intro && intro.ring != null ? intro.ring : 1) * st.P.radiusKm * 1000;
    if (showSim || (intro && intro.ring != null)) {
      const ring = circle(s.lon, s.lat, Math.max(R, 1)), inner = circle(s.lon, s.lat, Math.max(R - 60, 0.5)).reverse();
      out.push(new D.SolidPolygonLayer({ id: 'zone-fill', data: [[ring]], getPolygon: function (d) { return d; }, getFillColor: [255, 166, 43, 10] }));
      out.push(new D.SolidPolygonLayer({ id: 'zone-wall', data: [[ring, inner]], getPolygon: function (d) { return d; }, extruded: true, getElevation: 420, getFillColor: [255, 166, 43, 46], material: false, parameters: { depthWriteEnabled: false } }));
      out.push(new D.PathLayer({ id: 'zone-ring', data: [ring], getPath: function (d) { return d; }, getColor: [255, 166, 43, 230], getWidth: 2, widthUnits: 'pixels' }));
      out.push(new D.TextLayer({ id: 'zone-lbl', data: [{ p: off(s.lon, s.lat, 0, R + 700), t: 'ACEEZ ZONE · ' + st.P.radiusKm + ' KM' }], getPosition: function (d) { return d.p; }, getText: function (d) { return d.t; }, getSize: 12, getColor: [255, 166, 43, 255], fontFamily: 'IBM Plex Mono, monospace', fontWeight: 600, billboard: true, characterSet: 'auto' }));
    }
    // place labels
    out.push(new D.TextLayer({ id: 'places', data: g.places, getPosition: function (d) { return d.pos; }, getText: function (d) { return d.name.toUpperCase(); }, getSize: function (d) { return d.rank <= 5 ? 13 : 11; }, getColor: [150, 170, 190, 200], fontFamily: 'IBM Plex Sans Condensed, sans-serif', fontWeight: 500, characterSet: 'auto', getPixelOffset: [0, -6] }));
    out.push(new D.TextLayer({ id: 'site-lbl', data: [s], getPosition: function (d) { return d.apron ? d.apron : [d.lon, d.lat]; }, getText: function (d) { return d.code; }, getSize: 15, getColor: [255, 255, 255, 240], fontFamily: 'IBM Plex Mono, monospace', fontWeight: 600, getPixelOffset: [0, -18], characterSet: 'auto' }));
    if (showSim && run) {
      if (L.heat) {
        const pts = [];
        run.residents.forEach(function (r) { if (r.id < st.resPos.length && r.placed >= 0 && r.placed <= c) pts.push({ p: st.resPos[r.id], w: st.P.wage }); });
        st.smePos.forEach(function (p, i) { const v = smeValueAt(i, c); if (v) pts.push({ p: p, w: v / 12 }); });
        out.push(new D.HexagonLayer({ id: 'heat', data: pts, getPosition: function (d) { return d.p; }, getElevationWeight: function (d) { return d.w; }, getColorWeight: function (d) { return d.w; }, elevationAggregation: 'SUM', colorAggregation: 'SUM', radius: 700, extruded: true, elevationScale: 0.03, coverage: 0.85, opacity: 0.75, colorRange: [[60, 40, 10], [122, 82, 22], [190, 120, 30], [255, 166, 43], [255, 205, 120], [255, 240, 210]], updateTriggers: { getElevationWeight: bucket, getColorWeight: bucket }, pickable: false }));
      }
      if (L.smes) out.push(new D.ColumnLayer({
        id: 'smes', data: st.smePos.map(function (p, i) { return { p: p, i: i }; }).filter(function (d) { const sm = run.smes[d.i]; return sm && sm.reg <= c; }),
        getPosition: function (d) { return d.p; }, radius: 85, diskResolution: 12, extruded: true,
        getElevation: function (d) { return 50 + smeValueAt(d.i, c) / 220; },
        getFillColor: function (d) { const sm = run.smes[d.i]; return smeValueAt(d.i, c) > 0 ? COL.smeWon.concat(255) : (sm.ready >= 0 && sm.ready <= c ? COL.smeReady.concat(235) : COL.smeReg.concat(170)); },
        updateTriggers: { getElevation: bucket, getFillColor: bucket, data: bucket }, pickable: true, material: { ambient: 0.6, diffuse: 0.6, shininess: 40 },
      }));
      if (L.commute) out.push(new D.TripsLayer({ id: 'commute', data: st.commutes.filter(function (k) { const r = run.residents[k.id]; return r.placed >= 0 && r.placed <= c; }), getPath: function (d) { return d.path; }, getTimestamps: function (d) { return d.ts; }, getColor: [60, 230, 170], widthMinPixels: 2, trailLength: 260, currentTime: st.disp % 3600, fadeTrail: true, capRounded: true, jointRounded: true, updateTriggers: { data: bucket } }));
      if (L.residents) out.push(new D.ScatterplotLayer({
        id: 'res', data: run.residents.filter(function (r) { return r.id < st.resPos.length && r.reg <= c; }),
        getPosition: function (r) { return st.resPos[r.id]; }, getRadius: 55, radiusMinPixels: 2.2, radiusMaxPixels: 6,
        getFillColor: function (r) { const x = resState(r, c); return (COL[x] || COL.reg).concat(x === 'reg' || x === 'idle' ? 170 : 245); },
        updateTriggers: { getFillColor: bucket, data: bucket }, pickable: true, stroked: false,
      }));
      // ripples and award arcs
      const recent = []; const arcs = [];
      const ev = run.events; for (let i = Math.max(0, st.lastEvIdx - 400); i < st.lastEvIdx; i++) { const e = ev[i]; const age = c - e.t; if (age < 0 || age > 0.45) continue;
        if (e.type === 'award' && st.smePos[e.id]) { arcs.push({ s: s.apron, t: st.smePos[e.id], a: age, v: e.value }); recent.push({ p: st.smePos[e.id], a: age, col: COL.amber }); }
        else if (e.type === 'placed' && st.resPos[e.id]) recent.push({ p: st.resPos[e.id], a: age, col: COL.place });
        else if (e.type === 'certified' && st.resPos[e.id]) recent.push({ p: st.resPos[e.id], a: age * 1.5, col: COL.cert });
      }
      out.push(new D.ScatterplotLayer({ id: 'ripple', data: recent, getPosition: function (d) { return d.p; }, getRadius: function (d) { return 80 + d.a * 1600; }, stroked: true, filled: false, getLineColor: function (d) { return d.col.concat(Math.max(0, 255 * (1 - d.a / 0.45))); }, lineWidthMinPixels: 1.5, updateTriggers: { getRadius: bucket, getLineColor: bucket } }));
      if (L.money) out.push(new D.ArcLayer({ id: 'arcs', data: arcs, getSourcePosition: function (d) { return d.s; }, getTargetPosition: function (d) { return d.t; }, getSourceColor: function (d) { return COL.amber.concat(255 * (1 - d.a / 0.45)); }, getTargetColor: function (d) { return COL.smeWon.concat(255 * (1 - d.a / 0.45)); }, getWidth: function (d) { return 1.5 + d.v / 120000; }, getHeight: 0.6, updateTriggers: { getSourceColor: bucket, getTargetColor: bucket } }));
    }
    // intro visuals
    if (intro && intro.fx === 'airports') out.push(new D.ScatterplotLayer({ id: 'myap', data: st.airports.filter(function (a) { return a[6] === 'MY' && MY_PAX[a[1]] >= 0.3; }), getPosition: function (a) { return [a[4], a[3]]; }, getRadius: function (a) { return 6000 + Math.sqrt(MY_PAX[a[1]]) * 9000 * (0.8 + 0.2 * Math.sin(st.disp / 200 + a[3])); }, getFillColor: [255, 166, 43, 70], stroked: true, getLineColor: [255, 166, 43, 255], lineWidthMinPixels: 1.5, updateTriggers: { getRadius: Math.floor(st.disp) } }));
    if (intro && intro.fx === 'airports') out.push(new D.TextLayer({ id: 'myapl', data: st.airports.filter(function (a) { return a[6] === 'MY' && MY_PAX[a[1]] >= 1.4; }), getPosition: function (a) { return [a[4], a[3]]; }, getText: function (a) { return a[1] + ' ' + MY_PAX[a[1]] + 'm'; }, getSize: 12, getColor: [255, 220, 170, 255], fontFamily: 'IBM Plex Mono, monospace', fontWeight: 600, getPixelOffset: [0, -16], characterSet: 'auto' }));
    if (intro && intro.fx === 'leak') {
      const k = (st.disp / 400) % 1;
      out.push(new D.ArcLayer({ id: 'leak', data: LEAK_CITIES, getSourcePosition: function () { return [s.lon, s.lat]; }, getTargetPosition: function (d) { return d; }, getSourceColor: [255, 166, 43, 255], getTargetColor: [239, 90, 90, 60 + 160 * k], getWidth: 2.5, getHeight: 0.5, greatCircle: false, updateTriggers: { getTargetColor: Math.floor(k * 20) } }));
    }
    // flights
    if (L.flights && s.paxM) {
      const live = [];
      st.flights.forEach(function (f) { const x = flightState(f, st.disp); if (x) live.push({ f: f, x: x }); });
      out.push(new D.TripsLayer({ id: 'trails', data: st.flights, getPath: function (f) { return f.pts; }, getTimestamps: function (f) { return f.ts; }, getColor: function (f) { return f.arr ? [120, 200, 255] : [255, 190, 110]; }, widthMinPixels: 1.6, trailLength: 260, currentTime: st.disp, fadeTrail: true }));
      out.push(new D.SimpleMeshLayer({ id: 'planes', data: live, mesh: PLANE, getPosition: function (d) { return d.x.pos; }, getOrientation: function (d) { return [-d.x.pitch, 90 - d.x.hdg, 0]; }, getColor: function (d) { return d.f.arr ? [200, 230, 255] : [255, 220, 170]; }, sizeScale: 7, pickable: true, material: { ambient: 0.7, diffuse: 0.6, shininess: 60 } }));
      out.push(new D.TextLayer({ id: 'callsigns', data: live, getPosition: function (d) { return d.x.pos; }, getText: function (d) { return d.f.cs + ' ' + String(Math.round(d.x.pos[2] * 3.281 / 100)).padStart(3, '0'); }, getSize: 10, getColor: function (d) { return d.f.arr ? [150, 210, 255, 230] : [255, 200, 130, 230]; }, getPixelOffset: [16, -12], getTextAnchor: 'start', fontFamily: 'IBM Plex Mono, monospace', fontWeight: 500, characterSet: 'auto' }));
    }
    return out;
  }
  function tooltip(info) {
    const o = info.object; if (!o) return null;
    let h = '';
    if (info.layer.id === 'res') { const x = resState(o, st.clock); h = '<b>Resident R-' + String(o.id).padStart(4, '0') + '</b><br>' + { reg: 'Registered, waiting for a seat', train: 'In fast-track training', cert: 'Certified, job-seeking', place: 'Working: ' + ROLES[hash('r' + o.id) % ROLES.length], idle: 'Did not certify; back in pool' }[x] + '<br>' + (distM(st.resPos[o.id], st.site.apron) / 1000).toFixed(1) + ' km from the airport'; }
    else if (info.layer.id === 'smes') { const sm = st.run.smes[o.i]; const v = smeValueAt(o.i, st.clock); const n = (st.smeCum[o.i] || []).filter(function (a) { return a[0] <= st.clock; }).length; h = '<b>' + esc(smeName(o.i)) + '</b><br>' + smeTrade(o.i) + '<br>' + (sm.ready >= 0 && sm.ready <= st.clock ? 'Tender-ready' : 'Registered, not tender-ready') + '<br>Contracts won: ' + n + (v ? ' · ' + fmtRM(v) : ''); }
    else if (info.layer.id === 'planes') { h = '<b>' + o.f.cs + '</b> ' + (o.f.arr ? 'arriving' : 'departing') + '<br>' + Math.round(o.x.pos[2] * 3.281) + ' ft · hdg ' + Math.round(o.x.hdg) + '°'; }
    else return null;
    return { html: h, style: { background: 'rgba(6,10,15,.95)', border: '1px solid #2a3b4b', borderRadius: '3px', font: '11px/1.5 IBM Plex Mono, monospace', color: '#9fb0bf', padding: '6px 8px' } };
  }

  // ---------------- panels ----------------
  const charts = {};
  function initCharts() {
    charts.pipe = echarts.init($('#ch-pipe'), null, { renderer: 'canvas' });
    charts.share = echarts.init($('#ch-share'), null, { renderer: 'canvas' });
    window.addEventListener('resize', function () { Object.keys(charts).forEach(function (k) { charts[k] && charts[k].resize(); }); });
  }
  const TS = { fontFamily: 'IBM Plex Mono, ui-monospace, monospace', color: '#9fb0bf' };
  const AX = { axisLine: { lineStyle: { color: '#1b2834' } }, axisTick: { show: false }, axisLabel: { color: '#6c8193', fontFamily: 'IBM Plex Mono', fontSize: 10 }, splitLine: { lineStyle: { color: '#141f29' } } };
  function ax(extra) { extra = extra || {}; return Object.assign({}, AX, extra, { axisLabel: Object.assign({}, AX.axisLabel, extra.axisLabel || {}) }); }
  function monthsAxis() { const a = []; for (let i = 1; i <= H; i++) a.push('M' + i); return a; }
  function futureArea(c) { const m = clamp(Math.floor(c) + 1, 1, H); return m >= H ? [] : [[{ xAxis: 'M' + m, itemStyle: { color: 'rgba(6,9,13,0.55)' } }, { xAxis: 'M' + H }]]; }
  function renderCharts() {
    const c = st.clock, upto = Math.floor(c);
    const ms = st.run.months;
    const cut = function (arr) { return arr.map(function (v, i) { return i < upto ? v : null; }); };
    const placed = ms.map(function (m) { return m.placed; });
    const cert = ms.map(function (m) { return Math.max(0, m.certified - m.placed); });
    const train = ms.map(function (m) { return m.inTraining; });
    const reg = ms.map(function (m, i) { return Math.max(0, m.residents - placed[i] - cert[i] - train[i]); });
    const ser = function (name, data, col) { return { name: name, type: 'line', stack: 'p', data: data, symbol: 'none', smooth: false, lineStyle: { width: 1, color: col }, areaStyle: { color: col, opacity: 0.85 }, emphasis: { disabled: true } }; };
    const s4 = [ser('Placed', cut(placed), '#199e70'), ser('Certified', cut(cert), '#3987e5'), ser('In training', cut(train), '#c98500'), ser('Registered', cut(reg), '#9085e9')];
    charts.pipe.setOption({
      animation: false, textStyle: TS, grid: { left: 34, right: 8, top: 8, bottom: 20 },
      tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,10,15,.95)', borderColor: '#2a3b4b', textStyle: { color: '#dbe4ec', fontFamily: 'IBM Plex Mono', fontSize: 11 }, axisPointer: { type: 'line', lineStyle: { color: '#ffa62b' } } },
      xAxis: ax({ type: 'category', data: monthsAxis(), boundaryGap: false, axisLabel: { interval: 2 } }),
      yAxis: ax({ type: 'value', max: function () { return Math.max(50, Math.ceil(st.run.months[H - 1].residents * 1.05 / 50) * 50); } }),
      series: s4,
    }, true);
    const tgt = st.P.tSmeShare * 100;
    charts.share.setOption({
      animation: false, textStyle: TS, grid: { left: 34, right: 8, top: 10, bottom: 20 },
      tooltip: { trigger: 'axis', valueFormatter: function (v) { return v == null ? '–' : v.toFixed(1) + '%'; }, backgroundColor: 'rgba(6,10,15,.95)', borderColor: '#2a3b4b', textStyle: { color: '#dbe4ec', fontFamily: 'IBM Plex Mono', fontSize: 11 } },
      xAxis: ax({ type: 'category', data: monthsAxis(), boundaryGap: false, axisLabel: { interval: 2 } }),
      yAxis: ax({ type: 'value', max: function (v) { return Math.ceil(Math.max(v.max, tgt * 1.6)); }, axisLabel: { formatter: '{value}%' } }),
      series: [{
        name: 'SME share', type: 'line', data: cut(ms.map(function (m) { return m.totalValue ? +(m.smeShare * 100).toFixed(2) : null; })), symbol: 'none', lineStyle: { width: 2, color: '#3987e5' }, areaStyle: { color: 'rgba(57,135,229,0.12)' },
        markLine: { silent: true, symbol: 'none', data: [{ yAxis: tgt }], lineStyle: { color: '#ffa62b', type: 'dashed' }, label: { color: '#ffa62b', fontFamily: 'IBM Plex Mono', fontSize: 10, formatter: 'target ' + tgt.toFixed(0) + '%', position: 'insideEndTop' } },
      }],
    }, true);
  }
  function spark(canvas, vals, upto, color, target) {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight; if (!w) return;
    canvas.width = w * dpr; canvas.height = h * dpr; const g = canvas.getContext('2d'); g.scale(dpr, dpr);
    const v = vals.map(function (x) { return x == null ? 0 : x; }); const mx = Math.max.apply(null, v.concat([target || 0, 1e-9]));
    const X = function (i) { return i / (v.length - 1) * (w - 4) + 2; }, Y = function (y) { return h - 3 - y / mx * (h - 6); };
    if (target != null) { g.strokeStyle = 'rgba(255,166,43,.55)'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(0, Y(target)); g.lineTo(w, Y(target)); g.stroke(); g.setLineDash([]); }
    g.strokeStyle = 'rgba(159,176,191,.25)'; g.lineWidth = 1; g.beginPath(); v.forEach(function (y, i) { i ? g.lineTo(X(i), Y(y)) : g.moveTo(X(i), Y(y)); }); g.stroke();
    const k = Math.max(0, Math.min(v.length - 1, upto));
    g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= k; i++) i ? g.lineTo(X(i), Y(v[i])) : g.moveTo(X(i), Y(v[i])); g.stroke();
    g.fillStyle = color; g.beginPath(); g.arc(X(k), Y(v[k]), 2.6, 0, 7); g.fill();
  }
  function kpiDefs() {
    const P = st.P, t = st.run.targets;
    return [
      { key: 'placed', label: 'Residents in airport jobs', fmt: function (v) { return String(v); }, target: t.placeN, tfmt: 'target ' + t.placeN, col: '#199e70', higher: true, get: function (m) { return m.placed; } },
      { key: 'smeValue', label: 'Contract value to zone SMEs', fmt: fmtRM, target: null, tfmt: '', col: '#3987e5', higher: true, get: function (m) { return m.smeValue; }, sub: function (m) { return pct(m.smeShare, 1) + ' share · target ' + pct(P.tSmeShare); } },
      { key: 'certRate', label: 'Certification rate', fmt: function (v) { return pct(v); }, target: P.tCert, tfmt: 'target ' + pct(P.tCert), col: '#c98500', higher: true, get: function (m) { return m.certRate; } },
      { key: 'retention', label: 'Spend retained in zone', fmt: function (v) { return pct(v, 1); }, target: null, tfmt: 'before ACEEZ ' + pct(P.baseRetention), col: '#9085e9', higher: true, get: function (m) { return m.retention; } },
    ];
  }
  function renderKPIs() {
    const ms = st.run.months, bm = st.baseRun.months, i = clamp(Math.floor(st.clock) - 1, -1, H - 1);
    const cur = i >= 0 ? ms[i] : null, fin = ms[H - 1], bfin = bm[H - 1];
    const defs = kpiDefs();
    const box = $('#kpis');
    if (!box.children.length) box.innerHTML = defs.map(function (d) { return '<div class="kpi" id="k-' + d.key + '"><div class="kl">' + d.label + '</div><div class="kv"></div><div class="kt"><span class="a"></span><span class="b"></span></div><div class="kd"></div><canvas></canvas></div>'; }).join('');
    defs.forEach(function (d) {
      const el = $('#k-' + d.key);
      const v = cur ? d.get(cur) : null, vf = d.get(fin), vb = d.get(bfin);
      el.querySelector('.kv').textContent = cur ? d.fmt(v == null ? 0 : v) : '–';
      el.querySelector('.kt .a').textContent = d.sub && cur ? d.sub(cur) : d.tfmt;
      el.querySelector('.kt .b').textContent = '';
      const diff = (vf || 0) - (vb || 0);
      const same = Math.abs(diff) < (d.key === 'smeValue' ? 1000 : d.key === 'placed' ? 0.5 : 0.002);
      const good = diff > 0 === d.higher;
      el.querySelector('.kd').innerHTML = 'M18 ' + d.fmt(vf == null ? 0 : vf) + ' <span class="' + (same ? '' : good ? 'st-pass' : 'st-fail') + '">' + (same ? '= report inputs' : (diff > 0 ? '▲ ' : '▼ ') + (d.key === 'smeValue' ? fmtRM(Math.abs(diff)) : d.key === 'placed' ? Math.abs(Math.round(diff)) : pct(Math.abs(diff), 1)) + ' vs report') + '</span>';
      spark(el.querySelector('canvas'), ms.map(function (m) { return d.get(m); }), i, d.col, d.target);
    });
  }
  function renderGates() {
    const r = st.run, c = st.clock, gd = r.gateData, P = st.P;
    const m6 = r.months[5], m12 = r.months[11];
    const defs = [
      { g: 'g1', m: 6, name: 'G1 · M6', d: 'MoU M' + r.mou + ' · ' + m6.residents + '/' + P.tResidents + ' res · ' + m6.smes + '/' + P.tSMEs + ' SMEs' },
      { g: 'g2', m: 12, name: 'G2 · M12', d: 'cert ' + pct(gd.cr12) + ' · placed ' + pct(gd.pr12) + ' (3-mo)' },
      { g: 'g3', m: 18, name: 'G3 · M18', d: 'score ' + r.score + ' · ' + r.verdict.toLowerCase() },
    ];
    $('#gates').innerHTML = defs.map(function (x) {
      const res = r.gates[x.g], reached = c >= x.m;
      const lab = { pass: 'PASS', risk: 'AT RISK', fail: 'FAIL' }[res];
      return '<div class="gate ' + (reached ? res : 'pend') + '"><div class="gm">' + x.name + '</div><div class="gs st-' + (reached ? res : 'pend') + '">' + (reached ? lab : 'proj. ' + lab) + '</div><div class="gd">' + x.d + '</div></div>';
    }).join('');
    const tl = $('#tl'); $$('#tl .gk').forEach(function (e) { e.remove(); });
    defs.forEach(function (x) { const res = r.gates[x.g]; const e = document.createElement('span'); e.className = 'gk st-' + res; e.style.left = ((x.m - 0.5) / H * 100) + '%'; e.textContent = x.g.toUpperCase(); tl.appendChild(e); });
  }
  function renderOutlook() {
    const r = st.run;
    const v = $('#v-verdict'); v.textContent = r.verdict; v.className = 'big st-' + r.gates.g3;
    $('#v-score').textContent = r.score;
    const mc = st.mc;
    if (mc) {
      $('#v-prob').innerHTML = '<i style="width:' + mc.pScale * 100 + '%;background:var(--good)"></i><i style="width:' + mc.pRedesign * 100 + '%;background:var(--warn)"></i><i style="width:' + mc.pStop * 100 + '%;background:var(--bad)"></i>';
      $('#v-problbl').innerHTML = '<span class="st-pass">Scale up ' + pct(mc.pScale) + '</span><span class="st-risk">Redesign ' + pct(mc.pRedesign) + '</span><span class="st-fail">Stop ' + pct(mc.pStop) + '</span><span style="color:var(--muted)">' + mc.n + ' runs</span>';
    }
  }
  function renderTicker() {
    const i = clamp(Math.floor(st.clock) - 1, 0, H - 1), m = st.run.months[i], p = i ? st.run.months[i - 1] : null, s = st.site;
    const d = function (a, b, f) { if (!p) return ''; const x = a - b; return x === 0 ? '' : ' <span class="' + (x > 0 ? 'up' : 'dn') + '">' + (x > 0 ? '▲' : '▼') + f(Math.abs(x)) + '</span>'; };
    const items = [
      s.code + ' <b>' + esc(s.name) + '</b>',
      'PAX <b>' + (s.paxM ? s.paxM.toFixed(1) + 'm/yr' : '–') + '</b>',
      'ZONE <b>' + st.P.radiusKm + ' KM</b>',
      'RESIDENTS <b>' + m.residents + '</b>' + d(m.residents, p && p.residents, String),
      'SMEs <b>' + m.smes + '</b>' + d(m.smes, p && p.smes, String),
      'ENROLLED <b>' + m.enrolled + '</b>',
      'CERT <b>' + pct(m.certRate) + '</b>',
      'PLACED <b>' + m.placed + '</b>' + d(m.placed, p && p.placed, String),
      'SME SHARE <b>' + pct(m.smeShare, 1) + '</b>',
      'CONTRACTS <b>' + m.contractsWon + '/' + m.contractsLet + '</b>',
      'RETAINED <b>' + pct(m.retention, 1) + '</b>',
      'LOCAL VALUE <b>' + fmtRM(m.localValue) + '</b>' + d(m.localValue, p && p.localValue, fmtRM),
      'OUTLOOK <b class="' + (st.run.gates.g3 === 'pass' ? 'up' : 'dn') + '">' + st.run.verdict + '</b>',
    ];
    const html = items.map(function (x) { return '<span>' + x + '</span>'; }).join('');
    $('#tickmove').innerHTML = html + html;
  }
  let lastPanelMonth = -1;
  function renderPanels(force) {
    const mb = Math.floor(st.clock * 4);
    if (!force && mb === lastPanelMonth) return;
    lastPanelMonth = mb;
    renderKPIs(); renderGates(); renderOutlook(); renderCharts(); renderTicker();
  }
  function renderClock() {
    const mi = Math.floor(clamp(st.clock, 0, H - 0.001));
    const dt = new Date(Date.UTC(START.y, START.m + mi, 1 + Math.floor((st.clock % 1) * 28)));
    $('#clk-m').textContent = mlabel(st.clock);
    $('#clk-d').textContent = dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const sec = (6 * 3600 + st.disp) % 86400;
    $('#clk-t').textContent = String(Math.floor(sec / 3600)).padStart(2, '0') + ':' + String(Math.floor(sec % 3600 / 60)).padStart(2, '0');
    $('#scrub-m').textContent = mlabel(st.clock);
    const f = clamp(st.clock / H, 0, 1) * 100; $('#tl-fill').style.width = f + '%'; $('#tl-head').style.left = f + '%';
  }
  function renderZoneChip() {
    const s = st.site;
    $('#zonechip').innerHTML = '<b>' + esc(s.name) + '</b><br>' + s.lat.toFixed(4) + '°, ' + s.lon.toFixed(4) + '° · ' + (s.paxM ? (s.est ? '≈' : '') + s.paxM.toFixed(1) + 'm pax/yr' : 'non-airport site') + '<br>Zone ' + st.P.radiusKm + ' km · ' + (s.isPenang ? 'proposal pilot site: report inputs' : 'inputs scaled from Penang by site size');
  }

  // ---------------- controls ----------------
  function fmtParam(d, v) {
    switch (d.unit) {
      case '%': return Math.round(v * 100) + '%';
      case 'RM': return 'RM' + (v >= 1000 ? Math.round(v / 1000) + 'k' : v);
      case 'RM m': return 'RM' + v + 'm';
      case 'toggle': return v ? 'ON' : 'OFF';
      case 'x': return v.toFixed(1) + '×';
      case 'month': return 'M' + v;
      default: return v + ' ' + d.unit;
    }
  }
  function buildControls() {
    const groups = {};
    S.PARAMS.forEach(function (d) { (groups[d.group] = groups[d.group] || []).push(d); });
    const open = { 'Zone & partnership': 1, 'Training': 1, 'Procurement': 1 };
    $('#controls').innerHTML = Object.keys(groups).map(function (g) {
      return '<details class="grp" ' + (open[g] ? 'open' : '') + ' data-g="' + g + '"><summary>' + g + ' <span class="chg"></span></summary><div class="grpbody">' + groups[g].map(function (d) {
        const id = 'p-' + d.key;
        const ctl = d.unit === 'toggle'
          ? '<div class="toggle" role="group" aria-labelledby="' + id + '-l"><button type="button" data-k="' + d.key + '" data-v="1">ON</button><button type="button" data-k="' + d.key + '" data-v="0">OFF</button></div>'
          : '<div class="rng"><input type="range" id="' + id + '" data-k="' + d.key + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '"><span class="tick"></span></div>';
        return '<div class="fld" data-f="' + d.key + '"><div class="row"><label id="' + id + '-l" for="' + id + '">' + d.label + '<span class="tag ' + d.src + '" title="' + (d.src === 'R' ? 'From the proposal report' : 'Modelling assumption') + '">' + (d.src === 'R' ? 'REPORT' : 'ASSUMED') + '</span></label><span class="val num"></span></div>' + ctl + '<div class="meta"><span>' + esc(d.note) + '</span><button type="button" class="reset" data-reset="' + d.key + '" hidden>reset</button></div></div>';
      }).join('') + '</div></details>';
    }).join('');
    $$('#controls input[type=range]').forEach(function (inp) { inp.addEventListener('input', function () { setParam(inp.dataset.k, parseFloat(inp.value)); }); });
    $$('#controls .toggle button').forEach(function (b) { b.addEventListener('click', function () { setParam(b.dataset.k, +b.dataset.v); }); });
    $$('#controls .reset').forEach(function (b) { b.addEventListener('click', function () { setParam(b.dataset.reset, st.defaults[b.dataset.reset]); }); });
  }
  function syncControls() {
    const counts = {};
    S.PARAMS.forEach(function (d) {
      const f = document.querySelector('.fld[data-f="' + d.key + '"]'); if (!f) return;
      const v = st.P[d.key], def = st.defaults[d.key];
      f.querySelector('.val').textContent = fmtParam(d, v);
      const changed = Math.abs(v - def) > 1e-9;
      f.classList.toggle('changed', changed);
      f.querySelector('.reset').hidden = !changed;
      if (changed) counts[d.group] = (counts[d.group] || 0) + 1;
      const inp = f.querySelector('input'); if (inp) { if (document.activeElement !== inp) inp.value = v; const tk = f.querySelector('.tick'); tk.style.left = 'calc(' + ((def - d.min) / (d.max - d.min) * 100) + '% + ' + (6 - 12 * (def - d.min) / (d.max - d.min)) + 'px)'; }
      f.querySelectorAll('.toggle button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.v === v)); });
    });
    $$('#controls details').forEach(function (dt) { const n = counts[dt.dataset.g]; dt.querySelector('.chg').textContent = n ? n + ' changed' : ''; });
    $$('.presets button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.preset === st.preset)); });
    $('#scen-note').textContent = st.preset === 'baseline' ? (st.site.isPenang ? 'report defaults' : 'scaled defaults') : st.preset === 'custom' ? 'custom inputs' : st.preset + ' preset';
    $('#seed').textContent = st.seed;
  }
  let rerunTimer = 0, pendingChange = null;
  function setParam(k, v) {
    const d = S.PARAMS.find(function (x) { return x.key === k; });
    const old = st.P[k]; st.P[k] = v;
    if (!pendingChange) pendingChange = { k: k, from: old };
    pendingChange.to = v; pendingChange.k = k;
    st.preset = 'custom';
    syncControls();
    clearTimeout(rerunTimer);
    rerunTimer = setTimeout(function () {
      const pc = pendingChange; pendingChange = null;
      const radiusChanged = k === 'radiusKm';
      st.run = S.run(st.P, st.seed);
      if (radiusChanged) { buildGeo(); buildAgents(); }
      const before = st.run.verdict;
      rerun('INPUT · ' + d.label + ' ' + fmtParam(d, pc.from) + ' → ' + fmtParam(d, pc.to) + ' · outlook ' + before + ' (score ' + st.run.score + ')');
      renderZoneChip();
    }, 140);
  }
  function applyPreset(name) {
    st.preset = name;
    st.P = Object.assign({}, st.defaults, S.PRESETS[name] || {});
    syncControls();
    rerun('SCENARIO · ' + name.toUpperCase() + ' preset loaded');
  }

  // ---------------- site picker ----------------
  function apRow(a) { const pax = MY_PAX[a[1]]; return '<button type="button" class="pi" data-ident="' + a[0] + '"><span class="c">' + a[1] + '</span><span class="n">' + esc(a[2]) + '</span><span class="x">' + (pax ? pax + 'm pax' : esc(a[7] || a[6])) + '</span></button>'; }
  function renderPicker(q) {
    q = (q || '').trim().toLowerCase();
    let html = '';
    if (!q) {
      html += '<div class="ph">MALAYSIA · MAHB NETWORK</div>' + FEATURED.map(function (c) { return st.airports.find(function (a) { return a[1] === c; }); }).filter(Boolean).map(apRow).join('');
      html += '<div class="ph">TYPE TO SEARCH ' + st.airports.length.toLocaleString() + ' COMMERCIAL AIRPORTS WORLDWIDE</div>';
    } else {
      const hits = st.airports.filter(function (a) { return a[1].toLowerCase() === q || a[0].toLowerCase() === q || a[2].toLowerCase().indexOf(q) >= 0 || (a[7] || '').toLowerCase().indexOf(q) >= 0; });
      hits.sort(function (a, b) { return (b[1].toLowerCase() === q) - (a[1].toLowerCase() === q) || (a[5] > b[5] ? 1 : -1); });
      html = hits.length ? hits.slice(0, 60).map(apRow).join('') : '<div class="ph">NO MATCH · try a city name or 3-letter code</div>';
    }
    $('#plist').innerHTML = html;
    $$('#plist .pi').forEach(function (b) { b.addEventListener('click', function () { const a = st.airports.find(function (x) { return x[0] === b.dataset.ident; }); closePicker(); selectAirport(a); }); });
  }
  function openPicker() { const p = $('#picker'); p.classList.add('open'); $('#sitebtn').setAttribute('aria-expanded', 'true'); const r = $('#sitebtn').getBoundingClientRect(); p.style.left = Math.max(8, r.left) + 'px'; $('#psearch').value = ''; renderPicker(''); setTimeout(function () { $('#psearch').focus(); }, 0); }
  function closePicker() { $('#picker').classList.remove('open'); $('#sitebtn').setAttribute('aria-expanded', 'false'); }
  function siteFromAirport(a) {
    const pax = MY_PAX[a[1]] != null ? MY_PAX[a[1]] : a[5] === 'L' ? 12 : a[5] === 'M' ? 2.5 : 0.4;
    return { code: a[1], name: a[2], lat: a[3], lon: a[4], paxM: pax, est: MY_PAX[a[1]] == null || a[1] !== 'KUL', runways: a[8], isPenang: a[1] === 'PEN', country: a[6] };
  }
  async function selectAirport(a, opts) { await setSite(siteFromAirport(a), opts); }
  async function setSite(site, opts) {
    opts = opts || {};
    st.site = site;
    $('#sitecode').textContent = site.code; $('#sitename').textContent = site.name;
    await loadTilesAround(site.lon, site.lat);
    st.defaults = S.defaultsFor(site.paxM || 2, site.isPenang);
    st.P = Object.assign({}, st.defaults);
    st.preset = 'baseline';
    buildRunways(); buildGeo();
    st.run = S.run(st.P, st.seed);
    buildAgents();
    st.flights = []; st.nextFlight = st.disp; for (let i = 0; i < 6; i++) { const f = makeFlight(st.disp - Math.random() * 600); if (f) st.flights.push(f); }
    st.clock = opts.clock != null ? opts.clock : 0; st.feed = []; st.lastWholeMonth = 0;
    syncControls(); renderZoneChip();
    rerun();
    rebuildFeed();
    logSys('SITE · ' + site.code + ' ' + site.name + (site.isPenang ? ' · report inputs loaded' : ' · inputs scaled from Penang by passenger volume'));
    if (!opts.noFly) flyTo({ longitude: site.lon, latitude: site.lat, zoom: zoomFor(st.P.radiusKm), pitch: 58, bearing: -24 }, 3200);
    if (st.view === 'validation') renderValidation();
  }
  function zoomFor(rkm) { const el = $('#mapwrap'); const w = Math.min(el.clientWidth, el.clientHeight * 1.4) || 900; return Math.log2(w * 156543 * Math.cos(st.site.lat * Math.PI / 180) / (rkm * 1000 * 2.9)) - 0.85; }

  // ---------------- view state ----------------
  function flyTo(v, ms) {
    st.vs = Object.assign({}, st.vs, v, { transitionDuration: ms || 2500, transitionInterpolator: new D.FlyToInterpolator({ speed: 1.4 }), transitionEasing: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; } });
    deckgl.setProps({ viewState: st.vs });
  }

  // ---------------- intro ----------------
  const ICON = {
    proc: '<svg viewBox="0 0 24 24"><path d="M4 7h16v12H4z"/><path d="M9 7V4h6v3M4 12h16"/></svg>',
    train: '<svg viewBox="0 0 24 24"><path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/></svg>',
    value: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4v16M4 12h16"/></svg>',
  };
  const STEPS = [
    { cam: { longitude: 107.6, latitude: 4.0, zoom: 4.7, pitch: 20, bearing: 0 }, fx: null, html: '<div class="eyebrow">TPT600 · TRANSPORT MINI PROJECT · UiTM PUNCAK ALAM</div><h1>Airport money, <em>local</em> jobs.</h1><p>ACEEZ (Airport Community Economic Empowerment Zones) links Malaysia\'s airport expansion to the residents and SMEs who live around each airport. This simulator runs the 18-month Penang pilot from the proposal.</p>' },
    { cam: { longitude: 108.2, latitude: 4.2, zoom: 5.1, pitch: 35, bearing: -8 }, fx: 'airports', html: '<div class="eyebrow">THE INVESTMENT</div><div class="counter" data-count="11" data-fmt="RM{v} bil">RM0 bil</div><p>Malaysia Airports plans over RM11 billion of capital spending across five years, including the KLIA Development Plan and the Penang and Kota Kinabalu upgrades. Circles show 2025 passenger volumes.</p><div class="src">MAHB (2026) · The Star (2026)</div>' },
    { cam: { longitude: 101.4, latitude: 4.6, zoom: 6.2, pitch: 45, bearing: -15 }, fx: 'airports', html: '<div class="eyebrow">THE TALENT GAP</div><div class="counter" data-count="1.96" data-fmt="{v} mil">0 mil</div><p>graduates and diploma holders work in low- and semi-skilled jobs: 35.5% of all employed degree and diploma holders in Q3 2025.</p><div class="src">DOSM (2025a)</div>' },
    { cam: { longitude: 100.28, latitude: 5.3, zoom: 4.3, pitch: 50, bearing: 10 }, fx: 'leak', html: '<div class="eyebrow">THE LEAK</div><h1>Without a plan, the value <em>flies out</em>.</h1><p>Studies of large airports find local benefits are not automatic. Contracts and spending leak out of the region unless local suppliers and workers are ready to capture them.</p><div class="src">Appold (2015, 2020) · ACI-NA (2020)</div>' },
    { cam: 'site', fx: 'ring', html: '<div class="eyebrow">THE ZONE</div><h1>A <em>10 km</em> zone around Penang International.</h1><p>Residents and SMEs inside the ring register once. A small coordination unit (3–5 staff) connects them to the airport\'s jobs and contracts.</p>' },
    { cam: 'site2', fx: null, html: '<div class="eyebrow">THREE MECHANISMS</div><h1>One bridge, three lanes.</h1><div class="mech"><div>' + ICON.proc + '<div><b>SME procurement channels</b><span>Registry, tender-readiness module, lots under RM500k, joint bidding.</span></div></div><div>' + ICON.train + '<div><b>Vocational fast-track</b><span>8–12 week certified courses funded by HRD Corp and MySTEP.</span></div></div><div>' + ICON.value + '<div><b>Local value capture</b><span>Supplier mapping, local-content indicator, supplier fairs.</span></div></div></div>' },
    { cam: 'site', fx: null, html: '<div class="eyebrow">THE SIMULATION</div><h1>Change an input. <em>Watch the outcome.</em></h1><p>Every slider on the left drives the model. The map, indicators, decision gates and verdict update immediately. Each run includes randomness; the Validation tab runs hundreds of them.</p>', last: true },
  ];
  function showIntro(step) {
    $('#intro').classList.remove('off'); document.body.classList.add('intro-open');
    if (isMobile() && step === 0) window.scrollTo(0, 0);
    st.intro = st.intro || {}; st.intro.step = step; st.intro.fx = STEPS[step].fx; st.intro.ring = step < 4 ? 0 : step === 4 ? 0 : null;
    st.playing = false; setPlayBtn();
    if (step <= 4) { st.clock = 0; rebuildFeed(); renderPanels(true); }
    const S0 = STEPS[step];
    $('#story').innerHTML = S0.html + '<div class="nav">' + (step > 0 ? '<button type="button" class="ghost" id="i-back">‹ BACK</button>' : '') + '<button type="button" class="go" id="i-next">' + (S0.last ? 'ENTER SIMULATION ›' : step === 0 ? 'START ›' : 'NEXT ›') + '</button><span class="dots">' + STEPS.map(function (_, i) { return '<i class="' + (i <= step ? 'on' : '') + '"></i>'; }).join('') + '</span></div>';
    $('#i-next').addEventListener('click', function () { if (S0.last) endIntro(); else showIntro(step + 1); });
    if (step > 0) $('#i-back').addEventListener('click', function () { showIntro(step - 1); });
    const cam = S0.cam === 'site' ? { longitude: st.site.lon, latitude: st.site.lat, zoom: zoomFor(st.P.radiusKm), pitch: 58, bearing: -24 } : S0.cam === 'site2' ? { longitude: st.site.lon, latitude: st.site.lat, zoom: zoomFor(st.P.radiusKm) + 0.5, pitch: 62, bearing: 30 } : S0.cam;
    flyTo(cam, step === 0 ? 1200 : 3000);
    const cnt = document.querySelector('#story .counter');
    if (cnt) { const target = +cnt.dataset.count, fmt = cnt.dataset.fmt, t0 = performance.now(); const tick = function (now) { const k = clamp((now - t0) / 1600, 0, 1), e = 1 - Math.pow(1 - k, 3); cnt.textContent = fmt.replace('{v}', (target * e).toFixed(target < 10 ? 2 : 0)); if (k < 1) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
    if (S0.fx === 'ring') { const t0 = performance.now(); const grow = function (now) { if (!st.intro || st.intro.step !== 4) return; const k = clamp((now - t0 - 1800) / 1800, 0, 1); st.intro.ring = 1 - Math.pow(1 - k, 3); if (k < 1) requestAnimationFrame(grow); }; requestAnimationFrame(grow); }
  }
  function endIntro() {
    $('#intro').classList.add('off'); st.intro = null; document.body.classList.remove('intro-open');
    try { localStorage.setItem('aceez-intro-seen', '1'); } catch (e) { /* storage unavailable */ }
    flyTo({ longitude: st.site.lon, latitude: st.site.lat, zoom: zoomFor(st.P.radiusKm), pitch: 58, bearing: -24 }, 1500);
    st.clock = 0; rebuildFeed(); st.playing = true; setPlayBtn();
  }

  // ---------------- validation view ----------------
  let vcharts = [];
  function disposeV() { vcharts.forEach(function (c) { c.dispose(); }); vcharts = []; }
  function vchart(el) { const c = echarts.init(el); vcharts.push(c); return c; }
  function tableCSV(rows) { return rows.map(function (r) { return r.map(function (x) { const s = String(x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\n'); }
  function copyText(text, btn) {
    const done = function (ok) { const o = btn.textContent; btn.textContent = ok ? 'COPIED ✓' : 'SELECT & COPY BELOW'; setTimeout(function () { btn.textContent = o; }, 1800); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    else fallback();
    function fallback() { let ta = btn.parentNode.parentNode.querySelector('textarea.cp'); if (!ta) { ta = document.createElement('textarea'); ta.className = 'cp'; ta.style.cssText = 'width:100%;height:120px;margin-top:8px;background:#06090d;color:#dbe4ec;border:1px solid #1b2834;font:11px IBM Plex Mono,monospace'; btn.parentNode.parentNode.appendChild(ta); } ta.value = text; ta.select(); done(false); }
  }
  function monthRows(run) {
    const head = ['Month', 'Residents', 'SMEs', 'SMEs tender-ready', 'Enrolled', 'Completed', 'Certified', 'Cert rate', 'Placed', 'Contracts let', 'Contracts won', 'SME value (RM)', 'Total value (RM)', 'SME share', 'Retention', 'Local value (RM)'];
    return [head].concat(run.months.map(function (m) { return ['M' + m.t, m.residents, m.smes, m.smesReady, m.enrolled, m.completed, m.certified, m.certRate == null ? '' : (m.certRate * 100).toFixed(1) + '%', m.placed, m.contractsLet, m.contractsWon, Math.round(m.smeValue), Math.round(m.totalValue), (m.smeShare * 100).toFixed(1) + '%', (m.retention * 100).toFixed(1) + '%', Math.round(m.localValue)]; }));
  }
  function htmlTable(rows) { return '<table class="dt"><thead><tr>' + rows[0].map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.slice(1).map(function (r) { return '<tr>' + r.map(function (x, i) { return '<td' + (i && typeof x === 'string' && x.length > 24 ? ' class="l"' : '') + '>' + esc(typeof x === 'number' ? x.toLocaleString() : x) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; }
  let vRuns = 300;
  function renderValidation() {
    disposeV();
    const el = $('#view-validation');
    const P = st.P, s = st.site;
    const scen = [['Pessimistic', Object.assign({}, st.defaults, S.PRESETS.pessimistic)], ['Baseline (report)', Object.assign({}, st.defaults)], ['Optimistic', Object.assign({}, st.defaults, S.PRESETS.optimistic)], ['Your inputs', P]];
    el.innerHTML = '<div class="vwrap"><div class="vhead"><h2>Validation · ' + esc(s.code) + ' ' + esc(s.name) + '</h2><p>Monte Carlo testing of the pilot: the same inputs are run many times with different random draws, so results show a range rather than a single number. Use these tables and charts in the Research Validation section of the final report.</p></div>' +
      '<div class="toolbar"><span class="num" style="color:var(--muted)">RUNS</span><select id="v-runs" class="ibtn"><option>100</option><option selected>300</option><option>1000</option></select><button class="ibtn" id="v-go" type="button">RE-RUN ANALYSIS</button><span id="v-status" class="num" style="color:var(--muted)"></span></div>' +
      '<div class="vgrid" id="v-tiles"></div>' +
      '<div class="vgrid"><div class="card c6"><h4>Residents placed in airport jobs</h4><p class="sub">P10–P90 band across runs, median line, Objective 2 target dashed</p><div id="v-fan1" style="height:230px"></div></div><div class="card c6"><h4>SME share of contract value</h4><p class="sub">P10–P90 band across runs, median line, Objective 3 target dashed</p><div id="v-fan2" style="height:230px"></div></div></div>' +
      '<div class="vgrid"><div class="card c4"><h4>Pilot score distribution</h4><p class="sub">Runs per score band (Gate 3 needs 85+)</p><div id="v-h1" style="height:200px"></div></div><div class="card c4"><h4>Residents placed at Month 18</h4><p class="sub">Runs per outcome band</p><div id="v-h2" style="height:200px"></div></div><div class="card c4"><h4>Verdict split</h4><p class="sub">Share of runs reaching each Gate 3 verdict</p><div id="v-h3" style="height:200px"></div></div></div>' +
      '<div class="card"><h4>Scenario comparison</h4><p class="sub">' + vRuns + ' runs per scenario. Medians with P10–P90 range in brackets.</p><div class="tscroll" id="v-scen"></div><div class="toolbar" style="margin-top:8px"><button class="ibtn" id="v-scen-copy" type="button">COPY TABLE AS CSV</button></div></div>' +
      '<div class="vgrid"><div class="card c7"><h4>Sensitivity: which assumption matters most?</h4><p class="sub">Each driver moved down and up by a quarter of its range, others held at your inputs. Bars show the change in the pilot performance index (100 = every objective exactly on target).</p><div id="v-tor" style="height:380px"></div></div><div class="card c5"><h4>How to read this</h4><div class="prose" style="font-size:12.5px" id="v-torn"></div></div></div>' +
      '<div class="card"><h4>Month-by-month results · this run (seed ' + st.seed + ')</h4><p class="sub">The exact run shown on the LIVE map.</p><div class="tscroll" id="v-month"></div><div class="toolbar" style="margin-top:8px"><button class="ibtn" id="v-month-copy" type="button">COPY TABLE AS CSV</button></div></div>' +
      '<div class="card"><h4>Assumption register</h4><p class="sub">Every model input, its current value and where it comes from.</p><div class="tscroll" id="v-assume"></div><div class="toolbar" style="margin-top:8px"><button class="ibtn" id="v-assume-copy" type="button">COPY TABLE AS CSV</button></div></div>' +
      '</div>';
    $('#v-runs').value = String(vRuns);
    $('#v-go').addEventListener('click', function () { vRuns = +$('#v-runs').value; renderValidation(); });
    $('#v-status').textContent = 'running…';
    setTimeout(function () {
      const t0 = performance.now();
      const res = scen.map(function (x) { return [x[0], S.monteCarlo(x[1], vRuns, 2024)]; });
      const mine = res[3][1];
      const q = function (a, p) { return S.quantile(a, p); };
      $('#v-tiles').innerHTML = [
        ['Gate 1 pass', pct(mine.pG1), 'MoU + registry by M6'],
        ['Gate 2 pass', pct(mine.pG2), 'training results at M12'],
        ['Scale-up verdict', pct(mine.pScale), 'Gate 3 at M18'],
        ['Median placed', Math.round(q(mine.placedFinal, 0.5)) + '<small>target ' + mine.runs[0].targets.placeN + '</small>', 'P10 ' + Math.round(q(mine.placedFinal, 0.1)) + ' · P90 ' + Math.round(q(mine.placedFinal, 0.9))],
      ].map(function (t) { return '<div class="card c3"><h4>' + t[0] + '</h4><div class="bignum num">' + t[1] + '</div><p class="sub" style="margin:4px 0 0">' + t[2] + '</p></div>'; }).join('');
      const fan = function (elid, f, tgt, fmt) {
        const c = vchart($(elid));
        const xs = f.map(function (d) { return 'M' + d.t; });
        c.setOption({ animation: false, textStyle: TS, grid: { left: 44, right: 12, top: 12, bottom: 24 }, tooltip: { trigger: 'axis', backgroundColor: 'rgba(6,10,15,.95)', borderColor: '#2a3b4b', textStyle: { color: '#dbe4ec', fontFamily: 'IBM Plex Mono', fontSize: 11 }, formatter: function (ps) { const i = ps[0].dataIndex; return 'M' + f[i].t + '<br>P90 ' + fmt(f[i].p90) + '<br>Median ' + fmt(f[i].p50) + '<br>P10 ' + fmt(f[i].p10); } },
          xAxis: ax({ type: 'category', data: xs, boundaryGap: false }), yAxis: ax({ type: 'value', axisLabel: { formatter: function (v) { return fmt(v); } } }),
          series: [
            { type: 'line', data: f.map(function (d) { return d.p10; }), stack: 'b', symbol: 'none', lineStyle: { opacity: 0 }, silent: true },
            { type: 'line', data: f.map(function (d) { return d.p90 - d.p10; }), stack: 'b', symbol: 'none', lineStyle: { opacity: 0 }, areaStyle: { color: 'rgba(57,135,229,0.22)' }, silent: true },
            { type: 'line', data: f.map(function (d) { return d.p50; }), symbol: 'none', lineStyle: { color: '#3987e5', width: 2 }, markLine: { silent: true, symbol: 'none', data: [{ yAxis: tgt }], lineStyle: { color: '#ffa62b', type: 'dashed' }, label: { color: '#ffa62b', fontFamily: 'IBM Plex Mono', fontSize: 10, formatter: 'target', position: 'insideEndTop' } } },
          ] });
      };
      fan('#v-fan1', mine.fan.placed, mine.runs[0].targets.placeN, function (v) { return Math.round(v); });
      fan('#v-fan2', mine.fan.smeShare, P.tSmeShare, function (v) { return (v * 100).toFixed(0) + '%'; });
      const hist = function (elid, vals, edges, lab, colorFn) {
        const counts = edges.slice(0, -1).map(function (e, i) { return vals.filter(function (v) { return v >= e && (i === edges.length - 2 ? v <= edges[i + 1] : v < edges[i + 1]); }).length; });
        const c = vchart($(elid));
        c.setOption({ animation: false, textStyle: TS, grid: { left: 36, right: 8, top: 12, bottom: 30 }, tooltip: { trigger: 'item', backgroundColor: 'rgba(6,10,15,.95)', borderColor: '#2a3b4b', textStyle: { color: '#dbe4ec', fontFamily: 'IBM Plex Mono', fontSize: 11 }, formatter: function (p) { return p.name + ': ' + p.value + ' runs'; } },
          xAxis: ax({ type: 'category', data: edges.slice(0, -1).map(lab), axisLabel: { interval: 0, fontSize: 9 } }), yAxis: ax({ type: 'value' }),
          series: [{ type: 'bar', data: counts.map(function (v, i) { return { value: v, itemStyle: { color: colorFn(edges[i]), borderRadius: [3, 3, 0, 0] } }; }), barCategoryGap: '12%' }] });
      };
      hist('#v-h1', mine.scores, [0, 40, 50, 60, 70, 80, 85, 90, 95, 100.01], function (e) { return e === 85 ? '85+' : String(e); }, function (e) { return e >= 85 ? '#2fbf71' : e >= 60 ? '#f2b544' : '#ef5a5a'; });
      const pmax = Math.max.apply(null, mine.placedFinal.concat([mine.runs[0].targets.placeN * 1.5])); const step = Math.max(5, Math.ceil(pmax / 9 / 5) * 5); const pe = []; for (let x = 0; x <= pmax + step; x += step) pe.push(x);
      hist('#v-h2', mine.placedFinal, pe, function (e) { return e + '–' + (e + step - 1); }, function (e) { return e + step - 1 >= mine.runs[0].targets.placeN ? '#199e70' : '#3987e5'; });
      const c3 = vchart($('#v-h3'));
      c3.setOption({ animation: false, textStyle: TS, grid: { left: 80, right: 40, top: 10, bottom: 20 }, xAxis: ax({ type: 'value', max: 100, axisLabel: { formatter: '{value}%' } }), yAxis: ax({ type: 'category', data: ['Stop', 'Redesign', 'Scale up'], axisLabel: { fontSize: 11, color: '#dbe4ec' } }),
        series: [{ type: 'bar', data: [{ value: +(mine.pStop * 100).toFixed(1), itemStyle: { color: '#ef5a5a' } }, { value: +(mine.pRedesign * 100).toFixed(1), itemStyle: { color: '#f2b544' } }, { value: +(mine.pScale * 100).toFixed(1), itemStyle: { color: '#2fbf71' } }], barWidth: 18, label: { show: true, position: 'right', color: '#dbe4ec', fontFamily: 'IBM Plex Mono', fontSize: 11, formatter: '{c}%' }, itemStyle: { borderRadius: [0, 3, 3, 0] } }] });
      // scenario table
      const qf = function (a, f) { return f(q(a, 0.5)) + ' (' + f(q(a, 0.1)) + '–' + f(q(a, 0.9)) + ')'; };
      const rows = [['Measure'].concat(res.map(function (r) { return r[0]; }))];
      const add = function (name, fn) { rows.push([name].concat(res.map(function (r) { return fn(r[1]); }))); };
      add('Gate 1 pass (M6)', function (m) { return pct(m.pG1); });
      add('Gate 2 pass (M12)', function (m) { return pct(m.pG2); });
      add('Verdict: scale up', function (m) { return pct(m.pScale); });
      add('Verdict: redesign', function (m) { return pct(m.pRedesign); });
      add('Verdict: stop', function (m) { return pct(m.pStop); });
      add('Residents placed by M18', function (m) { return qf(m.placedFinal, function (v) { return Math.round(v); }); });
      add('Certified by M18', function (m) { return qf(m.runs.map(function (r) { return r.months[H - 1].certified; }), function (v) { return Math.round(v); }); });
      add('SME share of value', function (m) { return qf(m.shareFinal, function (v) { return (v * 100).toFixed(1) + '%'; }); });
      add('Value to zone SMEs', function (m) { return qf(m.runs.map(function (r) { return r.months[H - 1].smeValue; }), fmtRM); });
      add('Local value captured', function (m) { return qf(m.runs.map(function (r) { return r.months[H - 1].localValue; }), fmtRM); });
      add('Pilot score', function (m) { return qf(m.scores, function (v) { return Math.round(v); }); });
      $('#v-scen').innerHTML = htmlTable(rows);
      $('#v-scen-copy').addEventListener('click', function (e) { copyText(tableCSV(rows), e.currentTarget); });
      const mr = monthRows(st.run); $('#v-month').innerHTML = htmlTable(mr);
      $('#v-month-copy').addEventListener('click', function (e) { copyText(tableCSV(mr), e.currentTarget); });
      const ar = [['Group', 'Input', 'Value', 'Report default', 'Source', 'Note']].concat(S.PARAMS.map(function (d) { return [d.group, d.label, fmtParam(d, P[d.key]), fmtParam(d, st.defaults[d.key]), d.src === 'R' ? 'Proposal report' : 'Assumption', d.note]; }));
      $('#v-assume').innerHTML = htmlTable(ar);
      $('#v-assume-copy').addEventListener('click', function (e) { copyText(tableCSV(ar), e.currentTarget); });
      $('#v-status').textContent = (vRuns * 4).toLocaleString() + ' runs in ' + Math.round(performance.now() - t0) + ' ms · computing sensitivity…';
      setTimeout(function () {
        const sens = S.sensitivity(P, Math.min(80, vRuns));
        const top = sens.slice(0, 10).reverse();
        const ct = vchart($('#v-tor'));
        const base = sens[0].base;
        const nar = window.innerWidth < 700;
        ct.setOption({ animation: false, textStyle: TS, grid: { left: nar ? 128 : 210, right: nar ? 12 : 30, top: 24, bottom: 24 }, legend: { top: 0, right: 0, textStyle: { color: '#9fb0bf', fontFamily: 'IBM Plex Mono', fontSize: 10 }, data: ['Driver lowered', 'Driver raised'] },
          tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, backgroundColor: 'rgba(6,10,15,.95)', borderColor: '#2a3b4b', textStyle: { color: '#dbe4ec', fontFamily: 'IBM Plex Mono', fontSize: 11 }, formatter: function (ps) { const s0 = top[ps[0].dataIndex], d = S.PARAMS.find(function (x) { return x.key === s0.key; }); return s0.label + '<br>' + fmtParam(d, s0.lo) + ' → index ' + s0.sLo.toFixed(1) + '<br>' + fmtParam(d, s0.hi) + ' → index ' + s0.sHi.toFixed(1) + '<br>your inputs → ' + base.toFixed(1); } },
          xAxis: ax({ type: 'value', axisLabel: { formatter: function (v) { return (v > 0 ? '+' : '') + v; } } }), yAxis: ax({ type: 'category', data: top.map(function (x) { return x.label; }), axisLabel: Object.assign({ fontFamily: 'IBM Plex Sans Condensed', fontSize: 11, color: '#9fb0bf' }, nar ? { width: 118, overflow: 'truncate' } : {}) }),
          series: [{ name: 'Driver lowered', type: 'bar', stack: 'x', data: top.map(function (x) { return +(x.sLo - base).toFixed(1); }), itemStyle: { color: '#9085e9' }, barWidth: 12 }, { name: 'Driver raised', type: 'bar', stack: 'y', data: top.map(function (x) { return +(x.sHi - base).toFixed(1); }), itemStyle: { color: '#c98500' }, barWidth: 12, barGap: '-100%' }] });
        const t = sens[0], u = sens[1], v = sens[2];
        $('#v-torn').innerHTML = '<p>The pilot performance index at your inputs is <b>' + base.toFixed(0) + '</b> (100 means every objective lands exactly on target; above 100 means targets are beaten).</p><p>The three drivers with the largest swing are <b>' + t.label.toLowerCase() + '</b>, <b>' + u.label.toLowerCase() + '</b> and <b>' + v.label.toLowerCase() + '</b>. These are where the coordination unit\'s effort, and the report\'s evidence, matter most.</p><p>Drivers near the bottom barely move the result, so the model is robust to uncertainty in them.</p><p style="color:var(--muted)">Method: one-at-a-time sensitivity, ' + Math.min(80, vRuns) + ' runs per point with common random numbers.</p>';
        $('#v-status').textContent = 'done · ' + (vRuns * 4).toLocaleString() + ' scenario runs + sensitivity';
      }, 30);
    }, 30);
  }

  // ---------------- method view ----------------
  function renderMethod() {
    $('#view-method').innerHTML = '<div class="vwrap"><div class="vhead"><h2>How the simulation works</h2><p>What the model does, how it maps to the proposal, and what it cannot tell you.</p></div><div class="vgrid"><div class="card c7"><div class="prose">' +
      '<h3>What this is</h3><p>A <b>stochastic, month-by-month simulation</b> of the 18-month ACEEZ pilot. It does not run the real pilot. It copies the pilot\'s logic (Sections 3, 4 and 7 of the proposal) with explicit assumptions, then shows what those assumptions imply. Randomness represents real-world uncertainty: the same inputs give slightly different results each run, and the Validation tab summarises hundreds of runs.</p>' +
      '<h3>The chain each month</h3><p><b>1. Partnership.</b> The MoU month is drawn around a mean set by partner commitment. Training and procurement cannot start before it.</p><p><b>2. Registry.</b> Residents and SMEs register at a rate set by outreach and zone radius, approaching a ceiling.</p><p><b>3. Training (Mechanism 2).</b> A cohort starts each month from the first-cohort month until the seats run out. Seats are limited by funding cover. Each cohort certifies at a rate drawn around the expected certification rate.</p><p><b>4. Jobs.</b> Each certified resident has a monthly hiring chance. It is calibrated so that the stated share is placed within six months, reduced by automation pressure and timeline slip.</p><p><b>5. Procurement (Mechanism 1).</b> From Month 6, contracts under RM500k are let at random. 40% are operational and arrive on time; 60% are linked to expansion and are pushed back by any timeline slip. A contract goes to a zone SME only if it is split into an SME-sized lot, a tender-ready SME bids, and that SME wins.</p><p><b>6. Value capture (Mechanism 3).</b> The share of airport operating spend retained locally rises from its baseline as supplier mapping and fairs mature.</p>' +
      '<h3>Gates and verdict</h3><p><b>Gate 1 (M6)</b> checks the MoU date and registry targets. <b>Gate 2 (M12)</b> checks certification and early placement. <b>Gate 3 (M18)</b> scores Objectives 1–4, weighted 20/35/30/15: 85+ with no failed gate means scale up, 60–84 means redesign, below 60 means stop.</p>' +
      '<h3>A finding about the proposal</h3><p>Objective 2 measures placement <b>within six months of certification</b>, but the first cohort only certifies around Month 6–7. By the Month 12 gate almost nobody has had six months to find a job, so a literal 50% test at M12 fails in most runs. The simulator therefore checks Gate 2 placement using completers certified at least three months earlier, against a pro-rata 30% threshold. The final report should either move the placement test to Month 15–18 or define an early-placement indicator for Gate 2.</p>' +
      '<h3>Limits</h3><p>Assumption values are plausible, not measured: the pilot has not happened. Treat outputs as <b>what-if evidence about the design</b>, not forecasts. The map uses real coastlines, roads, urban areas and runway positions, but resident homes, SME locations, buildings and flights are generated for illustration. Flights follow realistic approach and departure paths at a rate scaled to annual passengers, not live tracking data.</p>' +
      '</div></div><div class="card c5"><div class="prose"><h3>Where inputs come from</h3><p>Inputs tagged <b>REPORT</b> are taken from the proposal: 10 km zone, 300 residents and 100 SMEs by M6, 200 trainees, 70% certification, 50% placement, 10% SME share, RM500k lot ceiling, 8–12 week courses, joint bidding.</p><p>Inputs tagged <b>ASSUMED</b> are modelling choices to replace with evidence where possible: win rates, the qualifying contract pool, funding cover, wages and retention.</p><h3>Using another site</h3><p>For any airport other than Penang, the inputs that scale with size (seats, registry targets, contract pool) are multiplied by (site passengers ÷ Penang passengers)<sup>0.6</sup>. Rates and percentages stay the same. Pick any place on the map to test a port, rail depot or industrial park.</p><h3>Data credits</h3><p>Airports and runways: OurAirports (public domain). Coastlines, roads, urban areas and places: Natural Earth (public domain). 2025 passenger figures: Malaysia Airports releases (KLIA 63.3m; others approximated from monthly traffic). Investment, labour and policy figures: MAHB (2026), The Star (2026), DOSM (2025a, 2025b), OECD (2024), Appold (2015, 2020), ACI-NA (2020), as cited in the proposal.</p><h3>Model version</h3><p class="num">ACEEZ-SIM 1.0 · 18 monthly steps · ' + S.PARAMS.length + ' inputs</p></div></div></div></div>';
  }

  // ---------------- view switching ----------------
  function setView(v) {
    st.view = v;
    $$('.tabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.view === v)); });
    $('#view-validation').classList.toggle('on', v === 'validation');
    $('#view-method').classList.toggle('on', v === 'method');
    if (v === 'validation') renderValidation(); else disposeV();
    if (v === 'method') renderMethod();
    try { history.replaceState(null, '', v === 'live' ? location.pathname + location.search : '#' + v); } catch (e) { /* sandboxed */ }
  }
  function setPlayBtn() { const b = $('#btn-play'); b.textContent = st.playing ? '❚❚ PAUSE' : '▶ PLAY'; b.classList.toggle('on', st.playing); b.setAttribute('aria-label', st.playing ? 'Pause' : 'Play'); }

  // ---------------- main loop ----------------
  function frame(now) {
    const dt = st.lastT ? Math.min(0.1, (now - st.lastT) / 1000) : 0; st.lastT = now;
    st.disp += dt * DISP_RATE;
    if (st.playing && !st.intro && st.clock < H) {
      const prev = st.clock; st.clock = Math.min(H, st.clock + dt / st.secPerMonth);
      processEvents(prev, st.clock);
      if (st.clock >= H) { st.playing = false; setPlayBtn(); logSys('PILOT COMPLETE · ' + st.run.verdict + ' · score ' + st.run.score + ' · press ⏮ to replay or change an input'); }
    }
    if (st.orbit && !st.intro && !st.vs.transitionDuration) { st.vs = Object.assign({}, st.vs, { bearing: (st.vs.bearing + dt * 4) % 360 }); }
    updateFlights();
    deckgl.setProps({ layers: layers(), viewState: st.vs });
    renderClock(); renderFeed(); renderPanels(false);
    requestAnimationFrame(frame);
  }

  // ---------------- boot ----------------
  async function boot() {
    const res = await Promise.all([getJSON('airports.json'), getJSON('tiles/index.json'), getJSON('land_world.json')]);
    st.airports = res[0]; st.tileIndex = new Set(res[1]);
    st.world = []; res[2].features.forEach(function (f) { const g = f.geometry; if (!g) return; (g.type === 'Polygon' ? [g.coordinates] : g.coordinates).forEach(function (p) { st.world.push(p); }); });
    st.vs = { longitude: 107.6, latitude: 4.0, zoom: 4.7, pitch: 20, bearing: 0, maxPitch: 75 };
    deckgl = new D.Deck({
      parent: $('#deck'), viewState: st.vs, controller: { dragRotate: true, touchRotate: true, inertia: 250 },
      onViewStateChange: function (e) { st.vs = e.viewState; if (e.interactionState && (e.interactionState.isDragging || e.interactionState.isZooming)) st.vs = Object.assign({}, st.vs, { transitionDuration: 0 }); return st.vs; },
      onTransitionEnd: function () { st.vs = Object.assign({}, st.vs, { transitionDuration: 0, transitionInterpolator: null }); },
      getTooltip: tooltip, effects: [lighting], useDevicePixels: Math.min(window.devicePixelRatio || 1, isMobile() ? 1.5 : 2),

      getCursor: function (s) { return st.pickMode ? 'crosshair' : s.isDragging ? 'grabbing' : s.isHovering ? 'pointer' : 'grab'; },
    });
    let downAt = null;
    $('#deck').addEventListener('pointerdown', function (e) { downAt = [e.clientX, e.clientY]; });
    $('#deck').addEventListener('pointerup', function (e) {
      if (!st.pickMode || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
      const r = $('#deck').getBoundingClientRect();
      const vp = deckgl.getViewports()[0]; if (!vp) return;
      const c = vp.unproject([e.clientX - r.left, e.clientY - r.top]);
      st.pickMode = false;
      setSite({ code: 'SITE', name: 'Custom site ' + c[1].toFixed(3) + '°, ' + c[0].toFixed(3) + '°', lat: c[1], lon: c[0], paxM: 0, runways: [], isPenang: false, custom: true });
    }, true);
    const setHdr = function () { document.documentElement.style.setProperty('--hdr', $('#top').offsetHeight + 'px'); };
    setHdr(); if (window.ResizeObserver) new ResizeObserver(setHdr).observe($('#top')); window.addEventListener('resize', setHdr);
    $$('#mtabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        const inputs = b.dataset.m === 'in';
        document.body.classList.toggle('m-inputs', inputs);
        $$('#mtabs button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        if (!inputs) setTimeout(function () { Object.keys(charts).forEach(function (k) { charts[k] && charts[k].resize(); }); renderPanels(true); }, 0);
        if (window.scrollY > 0) window.scrollTo({ top: Math.min(window.scrollY, $('#mapwrap').offsetTop), behavior: 'auto' });
      });
    });
    initCharts(); buildControls();
    const pen = st.airports.find(function (a) { return a[1] === 'PEN'; });
    await selectAirport(pen, { noFly: true });
    $('#loading').remove();
    // UI wiring
    $('#sitebtn').addEventListener('click', function (e) { e.stopPropagation(); $('#picker').classList.contains('open') ? closePicker() : openPicker(); });
    $('#psearch').addEventListener('input', function (e) { renderPicker(e.target.value); });
    $('#psearch').addEventListener('keydown', function (e) { if (e.key === 'Escape') closePicker(); if (e.key === 'Enter') { const b = $('#plist .pi'); if (b) b.click(); } });
    document.addEventListener('click', function (e) { if (!$('#picker').contains(e.target) && e.target !== $('#sitebtn')) closePicker(); });
    $('#btn-custom').addEventListener('click', function () { closePicker(); setView('live'); st.pickMode = true; logSys('PICK MODE · click anywhere on the map to place a custom zone'); flyTo({ zoom: Math.min(st.vs.zoom, 8), pitch: 30 }, 1500); });
    $$('.tabs button').forEach(function (b) { b.addEventListener('click', function () { setView(b.dataset.view); }); });
    $('#btn-play').addEventListener('click', function () { if (st.clock >= H) { st.clock = 0; rebuildFeed(); } st.playing = !st.playing; setPlayBtn(); });
    $('#btn-restart').addEventListener('click', function () { st.clock = 0; rebuildFeed(); renderPanels(true); st.playing = true; setPlayBtn(); });
    $('#speed').addEventListener('change', function (e) { st.secPerMonth = +e.target.value; });
    $('#btn-intro').addEventListener('click', function () { setView('live'); showIntro(0); });
    $('#intro-skip').addEventListener('click', endIntro);
    $('#btn-reroll').addEventListener('click', function () { st.seed = 1 + Math.floor(Math.random() * 99999); syncControls(); rerun('NEW RANDOM RUN · seed ' + st.seed + ' · outlook ' + st.run.verdict); if (st.view === 'validation') renderValidation(); });
    $('#btn-resetall').addEventListener('click', function () { applyPreset('baseline'); });
    $$('.presets button').forEach(function (b) { b.addEventListener('click', function () { applyPreset(b.dataset.preset); }); });
    $$('.layers button').forEach(function (b) { b.addEventListener('click', function () { const k = b.dataset.layer; st.layers[k] = !st.layers[k]; b.setAttribute('aria-pressed', String(st.layers[k])); }); });
    $('#btn-orbit').addEventListener('click', function (e) { st.orbit = !st.orbit; e.currentTarget.classList.toggle('on', st.orbit); });
    $('#btn-recenter').addEventListener('click', function () { flyTo({ longitude: st.site.lon, latitude: st.site.lat, zoom: zoomFor(st.P.radiusKm), pitch: 58, bearing: -24 }, 1500); });
    const tl = $('#tl');
    for (let m = 1; m <= H; m += (m === 1 ? 2 : 3)) { const e = document.createElement('span'); e.className = 'mk'; e.style.left = ((m - 0.5) / H * 100) + '%'; e.textContent = 'M' + m; tl.appendChild(e); }
    let dragging = false;
    const scrubTo = function (x) { const r = tl.getBoundingClientRect(); st.clock = clamp((x - r.left) / r.width, 0, 1) * H; rebuildFeed(); renderPanels(true); };
    tl.addEventListener('pointerdown', function (e) { dragging = true; tl.setPointerCapture(e.pointerId); scrubTo(e.clientX); });
    tl.addEventListener('pointermove', function (e) { if (dragging) scrubTo(e.clientX); });
    tl.addEventListener('pointerup', function () { dragging = false; });
    document.addEventListener('keydown', function (e) {
      if (st.intro && (e.key === 'ArrowRight' || e.key === 'Enter') && document.activeElement.tagName !== 'BUTTON') { $('#i-next').click(); }
      else if (st.intro && e.key === 'ArrowLeft') { const b = $('#i-back'); if (b) b.click(); }
      else if (e.key === ' ' && !st.intro && e.target === document.body) { e.preventDefault(); $('#btn-play').click(); }
    });
    const hv = location.hash.replace('#', '');
    if (hv === 'validation' || hv === 'method') setView(hv);
    let seen = false; try { seen = localStorage.getItem('aceez-intro-seen') === '1'; } catch (e) { /* storage unavailable */ }
    if (!seen && st.view === 'live') showIntro(0); else flyTo({ longitude: st.site.lon, latitude: st.site.lat, zoom: zoomFor(st.P.radiusKm), pitch: 58, bearing: -24 }, 2500);
    window.__aceez = st;
    requestAnimationFrame(frame);
  }
  boot().catch(function (e) { const l = $('#loading'); if (l) l.textContent = 'COULD NOT LOAD: ' + e.message; console.error(e); });
})();
