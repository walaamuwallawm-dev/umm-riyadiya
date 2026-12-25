/* =========================================================
   منطق التطبيق — «أمٌّ ريادية – بفكري أصنع أثري»
   يقرأ الأسئلة من questions.js والإعدادات من config.js
   ========================================================= */
{
const C = window.APP_CONFIG || {};
const BANK = window.QUESTION_BANK || { challenges: [] };
const KEY = C.STORAGE_KEY || 'ummRiyadiya_v1';
const RKEY = KEY + '_results';
const MKEY = KEY + '_mute';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LETTERS = ['أ', 'ب', 'ج', 'د'];
const GRADES = ['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر','الحادي عشر','الثاني عشر'];

/* ---------- التخزين ---------- */
const store = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const blank = () => ({ v: 1, stage: 'register', profile: null, startedAt: null, finishedAt: null, current: null, answers: {}, orders: {}, medals: {}, resultId: null, games: {}, drafts: {}, gems: [], skipped: {} });
let S = store.get(KEY, null);
if (!S || S.v !== 1) S = blank();
const save = () => store.set(KEY, S);
S.games = S.games || {}; S.drafts = S.drafts || {}; S.gems = S.gems || [];

/* ---------- الأصوات (Web Audio، قابلة للكتم) ---------- */
let muted = store.get(MKEY, false), AC = null;
function tone(notes, { type = 'sine', dur = .18, gap = .09, vol = .08 } = {}) {
  if (muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = AC.currentTime;
    notes.forEach((f, i) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f;
      const s = t0 + i * gap;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(vol, s + .02);
      g.gain.exponentialRampToValueAtTime(.0001, s + dur);
      o.connect(g).connect(AC.destination); o.start(s); o.stop(s + dur + .05);
    });
  } catch (e) {}
}
const SND = {
  tap: () => tone([660], { dur: .08, vol: .05 }),
  pick: () => tone([784, 988], { dur: .12, gap: .05, vol: .05, type: 'triangle' }),
  confirm: () => tone([523, 784], { dur: .22, gap: .08, vol: .06, type: 'triangle' }),
  gate: () => tone([392, 523, 659], { dur: .35, gap: .1, vol: .05 }),
  medal: () => tone([523, 659, 784, 1047, 1319], { dur: .5, gap: .12, vol: .07, type: 'triangle' }),
  final: () => tone([523, 659, 784, 1047, 784, 1047, 1319, 1568], { dur: .6, gap: .14, vol: .07, type: 'triangle' }),
  step: () => tone([330], { dur: .09, vol: .035, type: 'triangle' }),
  turn: () => tone([440, 494], { dur: .08, gap: .05, vol: .03 }),
  gem: () => tone([1047, 1319, 1568, 2093], { dur: .35, gap: .06, vol: .05, type: 'triangle' }),
  fail: () => tone([262, 220], { dur: .25, gap: .12, vol: .05 }),
  run: () => tone([523, 659, 784], { dur: .2, gap: .07, vol: .05, type: 'triangle' }),
  win: () => tone([784, 988, 1175, 1568, 1976], { dur: .55, gap: .1, vol: .07, type: 'triangle' })
};
const ICON_ON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
function paintMute() { $('#muteBtn').innerHTML = muted ? ICON_OFF : ICON_ON; $('#muteBtn').setAttribute('aria-label', muted ? 'تشغيل الصوت' : 'كتم الصوت'); }
$('#muteBtn').addEventListener('click', () => { muted = !muted; store.set(MKEY, muted); paintMute(); SND.tap(); });
paintMute();

