/* 문장 벽돌깨기 — 판 엔진(공·벽돌·패들·그리기·자동 시험 봇) */
(function (root) {
'use strict';
var QG = root.QG;
var DEG = Math.PI / 180, MAXA = 62 * DEG;
var SKINS = [
  { name: '기본', need: 0,  pad: ['#ffd166', '#f4a259'], ball: '#ffffff', trail: '255,255,255' },
  { name: '불꽃', need: 8,  pad: ['#ff7b54', '#d62828'], ball: '#ffe8a3', trail: '255,140,60' },
  { name: '바다', need: 20, pad: ['#5ee6d0', '#1d8fbf'], ball: '#e6fffb', trail: '90,220,255' },
  { name: '별빛', need: 36, pad: ['#c3a6ff', '#6a4cff'], ball: '#fff6c9', trail: '200,170,255' },
  { name: '황금', need: 56, pad: ['#fff3a3', '#e0a100'], ball: '#fffbe6', trail: '255,215,80' }
];
var CAP = { wide: { c: '#4cc9f0', t: '넓게' }, slow: { c: '#80ed99', t: '느리게' }, heart: { c: '#ff6b8b', t: '하트' }, hint: { c: '#ffd60a', t: '반짝' } };

function E(opts) {
  /* opts: g,u,ri,seed,auto,fast,skin,help,hooks{} · auto 봇: good 잘함, mid 보통, guess 공은 보통만큼 받고 낱말은 찍기, light 찍되 빛나는 벽돌을 따라가기, bad 마구, idle 손 떼기 */
  var S = this.S = {};
  var b = QG.build(opts.g, opts.u, opts.ri, opts.seed);
  S.g = opts.g; S.u = opts.u; S.ri = opts.ri; S.R = b.round; S.items = b.items; S.idx = -1;
  S.boss = b.round.boss ? { x: 0, hp: b.items.length, max: b.items.length, t: 0, hitT: 0, dieT: 0, rockT: 5 } : null;
  S.maxHearts = (opts.g === 4 ? 4 : 3) + (opts.help ? 1 : 0); S.hearts = S.maxHearts;
  S.wrong = 0; S.lost = 0; S.combo = 0; S.best = 0; S.score = 0; S.t = 0; S.redo = []; S.phase = 'main'; S.redoOk = 0;
  S.learned = {}; S.firstOk = 0; S.done = 0; S.again = [];
  S.balls = []; S.bricks = []; S.caps = []; S.parts = []; S.texts = []; S.rocks = [];
  S.shake = 0; S.flash = 0; S.state = 'start'; S.timers = []; S.over = false; S.win = false;
  S.pad = { x: 0, w: 0, h: 18, y: 0, wideT: 0, smallT: 0, tx: null };
  S.slowT = 0; S.hintT = 0; S.aimA = 0; S.serveT = 0; S.miss = 0; S.drop = 0; S.hk = 1;
  S.tut = opts.ri === 0 && !opts.auto ? 1 : 0; S.tutT = 0; S.still = -4; S.hand = false; S.readT = 0;
  S.auto = opts.auto; S.fast = opts.fast || 1; S.skin = SKINS[opts.skin || 0] || SKINS[0];
  S.hooks = opts.hooks || {}; S.keys = {};
  S.bot = opts.auto ? { mode: opts.auto, tgt: null, err: 0, lastBounce: -1 } : null;
  S.W = 960; S.H = 540;
  S.baseSpeed = opts.g === 4 ? 300 : 340;
  S.speed = S.baseSpeed * (S.boss ? 1.08 : 1) * (opts.ri === 5 ? 1.05 : 1);
  this.after(0.9, this.nextItem.bind(this));
}
var P = E.prototype;

P.after = function (sec, fn) { this.S.timers.push({ t: this.S.t + sec, fn: fn }); };
P.hook = function (n, a, b) { try { var f = this.S.hooks[n]; if (f) f(a, b); } catch (e) { root.__err = root.__err || []; root.__err.push(String(e && e.stack || e)); } };

P.resize = function (W, H) {
  var S = this.S, oldW = S.W, oldH = S.H, left = S.item ? (S.dangerY - this.wallBottom() - S.wallIn * 260) / S.wallDist : 1;
  S.W = W; S.H = H;
  S.hk = Math.max(1, Math.min(1.7, Math.pow(H / 540, 0.65))); // 세로로 긴 화면은 공이 오가는 길이 길어서 조금 빠르게
  S.pad.y = H - 44; S.dangerY = H - 104;
  S.pad.w = this.padW();
  if (S.pad.x === 0) S.pad.x = W / 2; else S.pad.x = S.pad.x * W / oldW;
  if (S.item && (oldW !== W || oldH !== H)) { // 화면을 돌려도 벽은 내려온 만큼 그대로, 공은 패들에서 다시 보내요
    this.layoutWall(true);
    S.wallY = 0; S.wallY = Math.max(0, S.dangerY - this.wallBottom() - S.wallIn * 260 - left * S.wallDist); S.drop = 0;
    S.balls.concat(S.caps, S.rocks).forEach(function (o) { o.x *= W / oldW; o.y *= H / oldH; });
    if ((oldW > oldH) !== (W > H) && S.state === 'play') this.newBall();
  }
  this.setSpeedAll();
};
P.padW = function () {
  var S = this.S, w = (S.g === 4 ? 170 : 150) * Math.max(1, Math.min(1.35, S.W / 845)); // 넓은 화면은 패들도 넓게
  if (S.pad.wideT > 0) w *= 1.45; if (S.pad.smallT > 0) w *= 0.65;
  return w;
};

/* ---------------- 문제 하나 = 벽 하나 ---------------- */
P.nextItem = function () {
  var S = this.S;
  S.idx++;
  if (S.idx >= S.items.length) {
    if (S.phase === 'main' && S.redo.length) {
      S.phase = 'redo'; S.items = S.redo.map(function (it) { var c = JSON.parse(JSON.stringify(it)); c.redo = 1; return c; }); S.redo = []; S.idx = 0;
      this.hook('banner', '다시 한 번!');
    } else { this.finish(true); return; }
  }
  var it = S.item = S.items[S.idx];
  it.pos = 0; it.wrong = 0; S.miss = 0; S.drop = 0; it.filled = it.tokens.map(function (t) { return !t.need; });
  it.needIdx = []; it.tokens.forEach(function (t, i) { if (t.need) it.needIdx.push(i); });
  S.balls = []; S.caps = []; S.rocks = [];
  this.buildWall();
  S.readT = this.readTime(); if (S.hand) S.still = -S.readT; S.hand = false; // 앞 문장에서 손을 댔으면 읽는 동안은 손 뗀 것으로 치지 않아요
  S.state = 'serve'; S.serveT = 0;
  this.newBall();
  this.hook('item', it, S.idx);
};
P.expect = function () { var it = this.S.item; return it && it.pos < it.needIdx.length ? it.tokens[it.needIdx[it.pos]] : null; };
P.buildWall = function () {
  var S = this.S, it = S.item, words = [];
  it.needIdx.forEach(function (i) { words.push({ face: it.tokens[i].face, ok: 1 }); });
  it.dis.forEach(function (f) { words.push({ face: f, dis: 1 }); });
  QG.shuffle(words, Math.random);
  S.bricks = words.map(function (w) { return { kind: 'word', face: w.face, dis: !!w.dis, alive: true, hit: 0, jig: 0, glow: 0, red: 0 }; });
  S.wallY = 0; S.wallIn = 1; // 위에서 내려오며 나타나요
  this.layoutWall(false);
};
P.layoutWall = function (keep) {
  var S = this.S, W = S.W, margin = 22, gap = 10;
  var cols = Math.max(4, Math.min(6, Math.floor((W - margin * 2 + gap) / 128)));
  var bw = (W - margin * 2 - gap * (cols - 1)) / cols, bh = S.H > W ? 54 : W > 1200 ? 46 : 40; // 휴대폰은 글자가 작아지지 않게 벽돌을 크게
  var top = S.boss ? 96 : 44;
  S.top = top; S.bw = bw; S.bh = bh;
  // 맨 위 돌 줄
  var stones = [];
  var sw = (W - margin * 2 - 6 * (cols * 2 - 1)) / (cols * 2);
  if (!keep) {
    for (var c = 0; c < cols * 2; c++) if (Math.random() < 0.8) stones.push({ kind: 'stone', alive: true, hit: 0, jig: 0, col: c, tint: Math.floor(Math.random() * 3), gem: false });
    // 보석 돌 1~2개: 깨면 꼭 캡슐이 떨어져요
    for (var gi = 0; gi < 1 + (Math.random() < 0.5 ? 1 : 0) && stones.length; gi++) stones[Math.floor(Math.random() * stones.length)].gem = true;
  } else stones = S.bricks.filter(function (b) { return b.kind === 'stone' && b.col < cols * 2; });
  stones.forEach(function (s) { s.x = margin + s.col * (sw + 6); s.ry = 0; s.w = sw; s.h = 22; });
  // 낱말 벽돌: 엇갈려 놓아 사이로 공이 지나가요
  var words = S.bricks.filter(function (b) { return b.kind === 'word'; }), slot = 0, row = 0, placed = 0;
  var wordsAlive = words; var rows = [];
  if (S.ri === 0 && words.length <= cols - 1) { // 첫 판: 한 줄로 고르게 놓아 모든 벽돌을 아래에서 바로 맞힐 수 있게
    var step = words.length > 1 ? (W - margin * 2 - bw) / (words.length - 1) : 0;
    words.forEach(function (w, i) { w.x = words.length > 1 ? margin + i * step : (W - bw) / 2; w.ry = 40; w.w = bw; w.h = bh; w.row = 0; });
    placed = words.length; row = 1;
  }
  while (placed < wordsAlive.length && row < 12) {
    for (var cc = 0; cc < cols && placed < wordsAlive.length; cc++) {
      if ((cc + row) % 2 !== 0) continue;
      var w = wordsAlive[placed++]; w.x = margin + cc * (bw + gap); w.ry = 40 + row * (bh + 24); w.w = bw; w.h = bh; w.row = row;
    }
    row++;
  }
  S.wallRows = row;
  S.bricks = stones.concat(words);
  var bottom0 = top + 40 + row * (bh + 24);
  S.wallDist = Math.max(40, S.dangerY - bottom0);
  var need = S.item.needIdx.length;
  var T = (S.g === 4 ? 26 + 9 * need : 22 + 8.5 * need) * (S.boss ? (S.g === 4 ? 0.9 : 1) : 1) * (S.phase === 'redo' ? 1.15 : 1) * 0.76; // 겨눈 공이 막히지 않게 된 만큼 벽은 조금 빨리 내려와요
  var wide = Math.min(1, Math.sqrt(845 / W)); // 아주 넓은 화면은 공이 멀리 오가서 조금 가볍게
  S.wallV = S.wallDist / T * (S.H > W ? 1 : wide);
  S.thud = S.wallDist * (S.H > W ? (S.g === 4 ? 0.83 : 0.78) : wide) * (S.g === 4 ? 0.165 + 0.66 / need : 0.135 + 0.54 / need); // 틀린 낱말 하나에 벽이 쿵 내려오는 만큼
};
/* 새 문장의 벽돌을 다 읽을 시간(초). 그동안 공은 패들에서 기다리고 벽은 멈춰 있어요 */
P.readTime = function () {
  var S = this.S, en = 0; S.bricks.forEach(function (b) { if (b.alive && b.kind === 'word') en += b.face.replace(/[^A-Za-z]/g, '').length; });
  return Math.min(10, 1.5 + en / 6 + ((S.item.ko || '').match(/[가-힣]/g) || []).length / 9);
};
P.newBall = function () {
  var S = this.S;
  S.balls = [{ x: S.pad.x, y: S.pad.y - 12, vx: 0, vy: 0, r: 10, stuck: true, tr: [] }];
  S.state = 'serve'; S.serveT = 0;
};
P.launch = function (auto) {
  var S = this.S; if (S.state !== 'serve' || S.over) return;
  var b = S.balls[0]; if (!b || !b.stuck) return;
  var sp = this.curSpeed(); S.aimA = this.aimAt(b.x, b.y, S.aimA).a;
  b.stuck = false; b.fresh = (auto !== true || S.still > 8) && this.reach(b); b.air = 0; b.seen = null; b.thru = false; b.vx = Math.sin(S.aimA) * sp; b.vy = -Math.cos(S.aimA) * sp;
  S.state = 'play'; S.readT = 0; this.hook('sfx', 'launch');
  if (S.tut && S.idx <= 1) S.tutT = 14;
};
P.curSpeed = function () { var S = this.S; return S.speed * S.hk * (S.slowT > 0 ? 0.72 : 1); };

/* ---------------- 입력 ---------------- */
P.pointTo = function (x) { this.S.pad.tx = x; this.S.still = Math.min(0, this.S.still); this.S.hand = true; };
P.key = function (k, down) { this.S.keys[k] = down; this.S.still = Math.min(0, this.S.still); this.S.hand = true; if (down && (k === ' ' || k === 'ArrowUp' || k === 'Enter')) this.launch(); };

/* ---------------- 한 틱 ---------------- */
P.update = function (dt) {
  var S = this.S; if (S.over && S.state !== 'end') return;
  dt = Math.min(dt, 0.05) * S.fast;
  var steps = Math.max(1, Math.ceil(dt / 0.012));
  var h = dt / steps;
  for (var i = 0; i < steps; i++) this.step(h);
};
P.step = function (dt) {
  var S = this.S;
  S.t += dt;
  for (var i = S.timers.length - 1; i >= 0; i--) if (S.timers[i].t <= S.t) { var f = S.timers[i].fn; S.timers.splice(i, 1); f(); }
  if (S.over) return;
  var p = S.pad;
  // 효과 시간
  if (p.wideT > 0) p.wideT -= dt; if (p.smallT > 0) p.smallT -= dt; if (S.slowT > 0) { S.slowT -= dt; if (S.slowT <= 0) this.setSpeedAll(); }
  if (S.hintT > 0) S.hintT -= dt; if (S.tutT > 0) S.tutT -= dt;
  var tw = this.padW(); p.w += (tw - p.w) * Math.min(1, dt * 10);
  // 봇
  if (S.bot) this.botStep(dt);
  // 패들 이동
  var kv = (S.keys.ArrowLeft || S.keys.a ? -1 : 0) + (S.keys.ArrowRight || S.keys.d ? 1 : 0);
  // 8초 넘게 손을 떼면 벽이 빨리 내려와요
  S.still = kv ? 0 : S.still + dt; var rush = S.still > 8 ? 8 : 1;
  if (kv) { p.tx = null; p.x += kv * 760 * dt; }
  else if (p.tx != null) { var dx = p.tx - p.x, mx = (S.bot ? S.bot.spd : 2400) * dt; p.x += Math.max(-mx, Math.min(mx, dx)); }
  p.x = Math.max(24, Math.min(S.W - 24, p.x)); // 구석에 떨어진 공도 어느 쪽으로든 보낼 수 있게 화면 끝까지 가요
  // 서브
  if (S.state === 'serve') {
    S.serveT += dt; S.aimA = Math.sin(S.serveT * 1.9) * 52 * DEG;
    var b0 = S.balls[0]; if (b0) { b0.x = p.x; b0.y = p.y - b0.r - 1; }
    if (S.serveT > (rush > 1 ? 1.2 : Math.max(S.tut && S.idx === 0 ? 7 : 3.6, S.readT))) this.launch(true); // 저절로 나간 공은 고른 것으로 치지 않아요
  }
  // 벽 내려오기
  if (S.state === 'play' || S.state === 'serve') {
    if (S.wallIn > 0) S.wallIn = Math.max(0, S.wallIn - dt * 2.2);
    S.wallY += S.wallV * dt * rush * (S.state !== 'serve' ? 1 : S.serveT < S.readT && rush === 1 ? 0 : 0.5);
    if (S.drop > 0) { var dr = Math.min(S.drop, S.wallDist * 0.7 * dt); S.drop -= dr; S.wallY += dr; }
    var bot = this.wallBottom();
    if (bot >= S.dangerY && S.state === 'play') {
      S.wallY -= S.wallDist * 0.5; S.drop = 0; S.lost++; this.loseHeart('벽이 내려왔어요!');
    }
  }
  // 공
  if (S.state === 'play') {
    for (var bi = S.balls.length - 1; bi >= 0; bi--) {
      var b = S.balls[bi];
      b.x += b.vx * dt; b.y += b.vy * dt; b.air = (b.air || 0) + dt;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); this.wallTick(); }
      if (b.x > S.W - b.r) { b.x = S.W - b.r; b.vx = -Math.abs(b.vx); this.wallTick(); }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy); b.fresh = false; this.wallTick(); }
      if (b.vy > 0 && b.y + b.r >= p.y && b.y - b.r <= p.y + p.h && b.x >= p.x - p.w / 2 - b.r && b.x <= p.x + p.w / 2 + b.r) this.padHit(b);
      else this.brickHit(b);
      if (S.boss && S.boss.hp > 0) this.bossHit(b);
      // 너무 눕지 않게
      var sp = Math.hypot(b.vx, b.vy);
      var mv = b.air > 5 ? 0.65 : 0.28; // 오래 못 내려온 공은 더 세워서 빨리 내려와요
      if (Math.abs(b.vy) < sp * mv) { b.vy = (b.vy < 0 ? -1 : 1) * sp * (mv + 0.02); b.vx = (b.vx < 0 ? -1 : 1) * Math.sqrt(Math.max(0, sp * sp - b.vy * b.vy)); }
      if (b.y - b.r > S.H) { S.balls.splice(bi, 1); }
    }
    if (!S.balls.length) { S.lost++; this.loseHeart('공을 놓쳤어요'); }
  }
  // 캡슐
  for (var ci = S.caps.length - 1; ci >= 0; ci--) {
    var c = S.caps[ci]; c.y += 150 * dt;
    if (c.y + 12 >= p.y && c.y - 12 <= p.y + p.h && Math.abs(c.x - p.x) <= p.w / 2 + 16) { this.takeCap(c); S.caps.splice(ci, 1); }
    else if (c.y > S.H + 20) S.caps.splice(ci, 1);
  }
  // 대장
  if (S.boss) this.bossStep(dt);
  // 효과
  for (var k = S.parts.length - 1; k >= 0; k--) { var q = S.parts[k]; q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 520 * dt; if (q.t <= 0) S.parts.splice(k, 1); }
  for (var m = S.texts.length - 1; m >= 0; m--) { var tx = S.texts[m]; tx.t -= dt; tx.y -= 40 * dt; if (tx.t <= 0) S.texts.splice(m, 1); }
  S.bricks.forEach(function (br) { if (br.jig > 0) br.jig -= dt; if (br.glow > 0) br.glow -= dt; if (br.red > 0) br.red -= dt; if (br.dieT > 0) br.dieT -= dt; });
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 30);
  if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.5);
};
P.wallTick = function () { this.hook('sfx', 'wall'); };
P.wallBottom = function () {
  var S = this.S, mx = 0;
  S.bricks.forEach(function (b) { if (b.alive && b.kind === 'word') mx = Math.max(mx, b.ry + b.h); });
  return S.top + S.wallY - S.wallIn * 260 + mx;
};
P.by = function (b) { var S = this.S; return S.top + S.wallY - S.wallIn * 260 + b.ry; };
/* 이쪽으로 보내면 처음 맞을 낱말 벽돌. 벽돌 사이 틈이면 6도 안의 가장 가까운 낱말로 곧장 가요 */
P.aimAt = function (x, y, a) {
  var S = this.S, self = this, hit = null, hy = -1e9, near = null, nd = 6 * DEG, r = 10, span = S.W - 2 * r;
  S.bricks.forEach(function (o) {
    if (!o.alive || o.kind !== 'word') return;
    var yb = self.by(o) + o.h, h = y - yb; if (h < 30) return;
    var u = (x + Math.tan(a) * h - r) % (2 * span); if (u < 0) u += 2 * span;
    var px = r + (u > span ? 2 * span - u : u);
    if (px > o.x - 6 && px < o.x + o.w + 6) { if (yb > hy) { hy = yb; hit = o; } return; }
    var na = Math.atan2((px < o.x ? o.x + 14 : o.x + o.w - 14) - x, h), d = Math.abs(na - a);
    if (d < nd) { nd = d; near = { o: o, a: na }; }
  });
  return hit ? { o: hit, a: a } : near || { o: null, a: a };
};
P.padHit = function (b) {
  var S = this.S, p = S.pad;
  var off = Math.max(-1, Math.min(1, (b.x - p.x) / (p.w / 2)));
  var a = this.aimAt(b.x, p.y - b.r, off * MAXA).a, sp = this.curSpeed();
  b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp; b.y = p.y - b.r; b.fresh = this.reach(b); b.air = 0; b.seen = null; b.thru = false;
  p.bump = 0.15;
  this.hook('sfx', 'pad');
  if (S.bot) S.bot.tgt = null;
};
/* 찾는 낱말이 패들로 보낼 수 없는 자리에 있으면, 다른 낱말에 맞아도 고른 것으로 치지 않아요 */
P.reach = function (b) {
  var S = this.S, ex = this.expect(), self = this; if (!ex) return false;
  return S.bricks.some(function (o) { if (!o.alive || o.kind !== 'word' || o.face !== ex.face) return false; var gap = Math.max(0, o.x - b.x, b.x - o.x - o.w); return Math.atan2(gap, b.y - self.by(o) - o.h) < 50 * DEG; });
};
P.setSpeedAll = function () { var sp = this.curSpeed(); this.S.balls.forEach(function (b) { var v = Math.hypot(b.vx, b.vy) || 1; b.vx *= sp / v; b.vy *= sp / v; }); };
/* 벽돌 위에서 5초 넘게 튕기고만 있는 공은 내려올 때 낱말 벽돌을 지나가요 */
function ghostBall(b) { return b.air > 5 && b.vy > 0; }
P.aimed = function (b) {
  var S = this.S, ex = this.expect(), self = this; if (!ex || b.vy >= 0) return false;
  return S.bricks.some(function (o) { if (!o.alive || o.kind !== 'word' || o.face !== ex.face) return false; var y = self.by(o) + o.h; if (y > b.y) return false; var x = b.x + b.vx * (y - b.y) / b.vy; return x > o.x - b.r && x < o.x + o.w + b.r; });
};
P.brickHit = function (b) {
  var S = this.S;
  for (var i = 0; i < S.bricks.length; i++) {
    var br = S.bricks[i]; if (!br.alive) continue;
    if (br.kind === 'word' && ghostBall(b)) continue;
    var y0 = this.by(br);
    var cx = Math.max(br.x, Math.min(b.x, br.x + br.w)), cy = Math.max(y0, Math.min(b.y, y0 + br.h));
    var dx = b.x - cx, dy = b.y - cy;
    if (dx * dx + dy * dy > b.r * b.r) continue;
    // 찾는 낱말로 곧장 보낸 공은 앞을 막은 다른 낱말을 뚫고 가요(흔들리기만)
    if (br.kind === 'word') {
      var ex = this.expect(); if (!ex) continue;
      if (b.fresh) b.thru = this.aimed(b);
      if (b.thru && br.face !== ex.face) { if (!b.seen) b.seen = []; if (b.seen.indexOf(br) < 0) { b.seen.push(br); br.jig = 0.35; this.burst(b.x, b.y, '#fff3b0', 5, 0.6); this.hook('sfx', 'notyet'); } continue; }
    }
    // 튕기기
    var ox = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r)), oy = Math.min(b.y + b.r - y0, y0 + br.h - (b.y - b.r));
    if (ox < oy) { b.vx = b.x < br.x + br.w / 2 ? -Math.abs(b.vx) : Math.abs(b.vx); b.x += b.vx > 0 ? ox : -ox; }
    else { b.vy = b.y < y0 + br.h / 2 ? -Math.abs(b.vy) : Math.abs(b.vy); b.y += b.vy > 0 ? oy : -oy; }
    this.onBrick(br, y0, b);
    return;
  }
};
P.burst = function (x, y, col, n, pow) {
  var S = this.S;
  for (var i = 0; i < n; i++) { var a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 260) * (pow || 1); S.parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, t: 0.5 + Math.random() * 0.5, c: col, s: 3 + Math.random() * 5 }); }
};
P.say = function (x, y, txt, col, big) { this.S.texts.push({ x: x, y: y, s: txt, c: col || '#fff', t: big ? 1.3 : 0.9, big: big }); };
P.onBrick = function (br, y0, ball) {
  var S = this.S, it = S.item, cx = br.x + br.w / 2, cy = y0 + br.h / 2;
  if (br.kind === 'stone') {
    if (ball) ball.fresh = false;
    br.alive = false; S.score += 5; this.burst(cx, cy, '#b9a68f', 10); this.hook('sfx', 'stone');
    if (br.gem) { this.burst(cx, cy, '#7cf7ff', 18, 1.2); this.say(cx, cy, '반짝!', '#aef6ff'); }
    if (br.gem || Math.random() < 0.2) {
      var types = ['wide', 'slow', 'hint', 'wide', 'hint']; if (S.hearts < S.maxHearts) types.push('heart', 'heart');
      S.caps.push({ x: cx, y: cy, k: types[Math.floor(Math.random() * types.length)] });
    }
    return;
  }
  var ex = this.expect(); if (!ex) return;
  var fresh = ball ? ball.fresh : true; if (ball) ball.fresh = false;
  if (br.face === ex.face) {
    br.alive = false; br.dieT = 0.4; S.miss = 0;
    var idx = it.needIdx[it.pos]; it.filled[idx] = true; it.pos++;
    S.combo++; S.best = Math.max(S.best, S.combo); S.score += 20 + 10 * Math.min(S.combo, 10);
    this.burst(cx, cy, '#ffe066', 22, 1.2); S.shake = Math.max(S.shake, 4); S.flash = 0.25;
    this.say(cx, cy - 10, S.combo >= 3 ? 'x' + S.combo : '+' + (20 + 10 * Math.min(S.combo, 10)), '#fff6a8', S.combo >= 3);
    this.hook('good', br, { x: cx, y: cy, idx: idx, combo: S.combo });
    if (it.pos >= it.needIdx.length) this.itemDone();
  } else if (!fresh) { // 패들에서 보낸 뒤 처음 맞힌 벽돌만 '고른 것'으로 쳐요. 튕겨 다니다 스친 것은 벌이 없어요
    br.jig = 0.35; this.hook('sfx', 'wall');
  } else { // 틀린 낱말이나 차례가 아닌 낱말을 고르면 벽이 쿵 내려와요
    var later = !br.dis && this.laterNeed(br.face);
    it.wrong++; S.wrong++; S.miss++; S.combo = 0; S.score = Math.max(0, S.score - 10);
    S.drop += S.thud; S.shake = 12;
    var en = it.kind === 'qa' ? it.ans : it.say; if (!S.again.some(function (x) { return x.en === en; })) S.again.push({ en: en, ko: it.ko });
    if (later) br.jig = 0.35; else { br.alive = false; br.red = 0.5; br.dieT = 0.4; }
    this.burst(cx, cy, '#ff5d5d', 16);
    this.say(cx, cy - 8, later ? '아직!' : '앗!', '#ffb3b3', true);
    // 같은 자리에서 세 번 틀리면 맞는 벽돌을 잠깐 보여 줘요
    if (S.miss % 3 === 0) S.bricks.forEach(function (o) { if (o.alive && o.face === ex.face) o.glow = 2.4; });
    if (it.wrong === 1 && S.phase === 'main' && S.redo.indexOf(it) < 0 && S.redo.length < 3) S.redo.push(it);
    this.hook('bad', br, { x: cx, y: cy, want: ex.face });
    if (later) { var li = -1; for (var k = it.pos + 1; k < it.needIdx.length; k++) if (it.tokens[it.needIdx[k]].face === br.face) { li = it.needIdx[k]; break; } this.hook('notyet', br, { idx: li }); }
  }
};
P.laterNeed = function (f) { var it = this.S.item; for (var k = it.pos + 1; k < it.needIdx.length; k++) if (it.tokens[it.needIdx[k]].face === f) return true; return false; };
P.itemDone = function () {
  var S = this.S, it = S.item, self = this;
  S.state = 'clear'; S.done++;
  if (it.wrong === 0) { S.learned[it.key] = 1; if (it.redo) S.redoOk++; else S.firstOk++; }
  var bonus = 50 + (it.wrong ? 0 : 50); S.score += bonus;
  var rescue = S.hearts === 1 && S.hearts < S.maxHearts; if (rescue) S.hearts++;
  // 남은 벽돌 연쇄 폭발
  var rest = S.bricks.filter(function (b) { return b.alive; });
  rest.forEach(function (b, i) { self.after(0.05 + i * 0.035, function () { if (!b.alive) return; b.alive = false; var y = self.by(b); self.burst(b.x + b.w / 2, y + b.h / 2, b.kind === 'stone' ? '#b9a68f' : '#9bd1ff', 8); self.hook('sfx', 'pop'); }); });
  S.balls.forEach(function (b) { b.vx = 0; b.vy = 0; });
  S.flash = 0.8; S.shake = 6;
  if (S.boss) { S.boss.hp--; S.boss.hitT = 0.6; this.burst(S.boss.x, 50, '#ff9f1c', 30, 1.4); if (S.boss.hp <= 0) S.boss.dieT = 1.2; }
  this.hook('done', it, { bonus: bonus, rescue: rescue });
  this.after(S.auto ? 0.6 : 1.7, function () { self.nextItem(); });
};
P.loseHeart = function (why) {
  var S = this.S, self = this;
  S.hearts--; S.combo = 0; S.shake = 14;
  if (S.item && S.item.wrong === 0 && S.phase === 'main') { S.item.wrong = 0.5; if (S.redo.length < 3) S.redo.push(S.item); }
  this.hook('hurt', why);
  if (S.hearts <= 0) { S.state = 'clear'; this.after(0.9, function () { self.finish(false); }); return; }
  this.newBall();
};
P.takeCap = function (c) {
  var S = this.S;
  if (c.k === 'wide') S.pad.wideT = 12;
  if (c.k === 'slow') { S.slowT = 8; this.setSpeedAll(); }
  if (c.k === 'heart') S.hearts = Math.min(S.maxHearts, S.hearts + 1);
  if (c.k === 'hint') S.hintT = 4;
  this.say(c.x, S.pad.y - 30, CAP[c.k].t + '!', CAP[c.k].c, true);
  this.hook('sfx', 'cap');
};
P.bossStep = function (dt) {
  var S = this.S, B = S.boss;
  B.t += dt; B.x = S.W / 2 + Math.sin(B.t * 0.7) * (S.W / 2 - 110);
  if (B.hitT > 0) B.hitT -= dt; if (B.dieT > 0) B.dieT -= dt;
  if (B.hp > 0 && S.state === 'play') {
    B.rockT -= dt;
    if (B.rockT <= 0) { B.rockT = (S.g === 4 ? 10 : 9) + Math.random() * 3; S.rocks.push({ x: B.x, y: 70, vx: (S.pad.x - B.x) / 3.2, vy: 0 }); this.hook('sfx', 'rock'); }
  }
  for (var i = S.rocks.length - 1; i >= 0; i--) {
    var r = S.rocks[i]; r.vy += 160 * dt; r.y += r.vy * dt; r.x += r.vx * dt;
    if (r.y + 14 >= S.pad.y && r.y - 14 <= S.pad.y + S.pad.h && Math.abs(r.x - S.pad.x) <= S.pad.w / 2 + 12) { S.rocks.splice(i, 1); S.pad.smallT = 6; S.shake = 10; this.say(S.pad.x, S.pad.y - 30, '작아졌어요', '#ffb3b3', true); this.hook('sfx', 'bad'); }
    else if (r.y > S.H + 20) S.rocks.splice(i, 1);
  }
};
P.bossHit = function (b) {
  var B = this.S.boss, bx = B.x - 90, by = 14, bw = 180, bh = 66;
  var cx = Math.max(bx, Math.min(b.x, bx + bw)), cy = Math.max(by, Math.min(b.y, by + bh));
  if ((b.x - cx) * (b.x - cx) + (b.y - cy) * (b.y - cy) > b.r * b.r) return;
  b.vy = Math.abs(b.vy); b.fresh = false; b.y = by + bh + b.r; B.hitT = Math.max(B.hitT, 0.15); this.hook('sfx', 'boss');
};
P.finish = function (win) {
  var S = this.S; if (S.over) return;
  S.over = true; S.win = win; S.state = 'end';
  var pen = S.lost + S.wrong * 0.12;
  S.stars = win ? (pen <= 1.5 ? 3 : pen <= 3.5 ? 2 : 1) : 0;
  this.hook('end', win);
};

