/* =========================================================
   الألعاب المصغّرة — «أمٌّ ريادية»
   كل لعبة: mount(stage, level, api) → { check?, destroy }
   api: solved(note) • hint(text) • sound(name) • tone(freq)
   ========================================================= */
(function () {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ===================== مسار النور (تدوير الممرات) ===================== */
  // الاتجاهات: 0 شمال، 1 شرق، 2 جنوب، 3 غرب. القطع: I مستقيم، L زاوية، T تفرّع، . فارغة
  const BASE = { I: [0, 2], L: [0, 1], T: [0, 1, 2], '.': [] };
  const DR = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  function parsePipes(lv) { return lv.grid.map(row => row.trim().split(/\s+/).map(t => ({ t: t[0], r: +(t[1] || 0) }))); }
  const opens = (tile) => BASE[tile.t].map(d => (d + tile.r) % 4);
  // يحسب الخانات المضاءة بدءًا من المصدر، ويعرف إن وصل الضوء للهدف
  function flow(g, src, dst) {
    const R = g.length, C = g[0].length, lit = new Set();
    if (!opens(g[src][0]).includes(3)) return { lit, done: false };
    const q = [[src, 0]], depth = { [src + ',0']: 0 }, parent = {}; lit.add(src + ',0');
    while (q.length) {
      const [r, c] = q.shift();
      for (const d of opens(g[r][c])) {
        const nr = r + DR[d][0], nc = c + DR[d][1];
        if (nr < 0 || nc < 0 || nr >= R || nc >= C || lit.has(nr + ',' + nc)) continue;
        if (opens(g[nr][nc]).includes((d + 2) % 4)) { const k = nr + ',' + nc; lit.add(k); depth[k] = depth[r + ',' + c] + 1; parent[k] = r + ',' + c; q.push([nr, nc]); }
      }
    }
    const done = lit.has(dst + ',' + (C - 1)) && opens(g[dst][C - 1]).includes(1);
    return { lit, done, depth, parent };
  }
  const PIPE_D = ['M50 50V-2', 'M50 50H102', 'M50 50V102', 'M50 50H-2'];
  function pipeSVG(t) {
    if (t === '.') return `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="7" class="pdot"/></svg>`;
    const d = BASE[t].map(i => PIPE_D[i]).join('');
    return `<svg viewBox="0 0 100 100"><path d="${d}" class="pg"/><path d="${d}" class="pf"/><circle cx="50" cy="50" r="11" class="pc"/></svg>`;
  }
  const pipes = {
    mount(el, lv, api) {
      const g = parsePipes(lv), R = g.length, C = g[0].length, src = lv.source, dst = lv.target;
      const turns = g.map(row => row.map(t => t.r));
      let moves = 0, solved = false;
      el.innerHTML = `<div class="pipes" style="--c:${C}">
        <div class="pside">${Array.from({ length: R }, (_, r) => `<div class="pend">${r === src ? '<svg viewBox="0 0 60 60" class="sun"><circle cx="30" cy="30" r="13"/><g>' + Array.from({ length: 8 }, (_, i) => `<path d="M30 6v8" transform="rotate(${i * 45} 30 30)"/>`).join('') + '</g></svg>' : ''}</div>`).join('')}</div>
        <div class="pgrid" dir="ltr"><span class="walker" aria-hidden="true"><svg viewBox="0 0 40 52"><circle cx="20" cy="9" r="6.5" fill="#f5f0fb"/><path d="M20 15c-7 0-10 6-11 14l-3 19h28l-3-19c-1-8-4-14-11-14z" fill="#4b2787"/><path d="M13.5 9a6.5 6.5 0 0113 0v4c-2 2-4 3-6.5 3s-4.5-1-6.5-3z" fill="#f5f0fb"/><circle cx="20" cy="10" r="3.6" fill="#e6bf9c"/><path d="M28 26l6 6" stroke="#d6b061" stroke-width="2"/><rect x="31" y="31" width="7" height="9" rx="2" fill="#ffd978"/><circle cx="34.5" cy="35.5" r="7" fill="#ffd978" opacity=".35"/><path d="M9 47h22" stroke="#d6b061" stroke-width="2"/></svg></span>${g.map((row, r) => row.map((t, c) => `<button class="pt ${t.t === '.' ? 'empty' : ''}" data-r="${r}" data-c="${c}" aria-label="قطعة ممر"><span style="transform:rotate(${t.r * 90}deg)">${pipeSVG(t.t)}</span></button>`).join('')).join('')}</div>
        <div class="pside">${Array.from({ length: R }, (_, r) => `<div class="pend">${r === dst ? '<svg viewBox="0 0 60 60" class="goal"><path d="M18 22h24l8 10-20 22-20-22z"/><path d="M10 32h40M24 22l6 10 6-10M30 54l-6-22M30 54l6-22" class="gl"/></svg>' : ''}</div>`).join('')}</div>
      </div>`;
      // يضيء الطريق تدريجيًا خلف الأم وهي تمشي بفانوسها، وتبقى الأجزاء المتصلة مضيئة
      const tile = k => el.querySelector(`.pt[data-r="${k.split(',')[0]}"][data-c="${k.split(',')[1]}"]`);
      const walker = el.querySelector('.walker'), gridEl = el.querySelector('.pgrid');
      let shown = new Set(), timers = [], at = null;
      const place = (k, ms) => {
        let x, y; const t0 = tile(src + ',0');
        if (!t0 || !el.contains(walker)) return;   // اللعبة أُغلقت
        if (k === 'start') { x = t0.offsetLeft - t0.offsetWidth * .55; y = t0.offsetTop; }
        else if (k === 'end') { const t = tile(dst + ',' + (C - 1)); x = t.offsetLeft + t.offsetWidth * 1.05; y = t.offsetTop; }
        else { const t = tile(k); x = t.offsetLeft; y = t.offsetTop; }
        walker.style.transitionDuration = (ms ?? 420) + 'ms';
        walker.style.width = t0.offsetWidth + 'px'; walker.style.height = t0.offsetHeight + 'px';
        walker.style.transform = `translate(${x}px, ${y}px)`; at = k;
      };
      const chain = (f, k) => { const out = []; while (k) { out.unshift(k); k = f.parent[k]; } return out; };
      const paint = (instant) => {
        const f = flow(g, src, dst);
        timers.forEach(clearTimeout); timers = [];
        el.querySelectorAll('.pt').forEach(b => { const k = b.dataset.r + ',' + b.dataset.c; if (!f.lit.has(k)) { b.classList.remove('lit'); shown.delete(k); } });
        const fresh = [...f.lit].filter(k => !shown.has(k)).sort((a, b) => f.depth[a] - f.depth[b]);
        fresh.forEach((k, n) => { shown.add(k); const go = () => tile(k).classList.add('lit'); instant ? go() : timers.push(setTimeout(go, n * 110)); });
        // الأم تتقدّم إلى أبعد نقطة متصلة على الطريق
        const far = [...f.lit].sort((a, b) => f.depth[b] - f.depth[a])[0];
        if (!f.lit.size) place('start'); else place(far, instant ? 0 : 160 + fresh.length * 110);
        el.querySelector('.sun').classList.add('on');
        return f;
      };
      requestAnimationFrame(() => { if (el.contains(walker)) { place('start', 0); paint(true); } });
      const onResize = () => at && place(at, 0);
      window.addEventListener('resize', onResize);
      el.querySelector('.pgrid').addEventListener('click', e => {
        const b = e.target.closest('.pt'); if (!b || solved || b.classList.contains('empty')) return;
        const r = +b.dataset.r, c = +b.dataset.c;
        g[r][c].r = (g[r][c].r + 1) % 4; turns[r][c]++; moves++;
        b.firstElementChild.style.transform = `rotate(${turns[r][c] * 90}deg)`;
        api.sound('turn');
        const f = paint();
        if (f.done) {
          solved = true;
          // الوصول: تمشي الأم على الطريق كاملًا حتى الهدف، ويضيء المسار الصحيح كله
          const path = chain(f, dst + ',' + (C - 1));
          setTimeout(async () => {
            for (const k of path) { tile(k).classList.add('lit', 'glow'); place(k, 230); api.sound('step'); await wait(240); }
            place('end', 300); await wait(320);
            el.querySelector('.goal').classList.add('on'); el.querySelector('.pipes').classList.add('won');
            await wait(700); api.solved(`عدد التدويرات: ${moves}`);
          }, 300 + path.length * 40);
        }
      });
      return { destroy() { window.removeEventListener('resize', onResize); timers.forEach(clearTimeout); } };
    },
    flow, parsePipes
  };

  /* ===================== مفاتيح الريادة (مطابقة) ===================== */
  const KEY_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="13" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="4"/><path d="M19 20l15 15M28 29l4-4M24 25l3-3" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>`;
  const match = {
    mount(el, lv, api) {
      const items = shuffle(lv.pairs.map((p, i) => ({ i, s: p.situation }))), keys = shuffle(lv.pairs.map((p, i) => ({ i, k: p.competency })));
      const assign = {}; let picked = null;
      const render = () => {
        const usedBy = {}; Object.entries(assign).forEach(([s, k]) => usedBy[k] = +s);
        el.innerHTML = `<div class="match">
          <p class="mtitle">المفاتيح: اختاري مفتاحًا ثم ضعيه على الموقف المناسب</p>
          <div class="keys">${keys.map(k => `<button class="mkey ${picked === k.i ? 'sel' : ''} ${k.i in usedBy ? 'used' : ''}" data-k="${k.i}">${KEY_SVG}<span>${esc(k.k)}</span></button>`).join('')}</div>
          <div class="sits">${items.map((it, n) => { const k = assign[it.i]; const kk = k !== undefined ? lv.pairs[k].competency : null;
            return `<button class="msit ${kk ? 'has' : ''}" data-s="${it.i}"><span class="mn">${n + 1}</span><span class="mt">${esc(it.s)}</span><span class="mslot">${kk ? KEY_SVG + esc(kk) : 'ضعي المفتاح هنا'}</span></button>`; }).join('')}</div></div>`;
      };
      render();
      el.addEventListener('click', e => {
        const k = e.target.closest('.mkey'), s = e.target.closest('.msit');
        if (k) { picked = picked === +k.dataset.k ? null : +k.dataset.k; api.sound('tap'); render(); return; }
        if (!s) return;
        const si = +s.dataset.s;
        if (picked !== null) {
          Object.keys(assign).forEach(x => { if (assign[x] === picked) delete assign[x]; });
          assign[si] = picked; picked = null; api.sound('place');
        } else if (si in assign) { delete assign[si]; api.sound('remove'); }
        else { api.hint('اختاري مفتاحًا أولًا من المفاتيح الذهبية.'); return; }
        api.hint(''); render();
      });
      return {
        check() {
          const n = lv.pairs.length, placed = Object.keys(assign).length;
          if (placed < n) return { ok: false, msg: `ضعي مفتاحًا لكل موقف أولًا: ${placed} من ${n}.` };
          const right = lv.pairs.filter((_, i) => assign[i] === i).length;
          return right === n ? { ok: true } : { ok: false, msg: `${right} من ${n} مطابقة صحيحة. راجعي المفاتيح وحاولي مرة أخرى.` };
        },
        destroy() {}
      };
    }
  };

  /* ===================== خارطة المشروع (ترتيب) ===================== */
  const order = {
    mount(el, lv, api) {
      let seq = lv.steps.map((_, i) => i);
      do { seq = shuffle(seq); } while (seq.every((v, i) => v === i));
      let sel = null;
      const render = () => {
        el.innerHTML = `<div class="order"><p class="mtitle">رتّبي الخطوات من الأولى إلى الأخيرة: اضغطي على خطوتين لتبديلهما، أو استخدمي الأسهم</p>
          <ol class="olist">${seq.map((s, pos) => `<li class="ostep ${sel === pos ? 'sel' : ''}" data-p="${pos}">
            <span class="onum">${pos + 1}</span><button class="otext" data-p="${pos}">${esc(lv.steps[s])}</button>
            <span class="oarr"><button class="oup" data-p="${pos}" aria-label="تحريك للأعلى" ${pos === 0 ? 'disabled' : ''}>▲</button><button class="odn" data-p="${pos}" aria-label="تحريك للأسفل" ${pos === seq.length - 1 ? 'disabled' : ''}>▼</button></span></li>`).join('')}</ol></div>`;
      };
      const swap = (a, b) => { [seq[a], seq[b]] = [seq[b], seq[a]]; api.sound('place'); };
      render();
      el.addEventListener('click', e => {
        const up = e.target.closest('.oup'), dn = e.target.closest('.odn'), t = e.target.closest('.otext');
        if (up) { const p = +up.dataset.p; swap(p, p - 1); sel = null; }
        else if (dn) { const p = +dn.dataset.p; swap(p, p + 1); sel = null; }
        else if (t) { const p = +t.dataset.p; if (sel === null) { sel = p; api.sound('tap'); } else { if (sel !== p) swap(sel, p); sel = null; } }
        else return;
        api.hint(''); render();
      });
      return {
        check() {
          const right = seq.filter((v, i) => v === i).length, n = seq.length;
          return right === n ? { ok: true } : { ok: false, msg: `${right} من ${n} خطوات في مكانها الصحيح. فكّري: ما الذي يسبق ماذا؟` };
        },
        destroy() {}
      };
    }
  };

  /* ===================== كنوز الذاكرة (بطاقات) ===================== */
  const ICONS = {
    lamp: '<path d="M32 8a16 16 0 00-9 29c2 2 3 4 3 7h12c0-3 1-5 3-7a16 16 0 00-9-29z"/><path d="M26 49h12M27 54h10" class="st"/>',
    key: '<circle cx="22" cy="24" r="11" class="st" fill="none"/><path d="M30 32l20 20M42 44l5-5M37 39l4-4" class="st"/>',
    gem: '<path d="M14 24h36l-18 30z"/><path d="M20 12h24l6 12H14z" opacity=".75"/><path d="M14 24h36M26 12l6 12 6-12M32 54l-6-30M32 54l6-30" class="st" fill="none" stroke-width="1.6"/>',
    compass: '<circle cx="32" cy="32" r="22" class="st" fill="none"/><path d="M40 24l-5 13-11 5 5-13z"/><circle cx="32" cy="32" r="3" fill="#fff"/>',
    crown: '<path d="M10 46l4-26 12 12 6-18 6 18 12-12 4 26z"/><path d="M12 52h40" class="st"/>',
    star: '<path d="M32 8l7 15 16 2-12 11 3 16-14-8-14 8 3-16-12-11 16-2z"/>'
  };
  const NAMES = { lamp: 'فكرة', key: 'مفتاح', gem: 'جوهرة', compass: 'بوصلة', crown: 'تاج', star: 'نجمة' };
  // بطاقات الجواهر الريادية: صورة الجوهرة الأصلية + اسمها. إن لم تتوفر الصورة يظهر الاسم وحده مؤقتًا
  const fmt = sec => { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); };
  const memory = {
    mount(el, lv, api) {
      if (!lv.gems) {   // الصيغة القديمة بالرموز (احتياط)
        lv = Object.assign({}, lv, { gems: lv.symbols.map(s => ({ name: NAMES[s] || s, icon: s })) });
      }
      const cards = shuffle(lv.gems.flatMap((g, k) => [k, k]));
      const total = lv.gems.length, LIMIT = (lv.timeLimit || 180) * 1000, PREVIEW = (lv.preview || 10) * 1000;
      let open = [], done = new Set(), moves = 0, lock = true, alive = true, ended = false;
      // الاسم بخط عريض في الأعلى، وتحته مباشرة صورة الجوهرة الأصلية (أو جوهرة مرسومة مؤقتة بلونها إن لم تُضف الصورة بعد)
      const GEMSVG = '<svg viewBox="11 8 38 46" aria-hidden="true"><path d="M14 22h32l-16 30z" fill="var(--gc)"/><path d="M19 10h22l5 12H14z" fill="var(--gc)" opacity=".7"/><path d="M14 22h32M24 10l6 12 6-12M30 52l-6-30M30 52l6-30" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" fill="none"/><path d="M21 13l5 7" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".8"/></svg>';
      const face = g => `<b>${esc(g.name)}</b><span class="mgem" style="--gc:${esc(g.color || '#9d63f0')}">` +
        (g.img ? `<img src="${esc(g.img)}" alt="" draggable="false" onerror="this.parentNode.classList.add('noimg');this.remove()">` : '') +
        (g.icon ? `<svg viewBox="0 0 64 64">${ICONS[g.icon] || ICONS.star}</svg>` : GEMSVG) + '</span>';
      el.innerHTML = `<div class="mbar"><span class="mclock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg><b class="mleft">3:00</b></span>
          <span class="mmsg">احفظي مواقع الجواهر…</span><span class="mpairs">الأزواج: <b>0</b> من ${total}</span></div>
        <div class="mem mem-g" style="--n:${cards.length}">${cards.map((k, i) => `<button class="mcard flip" data-i="${i}" aria-label="${esc(lv.gems[k].name)}" disabled><span class="mi">
        <span class="mf mback"><svg viewBox="0 0 64 64"><path d="M32 10l6 14 15 2-11 10 3 15-13-7-13 7 3-15-11-10 15-2z"/></svg></span>
        <span class="mf mfront">${face(lv.gems[k])}</span></span></button>`).join('')}</div>`;
      const btns = [...el.querySelectorAll('.mcard')], left = el.querySelector('.mleft'), msg = el.querySelector('.mmsg');
      // اختيار عدد الأعمدة الذي يعطي أكبر بطاقة ممكنة، بحيث تظهر البطاقات كلها في شاشة واحدة
      const grid = el.querySelector('.mem-g');
      const fit = () => {
        const W = el.clientWidth - 8, top = grid.getBoundingClientRect().top + window.scrollY;
        const phone = window.innerWidth < 600, H = Math.max(260, window.innerHeight - top - (phone ? 80 : 96)), gap = phone ? 7 : 10, n = cards.length;
        let best = null;
        for (const c of [4, 5, 6, 7, 10]) {
          const r = Math.ceil(n / c), w = Math.min((W - gap * (c - 1)) / c, ((H - gap * (r - 1)) / r) / 1.22);
          if (!best || w > best.w) best = { c, w };
        }
        if (phone) best = { c: 4, w: (W - gap * 3) / 4 };   // على الهاتف: 4 أعمدة ويُسمح بالتمرير
        grid.style.gridTemplateColumns = `repeat(${best.c}, ${Math.floor(best.w)}px)`;
        grid.style.width = 'auto'; grid.style.justifyContent = 'center';
        grid.style.setProperty('--cw', Math.floor(best.w) + 'px');
      };
      const ro = new ResizeObserver(fit); ro.observe(el); requestAnimationFrame(fit);
      const t0 = Date.now() - (api.elapsed ? api.elapsed() : 0);   // يُحتسب الوقت منذ بداية اللعبة حتى بعد تحديث الصفحة
      const remain = () => LIMIT - (Date.now() - t0);
      const finish = () => {
        if (ended) return; ended = true; lock = true; clearInterval(tm);
        btns.forEach(b => b.disabled = true);
        api.timeout(done.size / 2, total);
      };
      const tm = setInterval(() => {
        if (!alive) return clearInterval(tm);
        const r = remain(); left.textContent = fmt(r / 1000);
        el.querySelector('.mclock').classList.toggle('low', r < 30000);
        if (lock && !ended && Date.now() - t0 < PREVIEW) msg.textContent = `احفظي مواقع الجواهر… ${Math.ceil((PREVIEW - (Date.now() - t0)) / 1000)}`;
        if (r <= 0) finish();
      }, 250);
      // مرحلة المشاهدة: البطاقات مكشوفة 10 ثوانٍ ثم تنقلب تلقائيًا
      const startPlay = () => {
        if (!alive || ended) return;
        btns.forEach(b => { b.classList.remove('flip'); b.disabled = false; b.setAttribute('aria-label', 'بطاقة مقلوبة'); });
        lock = false; msg.textContent = 'ابدئي! اكتشفي الأزواج المتطابقة';
      };
      setTimeout(startPlay, Math.max(0, PREVIEW - (Date.now() - t0)));
      el.querySelector('.mem').addEventListener('click', async e => {
        const b = e.target.closest('.mcard'); if (!b || lock || ended) return;
        const i = +b.dataset.i; if (done.has(i) || open.includes(i)) return;
        b.classList.add('flip'); b.setAttribute('aria-label', lv.gems[cards[i]].name); open.push(i); api.sound('tap');
        if (open.length < 2) return;
        moves++;
        const [a, c] = open;
        if (cards[a] === cards[c]) {
          done.add(a); done.add(c); open = []; api.sound('match');
          [a, c].forEach(k => { btns[k].classList.add('got'); btns[k].disabled = true; });
          el.querySelector('.mpairs b').textContent = done.size / 2;
          if (done.size === cards.length) { ended = true; clearInterval(tm); setTimeout(() => api.solved(`الأزواج: ${total} من ${total} • المحاولات: ${moves}`), 700); }
        } else {
          lock = true; await wait(850);
          if (!alive) return;
          [a, c].forEach(k => { btns[k].classList.remove('flip'); btns[k].setAttribute('aria-label', 'بطاقة مقلوبة'); });
          open = []; if (!ended) lock = false;
        }
      });
      return { destroy() { alive = false; clearInterval(tm); ro.disconnect(); } };
    }
  };

  /* ===================== تسلسل الذهب (ذاكرة التسلسل) ===================== */
  const GEMS = [
    { c: '#8a4ee6', l: '#d9c2ff', f: 392 }, { c: '#d6b061', l: '#fff2c4', f: 440 }, { c: '#2a9d8f', l: '#b8f2ea', f: 494 },
    { c: '#d97aa0', l: '#ffd6e6', f: 523 }, { c: '#3b5bd6', l: '#c9d6ff', f: 587 }, { c: '#e08a3c', l: '#ffd9b3', f: 659 }
  ];
  const sequence = {
    mount(el, lv, api) {
      const rounds = lv.rounds || [3, 4, 5], n = Math.min(GEMS.length, lv.gems || 6);
      const seq = []; while (seq.length < rounds[rounds.length - 1]) { const g = Math.floor(Math.random() * n); if (g !== seq[seq.length - 1]) seq.push(g); }
      let round = 0, input = [], phase = 'idle', errors = 0, alive = true;
      el.innerHTML = `<div class="seqw"><div class="sring">${Array.from({ length: n }, (_, i) => {
        const a = i / n * Math.PI * 2 - Math.PI / 2, x = 50 + Math.cos(a) * 36, y = 50 + Math.sin(a) * 36, G = GEMS[i];
        return `<button class="sgem" data-g="${i}" style="left:${x}%;top:${y}%;--c:${G.c};--l:${G.l}" aria-label="جوهرة ${i + 1}" disabled><svg viewBox="0 0 60 60"><path d="M12 22h36l-18 30z" fill="var(--c)"/><path d="M18 10h24l6 12H12z" fill="var(--l)"/><path d="M12 22h36M24 10l6 12 6-12M30 52l-6-30M30 52l6-30" stroke="#fff" stroke-opacity=".5" fill="none"/></svg></button>`; }).join('')}
        <div class="score"><b class="srd">${rounds.length ? 1 : 0}</b><span>من ${rounds.length}</span><button class="btn sstart">ابدئي</button></div></div><p class="sstat">اضغطي «ابدئي»، ثم شاهدي الجواهر وأعيدي ترتيبها</p></div>`;
      const btns = [...el.querySelectorAll('.sgem')], stat = el.querySelector('.sstat');
      const flash = async (g, ms = 520) => { const b = btns[g]; b.classList.add('on'); api.tone(GEMS[g].f); await wait(ms); b.classList.remove('on'); };
      const show = async () => {
        phase = 'show'; input = []; btns.forEach(b => b.disabled = true);
        el.querySelector('.srd').textContent = round + 1; stat.textContent = 'ركّزي… شاهدي الترتيب';
        await wait(500);
        for (let k = 0; k < rounds[round] && alive; k++) { await flash(seq[k]); await wait(200); }
        if (!alive) return;
        phase = 'input'; btns.forEach(b => b.disabled = false); stat.textContent = `دوركِ: أعيدي ترتيب ${rounds[round]} جواهر`;
      };
      el.querySelector('.sstart').addEventListener('click', e => { e.currentTarget.remove(); show(); });
      el.querySelector('.sring').addEventListener('click', async e => {
        const b = e.target.closest('.sgem'); if (!b || phase !== 'input') return;
        const g = +b.dataset.g; flash(g, 260); input.push(g);
        if (seq[input.length - 1] !== g) {
          errors++; phase = 'wait'; btns.forEach(x => x.disabled = true); api.sound('fail');
          stat.textContent = 'لا بأس، شاهدي الترتيب مرة أخرى'; el.querySelector('.sring').classList.add('miss');
          await wait(1100); el.querySelector('.sring').classList.remove('miss'); if (alive) show(); return;
        }
        if (input.length === rounds[round]) {
          phase = 'wait'; btns.forEach(x => x.disabled = true);
          if (round === rounds.length - 1) { stat.textContent = 'أحسنتِ!'; await wait(500); api.solved(errors ? `عدد مرات الإعادة: ${errors}` : 'دون أي خطأ'); return; }
          round++; stat.textContent = 'ممتاز! الجولة التالية أطول'; api.sound('match'); await wait(900); if (alive) show();
        }
      });
      return { destroy() { alive = false; } };
    }
  };


  /* ===================== البحث عن الكلمات (أسرار الريادة) ===================== */
  const WS_COLORS = ['#f2b84b', '#e2709f', '#25b3a2', '#4ea0ff', '#a77bff', '#ff8a5c', '#8ccf52', '#d95bd4', '#26c6da', '#f06c6c'];
  const ALL8 = [[0, 1], [1, 0], [1, 1], [1, -1], [0, -1], [-1, 0], [-1, -1], [-1, 1]];
  // يعدّ مرات ظهور الكلمة في الشبكة بكل الاتجاهات الثمانية (للتحقق من عدم وجود إجابات ملتبسة)
  function wsFind(grid, word) {
    const L = [...word], R = grid.length, C = grid[0].length, out = [];
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) for (const [dr, dc] of ALL8) {
      let ok = true;
      for (let i = 0; i < L.length && ok; i++) { const rr = r + dr * i, cc = c + dc * i; ok = rr >= 0 && cc >= 0 && rr < R && cc < C && grid[rr][cc] === L[i]; }
      if (ok) out.push({ r, c, dr, dc });
    }
    return out;
  }
  function wsVerify(lv) {
    const grid = lv.grid.map(r => r.trim().split(/\s+/));
    const issues = [];
    if (grid.some(r => r.length !== grid[0].length)) issues.push('صفوف الشبكة غير متساوية الطول');
    lv.items.forEach(it => { const n = wsFind(grid, it.word).length; if (n !== 1) issues.push(`«${it.word}» موجودة ${n} مرة`); });
    return { ok: !issues.length, issues };
  }
  const wordsearch = {
    mount(el, lv, api) {
      const grid = lv.grid.map(r => r.trim().split(/\s+/)), R = grid.length, C = grid[0].length;
      const items = lv.items, LIMIT = (lv.timeLimit || 300) * 1000;
      const found = (api.restore && api.restore()) || [];          // فهارس الكلمات المكتشفة
      const cellWords = {};                                         // الخانة → ألوان الكلمات المكتشفة فيها
      let alive = true, ended = false, sel = null;
      const count = w => [...w].length;
      el.innerHTML = `<div class="ws">
        <div class="wsside">
          <div class="mbar wsbar"><span class="mclock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg><b class="mleft">5:00</b></span>
            <span class="mpairs">الأسرار المكتشفة: <b class="wsn">0</b> من ${items.length}</span></div>
          <ol class="wslist">${items.map((it, i) => `<li class="wsit" data-i="${i}" style="--fc:${WS_COLORS[i % WS_COLORS.length]}">
            <span class="wsnum">${i + 1}</span><span class="wstxt">${esc(it.situation)}</span>
            <button class="wshint" data-h="${i}" aria-label="تلميح: أضيئي حروف الكلمة لحظة" title="تلميح"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a6.5 6.5 0 00-3.7 11.85c.75.53 1.2 1.38 1.2 2.3V17h5v-.35c0-.92.45-1.77 1.2-2.3A6.5 6.5 0 0012 2.5z"/><path d="M9.5 19.5h5M10.5 21.5h3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button>
            <span class="wsslot" data-len="${count(it.word)}"><span class="wsdots">${'<i></i>'.repeat(count(it.word))}</span><small>${count(it.word)} ${count(it.word) > 10 ? 'حرفًا' : 'حروف'}</small></span></li>`).join('')}</ol>
        </div>
        <div class="wsboard"><div class="wsgrid" dir="rtl" style="--n:${C}">${grid.map((row, r) => row.map((ch, c) => `<span class="wc" data-r="${r}" data-c="${c}" style="--i:${r + c}">${esc(ch)}</span>`).join('')).join('')}</div></div>
      </div>`;
      const gridEl = el.querySelector('.wsgrid'), cells = [...gridEl.children], at = (r, c) => cells[r * C + c];
      const left = el.querySelector('.mleft'), nEl = el.querySelector('.wsn');

      const paintFound = (i, path) => {
        const col = WS_COLORS[i % WS_COLORS.length];
        path.forEach(([r, c], k) => {
          const x = at(r, c), key = r + ',' + c;
          (cellWords[key] = cellWords[key] || []).push(col);
          const cs = cellWords[key];
          x.classList.add('f');
          x.style.setProperty('--fc', cs[0]);
          x.style.background = cs.length > 1 ? `linear-gradient(135deg, ${cs[0]} 50%, ${cs[1]} 50%)` : col;
          x.style.animationDelay = (k * 45) + 'ms';
        });
      };
      const fillSlot = i => {
        const li = el.querySelector(`.wsit[data-i="${i}"]`);
        li.classList.add('done');
        li.querySelector('.wsslot').innerHTML = `<b>${esc(items[i].word)}</b><svg class="wsok" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>`;
      };
      const pathOf = i => { const f = wsFind(grid, items[i].word)[0]; return f ? [...items[i].word].map((_, k) => [f.r + f.dr * k, f.c + f.dc * k]) : []; };
      /* ----- التلميح: تومض حروف الكلمة بالذهبي ثم تنطفئ ----- */
      const HINT_AFTER = (lv.autoHint || 40) * 1000;
      let lastFind = Date.now(), flashing = false;
      const flash = (i, auto) => {
        if (flashing || found.includes(i) || ended) return;
        flashing = true; lastFind = Date.now();
        // على الهاتف: إظهار الشبكة إن لم تكن ظاهرة قبل الوميض
        const gr = gridEl.getBoundingClientRect();
        if (!auto && (gr.top < 0 || gr.bottom > innerHeight)) gridEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const cs = pathOf(i).map(([r, c]) => at(r, c));
        setTimeout(() => cs.forEach((x, k) => { x.style.animationDelay = (k * 60) + 'ms'; x.classList.add('hint'); }), auto || (gr.top >= 0 && gr.bottom <= innerHeight) ? 0 : 450);
        const li = el.querySelector(`.wsit[data-i="${i}"]`); li.classList.add('hinted');
        api.sound('tap'); api.hintUsed && api.hintUsed(auto);
        setTimeout(() => { cs.forEach(x => { x.classList.remove('hint'); if (!x.classList.contains('f')) x.style.animationDelay = ''; }); li.classList.remove('hinted'); flashing = false; }, 2300);
      };
      el.querySelector('.wslist').addEventListener('click', e => { const b = e.target.closest('.wshint'); if (b) flash(+b.dataset.h, false); });

      // استعادة ما اكتُشف قبل تحديث الصفحة
      found.forEach(i => { paintFound(i, pathOf(i)); fillSlot(i); });
      nEl.textContent = found.length;

      /* ----- التحديد بالسحب ----- */
      const cellAt = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest && e.closest('.wc'); };
      const linePath = (r0, c0, r1, c1) => {
        let dr = r1 - r0, dc = c1 - c0;
        if (!dr && !dc) return [[r0, c0]];
        const ang = Math.atan2(dr, dc), step = Math.round(ang / (Math.PI / 4));
        const d = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]][(step + 8) % 8];
        const len = Math.max(Math.abs(dr), Math.abs(dc));
        const out = [];
        for (let k = 0; k <= len; k++) { const r = r0 + d[0] * k, c = c0 + d[1] * k; if (r < 0 || c < 0 || r >= R || c >= C) break; out.push([r, c]); }
        return out;
      };
      const showSel = path => { cells.forEach(x => x.classList.remove('s')); path.forEach(([r, c]) => at(r, c).classList.add('s')); };
      gridEl.addEventListener('pointerdown', e => {
        const x = e.target.closest('.wc'); if (!x || ended) return;
        e.preventDefault(); gridEl.setPointerCapture(e.pointerId);
        sel = { r0: +x.dataset.r, c0: +x.dataset.c, path: [[+x.dataset.r, +x.dataset.c]] }; showSel(sel.path); api.sound('tap');
      });
      gridEl.addEventListener('pointermove', e => {
        if (!sel) return;
        const x = cellAt(e.clientX, e.clientY); if (!x) return;
        const p = linePath(sel.r0, sel.c0, +x.dataset.r, +x.dataset.c);
        if (p.length !== sel.path.length || p.some((q, k) => q[0] !== sel.path[k][0] || q[1] !== sel.path[k][1])) { sel.path = p; showSel(p); }
      });
      const release = () => {
        if (!sel) return; const path = sel.path; sel = null;
        const str = path.map(([r, c]) => grid[r][c]).join(''), rev = [...str].reverse().join('');
        // المطابقة مع جميع الإجابات غير المكتشفة، دون أي ترتيب مفروض
        const i = items.findIndex((it, k) => !found.includes(k) && (it.word === str || it.word === rev));
        // كلمة مكتشفة سابقًا: يُزال التحديد بهدوء وتومض خانتها، دون احتساب نقطة جديدة
        const again = items.findIndex((it, k) => found.includes(k) && (it.word === str || it.word === rev));
        if (i < 0 && again >= 0) {
          showSel([]); const li = el.querySelector(`.wsit[data-i="${again}"]`);
          li.classList.remove('again'); void li.offsetWidth; li.classList.add('again');
          return;
        }
        if (i < 0) {
          if (path.length > 1) { path.forEach(([r, c]) => at(r, c).classList.add('bad')); setTimeout(() => { path.forEach(([r, c]) => at(r, c).classList.remove('bad')); showSel([]); }, 380); }
          else showSel([]);
          return;
        }
        showSel([]);
        found.push(i); lastFind = Date.now(); api.save && api.save(found.slice());
        paintFound(i, path); burst(path, WS_COLORS[i % WS_COLORS.length]);
        fly(i, path);
      };
      gridEl.addEventListener('pointerup', release);
      gridEl.addEventListener('pointercancel', () => { sel = null; showSel([]); });

      /* ----- انتقال ضوئي من الكلمة إلى خانة الإجابة ----- */
      function fly(i, path) {
        const col = WS_COLORS[i % WS_COLORS.length];
        const rects = path.map(([r, c]) => at(r, c).getBoundingClientRect());
        const cx = rects.reduce((a, b) => a + b.left + b.width / 2, 0) / rects.length, cy = rects.reduce((a, b) => a + b.top + b.height / 2, 0) / rects.length;
        const slot = el.querySelector(`.wsit[data-i="${i}"] .wsslot`), t = slot.getBoundingClientRect();
        const f = document.createElement('div'); f.className = 'wsfly'; f.textContent = items[i].word; f.style.setProperty('--fc', col);
        document.body.appendChild(f);
        const fw = f.offsetWidth, fh = f.offsetHeight;
        const from = `translate(${cx - fw / 2}px, ${cy - fh / 2}px) scale(1.25)`, to = `translate(${t.left + t.width / 2 - fw / 2}px, ${t.top + t.height / 2 - fh / 2}px) scale(.9)`;
        const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
        const anim = f.animate([{ transform: from, opacity: 0 }, { transform: from, opacity: 1, offset: .15 }, { transform: to, opacity: 1 }], { duration: reduce ? 1 : 780, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
        anim.onfinish = () => {
          f.remove(); fillSlot(i); api.sound('match');
          nEl.textContent = found.length; el.querySelector('.wsbar .mpairs').classList.add('pop'); setTimeout(() => el.querySelector('.wsbar .mpairs')?.classList.remove('pop'), 500);
          if (found.length === items.length) win();
        };
      }
      function burst(path, col) {
        path.forEach(([r, c]) => {
          const x = at(r, c);
          for (let k = 0; k < 4; k++) { const sp = document.createElement('i'); sp.className = 'wssp'; sp.style.setProperty('--fc', col); sp.style.setProperty('--a', (Math.random() * 360) + 'deg'); sp.style.setProperty('--d', (18 + Math.random() * 22) + 'px'); x.appendChild(sp); setTimeout(() => sp.remove(), 800); }
        });
      }
      function win() {
        if (ended) return; ended = true; clearInterval(tm);
        gridEl.classList.add('won'); el.querySelector('.wsboard').classList.add('won');
        setTimeout(() => alive && api.finish(found.length, items.length, 'all'), 2600);
      }

      /* ----- الوقت ----- */
      const t0 = Date.now() - (api.elapsed ? api.elapsed() : 0);
      const tm = setInterval(() => {
        if (!alive) return clearInterval(tm);
        const r = LIMIT - (Date.now() - t0), sec = Math.max(0, Math.ceil(r / 1000));
        left.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        el.querySelector('.mclock').classList.toggle('low', r < 30000);
        // تلميح تلقائي إذا طال البحث دون اكتشاف كلمة
        if (!ended && !sel && Date.now() - lastFind > HINT_AFTER) {
          const left = items.map((_, k) => k).filter(k => !found.includes(k));
          if (left.length) flash(left[Math.floor(Math.random() * left.length)], true);
        }
        if (r <= 0 && !ended) { ended = true; clearInterval(tm); sel = null; showSel([]); api.finish(found.length, items.length, 'timeout'); }
      }, 250);
      if (found.length === items.length) win();
      return { destroy() { alive = false; clearInterval(tm); }, found: () => found.length, end() { ended = true; clearInterval(tm); } };
    },
    verify: wsVerify, find: wsFind
  };


  /* ===================== السحب والإفلات (أسرار الريادة) =====================
     10 مواقف بجانب كل منها خانة، و10 كلمات تُسحب إلى مواقفها (أو تُختار بالضغط ثم الضغط على الخانة).
     النقاط: لكل كلمة نقطة إن وُضعت صحيحة من أول محاولة، ونصف نقطة إن احتاجت أكثر،
     ومكافأة وقت حسب lv.timeBonus. تُسجَّل المحاولات الخاطئة والوقت للترتيب. */
  const dragdrop = {
    mount(el, lv, api) {
      const items = lv.items, LIMIT = (lv.timeLimit || 300) * 1000;
      const saved = (api.restore && api.restore()) || {};
      const placed = saved.placed || [];            // فهارس المواقف التي اكتملت
      const wrong = saved.wrong || {};              // عدد المحاولات الخاطئة لكل كلمة
      let attempts = saved.attempts || 0, ended = false, alive = true, picked = null, drag = null;
      const order = saved.order || shuffle(items.map((_, i) => i));
      const persist = () => api.save && api.save({ placed: placed.slice(), wrong: { ...wrong }, attempts, order });
      el.innerHTML = `<div class="dd">
        <div class="ddside">
          <div class="mbar ddbar"><span class="mclock"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/></svg><b class="mleft">5:00</b></span>
            <span class="mpairs">المكتملة: <b class="ddn">0</b> من ${items.length}</span>
            <span class="mpairs">المحاولات الخاطئة: <b class="dda">0</b></span></div>
          <p class="mtitle">اضغطي على الكلمة، ثم اضغطي على الموقف المناسب لها</p>
          <p class="ddtip">اضغطي على كلمة، ثم اضغطي على موقفها ⬆️</p>
          <div class="ddbank">${order.map(i => `<button class="ddw" data-w="${i}" style="--fc:${WS_COLORS[i % WS_COLORS.length]}">${esc(items[i].word)}</button>`).join('')}</div>
        </div>
        <ol class="ddlist">${items.map((it, i) => `<li class="ddit" data-i="${i}" style="--fc:${WS_COLORS[i % WS_COLORS.length]}">
          <span class="wsnum">${i + 1}</span><span class="wstxt">${esc(it.situation)}</span><span class="ddslot" data-s="${i}">أفلتي الكلمة هنا</span></li>`).join('')}</ol>
      </div>`;
      const bank = el.querySelector('.ddbank'), nEl = el.querySelector('.ddn'), aEl = el.querySelector('.dda'), left = el.querySelector('.mleft');
      const chip = i => bank.querySelector(`.ddw[data-w="${i}"]`);
      const fill = (s, anim) => {
        const li = el.querySelector(`.ddit[data-i="${s}"]`); li.classList.add('done');
        li.querySelector('.ddslot').innerHTML = `<b>${esc(items[s].word)}</b><svg class="wsok" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>`;
        const c = chip(s); if (c) c.classList.add('used');
        if (anim) li.classList.add('flash');
      };
      placed.forEach(s => fill(s, false));
      const paintCounts = () => { nEl.textContent = placed.length; aEl.textContent = attempts; };
      paintCounts();
      const tip = el.querySelector('.ddtip'), TIP = tip.textContent, side = el.querySelector('.ddside');
      const selectWord = w => {
        picked = w; const c = chip(w); c && c.classList.add('sel');
        el.querySelectorAll('.ddit:not(.done) .ddslot').forEach(x => x.classList.add('target'));
        tip.textContent = `الآن اضغطي على الموقف المناسب لكلمة «${items[w].word}»`; tip.classList.add('on');
        const mt = el.querySelector('.mtitle'); if (mt) mt.textContent = tip.textContent;
      };
      const MT = (el.querySelector('.mtitle') || {}).textContent;
      const clearPick = () => { picked = null; tip.textContent = TIP; tip.classList.remove('on'); const mt = el.querySelector('.mtitle'); if (mt) mt.textContent = MT; bank.querySelectorAll('.ddw.sel').forEach(x => x.classList.remove('sel')); el.querySelectorAll('.ddslot.target').forEach(x => x.classList.remove('target')); };
      // على الجوال: الكلمات في شريط ثابت أسفل الشاشة، والمواقف تُمرَّر فوقه
      const phone = () => matchMedia('(max-width:700px)').matches;
      const fitPad = () => {
        const bar = document.querySelector('#s-play .cbar');
        el.style.setProperty('--ddbot', (bar ? bar.offsetHeight : 80) + 'px');
        el.style.setProperty('--ddpad', (phone() ? side.offsetHeight + 24 : 0) + 'px');
      };
      const ro = window.ResizeObserver ? new ResizeObserver(fitPad) : null; ro && ro.observe(side);
      addEventListener('resize', fitPad); setTimeout(fitPad, 50);

      // محاولة وضع الكلمة w في خانة الموقف s
      const tryDrop = (w, s) => {
        if (ended || placed.includes(s) || placed.includes(w)) return false;
        const slot = el.querySelector(`.ddslot[data-s="${s}"]`);
        if (w === s) {
          placed.push(s); fill(s, true); api.sound('match'); persist(); paintCounts();
          if (placed.length === items.length) finish('all');
          return true;
        }
        attempts++; wrong[w] = (wrong[w] || 0) + 1; persist(); paintCounts();
        slot.classList.remove('no'); void slot.offsetWidth; slot.classList.add('no'); api.sound('fail');
        const c = chip(w); if (c) { c.classList.remove('back'); void c.offsetWidth; c.classList.add('back'); }
        return false;
      };

      /* ----- السحب بالماوس واللمس ----- */
      bank.addEventListener('pointerdown', e => {
        const c = e.target.closest('.ddw'); if (!c || c.classList.contains('used') || ended) return;
        const r = c.getBoundingClientRect();
        drag = { w: +c.dataset.w, x0: e.clientX, y0: e.clientY, moved: false, ghost: null, dx: e.clientX - r.left, dy: e.clientY - r.top, el: c, id: e.pointerId };
        try { c.setPointerCapture(e.pointerId); } catch (err) {}
      });
      // على الجوال: نمنع المتصفح من اعتبار السحب تمريرًا للصفحة (وهو ما كان يُسقط الكلمة من الإصبع)
      const stopTouch = e => { if (drag || e.target.closest('.ddw:not(.used)')) { if (e.cancelable) e.preventDefault(); } };

      const onMove = e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (false) {   // السحب أُلغي: الاختيار بالضغط فقط
          drag.moved = true; clearPick();
          const g = drag.el.cloneNode(true); g.classList.add('ddghost'); g.style.width = drag.el.offsetWidth + 'px'; document.body.appendChild(g); drag.ghost = g; drag.el.classList.add('lift');
        }
        if (drag.moved) {
          // الكلمة تظهر فوق الإصبع مباشرة حتى لا يغطيها
          const gw = drag.ghost.offsetWidth, gh = drag.ghost.offsetHeight;
          drag.ghost.style.transform = phone() ? `translate(${e.clientX - gw / 2}px, ${e.clientY - gh - 22}px) rotate(-3deg)` : `translate(${e.clientX - drag.dx}px, ${e.clientY - drag.dy}px) rotate(-3deg)`;
          // تمرير تلقائي عند الاقتراب من أعلى الشاشة أو من شريط الكلمات
          // لا يبدأ التمرير إلا إذا أبقت الأم إصبعها قرب الحافة لحظة (حتى لا تتحرك المواقف تحت الكلمة فجأة)
          const lowEdge = phone() ? side.getBoundingClientRect().top : innerHeight - 110;
          const topEdge = document.body.classList.contains('hascrown') ? 175 : 120;
          if (e.clientY < lowEdge - 90) drag.out = true;
          const zone = drag.out && e.clientY > lowEdge - 45 ? 1 : e.clientY < topEdge ? -1 : 0;
          if (zone !== drag.zone) { drag.zone = zone; drag.zoneT = Date.now(); clearInterval(drag.auto); drag.auto = null; }
          if (zone && !drag.auto) drag.auto = setInterval(() => { if (drag && drag.zone && Date.now() - drag.zoneT > 450) scrollBy(0, drag.zone * 10); }, 30);
          // نقطة الإفلات = مكان الكلمة نفسها (على الجوال الكلمة فوق الإصبع، فنفحص ما تحت الكلمة لا ما تحت الإصبع)
          drag.hx = e.clientX; drag.hy = phone() ? e.clientY - gh / 2 - 22 : e.clientY;
          const li = itemAt(drag.hx, drag.hy, drag.ghost);
          el.querySelectorAll('.ddit.over').forEach(x => x.classList.remove('over'));
          if (li && !li.classList.contains('done')) li.classList.add('over');
        }
      };
      addEventListener('pointermove', onMove);
      // الموقف الموجود تحت نقطة معيّنة (مع تجاهل الكلمة المسحوبة وشريط الكلمات)
      const itemAt = (x, y, ghost) => {
        if (ghost) ghost.style.visibility = 'hidden';
        const t = document.elementFromPoint(x, y);
        if (ghost) ghost.style.visibility = '';
        return t && t.closest && !t.closest('.ddside') ? t.closest('.ddit') : null;
      };
      const endDrag = e => {
        if (!drag || (e && e.pointerId !== drag.id)) return; const d = drag; drag = null; clearInterval(d.auto);
        el.querySelectorAll('.ddit.over').forEach(x => x.classList.remove('over'));
        d.el.classList.remove('lift');
        if (!d.moved) {   // ضغطة: اختيار الكلمة ثم الضغط على الخانة
          const same = picked === d.w; clearPick();
          if (!same) { selectWord(d.w); api.sound('tap'); }
          return;
        }
        const li = d.hx != null ? itemAt(d.hx, d.hy, d.ghost) : null;
        d.ghost.remove();
        if (li) tryDrop(d.w, +li.dataset.i);
      };
      addEventListener('pointerup', endDrag);
      // إذا ألغى المتصفح اللمسة رغم ذلك، نُفلت الكلمة في آخر مكان كانت فوقه
      const onCancel = () => { if (drag) { clearInterval(drag.auto); if (drag.moved) endDrag(null); else { drag.el.classList.remove('lift'); drag = null; } } };
      addEventListener('pointercancel', onCancel);
      el.querySelector('.ddlist').addEventListener('click', e => {
        const li = e.target.closest('.ddit'); if (!li || picked === null) return;
        const w = picked; clearPick();
        if (!tryDrop(w, +li.dataset.i) && !ended) setTimeout(() => selectWord(w), 450);   // خطأ: تبقى الكلمة مختارة لتجربة موقف آخر
      });

      /* ----- الوقت والنقاط ----- */
      const t0 = Date.now() - (api.elapsed ? api.elapsed() : 0);
      function finish(why) {
        if (ended) return; ended = true; clearInterval(tm); clearPick();
        const secs = Math.round((Date.now() - t0) / 1000);
        const tb = lv.timeBonus || [];
        const bonus = why === 'all' ? (tb.find(b => secs <= b.within)?.points || 0) : 0;
        const base = placed.reduce((a, s) => a + ((wrong[s] || 0) === 0 ? 1 : (lv.retryPoints ?? .5)), 0);
        if (why === 'all') el.querySelector('.dd').classList.add('won');
        setTimeout(() => alive && api.finish({ placed: placed.length, total: items.length, attempts, base, bonus, points: base + bonus, seconds: secs, why }), why === 'all' ? 1600 : 300);
      }
      const tm = setInterval(() => {
        if (!alive) return clearInterval(tm);
        const r = LIMIT - (Date.now() - t0), sec = Math.max(0, Math.ceil(r / 1000));
        left.textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        el.querySelector('.mclock').classList.toggle('low', r < 30000);
        if (r <= 0 && !ended) finish('timeout');
      }, 250);
      if (placed.length === items.length) finish('all');
      return { destroy() { alive = false; clearInterval(tm); ro && ro.disconnect(); removeEventListener('resize', fitPad); removeEventListener('pointermove', onMove); removeEventListener('pointerup', endDrag); removeEventListener('pointercancel', onCancel); document.removeEventListener('touchmove', stopTouch); document.querySelectorAll('.ddghost').forEach(g => g.remove()); }, end: () => finish('skip'), placed: () => placed.length };
    }
  };

  window.MiniGames = { pipes, match, order, memory, sequence, wordsearch, dragdrop };
  if (typeof module !== 'undefined') module.exports = { pipes, wordsearch };
})();