/* ---------- أدوات ---------- */
const chById = id => BANK.challenges.find(c => c.id === id);
const answeredIn = ch => ch.questions.filter(q => q.id in S.answers).length;
// التحديات الظاهرة في الواجهة (المخفية تبقى محفوظة في بنك الأسئلة)
const VISIBLE = BANK.challenges.filter(c => !c.hidden);
const PLAYABLE = VISIBLE.filter(c => c.questions.length);   // التحديات «قريبًا» بلا ألعاب لا تُحتسب بعد
const totalQ = () => PLAYABLE.reduce((a, c) => a + c.questions.length, 0);
const allDone = () => PLAYABLE.length > 0 && PLAYABLE.every(c => S.medals[c.id]);
const isCubes = c => c && (c.mode === 'cubes' || c.mode === 'games');   // تحديات الألعاب: نتيجتها إنجاز أو تخطٍّ
const is3D = c => c && c.mode === 'game3d';
// الصحة في تحدي اللعبة تُحسب بالتنفيذ الفعلي للكود المختار عبر المحرك
function isCorrect(c, q) {
  if (!(q.id in S.answers)) return false;
  if (q.type === 'mcq') return S.answers[q.id] === q.answer;   // أسئلة اختيار من متعدد داخل تحديات الألعاب
  if (isCubes(c)) return S.answers[q.id] === 'solved';
  if (is3D(c)) return !!window.CodeEngine && CodeEngine.run(q, q.options[S.answers[q.id]]).success;
  return S.answers[q.id] === q.answer;
}
const progText = l => l.map(b => typeof b === 'object' ? `Repeat ${b.repeat} { ${progText(b.body || [])} }` : b).join(', ');
// تحقق تلقائي من مراحل اللعبة: خيار واحد فقط ينجح وهو المسجّل كإجابة
if (window.CodeEngine) BANK.challenges.filter(is3D).forEach(c => c.questions.forEach(q => {
  const v = CodeEngine.verify(q);
  if (!v.ok) console.error(`[شفرة الإبداع] المرحلة ${q.id}: الخيارات الناجحة ${JSON.stringify(v.winners)} لا تطابق answer=${q.answer}`);
}));
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fmtTime(ms) {
  const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
  const p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
function fmtDate(d) { d = new Date(d); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; }
const elapsed = () => S.startedAt ? (S.finishedAt || Date.now()) - S.startedAt : 0;

function show(name) {
  window.renderCrown && renderCrown();
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('on'));
  document.body.classList.toggle('ingame', name === 'game' || name === 'cubes' || name === 'play');
  // «نور الطريق» يحتفظ بأجوائه البنفسجية الداكنة لإبراز المسار الذهبي
  document.body.classList.toggle('night', S.current === 'light' && (name === 'play' || name === 'quiz'));
  $('#s-' + name).classList.add('on');
  if (name === 'final') $('#s-cert').classList.add('on');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- المؤقت ---------- */
function tick() {
  const on = !!S.startedAt && location.hash !== '#teacher';
  $('#timer').hidden = !on;
  if (on) { $('#timerTxt').textContent = fmtTime(elapsed()); $('#gTime').textContent = fmtTime(elapsed()); }
  const cg = S.current && S.cubeLevel && S.games[S.cubeLevel];
  if (cg && !cg.result) { $('#cTime').textContent = fmtTime(Date.now() - cg.start); $('#pTime').textContent = fmtTime(Date.now() - cg.start); }
}
setInterval(tick, 1000);

/* ---------- رسومات ---------- */
const GOLD_DEFS = id => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2c4"/><stop offset=".4" stop-color="#e0bb68"/><stop offset=".75" stop-color="#9a742e"/><stop offset="1" stop-color="#f3d98f"/></linearGradient></defs>`;
const GATE_ICON = {
  focus: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi8')}<circle cx="60" cy="60" r="46" fill="none" stroke="url(#gi8)" stroke-width="6"/><circle cx="60" cy="60" r="30" fill="none" stroke="#fff4cc" stroke-width="5"/><circle cx="60" cy="60" r="14" fill="url(#gi8)"/><path d="M60 6v20M60 94v20M6 60h20M94 60h20" stroke="url(#gi8)" stroke-width="5" stroke-linecap="round"/></svg>`,
  light: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi7')}<circle cx="60" cy="54" r="30" fill="#ffd978" opacity=".18"/><path d="M48 30h24l-4-8H52z" fill="url(#gi7)"/><rect x="44" y="30" width="32" height="44" rx="10" fill="#fff4cc" stroke="url(#gi7)" stroke-width="5"/><path d="M60 40c6 6 6 14 0 20-6-6-6-14 0-20z" fill="#f0a830"/><path d="M50 74h20l-4 8H54z" fill="url(#gi7)"/><path d="M20 104c14-8 26-12 40-12s26 4 40 12" fill="none" stroke="url(#gi7)" stroke-width="5" stroke-linecap="round"/></svg>`,
  ideas: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi4')}<g stroke="#7a5a1c" stroke-width="1.5" stroke-linejoin="round"><path d="M40 56l20-10 20 10-20 10z" fill="#fff4cc"/><path d="M40 56v22l20 10V66z" fill="url(#gi4)"/><path d="M80 56v22L60 88V66z" fill="#a77d33"/><path d="M20 78l20-10 20 10-20 10z" fill="#e9d8ff"/><path d="M20 78v20l20 10V88z" fill="#9d63f0"/><path d="M60 78v20l-20 10V88z" fill="#5b2ea6"/><path d="M60 78l20-10 20 10-20 10z" fill="#f6f2fb"/><path d="M60 78v20l20 10V88z" fill="#d9d0e8"/><path d="M100 78v20l-20 10V88z" fill="#b3a6c9"/><path d="M40 34l20-10 20 10-20 10z" fill="#c9fff3"/><path d="M40 34v12l20 10V44z" fill="#2a9d8f"/><path d="M80 34v12L60 56V44z" fill="#1d7066"/></g></svg>`,
  secrets: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi5')}<circle cx="42" cy="46" r="22" fill="none" stroke="url(#gi5)" stroke-width="10"/><circle cx="42" cy="46" r="7" fill="url(#gi5)"/><path d="M58 60l40 40M84 86l10-10M74 76l8-8" stroke="url(#gi5)" stroke-width="10" stroke-linecap="round"/></svg>`,
  memory: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi6')}<rect x="14" y="30" width="44" height="60" rx="8" fill="url(#gi6)" transform="rotate(-12 36 60)"/><rect x="62" y="30" width="44" height="60" rx="8" fill="#fff4cc" stroke="url(#gi6)" stroke-width="4" transform="rotate(10 84 60)"/><path d="M84 46l5 10 11 2-8 7 2 11-10-5-10 5 2-11-8-7 11-2z" fill="#9a742e" transform="rotate(10 84 60)"/><path d="M36 50l4 8 9 1-6 6 1 9-8-4-8 4 1-9-6-6 9-1z" fill="#fff4cc" transform="rotate(-12 36 60)"/></svg>`,
  code: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi1')}<rect x="14" y="26" width="92" height="68" rx="16" fill="url(#gi1)"/><rect x="22" y="34" width="76" height="52" rx="10" fill="#2a1150"/><path d="M48 46L34 60l14 14M72 46l14 14-14 14M64 42l-8 36" fill="none" stroke="#f6e3a8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><rect x="40" y="96" width="40" height="8" rx="4" fill="url(#gi1)"/></svg>`,
  minds: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi2')}<path d="M60 10l38 30-38 70-38-70z" fill="url(#gi2)"/><path d="M22 40h76M60 10l-14 30 14 70 14-70z" fill="none" stroke="#7a5a1c" stroke-width="2.5" stroke-linejoin="round"/><path d="M46 40l14-30" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><path d="M98 14l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff4cc"/></svg>`,
  impact: `<svg class="gico" viewBox="0 0 120 120">${GOLD_DEFS('gi3')}<circle cx="60" cy="60" r="50" fill="#3d230c" stroke="url(#gi3)" stroke-width="5"/><g fill="none" stroke="url(#gi3)" stroke-width="5" stroke-linecap="round"><path d="M38 70c0-16 10-28 22-28s22 12 22 28"/><path d="M47 82c-2-6-3-10-3-14 0-10 7-17 16-17s16 7 16 17c0 8-3 14-6 20"/><path d="M60 60c0 12 2 20 6 28"/><path d="M30 52c6-12 17-20 30-20s24 8 30 20"/><path d="M53 92c-3-6-4-13-4-22"/></g></svg>`
};
function medalSVG(id, small) {
  return `<svg viewBox="0 0 200 240" aria-hidden="true">${GOLD_DEFS('md' + id)}
  <path d="M62 0h34l-16 96H46z" fill="#6a3dbd"/><path d="M104 0h34l16 96h-34z" fill="#4b2787"/>
  <path d="M70 0h10L66 96h-8zM120 0h10l12 96h-8z" fill="#d6b061" opacity=".8"/>
  <circle cx="100" cy="150" r="78" fill="url(#md${id})"/>
  <circle cx="100" cy="150" r="62" fill="none" stroke="#8a6622" stroke-width="3" stroke-dasharray="3 6"/>
  <circle cx="100" cy="150" r="52" fill="#b48a3c"/><circle cx="100" cy="150" r="52" fill="url(#md${id})" opacity=".55"/>
  <path d="M100 116l10 21 23 3-17 16 4 23-20-11-20 11 4-23-17-16 23-3z" fill="#fff4cc" stroke="#8a6622" stroke-width="2"/>
  ${small ? '' : '<ellipse cx="78" cy="112" rx="26" ry="12" fill="#fff" opacity=".35" transform="rotate(-30 78 112)"/>'}
  </svg>`;
}

/* ---------- التسجيل ---------- */
$('#regForm').addEventListener('submit', e => {
  e.preventDefault();
  const mother = $('#fMother').value.trim(), student = $('#fStudent').value.trim(), grade = '', section = $('#fSection').value;
  if (!mother || !student || !section) { $('#regErr').textContent = 'فضلًا، أكملي جميع الحقول لنبدأ الرحلة.'; return; }
  $('#regErr').textContent = '';
  S = blank();
  S.profile = { mother, student, grade, section };
  S.startedAt = Date.now();
  S.stage = 'hub';
  save(); SND.gate(); tick();
  renderHub();
});

/* ---------- البوابات ---------- */
function renderHub() {
  const done = PLAYABLE.filter(c => S.medals[c.id]).length;
  const first = (S.profile?.mother || '').split(' ')[0];
  $('#hubTitle').textContent = done ? `أحسنتِ يا ${first}، تابعي رحلتكِ` : `أهلًا بكِ يا ${first}، اختاري بوابتكِ الأولى`;
  $('#hubSub').textContent = done ? `حصدتِ ${done} من ${PLAYABLE.length} أوسمة ذهبية. البوابات المتبقية بانتظاركِ.` : 'بوابات التحدي تنتظركِ، ابدئي بأيّها شئتِ. كل بوابة تمنحكِ وسامًا ذهبيًا عند إتمامها.';
  $('#gates').style.setProperty('--gn', VISIBLE.length);
  $('#hubDone').innerHTML = `التحديات المكتملة: <b>${done}</b> من ${PLAYABLE.length}`;
  $('#gates').innerHTML = VISIBLE.map(c => {
    const n = c.questions.length, a = answeredIn(c), fin = !!S.medals[c.id], soon = !n;
    const wait = !fin && c.questions.some(q => !(q.id in S.answers) && S.skipped && S.skipped[q.id]);
    const st = soon ? 'قريبًا' : fin ? 'تم الإنجاز' : wait ? 'أكملي اللعبة' : a ? 'متابعة' : 'ابدئي';
    return `<button class="gate t-${esc(c.theme || c.id)} ${fin ? 'done' : ''} ${soon ? 'soon' : ''}" data-id="${esc(c.id)}" ${fin || soon ? 'aria-disabled="true"' : ''} aria-label="${esc(c.title)} — ${st}">
      <div class="arch">${fin ? `<div class="seal"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="sl${esc(c.id)}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2c4"/><stop offset=".5" stop-color="#d6b061"/><stop offset="1" stop-color="#8a6622"/></linearGradient></defs><path d="M50 3l8 9 12-3 3 12 12 3-3 12 9 8-9 8 3 12-12 3-3 12-12-3-8 9-8-9-12 3-3-12-12-3 3-12-9-8 9-8-3-12 12-3 3-12 12 3z" fill="url(#sl${esc(c.id)})"/><circle cx="50" cy="50" r="30" fill="#2a1150" stroke="#fff4cc" stroke-width="2"/><path d="M35 51l10 10 21-22" fill="none" stroke="#ffd978" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg><span>تم الإنجاز</span></div>` : ''}
        <div class="door">${GATE_ICON[c.theme] || GATE_ICON.code}<h3>${esc(c.title)}</h3><small>${esc(c.tagline || '')}</small></div></div>
      <div class="pedestal"></div>
      <div class="gstat"><span>${st}</span><div class="gpbar"><i style="width:${n ? a / n * 100 : 0}%"></i></div><b>${a}/${n}</b></div>
    </button>`;
  }).join('');
  S.stage = 'hub'; S.current = null; save();
  window.Game3D && Game3D.unmount();
  window.CubeGame && CubeGame.unmount();
  if (mini) { mini.destroy(); mini = null; }
  show('hub');
}
$('#gates').addEventListener('click', e => {
  const g = e.target.closest('.gate'); if (!g) return;
  const id = g.dataset.id;
  if (S.medals[id] || !chById(id).questions.length) { SND.tap(); return; }
  SND.gate();
  S.skipped = S.skipped || {};
  chById(id).questions.forEach(q => delete S.skipped[q.id]);   // العودة إلى اللعبة المتخطّاة أولًا
  S.current = id; S.stage = 'quiz'; save();
  openChallenge(chById(id));
});

/* ---------- السؤال ---------- */
let picked = null;
function blk(b) {
  if (b.body) return `<div class="blk c ${esc(b.k || 'control')}"><div class="cap">${esc(b.t)}</div><div class="in">${b.body.map(blk).join('')}</div><div class="foot"></div></div>`;
  return `<div class="blk ${esc(b.k || 'motion')}">${esc(b.t)}</div>`;
}
function renderQuestion(first) {
  const ch = chById(S.current);
  if (!ch) return renderHub();
  S.skipped = S.skipped || {};
  const i = ch.questions.findIndex(q => !(q.id in S.answers) && !S.skipped[q.id]);
  if (i < 0) return isCubes(ch) ? renderCubes() : finishChallenge(ch);
  const q = ch.questions[i];
  if (isCubes(ch) && q.type !== 'mcq') return renderCubes();
  const pool = isCubes(ch) ? ch.questions.filter(x => x.type === 'mcq') : ch.questions, n = pool.length, qi = pool.indexOf(q);
  if (!S.orders[q.id]) { S.orders[q.id] = shuffle(q.options.map((_, k) => k)); save(); }
  picked = null;
  S.seen = S.seen || {};
  if (q.intro && !S.seen[q.id]) {
    return bridge(q.intro.title, q.intro.text, 'ابدئي', () => { S.seen[q.id] = 1; save(); renderQuestion(); });
  }
  $('#qTitle').textContent = ch.title;
  $('#qCount').textContent = `سؤال ${qi + 1} من ${n}`;
  $('#qProg').style.width = `${qi / n * 100}%`;
  $('#qProgBox').setAttribute('aria-valuenow', qi);
  $('#qProgBox').setAttribute('aria-valuemax', n);
  const tag = q.tag || (q.type !== 'mcq' && q.type);
  const tags = [tag && `<span class="qtag">${esc(tag)}</span>`, q.competency && `<span class="qtag gold">الكفاية: ${esc(q.competency)}</span>`].filter(Boolean).join('');
  let media = '';
  if (q.blocks) media += `<div style="text-align:center">${'<div class="blocks">' + q.blocks.map(blk).join('') + '</div>'}</div>`;
  if (q.sequence) media += `<div class="seq">${q.sequence.map(s => `<span class="${s === '?' ? 'q' : ''}">${esc(s)}</span>`).join('')}</div>`;
  if (q.image) media += /^\s*<svg/i.test(q.image) ? `<div class="qimg">${q.image}</div>` : `<img class="qimg" src="${esc(q.image)}" alt="">`;
  const card = $('#qCard');
  card.innerHTML = `${tags ? `<div class="qtags">${tags}</div>` : ''}<p class="qtext">${esc(q.text)}</p>${media}
    <div class="opts" id="opts" role="radiogroup" aria-label="الخيارات">${S.orders[q.id].map((orig, pos) =>
      `<button class="opt" role="radio" aria-checked="false" data-o="${orig}"><span class="lt">${LETTERS[pos] || pos + 1}</span><span>${esc(q.options[orig])}</span></button>`).join('')}</div>
    <div class="qfoot"><span class="note">بعد اعتماد الإجابة لا يمكن تغييرها.</span><button class="btn" id="confirmBtn" disabled>اعتماد الإجابة</button></div>`;
  card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
  show('quiz');
}
$('#qCard').addEventListener('click', e => {
  const o = e.target.closest('.opt');
  if (o && !$('#opts').classList.contains('locked')) {
    document.querySelectorAll('.opt').forEach(x => { x.classList.toggle('sel', x === o); x.setAttribute('aria-checked', x === o); });
    picked = +o.dataset.o; $('#confirmBtn').disabled = false; SND.pick(); return;
  }
  if (e.target.closest('#confirmBtn') && picked !== null) {
    const ch = chById(S.current), q = ch.questions.find(q => !(q.id in S.answers) && !(S.skipped && S.skipped[q.id]));
    if (!q) return;
    S.answers[q.id] = picked;
    const right = picked === q.answer, gem = right && q.gem && !S.gems.includes(q.gem) ? q.gem : null;
    if (gem) S.gems.push(gem);          // الجوهرة تُكتسب مرة واحدة فقط
    save();
    $('#opts').classList.add('locked'); $('#confirmBtn').disabled = true;
    const a = answeredIn(ch);
    $('#qProg').style.width = `${a / ch.questions.length * 100}%`;
    // إظهار الإجابة الصحيحة (وعند الخطأ: إبراز الصحيحة دون منح الجوهرة)
    document.querySelectorAll('.opt').forEach(o => { const v = +o.dataset.o; if (v === q.answer) o.classList.add('right'); else if (v === picked) o.classList.add('wrong'); });
    $('.qfoot .note').textContent = right ? 'إجابة صحيحة' : 'الإجابة الصحيحة مظلّلة بالذهبي';
    $('.qfoot .note').classList.add(right ? 'ok' : 'no');
    right ? SND.confirm() : SND.fail();
    const ch2 = chById(S.current), after = () => isCubes(ch2) ? renderCubes() : renderQuestion();
    const go = () => q.outro ? bridge(null, q.outro, 'متابعة', after, { lux: q.outroLux }) : after();
    setTimeout(() => gem ? awardGem(gem).then(go) : go(), right ? 650 : 1700);
  }
});
$('#qBack').addEventListener('click', () => { SND.tap(); renderHub(); });

/* ---------- لعبة «شفرة الإبداع» ثلاثية الأبعاد ---------- */
const BI = {
  move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M6 11l6-6 6 6"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4L4 9l5 5"/><path d="M4 9h9a6 6 0 016 6v5"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4l5 5-5 5"/><path d="M20 9h-9a6 6 0 00-6 6v5"/></svg>',
  collect: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3h12l4 6-10 12L2 9z" opacity=".9"/><path d="M2 9h20M9 3l3 6 3-6M12 21L9 9M12 21l3-12" stroke="#0003" stroke-width="1" fill="none"/></svg>',
  rep: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/></svg>',
  run: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 001.5.9l12-7.5a1 1 0 000-1.7l-12-7.5A1 1 0 007 4.5z"/></svg>'
};
const BL = { move: 'Move Forward', left: 'Turn Left', right: 'Turn Right', collect: 'Collect' };
function progHTML(list, pre = '') {
  return list.map((b, i) => {
    const id = pre + i;
    if (b && typeof b === 'object') return `<div class="cb rep" data-id="${id}"><div class="rh">${BI.rep}Repeat <span class="num">${+b.repeat}</span><span class="tw">times</span><span class="iter"></span></div><div class="rb">${progHTML(b.body || [], id + '.')}</div><div class="rf"></div></div>`;
    return `<div class="cb ${esc(b)}" data-id="${id}">${BI[b] || ''}${esc(BL[b] || b)}</div>`;
  }).join('');
}
let gPick = null, gRunning = false, g3dOk = null;
function renderGame() {
  const ch = chById(S.current);
  if (!ch) return renderHub();
  const i = ch.questions.findIndex(q => !(q.id in S.answers) && !(S.skipped && S.skipped[q.id]));
  if (i < 0) { window.Game3D && Game3D.unmount(); return finishChallenge(ch); }
  const lv = ch.questions[i], n = ch.questions.length;
  if (!S.orders[lv.id]) { S.orders[lv.id] = shuffle(lv.options.map((_, k) => k)); save(); }
  gPick = null; gRunning = false;
  $('#gNum').textContent = i + 1; $('#gTot').textContent = n;
  $('#gProg').style.width = `${i / n * 100}%`;
  $('#gLvlName').textContent = lv.title || `المرحلة ${i + 1}`;
  $('#gMission').textContent = lv.mission || 'اختاري الكود الذي يوصل الشخصية إلى الجوهرة ويجمعها.';
  $('#gResult').className = 'result'; $('#gResult').innerHTML = '';
  $('#gOpts').className = 'ogrid';
  $('#gOpts').innerHTML = S.orders[lv.id].map((orig, pos) => `<button class="ocard" role="radio" aria-checked="false" data-o="${orig}" aria-label="الخيار ${'ABCD'[pos]}">
      <span class="lt">${'ABCD'[pos]}</span><div class="prog"><div class="cb hat">${BI.run}when run</div>${progHTML(lv.options[orig])}</div></button>`).join('');
  $('#runBtn').disabled = true; $('#gBack').disabled = false;
  show('game');
  requestAnimationFrame(() => {
    if (g3dOk === null || g3dOk) g3dOk = !!(window.Game3D && Game3D.available() && Game3D.mount($('#stage3d')));
    if (g3dOk) Game3D.load(lv);
    else if (!$('#stage3d .noscene')) $('#stage3d').insertAdjacentHTML('beforeend', '<div class="noscene">تعذّر تحميل المشهد ثلاثي الأبعاد على هذا الجهاز.<br>يمكنكِ المتابعة، وسيُنفَّذ الكود مع إضاءة البلوكات.</div>');
  });
}
$('#gOpts').addEventListener('click', e => {
  const c = e.target.closest('.ocard');
  if (!c || gRunning || $('#gOpts').classList.contains('locked')) return;
  document.querySelectorAll('.ocard').forEach(x => { x.classList.toggle('sel', x === c); x.setAttribute('aria-checked', x === c); });
  gPick = +c.dataset.o; $('#runBtn').disabled = false; SND.pick();
});
$('#runBtn').addEventListener('click', async () => {
  if (gPick === null || gRunning) return;
  const ch = chById(S.current), lv = ch.questions.find(q => !(q.id in S.answers) && !(S.skipped && S.skipped[q.id]));
  if (!lv) return;
  gRunning = true;
  S.answers[lv.id] = gPick; save();               // محاولة واحدة: تُعتمد لحظة الضغط على Run
  $('#gOpts').classList.add('locked'); $('#runBtn').disabled = true; $('#gBack').disabled = true;
  SND.run();
  const res = CodeEngine.run(lv, lv.options[gPick]);
  const card = document.querySelector('.ocard.sel');
  const hl = s => {
    card.querySelectorAll('.hl').forEach(x => x.classList.remove('hl'));
    const parts = s.id.split('.');
    parts.forEach((_, k) => { const el = card.querySelector(`[data-id="${parts.slice(0, k + 1).join('.')}"]`); if (el) el.classList.add('hl'); });
    if (s.op === 'repeat') { const el = card.querySelector(`[data-id="${s.id}"] .iter`); if (el) el.textContent = `${s.iter}/${s.of}`; }
  };
  await new Promise(r => setTimeout(r, 350));
  if (g3dOk) await Game3D.play(res.steps, hl, SND);
  else for (const s of res.steps) { hl(s); await new Promise(r => setTimeout(r, 450)); }
  card.querySelectorAll('.hl').forEach(x => x.classList.remove('hl'));
  const last = ch.questions.every(q => q.id in S.answers);
  $('#gProg').style.width = `${ch.questions.filter(q => q.id in S.answers).length / ch.questions.length * 100}%`;
  const next = last ? 'إنهاء التحدي' : 'المرحلة التالية';
  if (res.success) {
    SND.win();
    if (g3dOk) Game3D.celebrate();
    $('#gResult').innerHTML = `<svg class="ic" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="#d6b061"/><path d="M24 11l4 8.5 9 1.2-6.6 6.3 1.7 9-8.1-4.4-8.1 4.4 1.7-9-6.6-6.3 9-1.2z" fill="#fff4cc"/></svg>
      <div><h3>أحسنتِ! وصلتِ إلى الجوهرة</h3><p>نفّذ الكود المهمة بنجاح.</p></div><button class="btn" id="gNext">${next}</button>`;
  } else {
    $('#gResult').innerHTML = `<svg class="ic" viewBox="0 0 48 48"><circle cx="24" cy="24" r="22" fill="#efe6fb"/><path d="M16 24h16" stroke="#6a3dbd" stroke-width="4" stroke-linecap="round"/></svg>
      <div><h3>انتهت المحاولة</h3><p>لم يُكمل هذا الكود المهمة. تابعي إلى ما بعدها.</p></div><button class="btn" id="gNext">${next}</button>`;
  }
  $('#gResult').classList.add('on');
  $('#gNext').addEventListener('click', () => { SND.tap(); renderGame(); });
  setTimeout(() => $('#gNext') && $('#gNext').focus(), 200);
  gRunning = false;
});
$('#gBack').addEventListener('click', () => { if (!gRunning) { SND.tap(); renderHub(); } });

function openChallenge(c) { return isCubes(c) ? renderCubes() : is3D(c) ? renderGame() : renderQuestion(true); }

/* ---------- لعبة «مهندسة المكعبات» ---------- */
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
const cubeIcon = hex => `<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M22 4l17 9-17 9-17-9z" fill="${shade(hex, 1.25)}"/><path d="M5 13v18l17 9V22z" fill="${hex}"/><path d="M39 13v18l-17 9V22z" fill="${shade(hex, .72)}"/><path d="M22 4l17 9-17 9-17-9z M5 13v18l17 9 17-9V13" fill="none" stroke="#0002" stroke-width="1"/></svg>`;
let cubesOk = null, cubeColor = null, cubeBusy = false;
const skippedIn = ch => ch.questions.filter(q => !(q.id in S.answers) && S.skipped && S.skipped[q.id]);
function cubeLevelNow(ch) { S.skipped = S.skipped || {}; return ch.questions.find(q => !(q.id in S.answers) && !S.skipped[q.id]); }
// استئناف وقت اللعبة بعد العودة إليها (لا يُحتسب وقت الغياب على اللعبة نفسها)
function resumeGame(id) { const g = S.games[id]; if (g && g.paused) { g.start += Date.now() - g.paused; delete g.paused; } }
// تخطي اللعبة الآن: تبقى مفتوحة ومحفوظة للعودة إليها من البوابة
function skipLater() {
  const id = S.cubeLevel; S.skipped = S.skipped || {};
  if (id) { S.skipped[id] = 1; if (S.games[id]) S.games[id].paused = Date.now(); }
  if (mini) { mini.destroy(); mini = null; }
  save(); SND.tap(); renderCubes();
}
// انتهت أسئلة التحدي وبقيت لعبة متخطّاة: لا وسام بعد، والبوابة تبقى مفتوحة
function challengeLeft(ch) {
  window.CubeGame && CubeGame.unmount(); S.cubeLevel = null;
  const left = skippedIn(ch).map(q => `«${esc(q.title || 'اللعبة')}»`).join('، ');
  dialog(`<h3>بقيت خطوة لإكمال «${esc(ch.title)}»</h3><p>أنجزتِ ما تبقّى من هذا التحدي، وما زالت ${left} بانتظاركِ. يمكنكِ العودة إليها من البوابة في أي وقت، ويُمنح الوسام عند إكمالها.</p><div class="row"><button class="btn" id="doLeft">العودة إلى البوابات</button></div>`);
  $('#doLeft').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); renderHub(); });
}
function renderTray() {
  if (!window.CubeGame) return;
  const inv = CubeGame.inventory();
  $('#cTray').innerHTML = Object.entries(inv).map(([c, n]) => {
    const d = CubeGame.COLORS[c] || { hex: '#888', name: c };
    return `<button class="chipc ${n <= 0 ? 'empty' : ''} ${cubeColor === c ? 'sel' : ''}" data-c="${esc(c)}" aria-pressed="${cubeColor === c}" aria-label="${esc(d.name)} — متبقٍّ ${n}">${cubeIcon(d.hex)}<span>${esc(d.name)}</span><span class="cnt">${n}</span></button>`;
  }).join('');
}
function setTool(t) {
  document.querySelectorAll('.tool[data-tool]').forEach(b => { b.classList.toggle('on', b.dataset.tool === t); b.setAttribute('aria-checked', b.dataset.tool === t); });
  $('#cBuildHelp').textContent = t === 'add' ? 'اسحبي المكعب إلى الخانة • لإرجاعه اسحبيه خارج اللوحة • اسحبي الفراغ للتدوير' : t === 'move' ? 'اسحبي المكعب إلى مكانه الجديد، أو خارج اللوحة لإرجاعه • اسحبي الفراغ للتدوير' : 'اضغطي على المكعب لإزالته • اسحبي للتدوير';
}
// على الجوال: الصينية تظهر داخل مساحة البناء نفسها حتى يكون السحب قصيرًا وسهلًا
const phoneMQ = matchMedia('(max-width:700px)');
function placeTray() {
  const tray = $('#cTray');
  if (phoneMQ.matches) { if (tray.parentNode !== $('#cBuild')) $('#cBuild').appendChild(tray); tray.classList.add('inbox'); }
  else if (tray.classList.contains('inbox')) { $('#cTrayHome').appendChild(tray); tray.classList.remove('inbox'); }
}
phoneMQ.addEventListener ? phoneMQ.addEventListener('change', placeTray) : phoneMQ.addListener(placeTray);
function renderCubes() {
  const ch = chById(S.current);
  if (!ch) return renderHub();
  const lv = cubeLevelNow(ch);
  if (mini) { mini.destroy(); mini = null; }
  if (!lv) { if (skippedIn(ch).length) return challengeLeft(ch); window.CubeGame && CubeGame.unmount(); S.cubeLevel = null; return finishChallenge(ch); }
  const gpool = ch.questions.filter(q => q.type !== 'mcq'), i = Math.max(0, gpool.indexOf(lv)), n = gpool.length;   // عدّاد الألعاب فقط
  if (lv.type === 'mcq') { window.CubeGame && CubeGame.unmount(); S.cubeLevel = null; save(); return renderQuestion(); }
  if (lv.type && lv.type !== 'cubes') { window.CubeGame && CubeGame.unmount(); return renderMini(ch, lv, i, n); }
  S.cubeLevel = lv.id;
  if (!S.games[lv.id]) S.games[lv.id] = { start: Date.now(), checks: 0 };
  resumeGame(lv.id);
  save();
  cubeColor = null; cubeBusy = false;
  $('#cChTitle').textContent = ch.title;
  $('#cLvl').textContent = n > 1 ? `${lv.title} — ${i + 1} من ${n}` : lv.title;
  $('#cProg').style.width = `${i / n * 100}%`;
  $('#cMission').textContent = lv.mission || '';
  $('#cHint').textContent = '';
  $('#cTime').textContent = fmtTime(Date.now() - S.games[lv.id].start);
  $('#cCheck').disabled = false; $('#cSkip').disabled = false;
  setTool('add');
  placeTray();
  show('cubes');
  requestAnimationFrame(() => {
    if (cubesOk === null || cubesOk) cubesOk = !!(window.CubeGame && CubeGame.available() && CubeGame.mount($('#cModel'), $('#cBuild'), {
      onChange: d => { S.drafts[S.cubeLevel] = d; save(); renderTray(); $('#cHint').textContent = ''; },
      onHint: t => { $('#cHint').textContent = t; },
      onColor: c => { cubeColor = c; renderTray(); },
      onSound: k => (k === 'place' ? SND.pick : k === 'remove' ? SND.tap : SND.turn)()
    }));
    if (!cubesOk) { $('#cHint').textContent = 'تعذّر تحميل المشهد ثلاثي الأبعاد على هذا الجهاز. تأكّدي من الاتصال بالإنترنت ثم حدّثي الصفحة.'; return; }
    if (!CubeGame.validate(lv)) console.error(`[مهندسة المكعبات] النموذج ${lv.id} فيه مكعب معلّق في الهواء`);
    CubeGame.load(lv, S.drafts[lv.id]);
    CubeGame.setLinked(true);
    renderTray();
  });
}
/* سحب مكعب من الصينية وإفلاته على مساحة البناء (يعمل باللمس والفأرة) */
let trayDrag = null, trayJustDragged = false;
$('#cTray').addEventListener('pointerdown', e => {
  const b = e.target.closest('.chipc'); if (!b || b.classList.contains('empty') || !window.CubeGame || e.button > 0) return;
  trayDrag = { b, c: b.dataset.c, x: e.clientX, y: e.clientY, id: e.pointerId, fly: null };
  try { b.releasePointerCapture && b.hasPointerCapture(e.pointerId) && b.releasePointerCapture(e.pointerId); } catch (err) {}
});
addEventListener('pointermove', e => {
  const d = trayDrag; if (!d || e.pointerId !== d.id) return;
  if (!d.fly) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
    const hex = (CubeGame.COLORS[d.c] || { hex: '#888' }).hex;
    d.fly = document.createElement('div'); d.fly.className = 'cubefly'; d.fly.innerHTML = cubeIcon(hex);
    document.body.appendChild(d.fly); d.b.classList.add('dragging');
    // لا نعيد رسم الصينية أثناء السحب حتى لا يضيع الإصبع
    cubeColor = d.c; CubeGame.setColor(cubeColor); setTool('add'); SND.tap();
    document.querySelectorAll('#cTray .chipc').forEach(x => x.classList.toggle('sel', x === d.b));
  }
  e.preventDefault();
  d.fly.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
  const ok = CubeGame.previewAt(e.clientX, e.clientY - 26, d.c);   // نرفع نقطة الإفلات قليلًا فوق الإصبع ليظهر المكعب الشفاف
  d.fly.classList.toggle('ok', ok);
  $('#cBuild').classList.toggle('dropon', ok);
});
const trayEnd = e => {
  const d = trayDrag; if (!d || e.pointerId !== d.id) return;
  trayDrag = null;
  if (!d.fly) return;
  const placed = e.type === 'pointerup' && CubeGame.dropAt(e.clientX, e.clientY - 26, d.c);
  if (!placed && e.type === 'pointerup') $('#cHint').textContent = 'أفلتي المكعب فوق خانة في مساحة البناء.';
  d.fly.remove(); $('#cBuild').classList.remove('dropon');
  trayJustDragged = true; setTimeout(() => trayJustDragged = false, 50);
  if (!placed) CubeGame.previewAt(-1, -1, d.c);
  renderTray();
};
addEventListener('pointerup', trayEnd);
addEventListener('pointercancel', trayEnd);
$('#cTray').addEventListener('click', e => {
  if (trayJustDragged) return;
  const b = e.target.closest('.chipc'); if (!b || !window.CubeGame) return;
  cubeColor = cubeColor === b.dataset.c ? null : b.dataset.c;
  CubeGame.setColor(cubeColor); setTool('add'); renderTray(); SND.tap();
});
document.querySelectorAll('.tool[data-tool]').forEach(b => b.addEventListener('click', () => {
  if (!window.CubeGame) return; CubeGame.setTool(b.dataset.tool); setTool(b.dataset.tool); SND.tap();
  if (b.dataset.tool !== 'add') { cubeColor = null; renderTray(); }
}));
$('#cUndo').addEventListener('click', () => { if (window.CubeGame && CubeGame.undo()) SND.tap(); });
$('#cClear').addEventListener('click', () => {
  if (!window.CubeGame) return;
  dialog(`<h3>مسح مساحة البناء؟</h3><p>ستُزال جميع المكعبات من مساحة البناء، ويمكنكِ التراجع بعدها.</p><div class="row"><button class="btn" id="doClear">نعم، امسحي</button><button class="btn ghost" data-close>إلغاء</button></div>`);
  $('#doClear').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); CubeGame.clear(); });
});
$('#cReset').addEventListener('click', () => { window.CubeGame && CubeGame.resetView(); SND.tap(); });
$('#cRotL').addEventListener('click', () => { window.CubeGame && CubeGame.rotate && CubeGame.rotate(-1); SND.tap(); });
$('#cRotR').addEventListener('click', () => { window.CubeGame && CubeGame.rotate && CubeGame.rotate(1); SND.tap(); });
$('#cLink').addEventListener('click', () => {
  const on = !$('#cLink').classList.contains('on');
  $('#cLink').classList.toggle('on', on); $('#cLink').setAttribute('aria-pressed', on);
  window.CubeGame && CubeGame.setLinked(on); SND.tap();
});
function endCubeLevel(result) {
  const id = S.cubeLevel, g = S.games[id];
  g.result = result; g.ms = Date.now() - g.start; g.end = Date.now();
  if (S.skipped) delete S.skipped[id];
  S.answers[id] = result; delete S.drafts[id]; save();
  const ch = chById(S.current);
  const w = `${ch.questions.filter(q => q.id in S.answers).length / ch.questions.length * 100}%`;
  $('#cProg').style.width = w; $('#pProg').style.width = w;
  return g;
}
$('#cCheck').addEventListener('click', async () => {
  if (!cubesOk || cubeBusy) return;
  const lv = chById(S.current).questions.find(q => q.id === S.cubeLevel);
  const r = CubeGame.check();
  S.games[lv.id].checks = (S.games[lv.id].checks || 0) + 1; save();
  if (!r.ok) {
    SND.fail();
    $('#cBuild').classList.remove('shake'); void $('#cBuild').offsetWidth; $('#cBuild').classList.add('shake');
    $('#cHint').textContent = r.placed < r.total
      ? `التركيب لم يكتمل بعد: وضعتِ ${r.placed} من ${r.total} مكعبات.`
      : 'التركيب لا يطابق النموذج بعد. راجعي الألوان والمواقع والارتفاعات، واستعيني بالتدوير.';
    return;
  }
  cubeBusy = true; $('#cCheck').disabled = true; $('#cSkip').disabled = true;
  const g = endCubeLevel('solved');
  SND.win(); confetti();
  await CubeGame.celebrate();
  showGem(lv, g, g.checks === 1 ? 'من المحاولة الأولى' : `عدد مرات التحقق: ${g.checks}`);
});
// بطاقة النجاح الريادية (مشتركة بين جميع الألعاب)
function showGem(lv, g, note) {
  const card = lv.card || { title: 'جوهرة الإتقان', text: '' };
  $('#gemTitle').textContent = card.title;
  $('#gemText').textContent = `«${card.text}»`;
  $('#gemTime').textContent = fmtTime(g.ms);
  $('#gemChecks').textContent = note || '';
  $('#gemChecks').hidden = !note;
  $('#gemOv').classList.add('on'); SND.medal();
  setTimeout(() => $('#gemBtn').focus(), 300);
}

