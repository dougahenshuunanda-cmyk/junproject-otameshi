{
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const stage = $('stage'); let film = $('film'); const still = $('still'), pen = still.getContext('2d', { willReadFrequently: true });
$('year').textContent = new Date().getFullYear();

/* ---- 止まる場所（飛ぶ動画の中の秒）。元の動画と同じ速さで飛ぶ。ここを直せば速さが変わる ---- */
const STOP = INDEX.stop.map(i => INDEX.clk[i]), UP = .45, DOWN = .9, CUT = 5.86667; // CUT：ここから8.82秒までは、もらった動画をそのままの速さで流す　UP：動き出しの秒数　DOWN：止まる時の秒数

/* ---- 動画の絵の番号と、もとのコマ。文字の場面は、間の絵を足して細かくしてある ---- */
const TIME = INDEX.time, CLK = INDEX.clk;
const numOf = t => { let a = 0, b = CLK.length - 1; while (a < b) { const m = (a + b + 1) >> 1; CLK[m] <= t + 1e-6 ? a = m : b = m - 1; } return a < CLK.length - 1 && CLK[a + 1] - t < t - CLK[a] ? a + 1 : a; };

/* ---- 映像の中の文字：[面, 置く四角(基準のコマ), 紙の大きさ, 見える間] n はたて長の画面 ---- */
const L = TRACK.label, box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const ITEM = {
  idea: { p: 'sky', w: [box(28, 34, 420, 112), 420, 112], n: [box(243, 24, 156, 112), 156, 112], t: [29, 33.5, 37.2, 40] },
  biz: { p: 'road', f: 117, w: [[[229, 206], [277, 206], [319, 320], [209, 320]], 112, 108], t: [112.9, 114.7, 115.8, 117.4] },
  car: { p: 'front', f: 227, w: [[[126, 273], [514, 273], [556, 325], [84, 325]], 290, 46], n: [[[232, 269], [366, 269], [376, 323], [222, 323]], 150, 66], t: [225.2, 226.6, 242, 245] },
  car2: { p: 'over', f: 343, w: [[[95, 222], [285, 222], [275, 320], [30, 320]], 156, 74], n: [[[288.2, 182], [394.6, 182], [435, 344], [271, 344]], 164, 185], t: [338.5, 342, 344, 347.5] },
  cut: { p: 'red', f: 456, w: [[[62, 202], [285, 244], [282, 326], [34, 296]], 206, 92], n: [[[122, 215], [262, 242], [262, 325], [110, 306]], 136, 72], t: [451, 455, 457, 460.5] },
  sew: { p: 'wall', w: [[[60, 54], [412, 63], [412, 143], [60, 143]], 352, 86], n: [[[164, 56], [316, 56], [316, 142], [164, 142]], 152, 86], nf: 513, t: [508.5, 512, 514, 517] },
  sew2: { p: 'blue', f: 543, w: [[[85, 262], [525, 262], [562, 318], [52, 318]], 384, 38], n: [[[228, 256], [360, 256], [371, 322], [219, 322]], 164, 58], t: [538.5, 542, 544, 548] },
  imp: { p: 'yard', f: 627, w: [[[240, 262], [500, 262], [522, 320], [214, 320]], 290, 52], n: [[[264, 256], [390, 256], [401, 326], [253, 326]], 152, 76], t: [621.5, 626, 628, 632] },
  hull: { p: 'ship', w: [box(150, 206, 286, 56), 286, 56], n: [box(250, 204, 156, 64), 156, 64], t: [707, 710, 714, 718] },
};
[0, 1, 2, 3, 4, 5, 6].forEach(i => { const q = L[i], d = a => Math.hypot(a[1][0] - a[0][0], a[1][1] - a[0][1]); ITEM['g' + i] = { p: 'ship', w: [q.w, d(q.w), 25], n: [q.n, d(q.n), 25], t: [707.5 + i * .5, 709.5 + i * .5, 714, 718] }; });

const mul = (h, x, y) => { const w = h[6] * x + h[7] * y + 1; return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w, w]; };
// 逆向きの計算（止まる場面で決めた四角を、基準のコマに戻す）
const back = ([a, b, c, d, e, f, g, h]) => { const m = [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]; return m.map(v => v / m[8]); };
// w×h の紙を、4つの角に合わせてゆがめる
const fit = (w, h, [a, b, c, d]) => {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0], dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1];
  const k = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / k, H = (dx1 * sy - sx * dy1) / k;
  return `matrix3d(${[(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + H * d[0]) / h, (d[1] - a[1] + H * d[1]) / h, 0, H / h, 0, 0, 1, 0, a[0], a[1], 0, 1].map(v => +v.toFixed(7)).join()})`;
};

/* ---- 画面の大きさ ---- */
let vw = 1, vh = 1, unit = 1, narrow = false, tall = false, scale = 1;
const list = Object.entries(ITEM).map(([id, o]) => ({ id, el: $(id), on: false, ...o }));
const resize = () => {
  vw = stage.clientWidth; vh = stage.clientHeight; tall = vw / vh < .751; narrow = vw / vh < 1.55; // tall：縦長の動画　narrow：縦長用の文字の置き方
  stage.classList.toggle('narrow', narrow);
  scale = Math.max(vw / (tall ? 270 : 640), vh / 360);
  const r = Math.min(devicePixelRatio || 1, 2, Math.max(1, 1800 / vh));
  for (const c of [film, still]) { c.width = Math.round(vw * r); c.height = Math.round(vh * r); }
  const half = vw / scale / 2, side = Math.max(0, clamp(TRACK.left[36] + 135, half, 640 - half) - half);
  LIFT[4][1] = LIFT[5][1] = clamp((325 * scale - vh + 82) / Math.max(1, 360 * scale - vh), .2, 1); // 3番の文字が、下の再生バーのすぐ上に来る高さ
  for (const it of list) {
    const [q, w, h] = narrow && it.n || it.w, P = TRACK.plane[it.p], hold = narrow && it.nf || it.f, B = hold && back(P.H[hold - P.a]);
    it.quad = B ? q.map(([x, y]) => mul(B, x, y).slice(0, 2)) : it.p === 'sky' && !narrow ? q.map(([x, y]) => [x + side, y]) : q;
    const on = Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]) * scale, k = clamp(on / w * 1.1, 1, 9); it.sz = [w * k, h * k]; it.on = false;
    it.el.style.cssText = `width:${w * k}px;height:${h * k}px;font-size:${k}px`;
  }
  choose(); shown = -2; seen = -1; draw(); // seen：下の帯の形も、今いる所に合わせて戻す
};

