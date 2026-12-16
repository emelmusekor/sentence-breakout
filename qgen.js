/* 문장 벽돌깨기 — 판·문제 만들기 (content.js 의 낱말·문장·묻고 답하기에서만 만들어요) */
(function (root) {
'use strict';
var C = root.ENG_CONTENT;

/* 판 구성: 4학년은 낱말·철자·짧은 문장, 6학년은 문장·묻고 답하기·빈칸 중심 */
var R4 = [
  { id: 'word',   name: '낱말 깨기',   kinds: ['word'],            n: 6, hint: '뜻에 맞는 낱말을 깨요' },
  { id: 'sent',   name: '문장 깨기',   kinds: ['sent'],            n: 4, hint: '낱말을 차례로 깨요' },
  { id: 'spell',  name: '철자 깨기',   kinds: ['spell'],           n: 4, hint: '글자를 차례로 깨요' },
  { id: 'listen', name: '듣고 깨기',   kinds: ['listen'],          n: 4, hint: '잘 듣고 깨요' },
  { id: 'boss',   name: '대장 벽돌',   kinds: ['sent', 'listen', 'spell'], n: 5, boss: 1, hint: '대장 벽돌을 무찔러요!' },
  { id: 'mix',    name: '도전 섞기',   kinds: ['sent', 'listen', 'word'],  n: 5, mix: 1, hint: '지난 단원도 나와요' }
];
var R6 = [
  { id: 'sent',   name: '문장 깨기',   kinds: ['sent'],            n: 4, hint: '낱말을 차례로 깨요' },
  { id: 'qa',     name: '묻고 답하기', kinds: ['qa'],              n: 4, hint: '질문에 맞게 대답해요' },
  { id: 'listen', name: '듣고 깨기',   kinds: ['listen'],          n: 4, hint: '잘 듣고 깨요' },
  { id: 'blank',  name: '빈칸 깨기',   kinds: ['blank'],           n: 5, hint: '빈칸 낱말만 깨요' },
  { id: 'boss',   name: '대장 벽돌',   kinds: ['qa', 'listen', 'blank'], n: 5, boss: 1, hint: '대장 벽돌을 무찔러요!' },
  { id: 'mix',    name: '도전 섞기',   kinds: ['qa', 'listen', 'sent'],  n: 5, mix: 1, hint: '지난 단원도 나와요' }
];
var MAXNEED = { 4: 5, 6: 6 };
var NDIS = { 4: 2, 6: 3 };

function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function units(g) { return C['g' + g]; }
function unit(g, u) { return units(g)[u - 1]; }

/* 문장 중간에서 대문자로 쓰인 말(이름·요일·I 등)은 벽돌에서도 대문자를 지켜요 */
var CAPS = {};
[4, 6].forEach(function (g) {
  var set = {}; CAPS[g] = set;
  units(g).forEach(function (U) {
    U.words.forEach(function (w) { if (/^[A-Z][a-z]/.test(w.en)) set[w.en] = 1; });
    var all = U.sentences.map(function (s) { return s.en; }).concat(U.qa.map(function (q) { return q.a; }), U.qa.map(function (q) { return q.q; }));
    all.forEach(function (s) {
      var t = s.split(/\s+/);
      for (var i = 1; i < t.length; i++) if (/^[A-Z]/.test(t[i]) && !/[.?!]$/.test(t[i - 1])) set[clean(t[i])] = 1;
    });
  });
});
function clean(t) { return String(t).replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, ''); }
function face(g, t) {
  var c = clean(t);
  if (c === 'I' || /^I'/.test(c) || CAPS[g][c] || /^[A-Z]{2,}$/.test(c)) return c;
  return c.toLowerCase();
}
function lc(s) { return String(s).toLowerCase(); }
function toks(s) { return String(s).split(/\s+/).filter(function (w) { return clean(w); }); }

/* 한 단원의 낱말 조각 모음(오답 벽돌 재료) */
function unitFaces(g, U) {
  var out = {};
  U.sentences.forEach(function (s) { toks(s.en).forEach(function (w) { out[face(g, w)] = 1; }); });
  U.qa.forEach(function (q) { toks(q.a).forEach(function (w) { out[face(g, w)] = 1; }); });
  U.words.forEach(function (w) { if (!/\s/.test(w.en)) out[face(g, w.en)] = 1; });
  var seen = {}, res = [];
  Object.keys(out).sort(function (a, b) { return isCap(a) - isCap(b) ? (isCap(a) ? -1 : 1) : 0; }).forEach(function (f) { if (seen[lc(f)]) return; seen[lc(f)] = 1; if (f.length >= 2 || f === 'I' || f === 'a') res.push(f); });
  return res;
}
var FUNC = { a: 1, an: 1, the: 1, to: 1, of: 1, at: 1, and: 1 };
function isCap(f) { return /^[A-Z]/.test(f); }
function pickDistract(g, U, ban, k, r, want, wantCap) {
  var banL = {}; Object.keys(ban).forEach(function (b) { banL[lc(b)] = 1; });
  var pool = unitFaces(g, U).filter(function (f) { return !banL[lc(f)] && !FUNC[lc(f)]; });
  shuffle(pool, r);
  // 정답과 비슷한 길이를 먼저(길이로 답이 드러나지 않게)
  if (want) pool.sort(function (a, b) { return Math.abs(a.length - want) - Math.abs(b.length - want); });
  var out = pool.slice(0, k);
  if (out.length < k) {
    var more = [];
    units(g).forEach(function (V) { if (V !== U) unitFaces(g, V).forEach(function (f) { if (!banL[lc(f)] && !FUNC[lc(f)] && out.indexOf(f) < 0 && more.indexOf(f) < 0) more.push(f); }); });
    shuffle(more, r); out = out.concat(more.slice(0, k - out.length));
  }
  // 대문자 정답이 있으면 대문자 오답도 하나(대문자로 답이 드러나지 않게)
  if (wantCap && out.length && !out.some(isCap)) {
    var caps = [];
    units(g).forEach(function (V) { unitFaces(g, V).forEach(function (f) { if (isCap(f) && f !== 'I' && !banL[lc(f)] && caps.indexOf(f) < 0) caps.push(f); }); });
    var own = unitFaces(g, U).filter(function (f) { return isCap(f) && !banL[lc(f)]; });
    var c = own.length ? own : caps;
    c = c.filter(function (f) { return !out.some(function (o) { return lc(o) === lc(f); }); });
    if (c.length) out[out.length - 1] = c[Math.floor(r() * c.length)];
  }
  return shuffle(out, r);
}

/* 눈에 띄는 모양(I·I'm·아포스트로피)의 정답이 있으면 비슷한 모양 오답도 하나 넣어요 */
var IFORM = /^I('|$)/;
function gradeFaces(g, U) { var a = unitFaces(g, U); units(g).forEach(function (V) { if (V !== U) unitFaces(g, V).forEach(function (f) { if (a.indexOf(f) < 0) a.push(f); }); }); return a; }
function lookAlike(g, U, tk, dis, ban, r) {
  var need = tk.filter(function (t) { return t.need; }).map(function (t) { return t.face; });
  var banL = {}; Object.keys(ban).forEach(function (b) { banL[lc(b)] = 1; });
  var all = null, used = {};
  function fix(test) {
    if (!need.some(test) || dis.some(test)) return;
    all = all || gradeFaces(g, U);
    var c = all.filter(function (f) { return test(f) && !banL[lc(f)] && !dis.some(function (d) { return lc(d) === lc(f); }); });
    if (!c.length) return;
    var pick = function (i) { dis[i] = c[Math.floor(r() * c.length)]; used[i] = 1; };
    for (var i = 0; i < dis.length; i++) if (!used[i] && !isCap(dis[i]) && dis[i].indexOf("'") < 0) { pick(i); return; }
    // 대문자 오답이 둘 이상이면 하나는 남기고 바꿔요
    if (dis.filter(isCap).length >= 2) for (var j = 0; j < dis.length; j++) if (!used[j] && isCap(dis[j]) && !IFORM.test(dis[j])) { pick(j); return; }
  }
  var apo = function (f) { return f.indexOf("'") >= 0; };
  if (need.some(function (f) { return IFORM.test(f) && apo(f); })) fix(function (f) { return IFORM.test(f) && apo(f); });
  fix(function (f) { return IFORM.test(f); });
  fix(apo);
  return dis;
}

/* 문장 하나를 벽돌 문제로: tokens = [{show, face, need}] */
function sentTokens(g, en, r, maxNeed, blankN) {
  var t = toks(en), n = t.length;
  var need = [];
  if (blankN) { // 빈칸: 사이사이 몇 개만
    var idx = []; for (var i = 0; i < n; i++) if (!FUNC[lc(clean(t[i]))] || n <= 3) idx.push(i);
    shuffle(idx, r); need = idx.slice(0, Math.min(blankN, idx.length)).sort(function (a, b) { return a - b; });
  } else if (n <= maxNeed) { for (var j = 0; j < n; j++) need.push(j); }
  else { var st = Math.floor(r() * (n - maxNeed + 1)); for (var k2 = 0; k2 < maxNeed; k2++) need.push(st + k2); }
  return t.map(function (w, i) { return { show: w, face: face(g, w), need: need.indexOf(i) >= 0 }; });
}

function wordItem(g, U, w, r) {
  var ban = {}; ban[w.en] = 1;
  U.words.forEach(function (x) { if (x.ko === w.ko) ban[x.en] = 1; });
  // 뜻이 겹치는 낱말(쉼표로 나뉜 뜻 하나라도 같으면) 빼기
  var kos = w.ko.split(/,\s*/);
  var pool = U.words.filter(function (x) { if (ban[x.en]) return false; return !x.ko.split(/,\s*/).some(function (k) { return kos.indexOf(k) >= 0; }); });
  shuffle(pool, r);
  var dis = pool.slice(0, 4).map(function (x) { return face(g, x.en); });
  return { kind: 'word', key: 'w:' + w.en, ko: w.ko, emoji: w.emoji || '', say: w.en,
    tokens: [{ show: w.en, face: face(g, w.en), need: true }], dis: dis };
}
function spellItem(g, U, w, r) {
  var L = w.en.toLowerCase().split('');
  var abc = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(function (c) { return L.indexOf(c) < 0 && 'qxzj'.indexOf(c) < 0; });
  shuffle(abc, r);
  return { kind: 'spell', key: 'w:' + w.en, ko: w.ko, emoji: w.emoji || '', say: w.en, letters: 1,
    tokens: L.map(function (c) { return { show: c, face: c, need: true }; }), dis: abc.slice(0, 3) };
}
function sentItem(g, U, s, kind, r) {
  var tk = sentTokens(g, s.en, r, MAXNEED[g], kind === 'blank' ? (toks(s.en).length >= 6 ? 3 : 2) : 0);
  var ban = {}; tk.forEach(function (t) { ban[t.face] = 1; });
  var want = Math.round(tk.filter(function (t) { return t.need; }).reduce(function (a, t) { return a + t.face.length; }, 0) / Math.max(1, tk.filter(function (t) { return t.need; }).length));
  var dis = pickDistract(g, U, ban, NDIS[g] + (kind === 'blank' ? 1 : 0), r, want, tk.some(function (t) { return t.need && isCap(t.face) && !IFORM.test(t.face); }));
  return { kind: kind, key: 's:' + s.en, ko: s.ko, emoji: '', say: s.en, tokens: tk, dis: lookAlike(g, U, tk, dis, ban, r) };
}
function qaItem(g, U, q, r) {
  var tk = sentTokens(g, q.a, r, MAXNEED[g], 0);
  var ban = {}; tk.forEach(function (t) { ban[t.face] = 1; });
  // 같은 질문에 맞는 다른 대답의 낱말은 오답으로 쓰지 않아요
  // 질문 머리(처음 세 낱말)가 같은 질문의 대답도 길 묻기처럼 그림 없이는 정할 수 없으니 함께 빼요
  var stem = function (x) { return toks(x).slice(0, 3).join(' ').toLowerCase(); };
  U.qa.forEach(function (o) { if ((o.q === q.q || stem(o.q) === stem(q.q)) && o.a !== q.a) toks(o.a).forEach(function (w) { ban[face(g, w)] = 1; }); });
  return { kind: 'qa', key: 'q:' + q.q + '|' + q.a, ko: q.ko[1], qko: q.ko[0], emoji: '', q: q.q, say: q.q, ans: q.a,
    tokens: tk, dis: lookAlike(g, U, tk, pickDistract(g, U, ban, NDIS[g], r, 0, tk.some(function (t) { return t.need && isCap(t.face) && !IFORM.test(t.face); })), ban, r) };
}

function okWord(w) { return !/\s/.test(w.en) || w.en.length <= 12; }
function okSpell(w) { return /^[a-z]{3,7}$/.test(w.en); }
function uniqBy(a, f) { var s = {}; return a.filter(function (x) { var k = f(x); if (s[k]) return false; s[k] = 1; return true; }); }

/* 한 판의 문제들 */
function build(g, u, ri, seed) {
  var R = (g === 4 ? R4 : R6)[ri], r = rng(seed == null ? (Date.now() & 0xffffff) : seed);
  var srcUnits = [u];
  if (R.mix) { srcUnits = []; for (var k = 1; k <= u; k++) srcUnits.push(k); if (srcUnits.length > 4) { var last = srcUnits.slice(0, -1); shuffle(last, r); srcUnits = [u].concat(last.slice(0, 3)); } }
  var items = [], used = {};
  for (var i = 0; i < R.n * 4 && items.length < R.n; i++) {
    var kind = R.kinds[i % R.kinds.length];
    var U = unit(g, R.mix && i % 2 === 1 ? srcUnits[1 + Math.floor(r() * (srcUnits.length - 1))] || u : (R.mix ? srcUnits[0] : u));
    var it = makeOne(g, U, kind, r, used);
    if (it) { used[it.key] = 1; it.unit = U.n; items.push(it); }
  }
  return { round: R, items: items };
}
function makeOne(g, U, kind, r, used) {
  var cand;
  if (kind === 'word') { cand = shuffle(uniqBy(U.words.filter(okWord), function (w) { return w.en; }), r).filter(function (w) { return !used['w:' + w.en]; }); return cand.length ? wordItem(g, U, cand[0], r) : null; }
  if (kind === 'spell') { cand = shuffle(uniqBy(U.words.filter(okSpell), function (w) { return w.en; }), r).filter(function (w) { return !used['w:' + w.en]; }); return cand.length ? spellItem(g, U, cand[0], r) : null; }
  if (kind === 'qa') { cand = shuffle(uniqBy(U.qa, function (q) { return q.q + '|' + q.a; }), r).filter(function (q) { return !used['q:' + q.q + '|' + q.a]; }); return cand.length ? qaItem(g, U, cand[0], r) : null; }
  var maxTok = g === 4 ? 6 : 99;
  cand = shuffle(uniqBy(U.sentences, function (s) { return s.en; }), r).filter(function (s) { return !used['s:' + s.en] && toks(s.en).length <= maxTok && (kind !== 'blank' || toks(s.en).length >= 3); });
  return cand.length ? sentItem(g, U, cand[0], kind, r) : null;
}

/* 단원에서 익힐 수 있는 것 전체(익힌 표현 n/N 의 N) */
function keys(g, u) {
  var U = unit(g, u), k = {};
  if (g === 4) {
    U.words.filter(okWord).forEach(function (w) { k['w:' + w.en] = 1; });
    U.sentences.filter(function (s) { return toks(s.en).length <= 6; }).forEach(function (s) { k['s:' + s.en] = 1; });
  } else {
    U.sentences.forEach(function (s) { k['s:' + s.en] = 1; });
    U.qa.forEach(function (q) { k['q:' + q.q + '|' + q.a] = 1; });
  }
  return Object.keys(k);
}

root.QG = {
  rounds: function (g) { return g === 4 ? R4 : R6; },
  build: build, keys: keys, total: function (g, u) { return keys(g, u).length; },
  unit: unit, units: units, face: face, clean: clean, rng: rng, shuffle: shuffle
};
})(typeof window !== 'undefined' ? window : globalThis);