/* ---------------- 자동 시험 봇 ---------------- */
P.botStep = function (dt) {
  var S = this.S, B = S.bot, p = S.pad;
  var m = B.mode;
  var hand = m === 'mid' || m === 'guess' || m === 'light';
  B.spd = (m === 'good' ? 1100 : hand ? 620 : 330) * Math.max(1, S.W / 845);
  if (m === 'idle') { p.tx = null; return; }
  S.still = Math.min(0, S.still); S.hand = true;
  if (S.state === 'serve') {
    var tg0 = this.botTarget(); var want = tg0 ? Math.atan2(tg0.x - p.x, p.y - tg0.y) : 0;
    p.tx = S.W / 2 + (m === 'bad' ? (Math.random() - 0.5) * 200 : 0);
    if (S.serveT > 0.4 && Math.abs(S.aimA - Math.max(-52 * DEG, Math.min(52 * DEG, want))) < 0.06) this.launch();
    return;
  }
  if (S.state !== 'play') return;
  // 가장 먼저 내려오는 공
  var ball = null; S.balls.forEach(function (b) { if (b.vy > 0 && (!ball || b.y > ball.y)) ball = b; });
  if (!ball) { p.tx = S.W / 2; return; }
  var lx = this.landX(ball);
  if (B.tgt == null || B.ballY == null || ball.y < B.ballY) { B.tgt = this.botTarget(); B.err = hand ? (Math.random() - 0.5) * 0.5 : m === 'bad' ? (Math.random() - 0.5) * 2.6 : (Math.random() - 0.5) * 0.12; }
  B.ballY = ball.y;
  var off = 0;
  if (B.tgt) { var a = Math.atan2(B.tgt.x - lx, p.y - B.tgt.y); off = Math.max(-0.9, Math.min(0.9, a / MAXA)); }
  p.tx = lx - (off + B.err) * p.w / 2;
};
P.landX = function (ball) { // 떨어지는 자리 예측(옆벽 반사)
  var S = this.S, t = (S.pad.y - ball.r - ball.y) / ball.vy, lx = ball.x + ball.vx * t, r = ball.r;
  var span = S.W - 2 * r, u = (lx - r) % (2 * span); if (u < 0) u += 2 * span; return r + (u > span ? 2 * span - u : u);
};
P.botTarget = function () {
  var S = this.S, m = S.bot.mode, ex = this.expect(), self = this;
  var alive = S.bricks.filter(function (b) { return b.alive && b.kind === 'word'; });
  var pick = null;
  if (ex && m === 'light' && S.hintT > 0) m = 'good';
  if (m === 'light') alive.forEach(function (b) { if (b.glow > 0) pick = b; });
  if (ex && (m === 'good' || (m === 'mid' && Math.random() < 0.8))) alive.forEach(function (b) { if (b.face === ex.face && !pick) pick = b; });
  if (!pick && alive.length) pick = alive[Math.floor(Math.random() * alive.length)];
  return pick ? { x: pick.x + pick.w / 2, y: self.by(pick) + pick.h } : null;
};