/* ---------- الألعاب المصغّرة (مسار النور، المطابقة، الترتيب، الذاكرة، التسلسل) ---------- */
let mini = null, miniBusy = false;
const MINI_CHECK = { match: 'تحقق من المطابقة', order: 'تحقق من الترتيب' };
function renderMini(ch, lv, i, n) {
  S.cubeLevel = lv.id;
  if (!S.games[lv.id]) S.games[lv.id] = { start: Date.now(), checks: 0 };
  resumeGame(lv.id);
  save();
  miniBusy = false;
  $('#pChTitle').textContent = ch.title;
  $('#pLvl').textContent = n > 1 ? `${lv.title} — ${i + 1} من ${n}` : lv.title;
  $('#pProg').style.width = `${i / n * 100}%`;
  $('#pMission').textContent = lv.mission || '';
  $('#pHint').textContent = '';
  $('#pTime').textContent = fmtTime(Date.now() - S.games[lv.id].start);
  const G = window.MiniGames && MiniGames[lv.type];
  const needsCheck = lv.type in MINI_CHECK;
  $('#pCheck').hidden = !needsCheck; $('#pCheckTxt').textContent = MINI_CHECK[lv.type] || 'تحقق';
  $('#pCheck').disabled = false; $('#pSkip').disabled = false;
  $('#s-play').classList.toggle('memfit', lv.type === 'memory');
  $('#s-play').classList.toggle('wsfit', lv.type === 'wordsearch' || lv.type === 'dragdrop');
  $('#pSkip').textContent = lv.type === 'wordsearch' ? 'إنهاء التحدي' : 'تخطي الآن';
  show('play');
  if (!G) { $('#pStage').innerHTML = '<p class="mtitle">هذه اللعبة غير متاحة.</p>'; return; }
  const api = {
    solved: note => miniWin(lv, note),
    elapsed: () => Date.now() - S.games[lv.id].start,
    // انتهاء الوقت (لعبة الذاكرة): تُسجّل الأزواج المتطابقة ولا تُحتسب نقطة اللعبة
    timeout: (pairs, total) => miniTimeout(lv, pairs, total),
    save: d => { S.drafts[lv.id] = d; save(); },
    restore: () => S.drafts[lv.id],
    finish: (found, total, why) => lv.type === 'dragdrop' ? ddFinish(lv, found) : wsFinish(lv, found, total, why),
    hintUsed: auto => { const g = S.games[lv.id]; g.hints = (g.hints || 0) + (auto ? 0 : 1); g.autoHints = (g.autoHints || 0) + (auto ? 1 : 0); save(); },
    hint: t => { $('#pHint').textContent = t; },
    sound: k => ({ tap: SND.tap, place: SND.pick, remove: SND.tap, turn: SND.turn, match: SND.gem, fail: SND.fail, step: SND.step })[k]?.(),
    tone: f => tone([f], { dur: .35, vol: .06, type: 'triangle' })
  };
  if (lv.type === 'wordsearch') { const v = G.verify(lv); if (!v.ok) console.error('[البحث عن الكلمات] مشكلة في الشبكة:', v.issues.join(' • ')); }
  mini = G.mount($('#pStage'), lv, api);
}
async function miniWin(lv, note) {
  if (miniBusy) return; miniBusy = true;
  $('#pCheck').disabled = true; $('#pSkip').disabled = true;
  const g = endCubeLevel('solved');
  g.note = note || ''; save();
  if (lv.finale) return playFinale();   // المتاهة: مشهد «أنتِ نور الطريق» ثم رسالته والأسئلة
  SND.win(); confetti();
  await new Promise(r => setTimeout(r, 700));
  showGem(lv, g, note);
}
// نهاية البحث عن الكلمات: اكتشاف الكل، أو انتهاء الوقت، أو الإنهاء اليدوي — تُحتسب الكلمات المكتشفة
// نهاية السحب والإفلات: تُحفظ النقاط والمحاولات والوقت، وتظهر النتيجة باختصار ثم رسالة «الريادة تبدأ من البيت»
function ddFinish(lv, r) {
  if (miniBusy) return;
  if (r.placed < r.total) {   // انتهى الوقت قبل إكمال الكلمات: تبقى الكلمات الصحيحة، وتُعاد المحاولة للباقي
    miniBusy = true; SND.fail();
    return setTimeout(() => retryGame(lv, `وضعتِ <b>${r.placed}</b> من ${r.total} كلمات، وتبقى محفوظة. لإكمال المسابقة والحصول على الشهادة أكملي الكلمات الباقية.`, false), 500);
  }
  miniBusy = true;
  $('#pCheck').disabled = true; $('#pSkip').disabled = true;
  const g = endCubeLevel(r.placed === r.total ? 'solved' : r.why === 'timeout' ? 'timeout' : 'skipped');
  Object.assign(g, { points: r.points, base: r.base, bonus: r.bonus, attempts: r.attempts, placed: r.placed, seconds: r.seconds });
  const fmtPts = n => (Math.round(n * 10) / 10).toString();
  g.note = `النقاط ${fmtPts(r.points)} من ${maxOf(lv)} • محاولات خاطئة ${r.attempts}`; save();
  if (r.placed === r.total) { SND.win(); confetti(); } else SND.fail();
  const head = r.why === 'timeout' ? 'انتهى الوقت' : r.placed === r.total ? 'أحسنتِ! أكملتِ مفاتيح الريادة' : 'انتهت المحاولة';
  const lines = [`النقاط: ${fmtPts(r.points)} من ${maxOf(lv)}`, `الكلمات الصحيحة: ${r.placed} من ${r.total} • المحاولات الخاطئة: ${r.attempts}`, `الوقت: ${fmtTime(r.seconds * 1000)}` + (r.bonus ? ` • مكافأة السرعة: +${r.bonus}` : '')].join('\n');
  setTimeout(() => bridge(head, lines, 'متابعة', () => renderCubes()), r.placed === r.total ? 300 : 500);
}
function wsFinish(lv, found, total, why) {
  if (miniBusy) return; miniBusy = true;
  $('#pCheck').disabled = true; $('#pSkip').disabled = true;
  const words = (S.drafts[lv.id] || []).map(i => lv.items[i].word);
  const g = endCubeLevel(found === total ? 'solved' : why === 'timeout' ? 'timeout' : 'skipped');
  g.found = found; g.words = words; g.note = `الأسرار المكتشفة: ${found} من ${total}` + (g.hints || g.autoHints ? ` • تلميحات: ${(g.hints || 0) + (g.autoHints || 0)}` : ''); save();
  if (found === total) { SND.win(); confetti(); } else if (why === 'timeout') SND.fail();
  // رسالة «الريادة تبدأ من البيت» تأتي بعدها كشاشة انتقالية قبل السؤالين
  setTimeout(() => renderCubes(), found === total ? 400 : 900);
}
// المشهد الختامي ثلاثي الأبعاد لتحدي «نور الطريق» (قصير، ويمكن تجاوزه بزر «متابعة»)
async function playFinale() {
  if (mini) { mini.destroy(); mini = null; }
  if (window.LightFinale && LightFinale.available()) {
    $('#finaleOv').classList.add('on');
    let skip = null; const btn = $('#finSkip'), h = () => skip && skip();
    btn.addEventListener('click', h);
    await LightFinale.play($('#finaleHost'), { muted, onSkip: f => skip = f });
    btn.removeEventListener('click', h);
    $('#finaleOv').classList.remove('on');
  }
  renderCubes();
}
function miniTimeout(lv, pairs, total) {
  if (miniBusy) return; miniBusy = true;
  $('#pCheck').disabled = true; $('#pSkip').disabled = true;
  SND.fail();
  setTimeout(() => retryGame(lv, `طابقتِ <b>${pairs}</b> من ${total} أزواج. لإكمال المسابقة والحصول على الشهادة يجب إنهاء اللعبة، فحاولي مرة أخرى.`, true), 600);
}
// انتهاء وقت لعبة دون إنهائها: لا تُغلق اللعبة، بل تُعاد المحاولة (ووقت المسابقة الكلي مستمر)
function retryGame(lv, msg, fresh) {
  const g = S.games[lv.id] || (S.games[lv.id] = {});
  g.retries = (g.retries || 0) + 1; g.start = Date.now(); delete g.paused;
  if (fresh) delete S.drafts[lv.id];
  save();
  dialog(`<h3 data-lock>انتهى الوقت</h3><p>${msg}</p><div class="row"><button class="btn" id="doRetry">حاولي مرة أخرى</button></div>`);
  $('#doRetry').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); SND.tap(); if (mini) { mini.destroy(); mini = null; } renderCubes(); });
}
$('#pCheck').addEventListener('click', () => {
  if (!mini || !mini.check || miniBusy) return;
  const lv = chById(S.current).questions.find(q => q.id === S.cubeLevel);
  const r = mini.check();
  S.games[lv.id].checks = (S.games[lv.id].checks || 0) + 1; save();
  if (r.ok) return miniWin(lv, S.games[lv.id].checks === 1 ? 'من المحاولة الأولى' : `عدد مرات التحقق: ${S.games[lv.id].checks}`);
  SND.fail();
  $('#pStage').classList.remove('shake'); void $('#pStage').offsetWidth; $('#pStage').classList.add('shake');
  $('#pHint').textContent = r.msg || 'ليست صحيحة بعد، حاولي مرة أخرى.';
});
$('#pSkip').addEventListener('click', () => {
  if (miniBusy) return;
  const cur = chById(S.current)?.questions.find(q => q.id === S.cubeLevel);
  if (cur && cur.type === 'wordsearch' && mini) {
    dialog(`<h3>إنهاء التحدي؟</h3><p>ستُحتسب الكلمات التي اكتشفتِها فقط (${mini.found()} من ${cur.items.length}).</p><div class="row"><button class="btn" id="doEndWs">نعم، إنهاء</button><button class="btn ghost" data-close>متابعة البحث</button></div>`);
    $('#doEndWs').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); mini.end(); wsFinish(cur, mini.found(), cur.items.length, 'skip'); });
    return;
  }
  dialog(`<h3>تخطي هذه اللعبة الآن؟</h3><p>ستنتقلين إلى ما بعدها، وتبقى اللعبة محفوظة ومفتوحة لتعودي إليها من بوابتها في أي وقت.<br>يُمنح وسام التحدي والشهادة بعد إكمال جميع الألعاب.</p><div class="row"><button class="btn" id="doSkip2">نعم، تخطي الآن</button><button class="btn ghost" data-close>متابعة اللعب</button></div>`);
  $('#doSkip2').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); skipLater(); });
});
$('#gemBtn').addEventListener('click', () => { $('#gemOv').classList.remove('on'); SND.tap(); renderCubes(); });
$('#cSkip').addEventListener('click', () => {
  if (cubeBusy) return;
  dialog(`<h3>تخطي هذه اللعبة الآن؟</h3><p>ستنتقلين إلى ما بعدها، وتبقى اللعبة محفوظة ومفتوحة لتعودي إليها من بوابتها في أي وقت.<br>يُمنح وسام التحدي والشهادة بعد إكمال جميع الألعاب.</p><div class="row"><button class="btn" id="doSkip">نعم، تخطي الآن</button><button class="btn ghost" data-close>متابعة اللعب</button></div>`);
  $('#doSkip').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); window.CubeGame && CubeGame.unmount(); skipLater(); });
});

