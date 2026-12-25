/* =========================================================
   لعبة «مهندسة المكعبات» — تحدي «هندسة الأفكار»
   مشهدان Three.js: النموذج (للمشاهدة والتدوير) ومساحة البناء (تفاعلية)
   ---------------------------------------------------------
   حالة البناء تُحفظ كأعمدة: { "x,z": ["purple","gold", ...] } من الأسفل للأعلى
   ========================================================= */
(function () {
  const T = window.THREE;
  if (!T) return;   // بدون Three.js تُعرض رسالة لطيفة في الواجهة بدل الخطأ
  const COLORS = {
    purple: { hex: '#6a3dbd', name: 'بنفسجي' },
    gold:   { hex: '#d9b25a', name: 'ذهبي', metal: .55, rough: .3 },
    white:  { hex: '#f6f2fb', name: 'أبيض' },
    teal:   { hex: '#2a9d8f', name: 'فيروزي' },
    rose:   { hex: '#d97aa0', name: 'وردي' },
    navy:   { hex: '#2f3e7a', name: 'كحلي' }
  };
  const SIZE = .94, STEP = .96;
  const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const lin = c => new T.Color(c).convertSRGBToLinear();

  let level = null, N = 3, MAXH = 3, build = {}, model = {}, history = [], tool = 'add', color = null, held = null;
  let views = [], raf = 0, tweens = [], fx = [], uid = 0, linked = true, opts = {};
  let az = -Math.PI / 4 + .35, el = .98;
  let cubeGeo, mats = {};

  /* ---------- أدوات الحالة ---------- */
  const key = (x, z) => x + ',' + z;
  const clone = b => JSON.parse(JSON.stringify(b));
  function fromModel(list) { const m = {}; list.slice().sort((a, b) => a.y - b.y).forEach(c => { (m[key(c.x, c.z)] = m[key(c.x, c.z)] || []).push(c.c); }); return m; }
  function needed() { const n = {}; level.model.forEach(c => n[c.c] = (n[c.c] || 0) + 1); return n; }
  function used() { const u = {}; Object.values(build).forEach(col => col.forEach(c => u[c.c] = (u[c.c] || 0) + 1)); return u; }
  function inventory() { const n = needed(), u = used(); const out = {}; Object.keys(n).forEach(c => out[c] = n[c] - (u[c] || 0)); return out; }
  const draft = () => { const d = {}; Object.entries(build).forEach(([k, col]) => { if (col.length) d[k] = col.map(c => c.c); }); return d; };
  const height = (x, z) => (build[key(x, z)] || []).length;
  const inGrid = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  function changed() { syncBuild(); opts.onChange && opts.onChange(draft(), inventory()); }
  function remember() { history.push(clone(draft())); if (history.length > 60) history.shift(); }

  // يتحقق أن النموذج صالح: كل مكعب على الأرض أو فوق مكعب آخر
  function validate(lv) {
    const cols = {}; lv.model.forEach(c => (cols[key(c.x, c.z)] = cols[key(c.x, c.z)] || []).push(c.y));
    return Object.values(cols).every(ys => ys.sort((a, b) => a - b).every((y, i) => y === i));
  }

  /* ---------- الهندسة والمواد ---------- */
  function roundedCube() {
    const b = .07, w = SIZE - 2 * b, r = .07, h = w / 2, s = new T.Shape();
    s.moveTo(-h + r, -h); s.lineTo(h - r, -h); s.quadraticCurveTo(h, -h, h, -h + r); s.lineTo(h, h - r); s.quadraticCurveTo(h, h, h - r, h);
    s.lineTo(-h + r, h); s.quadraticCurveTo(-h, h, -h, h - r); s.lineTo(-h, -h + r); s.quadraticCurveTo(-h, -h, -h + r, -h);
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6 });
    g.center(); g.computeVertexNormals(); return g;
  }
  function cubeMat(c) {
    const d = COLORS[c] || COLORS.purple;
    return new T.MeshStandardMaterial({ color: lin(d.hex), roughness: d.rough ?? .42, metalness: d.metal ?? .05 });
  }
  function initShared() {
    if (cubeGeo) return;
    cubeGeo = roundedCube();
    mats.slab = new T.MeshStandardMaterial({ color: lin('#f3ebdc'), roughness: .7 });
    mats.trim = new T.MeshStandardMaterial({ color: lin('#c9a24f'), metalness: .8, roughness: .3 });
    mats.base = new T.MeshStandardMaterial({ color: lin('#5a2ea6'), roughness: .5 });
    mats.cellA = new T.MeshStandardMaterial({ color: lin('#efe5d2'), roughness: .8 });
    mats.cellB = new T.MeshStandardMaterial({ color: lin('#f8f2e7'), roughness: .8 });
    mats.mark = new T.MeshStandardMaterial({ color: lin('#9d63f0'), emissive: lin('#5b25b5'), emissiveIntensity: .5, roughness: .15, metalness: .3, flatShading: true });
  }

  /* ---------- مشهد واحد (نموذج أو بناء) ---------- */
  function makeView(host, interactive) {
    const v = { host, interactive, cubes: new Map(), cells: [] };
    v.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    v.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    v.renderer.shadowMap.enabled = true; v.renderer.shadowMap.type = T.PCFSoftShadowMap;
    v.renderer.outputEncoding = T.sRGBEncoding; v.renderer.toneMapping = T.ACESFilmicToneMapping; v.renderer.toneMappingExposure = 1.2;
    v.scene = new T.Scene();
    v.camera = new T.PerspectiveCamera(32, 1, .1, 100);
    v.scene.add(new T.HemisphereLight(lin('#fbf7ff'), lin('#d9c9b0'), .9));
    const sun = new T.DirectionalLight(lin('#fff6e6'), 1.65); sun.position.set(-4, 9, 5); sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 25 }); sun.shadow.bias = -.0005;
    v.scene.add(sun);
    const fill = new T.DirectionalLight(lin('#c9a8ff'), .45); fill.position.set(5, 3, -4); v.scene.add(fill);
    v.plate = new T.Group(); v.scene.add(v.plate);
    v.group = new T.Group(); v.plate.add(v.group);
    host.appendChild(v.renderer.domElement);
    v.renderer.domElement.style.touchAction = 'none';
    v.ro = new ResizeObserver(() => resizeView(v)); v.ro.observe(host);
    bindPointer(v);
    return v;
  }
  const off = () => (N - 1) / 2;
  const posOf = (x, z, y) => new T.Vector3(x - off(), SIZE / 2 + y * STEP, z - off());

  function buildPlate(v) {
    while (v.group.children.length) v.group.remove(v.group.children[0]);
    [...v.plate.children].forEach(o => { if (o !== v.group) v.plate.remove(o); });
    v.cubes.clear(); v.cells = [];
    const m = (g, mt) => { const o = new T.Mesh(g, mt); o.castShadow = o.receiveShadow = true; return o; };
    const slab = m(new T.BoxGeometry(N + .5, .22, N + .5), mats.slab); slab.position.y = -.11; v.plate.add(slab);
    const trim = m(new T.BoxGeometry(N + .62, .06, N + .62), mats.trim); trim.position.y = -.25; v.plate.add(trim);
    const base = m(new T.BoxGeometry(N + .44, .3, N + .44), mats.base); base.position.y = -.43; v.plate.add(base);
    for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
      const c = new T.Mesh(new T.BoxGeometry(.96, .02, .96), (x + z) % 2 ? mats.cellA : mats.cellB);
      c.receiveShadow = true; c.position.set(x - off(), .005, z - off()); c.userData = { cell: true, x, z };
      v.plate.add(c); v.cells.push(c);
    }
    // خطوط الشبكة الذهبية
    const pts = [];
    for (let i = 0; i <= N; i++) { const p = i - N / 2; pts.push(-N / 2, .02, p, N / 2, .02, p, p, .02, -N / 2, p, .02, N / 2); }
    const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    v.plate.add(new T.LineSegments(lg, new T.LineBasicMaterial({ color: lin('#b8903f') })));
    // علامة الاتجاه: جوهرة في الزاوية نفسها في المشهدين
    const mk = m(new T.OctahedronGeometry(.13, 0), mats.mark); mk.scale.y = 1.3; mk.position.set(-N / 2 - .02, .2, -N / 2 - .02); v.plate.add(mk); v.marker = mk;
    v.plate.add(v.group);
  }
  function resizeView(v) {
    const w = v.host.clientWidth || 1, h = v.host.clientHeight || 1;
    v.renderer.setSize(w, h, false);
    Object.assign(v.renderer.domElement.style, { width: '100%', height: '100%', display: 'block' });
    v.camera.aspect = w / h; v.aspect = w / h; v.camera.updateProjectionMatrix(); placeCam(v);
  }
  function placeCam(v, a = v.az ?? az, e = v.el ?? el) {
    const r = (N * 2.3 + 1) * (v.aspect < 1 ? 1.25 / Math.max(.6, v.aspect) : 1);
    const t = new T.Vector3(0, .55, 0);
    v.camera.position.set(t.x + r * Math.cos(e) * Math.sin(a), t.y + r * Math.sin(e), t.z + r * Math.cos(e) * Math.cos(a));
    v.camera.lookAt(t);
  }
  function setAngles(v, a, e) {
    e = Math.max(.28, Math.min(1.3, e));
    if (linked) { az = a; el = e; views.forEach(w => { w.az = a; w.el = e; placeCam(w); }); }
    else { v.az = a; v.el = e; placeCam(v); }
  }

  /* ---------- المكعبات ---------- */
  function cubeMesh(c) {
    const o = new T.Mesh(cubeGeo, cubeMat(c)); o.castShadow = o.receiveShadow = true; return o;
  }
  function syncModel(v) {
    level.model.forEach(c => { const o = cubeMesh(c.c); o.position.copy(posOf(c.x, c.z, c.y)); v.group.add(o); });
  }
  function syncBuild() {
    const v = views[1]; if (!v) return;
    const seen = new Set();
    Object.entries(build).forEach(([k, col]) => {
      const [x, z] = k.split(',').map(Number);
      col.forEach((cb, y) => {
        seen.add(cb.id);
        const to = posOf(x, z, y);
        let o = v.cubes.get(cb.id);
        if (!o) {
          o = cubeMesh(cb.c); o.userData = { cube: true }; o.position.copy(to).add(new T.Vector3(0, 1.4, 0)); o.scale.setScalar(.6);
          v.group.add(o); v.cubes.set(cb.id, o);
          const from = o.position.clone();
          tween(420, e => { o.position.lerpVectors(from, to, e); o.scale.setScalar(.6 + .4 * Math.min(1, e * 1.3)); }, p => p < .75 ? (p / .75) ** 2 : 1 - .06 * Math.sin((p - .75) / .25 * Math.PI));
        } else if (o.position.distanceTo(to) > .001) {
          const from = o.position.clone(); tween(320, e => o.position.lerpVectors(from, to, e));
        }
        o.userData.x = x; o.userData.z = z; o.userData.y = y; o.userData.id = cb.id;
        o.material.emissive.set(held && held.id === cb.id ? lin('#b8862b') : 0x000000);
        o.material.emissiveIntensity = held && held.id === cb.id ? .9 : 0;
      });
    });
    [...v.cubes.entries()].forEach(([id, o]) => {
      if (seen.has(id)) return;
      v.cubes.delete(id);
      tween(260, e => o.scale.setScalar(1 - e * .9)).then(() => { v.group.remove(o); o.material.dispose(); });
    });
  }

  /* ---------- التفاعل ---------- */
  const ray = new T.Raycaster(), ndc = new T.Vector2();
  function pick(v, ev) {
    const r = v.renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, v.camera);
    const hit = ray.intersectObjects([...v.cubes.values(), ...v.cells], false)[0];
    if (!hit) return null;
    const u = hit.object.userData;
    if (u.cell) return { x: u.x, z: u.z };
    const n = hit.face ? hit.face.normal.clone() : new T.Vector3(0, 1, 0);
    const ax = Math.abs(n.x), ay = Math.abs(n.y), azz = Math.abs(n.z);
    let x = u.x, z = u.z;
    if (ax > ay && ax > azz) x += Math.sign(n.x); else if (azz > ay && azz > ax) z += Math.sign(n.z);
    return { x, z, cube: { id: u.id, x: u.x, z: u.z, y: u.y }, side: !(ay >= ax && ay >= azz) };
  }
  function bindPointer(v) {
    const c = v.renderer.domElement; let down = null, drag = false, grab = null;
    c.addEventListener('pointerdown', e => {
      if (down) return;   // إصبع ثانٍ: نتجاهله
      down = { x: e.clientX, y: e.clientY, a: v.az ?? az, e: v.el ?? el }; drag = false; grab = null;
      // الضغط على مكعب في مساحة البناء ثم السحب = نقله إلى مكان جديد (سحب وإفلات)
      if (v.interactive && tool !== 'remove') { const h = pick(v, e); if (h && h.cube) grab = h.cube; }
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', e => {
      if (down) {
        const dx = e.clientX - down.x, dy = e.clientY - down.y;
        if (!drag && Math.hypot(dx, dy) > (e.pointerType === 'mouse' ? 7 : 12)) {
          drag = true; ghost(null);
          if (grab) { held = grab; syncBuild(); snd('pick'); }
        }
        if (drag && grab) dragPreview(v, e);
        else if (drag && !v.interactive) setAngles(v, down.a - dx * .0095, down.e + dy * .006);
      } else if (v.interactive && e.pointerType === 'mouse') hover(v, e);
    });
    const up = e => {
      if (down && drag && grab) dropHeld(v, e);
      else if (down && !drag && v.interactive) tap(v, e);
      down = null; grab = null; drag = false;
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', () => { if (grab && drag) { held = null; ghost(null); outMark(v, false); syncBuild(); } down = null; grab = null; drag = false; });
    c.addEventListener('pointerleave', () => { if (!down) ghost(null); });
  }
  // هدف الإفلات لمكعب محمول
  function dropTarget(h) {
    if (!h || !held) return null;
    let tx = h.x, tz = h.z;
    if (h.cube && !h.side) { tx = h.cube.x; tz = h.cube.z; }
    if (h.cube && h.cube.id === held.id) return null;
    if (!inGrid(tx, tz) || (tx === held.x && tz === held.z) || height(tx, tz) >= MAXH) return null;
    return { x: tx, z: tz };
  }
  // إفلات المكعب خارج اللوحة (في الفراغ أو خارج مساحة البناء) = إرجاعه إلى الصينية
  function isOut(v, e) {
    const r = v.renderer.domElement.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return true;
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (under && under.closest && under.closest('.tray')) return true;   // فوق صينية المكعبات
    return !pick(v, e);
  }
  function outMark(v, on) { const box = v.renderer.domElement.parentNode; box && box.classList.toggle('dropout', !!on); }
  function dragPreview(v, e) {
    const out = isOut(v, e); outMark(v, out);
    if (out) return ghost(null);
    const t = dropTarget(pick(v, e));
    if (!t) return ghost(null);
    const cc = build[key(held.x, held.z)]?.find(c => c.id === held.id)?.c;
    ghost({ x: t.x, z: t.z, y: height(t.x, t.z), c: cc });
  }
  function dropHeld(v, e) {
    const out = isOut(v, e); outMark(v, false); ghost(null);
    if (out) { remember(); removeCube(held.id); held = null; snd('remove'); changed(); return; }
    const t = dropTarget(pick(v, e));
    if (!t) { held = null; syncBuild(); return; }
    remember();
    const cb = removeCube(held.id);
    (build[key(t.x, t.z)] = build[key(t.x, t.z)] || []).push(cb);
    held = null; snd('place'); changed();
  }
  // سحب مكعب جديد من الصينية وإفلاته على مساحة البناء
  function addTarget(cx, cy, c) {
    const v = views[1]; if (!v) return null;
    const r = v.renderer.domElement.getBoundingClientRect();
    if (cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
    const h = pick(v, { clientX: cx, clientY: cy });
    if (!h || !inGrid(h.x, h.z) || height(h.x, h.z) >= MAXH || (inventory()[c] || 0) <= 0) return null;
    return h;
  }
  function previewAt(cx, cy, c) {
    const h = addTarget(cx, cy, c);
    ghost(h ? { x: h.x, z: h.z, y: height(h.x, h.z), c } : null);
    return !!h;
  }
  function dropAt(cx, cy, c) {
    const h = addTarget(cx, cy, c);
    ghost(null);
    if (!h) return false;
    remember();
    (build[key(h.x, h.z)] = build[key(h.x, h.z)] || []).push({ id: ++uid, c });
    snd('place'); changed();
    return true;
  }
  function tap(v, e) {
    const h = pick(v, e);
    if (tool === 'add') {
      if (!h || !inGrid(h.x, h.z)) return;
      if (!color) return hint('اختاري لون المكعب أولًا من المكعبات المتاحة.');
      if ((inventory()[color] || 0) <= 0) return hint('لا يوجد مكعب متبقٍّ من هذا اللون.');
      if (height(h.x, h.z) >= MAXH) return hint(`أقصى ارتفاع ${MAXH} مكعبات.`);
      remember();
      (build[key(h.x, h.z)] = build[key(h.x, h.z)] || []).push({ id: ++uid, c: color });
      snd('place'); changed(); ghost(null);
      if ((inventory()[color] || 0) <= 0) { color = null; opts.onColor && opts.onColor(null); }
    } else if (tool === 'remove') {
      if (!h || !h.cube) return;
      remember(); removeCube(h.cube.id); snd('remove'); changed();
    } else if (tool === 'move') {
      if (!held) {
        if (!h || !h.cube) return hint('اختاري المكعب الذي تريدين تحريكه.');
        held = h.cube; snd('pick'); syncBuild(); hint('اختاري المكان الجديد للمكعب.');
        return;
      }
      if (h && h.cube && h.cube.id === held.id) { held = null; syncBuild(); return; }
      let tx = h ? h.x : null, tz = h ? h.z : null;
      if (h && h.cube && !h.side) { tx = h.cube.x; tz = h.cube.z; }
      if (tx === null || !inGrid(tx, tz)) return;
      const same = tx === held.x && tz === held.z;
      if (!same && height(tx, tz) >= MAXH) return hint(`أقصى ارتفاع ${MAXH} مكعبات.`);
      if (same) { held = null; syncBuild(); return; }
      remember();
      const cb = removeCube(held.id);
      (build[key(tx, tz)] = build[key(tx, tz)] || []).push(cb);
      held = null; snd('place'); changed();
    }
  }
  function removeCube(id) {
    for (const k in build) { const i = build[k].findIndex(c => c.id === id); if (i >= 0) return build[k].splice(i, 1)[0]; }
  }
  let ghostMesh = null;
  function ghost(p) {
    const v = views[1]; if (!v) return;
    if (!ghostMesh) { ghostMesh = new T.Mesh(cubeGeo, new T.MeshStandardMaterial({ transparent: true, opacity: .42, depthWrite: false })); v.group.add(ghostMesh); }
    if (ghostMesh.parent !== v.group) v.group.add(ghostMesh);
    ghostMesh.visible = !!p;
    if (p) { ghostMesh.position.copy(posOf(p.x, p.z, p.y)); ghostMesh.material.color.copy(lin(COLORS[p.c]?.hex || '#ffffff')); }
  }
  function hover(v, e) {
    const h = pick(v, e);
    if (!h || !inGrid(h.x, h.z)) return ghost(null);
    if (tool === 'add' && color && (inventory()[color] || 0) > 0 && height(h.x, h.z) < MAXH) return ghost({ x: h.x, z: h.z, y: height(h.x, h.z), c: color });
    if (tool === 'move' && held) {
      let tx = h.x, tz = h.z; if (h.cube && !h.side) { tx = h.cube.x; tz = h.cube.z; }
      if (inGrid(tx, tz) && !(tx === held.x && tz === held.z) && height(tx, tz) < MAXH) {
        const c = build[key(held.x, held.z)].find(c => c.id === held.id)?.c; return ghost({ x: tx, z: tz, y: height(tx, tz), c });
      }
    }
    ghost(null);
  }
  const hint = t => opts.onHint && opts.onHint(t);
  const snd = n => opts.onSound && opts.onSound(n);

  /* ---------- الحلقة والحركات ---------- */
  function tween(ms, fn, curve = ease) { return new Promise(res => tweens.push({ s: performance.now(), ms, fn, res, curve })); }
  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    tweens = tweens.filter(t => { const p = Math.min(1, (now - t.s) / t.ms); t.fn(t.curve(p), p); if (p >= 1) { t.res(); return false; } return true; });
    fx = fx.filter(f => f(now));
    views.forEach((v, i) => { if (v.marker) v.marker.rotation.y = now / 900 + i; v.renderer.render(v.scene, v.camera); });
  }
  function burst(v, n = 240) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - .5) * N, .6 + Math.random() * .8, (Math.random() - .5) * N], i * 3);
      const a = Math.random() * 6.283, u = Math.random() * 1.3 + .3; vel.push([Math.cos(a) * u, Math.random() * 3 + 1.6, Math.sin(a) * u]);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const m = new T.PointsMaterial({ color: '#f7c948', size: .14, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    const pts = new T.Points(g, m); v.scene.add(pts);
    const s0 = performance.now(); let last = s0;
    fx.push(now => {
      const dt = (now - last) / 1000; last = now; const age = (now - s0) / 1000, p = g.attributes.position;
      for (let i = 0; i < n; i++) { vel[i][1] -= 3.4 * dt; p.setXYZ(i, p.getX(i) + vel[i][0] * dt, p.getY(i) + vel[i][1] * dt, p.getZ(i) + vel[i][2] * dt); }
      p.needsUpdate = true; m.opacity = Math.max(0, 1 - age / 2.4);
      if (age > 2.4) { v.scene.remove(pts); g.dispose(); m.dispose(); return false; } return true;
    });
  }

  /* ---------- الواجهة البرمجية ---------- */
  function mount(modelEl, buildEl, o = {}) {
    if (!T) return false;
    opts = o; initShared();
    if (!views.length) views = [makeView(modelEl, false), makeView(buildEl, true)];
    else { views[0].host.appendChild(views[0].renderer.domElement); views[1].host.appendChild(views[1].renderer.domElement); }
    views.forEach(v => { v.ro.observe(v.host); resizeView(v); });
    if (!raf) loop();
    return true;
  }
  function load(lv, saved) {
    level = lv; N = lv.grid || 3; MAXH = lv.maxHeight || 3; model = fromModel(lv.model);
    build = {}; history = []; held = null; color = null; tool = 'add'; ghostMesh = null;
    Object.entries(saved || {}).forEach(([k, col]) => build[k] = col.map(c => ({ id: ++uid, c })));
    views.forEach(v => { buildPlate(v); v.az = az; v.el = el; placeCam(v); });
    syncModel(views[0]);
    syncBuild();
    // تظهر المكعبات المحفوظة في مكانها مباشرة
    tweens = tweens.filter(t => { t.fn(1, 1); t.res(); return false; });
  }
  function check() {
    const d = draft(), keys = new Set([...Object.keys(d), ...Object.keys(model)]);
    const ok = [...keys].every(k => JSON.stringify(d[k] || []) === JSON.stringify(model[k] || []));
    return { ok, placed: Object.values(d).reduce((a, c) => a + c.length, 0), total: level.model.length };
  }
  async function celebrate() {
    const v = views[1]; burst(v); burst(views[0], 120);
    const list = [...v.cubes.values()];
    list.forEach((o, i) => { const y0 = o.position.y; setTimeout(() => tween(520, (e, p) => { o.position.y = y0 + Math.sin(p * Math.PI) * .35; o.material.emissive.set(lin('#b8862b')); o.material.emissiveIntensity = Math.sin(p * Math.PI) * .8; }), i * 70); });
    const a0 = v.az ?? az; await tween(1600, e => setAngles(v, a0 + e * Math.PI * .5, el));
  }
  function shake() {
    const p = views[1].plate; return tween(480, (e, t) => { p.position.x = Math.sin(t * Math.PI * 6) * .09 * (1 - t); });
  }
  function unmount() { if (raf) cancelAnimationFrame(raf); raf = 0; views.forEach(v => v.ro.unobserve(v.host)); }

  window.CubeGame = {
    COLORS, mount, load, check, previewAt, dropAt, celebrate, shake, unmount, validate, inventory, needed,
    available: () => !!T,
    setTool(t) { tool = t; held = null; ghost(null); syncBuild(); },
    setColor(c) { color = c; if (tool !== 'add') { tool = 'add'; held = null; syncBuild(); } },
    getTool: () => tool,
    undo() { if (!history.length) return false; const d = history.pop(); build = {}; Object.entries(d).forEach(([k, col]) => build[k] = col.map(c => ({ id: ++uid, c }))); held = null; changed(); return true; },
    clear() { if (!Object.values(build).some(c => c.length)) return; remember(); build = {}; held = null; changed(); },
    resetView() { az = -Math.PI / 4 + .35; el = .98; views.forEach(v => { const a0 = v.az, e0 = v.el; tween(500, e => { v.az = a0 + (az - a0) * e; v.el = e0 + (el - e0) * e; placeCam(v); }); }); },
    setLinked(b) { linked = b; if (b) views.forEach(v => { v.az = az; v.el = el; placeCam(v); }); },
    isLinked: () => linked,
    // تدوير اللوحتين معًا ربع دورة بزر (اختياري، لا حاجة له للبناء)
    rotate(dir) {
      const a0 = az, e0 = el, a1 = a0 + (dir || 1) * Math.PI / 2;
      tween(420, k => { az = a0 + (a1 - a0) * k; el = e0; views.forEach(w => { w.az = az; w.el = el; placeCam(w); }); });
    }
  };
})();
