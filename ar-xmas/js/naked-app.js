/* naked-app.js — 裸眼 3D 舞台页
 * 渲染（bloom 发光）、取景（好物不裁切 + 场景落在顶栏与底栏之间）、手势（拖动环视 / 双指缩放 / 轻点 / 长按 / 快甩 / 双击复位 / 甩动旋转）、
 * 摇一摇雪暴、触感反馈、自己挂装饰、主题 / 造型 / 偏好、铃声、拍照 / 录像（可加水印）、分享；
 * 场景好物在竖屏下贴着树干两侧摆，按住好物拖动摆放，加一根手指转动调朝向（位置会记住，在「更多」里能恢复默认） */
(function () {
  'use strict';
  const $ = U.$;
  const stage = $('#stage');
  U.hydrateIcons();

  const FOV = 38, HOLD_MS = 500;
  // 镜头仰角范围（相对地面）：贴着雪地往上看，到接近俯视。水平方向不限，可以绕树转一圈
  const ELEV_MIN = -0.06, ELEV_MAX = 1.32;
  const root = document.documentElement;
  const cssPx = function (name) { return parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0; };

  /* ---------- 本地偏好 ---------- */
  const prefs = {
    theme: (function () { const t = U.prefs.get('theme', 'classic'); return XmasScene.THEMES[t] ? t : 'classic'; })(),
    tree: (function () { const t = U.prefs.get('tree', XmasScene.DEFAULT_TREE); return XmasScene.TREES[t] ? t : XmasScene.DEFAULT_TREE; })(),
    props: (function () {
      const p = U.prefs.get('props', null);
      if (!Array.isArray(p)) return null;
      return p.filter(function (k) { return !!XmasScene.PROPS[k]; });
    })(),
    snow: U.prefs.get('snow', true),
    rotate: U.prefs.get('rotate', !U.reduceMotion),      // 系统开了「减少动态效果」时默认不转
    mark: U.prefs.get('mark', true),
    music: U.prefs.get('music', false),
    haptics: U.prefs.get('haptics', true),
    motion: U.prefs.get('motion', false),
    propPos: (function () { const p = U.prefs.get('propPos', null); return p && typeof p === 'object' && !Array.isArray(p) ? p : null; })(),   // 拖动摆放过的好物位置
    propTip: U.prefs.get('propTip', false)       // 「好物可以拖动」的提示只出一次
  };
  let watermark = !!prefs.mark;
  let musicOn = false;
  let musicArmed = !!prefs.music;    // 用户上次开着铃声：首次触屏时自动续播（浏览器要求手势后才能出声）
  const decorKey = function (treeId) { return 'decor.' + treeId; };

  /* ---------- 渲染器 ---------- */
  const renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(U.perf.maxDpr());
  renderer.setClearColor(0x05090e, 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  stage.appendChild(renderer.domElement);
  document.body.classList.toggle('tier-low', U.perf.tier() === 'low');

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 120);
  const world = XmasScene.create({
    mode: 'stage', camera: camera, renderer: renderer, autoRotate: !!prefs.rotate, snow: !!prefs.snow,
    theme: prefs.theme, tree: prefs.tree, props: prefs.props || undefined,
    onProgress: function (p) { U.setProgress(p); }
  });
  window.__naked = { world: world, renderer: renderer, camera: camera };
  if (prefs.propPos) world.setPropDrag(prefs.propPos);       // 上次拖动摆放好物的位置（好物是异步载入的，这里记下就行）

  /* ---------- 发光（bloom）：场景画进 sRGB 渲染目标（与直接画到屏幕完全一致），再叠一层辉光 ---------- */
  let composer = null, bloomPass = null, quality = U.perf.cfg();
  function postAvailable() {
    return !!(THREE.EffectComposer && THREE.RenderPass && THREE.ShaderPass && THREE.UnrealBloomPass && THREE.CopyShader && THREE.LuminosityHighPassShader);
  }
  function buildComposer() {
    if (composer || !postAvailable()) return !!composer;
    try {
      const pr = renderer.getPixelRatio();
      const w = Math.max(2, Math.round(window.innerWidth * pr)), h = Math.max(2, Math.round(window.innerHeight * pr));
      const rt = new THREE.WebGLRenderTarget(w, h, {
        minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat,
        encoding: THREE.sRGBEncoding, depthBuffer: true, stencilBuffer: false
      });
      composer = new THREE.EffectComposer(renderer, rt);
      composer.addPass(new THREE.RenderPass(world.scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(w, h), 0.42, 0.45, 0.8);   // 强度 / 半径 / 阈值
      bloomPass.enabled = quality.bloom;
      composer.addPass(bloomPass);
      composer.addPass(new THREE.ShaderPass(THREE.CopyShader));
      applyBloomScale();
    } catch (e) {
      composer = null; bloomPass = null;
    }
    return !!composer;
  }
  function applyBloomScale() {
    if (!bloomPass || !composer) return;
    const pr = renderer.getPixelRatio(), s = quality.bloomScale || 1;
    bloomPass.setSize(Math.max(2, Math.round(window.innerWidth * pr * s)), Math.max(2, Math.round(window.innerHeight * pr * s)));
  }

  /* ---------- 取景：光环外沿 + 所有好物完整入画；场景中心落在顶栏与底栏之间 ---------- */
  const view = {
    yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, zoom: 1, tZoom: 1,
    baseDist: 5.8, elev: 0.10, target: new THREE.Vector3(),
    fitElev: NaN, fitDist: 5.8, fitDy: 0, curDy: 0     // 当前仰角对应的取景结果
  };
  let lastInteract = 0;
  const _fp = new THREE.Vector3(), _fq = new THREE.Vector3();
  const pitchMin = function () { return ELEV_MIN - view.elev; }, pitchMax = function () { return ELEV_MAX - view.elev; };
  /* 按给定仰角取景：把树顶和光环沿的 8 个点投影到屏幕上，收放距离并居中，
   * 保证整棵树（含光环近端）完整落在顶部栏与底部操作栏之间。
   * 环视时俯仰一变就重算一次，只有几十次投影。 */
  // 竖屏（手机）：好物不绕树一圈，改成贴着树干两侧摆，见 XmasScene.PORTRAIT_PROPS
  const isPortrait = function () { return window.innerHeight > window.innerWidth * 1.15; };
  function computeFit(elev) {
    const w = window.innerWidth, h = window.innerHeight;
    const tan = Math.tan(FOV * Math.PI / 360);
    const landscape = h < 480;
    const portrait = isPortrait();
    const top = cssPx('--sat') + (landscape ? 8 : 56);
    const bottom = cssPx('--sab') + (landscape ? 76 : 100);
    const R = world.frameRadius ? world.frameRadius(portrait) : world.spec.ringR * 1.06;
    const contentH = world.contentHeight ? world.contentHeight() : world.spec.treeH * 1.2;
    view.target.set(0, contentH * 0.5, 0);
    let dist = (contentH + R) / (2 * tan * Math.max(0.3, 1 - (top + bottom) / h));
    const yHi = 1 - 2 * top / h, yLo = -1 + 2 * bottom / h, lx = 1 - 24 / w;
    let dy = 0;
    for (let k = 0; k < 4; k++) {
      camera.setViewOffset(w, h, 0, dy, w, h);
      camera.position.set(0, view.target.y + Math.sin(elev) * dist, Math.cos(elev) * dist);
      camera.lookAt(view.target);
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      let xMax = 0, yTop = -Infinity, yBot = Infinity;
      const take = p => {
        _fq.copy(p).project(camera);
        xMax = Math.max(xMax, Math.abs(_fq.x)); yTop = Math.max(yTop, _fq.y); yBot = Math.min(yBot, _fq.y);
      };
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; take(_fp.set(Math.cos(a) * R, 0, Math.sin(a) * R)); }
      take(_fp.set(0, contentH, 0));
      const s = Math.max(xMax / lx, (yTop - yBot) / (yHi - yLo));
      dy += ((yHi + yLo) / 2 - (yTop + yBot) / 2) * h / 2;
      dist *= Math.max(0.5, Math.min(2, s));
    }
    return { dist: dist, dy: dy };
  }
  function frame() {
    const f = computeFit(view.elev);
    view.baseDist = f.dist;
    view.fitElev = view.elev; view.fitDist = f.dist; view.fitDy = f.dy;
    layoutProps();
  }
  /* 好物落点：竖屏按默认摆位贴着树干两侧（要拿「正面、不缩放」的取景把画面上的落点换算到雪地上，所以先把相机摆到那个位姿），
   * 宽屏绕圈；拖过的以拖动为准。算完相机下一帧就会摆回实际视角 */
  function layoutProps() {
    if (!world.layoutProps) return;
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    if (Math.abs(view.fitDy) > 0.5) camera.setViewOffset(w, h, 0, view.fitDy, w, h); else camera.clearViewOffset();
    camera.position.set(view.target.x, view.target.y + Math.sin(view.elev) * view.fitDist, Math.cos(view.elev) * view.fitDist);
    camera.lookAt(view.target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    world.layoutProps(camera, isPortrait());
  }
  world.onLayout = function () { frame(); camera.updateProjectionMatrix(); };
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    frame();
    camera.updateProjectionMatrix();
    if (composer) {
      const pr = renderer.getPixelRatio();
      composer.setSize(Math.max(2, Math.round(w * pr)), Math.max(2, Math.round(h * pr)));
      applyBloomScale();
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  /* ---------- 圣诞铃声（纯 Web Audio 合成） ---------- */
  function chime(kind) { if (musicOn && window.JingleBox) JingleBox.chime(kind); }
  function setMusic(on, silent) {
    if (on) {
      if (!window.JingleBox || !JingleBox.start()) {
        on = false;
        if (!silent) U.toast('当前浏览器不支持音频合成');
      } else if (!silent) {
        U.toast('铃声已开启 · 点一下屏幕听听');
      }
    } else if (window.JingleBox) {
      JingleBox.stop();
      if (!silent) U.toast('铃声已关闭', 1200);
    }
    musicOn = on;
    prefs.music = on;
    U.prefs.set('music', on);
    syncMusicUi();
  }
  function syncMusicUi() {
    const btn = $('#btnMusic');
    if (btn) {
      U.setPressed(btn, musicOn);
      const ico = btn.querySelector('.ico');
      if (ico) ico.innerHTML = U.icon(musicOn ? 'volume-on' : 'volume-off');
    }
    const sw = $('#optMusic'); if (sw) sw.checked = musicOn;
  }
  $('#btnMusic').addEventListener('click', function () { musicArmed = false; U.haptic('toggle'); setMusic(!musicOn); });
  // 上次开着铃声的话，第一次「有效手势」时续播。iPhone 只认手指抬起 / 点击 / 按键为出声授权（手指按下不算），
  // 所以挂在这几个事件上；点的是铃声开关本身时跳过，不然会和开关自己的动作打架
  function maybeAutoMusic(e) {
    const t = e && e.target;
    if (t && t.closest && t.closest('#btnMusic, #rowMusic')) return;
    if (musicArmed && !musicOn && window.JingleBox) { musicArmed = false; setMusic(true, true); }
  }
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(function (t) { document.addEventListener(t, maybeAutoMusic, true); });

  /* ---------- 体感：倾斜视差（陀螺仪） + 摇一摇下雪（devicemotion） ---------- */
  const gyro = { on: false, armed: false, hasData: false, yaw: 0, pitch: 0 };
  let shakeWatch = null;
  let lastShakeAt = 0;
  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    if (!gyro.armed) { gyro.baseBeta = e.beta; gyro.baseGamma = e.gamma; gyro.armed = true; return; }
    let db = e.beta - gyro.baseBeta, dg = e.gamma - gyro.baseGamma;
    if (dg > 180) dg -= 360; if (dg < -180) dg += 360;
    if (db > 180) db -= 360; if (db < -180) db += 360;
    gyro.yaw = U.clamp(dg * Math.PI / 180 * 1.15, -0.62, 0.62);
    gyro.pitch = U.clamp(db * Math.PI / 180 * 0.5, -0.24, 0.24);
    gyro.hasData = true;
    lastInteract = performance.now();
  }
  function onShake() {
    const now = performance.now();
    if (now - lastShakeAt < 1500 || world.isDecorMode()) return;
    lastShakeAt = now;
    world.gust(1.3);
    U.haptic('shake');
    chime('gust');
    U.toast('摇出一阵雪暴', 1300);
    markInteract();
  }
  function startMotion(silent) {
    if (!gyro.on) {
      window.addEventListener('deviceorientation', onOrient, true);
      gyro.on = true; gyro.armed = false; gyro.hasData = false;
    }
    if (!shakeWatch) shakeWatch = U.watchShake(onShake);
    prefs.motion = true; U.prefs.set('motion', true);
    const btn = $('#btnMotion');
    if (btn) { U.setPressed(btn, true); btn.textContent = '已开启'; }
    if (!silent) U.toast('体感已开启 · 倾斜手机看层次，摇一摇下雪', 2200);
  }
  function stopMotion(silent) {
    if (gyro.on) { window.removeEventListener('deviceorientation', onOrient, true); gyro.on = false; gyro.hasData = false; }
    if (shakeWatch) { shakeWatch.stop(); shakeWatch = null; }
    prefs.motion = false; U.prefs.set('motion', false);
    const btn = $('#btnMotion');
    if (btn) { U.setPressed(btn, false); btn.textContent = '开启'; }
    if (!silent) U.toast('体感已关闭', 1200);
  }
  function toggleMotion() {
    U.haptic('toggle');
    if (prefs.motion) { stopMotion(false); return; }
    if (!('DeviceOrientationEvent' in window)) { U.toast('当前浏览器不支持陀螺仪'); return; }
    U.requestMotionPermission().then(function (ok) {
      if (ok) startMotion(false);
      else U.toast('未授权运动传感器，继续使用自动视差');
    });
  }
  $('#btnMotion').addEventListener('click', toggleMotion);

  /* ---------- 手势 ---------- */
  const el = renderer.domElement;
  const pointers = new Map();
  let pinchStart = 0, zoomStart = 1;
  let tap = null;                       // 轻点检测：{ x, y, t, id, moved, used }
  let lastTap = null;                   // 上一次轻点（双击检测）
  let lastHit = null, lastHitAt = 0;
  let lastGustAt = 0;
  // 拖动摆放好物：dragKey 是按住的那个好物，grabOff 是按下时它和手指在画面上的偏移（按住哪儿就从哪儿挪）
  let dragKey = null, dragMoved = false, grabOff = { dx: 0, dy: 0 };
  // 拖着好物时落下第二根手指：进入「旋转好物」模式，双指转动调朝向（不缩放镜头）
  let propRot = null;
  // 选中小景后出现的旋转轴：拖手柄转朝向
  let selProp = null, rotRingDrag = null;
  const rotRing = $('#propRotRing'), rotHandle = $('#propRotHandle'), rotBar = $('#propRotBar'), rotTrack = rotRing ? rotRing.querySelector('.prop-rot-track') : null;
  const PROP_LABEL = { snowman: '雪人', reindeer: '驯鹿', gnome: '小矮人', nutcracker: '胡桃夹子', presents: '礼物堆', wreath: '花环', bells: '金铃铛', ball: '大彩球', lantern: '雪地灯', lamp: '路灯', fence: '木栅栏', sled: '雪橇', house: '姜饼屋', penguins: '企鹅一家' };
  function selectProp(id) {
    selProp = id;
    if (!rotRing) return;
    rotRing.hidden = !id; rotBar.hidden = !id;
    if (id) { $('#propRotName').textContent = (PROP_LABEL[id] || id); positionRotRing(); syncScaleLabel(); }
  }
  // 拖旋转手柄：绕圆心转，角度即自转量
  if (rotHandle) {
    rotHandle.addEventListener('pointerdown', function (e) {
      if (!selProp) return;
      e.stopPropagation(); e.preventDefault();
      try { rotHandle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      rotRingDrag = { id: e.pointerId };
      U.haptic('tap');
    });
    rotHandle.addEventListener('pointermove', function (e) {
      if (!rotRingDrag || !selProp) return;
      e.stopPropagation();
      const rect = rotRing.getBoundingClientRect();
      const cx = rect.left, cy = rect.top;
      const ang = Math.atan2(e.clientY - cy, e.clientX - cx) + Math.PI / 2;
      const cur = world.getPropDrag && world.getPropDrag()[selProp];
      const prev = (cur && cur.r) || 0;
      const target = ang;
      let da = target - prev;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (world.rotateProp) world.rotateProp(selProp, da);
      positionRotRing();
    });
    const endRot = function (e) {
      if (!rotRingDrag) return;
      rotRingDrag = null;
      if (selProp) savePropDrag(true);
    };
    rotHandle.addEventListener('pointerup', endRot);
    rotHandle.addEventListener('pointercancel', endRot);
  }
  const rotDone = $('#propRotDone');
  if (rotDone) rotDone.addEventListener('click', function () { U.haptic('tap'); savePropDrag(false); selectProp(null); });
  // 小景大小自定义：选中后点 − / + 缩放（每次 10%），显示当前倍率
  function syncScaleLabel() {
    const cur = world.getPropDrag && selProp && world.getPropDrag()[selProp];
    const k = cur ? (cur.k || 1) : 1;
    const v = $('#propScaleVal');
    if (v) v.textContent = (Math.round(k * 100) / 100) + '×';
  }
  const scaleDown = $('#propScaleDown'), scaleUp = $('#propScaleUp');
  if (scaleDown) scaleDown.addEventListener('click', function () {
    if (!selProp) return;
    const cur = world.getPropDrag && world.getPropDrag()[selProp];
    const k = (cur ? (cur.k || 1) : 1) * 0.9;
    if (world.scaleProp) world.scaleProp(selProp, k);
    U.haptic('tap'); syncScaleLabel(); savePropDrag(false); positionRotRing();
  });
  if (scaleUp) scaleUp.addEventListener('click', function () {
    if (!selProp) return;
    const cur = world.getPropDrag && world.getPropDrag()[selProp];
    const k = (cur ? (cur.k || 1) : 1) * 1.1;
    if (world.scaleProp) world.scaleProp(selProp, k);
    U.haptic('tap'); syncScaleLabel(); savePropDrag(false); positionRotRing();
  });
  // 旋转环的位置：跟住选中小景在屏幕上的落点，半径按它的大小
  function positionRotRing() {
    if (!selProp || !rotRing) return;
    const sp = world.propScreenPos(selProp, camera);
    if (!sp) { rotRing.hidden = true; return; }
    rotRing.hidden = false;
    const radius = Math.max(64, Math.min(150, (sp.r || 70)));
    rotRing.style.left = sp.x + 'px'; rotRing.style.top = sp.y + 'px';
    if (rotTrack) { rotTrack.style.width = radius * 2 + 'px'; rotTrack.style.height = radius * 2 + 'px'; }
    rotRing.dataset.r = radius;
    // 手柄角度：跟当前自转量一致
    const cur = world.getPropDrag && world.getPropDrag()[selProp];
    const ang = (cur && cur.r) || 0;
    rotHandle.style.transform = 'translate(' + (Math.cos(ang - Math.PI / 2) * radius) + 'px,' + (Math.sin(ang - Math.PI / 2) * radius) + 'px)';
  }
  const ndcX = function (px) { return (px / window.innerWidth) * 2 - 1; };
  const ndcY = function (py) { return -(py / window.innerHeight) * 2 + 1; };
  function savePropDrag(feedback) {
    const d = world.getPropDrag ? world.getPropDrag() : {};
    prefs.propPos = d; U.prefs.set('propPos', d);
    frame();                                  // 拖过的好物不再占取景的两侧，画面重算
    if (!feedback) return;
    U.haptic('place');
    if (!prefs.propTip) { prefs.propTip = true; U.prefs.set('propTip', true); U.toast('摆放已记住 · 在「更多」里可以恢复默认', 2200); }
  }
  let pressTimer = 0, pressRingTimer = 0, pressRAF = 0;
  const ring = $('#pressRing');
  const hintEl = $('#hint');
  const HINT_DEFAULT = hintEl ? hintEl.textContent : '';
  let hintTimer = 0;
  let lastTouchAt = -1e9;               // 最近一次手指碰到画面的时刻

  // iPhone 上的 Safari 在手指抬起后，会紧接着补发一组「模拟鼠标」事件，同样以 pointer 事件到达。
  // 不拦的话一次点击会被当成两次：刚挂上的装饰立刻被摘掉、放烟花的同时视角被复位。
  // 做法：手指事件之后的一小段时间里，忽略鼠标类的指针事件。
  const COMPAT_MOUSE_MS = 700;
  function isCompatMouse(e) {
    if (e.pointerType !== 'mouse') {
      if (e.pointerType === 'touch') lastTouchAt = performance.now();
      return false;
    }
    return performance.now() - lastTouchAt < COMPAT_MOUSE_MS;
  }

  function hideHint() { if (hintEl) hintEl.style.opacity = '0'; }
  function showHint(text) {
    if (!hintEl) return;
    hintEl.textContent = text || HINT_DEFAULT;
    hintEl.style.opacity = '1';
  }
  function markInteract() {
    lastInteract = performance.now();
    hideHint();
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
  }
  function ringShow(x, y) {
    if (!ring) return;
    ring.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    ring.classList.add('show'); ring.classList.remove('done');
    const t0 = performance.now();
    cancelAnimationFrame(pressRAF);
    (function step() {
      const p = Math.min(1, (performance.now() - t0) / HOLD_MS);
      ring.style.setProperty('--a', p.toFixed(3));
      if (p < 1) pressRAF = requestAnimationFrame(step);
    })();
  }
  function ringHide(done) {
    cancelAnimationFrame(pressRAF);
    if (!ring) return;
    if (done) { ring.classList.add('done'); setTimeout(function () { ring.classList.remove('show', 'done'); }, 300); }
    else ring.classList.remove('show', 'done');
  }
  function cancelPress() {
    if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; }
    if (pressRingTimer) { clearTimeout(pressRingTimer); pressRingTimer = 0; }
    ringHide(false);
  }
  function startPress(t) {
    cancelPress();
    pressRingTimer = setTimeout(function () { pressRingTimer = 0; if (tap === t && !t.moved) ringShow(t.x, t.y); }, 140);
    pressTimer = setTimeout(function () {
      pressTimer = 0;
      if (!tap || tap !== t || t.moved || t.used) return;
      t.used = true;
      world.wishLantern();
      U.haptic('hold');
      chime('wish');
      ringHide(true);
      U.toast('许愿灯已放飞', 1600);
      markInteract();
    }, HOLD_MS);
  }
  function tryGust(speed) {
    const now = performance.now();
    if (speed < 0.62 || now - lastGustAt < 1900) return;
    lastGustAt = now;
    world.gust(1);
    U.haptic('gust');
    chime('gust');
    U.toast('雪花被甩起来了', 1100);
  }

  /* ---------- 互动分发：按命中类型给触感 + 音效 ---------- */
  const HAPTIC_BY_KIND = { star: 'star', gift: 'gift', prop: 'gift', tree: 'tap', ground: 'tap', decorPlace: 'place', decorRemove: 'remove' };
  const CHIME_BY_KIND = { star: 'star', gift: 'gift', prop: 'prop', tree: 'tree', ground: 'ground', decorPlace: 'gift', decorRemove: 'prop' };
  function tapAt(cx, cy) {
    const nx = (cx / window.innerWidth) * 2 - 1;
    const ny = -(cy / window.innerHeight) * 2 + 1;
    const hit = world.tap(nx, ny, camera);
    lastHit = hit; lastHitAt = performance.now();
    U.haptic(HAPTIC_BY_KIND[hit.kind] || 'tap');
    chime(CHIME_BY_KIND[hit.kind] || 'default');
    // 点按小景只是互动（跳一下），不弹旋转条——旋转条在「拖动摆放完」时才出现，免得挡住后续操作。
    // 想旋转：先拖动一下小景，松手即自动选中出环；点「完成」或点别处取消。
    if (world.isDecorMode() && hit.kind !== 'decorPlace' && hit.kind !== 'decorRemove' && hit.kind !== 'tree') {
      U.toast('点树枝才能挂上装饰', 1400);
    }
    return hit;
  }

  stage.addEventListener('pointerdown', function (e) {
    if (document.body.classList.contains('clean')) {
      document.body.classList.remove('clean');
      U.toast('界面已恢复', 1200);
      e.stopPropagation(); e.preventDefault();
      return;
    }
  }, true);

  el.addEventListener('pointerdown', function (e) {
    if (isCompatMouse(e)) return;
    // 选中环/旋转条出现时，按在别处（不是手柄、不是旋转条）先取消选中，别挡住后续操作
    if (selProp && !(e.target.closest && (e.target.closest('#propRotHandle') || e.target.closest('#propRotBar')))) selectProp(null);
    markInteract();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, tm: performance.now(), vx: 0, vxAt: 0 });
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pointers.size === 1 && e.isPrimary !== false) {
      tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false, used: false };
      // 按在好物上：这一下是拖动摆放（挪过 10px 才算拖），不转镜头、不出长按环；没挪动就松手照常算轻点
      dragKey = !world.isDecorMode() && world.propAt ? world.propAt(ndcX(e.clientX), ndcY(e.clientY), camera) : null;
      if (dragKey) {
        dragMoved = false;
        const sp = world.propScreenPos(dragKey, camera);
        grabOff = sp ? { dx: sp.x - e.clientX, dy: sp.y - e.clientY } : { dx: 0, dy: 0 };
      } else startPress(tap);
    } else {
      cancelPress();
      // 正拖着好物时落下第二根手指：进入旋转好物模式，双指转动调朝向；否则就是缩放镜头
      if (dragKey) {
        const p = Array.from(pointers.values());
        propRot = { key: dragKey, a0: Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) };
        if (dragMoved) savePropDrag(false);
        dragKey = null; dragMoved = false;
      } else {
        dragKey = null; dragMoved = false;
        const p = Array.from(pointers.values());
        pinchStart = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
        zoomStart = view.tZoom;
      }
      if (tap) tap.moved = true;
    }
  });
  el.addEventListener('pointermove', function (e) {
    if (isCompatMouse(e)) return;
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    const nowM = performance.now();
    // 旋转好物：双指转动调朝向，镜头不动
    if (propRot && pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const arr = Array.from(pointers.values());
      const a = Math.atan2(arr[1].y - arr[0].y, arr[1].x - arr[0].x);
      let da = a - propRot.a0;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (world.rotateProp) world.rotateProp(propRot.key, da);
      propRot.a0 = a;
      markInteract();
      return;
    }
    // 拖着好物：只挪好物，镜头不动
    if (dragKey && tap && tap.id === e.pointerId) {
      p.x = e.clientX; p.y = e.clientY; p.tm = nowM;
      if (!dragMoved && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) { dragMoved = true; U.haptic('tap'); }
      if (dragMoved && world.groundAt) {
        const g = world.groundAt(ndcX(e.clientX + grabOff.dx), ndcY(e.clientY + grabOff.dy), camera);
        if (g) world.dragProp(dragKey, g);
      }
      markInteract();
      return;
    }
    const dtm = Math.max(8, nowM - p.tm);
    const spd = Math.hypot(dx, dy) / dtm;        // px / ms
    p.tm = nowM;
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) { tap.moved = true; cancelPress(); }
    if (pointers.size === 1 && pointers.has(e.pointerId)) {
      tryGust(spd);
      // 记录最近 120ms 的横向速度，松手时判断是否「甩动旋转」
      if (nowM - p.vxAt > 120) p.vx = 0;
      p.vx = p.vx * 0.5 + (dx / dtm) * 0.5; p.vxAt = nowM;
      view.tYaw -= dx * 0.0052;                              // 水平不限：绕着树转一圈
      view.tPitch = U.clamp(view.tPitch + dy * 0.0036, pitchMin(), pitchMax());
    } else if (pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const arr = Array.from(pointers.values());
      const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      view.tZoom = U.clamp(zoomStart * (d / pinchStart), 0.5, 2.4);
    }
    if (pointers.size === 1) { p.x = e.clientX; p.y = e.clientY; }
    markInteract();
  });
  function endPointer(e) {
    if (isCompatMouse(e)) return;
    if (!pointers.has(e.pointerId)) return;
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    // 旋转好物结束：记住朝向
    if (propRot) {
      if (pointers.size < 2) { savePropDrag(true); propRot = null; }
      return;
    }
    if (tap && tap.id === e.pointerId) {
      cancelPress();
      if (dragKey) {
        // 拖完好物：记下位置并自动选中出旋转环（想接着转就拖圆环），这一次不算点按
        const moved = dragMoved, key = dragKey;
        dragKey = null; dragMoved = false;
        if (moved) { tap = null; lastTap = null; savePropDrag(true); if (selectProp) selectProp(key); return; }
      }
      const isUp = e.type === 'pointerup' && !tap.moved && !tap.used && performance.now() - tap.t < 380 && pointers.size === 0;
      if (isUp) {
        const now = performance.now();
        const isDouble = lastTap && now - lastTap.t < 320 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 32;
        lastTap = { x: tap.x, y: tap.y, t: now };
        // 只有「双击空白处」才复位。连点地面是在连放烟花，连点树 / 礼物是在连着互动，都不复位
        const onBlank = !!lastHit && now - lastHitAt < 340 && lastHit.kind === 'sky';
        if (isDouble && onBlank && !world.isDecorMode()) {
          // 水平已经不限圈数：先把当前角度折回 ±π 再回正面，走最短的一段
          view.yaw = ((view.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          view.tYaw = 0; view.tPitch = 0; view.tZoom = 1;
          lastTap = null;
          U.haptic('toggle');
          U.toast('视角已复位', 1200);
        } else {
          tapAt(tap.x, tap.y);
        }
      }
      tap = null;
      // 快甩 → 树带着惯性转起来
      if (e.type === 'pointerup' && pointers.size === 0 && !world.isDecorMode() && p) {
        const fresh = performance.now() - p.vxAt < 80;
        if (fresh && Math.abs(p.vx) > 0.9) world.spin(p.vx * 2.2);
      }
    }
  }
  el.addEventListener('pointerup', endPointer);
  el.addEventListener('pointercancel', endPointer);
  el.addEventListener('wheel', function (e) {
    e.preventDefault();
    view.tZoom = U.clamp(view.tZoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.5, 2.4);
    markInteract();
  }, { passive: false });

  /* ---------- 面板 ---------- */
  const sheet = $('#sheet'), scrim = $('#scrim'), btnMore = $('#btnMore'), btnStyle = $('#btnStyle');
  function setSheet(open, scrollTo) {
    if (open) {
      U.openPanel(sheet);
      scrim.hidden = false;
      btnMore.setAttribute('aria-expanded', 'true');
      hideHint();
      if (scrollTo) setTimeout(function () { const s = $(scrollTo); if (s && s.scrollIntoView) { try { s.scrollIntoView({ block: 'start', behavior: U.reduceMotion ? 'auto' : 'smooth' }); } catch (e) { s.scrollIntoView(false); } } }, 60);
    } else {
      U.closePanel(sheet);
      scrim.hidden = true;
      btnMore.setAttribute('aria-expanded', 'false');
    }
  }
  btnMore.addEventListener('click', function () { U.haptic('toggle'); setSheet(sheet.open ? false : true); });
  btnStyle.addEventListener('click', function () { U.haptic('toggle'); setSheet(true, '#secTree'); });
  $('#sheetClose').addEventListener('click', function () { U.haptic('toggle'); setSheet(false); });
  scrim.addEventListener('click', function () { setSheet(false); });
  sheet.addEventListener('cancel', function () { setSheet(false); });
  // 下拉关闭：按住顶部把手往下拖
  (function () {
    const grab = sheet.querySelector('.sheet-head');
    let startY = 0, dy = 0, dragging = false;
    grab.addEventListener('pointerdown', function (e) { if (e.target.closest('button, a, input')) return; dragging = true; startY = e.clientY; dy = 0; grab.setPointerCapture(e.pointerId); });
    grab.addEventListener('pointermove', function (e) { if (!dragging) return; dy = Math.max(0, e.clientY - startY); sheet.style.transform = dy ? 'translateY(' + dy + 'px)' : ''; });
    grab.addEventListener('pointerup', function () { dragging = false; sheet.style.transform = ''; if (dy > 72) setSheet(false); });
    grab.addEventListener('pointercancel', function () { dragging = false; sheet.style.transform = ''; });
  })();

  /* ---------- 主题 / 造型 / 好物 ---------- */
  const themeList = $('#themeList'), treeList = $('#treeList'), propList = $('#propList'), themeSwatch = $('#themeSwatch');
  function makeChip(text, pressed, color) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip';
    U.setPressed(b, !!pressed);
    if (color) { const s = document.createElement('span'); s.className = 'swatch'; s.style.setProperty('--c', color); s.setAttribute('aria-hidden', 'true'); b.appendChild(s); }
    const c = document.createElement('span'); c.className = 'ico'; c.innerHTML = U.icon('check'); b.appendChild(c);
    b.appendChild(document.createTextNode(text));
    return b;
  }
  function syncThemeUi() {
    U.$$('button', themeList).forEach(function (b) { U.setPressed(b, b.dataset.theme === world.themeName); });
    if (themeSwatch) themeSwatch.style.setProperty('--c', XmasScene.hexCss(XmasScene.THEMES[world.themeName].accent));
  }
  XmasScene.THEME_KEYS.forEach(function (k) {
    const b = makeChip(XmasScene.THEMES[k].label, false, XmasScene.hexCss(XmasScene.THEMES[k].accent));
    b.dataset.theme = k;
    b.addEventListener('click', function () {
      U.haptic('toggle');
      world.setTheme(k);
      prefs.theme = k; U.prefs.set('theme', k);
      syncThemeUi();
      U.toast('主题：' + XmasScene.THEMES[k].label);
    });
    themeList.appendChild(b);
  });
  function syncTreeChips(active) {
    const cur = active || world.treeId;
    U.$$('button', treeList).forEach(function (b) { U.setPressed(b, b.dataset.tree === cur); });
  }
  function syncPropChips() {
    const cur = world.getProps();
    U.$$('button', propList).forEach(function (b) { U.setPressed(b, cur.indexOf(b.dataset.prop) >= 0); });
  }
  XmasScene.TREE_KEYS.forEach(function (k) {
    const b = makeChip(XmasScene.TREES[k].label, false);
    b.dataset.tree = k;
    b.addEventListener('click', function () {
      if (world.treeId === k) return;
      U.haptic('toggle');
      markInteract();
      saveDecor();
      syncTreeChips(k);
      world.setTree(k).then(function () {
        syncTreeChips(); syncPropChips(); syncThemeUi();
        world.setDecor(U.prefs.get(decorKey(k), []));
        frame();
      });
      prefs.tree = k; U.prefs.set('tree', k);
    });
    treeList.appendChild(b);
  });
  XmasScene.PROP_KEYS.forEach(function (k) {
    const b = makeChip(XmasScene.PROPS[k].label, false);
    b.className = 'chip multi'; b.dataset.prop = k;
    b.addEventListener('click', function () {
      U.haptic('toggle');
      markInteract();
      const cur = world.getProps();
      const i = cur.indexOf(k);
      if (i >= 0) cur.splice(i, 1); else cur.push(k);
      const ordered = XmasScene.PROP_KEYS.filter(function (x) { return cur.indexOf(x) >= 0; });
      world.setProps(ordered);
      prefs.props = ordered; U.prefs.set('props', ordered);
      syncPropChips();
      frame();                                  // 竖屏下两侧要给好物让位，取景重算
      if (i < 0 && ordered.length && !prefs.propTip) { prefs.propTip = true; U.prefs.set('propTip', true); U.toast('关掉面板后，按住好物拖动摆放，加一根手指转动调朝向', 2200); }
    });
    propList.appendChild(b);
  });

  // 好物拖乱了自己摆：清掉拖过的位置，回到默认摆位
  const btnPropReset = $('#btnPropReset');
  if (btnPropReset) btnPropReset.addEventListener('click', function () {
    U.haptic('toggle');
    const n = world.resetPropDrag ? world.resetPropDrag() : 0;
    prefs.propPos = {}; U.prefs.set('propPos', {});
    frame();
    U.toast(n ? '好物已恢复默认摆放' : '好物已经是默认摆放', 1400);
  });

  /* ---------- 自己挂装饰 ---------- */
  const dock = $('#dock'), tray = $('#tray');
  const syncDecorRow = U.scrollFade(tray.querySelector('.tray-decor'));   // 装饰种类多了窄屏要横滑：右缘渐隐提示后面还有
  let decorType = 'ballRed';
  function saveDecor() { U.prefs.set(decorKey(world.treeId), world.getDecor()); }
  function syncTray() {
    U.$$('.tray-btn[data-decor]', tray).forEach(function (b) { U.setPressed(b, b.dataset.decor === decorType); });
  }
  function setDecorMode(on) {
    world.setDecorMode(on, decorType);
    dock.hidden = on; tray.hidden = !on;
    document.body.classList.toggle('decor', on);
    if (on) {
      setSheet(false);
      if (syncDecorRow) syncDecorRow();
      showHint('点树枝挂上装饰 · 点已挂的摘下');
      U.toast('挑一颗装饰，点树枝挂上去', 2200);
    } else {
      saveDecor();
      showHint('');
      setTimeout(hideHint, 4000);
    }
  }
  U.$$('.tray-btn[data-decor]', tray).forEach(function (b) {
    b.addEventListener('click', function () {
      decorType = b.dataset.decor;
      world.setDecorMode(true, decorType);
      syncTray();
      U.haptic('toggle');
      showHint('点树枝挂上' + XmasScene.DECOR[decorType].label + ' · 点已挂的摘下');
    });
  });
  $('#decorUndo').addEventListener('click', function () { if (world.undoDecor()) { U.haptic('remove'); chime('prop'); } });
  $('#decorClear').addEventListener('click', function () {
    if (!world.decorCount()) { U.toast('还没有挂装饰'); return; }
    world.clearDecor(); U.haptic('remove'); U.toast('装饰已清空', 1200);
  });
  $('#decorDone').addEventListener('click', function () { U.haptic('toggle'); setDecorMode(false); U.toast('已保存这棵树的装饰', 1500); });
  $('#btnDecor').addEventListener('click', function () { U.haptic('toggle'); setDecorMode(true); });

  /* ---------- 开关 ---------- */
  function bindSwitch(id, initial, onChange) {
    const el = $(id);
    if (!el) return;
    el.checked = !!initial;
    el.addEventListener('change', function (e) { U.haptic('toggle'); onChange(e.target.checked); });
  }
  bindSwitch('#optRotate', !!prefs.rotate, function (on) {
    world.setAutoRotate(on);
    prefs.rotate = on; U.prefs.set('rotate', on);
  });
  bindSwitch('#optSnow', !!prefs.snow, function (on) {
    world.setSnow(on);
    prefs.snow = on; U.prefs.set('snow', on);
  });
  bindSwitch('#optMark', !!prefs.mark, function (on) {
    watermark = on;
    prefs.mark = on; U.prefs.set('mark', on);
    U.toast(on ? '成品将带 Merry Christmas 水印' : '成品水印已关闭', 1400);
  });
  bindSwitch('#optMusic', !!prefs.music, function (on) { musicArmed = false; setMusic(on, false); });
  if (U.hapticsSupported) {
    bindSwitch('#optHaptics', prefs.haptics, function (on) { prefs.haptics = on; U.prefs.set('haptics', on); });
  } else {
    const row = $('#rowHaptics');
    if (row) { row.hidden = true; }
  }

  $('#btnTheme').addEventListener('click', function () {
    U.haptic('toggle');
    const name = world.cycleTheme();
    prefs.theme = name; U.prefs.set('theme', name);
    syncThemeUi();
    U.toast('主题：' + XmasScene.THEMES[name].label);
    markInteract();
  });
  $('#btnClean').addEventListener('click', function () {
    U.haptic('toggle');
    setSheet(false);
    document.body.classList.add('clean');
    U.toast('轻触屏幕恢复界面', 1600);
  });

  function wmOpt() {
    return { color: XmasScene.hexCss(XmasScene.THEMES[world.themeName].accent) };
  }

  /* ---------- 拍照 ---------- */
  $('#btnPhoto').addEventListener('click', function () {
    markInteract();
    U.haptic('tap');
    renderNow(0);
    const src = renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const c2 = c.getContext('2d');
    c2.drawImage(src, 0, 0);
    if (watermark) U.drawWatermark(c2, c.width, c.height, wmOpt());
    U.canvasToBlob(c, 'image/png').then(function (blob) {
      if (!blob) { U.toast('导出失败，请重试'); return; }
      U.showResult(blob, { kind: 'photo', name: 'xmas-tree-' + Date.now() + '.png' });
    });
  });

  /* ---------- 录像 ---------- */
  const btnRec = $('#btnRec'), recLabel = $('#recLabel');
  let comp = null, compCtx = null, rec = null;

  function ensureComp() {
    const src = renderer.domElement;
    if (!comp) { comp = document.createElement('canvas'); compCtx = comp.getContext('2d'); }
    if (comp.width !== src.width || comp.height !== src.height) { comp.width = src.width; comp.height = src.height; }
  }
  function resetRecUi() {
    btnRec.classList.remove('rec-on');
    recLabel.textContent = '录像';
    $('#btnPhoto').classList.remove('recording');
  }
  function getRec() {
    if (rec) return rec;
    ensureComp();
    rec = new U.CanvasRecorder(comp, {
      fps: 30, maxMs: 15000,
      onTick: function (ms) { recLabel.textContent = '停止 ' + U.fmtSec(ms); },
      onError: function (err) {
        resetRecUi();
        U.toast('录像失败：' + ((err && err.message) || '浏览器不支持'));
      },
      onDone: function (blob, type) {
        resetRecUi();
        if (!blob || blob.size < 800) { U.toast('没有录到画面，请重试'); return; }
        const ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
        U.showResult(blob, { kind: 'video', name: 'xmas-tree-' + Date.now() + '.' + ext });
      }
    });
    return rec;
  }
  btnRec.addEventListener('click', function () {
    markInteract();
    if (rec && rec.active) { rec.stop(); return; }
    if (!window.MediaRecorder) { U.toast('当前浏览器不支持录像，请用系统浏览器打开'); return; }
    const r = getRec();
    r.mime = U.pickVideoMime(guard.fps() < 12);          // 低帧率时自动改用 WebM，避免录出空文件
    if (!r.mime) { U.toast('当前浏览器不支持录像（缺少编码器）'); return; }
    ensureComp();
    if (r.start()) {
      btnRec.classList.add('rec-on');
      $('#btnPhoto').classList.add('recording');
      recLabel.textContent = '停止 00:00';
      U.haptic('tap');
      U.toast('开始录像，最长 15 秒', 1600);
    }
  });

  /* ---------- 渲染循环 ---------- */
  let last = performance.now();
  const guard = U.fpsGuard(function () { downgrade(); }, { limit: 38 });
  function renderNow(dt) {
    const t = performance.now() / 1000;
    // 陀螺仪视差 / 空闲时的轻微摆动：都叠加在用户停下时的朝向上，不会把镜头拉回正面
    let swYaw = 0, swPitch = 0;
    if (gyro.on && gyro.hasData) {
      swYaw = gyro.yaw; swPitch = gyro.pitch;
    } else if (!gyro.on && pointers.size === 0 && (performance.now() - lastInteract > 2600) && !(rec && rec.active) && !U.reduceMotion) {
      swYaw = 0.10 * Math.sin(t * 0.55);
      swPitch = 0.022 * Math.sin(t * 0.4 + 0.6);
    }
    const k = 1 - Math.exp(-Math.max(dt, 0.001) * 9);
    view.yaw += (view.tYaw + swYaw - view.yaw) * k;
    view.pitch += (U.clamp(view.tPitch + swPitch, pitchMin(), pitchMax()) - view.pitch) * k;
    view.zoom += (view.tZoom - view.zoom) * k;

    const elev = U.clamp(view.elev + view.pitch, ELEV_MIN, ELEV_MAX);
    // 俯仰一变就按新仰角重新取景；镜头始终留在天幕里面
    if (!(Math.abs(elev - view.fitElev) <= 0.004)) {
      const f = computeFit(elev);
      view.fitElev = elev; view.fitDist = f.dist; view.fitDy = f.dy;
    }
    const dist = Math.min(view.fitDist / view.zoom, XmasScene.SKY_R * 0.8);
    camera.position.set(
      view.target.x + Math.sin(view.yaw) * Math.cos(elev) * dist,
      view.target.y + Math.sin(elev) * dist,
      view.target.z + Math.cos(view.yaw) * Math.cos(elev) * dist
    );
    camera.lookAt(view.target);
    camera.updateMatrixWorld();
    if (Math.abs(view.fitDy - view.curDy) > 0.25) {       // 视口偏移：把画面往下压，给顶栏让位
      view.curDy = view.fitDy;
      if (Math.abs(view.fitDy) > 0.5) camera.setViewOffset(window.innerWidth, window.innerHeight, 0, view.fitDy, window.innerWidth, window.innerHeight);
      else camera.clearViewOffset();
    }

    world.update(dt, t, camera);
    if (selProp) positionRotRing();   // 选中小景的旋转环跟着它走（小景会弹跳、镜头会动）
    if (composer) composer.render(); else renderer.render(world.scene, camera);

    if (rec && rec.active) {
      ensureComp();
      compCtx.drawImage(renderer.domElement, 0, 0);
      if (watermark) U.drawWatermark(compCtx, comp.width, comp.height, wmOpt());
    }
  }

  /* 运行中自适应：持续掉帧就逐级降配（关发光 → 降像素比 → 关阴影 / 减粒子） */
  function downgrade() {
    if (!U.perf.downgrade()) return;
    quality = U.perf.cfg();
    renderer.setPixelRatio(U.perf.maxDpr());
    if (bloomPass) bloomPass.enabled = quality.bloom;
    world.setQuality(quality);
    document.body.classList.toggle('tier-low', U.perf.tier() === 'low');
    resize();
    console.info('[perf] 帧率偏低，降配到', U.perf.tier());
  }

  function loop(now) {
    requestAnimationFrame(loop);
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.05, rawDt);
    last = now;
    if (ready) {
      renderNow(dt);
      guard.frame(rawDt, now);
    }
  }

  /* ---------- 启动 ---------- */
  let ready = false;
  resize();
  buildComposer();
  syncThemeUi();
  syncTreeChips(); syncPropChips(); syncTray();
  if (prefs.motion && !U.motionPermissionNeeded) startMotion(true);
  syncMusicUi();
  world.readyPromise.then(function () {
    resize();
    syncTreeChips(); syncPropChips();
    world.setDecor(U.prefs.get(decorKey(world.treeId), []));
    world.popIn();
    U.setProgress(1);
    ready = true;
    guard.reset();
    setTimeout(function () {
      const l = $('#loading');
      if (l) { l.classList.add('hide'); setTimeout(function () { l.remove(); }, 700); }
    }, 250);
    hintTimer = setTimeout(hideHint, 12000);
  }).catch(function (err) {
    console.error(err);
    U.toast('加载失败，请刷新重试', 3000);
  });

  window.__naked.capturePhoto = function () { $('#btnPhoto').click(); };
  window.__naked.toggleRec = function () { btnRec.click(); };
  window.__naked.setMusic = setMusic;
  window.__naked.tapAt = tapAt;
  window.__naked.prefs = prefs;
  window.__naked.getRec = function () { return rec; };
  window.__naked.view = view;
  window.__naked.layoutProps = layoutProps;
  window.__naked.isPortrait = isPortrait;
  window.__naked.setDecorMode = setDecorMode;
  requestAnimationFrame(function (now) { last = now; loop(now); });
})();