/* ---------- تاج الجواهر الريادية ---------- */
const GEMS = BANK.gems || [];
const gemById = id => GEMS.find(g => g.id === id);
// صورة الجوهرة الأصلية؛ وإن لم تتوفر بعد تظهر جوهرة مرسومة مؤقتة بلونها
const gemArt = (g, cls = '') => `<span class="gart ${cls}" style="--gc:${esc(g.color || '#9d63f0')}"><img src="${esc(g.img)}" alt="" draggable="false" onerror="this.parentNode.classList.add('noimg');this.remove()"><svg viewBox="0 0 60 60" aria-hidden="true"><path d="M14 22h32l-16 30z" fill="var(--gc)"/><path d="M19 10h22l5 12H14z" fill="var(--gc)" opacity=".7"/><path d="M14 22h32M24 10l6 12 6-12M30 52l-6-30M30 52l6-30" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" fill="none"/><path d="M21 13l5 7" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></svg></span>`;
function renderCrown() {
  $('#crownSlots').innerHTML = GEMS.map(g => `<span class="slot ${S.gems.includes(g.id) ? 'has' : ''}" data-g="${esc(g.id)}" title="${S.gems.includes(g.id) ? esc(g.name) : ''}">${S.gems.includes(g.id) ? gemArt(g) : ''}</span>`).join('');
  $('#crownN').textContent = S.gems.length;
  $('#crown').hidden = !S.profile;
  document.body.classList.toggle('hascrown', !!S.profile);
}
function awardGem(id) {
  const g = gemById(id); if (!g) return Promise.resolve();
  return new Promise(res => {
    const ov = $('#gemFx');
    ov.innerHTML = `<div class="gfx-in">${gemArt(g, 'big')}<b>${esc(g.name)}</b><small>جوهرة جديدة في تاجكِ</small></div>`;
    for (let k = 0; k < 18; k++) { const sp = document.createElement('i'); sp.className = 'gsp'; sp.style.setProperty('--a', (k * 20) + 'deg'); sp.style.setProperty('--d', (90 + Math.random() * 70) + 'px'); sp.style.animationDelay = (Math.random() * .15) + 's'; ov.firstChild.appendChild(sp); }
    ov.classList.add('on'); tone([784, 988, 1319], { dur: .45, gap: .09, vol: .05, type: 'triangle' });
    setTimeout(() => {
      const art = ov.querySelector('.gart'), slot = document.querySelector(`#crownSlots .slot[data-g="${id}"]`);
      const a = art.getBoundingClientRect(), b = slot.getBoundingClientRect();
      const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2), sc = b.width / a.width;
      ov.querySelector('b').style.opacity = 0; ov.querySelector('small').style.opacity = 0; ov.classList.add('fly');
      const anim = art.animate([{ transform: 'none' }, { transform: `translate(${dx}px, ${dy}px) scale(${sc})` }], { duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 1 : 750, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' });
      anim.onfinish = () => {
        ov.classList.remove('on', 'fly'); ov.innerHTML = '';
        renderCrown();
        const sl = document.querySelector(`#crownSlots .slot[data-g="${id}"]`); sl && sl.classList.add('pop');
        $('#crown').classList.remove('pulse'); void $('#crown').offsetWidth; $('#crown').classList.add('pulse');
        SND.gem(); res();
      };
    }, 950);
  });
}

/* ---------- شاشة انتقالية أنيقة (عنوان + عبارة + زر) ---------- */
function bridge(title, text, btn, next, o = {}) {
  const card = $('#brOv .brcard');
  card.classList.toggle('lux', !!o.lux); card.classList.toggle('long', (text || '').length > 220);
  card.classList.remove('brcard'); void card.offsetWidth; card.classList.add('brcard');
  $('#brTitle').textContent = title || '';
  $('#brTitle').hidden = !title;
  $('#brText').textContent = text;
  $('#brBtn').textContent = btn;
  $('#brOv').classList.add('on'); SND.gate();
  const b = $('#brBtn'), h = () => { b.removeEventListener('click', h); $('#brOv').classList.remove('on'); SND.tap(); next(); };
  b.addEventListener('click', h);
  setTimeout(() => b.focus(), 300);
}

/* ---------- إتمام تحدٍّ ---------- */
function finishChallenge(ch) {
  S.medals[ch.id] = Date.now();
  const last = allDone();
  if (last && !S.finishedAt) S.finishedAt = Date.now();
  S.stage = last ? 'final' : 'hub'; S.current = null; save();
  $('#medalArt').innerHTML = medalSVG('ov');
  $('#medalTitle').textContent = `وسام «${ch.title}» الذهبي`;
  $('#medalTxt').textContent = last ? 'أتممتِ التحديات الخمسة! لحظة الاحتفاء بإنجازكِ قد حانت.' : 'أتممتِ هذا التحدي بنجاح. تابعي رحلتكِ نحو البوابة التالية.';
  $('#medalBtn').textContent = last ? 'إلى منصة الإنجاز' : 'العودة إلى البوابات';
  $('#medalOv').classList.add('on'); SND.medal();
  setTimeout(() => $('#medalBtn').focus(), 300);
}
$('#medalBtn').addEventListener('click', () => {
  $('#medalOv').classList.remove('on');
  allDone() ? renderFinal(true) : renderHub();
});

/* ---------- النتيجة النهائية ---------- */
// نقاط السؤال/اللعبة: البحث عن الكلمات = نقطة لكل كلمة مكتشفة، وغيرها نقطة واحدة
// السحب والإفلات = نقطة لكل كلمة من أول محاولة (ونصف بعدها) + مكافأة الوقت
const maxOf = q => q.type === 'wordsearch' ? q.items.length : q.type === 'dragdrop' ? q.items.length + Math.max(0, ...(q.timeBonus || []).map(b => b.points)) : 1;
const scoreOf = (c, q) => !(q.id in S.answers) ? 0
  : q.type === 'wordsearch' ? (S.games[q.id]?.found || 0)
  : q.type === 'dragdrop' ? (S.games[q.id]?.points || 0)
  : (isCorrect(c, q) ? 1 : 0);
const totalAttempts = () => Object.values(S.games || {}).reduce((a, g) => a + (g.attempts || 0), 0);
function computeScores() {
  const per = PLAYABLE.map(c => ({
    id: c.id, title: c.title,
    total: c.questions.reduce((a, q) => a + maxOf(q), 0),
    score: c.questions.reduce((a, q) => a + scoreOf(c, q), 0)
  }));
  return { per, score: per.reduce((a, p) => a + p.score, 0), total: per.reduce((a, p) => a + p.total, 0) };
}
function buildRecord() {
  const r = computeScores(), p = S.profile || {};
  const rec = {
    id: S.resultId, motherName: p.mother, studentName: p.student, grade: p.grade, section: p.section,
    score: r.score, total: r.total, durationSec: Math.round(elapsed() / 1000), durationText: fmtTime(elapsed()),
    startedAt: new Date(S.startedAt).toISOString(), finishedAt: new Date(S.finishedAt).toISOString(),
    challenges: r.per.map(x => ({ id: x.id, title: x.title, score: x.score, total: x.total })),
    gems: S.gems.map(id => gemById(id)?.name || id),
    attempts: totalAttempts(),
    games: PLAYABLE.filter(isCubes).flatMap(c => c.questions.filter(q => S.games[q.id]).map(q => ({ id: q.id, title: q.title, result: { solved: 'أنجزت', timeout: 'انتهى الوقت', skipped: 'تخطّت' }[S.games[q.id].result] || 'تخطّت', pairs: S.games[q.id].pairs, seconds: Math.round((S.games[q.id].ms || 0) / 1000), checks: S.games[q.id].checks || 0, note: S.games[q.id].note || '' }))),
    answers: PLAYABLE.flatMap(c => c.questions.map(q => {
      if (q.type === 'dragdrop') { const g = S.games[q.id] || {}; return { id: q.id, chosen: `نقاط ${g.points || 0} من ${maxOf(q)} • خاطئة ${g.attempts || 0} • ${g.seconds || 0} ث`, correct: (g.placed || 0) === q.items.length }; }
      if (q.type === 'wordsearch') { const g = S.games[q.id] || {}; return { id: q.id, chosen: `${g.found || 0} من ${q.items.length}`, found: (g.words || []).join('، '), correct: (g.found || 0) === q.items.length }; }
      if (q.type === 'mcq') return { id: q.id, chosen: q.options[S.answers[q.id]] ?? '', correct: isCorrect(c, q) };
      if (isCubes(c)) return { id: q.id, chosen: S.answers[q.id] || '', correct: isCorrect(c, q) };
      const o = q.options[S.answers[q.id]];
      return { id: q.id, chosen: Array.isArray(o) ? progText(o) : (o ?? ''), correct: isCorrect(c, q) };
    }))
  };
  return rec;
}
function renderFinal(celebrate) {
  if (!S.finishedAt) S.finishedAt = Date.now();
  if (!S.resultId) { S.resultId = 'R' + S.startedAt.toString(36) + Math.random().toString(36).slice(2, 7); save(); submitResult(buildRecord()); }
  S.stage = 'final'; save();
  const r = computeScores(), p = S.profile || {};
  $('#finTitle').textContent = `مبارك يا ${p.mother || ''}`;
  $('#finScore').textContent = r.score;
  $('#finTotal').textContent = `/ ${r.total}`;
  $('#finTime').textContent = fmtTime(elapsed());
  $('#finAtt').textContent = totalAttempts();
  $('#finCh').innerHTML = r.per.map(x => `<div class="cr"><span class="nm">${esc(x.title)}</span><div class="bar"><i data-w="${x.total ? x.score / x.total * 100 : 0}"></i></div><b>${x.score}/${x.total}</b></div>`).join('');
  $('#finMedals').innerHTML = `<div class="fingems"><span class="lbl">جواهر التاج: <b>${S.gems.length}</b> من ${GEMS.length}</span><div>${GEMS.map(g => `<span class="fg ${S.gems.includes(g.id) ? 'has' : ''}">${gemArt(g)}<i>${esc(g.name)}</i></span>`).join('')}</div></div>`;
  $('#cName').textContent = p.mother || '';
  $('#cKid').textContent = `والدة: ${p.student || ''} — الشعبة ${p.section || ''}`;
  $('#cDate').textContent = fmtDate(S.finishedAt);
  $('#cSchool').textContent = C.SCHOOL_NAME || '';
  show('final');
  requestAnimationFrame(() => setTimeout(() => {
    $('#ringArc').style.strokeDashoffset = 326.7 * (1 - (r.total ? r.score / r.total : 0));
    document.querySelectorAll('#finCh i').forEach(i => i.style.width = i.dataset.w + '%');
  }, 120));
  paintSync();
  if (celebrate) { SND.final(); confetti(); }
}

/* ---------- حفظ النتائج مركزيًا ---------- */
// كل نتيجة تُحفظ محليًا أولًا، ثم تُرسل إلى RESULTS_ENDPOINT (Google Apps Script) إن وُجد.
// النتائج غير المرسلة تُعاد محاولة إرسالها تلقائيًا عند فتح التطبيق لاحقًا.
function localResults() { return store.get(RKEY, []); }
function submitResult(rec) {
  const list = localResults().filter(x => x.id !== rec.id);
  list.push({ ...rec, synced: false }); store.set(RKEY, list);
  return sendOne(rec);
}
async function sendOne(rec) {
  if (!C.RESULTS_ENDPOINT) return false;
  try {
    await fetch(C.RESULTS_ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(rec) });
    store.set(RKEY, localResults().map(x => x.id === rec.id ? { ...x, synced: true } : x));
    paintSync(); return true;
  } catch (e) { return false; }
}
function flushPending() { localResults().filter(x => !x.synced).forEach(r => { const { synced, ...rec } = r; sendOne(rec); }); }
function paintSync() {
  const mine = localResults().find(x => x.id === S.resultId);
  $('#syncNote').textContent = !C.RESULTS_ENDPOINT ? 'حُفظت نتيجتكِ على هذا الجهاز.' : mine?.synced ? 'أُرسلت نتيجتكِ إلى سجل المسابقة بنجاح.' : 'حُفظت نتيجتكِ، وسيتم إرسالها عند توفر الاتصال.';
}