/* ---- 映像の出し方 ---- */
let shown = -2, want = 0, aim = 0, dir = 1, pace = 0, reel = null, quick = null; // want：今見せたい絵　aim：先に用意しておく絵
// 横長で背の低い画面では、文字のある方（上か下）を見せる
const LIFT = [[0, 0], [50, 0], [100, 1], [130, 1], [215, 1], [236, 1], [280, 0], [303, 0], [330, 1], [470, 1], [500, 0], [521, 0], [534, 1], [640, 1], [695, 0], [722, 0], [745, .5], [768, .5]];
const lift = f => { let i = 1; while (LIFT[i][0] < f) i++; const [a, p] = LIFT[i - 1], [b, q] = LIFT[i]; return p + (q - p) * (f - a) / (b - a); };
const view = n => { // 映像の座標から画面の座標へ
  const wide = vw / scale, c = (narrow ? INDEX.near : INDEX.left)[n] / 3 * 2 + 135;
  return { ox: (tall ? c : clamp(c, wide / 2, 640 - wide / 2)) * scale - vw / 2, oy: lift(TIME[n]) * (360 * scale - vh) };
};
const letters = (n, v) => {
  const t = TIME[n], i = Math.floor(t), u = t - i;
  for (const it of list) {
    const [a, b, c, d] = it.t, P = TRACK.plane[it.p], H = P.H[i - P.a], G = u ? P.H[i + 1 - P.a] : H;
    let op = H && G ? Math.min(clamp((t - a) / (b - a), 0, 1), clamp((d - t) / (d - c), 0, 1)) : 0;
    if (op > 0) {
      const q = it.quad.map(([x, y]) => { const p = mul(H, x, y); if (!u) return p; const r = mul(G, x, y); return [p[0] + (r[0] - p[0]) * u, p[1] + (r[1] - p[1]) * u, Math.min(p[2], r[2])]; });
      if (q.some(p => p[2] < .05)) op = 0; else it.el.style.transform = fit(it.sz[0], it.sz[1], q.map(p => [p[0] * scale - v.ox, p[1] * scale - v.oy]));
    }
    if (op > 0 || it.on) { it.on = op > 0; it.el.style.visibility = it.on ? 'visible' : 'hidden'; it.el.style.opacity = op; }
  }
};
// まだ届いていない所は、36枚ごとの絵を出しておく
const pics = []; let picNo = -1;
const picture = k => pics[k] ||= Object.assign(new Image(), { onload: () => { shown = -2; }, src: `media/s/${String(k).padStart(2, '0')}.webp?20261227c` });
const far = (a, b) => a < 0 ? 99 : Math.abs(b - TIME[want]);
const draw = () => {
  const n = reel ? reel.near(want) : -1, k3 = quick ? quick.near() : -1, e = far(n, TIME[n]), e3 = far(k3, QT[k3]);
  if (n >= 0 && (e < .7 || e <= e3)) { // 本命の細かい絵
    if (n === shown) return;
    const v = view(n); reel.show(n, v); if (picNo !== -2) { film.style.visibility = 'visible'; picNo = -2; } shown = n; return letters(n, v);
  }
  if (e3 < 20 && reel?.paint) { // 速く動いている間は、軽い映像
    if (shown === -1000 - k3) return;
    const m = numOf(QT[k3]), v = view(m); reel.paint(quick.get(k3), v); if (picNo !== -2) { film.style.visibility = 'visible'; picNo = -2; } shown = -1000 - k3; return letters(m, v);
  }
  const k = Math.min(Math.floor((CLK.length - 1) / 36), Math.round(want / 36)), im = picture(k); if (!im.complete || !im.naturalWidth || shown === -10 - k) return;
  const m = k * 36, v = view(m), r = still.width / vw;
  pen.drawImage(im, -v.ox * r, -v.oy * r, 640 * scale * r, 360 * scale * r); film.style.visibility = 'hidden'; picNo = k; shown = -10 - k; letters(m, v);
};