/* ---------------- 그리기 ---------------- */
function rr(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
var BG = { stars: null };
P.draw = function (c, sc, dpr) {
  var S = this.S, W = S.W, H = S.H, g6 = S.g === 6;
  c.setTransform(sc * dpr, 0, 0, sc * dpr, 0, 0);
  var sx = 0, sy = 0; if (S.shake > 0) { sx = (Math.random() - 0.5) * S.shake; sy = (Math.random() - 0.5) * S.shake; }
  c.save(); c.translate(sx, sy);
  this.drawBg(c, W, H, g6);
  // 위험선
  var wb = this.wallBottom(), near = Math.max(0, Math.min(1, 1 - (S.dangerY - wb) / 120));
  c.strokeStyle = 'rgba(255,' + Math.round(200 - near * 140) + ',' + Math.round(120 - near * 80) + ',' + (0.25 + near * 0.6) + ')';
  c.setLineDash([14, 10]); c.lineWidth = 3; c.beginPath(); c.moveTo(0, S.dangerY); c.lineTo(W, S.dangerY); c.stroke(); c.setLineDash([]);
  if (near > 0.5) { c.fillStyle = 'rgba(255,60,60,' + (0.12 * near * (0.6 + 0.4 * Math.sin(S.t * 10))) + ')'; c.fillRect(0, S.dangerY, W, H - S.dangerY); }
  // 대장
  if (S.boss) this.drawBoss(c);
  // 벽돌
  var ex = this.expect(), help = S.hintT > 0;
  for (var i = 0; i < S.bricks.length; i++) {
    var b = S.bricks[i]; if (!b.alive) continue;
    var y = this.by(b), jx = b.jig > 0 ? Math.sin(b.jig * 60) * 4 : 0;
    if (b.kind === 'stone') { this.drawStone(c, b.x + jx, y, b.w, b.h, b); continue; }
    var lit = b.glow > 0 || (help && ex && b.face === ex.face);
    this.drawWord(c, b, b.x + jx, y, lit, g6);
  }
  // 캡슐
  S.caps.forEach(function (cp) {
    var k = CAP[cp.k]; c.fillStyle = k.c; rr(c, cp.x - 22, cp.y - 11, 44, 22, 11); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; rr(c, cp.x - 18, cp.y - 9, 36, 7, 4); c.fill();
    c.fillStyle = '#1b1b3a'; c.font = 'bold 13px "Malgun Gothic",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k.t, cp.x, cp.y + 1);
  });
  // 돌덩이
  S.rocks.forEach(function (r) { c.fillStyle = '#6b4f3a'; c.beginPath(); c.arc(r.x, r.y, 14, 0, 7); c.fill(); c.fillStyle = '#8d6e57'; c.beginPath(); c.arc(r.x - 4, r.y - 4, 6, 0, 7); c.fill(); });
  // 서브 조준선
  if (S.state === 'serve' && S.balls[0]) {
    var b0 = S.balls[0]; c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3; c.setLineDash([4, 9]);
    c.beginPath(); c.moveTo(b0.x, b0.y); c.lineTo(b0.x + Math.sin(S.aimA) * 170, b0.y - Math.cos(S.aimA) * 170); c.stroke(); c.setLineDash([]);
    this.drawAim(c, this.aimAt(b0.x, b0.y, S.aimA).o);
  }
  // 받을 자리 안내선: 지금 패들로 받으면 공이 어디로 갈지
  var self = this;
  if (S.state === 'play') S.balls.forEach(function (b) {
    if (b.vy <= 0 || b.y < S.H * 0.3) return;
    var lx = self.landX(b), off = (lx - S.pad.x) / (S.pad.w / 2);
    if (Math.abs(off) > 1.05) return;
    var T = self.aimAt(lx, S.pad.y - b.r, Math.max(-1, Math.min(1, off)) * MAXA), a = T.a, L = S.g === 4 ? 210 : 150;
    self.drawAim(c, T.o);
    for (var k = 1; k <= 9; k++) { var d = k / 9; c.fillStyle = 'rgba(255,255,255,' + (0.55 * (1 - d)) + ')'; c.beginPath(); c.arc(lx + Math.sin(a) * L * d, S.pad.y - Math.cos(a) * L * d, 3.2, 0, 7); c.fill(); }
  });
  // 패들
  this.drawPad(c);
  if (S.tut && ((S.state === 'serve' && S.idx === 0) || S.tutT > 0)) this.drawTut(c);
  // 공
  var sk = S.skin;
  S.balls.forEach(function (b) {
    b.tr.push([b.x, b.y]); if (b.tr.length > 10) b.tr.shift();
    for (var k = 0; k < b.tr.length; k++) { var a = k / b.tr.length; c.fillStyle = 'rgba(' + (b.thru ? '255,214,70,' + a * 0.75 : sk.trail + ',' + a * 0.35) + ')'; c.beginPath(); c.arc(b.tr[k][0], b.tr[k][1], b.r * (0.4 + a * 0.6), 0, 7); c.fill(); }
    var gr = c.createRadialGradient(b.x - 3, b.y - 3, 1, b.x, b.y, b.r); gr.addColorStop(0, '#fff'); gr.addColorStop(1, sk.ball === '#ffffff' ? '#cfd8ff' : sk.ball);
    c.globalAlpha = ghostBall(b) ? 0.55 : 1;
    c.fillStyle = gr; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.5; c.stroke(); c.globalAlpha = 1;
  });
  // 입자·글자
  S.parts.forEach(function (q) { c.globalAlpha = Math.min(1, q.t * 2); c.fillStyle = q.c; c.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); });
  c.globalAlpha = 1;
  S.texts.forEach(function (t) {
    c.globalAlpha = Math.min(1, t.t * 2); c.font = (t.big ? 'bold 30px' : 'bold 22px') + ' "Malgun Gothic",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 5; c.strokeStyle = 'rgba(20,20,50,.7)'; c.strokeText(t.s, t.x, t.y); c.fillStyle = t.c; c.fillText(t.s, t.x, t.y);
  });
  c.globalAlpha = 1;
  c.restore();
  if (S.flash > 0) { c.fillStyle = 'rgba(255,255,230,' + (S.flash * 0.25) + ')'; c.fillRect(0, 0, W, H); }
};
P.drawBg = function (c, W, H, g6) {
  var S = this.S, t = S.t;
  var gr = c.createLinearGradient(0, 0, 0, H);
  if (g6) { gr.addColorStop(0, '#0b1033'); gr.addColorStop(0.6, '#1d1f5e'); gr.addColorStop(1, '#3a1d5e'); }
  else { gr.addColorStop(0, '#2a3f8f'); gr.addColorStop(0.55, '#6a5acd'); gr.addColorStop(1, '#ff9e7a'); }
  c.fillStyle = gr; c.fillRect(0, 0, W, H);
  if (!BG.stars) { BG.stars = []; for (var i = 0; i < 90; i++) BG.stars.push([Math.random(), Math.random(), Math.random()]); }
  BG.stars.forEach(function (s) { var a = 0.3 + 0.5 * Math.abs(Math.sin(t * (0.5 + s[2]) + s[0] * 9)); c.fillStyle = 'rgba(255,255,255,' + a * (g6 ? 1 : 0.6) + ')'; c.fillRect(s[0] * W, s[1] * H * 0.7, 2 + s[2] * 1.5, 2 + s[2] * 1.5); });
  if (g6) { // 바닥 격자
    c.strokeStyle = 'rgba(120,200,255,.18)'; c.lineWidth = 1;
    var hy = H * 0.72;
    for (var x = -10; x <= 10; x++) { c.beginPath(); c.moveTo(W / 2 + x * 40, hy); c.lineTo(W / 2 + x * 160, H); c.stroke(); }
    for (var k = 0; k < 6; k++) { var yy = hy + Math.pow((k + (t * 0.6) % 1) / 6, 1.8) * (H - hy); c.beginPath(); c.moveTo(0, yy); c.lineTo(W, yy); c.stroke(); }
  } else { // 언덕과 성 그림자
    c.fillStyle = 'rgba(60,40,110,.55)';
    c.beginPath(); c.moveTo(0, H); for (var xx = 0; xx <= W; xx += 20) c.lineTo(xx, H - 70 - Math.sin(xx / 140 + 1) * 26 - Math.sin(xx / 57) * 8); c.lineTo(W, H); c.fill();
    c.fillStyle = 'rgba(40,25,80,.6)';
    c.beginPath(); c.moveTo(0, H); for (var x2 = 0; x2 <= W; x2 += 20) c.lineTo(x2, H - 36 - Math.sin(x2 / 90 + 3) * 14); c.lineTo(W, H); c.fill();
    c.fillStyle = 'rgba(255,255,255,.12)';
    for (var cl = 0; cl < 4; cl++) { var cx = ((cl * 310 + t * 12) % (W + 200)) - 100, cy = 120 + cl * 37 % 90; c.beginPath(); c.ellipse(cx, cy, 70, 18, 0, 0, 7); c.ellipse(cx + 40, cy - 10, 44, 16, 0, 0, 7); c.fill(); }
  }
};
var STONE = [['#7d6b5d', '#a08b78'], ['#6b6f7d', '#9298a8'], ['#7a5f6b', '#a5838f']];
P.drawStone = function (c, x, y, w, h, b) {
  var col = STONE[(b && b.tint) || 0];
  if (b && b.gem) { var t = this.S.t; c.save(); c.shadowColor = '#7cf7ff'; c.shadowBlur = 12 + 6 * Math.sin(t * 5 + x); var gr = c.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, '#b8fbff'); gr.addColorStop(1, '#3aa6c9'); c.fillStyle = gr; rr(c, x, y, w, h, 6); c.fill(); c.restore();
    c.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * Math.sin(t * 7 + x)) + ')'; c.beginPath(); c.moveTo(x + w * 0.7, y + 4); c.lineTo(x + w * 0.74, y + h / 2); c.lineTo(x + w * 0.7, y + h - 4); c.lineTo(x + w * 0.66, y + h / 2); c.closePath(); c.fill(); return; }
  c.fillStyle = col[0]; rr(c, x, y, w, h, 6); c.fill();
  c.fillStyle = col[1]; rr(c, x + 2, y + 2, w - 4, h * 0.45, 5); c.fill();
  c.strokeStyle = 'rgba(40,30,20,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + w * 0.3, y + 3); c.lineTo(x + w * 0.42, y + h * 0.6); c.lineTo(x + w * 0.36, y + h - 3); c.stroke();
};
P.drawWord = function (c, b, x, y, lit, g6) {
  var S = this.S;
  var col = g6 ? ['#5ad1ff', '#2a6bd6'] : ['#ffcf5c', '#f08a24'];
  if (b.red > 0) col = ['#ff8080', '#c0392b'];
  if (lit) { c.save(); c.shadowColor = '#fff59d'; c.shadowBlur = 24 + 10 * Math.sin(S.t * 12); }
  var gr = c.createLinearGradient(0, y, 0, y + b.h); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]);
  c.fillStyle = gr; rr(c, x, y, b.w, b.h, 10); c.fill();
  if (lit) { c.restore(); c.strokeStyle = '#fffbd0'; c.lineWidth = 4; rr(c, x, y, b.w, b.h, 10); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,.35)'; rr(c, x + 4, y + 3, b.w - 8, b.h * 0.38, 7); c.fill();
  c.fillStyle = 'rgba(0,0,0,.18)'; rr(c, x + 4, y + b.h - 7, b.w - 8, 4, 2); c.fill();
  var fs = (S.item && S.item.letters ? 28 : 23) + (S.H > S.W ? 8 : S.W > 1200 ? 7 : 0);
  c.font = 'bold ' + fs + 'px "Trebuchet MS","Segoe UI",Arial,sans-serif';
  var tw = c.measureText(b.face).width; if (tw > b.w - 14) { fs = Math.floor(fs * (b.w - 14) / tw); c.font = 'bold ' + fs + 'px "Trebuchet MS","Segoe UI",Arial,sans-serif'; }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillStyle = g6 ? '#06204a' : '#4a2300'; c.fillText(b.face, x + b.w / 2, y + b.h / 2 + 1);
};
P.drawPad = function (c) {
  var S = this.S, p = S.pad, sk = S.skin, x = p.x - p.w / 2, y = p.y;
  var bump = p.bump > 0 ? (p.bump -= 0.016, p.bump * 20) : 0;
  var gr = c.createLinearGradient(0, y, 0, y + p.h); gr.addColorStop(0, sk.pad[0]); gr.addColorStop(1, sk.pad[1]);
  c.fillStyle = 'rgba(0,0,0,.25)'; rr(c, x + 3, y + 6, p.w, p.h, 9); c.fill();
  c.fillStyle = gr; rr(c, x, y + bump * 0.2, p.w, p.h, 9); c.fill();
  c.fillStyle = 'rgba(255,255,255,.45)'; rr(c, x + 6, y + 3, p.w - 12, 5, 3); c.fill();
  // 눈(패들 친구)
  var ex = S.balls[0] ? Math.max(-3, Math.min(3, (S.balls[0].x - p.x) / 40)) : 0;
  [-14, 14].forEach(function (o) { c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x + o, y + 10, 5.5, 0, 7); c.fill(); c.fillStyle = '#1b1b3a'; c.beginPath(); c.arc(p.x + o + ex, y + 10, 2.8, 0, 7); c.fill(); });
};
/* 첫 판 안내: 패들 끝에서 비스듬히 나가는 화살표와 공 그림자 */
/* 지금 패들 자리로 받으면 맞을 낱말에 흰 테 */
P.drawAim = function (c, o) {
  if (!o) return; var y = this.by(o);
  c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 4; rr(c, o.x - 4, y - 4, o.w + 8, o.h + 8, 13); c.stroke();
};
P.drawTut = function (c) {
  var S = this.S, p = S.pad, t = S.t, k = (t * 0.8) % 1, pulse = 0.55 + 0.45 * Math.sin(t * 6);
  [-1, 1].forEach(function (sd) {
    var x0 = p.x + sd * p.w * 0.42, y0 = p.y - 6, a = sd * 50 * DEG, L = 120;
    var x1 = x0 + Math.sin(a) * L, y1 = y0 - Math.cos(a) * L;
    c.strokeStyle = 'rgba(255,240,150,' + pulse + ')'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
    var hx = Math.sin(a), hy = -Math.cos(a);
    c.fillStyle = 'rgba(255,240,150,' + pulse + ')'; c.beginPath();
    c.moveTo(x1 + hx * 16, y1 + hy * 16); c.lineTo(x1 - hy * 11, y1 + hx * 11); c.lineTo(x1 + hy * 11, y1 - hx * 11); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,' + (1 - k) + ')'; c.beginPath(); c.arc(x0 + hx * L * k, y0 + hy * L * k, 8, 0, 7); c.fill();
  });
  // 가운데는 곧게
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 4; c.setLineDash([6, 8]); c.beginPath(); c.moveTo(p.x, p.y - 6); c.lineTo(p.x, p.y - 90); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
};
P.drawBoss = function (c) {
  var S = this.S, B = S.boss, x = B.x, y = 14, g6 = S.g === 6;
  if (B.hp <= 0 && B.dieT <= 0) return;
  c.save();
  if (B.hp <= 0) { c.globalAlpha = Math.max(0, B.dieT / 1.2); c.translate(x, y + 33); c.rotate((1.2 - B.dieT) * 3); c.translate(-x, -y - 33); }
  var hurt = B.hitT > 0 && Math.sin(B.hitT * 50) > 0;
  var col = hurt ? '#fff' : (g6 ? '#9b5de5' : '#8d5a3b');
  // 몸: 큰 벽돌 괴물
  c.fillStyle = col; rr(c, x - 90, y, 180, 66, 14); c.fill();
  c.fillStyle = 'rgba(0,0,0,.18)'; for (var i = 0; i < 3; i++) { c.fillRect(x - 90 + i * 60, y + 32, 2, 34); } c.fillRect(x - 90, y + 32, 180, 2);
  c.fillStyle = hurt ? '#ddd' : (g6 ? '#f15bb5' : '#c97b4a'); rr(c, x - 98, y - 8, 30, 22, 6); c.fill(); rr(c, x + 68, y - 8, 30, 22, 6); c.fill();
  // 얼굴
  var look = Math.max(-4, Math.min(4, (S.pad.x - x) / 60));
  [-30, 30].forEach(function (o) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x + o, y + 22, 12, 10, 0, 0, 7); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(x + o + look, y + 24, 5, 0, 7); c.fill(); });
  c.strokeStyle = '#111'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 44, y + 6); c.lineTo(x - 18, y + 12); c.moveTo(x + 44, y + 6); c.lineTo(x + 18, y + 12); c.stroke();
  c.fillStyle = '#2b0f0f'; rr(c, x - 22, y + 42, 44, 12, 5); c.fill(); c.fillStyle = '#fff'; c.fillRect(x - 16, y + 42, 7, 5); c.fillRect(x + 9, y + 42, 7, 5);
  c.restore();
  // 체력
  var w = 220, hx = S.W / 2 - w / 2;
  c.fillStyle = 'rgba(0,0,0,.4)'; rr(c, hx, 84, w, 9, 5); c.fill();
  c.fillStyle = '#ff5d73'; rr(c, hx, 84, w * Math.max(0, B.hp) / B.max, 9, 5); c.fill();
};

root.BE = { Engine: E, SKINS: SKINS };
})(window);
