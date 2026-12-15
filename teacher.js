/* Үнсіз Үн — мұғалім сайты */
(function(){
'use strict';
const U = window.UU, ML = window.MoodML, LABELS = ML.LABELS;
const {$, $$, esc, LS, fmtDate, fmtDay, fmtTime, mean, normName, nameKey, toast, copy, download, LEVELS, levelOf, mlInput, bars, questionsOf} = U;
const MOOD_C = {pos: 'var(--pos)', neu: 'var(--neu)', neg: 'var(--neg)'};
const pctC = p => p < 40 ? 'var(--neg)' : p < 70 ? 'var(--mid)' : 'var(--pos)';

let store = null, view = 'lesson', cur = LS.get('uu-cur', null);
let lesson = null, answers = [], replies = {}, unsubs = [], seen = new Set(), seenR = new Set(), repLoaded = false, firstLoad = true, sortMode = 'low', boardMode = null;
let myItems = [], labels = [], labelMap = {}, model = ML.train(ML.DATA);

/* ================= ML: көңіл күйі ================= */
const trainingSet = () => ML.DATA.concat(labels.map(l => [l.text, l.label]));
function setLabels(list){
  labels = (list || []).filter(l => l && l.text && LABELS[l.label]);
  labelMap = {};
  labels.forEach(l => { labelMap[l.key] = l; });
  model = ML.train(trainingSet());
}
function moodOf(code, a){
  const inp = mlInput(a);
  if(!inp) return null;
  const fix = labelMap[code + '_' + a.id];
  if(fix && fix.text === inp) return {label: fix.label, conf: 1, manual: true};
  const p = ML.predict(model, inp);
  return {label: p.label, conf: p.conf};
}
function rowsOf(code, list){
  return (list || []).filter(a => a && a.name).map(a => {
    const lv = levelOf(a);
    return {id: a.id, name: normName(a.name), level: lv, pct: lv ? LEVELS[lv].pct : null, text: a.text || '', t: a.t || 0, joined: a.joinedAt || 0, mood: moodOf(code, a)};
  });
}
const initials = n => n.split(' ').filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const pbar = v => '<span class="pbar"><i style="width:' + v + '%;background:' + pctC(v) + '"></i></span>';

/* ================= Дөңгелек графиктер ================= */
const R = 54, SW = 14, CIRC = 2 * Math.PI * R;
function ringSvg(inner, val, sub){
  return '<svg class="ring" viewBox="0 0 140 140" aria-hidden="true"><circle cx="70" cy="70" r="' + R + '" fill="none" stroke-width="' + SW + '" style="stroke:var(--bg2)"/>'
    + inner + '<text x="70" y="77" text-anchor="middle" class="rv">' + esc(val) + '</text><text x="70" y="97" text-anchor="middle" class="rs">' + esc(sub) + '</text></svg>';
}
function donut(segs, val, sub){
  const tot = segs.reduce((s, x) => s + x.v, 0), gap = segs.filter(s => s.v > 0).length > 1 ? 2.5 : 0;
  let off = 0, arcs = '';
  if(tot) segs.forEach(s => {
    if(!s.v) return;
    const len = s.v / tot * CIRC, d = Math.max(0.5, len - gap);
    arcs += '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke-width="' + SW + '" style="stroke:' + s.c + '" stroke-dasharray="' + d.toFixed(2) + ' ' + (CIRC - d).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 70 70)"/>';
    off += len;
  });
  return ringSvg(arcs, val, sub);
}
function progress(part, tot, val, sub){
  const d = tot ? Math.max(0.001, part / tot) * CIRC : 0;
  const arc = part ? '<defs><linearGradient id="pgr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f7fd1"/><stop offset="1" stop-color="#3fd0b8"/></linearGradient></defs>'
    + '<circle cx="70" cy="70" r="' + R + '" fill="none" stroke="url(#pgr)" stroke-width="' + SW + '" stroke-linecap="round" stroke-dasharray="' + d.toFixed(2) + ' ' + CIRC.toFixed(2) + '" transform="rotate(-90 70 70)"/>' : '';
  return ringSvg(arc, val, sub);
}
const legend = rows => '<div class="legend">' + rows.map(r => '<div><span class="sw" style="background:' + r[0] + '"></span>' + esc(r[1]) + '<b>' + esc(r[2]) + '</b></div>').join('') + '</div>';

/* ================= Беттер ================= */
function setView(v){
  view = v;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === v)));
  $('#v-start').hidden = !(v === 'lesson' && !cur);
  $('#v-live').hidden = !(v === 'lesson' && cur);
  $('#v-history').hidden = v !== 'history';
  $('#v-model').hidden = v !== 'model';
  if(v === 'lesson' && !cur){ renderRecent(); setTimeout(() => $('#topicIn').focus({preventScroll: true}), 30); }
  if(v === 'history' && store) loadHistory();
  if(v === 'model') renderModel();
  window.scrollTo(0, 0);
}
$$('.tabs button').forEach(b => b.addEventListener('click', () => setView(b.dataset.v)));

