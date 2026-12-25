/* ar-app.js — 真实 AR 页
 * 摄像头实景 + AR.js 标记追踪（pattern-hiro.patt）：树“长”在桌面标记卡上
 * 未识别 / 离开标记卡时自动切为手动摆放（单指移动、双指缩放 + 旋转）
 * 拍照 / 录像：2D 画布合成实景帧 + 透明 3D 画布 → 预览 → 分享 / 保存
 */
(function () {
  'use strict';
  const $ = U.$;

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
    music: U.prefs.get('music', false)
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
    lockedToastAt: 0,
    lostAt: 0,
    torchOn: false,
    torchAvailable: false,
    errShown: false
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

  // AR.js 驱动的相机（矩阵由 AR.js 写入，matrixAutoUpdate 必须关闭）
  const camera = new THREE.Camera();
  camera.matrixAutoUpdate = false;

  // 手动摆放用的普通透视相机
  const manualCam = new THREE.PerspectiveCamera(55, 0.75, 0.05, 60);
  const MAN_FOV_TAN = Math.tan(55 * Math.PI / 360);

  const world = XmasScene.create({ mode: 'ar', camera: camera, autoRotate: false, snow: !!prefs.snow, theme: prefs.theme, tree: prefs.tree, props: prefs.props || undefined });
  world.anchor.position.set(0, 0, 0);

  const view = { rect: null, canvasRect: null };

  // 手动摆放参数（世界单位，标记卡边长 = 1）；dist 由布局根据视口比例计算
  const MAN_DEFAULT = { x: 0, y: 0, z: 0, rotY: 0, scale: 1, dist: 2.7 };
  let man = Object.assign({}, MAN_DEFAULT);

  /* ---------- 提示 / 加载遮罩 ---------- */
  let overlay = document.createElement('div');
  overlay.className = 'loading';
  document.body.appendChild(overlay);

  function showOverlay(kind, msg) {
    overlay.style.display = 'flex';
    overlay.classList.remove('hide');
    if (kind === 'loading') {
      overlay.innerHTML = '<div class="ring"></div><div>' + (msg || '正在启动相机…') + '</div>';
      return;
    }
    if (kind === 'error') {
      overlay.innerHTML =
        '<div class="start-card">' +
          '<h2>无法开启相机</h2>' +
          '<p>' + (msg || '未知错误') + '</p>' +
          '<button class="start-btn" id="ovRetry" type="button">重试</button>' +
          '<div class="start-links"><a href="naked3d.html">先看裸眼 3D 版 →</a><a href="index.html">返回首页</a></div>' +
        '</div>';
      $('#ovRetry').addEventListener('click', startAR);
      return;
    }
    overlay.innerHTML =
      '<div class="start-card">' +
        '<div class="start-kicker">REALITY · AR</div>' +
        '<h2>把圣诞树“放”到你的桌面上</h2>' +
        '<div class="start-steps">' +
          '<div class="st"><em>1</em><span>允许使用后置摄像头，手机对准桌面</span></div>' +
          '<div class="st"><em>2</em><span>打印一张<a href="marker.html" target="_blank" rel="noopener">标记卡</a>平放桌上，树会稳稳长在卡片上</span></div>' +
          '<div class="st"><em>3</em><span>没有卡片也能直接拖动屏幕，把树摆到想放的位置</span></div>' +
        '</div>' +
        '<button class="start-btn" id="ovStart" type="button">开启相机 · 开始 AR</button>' +
        '<div class="start-links"><a href="naked3d.html">先看裸眼 3D 版 →</a><a href="index.html">返回首页</a></div>' +
        '<div class="start-note">需用 https 或 localhost 打开；首次会请求摄像头权限</div>' +
      '</div>';
    $('#ovStart').addEventListener('click', startAR);
  }
  function hideOverlay() {
    overlay.classList.add('hide');
    setTimeout(function () { overlay.style.display = 'none'; }, 500);
  }
  showOverlay('start');
  if (!window.isSecureContext) {
    showOverlay('error', '当前页面不是安全来源（https / localhost），浏览器会禁止调用摄像头。请把整个 ar-xmas 文件夹部署到任意 https 静态托管后再打开。');
  }

  /* ---------- 模式胶囊 / 顶部状态 ---------- */
  const modePill = $('#modePill'), modeText = $('#modeText'), arFrame = $('#arFrame'), centerTip = $('#centerTip'), hintEl = $('#hint');
  let pillAt = 0, tipHidden = false;
  function hideHint() { if (hintEl) hintEl.style.opacity = '0'; }

  function setPill(cls, text) {
    modePill.className = 'pill live ' + (cls || '');
    modeText.textContent = text;
  }
  function updateHud(now) {
    if (now - pillAt < 150) return;
    pillAt = now;
    const runAge = now - state.startedAt;
    if (state.tracked) {
      setPill('lock', '已锁定 · 树在标记卡上');
      arFrame.classList.remove('show');
    } else if (state.engine === 'manual') {
      setPill('', '手动摆放 · 拖动屏幕放置');
      arFrame.classList.remove('show');
    } else if (state.everTracked) {
      setPill('warn', '标记卡离开画面 · 手动摆放中');
      arFrame.classList.remove('show');
    } else {
      setPill('warn', '寻找标记卡 · 也可先手动摆放');
      arFrame.classList.toggle('show', !state.userDragged && runAge < 20000);
    }
    const showTip = !state.tracked && !state.everTracked && state.engine !== 'manual' && !state.userDragged && runAge < 16000;
    centerTip.classList.toggle('hide', !showTip);
    if (state.userDragged || state.everTracked || state.engine === 'manual') hintEl.style.opacity = '0';
  }
  U.startClock($('#clock'));

  /* ---------- 启动相机 ---------- */
  async function startAR() {
    if (state.phase === 'starting' || state.phase === 'running') return;
    if (!window.isSecureContext) { showOverlay('error', '当前页面不是安全来源（https / localhost），浏览器会禁止调用摄像头。'); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showOverlay('error', '当前浏览器不支持摄像头调用（getUserMedia）。请换用系统浏览器 / Chrome / Safari 打开。'); return;
    }
    state.phase = 'starting';
    showOverlay('loading', '正在启动相机…');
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
      startManualEngine('追踪组件不可用，已切为手动 AR');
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
        startManualEngine('标记追踪启动失败，已切为手动 AR');
      });
    } catch (e) {
      startManualEngine('标记追踪不可用，已切为手动 AR');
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
          startManualEngine('标记追踪初始化失败，已切为手动 AR');
        }
      });
    } catch (e) {
      startManualEngine('标记追踪初始化失败，已切为手动 AR');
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
    state.startedAt = performance.now();
    layout();
    hideOverlay();
    world.popIn();
    updateHud(performance.now());
  }

  /* ---------- 布局 ----------
   * 视频：始终 cover 铺满视口（可裁剪，无黑边）
   * 3D 画布：
   *   - 标记追踪中：与视频使用完全相同的 cover 矩形（像素宽高比 = 视频宽高比），
   *     这样 AR.js 按整帧计算的投影矩阵与实景精确对齐；
   *   - 手动摆放中：画布 = 整个视口，虚拟相机按视口比例取景，构图自然。
   */
  function layout() {
    const R = { vw: window.innerWidth, vh: window.innerHeight, dx: 0, dy: 0, dw: 0, dh: 0, pr: 1 };
    const vw0 = (video && video.videoWidth) || 640, vh0 = (video && video.videoHeight) || 480;
    const s = Math.max(R.vw / vw0, R.vh / vh0);
    R.dw = vw0 * s; R.dh = vh0 * s;
    R.dx = (R.vw - R.dw) / 2; R.dy = (R.vh - R.dh) / 2;
    R.pr = Math.min(window.devicePixelRatio || 1, 2);
    view.rect = R;

    if (video) {
      video.style.position = 'absolute';
      video.style.width = R.dw + 'px'; video.style.height = R.dh + 'px';
      video.style.left = R.dx + 'px'; video.style.top = R.dy + 'px';
      video.style.margin = '0'; video.style.objectFit = 'fill';
    }
    // AR.js 内部处理画布同步尺寸（仅样式，作为其投影适配参考）
    try {
      const cc = arToolkitContext && arToolkitContext.arController && arToolkitContext.arController.canvas;
      if (cc) {
        cc.style.position = 'absolute'; cc.style.width = R.dw + 'px'; cc.style.height = R.dh + 'px';
        cc.style.left = R.dx + 'px'; cc.style.top = R.dy + 'px'; cc.style.margin = '0';
      }
    } catch (e) { /* ignore */ }

    // 手动模式取景：按视口比例让整棵树 + 光环落在画面里
    const aspect = R.vw / R.vh;
    const th = world.spec.treeH, ringW = world.spec.ringR * 2.12;
    man.dist = Math.max((th * 1.2 + 0.16) / (2 * MAN_FOV_TAN), (ringW * 1.08) / (2 * MAN_FOV_TAN * aspect));

    applyCanvasRect(!!state.tracked);
  }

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
    manualCam.updateProjectionMatrix();
  }

  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (state.phase !== 'running') return;
      layout();
      // 尺寸变化后给 AR.js 一拍刷新内部尺寸 / 投影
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

  /* ---------- 手势：手动摆放 ---------- */
  const pointers = new Map();
  let gesture = null;
  let tap = null;
  let lastPointerAt = 0;

  function worldPerPx() {
    const R = view.rect;
    if (!R) return 0.01;
    return (2 * MAN_FOV_TAN * man.dist) / R.dh;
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
  /* ---------- 互动：按当前画布矩形换算出射线，命中树 / 星星 / 礼物 / 好物 / 地面 ---------- */
  function tapAt(cx, cy) {
    const cam = state.tracked ? camera : manualCam;
    const C = view.canvasRect || { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight };
    const nx = ((cx - C.x) / C.w) * 2 - 1;
    const ny = -((cy - C.y) / C.h) * 2 + 1;
    const hit = world.tap(nx, ny, cam);
    if (musicOn && window.JingleBox) JingleBox.chime(hit.kind);
    return hit;
  }
  let pressTimer = 0, lastGustAt = 0;
  function cancelPress() { if (pressTimer) { clearTimeout(pressTimer); pressTimer = 0; } }
  function startPress(t) {
    cancelPress();
    pressTimer = setTimeout(function () {
      pressTimer = 0;
      if (!tap || tap !== t || t.moved || t.used) return;
      t.used = true;
      world.wishLantern();
      if (musicOn && window.JingleBox) JingleBox.chime('wish');
      U.toast('许愿灯已放飞 · Merry Christmas', 1800);
    }, 520);
  }
  function tryGust(speed) {
    const now = performance.now();
    if (speed < 0.7 || now - lastGustAt < 2100) return;
    lastGustAt = now;
    world.gust();
    if (musicOn && window.JingleBox) JingleBox.chime('gust');
    U.toast('雪花被甩起来啦', 1100);
  }

  function onDown(e) {
    if (state.phase !== 'running') return;
    lastPointerAt = performance.now();
    maybeAutoMusic();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, tm: performance.now() });
    try { arStage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pointers.size === 1) {
      tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false, used: false };
      startPress(tap);
    } else {
      cancelPress();
      if (tap) tap.moved = true;
    }
    if (state.tracked) { gesture = null; return; }   // 已锁定标记卡时不参与手动摆放
    if (!state.userDragged) { state.userDragged = true; centerTip.classList.add('hide'); }
    startGesture();
  }
  function onMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    lastPointerAt = performance.now();
    const nowM = performance.now();
    const dtm = Math.max(8, nowM - p.tm);
    const spd = Math.hypot(e.clientX - p.x, e.clientY - p.y) / dtm;
    p.tm = nowM;
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) { tap.moved = true; cancelPress(); }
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
    if (!pointers.has(e.pointerId)) return;
    const t = tap;
    const wasTap = !!(t && t.id === e.pointerId && !t.moved && !t.used && e.type === 'pointerup'
      && performance.now() - t.t < 380 && pointers.size === 1);
    if (t && t.id === e.pointerId) { cancelPress(); tap = null; }
    pointers.delete(e.pointerId);
    if (wasTap) tapAt(e.clientX, e.clientY);
    if (state.tracked) { gesture = null; return; }
    startGesture();
  }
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
    U.toast('已复位');
  }
  $('#btnReset').addEventListener('click', resetPlacement);

  /* ---------- 每帧更新 ---------- */
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const camProxy = { quaternion: _q };
  let lastT = performance.now();
  let fps = 60;

  function tick(now) {
    requestAnimationFrame(tick);
    const rawDt = (now - lastT) / 1000;
    const dt = Math.min(0.05, rawDt);
    lastT = now;
    if (rawDt > 0.002 && rawDt < 1) fps = fps * 0.85 + (1 / rawDt) * 0.15;
    if (state.phase !== 'running') return;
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
        state.lostAt = now;
        applyCanvasRect(false);
        if (state.everTracked) U.toast('标记卡离开画面 · 已切回手动摆放', 2000);
      }
      world.anchor.position.set(man.x, man.y, man.z);
      world.anchor.rotation.set(0, man.rotY, 0);
      world.anchor.scale.setScalar(man.scale);
      // 空闲时缓慢自转，便于观赏
      const idle = now - lastPointerAt > 2600 && !(rec && rec.active);
      world.setAutoRotate(idle);
      manualCam.aspect = view.rect ? view.rect.dw / view.rect.dh : 0.75;
      manualCam.updateProjectionMatrix();
      manualCam.position.set(0, 0.95, man.dist);
      manualCam.lookAt(0, 0.56, 0);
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
    // ① 实景：cover 矩形中与视口重合的部分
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
    // ② 3D 画布：按当前画布矩形裁出视口对应区域
    const c = renderer.domElement, C = view.canvasRect;
    if (!C || !c.width) return;
    const cr = c.width / C.w;
    const csx = Math.max(0, -C.x * cr), csy = Math.max(0, -C.y * cr);
    ctx.drawImage(c, csx, csy, R.vw * cr, R.vh * cr, 0, 0, outW, outH);
    // ③ 成品水印（拍照与录像共用）
    if (watermark) U.drawWatermark(ctx, outW, outH, { color: XmasScene.hexCss(XmasScene.THEMES[world.themeName].accent) });
  }

  /* ---------- 拍照 ---------- */
  function stamp() {
    const d = new Date(), p = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }
  function takePhoto() {
    if (state.phase !== 'running' || !view.rect) { U.toast('相机还没准备好'); return; }
    renderFrame(0.016, performance.now());        // 先渲染最新一帧到画布缓冲
    const R = view.rect;
    let scale = 2;
    if (Math.max(R.vw, R.vh) * scale > 2000) scale = 2000 / Math.max(R.vw, R.vh);
    const W = Math.max(2, Math.round(R.vw * scale)), H = Math.max(2, Math.round(R.vh * scale));
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    composite(ctx, W, H);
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
    r.mime = U.pickVideoMime(fps < 12);          // 低帧率时自动改用 WebM，避免录出空文件
    if (!r.mime) { U.toast('当前浏览器不支持录像（缺少编码器）'); return; }
    ensureRecCanvas();
    renderFrame(0.016, performance.now());
    if (r.start()) {
      btnRec.classList.add('rec-on');
      recLabel.textContent = '停止 00:00';
      U.toast('开始录像，最长 15 秒', 1600);
    }
  });

  /* ---------- 补光 ---------- */
  const btnTorch = $('#btnTorch');
  btnTorch.addEventListener('click', function () {
    if (!state.torchAvailable) { U.toast('当前设备/浏览器不支持手电筒补光'); return; }
    try {
      const track = cameraStream && cameraStream.getVideoTracks()[0];
      if (!track) return;
      const next = !state.torchOn;
      Promise.resolve(track.applyConstraints({ advanced: [{ torch: next }] })).then(function () {
        state.torchOn = next;
        btnTorch.classList.toggle('on', next);
        U.toast(next ? '补光灯已开' : '补光灯已关', 1400);
      }).catch(function () { U.toast('手电筒切换失败（设备可能不支持）'); });
    } catch (e) { U.toast('手电筒切换失败'); }
  });

  /* ---------- 圣诞铃声 ---------- */
  function setMusic(on, silent) {
    if (on) {
      if (!window.JingleBox || !JingleBox.start()) {
        on = false;
        if (!silent) U.toast('当前浏览器不支持音频合成');
      } else if (!silent) {
        U.toast('圣诞铃声已开启 · 轻点屏幕听星尘铃音');
      }
    } else if (window.JingleBox) {
      JingleBox.stop();
      if (!silent) U.toast('铃声已关闭', 1200);
    }
    musicOn = on;
    prefs.music = on;
    U.prefs.set('music', on);
    const btn = $('#btnMusic'); if (btn) btn.classList.toggle('on', on);
    const sw = $('#optMusic'); if (sw) sw.checked = on;
  }
  $('#btnMusic').addEventListener('click', function () { musicArmed = false; setMusic(!musicOn); });
  function maybeAutoMusic() {
    if (musicArmed && !musicOn && window.JingleBox) { musicArmed = false; setMusic(true, true); }
  }

  /* ---------- 设置 · 标记卡面板 ---------- */
  const markerSheet = $('#markerSheet'), themeList = $('#themeList');
  function syncThemeChips() {
    U.$$('button', themeList).forEach(function (b) { b.classList.toggle('on', b.dataset.theme === world.themeName); });
  }
  XmasScene.THEME_KEYS.forEach(function (k) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.theme = k; b.textContent = XmasScene.THEMES[k].label;
    b.addEventListener('click', function () {
      world.setTheme(k);
      prefs.theme = k; U.prefs.set('theme', k);
      syncThemeChips();
      U.toast('主题：' + XmasScene.THEMES[k].label);
    });
    themeList.appendChild(b);
  });
  syncThemeChips();

  /* ---------- 造型 & 场景好物（chips 多选，本地记住） ---------- */
  const treeList = $('#treeList'), propList = $('#propList');
  function syncTreeChips(active) {
    const cur = active || world.treeId;
    U.$$('button', treeList).forEach(function (b) { b.classList.toggle('on', b.dataset.tree === cur); });
  }
  function syncPropChips() {
    const cur = world.getProps();
    U.$$('button', propList).forEach(function (b) { b.classList.toggle('on', cur.indexOf(b.dataset.prop) >= 0); });
  }
  XmasScene.TREE_KEYS.forEach(function (k) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.tree = k; b.textContent = XmasScene.TREES[k].label;
    b.addEventListener('click', function () {
      if (world.treeId === k) return;
      syncTreeChips(k);
      world.setTree(k).then(function () { syncTreeChips(); syncPropChips(); });
      prefs.tree = k; U.prefs.set('tree', k);
    });
    treeList.appendChild(b);
  });
  syncTreeChips();
  XmasScene.PROP_KEYS.forEach(function (k) {
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.prop = k; b.textContent = XmasScene.PROPS[k].label;
    b.addEventListener('click', function () {
      const cur = world.getProps();
      const i = cur.indexOf(k);
      if (i >= 0) cur.splice(i, 1); else cur.push(k);
      const ordered = XmasScene.PROP_KEYS.filter(function (x) { return cur.indexOf(x) >= 0; });
      world.setProps(ordered);
      prefs.props = ordered; U.prefs.set('props', ordered);
      syncPropChips();
    });
    propList.appendChild(b);
  });
  syncPropChips();

  $('#optSnow').checked = !!prefs.snow;
  $('#optMark').checked = !!prefs.mark;
  $('#optMusic').checked = !!prefs.music;
  $('#optSnow').addEventListener('change', function (e) {
    world.setSnow(e.target.checked);
    prefs.snow = e.target.checked; U.prefs.set('snow', e.target.checked);
  });
  $('#optMark').addEventListener('change', function (e) {
    watermark = e.target.checked;
    prefs.mark = e.target.checked; U.prefs.set('mark', e.target.checked);
    U.toast(watermark ? '成品将带 Merry Christmas 水印' : '成品水印已关闭', 1400);
  });
  $('#optMusic').addEventListener('change', function (e) {
    musicArmed = false;
    setMusic(e.target.checked, false);
  });
  $('#btnMarker').addEventListener('click', function () { markerSheet.hidden = !markerSheet.hidden; hideHint(); });
  $('#markerSheetClose').addEventListener('click', function () { markerSheet.hidden = true; });

  /* ---------- 启动 ---------- */
  world.readyPromise.then(function () { syncTreeChips(); syncPropChips(); /* 模型加载完成，等用户点开始 */ });
  window.__ar = {
    state: state, world: world, camera: camera, manualCam: manualCam, renderer: renderer,
    start: startAR, takePhoto: takePhoto, reset: resetPlacement, man: function () { return man; },
    prefs: prefs, setMusic: setMusic, tapAt: tapAt
  };
  requestAnimationFrame(function (now) { lastT = now; tick(now); });
})();