/* ---- 絵を1枚ずつ取り出す（動画の早送りを使わないので、行きも戻りも引っかからない） ---- */
const PARTS = {}; window.PART = (name, b) => PARTS[name]?.(b);
const bytesOf = b => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b); const t = atob(b), u = new Uint8Array(t.length); for (let j = 0; j < t.length; j++) u[j] = t.charCodeAt(j); return u; };
const load = async (meta, put) => { // 届いた分から put に渡す。put が false を返したらやめる
  if (location.protocol.startsWith('http')) { const rd = (await fetch(meta.file)).body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) return; if (await put(value) === false) return rd.cancel(); } }
  for (let i = 0; i < meta.parts; i++) { // パソコンの中のファイルを直接ひらいた時
    const name = meta.local + i, el = document.createElement('script'), b = await new Promise((ok, ng) => { PARTS[name] = ok; el.onerror = ng; el.src = name + '.js'; document.head.append(el); });
    el.remove(); if (await put(bytesOf(b)) === false) return; await new Promise(r => setTimeout(r));
  }
};
const offsets = meta => { const at = [meta.start]; for (const x of meta.bytes) at.push(at.at(-1) + x); return at; };
/* 速く動く時だけ使う軽い映像：3コマに1枚（文字の場面は全部のコマ）。1枚ずつ独立しているので、どこへ飛んでもすぐ出せる */
const QT = INDEX.quick?.at || [];
const makeQuick = (meta, config) => {
  const at = offsets(meta), N = meta.bytes.length, data = kept[meta.file] || new Uint8Array(at[N]), have = new Map(), wait = new Set(); let got = kept[meta.file] ? at[N] : 0, dead = false;
  const off = e => { if (dead) return; console.warn('軽い映像を使わずに続けます', e); api.stop(); };
  const dec = new VideoDecoder({ error: off, output: f => {
    const n = Math.round(f.timestamp / 1000); wait.delete(n); if (dead) return f.close(); have.get(n)?.close(); have.set(n, f);
    if (have.size > 6) { const [k] = [...have.keys()].sort((a, b) => far(b, QT[b]) - far(a, QT[a])); have.get(k).close(); have.delete(k); }
  } });
  dec.configure({ ...config, optimizeForLatency: true });
  const api = {
    ask(t) { let n = 0, z = N - 1; while (n < z) { const m = (n + z) >> 1; QT[m] < t ? n = m + 1 : z = m; } if (n && t - QT[n - 1] < QT[n] - t) n--; if (dead || have.has(n) || wait.has(n) || wait.size > 2 || at[n + 1] > got) return; wait.add(n); try { dec.decode(new EncodedVideoChunk({ type: 'key', timestamp: n * 1000, data: data.subarray(at[n], at[n + 1]) })); } catch (e) { off(e); } },
    near() { let b = -1, d = 99; for (const k of have.keys()) { const x = far(k, QT[k]); if (x < d) { d = x; b = k; } } return b; }, get: n => have.get(n),
    stop() { dead = true; try { dec.close(); } catch {} for (const f of have.values()) f.close(); have.clear(); if (quick === api) quick = null; },
  };
  api.ready = got ? Promise.resolve() : load(meta, b => { if (dead) return false; data.set(b.subarray(0, Math.max(0, data.length - got)), got); got += b.length; if (got >= data.length) { kept[meta.file] = data; return false; } }).catch(off);
  return api;
};
const GOP = INDEX.gop, AHEAD = 6, RATE = 5; // AHEAD：今のまとまり(12枚)の残りがこの枚数を切ったら、2つ先まで用意する　RATE：1画面ごとに取り出す枚数
// 新しい画面に取りかえる。kept：一度届いた動画は取っておく
const fresh = () => { const c = film.cloneNode(); c.style.visibility = 'hidden'; film.replaceWith(c); film = c; picNo = -1; shown = -2; }, kept = {}; let again = 0;
const makeReel = (kind, meta, config) => {
  fresh();
  // 写すのは、ふつうの2Dの画面。WebGL は、古い画面用ドライバのパソコンで描画部品ごと固まる事があった（2026-12-25）
  const g2 = film.getContext('2d', { alpha: false }); g2.imageSmoothingQuality = 'high';
  const N = TIME.length, at = offsets(meta);
  const data = kept[meta.file] || new Uint8Array(at[N]), have = new Map(); let got = kept[meta.file] ? at[N] : 0, dead = false;
  const lost = e => { if (dead) return; api.stop(); console.warn('映像を立て直します', e); if (kind !== kindNow) return; if (again++ < 3) { kindNow = ''; setTimeout(choose, 300 * again); } else plainReel(kind); };
  const dec = new VideoDecoder({ error: lost, output: f => {
    const n = Math.round(f.timestamp / 1000); if (dead || have.has(n) || !(near(n) || n % GOP === 0 && Math.abs(n - aim) < (free ? 3 * GOP : GOP) && !have.has(aim))) return f.close();
    have.set(n, null); // 写している途中
    createImageBitmap(f).then(b => { f.close(); if (dead || !have.has(n)) return b.close(); have.set(n, b); }, e => { f.close(); have.delete(n); if (!dead) lost(e); });
  } });
  dec.configure(config); // 12枚ずつまとめて取り出す。optimizeForLatency を付けると1枚12.5ms、付けないと5.5ms（2026-12-25 に測った）
  // これから見せる絵だけを写す。12枚のまとまりごとに決める（1枚ずつ決めると、戻る時に同じまとまりを何度も取り出し直して追いつかなくなる）
  const near = n => { if (!move) return Math.abs(n - aim) <= GOP; const d = (n - aim) * dir; if (d < 0) return d >= -2; const left = dir > 0 ? GOP - 1 - aim % GOP : aim % GOP; return (Math.floor(n / GOP) - Math.floor(aim / GOP)) * dir <= (left < AHEAD ? 2 : 1); };
  const groups = Math.ceil(N / GOP), edge1 = g => Math.min(N, g * GOP + GOP);
  const full = g => { for (let i = g * GOP; i < edge1(g); i++) if (near(i) && (!move || (i - aim) * dir >= 0) && !have.has(i)) return false; return true; };
  // 今いる所と、進む先を用意しておく。1画面ごとに少しずつ取り出して、引っかかりを出さない
  let job = null, wait = false;
  const pump = () => {
    if (dead || wait) return;
    try {
      if (free && Math.abs(hand - pos) > (tall ? .14 : .06)) {
        const k = clamp(Math.round((aim + dir * 3) / GOP), 0, groups - 1) * GOP; job = null; if (have.has(k) || at[k + 1] > got) return;
        for (const [n, t] of have) if (!near(n) && !(n % GOP === 0 && Math.abs(n - aim) <= 3 * GOP) && n !== shown) { have.delete(n); t?.close(); }
        wait = true; dec.decode(new EncodedVideoChunk({ type: 'key', timestamp: k * 1000, data: data.subarray(at[k], at[k + 1]) }));
        return void dec.flush().then(() => { wait = false; pump(); }, e => { if (!dead) lost(e); });
      }
      const g = Math.floor(aim / GOP), hurry = !have.has(aim); // 写している途中の絵は、もう届く物として数える（「無い」と数えると、同じ仕事のやり直しが続いて追いつかなくなる）
      if (job && (hurry ? job.g !== g : move && (job.g - g) * dir < 0 || Math.abs(job.g - g) > 2)) job = null; // もういらない所はやめる
      if (!job) {
        const todo = (move ? [g, g + dir, g + 2 * dir] : [g, g + dir, g - dir]).find(x => x >= 0 && x < groups && at[edge1(x)] <= got && !full(x)); if (todo === undefined) return;
        for (const [n, t] of have) if (!near(n) && n !== shown) { have.delete(n); t?.close(); }
        job = { g: todo, i: todo * GOP, end: edge1(todo) };
      }
      for (let k = hurry ? Math.max(RATE, aim - job.i + 1) : RATE; k > 0 && job.i < job.end && dec.decodeQueueSize < (hurry ? GOP : 8); k--, job.i++) dec.decode(new EncodedVideoChunk({ type: job.i % GOP ? 'delta' : 'key', timestamp: job.i * 1000, data: data.subarray(at[job.i], at[job.i + 1]) }));
      if (job.i >= job.end) { wait = true; dec.flush().then(() => { wait = false; job = null; pump(); }, e => { if (!dead) lost(e); }); }
    } catch (e) { if (!dead) lost(e); }
  };
  const api = {
    kind, pump, stop() { dead = true; try { dec.close(); } catch {} for (const t of have.values()) t?.close(); have.clear(); if (reel === api) reel = null; },
    near(n) { if (have.get(n)) return n; let b = -1, d = 40; for (const [k, t] of have) if (t && Math.abs(k - n) < d) { d = Math.abs(k - n); b = k; } return b >= 0 && at[n + 1] > got && d > 12 ? -1 : b; },
    show(n, v) { api.paint(have.get(n), v); },
    paint(im, v) { const r = film.width / vw, w = (tall ? 270 : 640) * scale; g2.drawImage(im, (tall ? (vw - w) / 2 : -v.ox) * r, -v.oy * r, w * r, 360 * scale * r); },
    info: () => ({ got: got / at[N], have: have.size }),
  };
  film.addEventListener('contextrestored', () => { g2.imageSmoothingQuality = 'high'; shown = -2; });
  // 初めの少しを受け取ったら、先に軽い映像を全部受け取る。どこへ動かしてもすぐ絵が出るように
  if (got) pump(); else load(meta, async b => {
    if (dead) return false; data.set(b.subarray(0, Math.max(0, data.length - got)), got); got += b.length; pump();
    if (got >= data.length) { kept[meta.file] = data; return false; } if (got > 1.5e6) await quick?.ready;
  }).catch(lost);
  return api;
};
let live = null;
const makeLive = (meta, config) => {
  const at = offsets(meta), size = at.at(-1), data = kept[meta.file] || new Uint8Array(size), NUM = INDEX.live.num, from = NUM.map((_, k) => NUM.slice(0, k).reduce((a, b) => a + b, 0)), box = new Map(); let got = kept[meta.file] ? size : 0, dead = false, k = -1, fed = 0, out = 0, now = 0, dec = null;
  const off = e => { if (dead) return; console.warn('止まっている間の動きを使わずに続けます', e); api.end(); };
  const clear = () => { for (const f of box.values()) f.close(); box.clear(); };
  const api = {
    can: i => !dead && NUM[i] > 0 && at[from[i] + NUM[i]] <= got,
    start(i) { try { clear(); if (!dec) dec = new VideoDecoder({ error: off, output: f => { const n = Math.round(f.timestamp / 1000); if (dead || k < 0 || n < now) return f.close(); out = n + 1; box.set(n, f); } }); else dec.reset(); dec.configure(config); k = i; fed = out = now = 0; api.feed(); } catch (e) { off(e); } },
    feed() { if (dead || k < 0) return; try { while (fed < now + 8 && fed - out < 16) { const i = fed % NUM[k], n = from[k] + i; dec.decode(new EncodedVideoChunk({ type: i ? 'delta' : 'key', timestamp: fed++ * 1000, data: data.subarray(at[n], at[n + 1]) })); } if (fed - out >= 16 || out < now) dec.decodeQueueSize || api.push(); } catch (e) { off(e); } },
    push() { if (fed < now + 24) { const i = fed % NUM[k], n = from[k] + i; dec.decode(new EncodedVideoChunk({ type: i ? 'delta' : 'key', timestamp: fed++ * 1000, data: data.subarray(at[n], at[n + 1]) })); } }, // 取り出しの部品が何枚かため込む機械では、もう少し先まで渡す
    has: n => box.has(n), top: () => out - 1,
    take(n) { now = Math.max(now, n); const f = box.get(n); if (f) box.delete(n); for (const [m, x] of box) if (m < n) { x.close(); box.delete(m); } return f; }, // もう出した絵の時は、何も返さない
    stop() { k = -1; clear(); try { dec?.reset(); } catch (e) { off(e); } },
    end() { dead = true; k = -1; clear(); try { dec?.close(); } catch {} if (live === api) live = null; },
    info: () => ({ got: got / size, k, fed, out, hold: box.size }),
  };
  if (!got) (async () => { while (!dead && (reel?.info().got ?? 1) < 1) await new Promise(r => setTimeout(r, 250)); // 進む時の映像が全部届いてから
    if (!dead) await load(meta, b => { if (dead) return false; data.set(b.subarray(0, Math.max(0, size - got)), got); got += b.length; if (got >= size) { kept[meta.file] = data; return false; } }); })().catch(off);
  return api;
};
// 上の方法が使えない古いブラウザ：ふつうの動画として出す
const plainReel = kind => {
  if (reel?.kind === kind) return; fresh();
  const g = film.getContext('2d', { alpha: false }), v = $('reel'); let ready = false, busy = false, now = -1;
  const next = () => { if (!ready || busy || now === want || reel !== api) return; busy = true; const n = want, done = () => { v.removeEventListener('seeked', done); clearTimeout(late); busy = false; now = n; shown = -2; }, late = setTimeout(done, 700); v.addEventListener('seeked', done); v.currentTime = (n + .5) / 24; };
  const api = reel = { kind, pump: next, stop() { ready = false; if (reel === api) reel = null; }, near: () => now, info: () => ({ plain: true, ready }),
    show(n, p) { const r = film.width / vw, w = (tall ? 270 : 640) * scale; g.drawImage(v, (tall ? (vw - w) / 2 : -p.ox) * r, -p.oy * r, w * r, 360 * scale * r); } };
  v.onloadeddata = () => { ready = true; next(); }; v.src = INDEX[kind].h264.file; v.load();
  addEventListener('touchstart', () => v.play().then(() => v.pause(), () => {}), { once: true, passive: true });
};
let kindNow = '';
// パソコンでは、画面用の部品ではなくCPUに絵を取り出させる。部品に頼むと、古いIntelのドライバが5秒固まった（場面を続けて飛ぶ試験で4回中4回。CPUなら0回）
const choose = async () => {
  const kind = tall ? 'tall' : 'wide'; if (kind === kindNow) return; kindNow = kind; reel?.stop(); quick?.stop(); live?.end();
  const touch = matchMedia('(pointer:coarse)').matches && !/^Win/.test(navigator.platform), tries = [...touch ? [['av1', 'prefer-hardware'], ['h264', 'prefer-hardware']] : [['av1', 'prefer-software'], ['h264', 'prefer-software']], ['av1'], ['h264']];
  const pick = async (set, make) => {
    for (const [c, hardwareAcceleration] of tries) try {
      const m = set?.[c]; if (!m || !location.protocol.startsWith('http') && !m.parts) continue;
      const cfg = { codec: m.codec, codedWidth: m.size[0], codedHeight: m.size[1], ...hardwareAcceleration && { hardwareAcceleration }, ...m.desc && { description: bytesOf(m.desc) } };
      if (!(await VideoDecoder.isConfigSupported(cfg)).supported) continue; if (kind !== kindNow) return true;
      make(m, cfg); return true;
    } catch (e) { console.warn(c, e); }
  };
  if ('VideoDecoder' in window) { await pick(INDEX.quick?.[kind], (m, cfg) => { quick = makeQuick(m, cfg); }); if (kind !== kindNow || await pick(INDEX[kind], (m, cfg) => { reel = makeReel(kind, m, cfg); })) return void await pick(INDEX.live?.[kind], (m, cfg) => { live = makeLive(m, cfg); }); }
  if (kind === kindNow) plainReel(kind);
};

