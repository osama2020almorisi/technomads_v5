// مشهد البطل ثلاثي الأبعاد: كتاب مفتوح تتقلّب صفحاته وحروف عربية تسبح كالحبر
import * as THREE from 'three';

const LINES = [
  'إن العاقل لا يعدل بالإخوان شيئاً',
  'فالإخوان هم الأعوان على الخير كله',
  'والمواسون عند ما ينوب من المكروه',
  'ومن أمثال ذلك مثل الحمامة المطوقة',
  'والجرذ والظبي والغراب، قال الملك',
  'وكيف كان ذلك؟ قال بيدبا: زعموا أنه',
  'كان بأرض سكاوندجين عند مدينة داهر',
  'مكان كثير الصيد ينتابه الصيادون',
  'وكان في ذلك المكان شجرة كثيرة الأغصان',
  'ملتفة الورق فيها وكر غراب، فبينما هو',
  'ذات يوم ساقط في وكره إذ بصر بصياد',
  'قبيح المنظر سيئ الخلق على عاتقه شبكة',
  'وفي يده عصا مقبلاً نحو الشجرة',
  'فذعر منه الغراب وقال: لقد ساق هذا',
  'الرجل إلى هذا المكان إما حيني وإما',
  'حين غيري، فلأثبتن مكاني حتى أنظر',
];
const LETTERS = 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي';

