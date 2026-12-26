/* 문장 벽돌깨기 — 화면·저장·소리·입력 */
(function () {
'use strict';
var $ = function (s) { return document.querySelector(s); };
var qs = new URLSearchParams(location.search);
var KEY = 'sentence-breakout', QG = window.QG, BE = window.BE;
var D = load();
function load() { var d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {} d = d || {}; d.g = d.g === 6 ? 6 : 4; d.u = d.u || 0; d.st = d.st || {}; d.lr = d.lr || {}; d.fails = d.fails || {}; d.skin = d.skin || 0; if (d.snd == null) d.snd = 1; return d; }
function save() { if (G.auto) return; try { localStorage.setItem(KEY, JSON.stringify(qs.has('mute') ? Object.assign({}, D, { snd: SND0 }) : D)); } catch (e) {} }
var G = { screen: 'title', eng: null, auto: null, fast: 1, paused: false, textMode: qs.has('nosound'), noVoice: false };
if (qs.get('auto') !== null) { G.auto = qs.get('auto') || 'good'; G.fast = +qs.get('fast') || 1; }
var SND0 = D.snd; if (qs.has('mute')) D.snd = 0; // 주소로 끈 소리는 저장하지 않아요

/* ---------------- 소리 ---------------- */
var AC = null;
function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } if (AC && AC.state === 'suspended') AC.resume(); return AC; }
function tone(f, d, type, v, slide, delay) {
  if (!D.snd || G.auto) return; var a = ac(); if (!a) return;
  var t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f * slide), t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v || 0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(d, v) {
  if (!D.snd || G.auto) return; var a = ac(); if (!a) return;
  var n = a.createBuffer(1, Math.floor(a.sampleRate * d), a.sampleRate), ch = n.getChannelData(0);
  for (var i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
  var s = a.createBufferSource(), g = a.createGain(), f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
  s.buffer = n; g.gain.value = v || 0.2; s.connect(f); f.connect(g); g.connect(a.destination); s.start();
}
var SCALE = [523, 587, 659, 698, 784, 880, 988, 1047, 1175, 1319];
function sfx(k, combo) {
  if (k === 'pad') tone(220, 0.08, 'square', 0.08, 1.4);
  else if (k === 'wall') tone(330, 0.04, 'triangle', 0.05);
  else if (k === 'stone') { noise(0.12, 0.18); tone(160, 0.08, 'square', 0.05, 0.6); }
  else if (k === 'good') { var f = SCALE[Math.min(SCALE.length - 1, (combo || 1) - 1)]; tone(f, 0.12, 'square', 0.1); tone(f * 1.5, 0.16, 'triangle', 0.08, 1, 0.05); }
  else if (k === 'bad') { tone(180, 0.28, 'sawtooth', 0.12, 0.5); noise(0.15, 0.12); }
  else if (k === 'notyet') tone(700, 0.05, 'sine', 0.06);
  else if (k === 'pop') tone(400 + Math.random() * 500, 0.06, 'triangle', 0.05);
  else if (k === 'done') [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.18, 'triangle', 0.12, 1, i * 0.08); });
  else if (k === 'hurt') { tone(400, 0.4, 'sawtooth', 0.12, 0.3); noise(0.3, 0.15); }
  else if (k === 'cap') { tone(660, 0.1, 'sine', 0.1, 2); tone(990, 0.12, 'sine', 0.08, 1, 0.08); }
  else if (k === 'launch') tone(300, 0.1, 'triangle', 0.08, 2);
  else if (k === 'rock') tone(120, 0.3, 'sawtooth', 0.06, 0.7);
  else if (k === 'boss') tone(140, 0.08, 'square', 0.07);
  else if (k === 'win') [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.25, 'square', 0.09, 1, i * 0.11); });
  else if (k === 'lose') [392, 330, 262].forEach(function (f, i) { tone(f, 0.3, 'triangle', 0.1, 1, i * 0.18); });
}

