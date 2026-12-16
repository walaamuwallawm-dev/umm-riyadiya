/* =========================================================
   ربط نتائج «أمٌّ ريادية» مع Google Sheets
   ---------------------------------------------------------
   الخطوات:
   1) أنشئي ملف Google Sheets جديدًا (إن كان لديكِ ملف من النسخة السابقة، أنشئي ملفًا جديدًا لأن الأعمدة تغيّرت).
   2) من القائمة: الإضافات ← Apps Script، والصقي هذا الكود كاملًا.
   3) غيّري PIN أدناه ليطابق TEACHER_PIN في config.js.
   4) نشر ← نشر جديد ← النوع: تطبيق ويب
        - التنفيذ باسم: أنا
        - من يمكنه الوصول: أي شخص
   5) انسخي رابط تطبيق الويب (ينتهي بـ /exec) وضعيه في
      RESULTS_ENDPOINT داخل config.js.
   ستظهر ورقتان: «النتائج» (كل مشاركة) و«الترتيب» (الفائزات
   حسب العلامة الأعلى ثم الوقت الأقل) وتتحدث تلقائيًا.
   ========================================================= */

const PIN = '2026';
const RESULTS = 'النتائج';
const RANKING = 'الترتيب';
const TOP5 = 'أفضل 5 أمهات';
// المراكز حسب «الوقت المحسوب» = وقت المسابقة + دقيقة عن كل نقطة ناقصة (لكل الأمهات اللواتي أكملن التحديات الخمسة)
const PENALTY_SEC = 60;
const HEAD = ['المعرّف', 'وقت الاستلام', 'اسم الأم', 'اسم الطالب/ة', 'الصف', 'الشعبة',
  'العلامة', 'من', 'نتائج التحديات', 'سجل الألعاب',
  'الوقت بالثواني', 'الوقت', 'بداية', 'نهاية', 'تفاصيل الإجابات', 'المحاولات الخاطئة'];

function sheet_(name, head) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.setRightToLeft(true); }
  if (head && sh.getLastRow() === 0) { sh.appendRow(head); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); }
  return sh;
}

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    const sh = sheet_(RESULTS, HEAD);
    const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().flat() : [];
    if (ids.indexOf(d.id) === -1) {
      // نتائج التحديات وسجل الألعاب نصوص مرنة تناسب أي عدد من التحديات والألعاب
      const chs = (d.challenges || []).map(c => c.title + ': ' + c.score + '/' + c.total).join(' | ');
      const games = (d.games || []).map(g => g.title + ' — ' + g.result + ' في ' + g.seconds + ' ث، تحقق ' + g.checks).join(' | ');
      sh.appendRow([d.id, new Date(), d.motherName, d.studentName, d.grade, d.section,
        d.score, d.total, chs, games,
        d.durationSec, "'" + (d.durationText || ''), d.startedAt, d.finishedAt, JSON.stringify(d.answers || []), d.attempts || 0]);
      buildRanking_();
    }
    return out_({ ok: true });
  } finally { lock.releaseLock(); }
}

function doGet(e) {
  if ((e.parameter.pin || '') !== PIN) return out_({ error: 'pin' });
  return out_({ results: rows_() });
}

function rows_() {
  const sh = sheet_(RESULTS, HEAD);
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEAD.length).getValues().map(r => ({
    id: r[0], motherName: r[2], studentName: r[3], grade: r[4], section: r[5],
    score: Number(r[6]), total: Number(r[7]), durationSec: Number(r[10]), durationText: mmss_(Number(r[10])), attempts: Number(r[15]) || 0
  })).map(x => { x.rankSec = Math.round(x.durationSec + PENALTY_SEC * Math.max(0, x.total - x.score)); x.rankText = mmss_(x.rankSec); return x; })
    .sort((a, b) => (a.rankSec - b.rankSec) || (b.score - a.score) || (a.attempts - b.attempts));   // المراكز: الوقت المحسوب ثم العلامة ثم المحاولات
}

function buildRanking_() {
  const sh = sheet_(RANKING);
  sh.clear();
  const head = ['المركز', 'اسم الأم', 'اسم الطالب/ة', 'الشعبة', 'العلامة', 'الوقت', 'الوقت المحسوب', 'المحاولات الخاطئة'];
  const data = rows_().map((r, i) => [i + 1, r.motherName, r.studentName, r.section, r.score + ' / ' + r.total, r.durationText, r.rankText, r.attempts]);
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  if (data.length) sh.getRange(2, 1, data.length, head.length).setValues(data);
  sh.setFrozenRows(1);
  sh.setRightToLeft(true);
  // تمييز أفضل 5 بالذهبي
  if (data.length) sh.getRange(2, 1, Math.min(5, data.length), head.length).setBackground('#fff3cf').setFontWeight('bold');
  buildTop5_(data);
}

// ورقة «أفضل 5 أمهات»: لوحة شرف تتحدث تلقائيًا مع كل مشاركة جديدة
function buildTop5_(data) {
  const sh = sheet_(TOP5);
  sh.clear(); sh.setRightToLeft(true);
  const medals = ['🥇 الأولى', '🥈 الثانية', '🥉 الثالثة', '⭐ الرابعة', '⭐ الخامسة'];
  sh.getRange(1, 1, 1, 7).merge().setValue('🏆 أفضل 5 أمهات – أمٌّ ريادية').setFontSize(16).setFontWeight('bold')
    .setHorizontalAlignment('center').setBackground('#4b2387').setFontColor('#ffffff');
  const head = ['المركز', 'اسم الأم', 'اسم الطالب/ة', 'الشعبة', 'العلامة', 'الوقت', 'الوقت المحسوب'];
  sh.getRange(2, 1, 1, 7).setValues([head]).setFontWeight('bold').setBackground('#e9ddfb');
  const top = data.slice(0, 5).map((r, i) => [medals[i], r[1], r[2], r[3], r[4], r[5], r[6]]);
  if (top.length) sh.getRange(3, 1, top.length, 7).setValues(top).setFontSize(12).setBackground('#fff8e6');
  else sh.getRange(3, 1).setValue('لا توجد مشاركات بعد');
  sh.setFrozenRows(2);
  sh.getRange(top.length + 4, 1, 1, 7).merge().setValue('الوقت المحسوب = وقت المسابقة + دقيقة عن كل نقطة ناقصة').setFontColor('#6b5a86').setFontStyle('italic');
  sh.autoResizeColumns(1, 7);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// الوقت دائمًا بصيغة دقائق:ثواني (حتى لا يحوّله Google Sheets إلى ساعة)
function mmss_(sec) { sec = Math.max(0, Math.round(sec || 0)); return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); }

// حذف المشاركات التجريبية (معرّفها يبدأ بـ test-)
function removeTests() {
  const sh = sheet_(RESULTS, HEAD);
  for (let i = sh.getLastRow(); i >= 2; i--) if (String(sh.getRange(i, 1).getValue()).indexOf('test-') === 0) sh.deleteRow(i);
  buildRanking_();
}

// مسح كل المشاركات (لبداية مسابقة جديدة) — يُشغَّل يدويًا من المحرر
function clearAll() {
  const sh = sheet_(RESULTS, HEAD);
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  buildRanking_();
}