/* ---- 1回のスライドで、次の場面まで進んで止まる。最後の場面の次は、下のページ（会社概要・お問い合わせ）へ ---- */
const tabs = [...$('tabs').children], quiet = matchMedia('(prefers-reduced-motion: reduce)').matches, hint = $('hint');
const END = STOP.length - 1, SKY = 1, BIZ = 2, CAR = 3; let pos = 0, speed = 0, at = -1, move = null, next = 0, rest = 0, last = 0, begun = 0, seen = -1, talk = 0;
// 進み方：すっと動き出し、元の動画と同じ速さで飛び、長めにゆっくり止まる
const YOMU = 2.5; // YOMU：3番に着いた所（CUT）で、道路の「新車中古車販売」を読めるように止まる秒数。その後、もらった動画が始まる
// SKY：青空の企業理念　BIZ：事業内容　CAR：新車中古車販売（場面の番号。0 はトップページ）
// トップから青空（1.50秒）までの時間の配り方 [動画の秒, かける秒]：0〜.45 は町が止まっている間（写真から映像へかわる）、.45〜1.1 は空を見上げる間。1.50秒から後ろは元の速さ。ここを直したら moji/hajime.py もやり直す。E：動画の秒→かける秒　T：その逆
const KNOT = [[0, 0], [.45, .7], [1.1, 1.5], [1.5, 2]], bend = (v, x, y) => { let i = 1; while (i < KNOT.length && KNOT[i][x] < v) i++; const a = KNOT[i - 1], b = KNOT[i]; return b ? a[y] + (v - a[x]) * (b[y] - a[y]) / (b[x] - a[x]) : v - a[x] + a[y]; };
const E = t => bend(t, 0, 1), T = e => bend(e, 1, 0), HOME = .55; // HOME：トップの写真が、映像にかわり終わる秒
const soft = x => x * x * x - x * x * x * x / 2;
const way = (from, to, sec) => { // 近い時は、動き出しと止まる時間もちぢめる
  const a = E(from), b = E(to), len = Math.abs(b - a), U = to > from && Math.abs(from - CUT) < 1e-3 ? .35 : UP, D = DOWN, MID = (U + D) / 2; // もらった動画（5.87〜8.82秒）は、元の速さのまま流して、止まらずに次へ続ける
  const r = MID ? Math.sqrt(Math.min(1, len / MID)) : 1, up = U * r, dn = D * r; sec ||= r < 1 ? up + dn : len + MID;
  const all = sec - (up + dn) / 2; return { sec, at: t => t >= sec ? to : T(a + (b - a) * (t < up ? up * soft(t / up) : t < sec - dn ? t - up / 2 : all - dn * soft((sec - t) / dn)) / all) };
};