/* ---------------- 읽어 주기 ---------------- */
var VOICE = null;
function pickVoice() { try { var v = speechSynthesis.getVoices(); VOICE = v.filter(function (x) { return /en[-_]US/i.test(x.lang); })[0] || v.filter(function (x) { return /^en/i.test(x.lang); })[0] || null; } catch (e) {} }
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; setTimeout(function () { pickVoice(); if (!VOICE) G.noVoice = true; }, 2500); } else G.noVoice = true;
/* ask: 학생이 소리 단추를 누른 때. 소리를 껐으면 저절로 읽지 않아요 */
var sayN = 0;
function say(t, ask) {
  if (G.auto || !t || (!D.snd && !ask)) return;
  var my = ++sayN;
  try {
    if (!window.speechSynthesis) { noVoice(); return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; if (VOICE) u.voice = VOICE; u.rate = G.eng && G.eng.S.g === 6 ? 0.88 : 0.78;
    var started = false; u.onstart = function () { started = true; };
    speechSynthesis.speak(u);
    setTimeout(function () { if (my === sayN && !started && !speechSynthesis.speaking && !document.hidden && !G.paused) noVoice(); }, 3000); // 다음 말에 끊긴 것은 세지 않아요
  } catch (e) { noVoice(); }
}
function noVoice() { if (G.noVoice && G.textMode) return; G.noVoice = true; G.textMode = true; if (G.eng) renderPrompt(); }

/* ---------------- 화면 ---------------- */
function show(id) { G.screen = id; document.querySelectorAll('.screen').forEach(function (s) { s.classList.toggle('show', s.id === id); }); if (id === 'game') layout(); if (id === 'title') seeUnit(D.u); }
/* 목록이 길어 넘겨 볼 때, 고른 단원이 보이게 */
function seeUnit(u) { var g = $('#unitGrid'), b = g.querySelector('[data-u="' + u + '"]'); if (!b || g.scrollHeight <= g.clientHeight + 4) return; g.scrollTop += b.getBoundingClientRect().top - g.getBoundingClientRect().top - (g.clientHeight - b.offsetHeight) / 2; }
function setGrade(g) { D.g = g; document.body.className = 'g' + g; save(); }
function sk(g, u) { return g + '-' + u; }
function stars(g, u) { return D.st[sk(g, u)] || []; }
function starSum(g, u) { return stars(g, u).reduce(function (a, b) { return a + (b || 0); }, 0); }
function cleared(g, u) { return stars(g, u).filter(function (s) { return s > 0; }).length; }
function learned(g, u) { return Object.keys(D.lr[sk(g, u)] || {}).length; }
function totalStars() { var t = 0; Object.keys(D.st).forEach(function (k) { D.st[k].forEach(function (s) { t += s || 0; }); }); return t; }
function medal(g, u) {
  var s = stars(g, u), main = [0, 1, 2, 3, 4].every(function (i) { return s[i] > 0; });
  if (main && s[5] > 0 && starSum(g, u) >= 16) return '🥇';
  if (main && starSum(g, u) >= 12) return '🥈';
  if (main) return '🥉';
  return '';
}
function renderTitle() {
  setGrade(D.g);
  document.querySelectorAll('.gb[data-g]').forEach(function (b) { b.classList.toggle('on', +b.dataset.g === D.g); });
  [4, 6].forEach(function (g) { var n = 0; for (var u = 1; u <= 12; u++) if (medal(g, u)) n++; $('#gSub' + g).textContent = n ? '메달 ' + n + '/12' : ''; });
  var h = '';
  QG.units(D.g).forEach(function (U) {
    var ss = starSum(D.g, U.n);
    h += '<button class="uc' + (D.u === U.n ? ' last' : '') + '" data-u="' + U.n + '"><span class="n">' + U.n + '단원</span><span class="t">' + esc(U.title) + '</span><span class="k">' + esc(U.titleKo) + '</span>' +
      (ss ? '<span class="st">★ ' + ss + '</span>' : '') + '<span class="md">' + medal(D.g, U.n) + '</span></button>';
  });
  $('#unitGrid').innerHTML = h;
  var ts = totalStars(), sh = '<span>패들</span>';
  BE.SKINS.forEach(function (s, i) {
    var lock = ts < s.need;
    sh += '<button class="sk' + (D.skin === i ? ' on' : '') + (lock ? ' lock' : '') + '" data-s="' + i + '"><i style="background:linear-gradient(90deg,' + s.pad[0] + ',' + s.pad[1] + ')"></i>' + (lock ? '★' + s.need : s.name) + '</button>';
  });
  $('#skinRow').innerHTML = sh;
  $('#bSound').textContent = D.snd ? '🔊' : '🔇';
}
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function openRounds(u) {
  var g = D.g; D.u = u; save();
  try { window.CL && CL.open({ grade: g, unit: u, done: cleared(g, u), starSum: starSum(g, u), learned: learned(g, u), total: QG.total(g, u) }); } catch (e) {}
  var U = QG.unit(g, u), s = stars(g, u), R = QG.rounds(g);
  $('#rTitle').textContent = u + '단원 · ' + U.title;
  $('#rMast').textContent = medal(g, u) + ' 익힌 표현 🌟 ' + learned(g, u) + '/' + QG.total(g, u);
  var h = '', nextSet = false;
  R.forEach(function (r, i) {
    var open = i === 0 || s[i - 1] > 0 || (r.mix && s[4] > 0), st = s[i] || 0, nx = open && !st && !nextSet;
    if (nx) nextSet = true;
    h += '<button class="rc' + (open ? '' : ' lock') + (r.boss ? ' boss' : '') + (nx ? ' next' : '') + '" data-r="' + i + '"' + (open ? '' : ' disabled') + '><span class="rn">' + (i + 1) + '판' + (r.mix ? ' · 도전' : '') + '</span><span class="nm">' + r.name + '</span><span class="ss">' + (open ? starStr(st) : '🔒') + '</span></button>';
  });
  $('#rGrid').innerHTML = h;
  show('rounds');
}
function starStr(n) { return '<span style="color:#ffc300">' + '★'.repeat(n) + '</span><span style="opacity:.3">' + '★'.repeat(3 - n) + '</span>'; }

/* ---------------- 판 ---------------- */
var cv = $('#cv'), ctx = cv.getContext('2d'), SC = 1, DPR = 1;
function layout() {
  var st = $('#stage'), w = st.clientWidth, h = st.clientHeight; if (!w || !h) return;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(w * DPR); cv.height = Math.round(h * DPR);
  var W, H;
  if (w >= h) { H = 540; SC = h / H; W = w / SC; } else { W = 600; SC = w / W; H = Math.max(700, h / SC); SC = Math.min(SC, h / H); }
  if (G.eng) G.eng.resize(W, H);
}
window.addEventListener('resize', function () { if (G.screen === 'game') layout(); });

function play(g, u, ri, opts) {
  opts = opts || {};
  var fk = g + '-' + u + '-' + ri, help = !G.auto && (D.fails[fk] || 0) >= 2;
  G.cur = { g: g, u: u, ri: ri, t0: Date.now() };
  G.eng = new BE.Engine({ g: g, u: u, ri: ri, seed: opts.seed, auto: G.auto || (qs.has('asplayer') ? (qs.get('asplayer') || 'good') : null), fast: G.fast, skin: D.skin, help: help, hooks: hooks });
  G.paused = false; $('#result').classList.remove('on'); $('#pauseBox').classList.remove('on');
  show('game'); layout();
  renderHearts(); $('#score').textContent = '0'; $('#bar').innerHTML = ''; $('#pText').textContent = ''; $('#pEmo').textContent = '';
  var R = QG.rounds(g)[ri];
  banner(R.name, R.hint + (help ? ' · 도움 하트 +1' : ''), 2.2);
  try { window.CL && CL.begin(); } catch (e) {}
  ac();
}
var bannerT = null;
function banner(t, sub, sec) {
  var b = $('#banner'); b.innerHTML = esc(t) + (sub ? '<small>' + esc(sub) + '</small>' : ''); b.classList.add('on');
  clearTimeout(bannerT); bannerT = setTimeout(function () { b.classList.remove('on'); }, (sec || 1.4) * 1000 / G.fast);
}
var hooks = {
  item: function (it, i) { renderPrompt(); renderBar(); renderDots(); speakPrompt(it); },
  good: function (br, o) { sfx('good', o.combo); fly(br, o); $('#score').textContent = G.eng.S.score; },
  bad: function (br, o) { sfx('bad'); var b = $('#bar'); b.animate && b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(10px)' }, { transform: 'translateX(0)' }], { duration: 300 }); $('#score').textContent = G.eng.S.score; },
  done: function (it, o) {
    sfx('done'); renderBar(true); renderDots(); renderHearts(); $('#score').textContent = G.eng.S.score;
    var t = it.kind === 'qa' ? it.ans : it.say; say(t);
    if (o.rescue) banner('하트 +1', '', 1);
    else if (it.redo && !it.wrong) banner('다시 맞혔어요!', '', 1);
  },
  hurt: function (why) { sfx('hurt'); renderHearts(true); banner(why, '', 1.1); },
  banner: function (t) { banner(t, '틀렸던 것을 한 번 더', 1.6); },
  sfx: function (k) { sfx(k); },
  notyet: function (br, o) { // 그 낱말이 들어갈 칸과 지금 칸을 깜빡여 차례를 보여 줘요
    var sl = document.querySelector('#bar .tk[data-i="' + o.idx + '"]'), cur = document.querySelector('#bar .tk.cur');
    if (sl) { sl.classList.remove('later'); void sl.offsetWidth; sl.classList.add('later'); sl.textContent = br.face; setTimeout(function () { if (sl.classList.contains('hole')) { sl.textContent = ''; sl.classList.remove('later'); } }, 900); }
    if (cur && cur.animate) cur.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 450 });
  },
  end: function (win) { endRound(win); }
};
function renderHearts(pop) {
  var S = G.eng.S, h = '';
  for (var i = 0; i < S.maxHearts; i++) h += '<span class="h' + (i < S.hearts ? '' : ' off') + (pop && i === S.hearts ? ' pop' : '') + '">♥</span>';
  $('#hearts').innerHTML = h;
}
function renderDots() {
  var S = G.eng.S, h = '';
  for (var i = 0; i < S.items.length; i++) h += '<i class="' + (i < S.idx || (i === S.idx && S.state === 'clear') ? 'd' : i === S.idx ? 'c' : '') + '"></i>';
  $('#dots').innerHTML = h;
}
function renderPrompt() {
  var S = G.eng.S, it = S.item; if (!it) return;
  var t = $('#pText'), e = $('#pEmo'), sb = $('#say'), ns = $('#noSnd');
  t.className = ''; e.textContent = ''; sb.className = 'sayb'; ns.className = 'nosnd';
  if (it.kind === 'word') { e.textContent = it.emoji; t.textContent = it.ko; }
  else if (it.kind === 'spell') { e.textContent = it.emoji; t.textContent = it.ko; sb.className = 'sayb on'; }
  else if (it.kind === 'sent' || it.kind === 'blank') { t.textContent = it.ko; }
  else if (it.kind === 'listen') {
    sb.className = 'sayb on lg';
    if (G.textMode || !D.snd) t.textContent = it.ko; else { t.textContent = '잘 들어요'; ns.className = 'nosnd on'; }
  } else if (it.kind === 'qa') { t.className = 'en'; t.innerHTML = esc(it.q) + '<small>대답: ' + esc(it.ko) + '</small>'; sb.className = 'sayb on'; }
}
function speakPrompt(it) {
  if (it.kind === 'listen' || it.kind === 'spell') setTimeout(function () { say(it.say); }, 350);
  else if (it.kind === 'qa') setTimeout(function () { say(it.q); }, 350);
}
function renderBar(done) {
  var S = G.eng.S, it = S.item, h = '', cur = it.pos < it.needIdx.length ? it.needIdx[it.pos] : -1;
  it.tokens.forEach(function (tk, i) {
    if (!tk.need) h += '<span class="tk pre">' + esc(tk.show) + '</span>';
    else if (it.filled[i]) h += '<span class="tk got' + (it.letters ? ' ltr' : '') + '" data-i="' + i + '">' + esc(it.letters ? tk.show : tk.show) + '</span>';
    else h += '<span class="tk hole' + (it.letters ? ' ltr' : '') + (i === cur ? ' cur' : '') + '" data-i="' + i + '"></span>';
  });
  if (done && (it.kind === 'listen' || it.kind === 'qa' || it.kind === 'spell' || it.kind === 'word')) h += '<div class="ko">' + esc(it.kind === 'qa' ? it.ko : it.ko) + '</div>';
  var b = $('#bar'); b.innerHTML = h; b.classList.toggle('done', !!done);
  if (it.letters) b.style.gap = '4px'; else b.style.gap = '';
}
function fly(br, o) {
  if (G.auto) { renderBar(); return; }
  var S = G.eng.S, r = $('#stage').getBoundingClientRect(), y = G.eng.by(br);
  var x0 = r.left + br.x * SC, y0 = r.top + y * SC;
  renderBar(); // 자리는 미리 채우고 날아오는 동안 가려 둬요
  var slot = document.querySelector('#bar .tk[data-i="' + o.idx + '"]'); if (!slot) return;
  var sr = slot.getBoundingClientRect(); slot.style.visibility = 'hidden';
  var f = document.createElement('div'); f.className = 'fly'; f.textContent = br.face;
  f.style.left = x0 + 'px'; f.style.top = y0 + 'px';
  $('#flyLayer').appendChild(f);
  requestAnimationFrame(function () { f.style.transform = 'translate(' + (sr.left - x0) + 'px,' + (sr.top - y0) + 'px)'; });
  setTimeout(function () { f.remove(); slot.style.visibility = ''; }, 440);
}

