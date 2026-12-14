/* =========================================================
   المشهد ثلاثي الأبعاد لتحدي «شفرة الإبداع» — Three.js
   يبني الجزيرة والمسار والشخصية، وينفّذ خطوات المحرك حركيًا.
   ========================================================= */
(function () {
  const T = window.THREE;
  const VEC = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const yawOf = d => Math.PI - d * Math.PI / 2;
  const ease = p => p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  let renderer, scene, camera, world, hero, parts, gems = {}, waters = [], fx = [], tweens = [], dust;
  let host, raf = 0, ro, map, cx = 0, cz = 0, heroYaw = 0, viewSize = 6, zoom = 1, t0 = performance.now();

  const M = {};
  function mats() {
    const S = (c, o = {}) => { if (o.emissive) o.emissive = lin(o.emissive); return new T.MeshStandardMaterial(Object.assign({ roughness: .75, metalness: 0 }, o, { color: lin(c) })); };
    Object.assign(M, {
      grassA: S('#86b86e'), grassB: S('#79ad62'), side: S('#6f4f3c', { roughness: .95 }), sideDark: S('#4a3328', { roughness: 1 }),
      gold: S('#d1a94e', { metalness: .85, roughness: .28 }), goldSoft: S('#e6c77a', { metalness: .6, roughness: .35 }),
      stone: S('#f4ecdc', { roughness: .55 }), stoneEdge: S('#e3d6bd', { roughness: .6 }),
      water: S('#4fa2c4', { roughness: .12, metalness: .15, transparent: true, opacity: .88 }),
      wood: S('#9b6a43', { roughness: .8 }), woodDark: S('#7a5133', { roughness: .85 }),
      trunk: S('#7b5236', { roughness: .9 }), leafA: S('#4f8f4a', { flatShading: true }), leafB: S('#69a957', { flatShading: true }), leafC: S('#3f7a45', { flatShading: true }),
      rock: S('#b4adbf', { flatShading: true, roughness: .9 }), rockB: S('#9890a5', { flatShading: true, roughness: .9 }),
      gem: S('#9d63f0', { emissive: '#5b25b5', emissiveIntensity: .55, metalness: .35, roughness: .08, flatShading: true }),
      startPad: S('#5a2ea6', { emissive: '#3d1a7c', emissiveIntensity: .35, roughness: .4 }),
      robe: S('#4b2787', { roughness: .62 }), robeLight: S('#6a3dbd', { roughness: .6 }),
      scarf: S('#f5f0fb', { roughness: .7 }), skin: S('#e6bf9c', { roughness: .65 }), eye: S('#2a1648', { roughness: .4 })
    });
  }
  // الألوان تُكتب sRGB وتُحوَّل لخطية لتظهر بدرجتها الحقيقية مع مخرج sRGB
  function lin(c) { return new T.Color(c).convertSRGBToLinear(); }
  const mesh = (g, m, shadow = true) => { const o = new T.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; return o; };

  /* ---------- التهيئة ---------- */
  function mount(el) {
    host = el;
    if (!T) return false;
    if (!renderer) {
      mats();
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      renderer.outputEncoding = T.sRGBEncoding;
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      scene = new T.Scene();
      camera = new T.OrthographicCamera(-5, 5, 5, -5, .1, 100);
      scene.add(new T.HemisphereLight(lin('#f1e8ff'), lin('#6b5440'), .6));
      const sun = new T.DirectionalLight(lin('#fff0d4'), 1.6);
      sun.position.set(-6, 11, 7);
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
      sun.shadow.bias = -.0004; sun.shadow.radius = 4;
      scene.add(sun);
      const rim = new T.DirectionalLight(lin('#c9a8ff'), .4); rim.position.set(8, 4, -6); scene.add(rim);
      scene.add(makeDust());
      ro = new ResizeObserver(resize);
    }
    el.appendChild(renderer.domElement);
    ro.observe(el);
    resize();
    if (!raf) loop();
    return true;
  }
  function resize() {
    if (!host || !renderer) return;
    const w = host.clientWidth || 1, h = host.clientHeight || 1, a = w / h;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%';
    const v = viewSize / zoom * (a < 1 ? 1 / a * .95 : 1);
    Object.assign(camera, { left: -v * a / 2, right: v * a / 2, top: v / 2, bottom: -v / 2 });
    camera.updateProjectionMatrix();
  }
  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now(), t = (now - t0) / 1000;
    tweens = tweens.filter(tw => { const p = Math.min(1, (now - tw.s) / tw.ms); tw.fn(tw.lin ? p : ease(p), p); if (p >= 1) { tw.res(); return false; } return true; });
    Object.values(gems).forEach((g, i) => { if (g.userData.idle) { g.rotation.y = t * 1.2 + i; g.position.y = g.userData.y + Math.sin(t * 2 + i) * .05; } });
    waters.forEach((w, i) => { w.position.y = w.userData.y + Math.sin(t * 1.6 + i * .7) * .012; });
    if (dust) { const p = dust.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + .004; if (y > 4) y = -.5; p.setY(i, y); } p.needsUpdate = true; dust.rotation.y = t * .03; }
    fx = fx.filter(f => f(now));
    if (hero && !hero.userData.busy) { parts.body.position.y = Math.sin(t * 2.2) * .008; }
    renderer.render(scene, camera);
  }
  const tween = (ms, fn, lin) => new Promise(res => tweens.push({ s: performance.now(), ms, fn, res, lin }));

  /* ---------- الغبار الذهبي الطافي ---------- */
  function makeDust() {
    const n = 140, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - .5) * 14; pos[i * 3 + 1] = Math.random() * 4.5 - .5; pos[i * 3 + 2] = (Math.random() - .5) * 14; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    dust = new T.Points(g, new T.PointsMaterial({ color: '#f6e3a8', size: .045, transparent: true, opacity: .75, depthWrite: false }));
    return dust;
  }

  /* ---------- بناء المرحلة ---------- */
  function load(level) {
    if (!renderer) return;
    if (world) scene.remove(world);
    world = new T.Group(); scene.add(world);
    gems = {}; waters = [];
    map = window.CodeEngine.parse(level);
    cx = (map.w - 1) / 2; cz = (map.h - 1) / 2;
    const P = (x, z) => [x - cx, z - cz];
    let rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;

    // قاعدة الجزيرة الطافية
    const base = mesh(new T.BoxGeometry(map.w + .5, .42, map.h + .5), M.side); base.position.y = -.51; world.add(base);
    const trim = mesh(new T.BoxGeometry(map.w + .62, .06, map.h + .62), M.gold); trim.position.y = -.3; world.add(trim);
    // قاعدة صخرية مقلوبة تحت الجزيرة الطافية
    const rg = new T.CylinderGeometry(Math.SQRT1_2, .12, 1, 4, 1); rg.rotateY(Math.PI / 4);
    const root = mesh(rg, M.sideDark); root.scale.set(map.w + .2, 1.9, map.h + .2); root.position.y = -1.67; world.add(root);

    const tile = new T.BoxGeometry(.98, .3, .98), cap = new T.BoxGeometry(.84, .05, .84), wGeo = new T.BoxGeometry(1, .16, 1);
    map.rows.forEach((row, z) => [...row].forEach((c, x) => {
      if (c === ' ') return;
      const [px, pz] = P(x, z);
      if (c === '~' || c === 'B') {
        const w = mesh(wGeo, M.water, false); w.position.set(px, -.2, pz); w.userData.y = -.2; world.add(w); waters.push(w);
        if (c === 'B') world.add(bridge(px, pz, x, z));
        return;
      }
      if ('S.G'.includes(c)) {
        const t = mesh(tile, M.gold); t.position.set(px, -.15, pz); world.add(t);
        const s = mesh(cap, M.stone); s.position.set(px, .02, pz); world.add(s);
        if (c === 'S') {
          const pad = mesh(new T.CylinderGeometry(.34, .34, .03, 40), M.startPad); pad.position.set(px, .055, pz); world.add(pad);
          const ring = mesh(new T.TorusGeometry(.36, .018, 8, 48), M.gold); ring.rotation.x = Math.PI / 2; ring.position.set(px, .07, pz); world.add(ring);
        }
        if (c === 'G') world.add(gemAt(px, pz, x, z));
        return;
      }
      const t = mesh(tile, (x + z) % 2 ? M.grassA : M.grassB); t.position.set(px, -.15, pz); world.add(t);
      if (c === 'T') world.add(tree(px, pz, R));
      if (c === 'F') world.add(flowers(px, pz, R));
      if (c === 'R') world.add(rocks(px, pz, R));
    }));
    viewSize = Math.max(map.w, map.h) * 1.18 + 1.2; zoom = 1;
    camera.position.set(9, 9.6, 9); camera.lookAt(0, -.3, 0);
    resize();
    placeHero(map.start.x, map.start.z, window.CodeEngine.DIRS[level.startDir || 'E']);
  }

  function bridge(px, pz, x, z) {
    const g = new T.Group(), alongX = '.SGB'.includes(map.at(x - 1, z)) || '.SGB'.includes(map.at(x + 1, z));
    for (let i = 0; i < 5; i++) {
      const p = mesh(new T.BoxGeometry(.17, .06, .86), i % 2 ? M.wood : M.woodDark);
      p.position.set(-.4 + i * .2, .02, 0); g.add(p);
    }
    [-.45, .45].forEach(s => {
      const rail = mesh(new T.BoxGeometry(1.02, .035, .035), M.gold); rail.position.set(0, .24, s); g.add(rail);
      [-.46, .46].forEach(e => { const post = mesh(new T.CylinderGeometry(.03, .035, .28, 10), M.gold); post.position.set(e, .12, s); g.add(post); });
    });
    // الألواح ممتدة على z ومصفوفة على x: صالحة للعبور على x، وتُدار 90° للعبور على z
    g.position.set(px, 0, pz);
    g.rotation.y = alongX ? 0 : Math.PI / 2;
    return g;
  }

  function gemAt(px, pz, x, z) {
    const g = new T.Group(); g.position.set(px, 0, pz);
    const ped = mesh(new T.CylinderGeometry(.2, .26, .08, 32), M.gold); ped.position.y = .08; g.add(ped);
    const ring = mesh(new T.TorusGeometry(.3, .015, 8, 48), M.goldSoft); ring.rotation.x = Math.PI / 2; ring.position.y = .06; g.add(ring);
    const gem = mesh(new T.OctahedronGeometry(.19, 0), M.gem); gem.scale.set(1, 1.35, 1); gem.position.y = .52; gem.userData = { y: .52, idle: true };
    const light = new T.PointLight('#b78cff', .9, 2.2); light.position.y = .5; g.add(light); gem.userData.light = light;
    g.add(gem); gems[x + ',' + z] = gem;
    return g;
  }
  function tree(px, pz, R) {
    const g = new T.Group(), s = .85 + R() * .35;
    const trunk = mesh(new T.CylinderGeometry(.05, .08, .42, 8), M.trunk); trunk.position.y = .21; g.add(trunk);
    const l1 = mesh(new T.IcosahedronGeometry(.3, 0), R() > .5 ? M.leafA : M.leafB); l1.position.y = .55; g.add(l1);
    const l2 = mesh(new T.IcosahedronGeometry(.22, 0), M.leafC); l2.position.set(.08, .78, -.04); g.add(l2);
    const l3 = mesh(new T.IcosahedronGeometry(.14, 0), M.leafB); l3.position.set(-.06, .94, .05); g.add(l3);
    g.scale.setScalar(s); g.rotation.y = R() * 6; g.position.set(px + (R() - .5) * .15, 0, pz + (R() - .5) * .15);
    return g;
  }
  function flowers(px, pz, R) {
    const g = new T.Group(), cols = ['#f3c7df', '#ffffff', '#b997ef', '#f6e3a8', '#e98fb4'];
    for (let i = 0; i < 6; i++) {
      const fx = (R() - .5) * .62, fz = (R() - .5) * .62, h = .08 + R() * .1;
      const st = mesh(new T.CylinderGeometry(.008, .008, h, 4), M.leafA, false); st.position.set(fx, h / 2, fz); g.add(st);
      const m = new T.MeshStandardMaterial({ color: lin(cols[Math.floor(R() * cols.length)]), roughness: .5 });
      const b = mesh(new T.IcosahedronGeometry(.045, 0), m); b.position.set(fx, h + .03, fz); g.add(b);
    }
    g.position.set(px, 0, pz); return g;
  }
  function rocks(px, pz, R) {
    const g = new T.Group();
    const a = mesh(new T.DodecahedronGeometry(.24, 0), M.rock); a.scale.set(1.1, .75, .9); a.position.y = .14; a.rotation.y = R() * 6; g.add(a);
    const b = mesh(new T.DodecahedronGeometry(.13, 0), M.rockB); b.position.set(.22, .08, .14); g.add(b);
    g.position.set(px + (R() - .5) * .1, 0, pz); return g;
  }

  /* ---------- الشخصية (مؤقتة — تُستبدل بمطابقة الصورة المرجعية) ---------- */
  function makeHero() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const robe = mesh(new T.LatheGeometry([[0, 0], [.21, 0], [.205, .04], [.17, .2], [.13, .38], [.12, .46], [.14, .5], [.0, .53]].map(p => new T.Vector2(p[0], p[1])), 32), M.robe);
    body.add(robe);
    const hem = mesh(new T.TorusGeometry(.205, .012, 8, 40), M.gold); hem.rotation.x = Math.PI / 2; hem.position.y = .025; body.add(hem);
    const belt = mesh(new T.TorusGeometry(.128, .016, 8, 40), M.gold); belt.rotation.x = Math.PI / 2; belt.position.y = .36; body.add(belt);
    const brooch = mesh(new T.OctahedronGeometry(.022, 0), M.gem); brooch.position.set(0, .36, .13); body.add(brooch);
    const chest = mesh(new T.SphereGeometry(.135, 24, 16), M.robeLight); chest.scale.set(1, .62, .82); chest.position.y = .5; body.add(chest);
    const drape = mesh(new T.ConeGeometry(.165, .2, 32, 1, true), M.scarf); drape.position.y = .58; body.add(drape);
    const head = new T.Group(); head.position.y = .67; body.add(head);
    const scarf = mesh(new T.SphereGeometry(.118, 32, 24), M.scarf); scarf.scale.set(1, 1.08, 1); head.add(scarf);
    const face = mesh(new T.SphereGeometry(.082, 28, 20), M.skin); face.scale.set(.95, 1.08, .62); face.position.set(0, -.005, .062); head.add(face);
    [-1, 1].forEach(s => { const e = mesh(new T.SphereGeometry(.0105, 10, 8), M.eye, false); e.position.set(s * .028, .008, .113); head.add(e); });
    const band = mesh(new T.TorusGeometry(.105, .008, 6, 40, Math.PI), M.gold, false); band.position.set(0, .01, .03); band.rotation.set(-.25, 0, 0); head.add(band);
    const arms = [-1, 1].map(s => {
      const pv = new T.Group(); pv.position.set(s * .145, .53, 0);
      const a = mesh(new T.CylinderGeometry(.032, .042, .25, 12), M.robe); a.position.y = -.125; pv.add(a);
      const cuff = mesh(new T.TorusGeometry(.04, .007, 6, 20), M.gold, false); cuff.rotation.x = Math.PI / 2; cuff.position.y = -.245; pv.add(cuff);
      const hand = mesh(new T.SphereGeometry(.03, 14, 10), M.skin); hand.position.y = -.27; pv.add(hand);
      pv.rotation.z = s * .08; body.add(pv); return pv;
    });
    const shadow = new T.Mesh(new T.CircleGeometry(.22, 32), new T.MeshBasicMaterial({ color: '#1a0b33', transparent: true, opacity: .22, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .006; g.add(shadow);
    g.scale.setScalar(1.4);
    parts = { body, head, armL: arms[0], armR: arms[1] };
    return g;
  }
  function placeHero(x, z, d) {
    if (!hero) hero = makeHero();
    world.add(hero);
    hero.position.set(x - cx, .045, z - cz);
    heroYaw = yawOf(d); hero.rotation.y = heroYaw;
    resetPose();
  }
  function resetPose() { parts.body.rotation.set(0, 0, 0); parts.armL.rotation.set(0, 0, -.08); parts.armR.rotation.set(0, 0, .08); parts.head.rotation.set(0, 0, 0); parts.body.position.y = 0; }

  /* ---------- تنفيذ الخطوات ---------- */
  async function step(s, snd = {}) {
    hero.userData.busy = true;
    if (s.op === 'repeat') { await wait(260); }
    else if (s.op === 'move') {
      const fx = s.from.x - cx, fz = s.from.z - cz, tx = s.to.x - cx, tz = s.to.z - cz;
      const swing = p => { parts.armL.rotation.x = Math.sin(p * Math.PI * 2) * .55; parts.armR.rotation.x = -Math.sin(p * Math.PI * 2) * .55; parts.body.position.y = Math.abs(Math.sin(p * Math.PI * 2)) * .05; };
      snd.step && snd.step();
      if (!s.fail) {
        await tween(560, (e, p) => { hero.position.x = fx + (tx - fx) * e; hero.position.z = fz + (tz - fz) * e; swing(p); });
      } else {
        await tween(330, (e, p) => { hero.position.x = fx + (tx - fx) * e * .42; hero.position.z = fz + (tz - fz) * e * .42; swing(p * .5); });
        puff(fx + (tx - fx) * .55, fz + (tz - fz) * .55, s.fail === 'water' ? '#9fd3ec' : '#d9cbb0');
        snd.fail && snd.fail();
        await tween(420, e => { hero.position.x = fx + (tx - fx) * .42 * (1 - e); hero.position.z = fz + (tz - fz) * .42 * (1 - e); parts.body.rotation.z = Math.sin(e * Math.PI * 4) * .12 * (1 - e); });
        await tween(500, e => { parts.head.rotation.y = Math.sin(e * Math.PI * 3) * .35 * (1 - e); });
      }
      resetPose();
    } else if (s.op === 'left' || s.op === 'right') {
      const a = heroYaw, b = heroYaw + (s.op === 'left' ? 1 : -1) * Math.PI / 2;
      snd.turn && snd.turn();
      await tween(380, e => { hero.rotation.y = a + (b - a) * e; parts.body.position.y = Math.sin(e * Math.PI) * .025; });
      heroYaw = b;
    } else if (s.op === 'collect') {
      await tween(320, e => { parts.body.rotation.x = .32 * e; parts.armR.rotation.x = -1.35 * e; parts.armL.rotation.x = -.4 * e; });
      const gem = gems[s.at.x + ',' + s.at.z];
      if (s.got && gem) {
        snd.gem && snd.gem();
        gem.userData.idle = false;
        const from = gem.position.y;
        await tween(420, e => { gem.position.y = from - .12 * e; gem.scale.setScalar((1 - e * .85)); gem.scale.y = 1.35 * (1 - e * .85); gem.rotation.y += .25; gem.userData.light.intensity = .9 + 2 * e; });
        gem.visible = false; gem.userData.light.intensity = 0;
        burst(hero.position.x, .55, hero.position.z, 60, .7);
      } else { await wait(260); }
      await tween(300, e => { parts.body.rotation.x = .32 * (1 - e); parts.armR.rotation.x = -1.35 * (1 - e); parts.armL.rotation.x = -.4 * (1 - e); });
    }
    hero.userData.busy = false;
  }
  async function play(steps, onStep, snd) {
    for (const s of steps) { onStep && onStep(s); await step(s, snd); await wait(80); }
  }
  async function celebrate() {
    burst(hero.position.x, .4, hero.position.z, 220, 1.6);
    const z0 = zoom;
    tween(900, e => { zoom = z0 + .18 * e; resize(); });
    await tween(900, (e, p) => { hero.position.y = .045 + Math.sin(p * Math.PI) * .32; hero.rotation.y = heroYaw + p * Math.PI * 2; parts.armL.rotation.z = -.08 - 2.4 * Math.sin(p * Math.PI); parts.armR.rotation.z = .08 + 2.4 * Math.sin(p * Math.PI); });
    hero.rotation.y = heroYaw; resetPose();
    setTimeout(() => burst(hero.position.x, .9, hero.position.z, 120, 1.2), 150);
  }

  /* ---------- الجزيئات ---------- */
  function burst(x, y, z, n, power) {
    const pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([x, y, z], i * 3);
      const a = Math.random() * Math.PI * 2, u = Math.random() * .9 + .2;
      vel.push([Math.cos(a) * u * power * .9, (Math.random() * 1.4 + .8) * power, Math.sin(a) * u * power * .9]);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const m = new T.PointsMaterial({ color: '#ffd978', size: .085, transparent: true, opacity: 1, depthWrite: false, blending: T.AdditiveBlending });
    const pts = new T.Points(g, m); scene.add(pts);
    const s0 = performance.now(); let last = s0;
    fx.push(now => {
      const dt = (now - last) / 1000; last = now; const age = (now - s0) / 1000, p = g.attributes.position;
      for (let i = 0; i < n; i++) { vel[i][1] -= 3.2 * dt; p.setXYZ(i, p.getX(i) + vel[i][0] * dt, p.getY(i) + vel[i][1] * dt, p.getZ(i) + vel[i][2] * dt); }
      p.needsUpdate = true; m.opacity = Math.max(0, 1 - age / 1.8); m.size = .085 * (1 + Math.sin(age * 20) * .15);
      if (age > 1.8) { scene.remove(pts); g.dispose(); m.dispose(); return false; }
      return true;
    });
  }
  function puff(x, z, color) {
    const n = 40, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos.set([x, .1, z], i * 3); const a = Math.random() * 6.28; vel.push([Math.cos(a) * .6, Math.random() * 1.2 + .4, Math.sin(a) * .6]); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const m = new T.PointsMaterial({ color, size: .06, transparent: true, opacity: .9, depthWrite: false });
    const pts = new T.Points(g, m); scene.add(pts); const s0 = performance.now(); let last = s0;
    fx.push(now => { const dt = (now - last) / 1000; last = now; const age = (now - s0) / 1000, p = g.attributes.position;
      for (let i = 0; i < n; i++) { vel[i][1] -= 3 * dt; p.setXYZ(i, p.getX(i) + vel[i][0] * dt, Math.max(.02, p.getY(i) + vel[i][1] * dt), p.getZ(i) + vel[i][2] * dt); }
      p.needsUpdate = true; m.opacity = Math.max(0, .9 - age / .9); if (age > .9) { scene.remove(pts); g.dispose(); m.dispose(); return false; } return true; });
  }

  function unmount() { if (raf) cancelAnimationFrame(raf); raf = 0; if (ro && host) ro.unobserve(host); }

  window.Game3D = { mount, load, play, celebrate, unmount, available: () => !!T };
})();
