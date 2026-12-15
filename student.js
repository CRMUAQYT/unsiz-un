/* Үнсіз Үн — оқушы сайты */
(function(){
'use strict';
const U = window.UU;
const {$, $$, esc, LS, normName, nameKey, h32, LEVELS, bars} = U;

let store = null, code = null, name = '', sid = null, joinedAt = 0, level = 0, unsub = null, screen = 'join';
let activeQ = null, qEditing = false;
const boxes = $$('#otp input');

function show(id){
  screen = id;
  ['join', 'lesson', 'closed', 'fatal'].forEach(k => { $('#s-' + k).hidden = k !== id; });
  window.scrollTo(0, 0);
}

/* ---------- Код енгізу (5 ұяшық) ---------- */
const getCode = () => boxes.map(b => b.value).join('');
function setCode(s){
  const d = String(s || '').replace(/\D/g, '').slice(0, 5);
  boxes.forEach((b, i) => { b.value = d[i] || ''; });
  return d;
}
boxes.forEach((b, i) => {
  b.addEventListener('input', () => {
    const d = b.value.replace(/\D/g, '');
    if(d.length > 1){ const all = setCode(getCode().slice(0, i) + d); (all.length === 5 ? $('#nameIn') : boxes[all.length]).focus(); return; }
    b.value = d;
    if(d && i < 4) boxes[i + 1].focus();
    if(d && i === 4) $('#nameIn').focus();
  });
  b.addEventListener('keydown', e => {
    if(e.key === 'Backspace' && !b.value && i > 0){ boxes[i - 1].focus(); boxes[i - 1].value = ''; e.preventDefault(); }
    if(e.key === 'ArrowLeft' && i > 0) boxes[i - 1].focus();
    if(e.key === 'ArrowRight' && i < 4) boxes[i + 1].focus();
  });
  b.addEventListener('paste', e => {
    const t = (e.clipboardData || window.clipboardData).getData('text');
    if(t){ e.preventDefault(); const all = setCode(t); (all.length === 5 ? $('#nameIn') : boxes[all.length]).focus(); }
  });
  b.addEventListener('focus', () => b.select());
});

/* ---------- Түсіну шкаласы ---------- */
function setLevel(l){
  level = l;
  $$('#meter button').forEach(b => {
    const i = +b.dataset.l;
    b.style.background = l && i <= l ? LEVELS[l].color : '';
    b.setAttribute('aria-checked', String(i === l));
  });
  const t = $('#lvlText');
  t.textContent = l ? LEVELS[l].label : 'Бағанды таңда';
  t.className = 'lvl' + (l ? '' : ' none');
  t.style.color = l ? LEVELS[l].color : '';
  $('#sendBtn').disabled = !l;
}
$('#meter').addEventListener('click', e => { const b = e.target.closest('button'); if(b) setLevel(+b.dataset.l); });
$('#meter').addEventListener('keydown', e => {
  if(e.key === 'ArrowRight' || e.key === 'ArrowUp'){ e.preventDefault(); setLevel(Math.min(5, (level || 0) + 1)); $$('#meter button')[level - 1].focus(); }
  if(e.key === 'ArrowLeft' || e.key === 'ArrowDown'){ e.preventDefault(); setLevel(Math.max(1, (level || 2) - 1)); $$('#meter button')[level - 1].focus(); }
});

/* ---------- Мұғалімнің сұрағы ---------- */
const qKey = q => 'uu-q-' + code + '-' + q + '-' + sid;
function renderQuestion(){
  const q = activeQ;
  $('#qWait').hidden = !!q;
  $('#qCard').hidden = !q;
  if(!q) return;
  $('#qText').textContent = q.text || '';
  const mine = LS.get(qKey(q.id), null);
  const editing = qEditing || !mine;
  $('#qForm').hidden = !editing;
  $('#qDone').hidden = editing;
  if(mine) $('#qMine').textContent = mine;
  if(editing && !qEditing) $('#qAns').value = '';
  $('#qSend').disabled = !$('#qAns').value.trim();
}
$('#qAns').addEventListener('input', () => { $('#qSend').disabled = !$('#qAns').value.trim(); });
$('#qSend').addEventListener('click', async () => {
  const q = activeQ, text = $('#qAns').value.trim().slice(0, 500), btn = $('#qSend'), err = $('#qErr');
  if(!q || !text) return;
  err.hidden = true; btn.disabled = true; btn.textContent = 'Жіберілуде…';
  try{
    await store.setReply(code, q.id, sid, {name, text, t: Date.now()});
    LS.set(qKey(q.id), text);
    qEditing = false; renderQuestion();
  }catch(e){ console.warn(e); err.textContent = activeQ && activeQ.id === q.id ? U.errText(e) : 'Мұғалім бұл сұрақты жауып қойды.'; err.hidden = false; }
  finally{ btn.textContent = 'Жауап беру'; btn.disabled = !$('#qAns').value.trim(); }
});
$('#qEdit').addEventListener('click', () => { qEditing = true; $('#qAns').value = LS.get(qKey(activeQ.id), '') || ''; renderQuestion(); $('#qAns').focus(); });

/* ---------- Сабаққа қосылу ---------- */
const localKey = () => 'uu-s-' + code + '-' + sid;
function onLesson(l){
  if(!l || screen !== 'lesson') return;
  if(l.open === false){ show('closed'); return; }
  const q = l.active && l.questions && l.questions[l.active] ? Object.assign({id: l.active}, l.questions[l.active]) : null;
  if((q && q.id) !== (activeQ && activeQ.id)){ activeQ = q; qEditing = false; $('#qErr').hidden = true; renderQuestion(); }
  else if(q && q.text !== activeQ.text){ activeQ = q; renderQuestion(); }
}
async function join(){
  const c = getCode(), n = normName($('#nameIn').value), err = $('#joinErr'), btn = $('#joinBtn');
  const fail = m => { err.textContent = m; err.hidden = false; };
  err.hidden = true;
  if(!/^\d{5}$/.test(c)) return fail('Код 5 саннан тұрады.');
  if(n.length < 2) return fail('Аты-жөніңді жаз.');
  btn.disabled = true; btn.textContent = 'Қосылуда…';
  try{
    const l = await store.getLesson(c);
    if(!l) return fail('Мұндай сабақ табылмады. Кодты тексер.');
    if(l.open === false){ show('closed'); return; }
    code = c; name = n; sid = store.uid + '_' + h32(nameKey(n));
    LS.set('uu-name', n);
    const prev = LS.get(localKey(), null) || {};
    joinedAt = prev.joinedAt || Date.now();
    await store.updateAnswer(code, sid, {name, joinedAt});
    LS.set(localKey(), Object.assign({}, prev, {joinedAt}));
    $$('.topic').forEach(e => { e.textContent = l.topic || ''; });
    $('#lMeta').textContent = name + ' · ' + code;
    setLevel(prev.level || 0); $('#msg').value = prev.text || '';
    fbShow(!!prev.level);
    activeQ = null; show('lesson'); onLesson(l); renderQuestion();
    if(unsub) unsub();
    unsub = store.watchLesson(code, onLesson);
  }catch(e){ console.warn(e); fail(U.errText(e)); }
  finally{ btn.disabled = false; btn.textContent = 'Қосылу'; }
}
$('#joinForm').addEventListener('submit', e => { e.preventDefault(); join(); });

/* ---------- Кері байланыс ---------- */
function fbShow(done){
  $('#fbForm').hidden = done; $('#fbDone').hidden = !done;
  if(!done) return;
  const L = LEVELS[level], text = $('#msg').value.trim();
  $('#summary').innerHTML = bars(level, 'lg') + '<span class="lv" style="color:' + L.color + '">' + esc(L.label) + '</span>';
  $('#fbText').hidden = !text; $('#fbText').textContent = text;
}
$('#sendBtn').addEventListener('click', async () => {
  if(!level) return;
  const btn = $('#sendBtn'), err = $('#sendErr');
  err.hidden = true; btn.disabled = true; btn.textContent = 'Жіберілуде…';
  const text = $('#msg').value.trim().slice(0, 500);
  try{
    await store.updateAnswer(code, sid, {name, joinedAt, level, text: text || null, t: Date.now()});
    LS.set(localKey(), {joinedAt, level, text});
    fbShow(true);
  }catch(e){ console.warn(e); err.textContent = U.errText(e); err.hidden = false; }
  finally{ btn.disabled = !level; btn.textContent = 'Жіберу'; }
});
$('#editBtn').addEventListener('click', () => fbShow(false));
$$('.exit').forEach(b => b.addEventListener('click', () => {
  if(unsub){ unsub(); unsub = null; }
  code = null; activeQ = null; setCode(''); setLevel(0); $('#msg').value = '';
  show('join'); boxes[0].focus();
}));

/* ---------- Іске қосу ---------- */
$('#nameIn').value = LS.get('uu-name', '');
const kod = new URLSearchParams(location.search).get('kod');
if(kod && /^\d{5}$/.test(kod)) setCode(kod);
$('#joinBtn').disabled = true;
U.storeP.then(s => { store = s; $('#joinBtn').disabled = false; }, e => { console.warn(e); $('#fatalText').textContent = U.errText(e); show('fatal'); });
setTimeout(() => { (kod ? $('#nameIn') : boxes[0]).focus({preventScroll: true}); }, 50);
})();