/* ================= Сабақты бастау ================= */
async function newCode(){
  for(let i = 0; i < 25; i++){
    const c = String(10000 + Math.floor(Math.random() * 90000));
    if(!(await store.getLesson(c))) return c;
  }
  throw new Error('Бос код табылмады');
}
$('#startForm').addEventListener('submit', async e => {
  e.preventDefault();
  if(!store) return;
  const topic = $('#topicIn').value.trim(), err = $('#startErr'), btn = $('#startBtn');
  if(!topic){ err.textContent = 'Сабақ атауын жазыңыз.'; err.hidden = false; $('#topicIn').focus(); return; }
  err.hidden = true; btn.disabled = true;
  try{
    const code = await newCode(), t = Date.now();
    await store.createLesson(code, {topic, owner: store.uid, createdAt: t, open: true});
    await store.addMy(code, {topic, t});
    $('#topicIn').value = '';
    openLesson(code);
  }catch(ex){ console.warn(ex); err.textContent = U.errText(ex); err.hidden = false; }
  finally{ btn.disabled = false; }
});
function renderRecent(){
  const items = myItems.slice(0, 5);
  $('#recentBox').hidden = !items.length;
  $('#recent').innerHTML = items.map(x => '<li><button type="button" class="open" data-c="' + esc(x.code) + '"><b>' + esc(x.topic) + '</b><small>' + esc(fmtDate(x.t)) + '</small><code>' + esc(x.code) + '</code></button><button type="button" class="rm" data-c="' + esc(x.code) + '" aria-label="Тізімнен алып тастау">×</button></li>').join('');
}
$('#recent').addEventListener('click', e => {
  const o = e.target.closest('.open'), r = e.target.closest('.rm');
  if(o) openLesson(o.dataset.c);
  if(r && confirm('Сабақты тізімнен алып тастау керек пе?')) store.removeMy(r.dataset.c).catch(er => console.warn(er));
});

