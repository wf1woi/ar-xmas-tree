/* ar-app.js — 真实 AR 页
 * 摄像头实景 + AR.js 标记追踪（pattern-hiro.patt）：树“长”在桌面标记卡上
 * 未识别 / 离开标记卡时自动切为手动摆放（单指移动、双指缩放 + 旋转、双击复位）
 * 拍照 / 录像：2D 画布合成实景帧 + 透明 3D 画布 → 预览 → 分享 / 保存
 * 交互：点树摇晃 / 点星星 / 点礼物 / 点地面烟花 / 长按许愿灯 / 摇一摇雪暴 / 触感反馈 / 自己挂装饰
 */
(function () {
  'use strict';
  const $ = U.$;
  U.hydrateIcons();

  const HOLD_MS = 500;
  const root = document.documentElement;
  const cssPx = function (name) { return parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0; };
  const decorKey = function (treeId) { return 'decor.' + treeId; };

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
    mark: U.prefs.get('mark', true),
    music: U.prefs.get('music', false),
    haptics: U.prefs.get('haptics', true),
    motion: U.prefs.get('motion', false)
  };
  let watermark = !!prefs.mark;
  let musicOn = false;
  let musicArmed = !!prefs.music;

  const arStage = $('#arStage');
  const glCanvas = $('#arGL');

  const state = {
    phase: 'idle',        // idle | starting | running
    engine: 'none',       // none | arjs | manual
    tracked: false,
    everTracked: false,
    userDragged: false,
    torchOn: false,
    torchAvailable: false,
    errShown: false,
    startedAt: 0
  };

  let cameraStream = null;
  let video = null;
  let arToolkitSource = null, arToolkitContext = null, arMarkerControls = null;
  const arProj = new THREE.Matrix4(), arProjInv = new THREE.Matrix4();
  let lastTrackedToastAt = 0;

  /* ---------- 渲染器 / 相机 / 场景 ---------- */
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  document.body.classList.toggle('tier-low', U.perf.tier() === 'low');

  // AR.js 驱动的相机（矩阵由 AR.js 写入，matrixAutoUpdate 必须关闭）
  const camera = new THREE.Camera();
  camera.matrixAutoUpdate = false;

  // 手动摆放用的普通透视相机
  const manualCam = new THREE.PerspectiveCamera(55, 0.75, 0.05, 60);
  const MAN_FOV_TAN = Math.tan(55 * Math.PI / 360);

  const world = XmasScene.create({ mode: 'ar', camera: camera, renderer: renderer, autoRotate: false, snow: !!prefs.snow, theme: prefs.theme, tree: prefs.tree, props: prefs.props || undefined });
  world.anchor.position.set(0, 0, 0);
  { const pd = U.prefs.get('propPos', null); if (pd && typeof pd === 'object') world.setPropDrag(pd); }     // 上次拖动摆放好物的位置（和裸眼 3D 页共用）

  const view = { rect: null, canvasRect: null };

  // 手动摆放参数（世界单位，标记卡边长 = 1）；dist 由布局根据视口比例计算
  const MAN_DEFAULT = { x: 0, y: 0, z: 0, rotY: 0, scale: 1, dist: 2.7 };
  let man = Object.assign({}, MAN_DEFAULT);

  /* ---------- 提示 / 加载遮罩 ---------- */
  const overlay = $('#overlay');
  function showOverlay(kind, msg) {
    overlay.style.display = 'grid';
    overlay.classList.remove('hide');
    if (kind === 'loading') {
      overlay.innerHTML = '<div class="bauble" aria-hidden="true"><span class="loop"></span><span class="cap"></span><span class="ball"><span class="fill" style="--p:.4"></span></span></div><p role="status">' + (msg || '正在准备…') + '</p>';
      return;
    }
    if (kind === 'error') {
      overlay.innerHTML =
        '<div class="start-card" role="alert">' +
          '<h2>无法开启相机</h2>' +
          '<p>' + (msg || '未知错误') + '</p>' +
          '<button class="btn btn-primary btn-lg" id="ovRetry" type="button">重试</button>' +
          '<div class="start-links"><a href="naked3d.html">先看裸眼 3D 版</a><a href="index.html">返回首页</a></div>' +
        '</div>';
      U.hydrateIcons(overlay);
      $('#ovRetry').addEventListener('click', startAR);
      return;
    }
    overlay.innerHTML =
      '<div class="start-card">' +
        '<h2>把圣诞树放到你的桌面上</h2>' +
        '<ol class="start-steps">' +
          '<li><span class="n" aria-hidden="true">1</span><span>允许使用<b>后置摄像头</b>，手机对准桌面</span></li>' +
          '<li><span class="n" aria-hidden="true">2</span><span>打印一张<a href="marker.html" target="_blank" rel="noopener">标记卡</a>平放桌上，树会稳稳长在卡片上</span></li>' +
          '<li><span class="n" aria-hidden="true">3</span><span>没有卡片也能直接<b>拖动屏幕</b>，把树摆到想放的位置</span></li>' +
        '</ol>' +
        '<button class="btn btn-primary btn-lg" id="ovStart" type="button"><span class="ico" data-ico="camera"></span>开启相机</button>' +
        '<div class="start-links"><a href="naked3d.html">先看裸眼 3D 版</a><a href="index.html">返回首页</a></div>' +
        '<p class="start-note">需要 https 访问；首次会请求摄像头权限</p>' +
      '</div>';
    U.hydrateIcons(overlay);
    $('#ovStart').addEventListener('click', startAR);
  }
  function hideOverlay() {
    overlay.classList.add('hide');
    setTimeout(function () { overlay.style.display = 'none'; }, 500);
  }
  showOverlay('start');
  if (!window.isSecureContext) {
    showOverlay('error', '当前页面不是安全来源（https / localhost），浏览器会禁止调用摄像头。请部署到 https 静态托管后再打开。');
  }

  /* ---------- 状态胶囊 / 提示 ---------- */
  const modePill = $('#modePill'), modeText = $('#modeText'), arFrame = $('#arFrame'), centerTip = $('#centerTip'), hintEl = $('#hint');
  let pillAt = 0;
  const HINT_DEFAULT = hintEl ? hintEl.textContent : '';
  function hideHint() { if (hintEl) hintEl.style.opacity = '0'; }
  function showHint(text) { if (hintEl) { hintEl.textContent = text || HINT_DEFAULT; hintEl.style.opacity = '1'; } }
  function markInteract() { hideHint(); }

  function setPill(cls, text) {
    modePill.className = 'status ' + (cls || '');
    if (modeText.textContent !== text) modeText.textContent = text;
  }
  function updateHud(now) {
    if (now - pillAt < 150) return;
    pillAt = now;
    const runAge = now - state.startedAt;
    if (state.tracked) {
      setPill('lock', '已锁定 · 树在标记卡上');
      arFrame.classList.remove('show');
    } else if (state.engine === 'manual') {
      setPill('', '手动摆放 · 拖动屏幕移动');
      arFrame.classList.remove('show');
    } else if (state.everTracked) {
      setPill('warn', '标记卡离开画面 · 已切回手动');
      arFrame.classList.remove('show');
    } else {
      setPill('warn', '寻找标记卡 · 也可直接拖动');
      arFrame.classList.toggle('show', !state.userDragged && runAge < 20000);
    }
    const showTip = !state.tracked && !state.everTracked && state.engine !== 'manual' && !state.userDragged && runAge < 14000;
    centerTip.classList.toggle('hide', !showTip);
    if (state.userDragged || state.everTracked || state.engine === 'manual') hideHint();
  }

  /* ---------- 铃声 / 触感 ---------- */
  function chime(kind) { if (musicOn && window.JingleBox) JingleBox.chime(kind); }
  function setMusic(on, silent) {
    if (on) {
      if (!window.JingleBox || !JingleBox.start()) {
        on = false;
        if (!silent) U.toast('当前浏览器不支持音频合成');
      } else if (!silent) U.toast('铃声已开启 · 点一下屏幕听听');
    } else if (window.JingleBox) {
      JingleBox.stop();
      if (!silent) U.toast('铃声已关闭', 1200);
    }
    musicOn = on;
    prefs.music = on;
    U.prefs.set('music', on);
    U.setPressed($('#btnMusic'), on);
    const ico = $('#btnMusic .ico'); if (ico) ico.innerHTML = U.icon(on ? 'volume-on' : 'volume-off');
    const sw = $('#optMusic'); if (sw) sw.checked = on;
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
  const HAPTIC_BY_KIND = { star: 'star', gift: 'gift', prop: 'gift', tree: 'tap', ground: 'tap', decorPlace: 'place', decorRemove: 'remove' };
  const CHIME_BY_KIND = { star: 'star', gift: 'gift', prop: 'prop', tree: 'tree', ground: 'ground', decorPlace: 'gift', decorRemove: 'prop' };

  /* ---------- 摇一摇雪暴 ---------- */
  let shakeWatch = null, lastShakeAt = 0;
  function onShake() {
    const now = performance.now();
    if (now - lastShakeAt < 1500 || world.isDecorMode()) return;
    lastShakeAt = now;
    world.gust(1.3);
    U.haptic('shake');
    chime('gust');
    U.toast('摇出一阵雪暴', 1300);
  }
  function startShake(silent) {
    if (!shakeWatch) shakeWatch = U.watchShake(onShake);
    prefs.motion = true; U.prefs.set('motion', true);
    const btn = $('#btnMotion'); if (btn) { U.setPressed(btn, true); btn.textContent = '已开启'; }
    if (!silent) U.toast('摇一摇已开启', 1400);
  }
  function stopShake(silent) {
    if (shakeWatch) { shakeWatch.stop(); shakeWatch = null; }
    prefs.motion = false; U.prefs.set('motion', false);
    const btn = $('#btnMotion'); if (btn) { U.setPressed(btn, false); btn.textContent = '开启'; }
    if (!silent) U.toast('摇一摇已关闭', 1200);
  }
  $('#btnMotion').addEventListener('click', function () {
    U.haptic('toggle');
    if (prefs.motion) { stopShake(false); return; }
    U.requestMotionPermission().then(function (ok) { if (ok) startShake(false); else U.toast('未授权运动传感器'); });
  });

  /* ---------- 启动相机 ---------- */
  async function startAR() {
    if (state.phase === 'starting' || state.phase === 'running') return;
    if (!window.isSecureContext) { showOverlay('error', '当前页面不是安全来源（https / localhost），浏览器会禁止调用摄像头。'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showOverlay('error', '当前浏览器不支持摄像头调用（getUserMedia）。请换用系统浏览器 / Chrome / Safari 打开。'); return;
    }
    state.phase = 'starting';
    showOverlay('loading', world.ready ? '正在启动相机…' : '正在布置圣诞树…');
    if (!world.ready) {
      await Promise.race([world.readyPromise, new Promise(function (r) { setTimeout(r, 6000); })]);
      if (state.phase !== 'starting') return;
      showOverlay('loading', '正在启动相机…');
    }
    const portrait = window.innerHeight >= window.innerWidth;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: portrait ? 480 : 640 },
          height: { ideal: portrait ? 640 : 480 }
        }
      });
    } catch (e) {
      state.phase = 'idle';
      let msg;
      const n = e && e.name;
      if (n === 'NotAllowedError' || n === 'SecurityError') msg = '摄像头权限被拒绝。请在浏览器地址栏的权限设置里允许摄像头，然后点重试。';
      else if (n === 'NotFoundError' || n === 'OverconstrainedError') msg = '没有找到可用的摄像头。';
      else if (n === 'NotReadableError') msg = '摄像头被其他应用占用，请关闭占用后重试。';
      else msg = '打开摄像头失败：' + ((e && e.message) || n || '未知错误');
      showOverlay('error', msg);
      return;
    }
    cameraStream = stream;
    try {
      const track = stream.getVideoTracks()[0];
      const cap = track && track.getCapabilities ? track.getCapabilities() : {};
      state.torchAvailable = !!cap.torch;
    } catch (e) { state.torchAvailable = false; }
    if (!state.torchAvailable) { const b = $('#btnTorch'); if (b) b.hidden = true; }

    // 让 AR.js 内部的 getUserMedia 直接复用这路已授权的流（同一路流便于补光 / 更快启动）
    try {
      const md = navigator.mediaDevices;
      const real = md.getUserMedia.bind(md);
      let handed = false;
      md.getUserMedia = function () {
        if (!handed) { handed = true; return Promise.resolve(stream); }
        return real.apply(md, arguments);
      };
    } catch (e) { /* ignore */ }

    bootTracker();
  }

  function bootTracker() {
    if (!window.THREEx || !THREEx.ArToolkitSource || !THREEx.ArToolkitContext || !THREEx.ArMarkerControls) {
      startManualEngine('追踪组件不可用，已切为手动摆放');
      return;
    }
    try {
      const portrait = window.innerHeight >= window.innerWidth;
      THREEx.ArToolkitContext.baseURL = './';
      arToolkitSource = new THREEx.ArToolkitSource({
        sourceType: 'webcam',
        sourceWidth: portrait ? 480 : 640,
        sourceHeight: portrait ? 640 : 480
      });
      arToolkitSource.init(function onReady() {
        const v = arToolkitSource.domElement;
        video = v;
        try { arStage.insertBefore(v, arStage.firstChild); } catch (e) { /* ignore */ }
        v.style.position = 'absolute';
        v.style.zIndex = '1';
        v.style.display = 'block';
        v.style.margin = '0';
        v.style.objectFit = 'fill';
        v.muted = true;
        try { v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); } catch (e) { /* ignore */ }
        try { const p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
        let started = false;
        const start = function () {
          if (started || state.engine !== 'none') return;
          started = true;
          initARContext();
        };
        if (v.readyState >= 2 && v.videoWidth) start(); else v.addEventListener('canplay', start);
        v.addEventListener('loadeddata', start);
        setTimeout(start, 2600);   // 兜底
      }, function onError(err) {
        startManualEngine('标记追踪启动失败，已切为手动摆放');
      });
    } catch (e) {
      startManualEngine('标记追踪不可用，已切为手动摆放');
    }
  }

  function initARContext() {
    if (state.engine !== 'none') return;
    const v = video;
    if (!v || !v.videoWidth) { setTimeout(initARContext, 200); return; }
    try {
      arToolkitContext = new THREEx.ArToolkitContext({
        cameraParametersUrl: 'assets/data/camera_para.dat',
        detectionMode: 'mono',
        maxDetectionRate: 30,
        canvasWidth: v.videoWidth,
        canvasHeight: v.videoHeight,
        patternRatio: 0.5
      });
      arToolkitContext.init(function onCompleted() {
        try {
          arMarkerControls = new THREEx.ArMarkerControls(arToolkitContext, camera, {
            type: 'pattern',
            patternUrl: 'assets/data/pattern-hiro.patt',
            size: 1,
            changeMatrixMode: 'cameraTransformMatrix'
          });
          arProj.copy(arToolkitContext.getProjectionMatrix());
          arProjInv.copy(arProj).invert();
          camera.projectionMatrix.copy(arProj);
          camera.projectionMatrixInverse.copy(arProjInv);
          state.engine = 'arjs';
          enterRunning();
        } catch (e) {
          startManualEngine('标记追踪初始化失败，已切为手动摆放');
        }
      });
    } catch (e) {
      startManualEngine('标记追踪初始化失败，已切为手动摆放');
    }
  }

  function ensureVideo() {
    if (video && video.videoWidth) return video;
    if (!cameraStream) return null;
    const v = document.createElement('video');
    v.autoplay = true; v.muted = true;
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
    v.srcObject = cameraStream;
    v.style.position = 'absolute'; v.style.zIndex = '1'; v.style.display = 'block';
    arStage.insertBefore(v, arStage.firstChild);
    try { const p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
    video = v;
    return v;
  }

  function startManualEngine(reason) {
    if (state.engine === 'manual' || state.engine === 'arjs') return;
    state.engine = 'manual';
    ensureVideo();
    enterRunning();
    if (reason) U.toast(reason, 2800);
  }

  function enterRunning() {
    state.phase = 'running';
    guard.reset();
    state.startedAt = performance.now();
    layout();
    hideOverlay();
    world.popIn();
    updateHud(performance.now());
    hintTimer = setTimeout(hideHint, 12000);
  }
  let hintTimer = 0;

  /* ---------- 布局 ----------
   * 视频：始终 cover 铺满视口（可裁剪，无黑边）
   * 3D 画布：
   *   - 标记追踪中：与视频使用完全相同的 cover 矩形（像素宽高比 = 视频宽高比），AR.js 投影矩阵与实景精确对齐；
   *   - 手动摆放中：画布 = 整个视口，虚拟相机按视口比例取景，树与光环落在顶栏与底栏之间。
   */
  function layout() {
    const R = { vw: window.innerWidth, vh: window.innerHeight, dx: 0, dy: 0, dw: 0, dh: 0, pr: 1 };
    const vw0 = (video && video.videoWidth) || 640, vh0 = (video && video.videoHeight) || 480;
    const s = Math.max(R.vw / vw0, R.vh / vh0);
    R.dw = vw0 * s; R.dh = vh0 * s;
    R.dx = (R.vw - R.dw) / 2; R.dy = (R.vh - R.dh) / 2;
    R.pr = U.perf.maxDpr();
    view.rect = R;

    if (video) {
      video.style.position = 'absolute';
      video.style.width = R.dw + 'px'; video.style.height = R.dh + 'px';
      video.style.left = R.dx + 'px'; video.style.top = R.dy + 'px';
      video.style.margin = '0'; video.style.objectFit = 'fill';
    }
    try {
      const cc = arToolkitContext && arToolkitContext.arController && arToolkitContext.arController.canvas;
      if (cc) {
        cc.style.position = 'absolute'; cc.style.width = R.dw + 'px'; cc.style.height = R.dh + 'px';
        cc.style.left = R.dx + 'px'; cc.style.top = R.dy + 'px'; cc.style.margin = '0';
      }
    } catch (e) { /* ignore */ }

    const aspect = R.vw / R.vh;
    const th = world.spec.treeH;
    const top = cssPx('--sat') + 64, bottom = cssPx('--sab') + 108;
    const usable = Math.max(0.45, (R.vh - top - bottom) / R.vh);
    const ringW = (world.frameRadius ? world.frameRadius() : world.spec.ringR * 1.06) * 2;
    man.dist = Math.max((th * 1.2 + 0.16) / (2 * MAN_FOV_TAN * usable), ringW * 1.04 / (2 * MAN_FOV_TAN * aspect));
    view.offsetY = (bottom - top) / 2;

    applyCanvasRect(!!state.tracked);
  }
  world.onLayout = function () { if (state.phase === 'running') layout(); };

  // 根据是否处于“标记追踪中”摆放 3D 画布
  function applyCanvasRect(tracked) {
    const R = view.rect;
    if (!R) return;
    let x, y, cw, ch;
    if (tracked) { x = R.dx; y = R.dy; cw = R.dw; ch = R.dh; }
    else { x = 0; y = 0; cw = R.vw; ch = R.vh; }
    glCanvas.style.position = 'absolute';
    glCanvas.style.width = cw + 'px'; glCanvas.style.height = ch + 'px';
    glCanvas.style.left = x + 'px'; glCanvas.style.top = y + 'px';
    glCanvas.style.margin = '0';
    renderer.setPixelRatio(R.pr);
    renderer.setSize(Math.max(2, Math.round(cw)), Math.max(2, Math.round(ch)), false);
    view.canvasRect = { x: x, y: y, w: cw, h: ch };
    manualCam.aspect = cw / ch;
    if (Math.abs(view.offsetY || 0) > 0.5 && ch === R.vh) manualCam.setViewOffset(cw, ch, 0, view.offsetY, cw, ch); else manualCam.clearViewOffset();
    manualCam.updateProjectionMatrix();
  }

  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (state.phase !== 'running') return;
      layout();
      try {
        if (arToolkitContext && arToolkitContext.arController) {
          arProj.copy(arToolkitContext.getProjectionMatrix());
          arProjInv.copy(arProj).invert();
        }
      } catch (e) { /* ignore */ }
    }, 160);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', function () { setTimeout(onResize, 300); });

  /* ---------- 手势：手动摆放 / 轻点互动 / 长按许愿灯 / 双击复位 ---------- */
  const pointers = new Map();
  let gesture = null;
  /* 拖动摆放好物：和裸眼 3D 页同一套（world.propAt / groundAt / dragProp，位置存在同一份偏好里）。
   * dragKey 是按住的那个好物，grabOff 是按下时它和手指在画面上的偏移（按住哪儿就从哪儿挪） */
  let dragKey = null, dragMoved = false, grabOff = { dx: 0, dy: 0 };
  // 拖着好物时落下第二根手指：进入「旋转好物」模式，双指转动调朝向（不缩放场景）
  let propRot = null;
  const camNow = function () { return state.tracked ? camera : manualCam; };
  function ndcAt(cx, cy) {
    const C = view.canvasRect || { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    return { nx: ((cx - C.x) / C.w) * 2 - 1, ny: -((cy - C.y) / C.h) * 2 + 1 };
  }
  function propGrabOffset(id, cx, cy) {
    const sp = world.propScreenPos(id, camNow()), C = view.canvasRect || { x: 0, y: 0 };
    return sp ? { dx: C.x + sp.x - cx, dy: C.y + sp.y - cy } : { dx: 0, dy: 0 };
  }
  function savePropDrag(feedback) {
    const d = world.getPropDrag ? world.getPropDrag() : {};
    prefs.propPos = d; U.prefs.set('propPos', d);
    if (!feedback) return;
    U.haptic('place');
    if (!prefs.propTip) { prefs.propTip = true; U.prefs.set('propTip', true); U.toast('摆放已记住 · 在「更多」里可以恢复默认', 2200); }
  }
  let tap = null;
  let lastTap = null;
  let lastPointerAt = 0;
  let lastGustAt = 0;
  let pressTimer = 0, pressRingTimer = 0, pressRAF = 0;
  const ring = $('#pressRing');
  // 与裸眼 3D 页相同的处理：iPhone 上的 Safari 在手指抬起后会补发一组「模拟鼠标」pointer 事件，
  // 手指事件之后的一小段时间里忽略鼠标类指针，免得一次点击被当成两次（双击复位抢在轻点前面）
  let lastTouchAt = -1e9;
  const COMPAT_MOUSE_MS = 700;
  function isCompatMouse(e) {
    if (e.pointerType !== 'mouse') {
      if (e.pointerType === 'touch') lastTouchAt = performance.now();
      return false;
    }
    return performance.now() - lastTouchAt < COMPAT_MOUSE_MS;
  }

  function worldPerPx() {
    return (2 * MAN_FOV_TAN * man.dist) / window.innerHeight;
  }
  function startGesture() {
    const ps = Array.from(pointers.values());
    if (ps.length === 1) {
      gesture = { type: 'drag', x: ps[0].x, y: ps[0].y };
    } else if (ps.length >= 2) {
      const a = ps[0], b = ps[1];
      gesture = {
        type: 'pinch',
        d: Math.hypot(a.x - b.x, a.y - b.y) || 1,
        ang: Math.atan2(b.y - a.y, b.x - a.x),
        cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
        scale0: man.scale, rot0: man.rotY, x0: man.x, y0: man.y
      };
    } else {
      gesture = null;
    }
  }
  /* 互动：按当前画布矩形换算出射线，命中 装饰 / 星星 / 礼物 / 好物 / 树 / 地面 */
  function tapAt(cx, cy) {
    const cam = state.tracked ? camera : manualCam;
    const C = view.canvasRect || { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    const nx = ((cx - C.x) / C.w) * 2 - 1;
    const ny = -((cy - C.y) / C.h) * 2 + 1;
    const hit = world.tap(nx, ny, cam);
    U.haptic(HAPTIC_BY_KIND[hit.kind] || 'tap');
    chime(CHIME_BY_KIND[hit.kind] || 'default');
    if (world.isDecorMode() && hit.kind !== 'decorPlace' && hit.kind !== 'decorRemove' && hit.kind !== 'tree') {
      U.toast('点树枝才能挂上装饰', 1400);
    }
    return hit;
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
    }, HOLD_MS);
  }
  function tryGust(speed) {
    const now = performance.now();
    if (speed < 0.7 || now - lastGustAt < 2100) return;
    lastGustAt = now;
    world.gust(1);
    U.haptic('gust');
    chime('gust');
    U.toast('雪花被甩起来了', 1100);
  }

  function onDown(e) {
    if (state.phase !== 'running' || isCompatMouse(e)) return;
    if (document.body.classList.contains('clean')) { document.body.classList.remove('clean'); U.toast('界面已恢复', 1200); return; }
    lastPointerAt = performance.now();
    markInteract();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, tm: performance.now() });
    try { arStage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pointers.size === 1) {
      tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false, used: false };
      // 按在好物上：这一下是拖动摆放（挪过 10px 才算拖），不挪整个场景、不出长按环；没挪动就松手照常算轻点
      const n0 = ndcAt(e.clientX, e.clientY);
      dragKey = !world.isDecorMode() && world.propAt ? world.propAt(n0.nx, n0.ny, camNow()) : null;
      if (dragKey) { dragMoved = false; grabOff = propGrabOffset(dragKey, e.clientX, e.clientY); } else startPress(tap);
    } else {
      cancelPress();
      // 正拖着好物时落下第二根手指：进入旋转好物模式，双指转动调朝向；否则是缩放场景
      if (dragKey) {
        const p = Array.from(pointers.values());
        propRot = { key: dragKey, a0: Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) };
        if (dragMoved) savePropDrag(false);
        dragKey = null; dragMoved = false;
        gesture = null;
        return;
      }
      dragKey = null; dragMoved = false;
      if (tap) tap.moved = true;
    }
    if (state.tracked) { gesture = null; return; }   // 已锁定标记卡时不参与手动摆放
    if (!state.userDragged) { state.userDragged = true; centerTip.classList.add('hide'); }
    if (dragKey) { gesture = null; return; }         // 拖的是好物，不是整个场景
    startGesture();
  }
  function onMove(e) {
    if (isCompatMouse(e)) return;
    const p = pointers.get(e.pointerId);
    if (!p) return;
    lastPointerAt = performance.now();
    const nowM = performance.now();
    const dtm = Math.max(8, nowM - p.tm);
    const spd = Math.hypot(e.clientX - p.x, e.clientY - p.y) / dtm;
    p.tm = nowM;
    // 旋转好物：双指转动调朝向，场景不动
    if (propRot && pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const arr = Array.from(pointers.values());
      const a = Math.atan2(arr[1].y - arr[0].y, arr[1].x - arr[0].x);
      let da = a - propRot.a0;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (world.rotateProp) world.rotateProp(propRot.key, da);
      propRot.a0 = a;
      return;
    }
    // 拖着好物：只挪好物，场景不动
    if (dragKey && tap && tap.id === e.pointerId) {
      p.x = e.clientX; p.y = e.clientY;
      if (!dragMoved && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) { dragMoved = true; U.haptic('tap'); }
      if (dragMoved) {
        const n1 = ndcAt(e.clientX + grabOff.dx, e.clientY + grabOff.dy);
        const g = world.groundAt(n1.nx, n1.ny, camNow());
        if (g) world.dragProp(dragKey, g);
      }
      return;
    }
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) { tap.moved = true; cancelPress(); }
    if (pointers.size === 1 && pointers.has(e.pointerId)) tryGust(spd);
    p.x = e.clientX; p.y = e.clientY;
    if (state.tracked || !gesture) return;
    const k = worldPerPx();
    const ps = Array.from(pointers.values());
    if (gesture.type === 'drag' && ps.length === 1) {
      man.x = U.clamp(man.x + (p.x - gesture.x) * k, -0.85, 0.85);
      man.y = U.clamp(man.y - (p.y - gesture.y) * k, -0.25, 0.98);
      gesture.x = p.x; gesture.y = p.y;
    } else if (gesture.type === 'pinch' && ps.length >= 2) {
      const a = ps[0], b = ps[1];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      man.scale = U.clamp(gesture.scale0 * d / gesture.d, 0.45, 2.4);
      man.rotY = gesture.rot0 - (ang - gesture.ang);
      man.x = U.clamp(gesture.x0 + (cx - gesture.cx) * k, -0.85, 0.85);
      man.y = U.clamp(gesture.y0 - (cy - gesture.cy) * k, -0.25, 0.98);
    }
  }
  function onUp(e) {
    if (isCompatMouse(e)) return;
    if (!pointers.has(e.pointerId)) return;
    const t = tap;
    pointers.delete(e.pointerId);
    // 旋转好物结束：记住朝向
    if (propRot) {
      if (pointers.size < 2) { savePropDrag(true); propRot = null; }
      return;
    }
    // 拖完好物：记下位置，这一次不算点按（没挪动的往下走，照常当轻点）
    if (dragKey && t && t.id === e.pointerId) {
      const moved = dragMoved;
      dragKey = null; dragMoved = false;
      if (moved) { cancelPress(); tap = null; lastTap = null; savePropDrag(true); gesture = null; return; }
    }
    const isTap = !!(t && t.id === e.pointerId && !t.moved && !t.used && e.type === 'pointerup'
      && performance.now() - t.t < 380 && pointers.size === 0);
    if (t && t.id === e.pointerId) { cancelPress(); tap = null; }
    if (isTap) {
      const now = performance.now();
      const isDouble = lastTap && now - lastTap.t < 320 && Math.hypot(t.x - lastTap.x, t.y - lastTap.y) < 32;
      lastTap = { x: t.x, y: t.y, t: now };
      // 只有「双击空白处」才复位摆放；连点地面是在连放烟花，不复位
      const onBlank = !!lastHit && now - lastHitAt < 340 && lastHit.kind === 'sky';
      if (isDouble && onBlank && !world.isDecorMode()) resetPlacement();
      else lastHit = tapAt(t.x, t.y), lastHitAt = now;
    }
    if (state.tracked) { gesture = null; return; }
    startGesture();
  }
  let lastHit = null, lastHitAt = 0;
  arStage.addEventListener('pointerdown', onDown);
  arStage.addEventListener('pointermove', onMove);
  arStage.addEventListener('pointerup', onUp);
  arStage.addEventListener('pointercancel', onUp);
  arStage.addEventListener('wheel', function (e) {
    if (state.phase !== 'running' || state.tracked) return;
    e.preventDefault();
    lastPointerAt = performance.now();
    man.scale = U.clamp(man.scale * (e.deltaY > 0 ? 0.925 : 1.08), 0.45, 2.4);
  }, { passive: false });

  function resetPlacement() {
    man = Object.assign({}, MAN_DEFAULT);
    world.popIn();
    lastTap = null;
    U.haptic('toggle');
    U.toast('已复位', 1200);
  }
  $('#btnReset').addEventListener('click', function () { if (state.phase === 'running') resetPlacement(); });

  /* ---------- 每帧更新 ---------- */
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const camProxy = { quaternion: _q };
  let lastT = performance.now();
  const guard = U.fpsGuard(function () { downgrade(); }, { limit: 34 });

  function tick(now) {
    requestAnimationFrame(tick);
    const rawDt = (now - lastT) / 1000;
    const dt = Math.min(0.05, rawDt);
    lastT = now;
    if (state.phase !== 'running' || document.hidden) return;
    try {
      renderFrame(dt, now);
    } catch (e) {
      if (!state.errShown) {
        state.errShown = true;
        console.error(e);
        U.toast('运行异常：' + ((e && e.message) || e), 3000);
      }
    }
    updateHud(now);
    guard.frame(rawDt, now);
  }
  function downgrade() {
    if (!U.perf.downgrade()) return;
    world.setQuality(U.perf.cfg());
    document.body.classList.toggle('tier-low', U.perf.tier() === 'low');
    applyCanvasRect(!!state.tracked);
  }

  function renderFrame(dt, now) {
    const t = now / 1000;
    let tracked = false;
    if (state.engine === 'arjs' && arToolkitContext && arToolkitSource && arToolkitSource.ready) {
      try { arToolkitContext.update(video); } catch (e) { /* 单帧识别失败忽略 */ }
      tracked = !!camera.visible;
    }

    if (tracked) {
      if (!state.tracked) {
        state.tracked = true;
        state.everTracked = true;
        applyCanvasRect(true);
        pointers.clear(); gesture = null;
        if (now - lastTrackedToastAt > 2500) {
          lastTrackedToastAt = now;
          U.haptic('star');
          U.toast('识别成功 · 圣诞树已长在标记卡上');
        }
      }
      // 锚点回到标记卡原点（位姿全部由 AR.js 写入 camera.matrixWorld）
      world.anchor.position.set(0, 0, 0);
      world.anchor.rotation.set(0, 0, 0);
      world.anchor.scale.setScalar(1);
      world.setAutoRotate(false);
      camera.projectionMatrix.copy(arProj);
      camera.projectionMatrixInverse.copy(arProjInv);
      // AR.js 把位姿写进 camera.matrix（本地矩阵），这里同步到 matrixWorld（相机无父节点，二者相等）
      camera.matrixWorld.copy(camera.matrix);
      camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
      _m4.extractRotation(camera.matrixWorld);
      _q.setFromRotationMatrix(_m4);
      world.update(dt, t, camProxy);
      renderer.render(world.scene, camera);
    } else {
      if (state.tracked) {
        state.tracked = false;
        applyCanvasRect(false);
        if (state.everTracked) U.toast('标记卡离开画面 · 已切回手动摆放', 2000);
      }
      world.anchor.position.set(man.x, man.y, man.z);
      world.anchor.rotation.set(0, man.rotY, 0);
      world.anchor.scale.setScalar(man.scale);
      // 空闲时缓慢自转，便于观赏
      const idle = now - lastPointerAt > 2600 && !(rec && rec.active);
      world.setAutoRotate(idle);
      manualCam.position.set(0, 0.62, man.dist);
      manualCam.lookAt(0, world.spec.treeH * 0.5, 0);
      manualCam.updateMatrixWorld(true);
      camProxy.quaternion.copy(manualCam.quaternion);
      world.update(dt, t, camProxy);
      renderer.render(world.scene, manualCam);
    }
    if (rec && rec.active) {
      composite(recCtx, recW, recH);
    }
  }

  /* ---------- 合成：实景帧 + 透明 3D 画布 → 2D 画布（导出当前视口所见） ---------- */
  function composite(ctx, outW, outH) {
    const R = view.rect;
    if (!R) return;
    const vsx = Math.max(0, -R.dx), vsy = Math.max(0, -R.dy), vsw = R.vw, vsh = R.vh;
    let drewVideo = false;
    try {
      if (video && video.readyState >= 2 && video.videoWidth) {
        const kx = video.videoWidth / R.dw, ky = video.videoHeight / R.dh;
        ctx.drawImage(video, vsx * kx, vsy * ky, vsw * kx, vsh * ky, 0, 0, outW, outH);
        drewVideo = true;
      }
    } catch (e) { drewVideo = false; }
    if (!drewVideo) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, outW, outH); }
    const c = renderer.domElement, C = view.canvasRect;
    if (!C || !c.width) return;
    const cr = c.width / C.w;
    const csx = Math.max(0, -C.x * cr), csy = Math.max(0, -C.y * cr);
    ctx.drawImage(c, csx, csy, R.vw * cr, R.vh * cr, 0, 0, outW, outH);
    if (watermark) U.drawWatermark(ctx, outW, outH, { color: XmasScene.hexCss(XmasScene.THEMES[world.themeName].accent) });
  }

  /* ---------- 拍照 ---------- */
  const pad = n => (n < 10 ? '0' + n : '' + n);
  function stamp() {
    const d = new Date();
    return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds());
  }
  function takePhoto() {
    if (state.phase !== 'running' || !view.rect) { U.toast('相机还没准备好'); return; }
    U.haptic('tap');
    renderFrame(0.016, performance.now());        // 先渲染最新一帧到画布缓冲
    const R = view.rect;
    let scale = 2;
    if (Math.max(R.vw, R.vh) * scale > 2000) scale = 2000 / Math.max(R.vw, R.vh);
    const W = Math.max(2, Math.round(R.vw * scale)), H = Math.max(2, Math.round(R.vh * scale));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    composite(c.getContext('2d'), W, H);
    U.canvasToBlob(c, 'image/png').then(function (blob) {
      if (!blob) { U.toast('导出失败，请重试'); return; }
      U.showResult(blob, { kind: 'photo', name: 'ar-xmas-' + stamp() + '.png' });
    });
  }
  $('#btnPhoto').addEventListener('click', takePhoto);

  /* ---------- 录像 ---------- */
  const btnRec = $('#btnRec'), recLabel = $('#recLabel');
  let rec = null, recCanvas = null, recCtx = null, recW = 0, recH = 0;

  function ensureRecCanvas() {
    const R = view.rect;
    let scale = Math.min(2, 1280 / Math.max(R.vw, R.vh));
    recW = Math.max(2, Math.round(R.vw * scale)); recH = Math.max(2, Math.round(R.vh * scale));
    if (!recCanvas) { recCanvas = document.createElement('canvas'); recCtx = recCanvas.getContext('2d'); }
    recCanvas.width = recW; recCanvas.height = recH;
  }
  function resetRecUi() {
    btnRec.classList.remove('rec-on');
    recLabel.textContent = '录像';
    $('#btnPhoto').classList.remove('recording');
  }
  function getRecorder() {
    if (rec) return rec;
    ensureRecCanvas();
    rec = new U.CanvasRecorder(recCanvas, {
      fps: 30, maxMs: 15000, bitrate: 5000000,
      onTick: function (ms) { recLabel.textContent = '停止 ' + U.fmtSec(ms); },
      onError: function (err) { resetRecUi(); U.toast('录像失败：' + ((err && err.message) || '浏览器不支持')); },
      onDone: function (blob, type) {
        resetRecUi();
        if (!blob || blob.size < 1200) { U.toast('没有录到画面，请重试'); return; }
        const ext = type.indexOf('mp4') >= 0 ? 'mp4' : 'webm';
        U.showResult(blob, { kind: 'video', name: 'ar-xmas-' + stamp() + '.' + ext });
      }
    });
    return rec;
  }
  btnRec.addEventListener('click', function () {
    if (state.phase !== 'running') { U.toast('相机还没准备好'); return; }
    if (rec && rec.active) { rec.stop(); return; }
    if (!window.MediaRecorder) { U.toast('当前浏览器不支持录像，请用系统浏览器打开'); return; }
    if (state.engine === 'arjs' && arToolkitContext && arToolkitSource && arToolkitSource.ready) {
      try { arToolkitContext.update(video); } catch (e) { /* ignore */ }
    }
    const r = getRecorder();
    r.mime = U.pickVideoMime(guard.fps() < 12);          // 低帧率时自动改用 WebM，避免录出空文件
    if (!r.mime) { U.toast('当前浏览器不支持录像（缺少编码器）'); return; }
    ensureRecCanvas();
    renderFrame(0.016, performance.now());
    if (r.start()) {
      btnRec.classList.add('rec-on');
      $('#btnPhoto').classList.add('recording');
      recLabel.textContent = '停止 00:00';
      U.haptic('tap');
      U.toast('开始录像，最长 15 秒', 1600);
    }
  });

  /* ---------- 补光 ---------- */
  const btnTorch = $('#btnTorch');
  btnTorch.addEventListener('click', function () {
    U.haptic('toggle');
    if (!state.torchAvailable) { U.toast('当前设备不支持手电筒补光'); return; }
    try {
      const track = cameraStream && cameraStream.getVideoTracks()[0];
      if (!track) return;
      const next = !state.torchOn;
      Promise.resolve(track.applyConstraints({ advanced: [{ torch: next }] })).then(function () {
        state.torchOn = next;
        U.setPressed(btnTorch, next);
        U.toast(next ? '补光灯已开' : '补光灯已关', 1400);
      }).catch(function () { U.toast('手电筒切换失败（设备可能不支持）'); });
    } catch (e) { U.toast('手电筒切换失败'); }
  });

  /* ---------- 面板（设置 · 标记卡） ---------- */
  const sheet = $('#markerSheet'), scrim = $('#scrim'), btnMarker = $('#btnMarker');
  function setSheet(open) {
    if (open) {
      U.openPanel(sheet);
      scrim.hidden = false;
      btnMarker.setAttribute('aria-expanded', 'true');
      hideHint();
    } else {
      U.closePanel(sheet);
      scrim.hidden = true;
      btnMarker.setAttribute('aria-expanded', 'false');
    }
  }
  btnMarker.addEventListener('click', function () { U.haptic('toggle'); setSheet(!sheet.open); });
  $('#markerSheetClose').addEventListener('click', function () { U.haptic('toggle'); setSheet(false); });
  scrim.addEventListener('click', function () { setSheet(false); });
  sheet.addEventListener('cancel', function () { setSheet(false); });

  function makeChip(text, pressed, color) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip';
    U.setPressed(b, !!pressed);
    if (color) { const s = document.createElement('span'); s.className = 'swatch'; s.style.setProperty('--c', color); s.setAttribute('aria-hidden', 'true'); b.appendChild(s); }
    const c = document.createElement('span'); c.className = 'ico'; c.innerHTML = U.icon('check'); b.appendChild(c);
    b.appendChild(document.createTextNode(text));
    return b;
  }
  const themeList = $('#themeList'), treeList = $('#treeList'), propList = $('#propList');
  function syncThemeChips() {
    U.$$('button', themeList).forEach(function (b) { U.setPressed(b, b.dataset.theme === world.themeName); });
  }
  XmasScene.THEME_KEYS.forEach(function (k) {
    const b = makeChip(XmasScene.THEMES[k].label, false, XmasScene.hexCss(XmasScene.THEMES[k].accent));
    b.dataset.theme = k;
    b.addEventListener('click', function () {
      U.haptic('toggle');
      world.setTheme(k);
      prefs.theme = k; U.prefs.set('theme', k);
      syncThemeChips();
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
  function saveDecor() { U.prefs.set(decorKey(world.treeId), world.getDecor()); }
  XmasScene.TREE_KEYS.forEach(function (k) {
    const b = makeChip(XmasScene.TREES[k].label, false);
    b.dataset.tree = k;
    b.addEventListener('click', function () {
      if (world.treeId === k) return;
      U.haptic('toggle');
      saveDecor();
      syncTreeChips(k);
      world.setTree(k).then(function () {
        syncTreeChips(); syncPropChips(); syncThemeChips();
        world.setDecor(U.prefs.get(decorKey(k), []));
        if (state.phase === 'running') layout();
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
      const cur = world.getProps();
      const i = cur.indexOf(k);
      if (i >= 0) cur.splice(i, 1); else cur.push(k);
      const ordered = XmasScene.PROP_KEYS.filter(function (x) { return cur.indexOf(x) >= 0; });
      world.setProps(ordered);
      prefs.props = ordered; U.prefs.set('props', ordered);
      syncPropChips();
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
    if (world.layoutProps) world.layoutProps(null, false);
    U.toast(n ? '好物已恢复默认摆放' : '好物已经是默认摆放', 1400);
  });

  /* ---------- 自己挂装饰 ---------- */
  const dock = $('#dock'), tray = $('#tray');
  const syncDecorRow = U.scrollFade(tray.querySelector('.tray-decor'));   // 装饰种类多了窄屏要横滑：右缘渐隐提示后面还有
  let decorType = 'ballRed';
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
    if (row) row.hidden = true;
  }

  /* ---------- 启动 ---------- */
  world.readyPromise.then(function () {
    syncTreeChips(); syncPropChips(); syncThemeChips(); syncTray();
    world.setDecor(U.prefs.get(decorKey(world.treeId), []));
    if (state.phase === 'running') layout();
  });
  syncTreeChips(); syncPropChips(); syncThemeChips(); syncTray();
  if (prefs.motion && !U.motionPermissionNeeded) startShake(true);
  const optMusic = $('#optMusic'); if (optMusic) optMusic.checked = !!prefs.music;
  window.__ar = {
    state: state, world: world, camera: camera, manualCam: manualCam, renderer: renderer,
    start: startAR, takePhoto: takePhoto, reset: resetPlacement, man: function () { return man; },
    prefs: prefs, setMusic: setMusic, tapAt: tapAt, setDecorMode: setDecorMode
  };
  requestAnimationFrame(function (now) { lastT = now; tick(now); });
})();