const say = (text, ms, plain) => { clearTimeout(talk); hint.textContent = text; hint.classList.toggle('say', !!plain); hint.classList.remove('off'); if (ms) talk = setTimeout(() => hint.classList.add('off'), ms); };
// 3番に着いた所で、道路の文字を読む間だけ止まる。その間のスライドは、すぐ次へ進める（戻るスライドは前の場面へ）
const yomu = () => { const w = way(CUT, STOP[CAR]); pos = CUT; next = 0; move = { to: STOP[CAR], from: CUT, way: w, sec: w.sec, t: 0, turn: null, v: 0, wait: YOMU }; };
const go = (k, sec) => {
  const to = k === CAR && pos < CUT - .02 ? CUT : STOP[k]; // 3番へは、まず道路の文字の所まで
  // 動いている途中で行き先が変わった時：逆向きなら先にやわらかくブレーキ(turn)、同じ向きなら今の速さのまま続ける(v)
  const run = move && Math.abs(speed) > .15, same = speed * (to - pos) > 0, turn = run && !same ? { v: speed, t: 0 } : null;
  at = k; next = 0; free = false; if (run && same) sec = Math.min(sec || way(pos, to).sec, 2.8 * Math.abs((to - pos) / speed)); // 近いのに速い時は、早めに着かせる（行きすぎて戻らないように）
  if (!sec && k === END - 1 && pos > STOP[k] + 2) sec = 1 + (pos - STOP[k]) * .45; // 作業員の顔をゆっくり見せる所も、もどる時は少し早く
  if (!sec && k === BIZ && pos > CUT) sec = .8 + (pos - STOP[BIZ]) * .6; // もどる時は、少し早く
  const w = way(pos, to, sec); move = { to, from: pos, way: w, sec: w.sec, t: 0, turn, v: run && same ? speed : 0 }; hint.classList.add('off'); if (!run) dir = Math.sign(to - pos) || dir;
  tabs.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'));
};
// 場面の名前から遠くへ飛ぶ時：今の絵を上に残して、行き先の絵が出来たら、ふわっと入れかえる
// トップページから遠くへ飛ぶ時は、トップページをそのまま上に残して(stay)、ふわっと消す
const ghost = $('ghost'); let veil = 0, stay = false, told = false; // told：青空に初めて着いた時の「スライドして進む」を、もう出したか
const leap = k => {
  for (const el of [ghost, tp]) el.getAnimations().forEach(a => a.cancel()); stay = stage.classList.contains('home'); face = ''; veil = performance.now();
  if (stay) ghost.style.visibility = 'hidden'; else { const c = film.style.visibility === 'hidden' ? still : film; ghost.width = c.width; ghost.height = c.height; ghost.getContext('2d').drawImage(c, 0, 0); ghost.style.visibility = 'visible'; }
  go(k, 1); move = null; pos = STOP[k]; rest = performance.now();
  if (k === CAR) yomu(); // 3番へ飛ぶ時は、道路の文字から見せて、もらった動画を始めから流す
};
const unveil = now => {
  if (!veil || !(reel && reel.near(want) === want && shown === want) && now - veil < 1200) return; veil = 0; const el = stay ? tp : ghost; if (stay) stage.classList.remove('home');
  el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: quiet ? 'none' : 'scale(1.08)' }], { duration: 480, easing: 'ease-out' }).onfinish = () => { if (el === ghost) ghost.style.visibility = 'hidden'; else { stay = false; face = ''; front(); } };
};
// 下のページとの行き来。glide：下へすべっている間と、その時のホイールの余りを数えない間
const below = () => scrollY > 1; let glide = 0;
const roll = y => { glide = performance.now(); scrollTo({ top: y, behavior: quiet ? 'auto' : 'smooth' }); };
const slide = d => {
  if (below()) return roll(d > 0 ? stage.offsetHeight : 0);
  if (th.at >= 0 || begun && at === END && d > 0 && !move && !free && !drag) return thSlide(d); // 映像の次は、一本の赤い糸
  if (!begun) { next = Math.max(0, d); return; } // 映像の用意ができる前のスライドは、覚えておく
  if (drag) return;
  if (move) {
    if (move.wait > 0) { if (YOMU - move.wait < .5) return; if (d > 0) move.wait = 0; else go(BIZ); return; } // 道路の文字を読んでいる時
    if (d === (Math.sign(move.to - move.from) || 1)) { if (move.t > move.sec * .6) next = d; return; } // もうすぐ着く時のスライドは、1回だけ覚えておく
    if (move.t < .35) return;                                          // 指やホイールのはね返り
  }
  const k = !free ? at + d : d > 0 ? STOP.findIndex(t => t > pos + .02) : STOP.filter(t => t < pos - .02).length - 1; if (k < 0) return; // 好きな所で止めた後は、そこから見て次（前）の場面へ
  if (k > END) return thSlide(1);
  go(k);
};

// 止まったら、いちばん細かい1枚に、ふわっと入れかえる
const YOMI = numOf(CUT), fine = [], fineOf = k => fine[k] ||= Object.assign(new Image(), { src: `media/s/stop${k}.webp?20261227c` }); let shine = 0, base = -9;
const drawFine = (im, n, alpha) => {
  const v = view(n), g = film.getContext('2d', { alpha: false }), r = film.width / vw, w = (tall ? 270 : 640) * scale, q = im.naturalHeight / 1080; g.globalAlpha = alpha;
  tall ? g.drawImage(im, INDEX.near[n] * 2 * q, 0, 810 * q, 1080 * q, (vw - w) / 2 * r, -v.oy * r, w * r, 360 * scale * r) : g.drawImage(im, -v.ox * r, -v.oy * r, w * r, 360 * scale * r); g.globalAlpha = 1;
};
const polish = () => {
  const y = move?.wait > 0; if (shown !== base) { base = shown; shine = 0; } const im = at > 0 && fineOf(y ? 'y' : at); if (!at) fineOf(SKY); if (at === BIZ) fineOf('y'); if (im && im.complete) for (const k of [at + 1, at - 1]) if (k > 0 && k <= END) fineOf(k); // となりの場面の分も、先に受け取っておく
  if (move && !y || shine >= 12 || shown !== (y ? YOMI : INDEX.stop[at]) || !im?.complete || !im.naturalWidth) return;
  drawFine(im, shown, 1 / (12 - shine++));
};
// 止まっている間は、その場面の動いている映像を流す（最初と最後が止まり絵と同じなので、入る時も、くり返す時も、つなぎ目が見えない）。動き出す時は、下で進む映像へふわっと渡す
let mix = 0, play = null, lag = 0; const FADE = .3;
const alive = dt => {
  const near = live && th.p < -.9 && !quiet && begun && !free && !drag && at > 0 && (!move || !move.turn && left() < .5), here = near && !move && shown === INDEX.stop[at], g = film.getContext('2d', { alpha: false });
  if (near && (!play || play.off) && !(play && mix > 0) && live.can(at)) { live.start(at); play = { s: 0, cur: null, off: false, k: at, from: live }; mix = 0; } // 着く少し前から用意しておく
  if (!play) return; if (play.from !== live) { play.cur?.close(); play = null; mix = 0; shown = -2; return; } // 画面の向きが変わって、映像を取りかえた時
  if ((!near || play.k !== at) && !play.off) { play.off = true; live.stop(); } if (veil) mix = 0; // 遠くへ飛んだ時は、ghost が前の絵を持っている
  if (play.off) { mix = Math.max(0, mix - dt / FADE); if (!mix || !play.cur || !reel?.show) { play.cur?.close(); play = null; mix = 0; shown = -2; return; } }
  else {
    live.feed(); if (!here || !live.has(0) && !play.cur || shine > 0 && shine < 12 && !mix) return;
    if (play.cur) { const s = play.s + dt * INDEX.live.fps, top = live.top(); if (s > top + .99) lag += dt; play.s = Math.min(s, top + .99); }
    const f = live.take(Math.floor(play.s)); if (!f && mix >= 1) return; if (f) { play.cur?.close(); play.cur = f; } mix = Math.min(1, mix + dt / FADE);
  }
  if (mix < 1) { if (shown < 0 || !reel || reel.near(shown) !== shown) return; if (!play.off && shine >= 12) drawFine(fine[at], shown, 1); else reel.show(shown, view(shown)); }
  g.globalAlpha = mix * mix * (3 - 2 * mix); reel?.paint?.(play.cur, view(shown >= 0 ? shown : INDEX.stop[at])); g.globalAlpha = 1;
};
// 下の再生バー（YouTube と同じ形）。数字は、この動画の「今の秒数 / 全部の秒数」。ふだんは出さず、住所の後ろに ?bar を付けた時だけ出す
stage.classList.toggle('seek', /[?&]bar\b/.test(location.search));
let drag = null, free = false, hand = 0; // drag：つかんでいる指　free：好きな所で止めている　hand：バーで選んだ秒
const nowT = $('now'), nameT = $('name'), knob = $('knob'), EDGE = [0, ...STOP], SPAN = STOP.map((t, k) => t - EDGE[k] || 1); let seat = [], got = -1;
const put = (el, s) => { if (el.textContent !== s) el.textContent = s; }, left = () => !move ? 0 : move.turn ? .28 - move.turn.t + way(pos, move.to).sec : Math.max(0, move.sec - move.t);
put($('all'), STOP.at(-1).toFixed(2)); $('tabs').style.gridTemplateColumns = SPAN.slice(1).map(t => `minmax(0,${t.toFixed(3)}fr)`).join(' '); // 1つ目（トップページ）は 0秒なので、線の上には出さない
tabs.forEach((a, k) => put(a.querySelector('small'), STOP[k].toFixed(2)));
new ResizeObserver(() => { seat = tabs.map(a => [a.offsetLeft, a.offsetWidth]); seen = -1; }).observe($('tabs'));
const bar = () => {
  if (got < 1) { const g = reel?.info().got ?? 1; if (g !== got) { got = g; const n = got * CLK.at(-1); tabs.forEach((a, k) => a.style.setProperty('--b', clamp((n - EDGE[k]) / SPAN[k], 0, 1) * 100 + '%')); } } // うすい白：もう届いている所
  const t = free ? hand : pos; if (t === seen || !seat.length) return; seen = t;
  const k = Math.max(0, STOP.findIndex(x => t <= x + 1e-6)); put(nowT, t.toFixed(2)); put(nameT, tabs[k].getAttribute('aria-label'));
  tabs.forEach((a, i) => a.style.setProperty('--p', clamp((t - EDGE[i]) / SPAN[i], 0, 1).toFixed(4)));
  knob.style.transform = `translateX(${(seat[k][0] + seat[k][1] * (t - EDGE[k]) / SPAN[k]).toFixed(1)}px)`;
};