/* ================= Жүріп жатқан сабақ ================= */
const studentLink = code => new URL('./', location.href).href + '?kod=' + code;
let qrLib = null;
function drawQR(el, text, size){
  el.innerHTML = ''; el.hidden = false;
  if(!qrLib) qrLib = U.loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js');
  qrLib.then(() => {
    el.innerHTML = '';
    new QRCode(el, {text, width: size, height: size, colorDark: '#0a1626', colorLight: '#ffffff', correctLevel: QRCode.CorrectLevel.M});
  }).catch(() => { el.hidden = true; });
}
function stopLive(){ unsubs.forEach(f => { try{ f(); }catch(e){} }); unsubs = []; }
function openLesson(code){
  stopLive();
  cur = code; LS.set('uu-cur', code);
  lesson = null; answers = []; replies = {}; seen = new Set(); seenR = new Set(); repLoaded = false;
  setView('lesson');
  const link = studentLink(code), short = link.replace(/^https?:\/\//, '');
  $('#lCode').textContent = code; $('#bCode').textContent = code;
  $('#lUrl').textContent = short; $('#bUrl').textContent = short;
  drawQR($('#qr'), link, 200);
  renderLesson(); renderLive(); renderDisc();
  firstLoad = true;
  const denied = () => { toast('Бұл сабақтың нәтижесін тек оны ашқан мұғалім көреді'); closeLesson(); };
  unsubs.push(store.watchLesson(code, l => { lesson = l; renderLesson(); renderDisc(); }));
  unsubs.push(store.watchAnswers(code, a => { answers = a || []; renderLive(); renderDisc(); }, denied));
  unsubs.push(store.watchReplies(code, r => { replies = r || {}; renderDisc(); repLoaded = true; renderLive(); }, denied));
}
function closeLesson(){ stopLive(); cur = null; LS.set('uu-cur', null); closeBoard(); setView('lesson'); }
$('#bNew').addEventListener('click', closeLesson);

function renderLesson(){
  const l = lesson, open = !l || l.open !== false;
  $('#lTopic').textContent = l ? l.topic : '…';
  $('#bTopic').textContent = l ? l.topic : '';
  $('#lDate').textContent = l ? fmtDate(l.createdAt) : '';
  $('#liveState').className = 'state' + (open ? '' : ' off');
  $('#liveState span:last-child').textContent = open ? 'Сабақ жүріп жатыр' : 'Сабақ аяқталды';
  $('#bToggle').textContent = open ? 'Аяқтау' : 'Қайта ашу';
  $('#bToggle').className = 'btn ' + (open ? 'redg' : 'glassb');
  $('#askBtn').disabled = !open;
}
$('#bToggle').addEventListener('click', async () => {
  const open = !lesson || lesson.open !== false;
  try{ await store.updateLesson(cur, open ? {open: false, active: null} : {open: true}); toast(open ? 'Сабақ аяқталды' : 'Қабылдау қайта ашылды'); }
  catch(e){ console.warn(e); toast(U.errText(e)); }
});

/* ---------- Көрсеткіштер мен қатысушылар ---------- */
function sorter(a, b){
  if(sortMode === 'name') return a.name.localeCompare(b.name, 'kk');
  if(sortMode === 'time') return (b.t || b.joined) - (a.t || a.joined);
  return (a.level || 9) - (b.level || 9) || a.name.localeCompare(b.name, 'kk');
}
function moodSel(r){
  return '<select class="moodsel" data-id="' + esc(r.id) + '" aria-label="Көңіл күйін түзету" style="color:' + MOOD_C[r.mood.label] + '">'
    + ['pos', 'neu', 'neg'].map(k => '<option value="' + k + '"' + (k === r.mood.label ? ' selected' : '') + '>' + LABELS[k] + '</option>').join('')
    + '</select><span class="conf">' + (r.mood.manual ? 'мұғалім түзеткен' : 'ML · ' + Math.round(r.mood.conf * 100) + '%') + '</span>';
}
function repliedBy(){
  const m = {};
  Object.keys(replies).forEach(q => (replies[q] || []).forEach(r => { m[r.id] = (m[r.id] || 0) + 1; }));
  return m;
}
function renderLive(){
  const rows = rowsOf(cur, answers), n = rows.length, done = rows.filter(r => r.level);
  const avg = done.length ? Math.round(mean(done.map(r => r.pct))) : null;
  const low = done.filter(r => r.level <= 2).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'kk'));
  const md = rows.filter(r => r.mood), mc = {pos: 0, neu: 0, neg: 0};
  md.forEach(r => { mc[r.mood.label]++; });
  const qs = questionsOf(lesson), rb = repliedBy(), talked = rows.filter(r => rb[r.id]).length;

  // Қатысу
  $('#rJoin').innerHTML = progress(done.length, n, done.length + '/' + n, 'жауап берді')
    + legend([['#2f7fd1', 'Қосылды', n], ['#3fd0b8', 'Кері байланыс берді', done.length], ['var(--mid)', 'Талқылауға қатысты', qs.length ? talked : '—']]);
  // Түсіну деңгейі
  const lc = [1, 2, 3, 4, 5].map(i => done.filter(r => r.level === i).length);
  $('#rLevel').innerHTML = donut(lc.map((v, i) => ({v, c: LEVELS[i + 1].color})), avg == null ? '—' : avg + '%', 'орташа')
    + legend(lc.map((v, i) => [LEVELS[i + 1].color, LEVELS[i + 1].short, v]).reverse());
  // Көңіл күйі
  const mt = md.length;
  $('#rMood').innerHTML = donut(['pos', 'neu', 'neg'].map(k => ({v: mc[k], c: MOOD_C[k]})), mt ? Math.round(mc.neg / mt * 100) + '%' : '—', mt ? 'жағымсыз' : 'мәтін жоқ')
    + legend(['pos', 'neu', 'neg'].map(k => [MOOD_C[k], LABELS[k], mt ? mc[k] + ' · ' + Math.round(mc[k] / mt * 100) + '%' : 0]));

  // Қорытынды
  const hard = rows.filter(r => (r.level && r.level <= 3) || (r.mood && r.mood.label === 'neg')).map(r => r.text).filter(Boolean);
  const term = ML.terms(hard, 1)[0];
  const silent = qs.length ? rows.filter(r => !rb[r.id]) : [];
  const ins = [];
  if(!n) ins.push('<span>Оқушылар күтілуде. Кодты тақтаға шығарыңыз.</span>');
  else if(!done.length) ins.push('<span>' + n + ' оқушы қосылды. Кері байланыс күтілуде.</span>');
  if(low.length) ins.push('<span><b class="r">Түсінбеді:</b> ' + low.slice(0, 12).map(r => esc(r.name)).join(', ') + (low.length > 12 ? ' және тағы ' + (low.length - 12) : '') + '</span>');
  else if(done.length) ins.push('<span><b>Түсінбеген оқушы жоқ.</b></span>');
  if(term && term[1] >= 2) ins.push('<span><b>Қиындық тудырған ұғым:</b> «' + esc(term[0]) + '» (' + term[1] + ' хабарлама)</span>');
  if(silent.length && n) ins.push('<span><b>Талқылауда үндемегендер:</b> ' + silent.slice(0, 12).map(r => esc(r.name)).join(', ') + (silent.length > 12 ? ' және тағы ' + (silent.length - 12) : '') + '</span>');
  $('#insight').innerHTML = ins.join('');
  $('#insight').hidden = !ins.length;

  // Қатысушылар кестесі
  $('#roster').innerHTML = n ? rows.slice().sort(sorter).map(r => {
    const key = r.id + ':' + (r.t || 0);
    return '<tr' + (!firstLoad && !seen.has(key) ? ' class="new"' : '') + '>'
      + '<td data-l="Оқушы"><span class="who"><span class="av">' + esc(initials(r.name)) + '</span>' + esc(r.name) + '</span></td>'
      + '<td data-l="Түсіну">' + (r.level ? '<span class="lvc">' + bars(r.level) + esc(LEVELS[r.level].short) + '</span>' : '<span class="wait"><i></i>Күтілуде</span>') + '</td>'
      + '<td data-l="Хабарлама" class="msg">' + (r.text ? esc(r.text) : '<span class="meta">—</span>') + '</td>'
      + '<td data-l="Көңіл күйі">' + (r.mood ? moodSel(r) : '<span class="meta">—</span>') + '</td>'
      + '<td data-l="Талқылау" class="num">' + (qs.length ? (rb[r.id] || 0) + ' / ' + qs.length : '—') + '</td>'
      + '<td data-l="Уақыт" class="num">' + esc(fmtTime(r.t || r.joined)) + '</td></tr>';
  }).join('') : '<tr><td colspan="6" class="empty full">Әзірге ешкім қосылмады.</td></tr>';
  seen = new Set(rows.map(r => r.id + ':' + (r.t || 0)));
  if(answers.length) firstLoad = false;

  const terms = ML.terms(rows.map(r => r.text).filter(Boolean), 14);
  $('#chTerms').innerHTML = terms.length ? terms.map(([w, c]) => '<span>' + esc(w) + '<b>' + c + '</b></span>').join('') : '<span class="meta">—</span>';
  $('#bCount').textContent = n + ' оқушы қосылды';
}
$('#sortSeg').addEventListener('click', e => {
  const b = e.target.closest('button');
  if(!b) return;
  sortMode = b.dataset.s;
  $$('#sortSeg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  renderLive();
});
$('#roster').addEventListener('change', async e => {
  const s = e.target.closest('.moodsel');
  if(!s) return;
  const a = answers.find(x => x.id === s.dataset.id), inp = a && mlInput(a);
  if(!inp) return;
  try{ await store.setLabel(cur + '_' + a.id, {text: inp, label: s.value, t: Date.now()}); toast('Модель жаңартылды'); }
  catch(er){ console.warn(er); toast(U.errText(er)); }
});

/* ---------- Талқылау сұрағы ---------- */
const replyLi = r => '<li' + (repLoaded && !seenR.has(r.id + r.t) ? ' class="nw"' : '') + '><b>' + esc(normName(r.name)) + '<span>' + esc(fmtTime(r.t)) + '</span></b>' + esc(r.text) + '</li>';
function renderDisc(){
  const qs = questionsOf(lesson), act = lesson && lesson.active && lesson.questions && lesson.questions[lesson.active] ? lesson.active : null;
  const nJoin = answers.filter(a => a && a.name).length;
  $('#askForm').hidden = !!act;
  $('#qActive').hidden = !act;
  if(act){
    const q = lesson.questions[act], rs = (replies[act] || []).slice().sort((a, b) => (b.t || 0) - (a.t || 0));
    $('#qText').textContent = q.text;
    $('#qCount').textContent = rs.length + ' / ' + nJoin + ' оқушы жауап берді';
    $('#qProg').style.width = (nJoin ? Math.min(100, rs.length / nJoin * 100) : 0) + '%';
    $('#qReplies').innerHTML = rs.length ? rs.map(replyLi).join('') : '<li class="empty">Жауап күтілуде…</li>';
    const terms = ML.terms(rs.map(r => r.text), 10).filter(t => t[1] >= 2);
    $('#qTermsH').hidden = !terms.length;
    $('#qTerms').innerHTML = terms.map(([w, c]) => '<span>' + esc(w) + '<b>' + c + '</b></span>').join('');
    $('#bQText').textContent = q.text;
    $('#bQCount').textContent = rs.length + ' / ' + nJoin + ' жауап';
  } else if(boardMode === 'q') closeBoard();
  const openIds = new Set($$('#qPast details[open]').map(d => d.dataset.q));
  const past = qs.filter(q => q.id !== act).reverse();
  $('#qPast').hidden = !past.length;
  $('#qPast').innerHTML = past.map(q => {
    const rs = (replies[q.id] || []).slice().sort((a, b) => (a.t || 0) - (b.t || 0));
    return '<details data-q="' + esc(q.id) + '"' + (openIds.has(q.id) ? ' open' : '') + '><summary><span>' + esc(q.text) + '</span><span class="qc">' + rs.length + ' жауап</span></summary><ul class="replies">'
      + (rs.length ? rs.map(replyLi).join('') : '<li class="empty">Жауап болмады</li>') + '</ul></details>';
  }).join('');
  seenR = new Set([].concat(...Object.keys(replies).map(q => (replies[q] || []).map(r => r.id + r.t))));
}
$('#askForm').addEventListener('submit', async e => {
  e.preventDefault();
  const text = $('#askIn').value.trim();
  if(!text || !cur){ $('#askIn').focus(); return; }
  const qid = 'q' + Date.now().toString(36), btn = $('#askBtn');
  btn.disabled = true;
  try{
    const p = {active: qid};
    p['questions/' + qid] = {text, t: Date.now()};
    await store.updateLesson(cur, p);
    $('#askIn').value = '';
  }catch(er){ console.warn(er); toast(U.errText(er)); }
  finally{ btn.disabled = !!(lesson && lesson.open === false); }
});
$('#askIn').addEventListener('keydown', e => { if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#askForm').requestSubmit(); });
$('#qClose').addEventListener('click', async () => {
  try{ await store.updateLesson(cur, {active: null}); }
  catch(er){ console.warn(er); toast(U.errText(er)); }
});

/* ---------- CSV ---------- */
$('#bCsv').addEventListener('click', () => {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const qs = questionsOf(lesson);
  const head = ['Аты-жөні', 'Түсіну деңгейі', 'Түсіну, %', 'Хабарлама', 'Көңіл күйі (ML)', 'Сенімділік', 'Мұғалім түзеткен', 'Қосылды', 'Жауап берді'].concat(qs.map((x, i) => 'Сұрақ ' + (i + 1) + ': ' + x.text));
  const lines = [head.map(q).join(';')];
  rowsOf(cur, answers).sort((a, b) => a.name.localeCompare(b.name, 'kk')).forEach(r => lines.push([
    r.name, r.level ? LEVELS[r.level].label : 'Жауап жоқ', r.level ? r.pct : '', r.text,
    r.mood ? LABELS[r.mood.label] : '', r.mood ? Math.round(r.mood.conf * 100) + '%' : '', r.mood && r.mood.manual ? 'иә' : '',
    fmtDate(r.joined), fmtDate(r.t)
  ].concat(qs.map(x => { const m = (replies[x.id] || []).find(y => y.id === r.id); return m ? m.text : ''; })).map(q).join(';')));
  download('unsiz-un-' + cur + '.csv', '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
});

/* ---------- Тақтаға шығару ---------- */
function openBoard(mode){
  boardMode = mode;
  $('#board').hidden = false;
  $('#boardCode').hidden = mode !== 'code';
  $('#boardQ').hidden = mode !== 'q';
  if(mode === 'code') drawQR($('#bQr'), studentLink(cur), 300);
  try{ const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if(p && p.catch) p.catch(() => {}); }catch(e){}
}
function closeBoard(){
  boardMode = null;
  $('#board').hidden = true;
  if(document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
}
$('#bBoard').addEventListener('click', () => openBoard('code'));
$('#qBoard').addEventListener('click', () => openBoard('q'));
$('#boardClose').addEventListener('click', closeBoard);
$('#bLink').addEventListener('click', () => copy(studentLink(cur)));
addEventListener('keydown', e => { if(e.key === 'Escape' && boardMode) closeBoard(); });

/* ================= Тарих ================= */
let histSeq = 0, trendPts = [];
function spark(series){
  const W = 92, H = 26, y = v => (H - 3 - v * (H - 6) / 100).toFixed(1);
  if(!series.length) return '';
  if(series.length === 1) return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><circle cx="' + W / 2 + '" cy="' + y(series[0]) + '" r="3" style="fill:var(--pri)"/></svg>';
  const pts = series.map((v, i) => (3 + i * (W - 6) / (series.length - 1)).toFixed(1) + ',' + y(v)).join(' ');
  return '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><polyline points="' + pts + '" style="fill:none;stroke:var(--pri);stroke-width:2;stroke-linejoin:round;stroke-linecap:round"/></svg>';
}
async function loadHistory(){
  const seq = ++histSeq;
  const lessons = myItems.slice().sort((a, b) => (a.t || 0) - (b.t || 0));
  if(!lessons.length){
    trendPts = []; drawTrend();
    $('#hLessons').innerHTML = '<tr><td colspan="5" class="empty full">Сабақ әлі жоқ.</td></tr>';
    $('#hStudents').innerHTML = '<tr><td colspan="5" class="empty full">Деректер жоқ.</td></tr>';
    return;
  }
  $('#hLessons').innerHTML = '<tr><td colspan="5" class="empty full">Жүктелуде…</td></tr>';
  const all = await Promise.all(lessons.map(l => store.getAnswers(l.code).then(a => ({l, rows: rowsOf(l.code, a)}), () => ({l, rows: []}))));
  if(seq !== histSeq) return;
  const stat = all.map(({l, rows}) => { const d = rows.filter(r => r.level); return {l, n: rows.length, d: d.length, avg: d.length ? Math.round(mean(d.map(r => r.pct))) : null}; });
  trendPts = stat.filter(s => s.avg != null).map(s => ({t: s.l.t, topic: s.l.topic, v: s.avg}));
  $('#hLessons').innerHTML = stat.slice().reverse().map(s => '<tr data-c="' + esc(s.l.code) + '" style="cursor:pointer">'
    + '<td data-l="Күні" class="num">' + esc(fmtDay(s.l.t)) + '</td>'
    + '<td data-l="Сабақ"><b>' + esc(s.l.topic) + '</b></td>'
    + '<td data-l="Код" class="num">' + esc(s.l.code) + '</td>'
    + '<td data-l="Жауап" class="num">' + s.d + ' / ' + s.n + '</td>'
    + '<td data-l="Орташа" class="num">' + (s.avg == null ? '—' : pbar(s.avg) + s.avg + '%') + '</td></tr>').join('');
  const map = new Map();
  all.forEach(({rows}) => rows.forEach(r => {
    if(!r.level) return;
    const k = nameKey(r.name);
    if(!map.has(k)) map.set(k, {name: r.name, s: [], neg: 0});
    const m = map.get(k);
    m.s.push(r.pct);
    if(r.mood && r.mood.label === 'neg') m.neg++;
  }));
  const st = Array.from(map.values()).map(m => ({name: m.name, n: m.s.length, avg: Math.round(mean(m.s)), s: m.s, neg: m.neg})).sort((a, b) => a.avg - b.avg);
  $('#hStudents').innerHTML = st.length ? st.map(m => '<tr>'
    + '<td data-l="Оқушы"><b>' + esc(m.name) + '</b></td>'
    + '<td data-l="Сабақ" class="num">' + m.n + '</td>'
    + '<td data-l="Орташа түсіну" class="num">' + pbar(m.avg) + m.avg + '%</td>'
    + '<td data-l="Динамика">' + spark(m.s) + '</td>'
    + '<td data-l="Жағымсыз" class="num">' + m.neg + '</td></tr>').join('')
    : '<tr><td colspan="5" class="empty full">Деректер жоқ.</td></tr>';
  drawTrend();
}
$('#hLessons').addEventListener('click', e => { const tr = e.target.closest('tr[data-c]'); if(tr) openLesson(tr.dataset.c); });
function drawTrend(){
  const el = $('#trend'), pts = trendPts;
  if(!pts.length){ el.innerHTML = '<p class="empty">Деректер жоқ.</p>'; return; }
  const W = Math.max(280, el.clientWidth || 600), H = 250, L = 44, Rr = 20, T = 22, B = 30;
  const x = i => pts.length === 1 ? L + (W - L - Rr) / 2 : L + i * (W - L - Rr) / (pts.length - 1);
  const y = v => T + (100 - v) * (H - T - B) / 100;
  let g = '<defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7fd1" stop-opacity=".28"/><stop offset="1" stop-color="#2f7fd1" stop-opacity="0"/></linearGradient><linearGradient id="ln" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2f7fd1"/><stop offset="1" stop-color="#3fd0b8"/></linearGradient></defs>';
  [0, 25, 50, 75, 100].forEach(v => {
    g += '<line x1="' + L + '" x2="' + (W - Rr) + '" y1="' + y(v) + '" y2="' + y(v) + '" style="stroke:var(--line)" stroke-dasharray="' + (v ? '3 4' : '0') + '"/>'
      + '<text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="12" style="fill:var(--mute)">' + v + '%</text>';
  });
  const step = Math.max(1, Math.ceil(pts.length / Math.max(1, Math.floor((W - L - Rr) / 56))));
  pts.forEach((p, i) => { if(i % step === 0 || i === pts.length - 1) g += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="12" style="fill:var(--mute)">' + esc(fmtDay(p.t)) + '</text>'; });
  if(pts.length > 1){
    const line = pts.map((p, i) => x(i).toFixed(1) + ',' + y(p.v).toFixed(1)).join(' L');
    g += '<path d="M' + line + ' L' + x(pts.length - 1).toFixed(1) + ',' + y(0) + ' L' + x(0).toFixed(1) + ',' + y(0) + 'Z" fill="url(#ar)"/>';
    g += '<path d="M' + line + '" fill="none" stroke="url(#ln)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>';
  }
  pts.forEach((p, i) => { g += '<circle cx="' + x(i) + '" cy="' + y(p.v) + '" r="5" style="fill:var(--bg);stroke:#2f7fd1;stroke-width:2.5"><title>' + esc(p.topic) + ': ' + p.v + '%</title></circle>'; });
  const last = pts[pts.length - 1];
  g += '<text x="' + x(pts.length - 1) + '" y="' + (y(last.v) - 12) + '" text-anchor="' + (pts.length > 1 ? 'end' : 'middle') + '" font-size="14" font-weight="700" style="fill:var(--ink)">' + last.v + '%</text>';
  el.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Сынып бойынша орташа түсіну">' + g + '</svg>';
}
new ResizeObserver(() => { if(!$('#v-history').hidden) drawTrend(); }).observe($('#trend'));

/* ================= Модель ================= */
function renderModel(){
  const ex = trainingSet(), r = ML.cv(ex, 5), C = ML.CLASSES;
  $('#mN').textContent = ex.length;
  $('#mUser').textContent = labels.length;
  $('#mAcc').textContent = Math.round(r.acc * 100) + '%';
  $('#mF').textContent = model.vocab.size.toLocaleString('ru-RU');
  $('#mConf').innerHTML = '<table class="cm"><tr><th></th>' + C.map(c => '<th>' + LABELS[c] + '</th>').join('') + '</tr>'
    + C.map(a => '<tr><th>' + LABELS[a] + '</th>' + C.map(p => '<td class="' + (a === p ? 'd' : '') + '">' + r.cm[a][p] + '</td>').join('') + '</tr>').join('') + '</table>';
  testModel();
}
function testModel(){
  const t = $('#mTest').value.trim(), out = $('#mOut');
  if(!t){ out.innerHTML = ''; return; }
  const p = ML.predict(model, t), f = ML.explain(model, t, p.label, 8);
  out.innerHTML = '<p class="verdict" style="color:' + MOOD_C[p.label] + '">' + LABELS[p.label] + '</p><div class="probs">'
    + ['pos', 'neu', 'neg'].map(k => '<div class="prob"><div class="lab"><span>' + LABELS[k] + '</span><span class="num">' + Math.round(p.probs[k] * 100) + '%</span></div><div class="tr"><i style="width:' + (p.probs[k] * 100) + '%;background:' + MOOD_C[k] + '"></i></div></div>').join('')
    + '</div>' + (f.length ? '<h3>Шешімге әсер еткен белгілер</h3><div class="terms">' + f.map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '');
}
$('#mTest').addEventListener('input', testModel);

/* ================= Іске қосу ================= */
setView('lesson');
$('#startBtn').disabled = true;
U.storeP.then(s => {
  store = s;
  $('#startBtn').disabled = false;
  if(s.mode === 'demo'){ $('#notice').hidden = false; $('#demo').hidden = false; }
  s.watchMy(l => { myItems = l || []; if(view === 'lesson' && !cur) renderRecent(); });
  s.watchLabels(l => { setLabels(l); if(cur && view === 'lesson') renderLive(); if(view === 'model') renderModel(); });
  if(cur) openLesson(cur); else setView(view);
}, e => {
  console.warn(e);
  $('#notice').hidden = false; $('#fatal').hidden = false; $('#fatal').textContent = U.errText(e);
});
})();