/* ---------- الشهادة: طباعة وصورة ---------- */
$('#printBtn').addEventListener('click', () => {
  SND.tap();
  try { window.print(); } catch (e) {}
  setTimeout(() => {}, 0);
});
$('#imgBtn').addEventListener('click', async () => {
  SND.tap();
  const url = await drawCertificate();
  const p = S.profile || {};
  const name = `شهادة ${p.mother || ''}.png`.replace(/[\\/:*?"<>|]/g, '');
  dialog(`<img src="${url}" alt="الشهادة"><h3>شهادتكِ جاهزة</h3><p>إن لم يبدأ التنزيل تلقائيًا، اضغطي مطوّلًا على الصورة لحفظها.</p>
    <div class="row"><a class="btn" href="${url}" download="${esc(name)}">تنزيل الصورة</a><button class="btn ghost" data-close>إغلاق</button></div>`);
});
async function drawCertificate() {
  try { await Promise.all([document.fonts.load('700 80px Amiri'), document.fonts.load('400 40px Amiri'), document.fonts.load('500 30px "IBM Plex Sans Arabic"')]); } catch (e) {}
  const W = 2000, H = 1414, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); x.direction = 'rtl'; x.textAlign = 'center';
  const bg = x.createRadialGradient(W / 2, H * .4, 100, W / 2, H / 2, W * .7); bg.addColorStop(0, '#fffefb'); bg.addColorStop(1, '#f8f0de');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  const gold = x.createLinearGradient(0, 0, W, H); gold.addColorStop(0, '#f3d98f'); gold.addColorStop(.5, '#b8903f'); gold.addColorStop(1, '#e8c879');
  x.strokeStyle = gold; x.lineWidth = 12; x.strokeRect(44, 44, W - 88, H - 88);
  x.lineWidth = 3; x.strokeRect(74, 74, W - 148, H - 148);
  const pu = x.createLinearGradient(0, 0, W, 0); pu.addColorStop(0, '#33195c'); pu.addColorStop(.5, '#6a3dbd'); pu.addColorStop(1, '#33195c');
  x.fillStyle = pu; x.fillRect(0, H - 60, W, 60);
  [[100, 100], [W - 100, 100], [100, H - 100], [W - 100, H - 100]].forEach(([cx, cy]) => {
    x.fillStyle = '#6a3dbd'; x.beginPath(); x.arc(cx, cy, 16, 0, 7); x.fill();
    x.fillStyle = '#f6e3a8'; x.beginPath(); x.arc(cx, cy, 7, 0, 7); x.fill();
  });
  // ختم
  x.save(); x.translate(W / 2, 220);
  x.fillStyle = gold; x.beginPath();
  for (let i = 0; i < 32; i++) { const r = i % 2 ? 76 : 90, a = i / 32 * Math.PI * 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  x.fill(); x.fillStyle = '#4b2787'; x.beginPath(); x.arc(0, 0, 54, 0, 7); x.fill();
  x.fillStyle = '#f6e3a8'; x.beginPath();
  for (let i = 0; i < 10; i++) { const r = i % 2 ? 15 : 36, a = -Math.PI / 2 + i / 10 * Math.PI * 2; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  x.fill(); x.restore();
  const p = S.profile || {};
  const tg = x.createLinearGradient(0, 330, 0, 430); tg.addColorStop(0, '#c9a24f'); tg.addColorStop(1, '#8a6622');
  x.fillStyle = tg; x.font = '700 112px Amiri, serif'; x.fillText('شهادة تميّز وإبداع', W / 2, 420);
  x.fillStyle = '#6c5b88'; x.font = '500 38px "IBM Plex Sans Arabic", sans-serif'; x.fillText('تُمنح للأمّ الريادية', W / 2, 500);
  x.fillStyle = '#33195c'; x.font = '700 100px Amiri, serif'; x.fillText(p.mother || '', W / 2, 620);
  const nw = Math.min(W - 400, x.measureText(p.mother || '').width + 160);
  x.strokeStyle = gold; x.lineWidth = 4; x.beginPath(); x.moveTo(W / 2 - nw / 2, 655); x.lineTo(W / 2 + nw / 2, 655); x.stroke();
  x.fillStyle = '#6c5b88'; x.font = '500 33px "IBM Plex Sans Arabic", sans-serif';
  x.fillText(`والدة: ${p.student || ''} — الشعبة ${p.section || ''}`, W / 2, 715);
  x.fillStyle = '#2a1648'; x.font = '400 42px Amiri, serif';
  const txt = 'تقديرًا لفكركِ المبدع، وروحكِ الريادية، وتميّزكِ في خوض تحديات البرمجة والتفكير والريادة، نحتفي اليوم بإنجازكِ، ونؤمن بأن أثر الأم الملهمة يمتد ليصنع جيلًا مبدعًا قادرًا على صناعة المستقبل.';
  let line = '', y = 800; const lines = [];
  txt.split(' ').forEach(w => { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > 1440) { lines.push(line); line = w; } else line = t; });
  lines.push(line); lines.forEach(l => { x.fillText(l, W / 2, y); y += 72; });
  x.fillStyle = '#4b2787'; x.font = '700 54px Amiri, serif'; x.fillText('بفكركِ تُلهمين… وبإبداعكِ تصنعين الأثر.', W / 2, y + 40);
  x.font = '500 30px "IBM Plex Sans Arabic", sans-serif'; x.fillStyle = '#6c5b88';
  const fy = H - 170;
  x.fillText('التاريخ', W - 360, fy); x.fillText('مسابقة', W / 2, fy); x.fillText('الجهة', 360, fy);
  x.fillStyle = '#2a1648'; x.font = '600 34px "IBM Plex Sans Arabic", sans-serif';
  x.fillText(fmtDate(S.finishedAt || Date.now()), W - 360, fy + 50); x.fillText('أمٌّ ريادية – بفكري أصنع أثري', W / 2, fy + 50); x.fillText(C.SCHOOL_NAME || '', 360, fy + 50);
  return cv.toDataURL('image/png');
}

/* ---------- نافذة عامة ---------- */
function dialog(html) { $('#dlg').innerHTML = html; $('#dlgOv').classList.add('on'); }
$('#dlgOv').addEventListener('click', e => { if ((e.target === $('#dlgOv') && !$('#dlg [data-lock]')) || e.target.closest('[data-close]')) $('#dlgOv').classList.remove('on'); });
$('#newBtn').addEventListener('click', () => {
  SND.tap();
  dialog(`<h3>مشاركة جديدة؟</h3><p>ستُفتح صفحة التسجيل لأمّ أخرى على هذا الجهاز. نتيجتكِ محفوظة ولن تُحذف من سجل المسابقة.</p>
    <div class="row"><button class="btn" id="doNew">نعم، مشاركة جديدة</button><button class="btn ghost" data-close>إلغاء</button></div>`);
  $('#doNew').addEventListener('click', () => { $('#dlgOv').classList.remove('on'); S = blank(); save(); $('#regForm').reset(); tick(); show('register'); });
});

/* ---------- الاحتفال ---------- */
function confetti() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const cv = $('#confetti'), x = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  const cols = ['#f6e3a8', '#d6b061', '#9a742e', '#b9a0ea', '#6a3dbd', '#ffffff'];
  const P = Array.from({ length: 180 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .6, w: 6 + Math.random() * 8, h: 8 + Math.random() * 10, vy: 2 + Math.random() * 3.5, vx: -1.5 + Math.random() * 3, r: Math.random() * 6, vr: -.15 + Math.random() * .3, c: cols[Math.floor(Math.random() * cols.length)] }));
  const end = Date.now() + 5200;
  (function f() {
    x.clearRect(0, 0, cv.width, cv.height);
    P.forEach(p => { p.y += p.vy; p.x += p.vx + Math.sin(p.y / 40); p.r += p.vr; x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); });
    if (Date.now() < end) requestAnimationFrame(f); else x.clearRect(0, 0, cv.width, cv.height);
  })();
}