function endRound(win) {
  var S = G.eng.S, c = G.cur, g = c.g, u = c.u, ri = c.ri, k = sk(g, u);
  var st = D.st[k] = D.st[k] || [0, 0, 0, 0, 0, 0];
  var was = st[ri] || 0, before = medal(g, u);
  if (win) st[ri] = Math.max(was, S.stars);
  var lr = D.lr[k] = D.lr[k] || {}, newL = 0;
  Object.keys(S.learned).forEach(function (key) { if (key.indexOf('w:') === 0 || key.indexOf('s:') === 0 || key.indexOf('q:') === 0) { var hk = S.learned[key]; if (!lr[key] && QG.keys(g, u).indexOf(key) >= 0) { lr[key] = 1; newL++; } } });
  var fk = g + '-' + u + '-' + ri; if (win) delete D.fails[fk]; else D.fails[fk] = (D.fails[fk] || 0) + 1;
  save();
  try { window.CL && CL.round({ grade: g, unit: u, round: ri + 1, stars: win ? S.stars : 0, done: cleared(g, u), starSum: starSum(g, u), learned: learned(g, u), total: QG.total(g, u), redo: S.redoOk }); } catch (e) {}
  window.__res = window.__res || []; window.__res.push({ g: g, u: u, r: ri + 1, win: win, stars: S.stars, wrong: S.wrong, lost: S.lost, hearts: S.hearts, t: Math.round(S.t), learned: Object.keys(S.learned).length });
  if (G.auto) document.title = 'END ' + g + '-' + u + '-' + (ri + 1) + ' ' + (win ? 'WIN' : 'LOSE') + ' ' + S.stars;
  sfx(win ? 'win' : 'lose');
  var R = QG.rounds(g), hasNext = ri + 1 < R.length && win, md = medal(g, u);
  var h = '<h2>' + (win ? (S.stars === 3 ? (S.wrong + S.lost ? '잘했어요!' : '완벽해요!') : '깼어요!') : '다시 도전!') + '</h2>';
  h += '<div class="stars">' + [0, 1, 2].map(function (i) { return '<span class="s' + (i < S.stars ? '' : ' off') + '" style="animation-delay:' + (0.15 + i * 0.2) + 's">★</span>'; }).join('') + '</div>';
  h += '<div class="ln">익힌 표현 🌟 <b>' + learned(g, u) + '</b>/' + QG.total(g, u) + (newL ? ' <span class="praise">+' + newL + '</span>' : '') + '</div>';
  if (S.redoOk) h += '<div class="praise">틀렸던 ' + S.redoOk + '개를 다시 맞혔어요!</div>';
  if (S.best >= 3) h += '<div class="ko">최고 연속 ' + S.best + ' · 점수 ' + S.score + '</div>'; else h += '<div class="ko">점수 ' + S.score + '</div>';
  if (md && md !== before) h += '<div class="medal">' + md + ' 단원 메달!</div>';
  if (!win) h += '<div class="ko">' + ((D.fails[fk] || 0) >= 2 ? '다음 판은 하트 하나를 더 받아요' : S.wrong > 8 ? '틀린 낱말을 맞히면 벽이 쿵 내려와요' : '공을 패들 끝으로 받으면 옆으로 날아가요') + '</div>';
  var rv = S.again.slice(0, 3);
  if (rv.length) h += '<div class="rev"><b>다시 볼 말</b>' + rv.map(function (w, i) { return '<button data-w="' + i + '"><span>' + esc(w.en) + '</span><small>' + esc(w.ko) + '</small></button>'; }).join('') + '</div>';
  h += '<div class="row">' + (hasNext ? '<button class="big" id="resNext">다음 판</button>' : '') + '<button class="' + (hasNext ? 'pill' : 'big') + '" id="resAgain">' + (win ? '다시 하기' : '다시 도전') + '</button><button class="pill" id="resList">판 고르기</button></div>';
  $('#resCard').innerHTML = h;
  setTimeout(function () { $('#result').classList.add('on'); }, G.auto ? 0 : 500);
  document.querySelectorAll('#resCard .rev button').forEach(function (b) { b.onclick = function () { ac(); say(rv[+b.dataset.w].en, true); }; });
  $('#resAgain').onclick = function () { play(g, u, ri); };
  $('#resList').onclick = function () { G.eng = null; openRounds(u); };
  if (hasNext) $('#resNext').onclick = function () { play(g, u, ri + 1); };
  if (G.auto && qs.has('all')) setTimeout(function () { autoNext(win); }, 200);
}
function autoNext(win) {
  var c = G.cur, m = G.auto, n = QG.rounds(c.g).length;
  var nx = c.ri + 1;
  if (nx >= n) { var r = window.__res, w = r.filter(function (x) { return x.win; }).length; document.title = 'ALLDONE wins=' + w + '/' + r.length + ' errs=' + (window.__err || []).length; return; }
  play(c.g, c.u, nx);
}

