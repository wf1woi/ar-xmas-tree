/* naked-app.js — 裸眼 3D 舞台页逻辑：
 * 视差相机（手势 / 陀螺仪 / 自动摆动）、主题与本地偏好、飘雪、轻点撒星尘、圣诞铃声、拍照 / 录像（可加水印）、分享 */
(function () {
  'use strict';
  const stage = U.$('#stage');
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
    rotate: U.prefs.get('rotate', true),
    mark: U.prefs.get('mark', true),
    music: U.prefs.get('music', false)
  };
  let watermark = !!prefs.mark;
  let musicOn = false;
  let musicArmed = !!prefs.music;    // 用户上次开着铃声：首次触屏时自动续播（浏览器要求手势后才能出声）

  /* ---------- 加载遮罩 ---------- */
  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.innerHTML = '<div class="ring"></div><div>正在布置圣诞树…</div>';
  document.body.appendChild(loading);

  /* ---------- 渲染器 ---------- */
  const renderer = new THREE.WebGLRenderer({
    antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x05040c, 1);
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  stage.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 120);
  const world = XmasScene.create({ mode: 'stage', camera: camera, autoRotate: !!prefs.rotate, snow: !!prefs.snow, theme: prefs.theme, tree: prefs.tree, props: prefs.props || undefined });
  window.__naked = { world: world, renderer: renderer, camera: camera };

  /* ---------- 视角状态 ---------- */
  const view = {
    yaw: 0, pitch: 0, tYaw: 0, tPitch: 0,
    zoom: 1, tZoom: 1,
    baseDist: 5.8, elev: 0.17,
    target: new THREE.Vector3(0, 1, 0)
  };
  let lastInteract = 0;   // 上次手势/陀螺仪交互时间（ms）

  function frame() {
    const w = stage.clientWidth || window.innerWidth;
    const h = stage.clientHeight || window.innerHeight;
    const aspect = w / h;
    const th = world.spec.treeH, rr = world.spec.ringR;
    const tan = Math.tan(38 * Math.PI / 360);
    // 同时保证：树完整（含星与顶部留白）+ 光环完整（占屏宽不超过 ~86%，不贴边）
    const ringFull = rr * 2.12 * 0.96;                 // 纹理最外圈实线环的实际直径
    const vh = window.innerHeight;
    const padV = vh < 560 ? 128 : (vh < 700 ? 112 : 0);   // 横屏/矮屏：给顶栏与底栏让出高度
    const usable = Math.max(0.5, (vh - padV) / vh);
    const distH = (th * 1.16 + 0.30) / (2 * tan * usable);
    const distW = ringFull / (0.86 * 2 * tan * aspect);
    view.baseDist = Math.max(distH, distW);
    view.target.set(0, th * 0.475, 0);
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    frame();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));

  /* ---------- 圣诞铃声（纯 Web Audio 合成） ---------- */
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

  /* ---------- 陀螺仪 ---------- */
  const gyro = { on: false, armed: false, hasData: false, yaw: 0, pitch: 0, rawGamma: 0 };
  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    if (!gyro.armed) {
      gyro.baseBeta = e.beta; gyro.baseGamma = e.gamma; gyro.armed = true; return;
    }
    let db = e.beta - gyro.baseBeta, dg = e.gamma - gyro.baseGamma;
    if (dg > 180) dg -= 360; if (dg < -180) dg += 360;
    if (db > 180) db -= 360; if (db < -180) db += 360;
    gyro.rawGamma = dg;
    gyro.yaw = U.clamp(dg * Math.PI / 180 * 1.15, -0.62, 0.62);
    gyro.pitch = U.clamp(db * Math.PI / 180 * 0.5, -0.24, 0.24);
    gyro.hasData = true;
    lastInteract = performance.now();
  }
  function requestGyro() {
    if (gyro.on) { U.toast('陀螺仪已开启'); return; }
    if (!('DeviceOrientationEvent' in window)) { U.toast('当前浏览器不支持陀螺仪，已使用自动视差'); return; }
    const start = function () {
      window.addEventListener('deviceorientation', onOrient, true);
      gyro.on = true;
      const btn = $('#btnGyro');
      if (btn) { btn.textContent = '已开启'; btn.classList.add('on'); }
      U.toast('陀螺仪已开启 · 倾斜手机看立体层次');
    };
    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(function (res) {
          if (res === 'granted') start(); else U.toast('未授权陀螺仪，继续使用自动视差');
        }).catch(function () { U.toast('陀螺仪授权失败，继续使用自动视差'); });
      } else {
        start();
      }
    } catch (e) { U.toast('陀螺仪不可用，继续使用自动视差'); }
  }

  /* ---------- 手势：拖动环视 / 双指缩放 / 轻点撒星尘 / 清静模式轻触恢复 ---------- */
  const el = renderer.domElement;
  const pointers = new Map();
  let pinchStart = 0, zoomStart = 1;
  let hintTimer = 0;
  let tap = null;          // 轻点检测：{ x, y, t, id, moved }

  function hideHint() {
    const h = $('#hint');
    if (h) h.style.opacity = '0';
  }
  function markInteract() {
    lastInteract = performance.now();
    hideHint();
    if (hintTimer) { clearTimeout(hintTimer); hintTimer = 0; }
  }

  /* ---------- 互动：点树摇晃 / 点星星爆发 / 点礼物拆盒 / 点好物弹跳 / 点地面放烟花 / 长按许愿灯 / 甩动起雪 ---------- */
  let lastHit = null, lastHitAt = 0;
  function tapAt(cx, cy) {
    const nx = (cx / window.innerWidth) * 2 - 1;
    const ny = -(cy / window.innerHeight) * 2 + 1;
    const hit = world.tap(nx, ny, camera);
    lastHit = hit; lastHitAt = performance.now();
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
      markInteract();
    }, 520);
  }
  function tryGust(speed) {
    const now = performance.now();
    if (speed < 0.62 || now - lastGustAt < 1900) return;
    lastGustAt = now;
    world.gust();
    if (musicOn && window.JingleBox) JingleBox.chime('gust');
    U.toast('雪花被甩起来啦', 1100);
  }

  stage.addEventListener('pointerdown', function (e) {
    if (document.body.classList.contains('clean')) {
      document.body.classList.remove('clean');
      U.toast('界面已恢复', 1200);
      e.stopPropagation(); e.preventDefault();
      return;
    }
    maybeAutoMusic();
  }, true);

  el.addEventListener('pointerdown', function (e) {
    markInteract();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, tm: performance.now() });
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (pointers.size === 1 && e.isPrimary !== false) {
      tap = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, moved: false, used: false };
      startPress(tap);
    } else {
      cancelPress();
      if (tap) tap.moved = true;
      const p = Array.from(pointers.values());
      pinchStart = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
      zoomStart = view.tZoom;
    }
  });
  el.addEventListener('pointermove', function (e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    const nowM = performance.now();
    const dtm = Math.max(8, nowM - p.tm);
    const spd = Math.hypot(dx, dy) / dtm;        // px / ms
    p.tm = nowM;
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) { tap.moved = true; cancelPress(); }
    if (pointers.size === 1 && pointers.has(e.pointerId)) tryGust(spd);
    if (pointers.size === 1) {
      if (!gyro.on) {
        view.tYaw = U.clamp(view.tYaw - dx * 0.0052, -0.62, 0.62);
        view.tPitch = U.clamp(view.tPitch + dy * 0.0036, -0.24, 0.24);
      }
      p.x = e.clientX; p.y = e.clientY;
    } else if (pointers.size === 2) {
      p.x = e.clientX; p.y = e.clientY;
      const arr = Array.from(pointers.values());
      const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
      view.tZoom = U.clamp(zoomStart * (d / pinchStart), 0.66, 1.9);
    }
    markInteract();
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (tap && tap.id === e.pointerId) {
      cancelPress();
      // 轻点（未拖动、未触发长按、够快、单指）→ 按命中的东西互动
      if (e.type === 'pointerup' && !tap.moved && !tap.used && performance.now() - tap.t < 380 && pointers.size === 0) {
        tapAt(tap.x, tap.y);
      }
      tap = null;
    }
  }
  el.addEventListener('pointerup', endPointer);
  el.addEventListener('pointercancel', endPointer);
  el.addEventListener('wheel', function (e) {
    e.preventDefault();
    view.tZoom = U.clamp(view.tZoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.66, 1.9);
    markInteract();
  }, { passive: false });
  el.addEventListener('dblclick', function () {
    // 双击到树 / 星星 / 礼物 / 好物上时是在互动，不复位视角
    if (lastHit && performance.now() - lastHitAt < 450 && lastHit.kind !== 'sky' && lastHit.kind !== 'ground') return;
    view.tYaw = 0; view.tPitch = 0; view.tZoom = 1;
    U.toast('视角已复位', 1200);
  });

  /* ---------- 顶栏信息 ---------- */
  const gyroText = $('#gyroText'), gyroPill = $('#gyroPill'), zoomPill = $('#zoomPill');
  U.startClock($('#clock'));
  let pillTimer = 0;

  function updatePills(now) {
    const deg = Math.round(view.yaw * 180 / Math.PI);
    const cm = Math.round(40 / view.zoom);
    const dir = Math.abs(deg) < 1 ? '正视 0°' : (deg > 0 ? '右视 ' + Math.abs(deg) + '°' : '左视 ' + Math.abs(deg) + '°');
    zoomPill.textContent = dir + ' · ' + cm + 'cm';
    if (gyro.on && gyro.hasData) {
      const g = gyro.rawGamma;
      gyroText.textContent = '陀螺仪 · ' + (Math.abs(g) < 1.5 ? '水平' : (g > 0 ? '右倾 ' + Math.abs(g).toFixed(0) + '°' : '左倾 ' + Math.abs(g).toFixed(0) + '°'));
      gyroPill.classList.add('lock'); gyroPill.classList.remove('warn');
    } else if (gyro.on) {
      gyroText.textContent = '陀螺仪已开启 · 等待数据';
    } else {
      gyroText.textContent = '自动视差 · 拖动环视';
    }
    pillTimer = now;
  }

  /* ---------- 面板 / 主题 ---------- */
  const sheet = $('#sheet'), btnMore = $('#btnMore'), btnGyro = $('#btnGyro');
  const themeList = $('#themeList');
  function syncThemeChips() {
    U.$$('button', themeList).forEach(function (b) {
      b.classList.toggle('on', b.dataset.theme === world.themeName);
    });
  }
  XmasScene.THEME_KEYS.forEach(function (k) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.theme = k;
    b.textContent = XmasScene.THEMES[k].label;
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
      markInteract();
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
      markInteract();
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
  $('#btnTree').addEventListener('click', function () {
    setSheet(true); hideHint();
    setTimeout(function () {
      const el = $('#treeList');
      if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) { el.scrollIntoView(false); } }
    }, 80);
  });

  function setSheet(open) {
    sheet.hidden = !open;
    btnMore.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  btnMore.addEventListener('click', function () { setSheet(sheet.hidden); hideHint(); });
  $('#sheetClose').addEventListener('click', function () { setSheet(false); });
  $('#optRotate').checked = !!prefs.rotate;
  $('#optSnow').checked = !!prefs.snow;
  $('#optMark').checked = !!prefs.mark;
  $('#optMusic').checked = !!prefs.music;
  $('#optRotate').addEventListener('change', function (e) {
    world.setAutoRotate(e.target.checked);
    prefs.rotate = e.target.checked; U.prefs.set('rotate', e.target.checked);
  });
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
  btnGyro.addEventListener('click', function () { requestGyro(); });

  $('#btnTheme').addEventListener('click', function () {
    const name = world.cycleTheme();
    prefs.theme = name; U.prefs.set('theme', name);
    syncThemeChips();
    U.toast('主题：' + XmasScene.THEMES[name].label);
    markInteract();
  });
  $('#btnClean').addEventListener('click', function () {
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
    renderNow(0);
    const src = renderer.domElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const c2 = c.getContext('2d');
    c2.drawImage(src, 0, 0);
    if (watermark) U.drawWatermark(c2, c.width, c.height, wmOpt());
    U.canvasToBlob(c, 'image/png').then(function (blob) {
      if (!blob) { U.toast('导出失败，请重试'); return; }
      U.showResult(blob, { kind: 'photo', name: 'naked3d-' + Date.now() + '.png' });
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
        U.showResult(blob, { kind: 'video', name: 'naked3d-' + Date.now() + '.' + ext });
      }
    });
    return rec;
  }
  btnRec.addEventListener('click', function () {
    markInteract();
    if (rec && rec.active) { rec.stop(); return; }
    if (!window.MediaRecorder) { U.toast('当前浏览器不支持录像，请点右上角用系统浏览器打开'); return; }
    const r = getRec();
    r.mime = U.pickVideoMime(fps < 12);          // 低帧率时自动改用 WebM，避免录出空文件
    if (!r.mime) { U.toast('当前浏览器不支持录像（缺少编码器）'); return; }
    ensureComp();
    if (r.start()) {
      btnRec.classList.add('rec-on');
      recLabel.textContent = '停止 00:00';
      U.toast('开始录像，最长 15 秒', 1600);
    }
  });

  /* ---------- 渲染循环 ---------- */
  let last = performance.now();
  let fps = 60;
  function renderNow(dt) {
    const t = performance.now() / 1000;
    // 陀螺仪 / 自动视差
    if (gyro.on && gyro.hasData) {
      view.tYaw = gyro.yaw; view.tPitch = gyro.pitch;
    } else if (!gyro.on && pointers.size === 0 && (performance.now() - lastInteract > 2600) && !(rec && rec.active)) {
      view.tYaw = 0.10 * Math.sin(t * 0.55);
      view.tPitch = 0.022 * Math.sin(t * 0.4 + 0.6);
    }
    const k = 1 - Math.exp(-Math.max(dt, 0.001) * 9);
    view.yaw += (view.tYaw - view.yaw) * k;
    view.pitch += (view.tPitch - view.pitch) * k;
    view.zoom += (view.tZoom - view.zoom) * k;

    const dist = view.baseDist / view.zoom;
    const elev = view.elev + view.pitch;
    camera.position.set(
      view.target.x + Math.sin(view.yaw) * Math.cos(elev) * dist,
      view.target.y + Math.sin(elev) * dist,
      view.target.z + Math.cos(view.yaw) * Math.cos(elev) * dist
    );
    camera.lookAt(view.target);

    world.update(dt, t, camera);
    renderer.render(world.scene, camera);

    if (rec && rec.active) {
      ensureComp();
      compCtx.drawImage(renderer.domElement, 0, 0);
      if (watermark) U.drawWatermark(compCtx, comp.width, comp.height, wmOpt());
    }
  }

  function loop(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.05, rawDt);
    last = now;
    if (rawDt > 0.002 && rawDt < 1) fps = fps * 0.85 + (1 / rawDt) * 0.15;
    renderNow(dt);
    if (now - pillTimer > 180) updatePills(now);
    requestAnimationFrame(loop);
  }

  /* ---------- 启动 ---------- */
  resize();
  world.readyPromise.then(function () {
    resize();
    syncTreeChips(); syncPropChips();
    world.popIn();
    loading.classList.add('hide');
    setTimeout(function () { loading.remove(); }, 700);
    hintTimer = setTimeout(hideHint, 8000);
  });
  window.__naked.capturePhoto = function () { $('#btnPhoto').click(); };
  window.__naked.toggleRec = function () { btnRec.click(); };
  window.__naked.setMusic = setMusic;
  window.__naked.tapAt = tapAt;
  window.__naked.prefs = prefs;
  window.__naked.getRec = function () { return rec; };
  requestAnimationFrame(function (now) { last = now; loop(now); });
})();