/* ---------- لوحة المعلمة ---------- */
// المراكز حسب وقت إنهاء المسابقة كاملة (الأسرع أولًا)؛ وعند التساوي: العلامة الأعلى ثم المحاولات الخاطئة الأقل
const rank = list => list.slice().sort((a, b) => ((+a.durationSec || 0) - (+b.durationSec || 0)) || (b.score - a.score) || ((a.attempts || 0) - (b.attempts || 0)));
let tTimer = null;
$('#pinForm').addEventListener('submit', e => { e.preventDefault(); loadTeacher(true); });
async function loadTeacher(first) {
  const pin = $('#pinIn').value.trim();
  if (pin !== String(C.TEACHER_PIN || '')) { $('#tOut').innerHTML = '<p class="tsrc">رمز الدخول غير صحيح.</p>'; return; }
  if (first) $('#tOut').innerHTML = '<p class="tsrc">جارٍ تحميل النتائج…</p>';
  // تحديث تلقائي كل 30 ثانية لتظهر كل أم تدخل مباشرة
  clearTimeout(tTimer);
  tTimer = setTimeout(() => { if (location.hash === '#teacher' && $('#s-teacher').classList.contains('active')) loadTeacher(false); }, 30000);
  let list = null, src = 'هذا الجهاز فقط';
  if (C.RESULTS_ENDPOINT) {
    try {
      const r = await fetch(`${C.RESULTS_ENDPOINT}?action=list&pin=${encodeURIComponent(pin)}`);
      const d = await r.json();
      if (Array.isArray(d.results)) { list = d.results; src = 'السجل المركزي (Google Sheets)'; }
    } catch (err) {}
  }
  if (!list) list = localResults();
  list = rank(list);
  const rows = list.map((r, i) => `<tr${i < 5 ? ' class="top5"' : ''}><td data-l="المركز">${i + 1}</td><td data-l="اسم الأم">${esc(r.motherName)}</td><td data-l="الطالب/ة">${esc(r.studentName)}</td><td data-l="الشعبة">${esc(r.section)}</td><td data-l="العلامة">${esc(r.score)} / ${esc(r.total)}</td><td data-l="الوقت"><bdi>${esc(r.durationText)}</bdi></td><td data-l="المحاولات">${esc(r.attempts ?? 0)}</td></tr>`).join('');
  const medal = ['🥇', '🥈', '🥉', '⭐', '⭐'], place = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
  const top5 = list.slice(0, 5).map((r, i) => `<div class="t5 p${i + 1}"><span class="t5m">${medal[i]}</span><b class="t5n">${esc(r.motherName)}</b><small>${place[i]} • ${esc(r.studentName)} ${r.section ? '– ' + esc(r.section) : ''}</small><span class="t5s">⏱ <bdi>${esc(r.durationText)}</bdi></span><small>العلامة ${esc(r.score)} / ${esc(r.total)}</small></div>`).join('');
  const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  $('#tOut').innerHTML = `<p class="tsrc">المصدر: ${src} — عدد المشاركات: ${list.length} — آخر تحديث <bdi>${now}</bdi> (يتحدّث تلقائيًا كل 30 ثانية)</p><p class="tsrc">المراكز حسب وقت إنهاء المسابقة كاملة (الأسرع أولًا). لا تظهر في النتائج إلا الأمهات اللواتي أنهين جميع التحديات.</p>
    ${list.length ? `<h3 class="t5h">🏆 أفضل 5 أمهات</h3><div class="t5wrap">${top5}</div><h3 class="t5h">جميع المشاركات</h3><table class="tbl stack"><thead><tr><th>المركز</th><th>اسم الأم</th><th>الطالب/ة</th><th>الشعبة</th><th>العلامة</th><th>الوقت</th><th>المحاولات الخاطئة</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="actions"><button class="btn ghost" id="csvBtn">نسخ النتائج (CSV)</button></div>` : '<p class="tsrc">لا توجد مشاركات بعد.</p>'}`;
  const csvBtn = $('#csvBtn');
  if (csvBtn) csvBtn.addEventListener('click', async () => {
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['المركز,اسم الأم,الطالب,الشعبة,العلامة,من,الوقت,المحاولات الخاطئة'].concat(list.map((r, i) => [i + 1, r.motherName, r.studentName, r.section, r.score, r.total, r.durationText, r.attempts ?? 0].map(q).join(','))).join('\n');
    try { await navigator.clipboard.writeText(csv); csvBtn.textContent = 'تم النسخ ✓'; } catch (err) { csvBtn.textContent = 'تعذّر النسخ'; }
  });
}

/* ---------- التوجيه والاستئناف بعد التحديث ---------- */
function route() {
  if (location.hash === '#teacher') { tick(); show('teacher'); setTimeout(() => $('#pinIn').focus(), 200); return; }
  tick();
  if (S.stage === 'final' || (S.profile && allDone())) return renderFinal(false);
  if (!S.profile) return show('register');
  if (S.stage === 'quiz' && S.current && chById(S.current) && !chById(S.current).hidden) return openChallenge(chById(S.current));
  if (S.stage === 'quiz') { S.stage = 'hub'; S.current = null; }
  renderHub();
}
addEventListener('hashchange', route);
route();
flushPending();
}