/* ---------------- 반복 ---------------- */
var last = 0, hudT = 0;
function frame(ts) {
  var dt = last ? (ts - last) / 1000 : 0.016; last = ts;
  if (G.screen === 'game' && G.eng) {
    if (!G.paused) { try { G.eng.update(dt); } catch (e) { window.__err.push(String(e && e.stack || e)); if (G.auto) document.title = 'ERR ' + e; G.paused = true; } }
    G.eng.draw(ctx, SC, DPR);
    hudT -= dt; if (hudT <= 0) { hudT = 0.2; $('#score').textContent = G.eng.S.score; }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
// 화면이 안 보일 때(백그라운드 탭)도 자동 시험은 계속
if (G.auto) setInterval(function () { if (document.hidden && G.eng && !G.paused) G.eng.update(0.05); }, 50);

/* ---------------- 입력 ---------------- */
var stage = $('#stage');
function toX(e) { var r = stage.getBoundingClientRect(); return (e.clientX - r.left) / SC; }
// 휙 끌고 바로 다른 단추를 눌러도 그 누름이 사라지지 않게
stage.addEventListener('touchstart', function (e) { if (!e.target.closest('button')) e.preventDefault(); }, { passive: false });
stage.addEventListener('pointermove', function (e) { if (G.eng && !G.paused && !G.auto) G.eng.pointTo(toX(e)); });
stage.addEventListener('pointerdown', function (e) { if (!G.eng || G.paused || G.auto) return; ac(); G.eng.pointTo(toX(e)); try { stage.setPointerCapture(e.pointerId); } catch (x) {} });
stage.addEventListener('pointerup', function (e) { if (!G.eng || G.paused || G.auto) return; G.eng.launch(); });
document.addEventListener('keydown', function (e) {
  if (G.screen !== 'game' || !G.eng) return;
  if (e.key === 'Escape' || e.key === 'p') { pause(!G.paused); return; }
  if (G.paused) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' ', 'Enter', 'a', 'd'].indexOf(e.key) >= 0) { e.preventDefault(); G.eng.key(e.key, true); }
});
document.addEventListener('keyup', function (e) { if (G.eng) G.eng.key(e.key, false); });
function letGo() { if (G.eng) G.eng.S.keys = {}; } // 누르고 있던 글쇠를 놓은 것으로
window.addEventListener('blur', letGo);
function pause(on) {
  if (!G.eng || G.eng.S.over) return; G.paused = on; letGo(); $('#pauseBox').classList.toggle('on', on); $('#pSound').textContent = D.snd ? '소리 끄기' : '소리 켜기';
}
document.addEventListener('visibilitychange', function () { if (document.hidden && G.screen === 'game' && G.eng && !G.auto) pause(true); });
$('#bPause').onclick = function () { pause(true); };
$('#pResume').onclick = function () { pause(false); if (G.eng && G.eng.S.item && G.eng.S.state !== 'clear') speakPrompt(G.eng.S.item); };
$('#pSound').onclick = function () { D.snd = D.snd ? 0 : 1; save(); $('#pSound').textContent = D.snd ? '소리 끄기' : '소리 켜기'; if (G.eng) renderPrompt(); };
$('#pQuit').onclick = leave;
function leave() { G.paused = false; $('#pauseBox').classList.remove('on'); $('#result').classList.remove('on'); var u = G.cur.u; G.eng = null; try { speechSynthesis.cancel(); } catch (e) {} openRounds(u); }
/* 태블릿 '뒤로': 판에서는 멈춤, 그 밖에는 한 단계 앞 화면 */
function goBack() {
  if (G.screen === 'game') { if (G.eng && !G.eng.S.over && !G.paused) pause(true); else leave(); return true; }
  if (G.screen === 'rounds') { renderTitle(); show('title'); return true; }
  return false;
}
$('#say').onclick = function () { var it = G.eng && G.eng.S.item; if (!it) return; ac(); say(it.kind === 'qa' ? it.q : it.say, true); };
$('#noSnd').onclick = function () { G.textMode = true; renderPrompt(); };
$('#bSound').onclick = function () { D.snd = D.snd ? 0 : 1; save(); renderTitle(); if (D.snd) sfx('cap'); };
document.querySelectorAll('.gb[data-g]').forEach(function (b) { b.onclick = function () { setGrade(+b.dataset.g); renderTitle(); }; });
$('#unitGrid').onclick = function (e) { var b = e.target.closest('.uc'); if (b) openRounds(+b.dataset.u); };
$('#skinRow').onclick = function (e) { var b = e.target.closest('.sk'); if (!b || b.classList.contains('lock')) return; D.skin = +b.dataset.s; save(); renderTitle(); };
$('#rGrid').onclick = function (e) { var b = e.target.closest('.rc'); if (b && !b.disabled) play(D.g, D.u, +b.dataset.r); };
$('#rBack').onclick = function () { renderTitle(); show('title'); };

/* ---------------- 시작 ---------------- */
(function init() {
  var g = +qs.get('g'); if (g === 4 || g === 6) D.g = g;
  renderTitle(); show('title');
  try { CL.mount($('#clHost')); CL.ready(function (i) { if (i.grade && !qs.get('g')) { D.g = i.grade; save(); if (G.screen === 'title') renderTitle(); } }); CL.back(goBack); } catch (e) {}
  var u = +qs.get('u');
  if (u >= 1 && u <= 12) {
    openRounds(u);
    if (qs.get('round') !== null) play(D.g, u, Math.max(0, Math.min(5, +qs.get('round') - 1)), { seed: qs.has('seed') ? +qs.get('seed') : undefined });
    else if (qs.has('all') && G.auto) play(D.g, u, 0);
  }
  window.__sb = { G: G, D: D, play: play, openRounds: openRounds };
})();
})();
