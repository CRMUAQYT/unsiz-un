/* Үнсіз Үн — екі сайтқа ортақ функциялар және дерекқор қабаты */
(function(){
'use strict';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LS = {
  get(k, d){ try{ const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); }catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} }
};
const pad = n => String(n).padStart(2, '0');
const fmtDate = t => { if(!t) return ''; const d = new Date(t); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear() + ', ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const fmtDay = t => { const d = new Date(t); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1); };
const fmtTime = t => { if(!t) return ''; const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
const normName = s => String(s || '').trim().replace(/\s+/g, ' ');
const nameKey = s => normName(s).toLowerCase();
function h32(s){ let h = 2166136261; for(const ch of s){ h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16).padStart(8, '0'); }
function loadScript(src){
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
}
let toastT;
function toast(m){
  let t = $('#toast');
  if(!t){ t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600);
}
async function copy(text){
  try{ await navigator.clipboard.writeText(text); toast('Көшірілді'); }
  catch(e){
    const a = document.createElement('textarea'); a.value = text; document.body.appendChild(a); a.select();
    let ok = false; try{ ok = document.execCommand('copy'); }catch(_){}
    a.remove(); toast(ok ? 'Көшірілді' : 'Көшіру мүмкін болмады');
  }
}
function download(name, text, type){
  const u = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a'); a.href = u; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 1500);
}

/* ---------- Түсіну деңгейлері және белгілер ---------- */
const LEVELS = [null,
  {pct: 0,   label: 'Мүлдем түсінбедім',  short: 'Түсінбедім', color: '#e5484d'},
  {pct: 25,  label: 'Көп жері түсініксіз', short: 'Көбі түсініксіз', color: '#f0883e'},
  {pct: 50,  label: 'Жартылай түсіндім',  short: 'Жартылай', color: '#e2b93b'},
  {pct: 75,  label: 'Негізінен түсіндім', short: 'Негізінен', color: '#5fbf8a'},
  {pct: 100, label: 'Толық түсіндім',     short: 'Толық', color: '#1f9d63'}
];
const levelOf = a => { const v = Number(a && a.level); return v >= 1 && v <= 5 ? Math.round(v) : 0; };
// ML-ге берілетін мәтін: оқушының хабарламасы
const mlInput = a => String((a && a.text) || '').trim();
const bars = (lv, cls) => '<span class="bars' + (cls ? ' ' + cls : '') + '" aria-hidden="true">' + [1, 2, 3, 4, 5].map(i => '<i' + (lv && i <= lv ? ' style="background:' + LEVELS[lv].color + '"' : '') + '></i>').join('') + '</span>';

/* ---------- Дерекқор ---------- */
const toList = v => Object.keys(v || {}).map(k => Object.assign({code: k}, v[k])).sort((a, b) => (b.t || 0) - (a.t || 0));
const toAns = v => Object.keys(v || {}).map(k => Object.assign({id: k}, v[k]));
const toLabels = v => Object.keys(v || {}).map(k => Object.assign({key: k}, v[k]));
const toReplies = v => { const o = {}; Object.keys(v || {}).forEach(q => { o[q] = toAns(v[q]); }); return o; };
// Сабақтағы сұрақтар тізімі (уақыт бойынша)
const questionsOf = l => Object.keys((l && l.questions) || {}).map(k => Object.assign({id: k}, l.questions[k])).sort((a, b) => (a.t || 0) - (b.t || 0));
function setPath(o, keys, v){
  for(let i = 0; i < keys.length - 1; i++) o = o[keys[i]] = Object.assign({}, o[keys[i]]);
  const last = keys[keys.length - 1];
  if(v == null) delete o[last]; else o[last] = v;
}

// Онлайн режим: Firebase Realtime Database (тегін Spark жоспары)
function cloudStore(db, uid){
  const ref = p => db.ref(p);
  const watch = (p, map, cb, onErr) => {
    const r = ref(p), h = s => cb(map(s.val()));
    r.on('value', h, e => { console.warn(e); if(onErr) onErr(e); });
    return () => r.off('value', h);
  };
  const T = 'teachers/' + uid;
  return {
    mode: 'cloud', uid,
    createLesson: (c, d) => ref('lessons/' + c).set(d),
    getLesson: async c => (await ref('lessons/' + c).get()).val(),
    watchLesson: (c, cb, onErr) => watch('lessons/' + c, v => v, cb, onErr),
    updateLesson: (c, p) => ref('lessons/' + c).update(p),
    updateAnswer: (c, id, p) => ref('answers/' + c + '/' + id).update(p),
    getAnswers: async c => toAns((await ref('answers/' + c).get()).val()),
    watchAnswers: (c, cb, onErr) => watch('answers/' + c, toAns, cb, onErr),
    setReply: (c, q, id, d) => ref('replies/' + c + '/' + q + '/' + id).set(d),
    getReplies: async c => toReplies((await ref('replies/' + c).get()).val()),
    watchReplies: (c, cb, onErr) => watch('replies/' + c, toReplies, cb, onErr),
    watchMy: cb => watch(T + '/lessons', toList, cb),
    addMy: (c, d) => ref(T + '/lessons/' + c).set(d),
    removeMy: c => ref(T + '/lessons/' + c).remove(),
    watchLabels: cb => watch(T + '/labels', toLabels, cb),
    setLabel: (k, d) => ref(T + '/labels/' + k).set(d)
  };
}

// Демо режим: деректер осы браузерде (екі сайт бір компьютерде қатар ашылса, бір-бірін көреді)
function demoStore(uid){
  const K = 'uu3-demo';
  const empty = () => ({lessons: {}, answers: {}, replies: {}, my: {}, labels: {}});
  let mem = empty();
  const subs = new Set(), fire = () => subs.forEach(f => f());
  const load = () => { try{ const v = JSON.parse(localStorage.getItem(K)); if(v && v.lessons) mem = Object.assign(empty(), v); }catch(e){} };
  const save = () => { try{ localStorage.setItem(K, JSON.stringify(mem)); }catch(e){} fire(); };
  addEventListener('storage', e => { if(e.key === K){ load(); fire(); } });
  load();
  const sub = f => { subs.add(f); f(); return () => subs.delete(f); };
  const bucket = (o, k) => (o[k] = o[k] || {});
  return {
    mode: 'demo', uid,
    createLesson: async (c, d) => { load(); mem.lessons[c] = d; save(); },
    getLesson: async c => { load(); return mem.lessons[c] || null; },
    watchLesson: (c, cb) => sub(() => cb(mem.lessons[c] || null)),
    updateLesson: async (c, p) => {
      load();
      const l = mem.lessons[c] = Object.assign({}, mem.lessons[c]);
      Object.keys(p).forEach(k => setPath(l, k.split('/'), p[k]));
      save();
    },
    updateAnswer: async (c, id, p) => {
      load();
      const b = bucket(mem.answers, c), cur = Object.assign({}, b[id]);
      Object.keys(p).forEach(k => { if(p[k] == null) delete cur[k]; else cur[k] = p[k]; });
      b[id] = cur; save();
    },
    getAnswers: async c => { load(); return toAns(mem.answers[c]); },
    watchAnswers: (c, cb) => sub(() => cb(toAns(mem.answers[c]))),
    setReply: async (c, q, id, d) => { load(); bucket(bucket(mem.replies, c), q)[id] = d; save(); },
    getReplies: async c => { load(); return toReplies(mem.replies[c]); },
    watchReplies: (c, cb) => sub(() => cb(toReplies(mem.replies[c]))),
    watchMy: cb => sub(() => cb(toList(mem.my[uid]))),
    addMy: async (c, d) => { load(); bucket(mem.my, uid)[c] = d; save(); },
    removeMy: async c => { load(); if(mem.my[uid]) delete mem.my[uid][c]; save(); },
    watchLabels: cb => sub(() => cb(toLabels(mem.labels[uid]))),
    setLabel: async (k, d) => { load(); bucket(mem.labels, uid)[k] = d; save(); }
  };
}

function deviceId(){
  let id = LS.get('uu-id', null);
  if(!id){ id = 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); LS.set('uu-id', id); }
  return id;
}

async function initStore(){
  const c = window.FIREBASE_CONFIG;
  if(!(c && c.apiKey && c.databaseURL)) return demoStore(deviceId());
  const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  await loadScript(FB + 'firebase-app-compat.js');
  await Promise.all([loadScript(FB + 'firebase-auth-compat.js'), loadScript(FB + 'firebase-database-compat.js')]);
  firebase.initializeApp(c);
  // Әр құрылғы жасырын (anonymous) түрде кіреді: тіркелу жоқ, бірақ дерекқор ережелері жұмыс істейді
  const A = firebase.auth();
  let user = await new Promise(r => { const off = A.onAuthStateChanged(u => { off(); r(u); }); });
  if(!user) user = (await A.signInAnonymously()).user;
  return cloudStore(firebase.database(), user.uid);
}
function errText(e){
  const c = String((e && (e.code || e.message)) || '');
  if(c.includes('operation-not-allowed') || c.includes('admin-restricted')) return 'Firebase-те Anonymous кіру әдісі қосылмаған (README.md, 2-қадам).';
  if(c.toLowerCase().includes('permission')) return 'Дерекқор ережелері рұқсат бермеді (README.md, 3-қадам).';
  if(c.includes('network') || c.includes('offline')) return 'Интернет байланысы жоқ.';
  return 'Дерекқорға қосылу мүмкін болмады. config.js баптауын тексеріңіз.';
}

window.UU = {
  $, $$, esc, LS, fmtDate, fmtDay, fmtTime, mean, normName, nameKey, h32, loadScript, toast, copy, download,
  LEVELS, levelOf, mlInput, bars, questionsOf, errText,
  storeP: initStore()
};
})();