// 再生バーをつかんで動かす：映像は指についてきて、離した所で止まる。場面のすぐ近くで離した時だけ、その場面にぴったり合わせる
const rail = $('rail'), tip = $('tip');
const pick = x => { x -= rail.getBoundingClientRect().left; for (let k = 1; k < seat.length; k++) if (x <= seat[k][0] + seat[k][1] + 1.5) return EDGE[k] + clamp((x - seat[k][0]) / seat[k][1], 0, 1) * SPAN[k]; return STOP.at(-1); };
const label = e => { const t = pick(e.clientX), k = Math.max(0, STOP.findIndex(x => t <= x + 1e-6)), r = rail.getBoundingClientRect(), w = tip.offsetWidth / 2; put(tip, `${tabs[k].getAttribute('aria-label')}　${t.toFixed(2)}`); tip.style.transform = `translateX(${clamp(e.clientX - r.left, w, r.width - w).toFixed(1)}px) translateX(-50%)`; };
rail.addEventListener('pointerdown', e => {
  if (!begun || !e.isPrimary || e.button || !seat.length) return; try { rail.setPointerCapture(e.pointerId); } catch {}
  drag = { id: e.pointerId }; move = null; next = 0; free = true; hand = pick(e.clientX); hint.classList.add('off'); rail.classList.add('hold'); label(e);
});
rail.addEventListener('pointermove', e => { label(e); if (drag && e.pointerId === drag.id) hand = pick(e.clientX); });
const drop = e => {
  if (!drag || e.pointerId !== drag.id) return; drag = null; rail.classList.remove('hold'); rest = performance.now();
  const k = STOP.findIndex(t => Math.abs(t - hand) < .16); if (k >= 0) hand = STOP[k];
  at = Math.max(0, STOP.findIndex(t => hand <= t)); tabs.forEach((a, i) => i === at ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current'));
};
rail.addEventListener('pointerup', drop); rail.addEventListener('pointercancel', drop); for (const k of ['dragstart', 'contextmenu']) rail.addEventListener(k, e => e.preventDefault());

// 始まりの画面（会社のトップページと同じ）。進むと、文字が消えて、写真が同じ町の映像へぴったり重なりながらかわる
const tp = $('tp'), photo = $('photo'), shade = tp.querySelector('.shade'), words = tp.querySelector('.tpin'), nav = $('tpnav'), burger = $('burger'); let face = '';
const MATCH = { s: 1.0982, x: -94.4, y: -157.8 }; // 写真(1920×1280)を、映像(1920×1080)の町に重ねる大きさと場所（moji/top/awase.py で測った。ずれは中央で1.1ドット）
// 映像が上を向き始めると、町が下がる [動画の秒, 下がる量(縦1080で)]（moji/top/nagare.py で測った）。写真も同じだけ下げて、かわる間に家が二重に見えないようにする
const SAGE = [[.29, 0], [.358, 1.5], [.392, 3.1], [.425, 5.6], [.458, 8.4], [.5, 12.1], [.542, 18.7], [.575, 25.4]], sag = t => { let i = 1; while (i < SAGE.length - 1 && SAGE[i][0] < t) i++; const [a, b] = [SAGE[i - 1], SAGE[i]]; return a[1] + (b[1] - a[1]) * clamp((t - a[0]) / (b[0] - a[0]), 0, 1); };
const front = () => {
  if (stay) return;
  const u = clamp(pos / HOME, 0, 1), key = u + '/' + vw + '/' + vh; if (key === face) return; face = key;
  if (!photo.style.width) { photo.style.width = '1920px'; photo.style.height = '1280px'; } if (!drag) $('top').inert = $('low').inert = u < .3;
  const on = u < 1; tp.style.visibility = on ? 'visible' : 'hidden'; stage.classList.toggle('home', u < .3); if (u > 0 && nav.classList.contains('open')) menu(false); if (!on) return;
  const s0 = Math.max(vw / 1920, vh / 1280), x0 = (vw - 1920 * s0) / 2, y0 = (vh - 1280 * s0) / 2, v = view(0), c = scale / 3, s1 = MATCH.s * c, x1 = MATCH.x * c - v.ox, y1 = (MATCH.y + sag(pos)) * c - v.oy;
  const r = s1 / s0, z = clamp(u / .62, 0, 1), k = r ** (z * z * (3 - 2 * z)), g = Math.abs(r - 1) > 1e-4 ? (k - 1) / (r - 1) : u; // 1つの点に向かって近づく。重なってから（.62）映像へかえるので、家が二重に見えない
  photo.style.transform = `translate(${x0 + (x1 - x0) * g}px,${y0 + (y1 - y0) * g}px) scale(${s0 * k})`;
  const fade = (a, b) => { const q = clamp((u - a) / (b - a), 0, 1); return 1 - q * q * (3 - 2 * q); }; photo.style.opacity = fade(.48, .95); shade.style.opacity = fade(0, .8); words.style.opacity = fade(0, .45);
};
const menu = open => { nav.classList.toggle('open', open); burger.setAttribute('aria-expanded', open); };
burger.addEventListener('click', () => menu(!nav.classList.contains('open')));

/* ---- 一本の赤い糸（ito.js）。映像の最後の場面の次。1回のスライドで1場面なのは、映像と同じ ---- */
const sheet = $('ito'), cvT = $('thread'), over = $('t0b'), tags = $('itolb'), LASTT = Ito.LAST, th = { at: -1, p: -1, m: null, v: 0, next: 0, turn: 0, spin: 0, hold: null, free: 0, mouse: [0, 0], look: [0, 0], asked: false, told: 0, slow: 0, count: 0, cut: 0 };
const thGo = (k, sec) => {
  const n = Math.abs(k - th.p); if (n < 1e-4) return; const back = k < th.p; let t = 0; for (let i = Math.floor(Math.min(k, th.p)); i < Math.max(k, th.p) - 1e-6; i++) t += Ito.SEC[i + 1] * Math.min(1, Math.min(i + 1, Math.max(k, th.p)) - Math.max(i, Math.min(k, th.p))); if (n > 1.2) t = 1.6 + n * .55; // 遠くへ飛ぶ時は、まとめて早く
  th.at = k; th.next = 0; th.m = { from: th.p, to: k, t: 0, sec: sec || Math.max(.7, t * (back && n <= 1.2 ? Ito.BACK : 1)), v: th.v }; hint.classList.add('off'); stage.classList.add('th');
};
const thSlide = d => {
  const m = th.m; if (m) { if (d === Math.sign(m.to - m.from)) { if (m.t > m.sec * .55) th.next = d; return; } if (m.t < .35) return; }
  const k = th.at + d; if (k > LASTT) return roll(stage.offsetHeight); thGo(k);
};
const thLeave = () => { sheet.animate([{ opacity: 1 }, { opacity: 0 }], 260); cvT.classList.remove('on'); setTimeout(() => { th.at = th.p = -1; th.m = null; th.v = 0; stage.classList.remove('th'); if (Ito.ready) cvT.classList.add('on'); }, 250); }; // 左上のマークから、トップページへもどる時
const softer = x => { const a = x * x * (3 - 2 * x); return a * .45 + x * x * x * (x * (6 * x - 15) + 10) * .55; };
// 3Dを動かせない機械では、同じ6場面を、止まった絵で見せる
let sheets6 = null; const stills = p => {
  if (!sheets6 || sheets6.tall !== vh > vw) { sheets6?.forEach(i => i.remove()); sheets6 = ['一本の糸から、はじまる。', '新車中古車販売：注文販売、保険、鈑金塗装、整備', '縫製加工業務：縫製、截断、製造しています。世界シェアNo.1の会社の協力工場です', '輸入物販販売：物販販売、海外で造り上げた製品を輸入し国内販売', '取扱いジャンル：日用品、おもちゃ、家具、工具、新車中古車、縫製品', '全部、一本の糸でつながっている。'].map((alt, i) => { const e = new Image(); e.alt = alt; e.src = `ito-${i}${vh > vw ? 'n' : 'w'}.webp?20261227c`; return sheet.appendChild(e); }); sheets6.tall = vh > vw; }
  sheets6.forEach((e, i) => { const a = clamp(p - i + 1, 0, 1); e.style.opacity = a; e.setAttribute('aria-hidden', String(Math.round(Math.max(0, p)) !== i)); });
};
const thTick = (dt, now) => {
  if (!th.asked && begun && (at >= 2 || below() || th.at >= 0 || (reel?.info().got ?? 0) >= 1)) { th.asked = true; Ito.init(); } // 映像がひと通り届いてから、糸の用意をする
  if (scrollY >= vh && th.p < LASTT) { th.at = th.p = LASTT; th.m = null; th.v = 0; stage.classList.add('th'); } // 下のページにいる間に、そのすぐ上の場面（全体）にしておく
  const old = th.p; if (typeof Ito.hold === 'number') th.p = Ito.hold;
  else if (th.m) { const m = th.m; if (quiet) { th.p = m.to; th.m = null; } else { if (Ito.ready || Ito.dead || m.to < 0 || th.p < 0) m.t += dt; const u = Math.min(1, m.t / m.sec), e = m.v ? 0 : 1; th.p = m.v ? m.from + (m.to - m.from) * u * u * (3 - 2 * u) + m.v * m.sec * u * (1 - u) * (1 - u) : m.from + (m.to - m.from) * softer(u); if (u >= 1) { th.p = m.to; th.m = null; } }
    if (!th.m) { rest = now; th.v = 0; if (th.p < 0) { stage.classList.remove('th'); shown = -2; } else if (th.p === 1 && !th.told && Ito.ready) { th.told = 1; say('左右になぞると、形が回ります', 3600, true); } else if (th.p === LASTT) say('下へ進む'); } }
  else if (th.next && now - rest > 350) { const d = th.next; th.next = 0; slide(d); }
  if (dt) th.v = th.m ? (th.p - old) / dt : 0; const p = Ito.p = th.p, on = p > -1;
  // 回した形は、手を離して少しすると、元の向きへ戻る
  if (!th.hold) { th.turn += th.spin; th.spin *= Math.exp(-dt / .25); if (th.m || now - th.free > 1700) { const near = Math.round(th.turn / (2 * Math.PI)) * 2 * Math.PI; th.turn += (near - th.turn) * (1 - Math.exp(-dt / (th.m ? .16 : .55))); if (Math.abs(near - th.turn) < .001) th.turn = 0; } }
  for (const i of [0, 1]) th.look[i] += (th.mouse[i] - th.look[i]) * (1 - Math.exp(-dt / .5));
  if (on !== th.on) { th.on = on; sheet.style.visibility = cvT.style.visibility = tags.style.visibility = on ? 'visible' : 'hidden'; if (!on) over.style.visibility = 'hidden'; $('top').inert = on; }
  if (!on) return; const y = Math.round((1 - softer(clamp((p + 1) / .45, 0, 1))) * vh); if (y !== th.y) { th.y = y; sheet.style.transform = cvT.style.transform = over.style.transform = tags.style.transform = y ? `translateY(${y}px)` : ''; $('itotop').style.transform = y ? `translateY(${-y}px)` : ''; }
  const top = clamp(Math.round(scrollY), 0, Math.max(0, document.documentElement.scrollHeight - cvT.offsetHeight)), low2 = p >= LASTT ? top : 0; if (low2 !== th.low) { th.low = low2; cvT.style.transform = low2 ? `translateY(${low2}px)` : ''; } // 糸の画面は、いつも見えている所に置く
  if (dt > .004 && dt < .05 && Ito.ready) { th.slow += dt; if (++th.count >= 45) { if (th.slow / th.count > .026 && th.cut < 4) { th.cut++; Ito.quality(.82); } th.slow = th.count = 0; } } // 重い機械では、絵の細かさを少し下げて、なめらかさを守る
  if (Ito.dead) return stills(p);
  if (scrollY < vh || p >= LASTT) Ito.frame(p, dt, low2, th.look, th.turn, quiet);
};
const tick = now => {
  requestAnimationFrame(tick);
  const dt = Math.min(.05, (now - last) / 1000), old = pos; last = now; thTick(dt, now); if (begun && !move && (scrollY >= vh || th.p > -.5)) return; // 映像が見えていない間は休む
  if (!begun && (reel && reel.near(0) >= 0 || now > 4000)) { begun = now; at = 0; rest = 0; tabs[0].setAttribute('aria-current', 'step'); }
  if (move) {
    const m = move;
    if (m.wait > 0) { if (!veil) m.wait -= dt; }
    else if (quiet) { pos = m.to; move = null; }
    else if (m.turn) { const b = m.turn, T = .28; b.t = Math.min(T, b.t + dt); pos = clamp(m.from + b.v * (b.t - b.t * b.t / (2 * T)), 0, STOP.at(-1)); if (b.t >= T) { m.turn = null; m.from = pos; m.way = way(pos, m.to); m.sec = m.way.sec; } }
    else { if (!veil) m.t += dt; const u = Math.min(1, m.t / m.sec); pos = m.v ? m.from + (m.to - m.from) * u * u * (3 - 2 * u) + m.v * m.sec * u * (1 - u) * (1 - u) : m.way.at(m.t); if (u >= 1) { pos = m.to; move = null; } }
    if (!move && at === CAR && pos === CUT) yomu();
    if (!move) { rest = now; if (at === END) say('下へ進む'); else if (at === SKY && !told) { told = true; say('スライドして進む'); } }
  } else if (free) { pos += (hand - pos) * (1 - Math.exp(-dt / .05)); if (Math.abs(hand - pos) < .004) pos = hand; if (!drag && pos === hand && STOP.includes(pos)) { free = false; at = STOP.indexOf(pos); rest = now; } }
  else if (begun && next && now - rest > 450) { const d = next; next = 0; slide(d); }
  speed = dt ? (pos - old) / dt : 0;
  const n = numOf(pos); pace += (Math.min(30, Math.abs(n - want)) - pace) * .3; if (n !== want) { dir = n > want ? 1 : -1; want = n; } aim = want;
  reel?.pump(); draw(); if (!play || play.off || !mix && (shine > 0 || !live?.has(0))) polish(); alive(dt); unveil(performance.now()); bar(); front();
};

/* ---- スライドの受け取り：ホイール、2本指、指のスワイプ、マウスでつかんで引く、矢印キー ---- */
const W = { t: -1e4, avg: 0, top: 0, from: 0, d: 0 };
addEventListener('wheel', e => {
  if (e.ctrlKey) return;
  const v = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode ? 30 : 1), a = Math.abs(v), d = Math.sign(v), t = e.timeStamp, now = performance.now();
  if (below() || glide && now - glide < 1200) { // 下のページは、ふつうに動かす。上まで戻った時の勢いで、映像が前の場面へ戻らないようにもする
    if (now - glide < 700 || now - glide < 1200 && t - W.t < 120 && a <= W.avg + 1) e.preventDefault(); W.t = W.from = t; W.d = d; W.avg = W.top = a; W.up = true; rest = now; return;
  }
  e.preventDefault(); if (W.up && d < 0 && t - W.t < 220) { W.t = t; return; } W.up = false; if (a < 2) return; // 下から戻った時は、いったん手を止めるまで、前の場面へ行かない
  // 手を離したあとの「すべり」は数えない。間があいた・向きが変わった・急に強くなった時だけ、新しい1回とする
  let one = t - W.t > 200 || d !== W.d && a > 8 || a > W.avg * 2 + 20 && t - W.from > 300;
  if (!one && !move && !th.m && performance.now() - rest > 600 && a >= W.top * .9 && a > 20) one = true; // ずっと回し続けている時は、止まって見せてから次へ
  W.t = t; W.d = d; W.avg = one ? a : W.avg * .7 + a * .3; W.top = one ? a : Math.max(W.top, a); if (one) { W.from = t; slide(d); }
}, { passive: false });
let grab = null;
hint.addEventListener('click', () => { if (!move && !th.m) slide(1); });
stage.addEventListener('pointerdown', e => { grab = e.isPrimary && !e.button && !e.target.closest(e.pointerType === 'touch' ? '.rail' : 'a,.rail') ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse') th.mouse = [e.clientX / vw * 2 - 1, clamp(e.clientY / vh * 2 - 1, -1, 1)];
  if (th.hold && e.pointerId === th.hold.id) { const d = (e.clientX - th.hold.x) * 5.2 / Math.min(vw, 900); th.hold.x = e.clientX; th.turn += d; th.spin = th.spin * .6 + d * .4; return; }
  if (grab && e.pointerId === grab.id && th.at > 0 && th.at < LASTT && !th.m && Ito.ready && Math.abs(e.clientX - grab.x) > 8 && Math.abs(e.clientX - grab.x) > Math.abs(e.clientY - grab.y) * 1.2) { th.hold = { id: e.pointerId, x: e.clientX }; grab = null; hint.classList.add('off'); stage.classList.add('spin'); return; } // 左右になぞると、形が回る
  if (!grab || e.pointerId !== grab.id) return; const x = grab.x - e.clientX, y = grab.y - e.clientY, v = Math.abs(y) >= Math.abs(x) ? y : x;
  if (th.at > 0 && Math.abs(x) > Math.abs(y)) return; // 糸の場面では、横になぞるのは「回す」だけ。次へは進めない
  if (Math.abs(v) > (e.pointerType === 'mouse' ? 50 : 32)) { grab = null; slide(Math.sign(v)); }
});
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { grab = null; if (th.hold) { th.hold = null; th.free = performance.now(); stage.classList.remove('spin'); } });
const KEYS = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ' ': 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 };
addEventListener('keydown', e => { if (e.ctrlKey || e.altKey || e.metaKey || !(e.key in KEYS) || below() || e.target.closest?.('input,textarea,button')) return; e.preventDefault(); if (e.repeat) return; const d = e.key === ' ' && e.shiftKey ? -1 : KEYS[e.key]; slide(d); });
document.addEventListener('click', e => {
  const a = e.target.closest('a'); if (a && 'ito' in a.dataset) { e.preventDefault(); if (th.at === LASTT && !th.m) thGo(+a.dataset.ito); return; }
  if (!a || !('go' in a.dataset)) return; e.preventDefault(); if (below()) roll(0); if (th.at >= 0) thLeave();
  const k = +a.dataset.go; if (!begun || drag || e.detail && a.closest('.rail')) return; if (free) return Math.abs(STOP[k] - pos) < 3 ? go(k) : leap(k); if (k === at) return; if (!move && Math.abs(k - at) === 1) slide(k - at); else leap(k); // となりは動画で進み、遠くはすぐ飛ぶ
});

$('form').onsubmit = e => {
  if (/(^|\.)junpro-japan\.com$/.test(location.hostname)) return;
  e.preventDefault(); $('note').textContent = 'これは確認用のページなので、送信されていません。';
};
{ const ro = new ResizeObserver(() => { resize(); Ito.layout(); }); ro.observe(stage); ro.observe($('company')); ro.observe($('contact')); } resize(); document.fonts?.ready.then(() => Ito.layout());
requestAnimationFrame(t => { last = t; tick(t); });
window.SITE = { slide, info: () => ({ mix, lag, frame: play?.s ?? -1, live: live?.info(), free, hand, left: left(), shine, pos, at, moving: !!move, next, shown, want, narrow, tall, ...reel?.info() }) };
}
