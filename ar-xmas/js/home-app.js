/* home-app.js — 首页：把真实的圣诞树场景做成主视觉（同一套 xmas-scene，轻量配置）
 * 不加载场景好物、不拦截滚动；滚出视口或切后台时暂停渲染。 */
(function () {
  'use strict';
  const host = U.$('#heroScene');
  U.hydrateIcons();
  if (!host || !window.THREE || !window.XmasScene) return;

  const FOV = 38;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (e) { return; }                       // WebGL 不可用：保留 CSS 底色
  renderer.setPixelRatio(U.perf.maxDpr());
  renderer.setClearColor(0x0b0d14, 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);
  document.body.classList.toggle('tier-low', U.perf.tier() === 'low');

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 120);
  const treePref = U.prefs.get('tree', XmasScene.DEFAULT_TREE);
  const world = XmasScene.create({
    mode: 'stage', camera: camera, renderer: renderer,
    autoRotate: !U.reduceMotion, snow: !U.reduceMotion,
    theme: U.prefs.get('theme', 'classic'), tree: XmasScene.TREES[treePref] ? treePref : XmasScene.DEFAULT_TREE, props: []
  });
  world.setDecor(U.prefs.get('decor.' + world.getState().treeId, []));

  /* 发光：与舞台页同一套后期处理 */
  let composer = null, bloomPass = null;
  const quality = U.perf.cfg();
  try {
    if (THREE.EffectComposer && THREE.UnrealBloomPass && THREE.ShaderPass && THREE.CopyShader && THREE.LuminosityHighPassShader) {
      const pr = renderer.getPixelRatio();
      const w = Math.max(2, Math.round(host.clientWidth * pr)), h = Math.max(2, Math.round(host.clientHeight * pr));
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
        encoding: THREE.sRGBEncoding, depthBuffer: true, stencilBuffer: false
      });
      composer = new THREE.EffectComposer(renderer, rt);
      composer.addPass(new THREE.RenderPass(world.scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.45, 0.8);
      bloomPass.enabled = quality.bloom;
      composer.addPass(bloomPass);
      composer.addPass(new THREE.ShaderPass(THREE.CopyShader));
    }
  } catch (e) { composer = null; bloomPass = null; }

  /* 取景：画布就是标题与入口之间那一段。把树顶和光环边缘投影到屏幕上，
   * 按实际投影收放距离并居中，保证整棵树（含底座）完整落在这一段里 */
  const ELEV = 0.16;
  const view = { yaw: 0, target: new THREE.Vector3(), dist: 6 };
  const P = new THREE.Vector3(), Q = new THREE.Vector3();
  function placeCamera(dist, elev) {
    camera.position.set(0, view.target.y + Math.sin(elev) * dist, Math.cos(elev) * dist);
    camera.lookAt(view.target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  }
  function layout() {
    const w = host.clientWidth || 1, h = host.clientHeight || 1;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    const wide = window.matchMedia('(min-width: 900px)').matches;
    // 留白：手机上避开上下渐隐带；桌面上方还要让开顶栏
    const padX = wide ? 48 : 20, padTop = wide ? 104 : 36, padBot = wide ? 96 : 36;
    const contentH = world.contentHeight ? world.contentHeight() : world.spec.treeH * 1.2;
    const R = world.frameRadius ? world.frameRadius() : world.spec.ringR * 1.06;
    view.target.set(0, contentH * 0.5, 0);
    view.dist = (contentH + R * 0.8) / (2 * Math.tan(FOV * Math.PI / 360) * Math.max(0.3, 1 - (padTop + padBot) / h));
    const yHi = 1 - 2 * padTop / h, yLo = -1 + 2 * padBot / h, lx = Math.max(0.2, 1 - 2 * padX / w);
    let dy = 0;
    for (let k = 0; k < 4; k++) {
      camera.setViewOffset(w, h, 0, dy, w, h);
      placeCamera(view.dist, ELEV);
      let xMax = 0, yTop = -Infinity, yBot = Infinity;
      const take = p => {
        Q.copy(p).project(camera);
        xMax = Math.max(xMax, Math.abs(Q.x)); yTop = Math.max(yTop, Q.y); yBot = Math.min(yBot, Q.y);
      };
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; take(P.set(Math.cos(a) * R, 0, Math.sin(a) * R)); }
      take(P.set(0, contentH, 0));
      take(P.set(0, contentH * 0.6, 0));
      const s = Math.max(xMax / lx, (yTop - yBot) / (yHi - yLo));
      dy += ((yHi + yLo) / 2 - (yTop + yBot) / 2) * h / 2;
      view.dist *= Math.max(0.5, Math.min(2, s));
    }
    camera.setViewOffset(w, h, 0, dy, w, h);
    placeCamera(view.dist, ELEV);
    if (composer) {
      const pr = renderer.getPixelRatio(), s = quality.bloomScale || 1;
      composer.setSize(Math.max(2, Math.round(w * pr)), Math.max(2, Math.round(h * pr)));
      if (bloomPass) bloomPass.setSize(Math.max(2, Math.round(w * pr * s)), Math.max(2, Math.round(h * pr * s)));
    }
  }
  world.onLayout = layout;
  window.addEventListener('resize', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(host);
  layout();

  /* 渲染循环：滚出视口 / 切后台时暂停 */
  let visible = true, raf = 0, last = performance.now();
  function render(now) {
    raf = visible ? requestAnimationFrame(render) : 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (!U.reduceMotion) view.yaw = 0.12 * Math.sin(t * 0.3);
    const elev = 0.16 + 0.012 * Math.sin(t * 0.4);
    camera.position.set(Math.sin(view.yaw) * Math.cos(elev) * view.dist, view.target.y + Math.sin(elev) * view.dist, Math.cos(view.yaw) * Math.cos(elev) * view.dist);
    camera.lookAt(view.target);
    camera.updateMatrixWorld();
    world.update(dt, t, camera);
    if (composer) composer.render(); else renderer.render(world.scene, camera);
  }
  function setRunning(on) {
    const next = on && !document.hidden;
    if (next && !raf) { last = performance.now(); raf = requestAnimationFrame(render); }
    if (!next && raf) { cancelAnimationFrame(raf); raf = 0; }
    visible = next;
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) { setRunning(entries[0].isIntersecting); }, { rootMargin: '120px' }).observe(host);
  }
  document.addEventListener('visibilitychange', function () { setRunning(!document.hidden); });
  // 从舞台 / AR 页返回时，iOS Safari 走页面缓存、不重新加载：把主题、造型和挂好的装饰同步过来
  document.addEventListener('pageshow', function (e) {
    if (!e || !e.persisted) return;
    setRunning(!document.hidden);
    const st = world.getState();
    const theme = U.prefs.get('theme', 'classic'), tree = U.prefs.get('tree', XmasScene.DEFAULT_TREE);
    if (XmasScene.THEMES[theme] && theme !== st.themeName) world.setTheme(theme);
    const sync = function () { world.setDecor(U.prefs.get('decor.' + world.getState().treeId, [])); };
    if (XmasScene.TREES[tree] && tree !== st.treeId) world.setTree(tree).then(function () { layout(); sync(); });
    else sync();
  });

  world.readyPromise.then(function () {
    layout();
    world.popIn();
    host.classList.add('ready');
    setRunning(true);
  }).catch(function (err) { console.error(err); });
})();
