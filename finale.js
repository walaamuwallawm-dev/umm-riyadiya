/* =========================================================
   مشهد «أنتِ نور الطريق» — Three.js
   طفل يسير بثقة على طريق ذهبي أضاءته أمه، مع غبار ذهبي وموسيقى هادئة قصيرة
   LightFinale.play(host, { muted }) → Promise تنتهي بعد المشهد أو عند «متابعة»
   ========================================================= */
(function () {
  const T = window.THREE;
  const lin = c => new T.Color(c).convertSRGBToLinear();
  const DUR = 7600;

  /* ---------- موسيقى هادئة قصيرة (Web Audio) ---------- */
  function music(muted) {
    if (muted) return () => {};
    let ac;
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return () => {}; }
    const out = ac.createGain(); out.gain.value = .0001; out.connect(ac.destination);
    out.gain.exponentialRampToValueAtTime(.5, ac.currentTime + 1.2);
    const delay = ac.createDelay(); delay.delayTime.value = .32; const fb = ac.createGain(); fb.gain.value = .32;
    delay.connect(fb).connect(delay); delay.connect(out);
    const note = (f, t, d, v = .07, type = 'sine') => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .08); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g); g.connect(out); g.connect(delay); o.start(t); o.stop(t + d + .1);
    };
    const t0 = ac.currentTime + .1;
    // تقدّم هادئ: C – Am – F – G – C
    const chords = [[261.6, 329.6, 392], [220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.7], [261.6, 329.6, 392, 523.3]];
    chords.forEach((ch, i) => {
      const t = t0 + i * 1.45;
      ch.forEach(f => note(f / 2, t, 2.6, .035, 'triangle'));
      ch.forEach((f, k) => note(f * 2, t + k * .22, 1.4, .05));
    });
    note(1046.5, t0 + 5.9, 2.4, .045);
    return () => { try { out.gain.cancelScheduledValues(ac.currentTime); out.gain.setTargetAtTime(.0001, ac.currentTime, .25); setTimeout(() => ac.close(), 900); } catch (e) {} };
  }

  /* ---------- الشخصيات ---------- */
  const M = (c, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: .6 }, o));
  function child() {
    const g = new T.Group(), body = new T.Group(); g.add(body);
    const shirt = M('#f6f2fb'), pants = M('#3b2a6e'), skin = M('#e6bf9c'), hair = M('#3a2416');
    const torso = new T.Mesh(new T.CylinderGeometry(.17, .2, .42, 20), shirt); torso.position.y = .78; body.add(torso);
    const head = new T.Mesh(new T.SphereGeometry(.15, 24, 18), skin); head.position.y = 1.12; body.add(head);
    const cap = new T.Mesh(new T.SphereGeometry(.155, 24, 18, 0, Math.PI * 2, 0, Math.PI / 2), hair); cap.position.y = 1.14; cap.rotation.x = -.25; body.add(cap);
    const bag = new T.Mesh(new T.BoxGeometry(.26, .3, .12), M('#d6b061', { metalness: .4, roughness: .4 })); bag.position.set(0, .82, -.2); body.add(bag);
    const limb = (mat, len, r) => { const p = new T.Group(), m = new T.Mesh(new T.CylinderGeometry(r, r * .9, len, 12), mat); m.position.y = -len / 2; p.add(m); return p; };
    const legL = limb(pants, .5, .07), legR = limb(pants, .5, .07); legL.position.set(-.08, .56, 0); legR.position.set(.08, .56, 0); body.add(legL, legR);
    const armL = limb(shirt, .38, .05), armR = limb(shirt, .38, .05); armL.position.set(-.21, .96, 0); armR.position.set(.21, .96, 0); body.add(armL, armR);
    g.userData = { legL, legR, armL, armR, body };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }
  function mother() {
    const g = new T.Group();
    const robe = new T.Mesh(new T.LatheGeometry([[0, 0], [.32, 0], [.3, .1], [.24, .6], [.19, 1.05], [.2, 1.15], [0, 1.2]].map(p => new T.Vector2(p[0], p[1])), 32), M('#4b2787'));
    g.add(robe);
    const scarf = new T.Mesh(new T.SphereGeometry(.17, 24, 18), M('#f5f0fb')); scarf.scale.set(1, 1.1, 1); scarf.position.y = 1.36; g.add(scarf);
    const drape = new T.Mesh(new T.ConeGeometry(.25, .32, 28, 1, true), M('#f5f0fb')); drape.position.y = 1.18; g.add(drape);
    const face = new T.Mesh(new T.SphereGeometry(.115, 20, 16), M('#e6bf9c')); face.scale.set(.95, 1.08, .62); face.position.set(0, 1.35, .09); g.add(face);
    const belt = new T.Mesh(new T.TorusGeometry(.215, .02, 8, 40), M('#d6b061', { metalness: .8, roughness: .3 })); belt.rotation.x = Math.PI / 2; belt.position.y = .78; g.add(belt);
    // الفانوس المضيء
    const arm = new T.Mesh(new T.CylinderGeometry(.045, .05, .42, 12), M('#4b2787')); arm.position.set(.26, 1.0, .1); arm.rotation.z = -.9; g.add(arm);
    const lamp = new T.Mesh(new T.OctahedronGeometry(.11, 0), new T.MeshStandardMaterial({ color: lin('#ffd978'), emissive: lin('#ffb73a'), emissiveIntensity: 2.2 }));
    lamp.position.set(.48, 1.08, .14); lamp.scale.y = 1.3; g.add(lamp);
    const light = new T.PointLight(lin('#ffcf6e'), 2.4, 6, 1.6); light.position.copy(lamp.position); g.add(light);
    g.userData = { lamp, light };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  /* ---------- المشهد ---------- */
  function play(host, opts = {}) {
    if (!T) return Promise.resolve();
    return new Promise(resolve => {
      const r = new T.WebGLRenderer({ antialias: true });
      r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.1;
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
      host.appendChild(r.domElement);
      const scene = new T.Scene();
      scene.background = lin('#1a0a33'); scene.fog = new T.FogExp2(lin('#2a1150'), .045);
      const cam = new T.PerspectiveCamera(42, 1, .1, 200);
      scene.add(new T.HemisphereLight(lin('#b9a0ea'), lin('#1a0a33'), .55));
      const moon = new T.DirectionalLight(lin('#cdb8ff'), .5); moon.position.set(-6, 10, 4); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); scene.add(moon);

      // الأرض البنفسجية
      const ground = new T.Mesh(new T.PlaneGeometry(80, 120), M('#2b1450', { roughness: .95 }));
      ground.rotation.x = -Math.PI / 2; ground.position.z = -40; ground.receiveShadow = true; scene.add(ground);
      // الطريق الذهبي: بلاطات تضيء الواحدة تلو الأخرى أمام الطفل
      const curve = z => Math.sin(z * .09) * 1.6;
      const tiles = [];
      for (let i = 0; i < 46; i++) {
        const z = -i * 1.05, m = new T.MeshStandardMaterial({ color: lin('#d9a53c'), emissive: lin('#ffae2e'), emissiveIntensity: 0, metalness: .55, roughness: .3 });
        const t = new T.Mesh(new T.BoxGeometry(1.5, .08, .95), m); t.position.set(curve(z), .04, z); t.rotation.y = Math.cos(z * .09) * .14; t.receiveShadow = true;
        scene.add(t); tiles.push(t);
      }
      // أفق مضيء
      const sun = new T.Mesh(new T.SphereGeometry(5, 32, 24), new T.MeshBasicMaterial({ color: lin('#ffd978'), fog: false }));
      sun.position.set(curve(-60), 1.5, -75); scene.add(sun);
      // هالة ناعمة حول الشمس (تدرّج شعاعي بلا حواف)
      const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,220,130,.9)'); g.addColorStop(.35, 'rgba(255,190,90,.35)'); g.addColorStop(1, 'rgba(255,170,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
      halo.scale.set(34, 34, 1); halo.position.copy(sun.position); scene.add(halo);
      // توهّج ذهبي ناعم حول فانوس الأم
      const lampGlow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending })); lampGlow.scale.set(1.6, 1.6, 1);
      // نجوم وغبار ذهبي
      const pts = (n, spread, y0, y1, color, size) => {
        const p = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * spread; p[i * 3 + 1] = y0 + Math.random() * (y1 - y0); p[i * 3 + 2] = -Math.random() * 60 + 6; }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
        const o = new T.Points(g, new T.PointsMaterial({ color, size, transparent: true, opacity: .9, depthWrite: false, blending: T.AdditiveBlending, fog: false })); scene.add(o); return o;
      };
      const stars = pts(500, 90, 8, 30, '#ffffff', .12);
      const dust = pts(420, 10, .15, 3.5, '#ffd978', .11);

      // الأم عند بداية الطريق، ترفع فانوسها وتنظر إلى ابنها وهو يمضي
      const mom = mother(); mom.position.set(curve(0) + 1.05, 0, .55); mom.rotation.y = Math.PI - .35; scene.add(mom);
      mom.updateMatrixWorld(true);
      lampGlow.position.copy(mom.localToWorld(mom.userData.lamp.position.clone())); scene.add(lampGlow);
      const kid = child(); kid.position.set(curve(0), .08, 0); kid.rotation.y = Math.PI; scene.add(kid);
      const kidLight = new T.PointLight(lin('#ffd978'), 1.2, 5, 1.8); scene.add(kidLight);

      const resize = () => { const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; r.setSize(w, h, false); r.domElement.style.width = '100%'; r.domElement.style.height = '100%'; cam.aspect = w / h; cam.updateProjectionMatrix(); };
      resize(); addEventListener('resize', resize);
      const stopMusic = music(opts.muted);
      const s0 = performance.now(); let raf = 0, done = false;
      const ease = p => p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const finish = () => {
        if (done) return; done = true; cancelAnimationFrame(raf); stopMusic(); removeEventListener('resize', resize);
        host.classList.add('out');
        setTimeout(() => { r.dispose(); r.domElement.remove(); host.classList.remove('out'); resolve(); }, 650);
      };
      opts.onSkip && opts.onSkip(finish);
      (function loop() {
        raf = requestAnimationFrame(loop);
        const t = performance.now() - s0, p = Math.min(1, t / DUR), sec = t / 1000;
        // الطفل يمشي بثقة نحو الأفق
        const z = -ease(Math.max(0, (p - .08) / .92)) * 22;
        kid.position.set(curve(z), .08 + Math.abs(Math.sin(sec * 6.5)) * .04, z);
        kid.rotation.y = Math.PI + Math.cos(z * .09) * .15;
        const sw = Math.sin(sec * 6.5) * .6 * (p > .08 ? 1 : 0), u = kid.userData;
        u.legL.rotation.x = sw; u.legR.rotation.x = -sw; u.armL.rotation.x = -sw * .8; u.armR.rotation.x = sw * .8;
        kidLight.position.set(kid.position.x, 1.4, kid.position.z + .6);
        // الطريق يتوهّج أمامه وخلفه بنور أمه
        tiles.forEach((tl, i) => {
          const ahead = (-tl.position.z) - (-z) ;
          const lit = Math.max(0, Math.min(1, (p * 60 - i * .9) / 6));
          tl.material.emissiveIntensity = .2 + lit * (1.05 + .3 * Math.sin(sec * 3 + i * .5)) * (ahead < 14 ? 1 : .65);
        });
        mom.userData.light.intensity = 2.2 + Math.sin(sec * 4) * .3;
        mom.userData.lamp.rotation.y = sec * 1.5;
        dust.rotation.y = sec * .05; dust.position.y = Math.sin(sec) * .1; stars.rotation.y = sec * .004;
        const hs = 34 * (1 + Math.sin(sec * 1.4) * .05); halo.scale.set(hs, hs, 1);
        lampGlow.scale.setScalar(1.5 + Math.sin(sec * 4) * .15);
        // الكاميرا تبدأ قرب الأم ثم تتبع الطفل بهدوء
        const cz = 4.2 + z * .82, cx = curve(cz) + 2.2 - p * 1.4;
        cam.position.set(cx, 1.8 + p * 1.4, cz);
        cam.lookAt(kid.position.x * .8, 1 + p * .4, z - 6);
        r.render(scene, cam);
        if (t > DUR + 500) finish();
      })();
    });
  }
  window.LightFinale = { play, available: () => !!T };
})();