function pageTexture(seed, mirrored = false) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 732;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 512, 0);
  grd.addColorStop(0, '#efe5d1'); grd.addColorStop(0.5, '#f7f0e2'); grd.addColorStop(1, '#efe4cf');
  g.fillStyle = grd; g.fillRect(0, 0, 512, 732);
  // نسيج الورق
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,90,50,${Math.random() * 0.035})`; g.fillRect(Math.random() * 512, Math.random() * 732, 1.5, 1.5); }
  g.direction = 'rtl'; g.textAlign = 'right';
  g.fillStyle = '#9a5a35'; g.font = '700 30px Amiri, serif';
  g.fillText(seed % 2 ? 'باب الحمامة المطوقة' : 'كليلة ودمنة', 460, 86);
  g.fillStyle = 'rgba(154,90,53,.5)'; g.fillRect(300, 104, 160, 2);
  g.fillStyle = '#3b332a'; g.font = '22px Amiri, serif';
  for (let i = 0; i < 17; i++) {
    const line = LINES[(i + seed * 3) % LINES.length];
    g.fillText(line, 460, 150 + i * 32, 410);
  }
  g.fillStyle = 'rgba(60,50,40,.45)'; g.font = '16px Readex Pro, sans-serif'; g.textAlign = 'center';
  g.fillText(String(12 + seed), 256, 700);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (mirrored) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; }
  return t;
}

function letterTexture(ch) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e8b072'; g.font = '700 96px Amiri, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(232,176,114,.8)'; g.shadowBlur = 18;
  g.fillText(ch, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function edgeTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 128;
  const g = c.getContext('2d');
  for (let y = 0; y < 128; y++) { g.fillStyle = y % 2 ? '#e9dfca' : '#d8cbb0'; g.fillRect(0, y, 8, 1); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function initHero(container, { onClick } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (e) { return null; }
  const W = 1.45, H = 2.05, SEG = 28;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.2, 8.4);

  scene.add(new THREE.AmbientLight(0xfff1e0, 0.55));
  const key = new THREE.DirectionalLight(0xffd9a8, 2.1); key.position.set(-3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fb6ff, 0.6); rim.position.set(4, -1, -3); scene.add(rim);
  const glow = new THREE.PointLight(0xffb070, 2.2, 7); glow.position.set(0, 0.4, 2.2); scene.add(glow);

  const root = new THREE.Group(); scene.add(root);
  const book = new THREE.Group(); root.add(book);
  book.rotation.x = -0.62;

  // الأغلفة
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x5a2f22, roughness: 0.55, metalness: 0.1 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xd7a35f, roughness: 0.3, metalness: 0.85 });
  const coverGeo = new THREE.BoxGeometry(W + 0.08, H + 0.12, 0.05);
  const cl = new THREE.Mesh(coverGeo, coverMat); cl.position.set(-(W + 0.08) / 2, 0, -0.16); book.add(cl);
  const cr = new THREE.Mesh(coverGeo, coverMat); cr.position.set((W + 0.08) / 2, 0, -0.16); book.add(cr);
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, H + 0.12, 16, 1, false, Math.PI, Math.PI), coverMat);
  spine.rotation.z = 0; spine.position.set(0, 0, -0.17); spine.rotation.y = Math.PI / 2; book.add(spine);
  [-1, 1].forEach((s) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.02, H + 0.12, 0.055), goldMat);
    band.position.set(s * (W + 0.02), 0, -0.155); book.add(band);
  });

  // رزم الصفحات
  const edge = edgeTexture();
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.95 });
  const edgeMat = new THREE.MeshStandardMaterial({ map: edge, roughness: 1 });
  const stackGeo = new THREE.BoxGeometry(W - 0.02, H, 0.12);
  const mats = [edgeMat, edgeMat, edgeMat, edgeMat, paperMat, paperMat];
  const sl = new THREE.Mesh(stackGeo, mats); sl.position.set(-W / 2, 0, -0.08); book.add(sl);
  const sr = new THREE.Mesh(stackGeo, mats); sr.position.set(W / 2, 0, -0.08); book.add(sr);

  // الصفحات المنحنية
  const profile = (x) => 0.085 * Math.sqrt(Math.max(0, x) / W) - 0.02;
  function makePage(tFront, tBack) {
    const geo = new THREE.PlaneGeometry(W, H, SEG, 1);
    geo.translate(W / 2, 0, 0);
    const base = Float32Array.from(geo.attributes.position.array);
    const front = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tFront, roughness: 0.92, side: THREE.FrontSide }));
    const back = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tBack, roughness: 0.92, side: THREE.BackSide }));
    const g = new THREE.Group(); g.add(front, back);
    return { g, geo, base };
  }
  function bend(p, theta, curl = 0) {
    const pos = p.geo.attributes.position; const a = pos.array, b = p.base;
    for (let i = 0; i < a.length; i += 3) {
      const x = b[i], u = x / W;
      const ang = theta + curl * u * u * Math.sin(theta);
      const r = x;
      const z0 = profile(x);
      a[i] = Math.cos(ang) * r;
      a[i + 2] = Math.sin(ang) * r + z0;
    }
    pos.needsUpdate = true; p.geo.computeVertexNormals();
  }
  const rightPage = makePage(pageTexture(1), pageTexture(1, true)); book.add(rightPage.g); bend(rightPage, 0.02);
  const leftPage = makePage(pageTexture(2), pageTexture(2, true)); book.add(leftPage.g); bend(leftPage, Math.PI - 0.02);
  rightPage.g.position.z = leftPage.g.position.z = 0.0;

  const flips = [0, 1, 2].map((i) => {
    const p = makePage(pageTexture(4 + i), pageTexture(7 + i, true));
    p.g.position.z = 0.004 * (i + 1);
    book.add(p.g);
    return { ...p, phase: i * 0.33 };
  });

  // الظل الناعم
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const sg = sc.getContext('2d'); const rg = sg.createRadialGradient(128, 128, 10, 128, 128, 128);
  rg.addColorStop(0, 'rgba(0,0,0,.55)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); sg.fillStyle = rg; sg.fillRect(0, 0, 256, 256);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(W * 3.4, H * 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  shadow.position.z = -0.3; book.add(shadow);

  // الحروف السابحة
  const sprites = [];
  const letterGroup = new THREE.Group(); root.add(letterGroup);
  for (let i = 0; i < 46; i++) {
    const ch = LETTERS[i % LETTERS.length];
    const m = new THREE.SpriteMaterial({ map: letterTexture(ch), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m);
    const sc2 = 0.16 + Math.random() * 0.28; s.scale.set(sc2, sc2, 1);
    s.userData = { r: 1.2 + Math.random() * 3.2, a: Math.random() * Math.PI * 2, y: -2 + Math.random() * 4.5, sp: 0.08 + Math.random() * 0.16, rise: 0.08 + Math.random() * 0.16, o: 0.25 + Math.random() * 0.55 };
    letterGroup.add(s); sprites.push(s);
  }

  // التفاعل
  const target = { x: 0, y: 0 }; let burst = 0;
  const onMove = (e) => {
    const r = container.getBoundingClientRect();
    target.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    target.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  };
  container.addEventListener('pointermove', onMove);
  container.addEventListener('pointerleave', () => { target.x = 0; target.y = 0; });
  container.addEventListener('click', () => { burst = 1; onClick && onClick(); });

  let layoutX = 0, layoutScale = 1;
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const wide = w > 700;
    layoutX = wide ? -Math.min(2.2, camera.aspect * 1.05) : 0;
    layoutScale = wide ? 1 : Math.min(1, camera.aspect * 0.55 + 0.25);
    root.position.x = layoutX; root.scale.setScalar(layoutScale);
  }
  const ro = new ResizeObserver(resize); ro.observe(container); resize();

  let visible = true, running = true, raf = 0, last = performance.now(), t = 0;
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && running) loop(); }, { threshold: 0.01 });
  io.observe(container);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  function loop() {
    cancelAnimationFrame(raf);
    if (!visible || !running) return;
    raf = requestAnimationFrame(loop);
    const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
    t += dt * (reduce ? 0.2 : 1) * (1 + burst * 2.5); burst = Math.max(0, burst - dt * 0.6);

    root.rotation.y += ((target.x * 0.35 + Math.sin(t * 0.3) * 0.08) - root.rotation.y) * 0.05;
    root.rotation.x += ((target.y * 0.18) - root.rotation.x) * 0.05;
    book.position.y = Math.sin(t * 0.8) * 0.06;

    // تقليب الصفحات من اليسار إلى اليمين (اتجاه الكتب العربية)
    const cycle = 4.2;
    flips.forEach((f) => {
      let k = ((t / cycle + f.phase) % 1);
      k = Math.min(1, Math.max(0, (k - 0.1) / 0.55));
      const e = ease(k);
      const theta = Math.PI - 0.03 - e * (Math.PI - 0.06);
      bend(f, theta, -1.1 * Math.sin(e * Math.PI));
      f.g.visible = k > 0 && k < 1;
    });

    sprites.forEach((s) => {
      const u = s.userData;
      u.a += u.sp * dt; u.y += u.rise * dt;
      if (u.y > 2.6) { u.y = -2.2; u.a = Math.random() * Math.PI * 2; }
      s.position.set(Math.cos(u.a) * u.r, u.y, Math.sin(u.a) * u.r * 0.6 + 0.4);
      const fade = Math.min(1, (u.y + 2.2) / 0.8) * Math.min(1, (2.6 - u.y) / 0.8);
      s.material.opacity = u.o * fade * (0.6 + 0.4 * Math.sin(t * 2 + u.a));
      s.material.rotation = Math.sin(t * 0.5 + u.a) * 0.4;
    });
    glow.intensity = 2 + Math.sin(t * 1.3) * 0.3;
    renderer.render(scene, camera);
  }
  // إعادة رسم القوام بعد تحميل الخطوط
  document.fonts && document.fonts.ready.then(() => {
    [rightPage, leftPage, ...flips].forEach((p, i) => {
      const [fm, bm] = p.g.children.map((m) => m.material);
      fm.map = pageTexture(i + 1); fm.needsUpdate = true;
      bm.map = pageTexture(i + 6, true); bm.needsUpdate = true;
    });
    sprites.forEach((s, i) => { s.material.map = letterTexture(LETTERS[i % LETTERS.length]); s.material.needsUpdate = true; });
  });
  loop();

  return {
    pause() { running = false; cancelAnimationFrame(raf); },
    resume() { if (!running) { running = true; last = performance.now(); loop(); } },
    destroy() { running = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
