/* =========================================================
   محرك التنفيذ البرمجي لتحدي «شفرة الإبداع»
   ينفّذ برنامج البلوكات فعليًا على خريطة المرحلة،
   ويُستخدم لتحريك الشخصية وللتحقق من صحة الخيارات.
   ---------------------------------------------------------
   رموز الخريطة:
     S  نقطة البداية (مسار)      .  مسار حجري
     G  جوهرة على المسار          B  جسر خشبي (مسار)
     ~  ماء      g  عشب      T  شجرة      F  أزهار
     R  صخرة     (مسافة) فراغ بلا أرض
   الأوامر: "move" | "left" | "right" | "collect" | { repeat: n, body: [...] }
   ========================================================= */
(function (root) {
  const DIRS = { N: 0, E: 1, S: 2, W: 3 };
  const VEC = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const WALK = new Set(['S', '.', 'G', 'B']);

  function parse(level) {
    const rows = level.map, gems = [];
    let start = null;
    rows.forEach((r, z) => [...r].forEach((c, x) => {
      if (c === 'S') start = { x, z };
      if (c === 'G') gems.push({ x, z });
    }));
    const at = (x, z) => (rows[z] || '')[x] || ' ';
    return { rows, gems, start, at, w: Math.max(...rows.map(r => r.length)), h: rows.length };
  }

  // يحوّل البرنامج إلى قائمة خطوات منفّذة مع مسار كل بلوك (لإضاءته أثناء التنفيذ)
  function run(level, program, limit = 300) {
    const m = parse(level);
    let x = m.start.x, z = m.start.z, d = DIRS[level.startDir || 'E'];
    const left = new Set(m.gems.map(g => g.x + ',' + g.z));
    const steps = [];
    let fail = null;

    function exec(list, prefix) {
      for (let i = 0; i < list.length && !fail; i++) {
        const b = list[i], id = prefix + i;
        if (steps.length > limit) { fail = 'limit'; return; }
        if (b && typeof b === 'object' && b.repeat) {
          for (let k = 0; k < b.repeat && !fail; k++) {
            steps.push({ op: 'repeat', id, iter: k + 1, of: b.repeat });
            exec(b.body || [], id + '.');
          }
        } else if (b === 'move') {
          const nx = x + VEC[d][0], nz = z + VEC[d][1], c = m.at(nx, nz);
          if (!WALK.has(c)) {
            fail = c === '~' ? 'water' : (c === 'T' || c === 'R') ? 'blocked' : 'off';
            steps.push({ op: 'move', id, from: { x, z }, to: { x: nx, z: nz }, dir: d, fail });
            return;
          }
          steps.push({ op: 'move', id, from: { x, z }, to: { x: nx, z: nz }, dir: d });
          x = nx; z = nz;
        } else if (b === 'left' || b === 'right') {
          const nd = (d + (b === 'left' ? 3 : 1)) % 4;
          steps.push({ op: b, id, from: d, to: nd, at: { x, z } });
          d = nd;
        } else if (b === 'collect') {
          const key = x + ',' + z, got = left.has(key);
          if (got) left.delete(key);
          steps.push({ op: 'collect', id, at: { x, z }, got });
        }
      }
    }
    exec(program, '');
    const success = !fail && left.size === 0;
    return { success, steps, fail: fail || (left.size ? 'gems-left' : null), end: { x, z, d } };
  }

  // يتحقق أن خيارًا واحدًا فقط ينجح، وأنه هو الإجابة المسجّلة
  function verify(level) {
    const res = level.options.map(p => run(level, p).success);
    const winners = res.map((ok, i) => ok ? i : -1).filter(i => i >= 0);
    return { ok: winners.length === 1 && winners[0] === level.answer, winners, res };
  }

  const API = { run, verify, parse, DIRS, VEC };
  if (typeof module !== 'undefined') module.exports = API; else root.CodeEngine = API;
})(this);
