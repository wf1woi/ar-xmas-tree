/* hat-app.js — AR 圣诞帽：相机实时戴帽 / 上传头像照片戴帽
 * 人脸检测用 face-api.js（TinyFaceDetector + 68 点小模型），库和模型都自带在 assets/lib/face/，不走 CDN。
 * 帽子是真实素材（Wikimedia Commons / OpenClipart 的 CC0 圣诞帽，见 assets/hat/），代码画的是兜底。
 * 自动戴好之后可以自己拖动、双指缩放旋转：
 * 开着「自动跟随」时，这些调整是相对自动位置的偏移，头一动帽子照样跟着；关掉就是纯手动。 */
(function () {
  'use strict';
  const $ = U.$;
  U.hydrateIcons();
  const view = $('#view'), ctx = view.getContext('2d');
  const video = $('#cam');
  const WEIGHTS = 'assets/lib/face/weights';
  const FACE_SIZE = 320;            // 检测网络的输入边长（必须是 32 的倍数）；320 比 256 在低清相机帧上找脸更稳
  const clamp = U.clamp;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const cssPx = function (name) { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0; };

  /* ---------- 状态 ---------- */
  const S = {
    mode: null,                     // 'cam' | 'photo'
    cam: 'idle',                    // idle | starting | running | error
    stream: null,
    faceReady: false,               // 人脸模型加载好了
    photo: null,                    // { el: canvas, w, h }
    auto: null,                     // 最近一次自动位置（图片像素坐标）：{ x, y, w, rot }
    autoOn: true,                   // 自动跟随
    adj: { dx: 0, dy: 0, scale: 1, rot: 0 },   // 手动调整量（相对自动位置；dx/dy 以帽檐宽度为单位）
    manual: null,                   // 关掉自动跟随 / 还没找到脸时，帽子的绝对位置
    seenAt: 0,                      // 最近一次检测到脸的时刻
    dirty: true,
    busy: false,
    mirror: true,                   // 前置摄像头：画面左右镜像（自拍习惯）
    facing: 'user',                 // 当前用前置还是后置相机
    beauty: false,                  // 美颜：磨皮 + 提亮
    flip: false                     // 帽子自身左右翻转（垂尖换边，帽檐位置不动）
  };
  const box = { x: 0, y: 0, w: 0, h: 0 };      // 画面里留给视频 / 照片的区域（CSS 像素）
  let fit = null;                              // 当前这一帧 图片像素 → 画面像素 的映射
  let tipTimer = 0;

  /* ---------- 界面小件 ---------- */
  const statusEl = $('#status'), statusText = $('#statusText'), tipEl = $('#hatTip');
  function setStatus(text, kind) {
    statusText.textContent = text;
    statusEl.classList.toggle('lock', kind === 'lock');
    statusEl.classList.toggle('warn', kind === 'warn');
  }
  function showTip(text, ms) {
    if (!text) { tipEl.style.opacity = '0'; return; }
    tipEl.textContent = text;
    tipEl.style.opacity = '1';
    if (tipTimer) { clearTimeout(tipTimer); tipTimer = 0; }
    if (ms) tipTimer = setTimeout(() => { tipEl.style.opacity = '0'; }, ms);
  }
  const el = {
    start: $('#hatStart'), panel: $('#hatPanel'), tools: $('#hatTools'),
    modeCam: $('#modeCam'), modePhoto: $('#modePhoto'),
    dockCam: $('#dockCam'), dockPhoto: $('#dockPhoto'), dockPhotoEmpty: $('#dockPhotoEmpty'),
    btnHatAuto: $('#btnHatAuto'), file: $('#fileInput')
  };
  function syncUi() {
    const cam = S.mode === 'cam', photo = S.mode === 'photo';
    const running = cam && S.cam === 'running', hasPhoto = photo && !!S.photo;
    el.modeCam.setAttribute('aria-selected', cam ? 'true' : 'false');
    el.modePhoto.setAttribute('aria-selected', photo ? 'true' : 'false');
    // 还没选来源（刚进来），或者当前这一侧什么都还没有：显示入口卡片
    // （切后台暂停相机时 S.resumeCam 为真，不算 empty，保持相机界面，回来直接重启）
    const empty = !S.mode || (cam && !running && S.cam !== 'starting' && !S.resumeCam) || (photo && !hasPhoto);
    el.start.hidden = !empty;
    el.panel.hidden = !!empty;
    el.dockCam.hidden = !(cam && running);
    el.dockPhoto.hidden = !(photo && hasPhoto);
    el.dockPhotoEmpty.hidden = !(photo && !hasPhoto && !empty);
    el.btnHatAuto.setAttribute('aria-pressed', S.autoOn ? 'true' : 'false');
    const flipBtn = $('#btnHatFlip');
    if (flipBtn) flipBtn.setAttribute('aria-pressed', S.flip ? 'true' : 'false');
    // 相机工具行（翻转镜头、美颜）只在相机实时且开着时显示
    const camTools = $('#hatCamTools');
    if (camTools) camTools.hidden = !running;
    const camFlipLabel = $('#camFlipLabel');
    if (camFlipLabel) camFlipLabel.textContent = S.facing === 'user' ? '前置' : '后置';
    const beautyBtn = $('#btnBeauty');
    if (beautyBtn) beautyBtn.setAttribute('aria-pressed', S.beauty ? 'true' : 'false');
    el.tools.hidden = !S.mode || empty || !(running || hasPhoto);
    view.classList.toggle('ready', running || hasPhoto);
    // 底部几条栏加起来多高：说明文字放在它们上面
    let stack = 12 + 72 + 8;
    if (!el.panel.hidden) stack += el.panel.offsetHeight + 8;
    document.documentElement.style.setProperty('--hat-stack', stack + 'px');
  }

  /* ---------- 画面布局 ---------- */
  function layout() {
    const w = window.innerWidth, h = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    view.width = Math.max(2, Math.round(w * dpr));
    view.height = Math.max(2, Math.round(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    box.x = 0; box.w = w;
    box.y = cssPx('--sat') + 64;
    box.h = Math.max(80, h - box.y - cssPx('--sab') - (parseFloat(document.documentElement.style.getPropertyValue('--hat-stack')) || 176));
    S.dirty = true;
  }
  window.addEventListener('resize', () => { syncUi(); layout(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { syncUi(); layout(); }, 250));

  // 当前画面用的来源：相机 / 照片
  function source() {
    if (S.mode === 'cam') return S.cam === 'running' && video.videoWidth ? { el: video, w: video.videoWidth, h: video.videoHeight } : null;
    if (S.mode === 'photo' && S.photo) return { el: S.photo.el, w: S.photo.w, h: S.photo.h };
    return null;
  }
  // 视频铺满（裁掉两边），照片完整显示（留黑边）
  function fitRect(src) {
    const cover = S.mode === 'cam';
    const s = cover ? Math.max(box.w / src.w, box.h / src.h) : Math.min(box.w / src.w, box.h / src.h);
    return { s: s, x: box.x + (box.w - src.w * s) / 2, y: box.y + (box.h - src.h * s) / 2 };
  }
  const mirrored = () => S.mode === 'cam' && S.facing === 'user' && S.mirror;

  /* ---------- 帽子 ---------- */
  // 自动位置：帽檐中点压在发际线上，宽度略大于检测框（框里含头发），跟着眼睛的连线倾斜
  function autoPose(r) {
    const b = r.detection.box;
    const P = r.landmarks && r.landmarks.positions;
    if (P && P.length === 68) {
      const mean = (i0, i1) => { let x = 0, y = 0; for (let i = i0; i <= i1; i++) { x += P[i].x; y += P[i].y; } const n = i1 - i0 + 1; return { x: x / n, y: y / n }; };
      const eyeR = mean(36, 41), eyeL = mean(42, 47), brow = mean(17, 26), chin = P[8];
      const H = Math.max(8, chin.y - brow.y);                 // 眉心到下巴
      // 帽宽用检测框：下颌线在低清相机帧里量得偏小（同一张脸 95 vs 115 像素），按它推帽宽会忽大忽小；
      // 检测框含头发，宽度正好是帽檐该有的宽度。帽檐下沿压在发际线（眉毛上方）。
      return { x: (eyeR.x + eyeL.x) / 2, y: brow.y - H * 0.10, w: Math.max(8, b.width * 1.12), rot: Math.atan2(eyeL.y - eyeR.y, eyeL.x - eyeR.x) };
    }
    return { x: b.x + b.width / 2, y: b.y + b.height * 0.08, w: b.width * 1.02, rot: 0 };
  }
  function defaultPose() {
    const src = source(); if (!src) return null;
    return { x: src.w / 2, y: src.h * 0.40, w: Math.min(src.w, src.h) * 0.52, rot: 0 };
  }
  function wRange() {
    const src = source(); if (!src) return [10, 4000];
    return [Math.min(src.w, src.h) * 0.08, Math.max(src.w, src.h) * 1.6];
  }
  // 这一刻帽子的位置（图片像素坐标）
  function currentPose() {
    if (S.autoOn && S.auto) {
      const a = S.auto, j = S.adj;
      return { x: a.x + j.dx * a.w, y: a.y + j.dy * a.w, w: a.w * j.scale, rot: a.rot + j.rot };
    }
    return S.manual;
  }
  // 检测到脸
  function onFace(r, live) {
    const p = autoPose(r);
    if (live && S.auto) {
      const k = 0.55;                                          // 实时：平滑一点，帽子不抖
      S.auto = { x: S.auto.x + (p.x - S.auto.x) * k, y: S.auto.y + (p.y - S.auto.y) * k, w: S.auto.w + (p.w - S.auto.w) * k, rot: S.auto.rot + (p.rot - S.auto.rot) * k };
    } else S.auto = p;
    if (!S.autoOn && !S.manual) S.manual = { x: p.x, y: p.y, w: p.w, rot: p.rot };
    S.seenAt = performance.now();
    S.dirty = true;
    syncUi();
  }
  function onNoFace(live) {
    // 一段时间没找到脸：帽子留在原地，提示可以手动拖
    if (!S.auto) { if (!S.manual) S.manual = defaultPose(); S.dirty = true; syncUi(); }
    if (live && performance.now() - S.seenAt > 2500) showTip('没找到脸：正对镜头、光线亮一点；也可以直接把帽子拖到头上');
  }
  // 帽子素材：Wikimedia Commons / OpenClipart 的圣诞帽（CC0 公有领域，见 assets/hat/README.md）。
  // 已转正、提亮，按「帽檐宽 = 图片宽」归一化。ANCHOR 是帽檐中点在图里的位置（图片宽 = 1）。
  const HAT_SRC = 'assets/hat/santa-hat.png';
  const HAT_ANCHOR = { x: 0.597, y: 0.93 };       // 帽檐下沿（照片素材毛边很厚，按下沿对齐发际线）
  const HAT_ASPECT = 674 / 708;                    // 图片高宽比
  const hatImg = new Image();
  let hatReady = false;
  hatImg.onload = () => { hatReady = true; S.dirty = true; };
  hatImg.src = HAT_SRC;
  // 画帽子：帽檐中点在 (X, Y)，帽檐宽 wpx，旋转 rot。素材画不出来时退回代码画的简笔帽
  function drawHat(g, X, Y, wpx, rot) {
    if (!(wpx > 0.5)) return;
    g.save();
    g.translate(X, Y);
    g.rotate(rot);
    if (hatReady) {
      // 额头上的软阴影
      const sh = g.createRadialGradient(0, 0.06 * wpx, 0.02 * wpx, 0, 0.06 * wpx, 0.5 * wpx);
      sh.addColorStop(0, 'rgba(0,0,0,.28)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = sh;
      g.beginPath(); g.ellipse(0, 0.05 * wpx, 0.5 * wpx, 0.1 * wpx, 0, 0, Math.PI * 2); g.fill();
      // 左右翻转：以帽檐中点为轴做水平镜像，垂尖换边、帽檐位置不动。
      // 未翻转时图片左沿在 -anchorX；翻转后左沿在 +(anchorX - 1)（都以帽檐中点为原点）。
      if (S.flip) g.scale(-1, 1);
      g.drawImage(hatImg, -HAT_ANCHOR.x * wpx, -HAT_ANCHOR.y * wpx * HAT_ASPECT, wpx, wpx * HAT_ASPECT);
      g.restore();
      return;
    }
    g.scale(wpx, wpx);
    g.lineJoin = 'round';
    // 帽檐压在额头上的影子
    let sh = g.createRadialGradient(0, 0.06, 0.05, 0, 0.06, 0.62);
    sh.addColorStop(0, 'rgba(0,0,0,.34)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh;
    g.beginPath(); g.ellipse(0, 0.07, 0.62, 0.13, 0, 0, Math.PI * 2); g.fill();
    // 帽身：左边鼓、右边收，帽尖往右垂一点
    let body = g.createLinearGradient(-0.45, 0, 0.5, 0);
    body.addColorStop(0, '#f04b58'); body.addColorStop(0.55, '#c9223a'); body.addColorStop(1, '#8f1529');
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(-0.46, -0.10);
    g.bezierCurveTo(-0.42, -0.52, -0.18, -0.80, 0.18, -0.82);   // 帽顶收到偏右的一点，帽尖才往右垂
    g.bezierCurveTo(0.40, -0.76, 0.46, -0.46, 0.46, -0.10);
    g.closePath(); g.fill();
    // 帽身左侧的一道高光
    g.fillStyle = 'rgba(255,255,255,.20)';
    g.beginPath();
    g.moveTo(-0.36, -0.20);
    g.bezierCurveTo(-0.33, -0.48, -0.16, -0.70, 0.04, -0.78);
    g.bezierCurveTo(-0.12, -0.64, -0.22, -0.44, -0.24, -0.20);
    g.closePath(); g.fill();
    // 绒球
    let pom = g.createRadialGradient(0.17, -0.92, 0.02, 0.21, -0.88, 0.16);
    pom.addColorStop(0, '#ffffff'); pom.addColorStop(0.7, '#eef0f5'); pom.addColorStop(1, '#c9ced9');
    g.fillStyle = pom;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; g.beginPath(); g.arc(0.21 + Math.cos(a) * 0.085, -0.88 + Math.sin(a) * 0.085, 0.075, 0, Math.PI * 2); g.fill(); }
    g.beginPath(); g.arc(0.21, -0.88, 0.135, 0, Math.PI * 2); g.fill();
    // 白绒边：一条圆角的带子，下沿一排绒球
    let fur = g.createLinearGradient(0, -0.17, 0, 0.04);
    fur.addColorStop(0, '#ffffff'); fur.addColorStop(0.7, '#eef0f5'); fur.addColorStop(1, '#c9ced9');
    g.fillStyle = fur;
    const round = (x0, y0, x1, y1, rr) => { g.beginPath(); g.moveTo(x0 + rr, y0); g.lineTo(x1 - rr, y0); g.arcTo(x1, y0, x1, y0 + rr, rr); g.lineTo(x1, y1 - rr); g.arcTo(x1, y1, x1 - rr, y1, rr); g.lineTo(x0 + rr, y1); g.arcTo(x0, y1, x0, y1 - rr, rr); g.lineTo(x0, y0 + rr); g.arcTo(x0, y0, x0 + rr, y0, rr); g.closePath(); };
    round(-0.52, -0.17, 0.52, 0.02, 0.09); g.fill();
    for (let i = 0; i < 9; i++) { const x = -0.44 + i * 0.11; g.beginPath(); g.arc(x, -0.005 + (i % 2) * 0.012, 0.062, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }
  // 美颜：借鉴开源 face-beautifier（ctbot000/face-beautifier，MIT）的「保边缘磨皮」思路：
  // 画面的低频 base（模糊层）和高频 detail（src - base）分开，只压制小的细节（毛孔、细纹），
  // 大的边缘（眼睛、眉毛、嘴唇轮廓）用 smoothstep 阈值保留；再乘一个 YCbCr 肤色权重，只磨皮肤不磨背景。
  // 不是简单整图模糊，全程全分辨率。
  let beautyCanvas = null, beautyCtx = null, beautySoft = null, beautySoftCtx = null;
  function smoothstep(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  // YCbCr 肤色判定（同开源实现），返回 0~1 的肤色权重
  function skinTone(r, g, b) {
    const y = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const cb = ((b - y * 255) * 0.564 + 127.5) / 255;
    const cr = ((r - y * 255) * 0.713 + 127.5) / 255;
    let w = smoothstep(0.30, 0.36, cb) * (1 - smoothstep(0.48, 0.54, cb));
    w *= smoothstep(0.51, 0.545, cr) * (1 - smoothstep(0.65, 0.70, cr));
    w *= smoothstep(0.05, 0.16, y) * (1 - smoothstep(0.93, 1.0, y));
    return w;
  }
  // 美颜核心：把 srcEl 磨皮提亮到 beautyCanvas 并返回它（预览和成品共用同一套）
  function beautyProcess(srcEl, w, h) {
    if (!beautyCanvas) { beautyCanvas = document.createElement('canvas'); beautyCtx = beautyCanvas.getContext('2d'); }
    if (!beautySoft) { beautySoft = document.createElement('canvas'); beautySoftCtx = beautySoft.getContext('2d'); }
    if (beautyCanvas.width !== w || beautyCanvas.height !== h) { beautyCanvas.width = w; beautyCanvas.height = h; }
    if (beautySoft.width !== w || beautySoft.height !== h) { beautySoft.width = w; beautySoft.height = h; }
    const g = beautyCtx;
    g.clearRect(0, 0, w, h);
    g.drawImage(srcEl, 0, 0, w, h);
    const base = g.getImageData(0, 0, w, h);
    beautySoftCtx.clearRect(0, 0, w, h);
    beautySoftCtx.filter = 'blur(2px)';
    beautySoftCtx.drawImage(srcEl, 0, 0, w, h);
    beautySoftCtx.filter = 'none';
    const fine = beautySoftCtx.getImageData(0, 0, w, h);
    const bd = base.data, fd = fine.data;
    const SMOOTH = 0.75;                     // 磨皮强度（开源默认量级）
    const LUMA_R = 0.2126, LUMA_G = 0.7152, LUMA_B = 0.0722;
    for (let i = 0; i < bd.length; i += 4) {
      const r = bd[i], gg = bd[i + 1], b = bd[i + 2];
      const tone = skinTone(r, gg, b);
      if (tone <= 0.001) continue;
      // detail = src - fine；按亮度差判断是不是「大边缘」
      const dr = (r - fd[i]) / 255, dg = (gg - fd[i + 1]) / 255, db = (b - fd[i + 2]) / 255;
      const edge = smoothstep(0.030, 0.115, Math.abs(dr * LUMA_R + dg * LUMA_G + db * LUMA_B));
      const keep = (1 - SMOOTH * tone) * (1 - edge) + edge;     // 边缘处 keep≈1 原样保留，皮肤处压细节
      bd[i]     = fd[i] + (r - fd[i]) * keep;
      bd[i + 1] = fd[i + 1] + (gg - fd[i + 1]) * keep;
      bd[i + 2] = fd[i + 2] + (b - fd[i + 2]) * keep;
    }
    g.putImageData(base, 0, 0);
    return beautyCanvas;
  }
  function drawSourceBeauty(srcEl, dx, dy, dw, dh, mirror) {
    const w = Math.max(2, Math.round(dw)), h = Math.max(2, Math.round(dh));
    const c = beautyProcess(srcEl, w, h);
    ctx.save();
    if (mirror) { ctx.translate(dx + dw, dy); ctx.scale(-1, 1); ctx.drawImage(c, 0, 0, dw, dh); }
    else ctx.drawImage(c, dx, dy, dw, dh);
    ctx.restore();
  }
  function render() {
    const w = window.innerWidth, h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);
    const src = source();
    if (!src) { fit = null; return; }
    fit = fitRect(src);
    const mir = mirrored();
    ctx.save();
    ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
    if (S.beauty) {
      // 美颜：先离屏磨皮提亮，再按镜像贴回
      drawSourceBeauty(src.el, fit.x, fit.y, src.w * fit.s, src.h * fit.s, mir);
    } else if (mir) { ctx.translate(fit.x + src.w * fit.s, fit.y); ctx.scale(-1, 1); ctx.drawImage(src.el, 0, 0, src.w * fit.s, src.h * fit.s); }
    else ctx.drawImage(src.el, fit.x, fit.y, src.w * fit.s, src.h * fit.s);
    ctx.restore();
    const p = currentPose();
    if (!p) return;
    const X = mir ? fit.x + (src.w - p.x) * fit.s : fit.x + p.x * fit.s;
    drawHat(ctx, X, fit.y + p.y * fit.s, p.w * fit.s, mir ? -p.rot : p.rot);
  }
  (function raf() {
    requestAnimationFrame(raf);
    if (S.mode === 'cam' && S.cam === 'running') render();
    else if (S.dirty) { S.dirty = false; render(); }
  })();
  // 手指是不是按在帽子上（换算到帽子的本地坐标）
  function hitHat(px, py) {
    const p = currentPose(); if (!p || !fit) return false;
    const src = source(); const mir = mirrored();
    const X = mir ? fit.x + (src.w - p.x) * fit.s : fit.x + p.x * fit.s, Y = fit.y + p.y * fit.s;
    const s = p.w * fit.s, a = -(mir ? -p.rot : p.rot);
    const dx = px - X, dy = py - Y;
    const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / s, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / s;
    // 素材的命中范围：帽檐中点往上到帽尖、垂下来的帽尖和绒球也算；翻转后帽尖换边，命中框跟着翻
    const tipX = S.flip ? 0.95 : -0.95, bodyX = S.flip ? -0.5 : 0.5;
    const lo = Math.min(tipX, bodyX), hi = Math.max(tipX, bodyX);
    return lx >= lo && lx <= hi && ly >= -0.62 && ly <= 0.16;
  }

  /* ---------- 手势：拖动帽子；双指缩放 + 旋转 ---------- */
  const pts = new Map();
  let hatDrag = null, pinch = null, lastTouchAt = -1e9;
  // iPhone Safari 在手指抬起后会补发一组「模拟鼠标」事件，手指事件之后的一小段时间里忽略鼠标类指针
  function isCompatMouse(e) {
    if (e.pointerType !== 'mouse') { if (e.pointerType === 'touch') lastTouchAt = performance.now(); return false; }
    return performance.now() - lastTouchAt < 700;
  }
  function scaleLimits() { return [0.4, 3]; }
  view.addEventListener('pointerdown', (e) => {
    if (isCompatMouse(e)) return;
    try { view.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) {
      hatDrag = hitHat(e.clientX, e.clientY) ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
      if (hatDrag) { U.haptic('tap'); showTip(''); }
    } else if (pts.size === 2) {
      hatDrag = null;
      const arr = Array.from(pts.values());
      pinch = { d0: Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y) || 1, a0: Math.atan2(arr[1].y - arr[0].y, arr[1].x - arr[0].x), pose: currentPose(), adj: { dx: S.adj.dx, dy: S.adj.dy, scale: S.adj.scale, rot: S.adj.rot } };
    }
  });
  view.addEventListener('pointermove', (e) => {
    if (isCompatMouse(e)) return;
    const p = pts.get(e.pointerId); if (!p) return;
    p.x = e.clientX; p.y = e.clientY;
    if (hatDrag && hatDrag.id === e.pointerId && pts.size === 1 && fit) {
      // 画面上的位移换回图片像素；镜像画面里往右拖，图片坐标是往左
      const sign = mirrored() ? -1 : 1;
      const dx = sign * (e.clientX - hatDrag.x) / fit.s, dy = (e.clientY - hatDrag.y) / fit.s;
      if (S.autoOn && S.auto) { S.adj.dx += dx / S.auto.w; S.adj.dy += dy / S.auto.w; }
      else if (S.manual) { S.manual.x += dx; S.manual.y += dy; }
      hatDrag.x = e.clientX; hatDrag.y = e.clientY;
      S.dirty = true;
    } else if (pinch && pts.size === 2) {
      const arr = Array.from(pts.values());
      const d = Math.hypot(arr[1].x - arr[0].x, arr[1].y - arr[0].y) || 1;
      let da = Math.atan2(arr[1].y - arr[0].y, arr[1].x - arr[0].x) - pinch.a0;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const k = d / pinch.d0;
      const lim = scaleLimits();
      if (S.autoOn && S.auto) { S.adj.scale = clamp(pinch.adj.scale * k, lim[0], lim[1]); S.adj.rot = pinch.adj.rot + (mirrored() ? -da : da); }
      else if (S.manual && pinch.pose) { const r = wRange(); S.manual.w = clamp(pinch.pose.w * k, r[0], r[1]); S.manual.rot = pinch.pose.rot + (mirrored() ? -da : da); }
      S.dirty = true;
    }
  });
  function endPointer(e) {
    if (isCompatMouse(e)) return;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 0) hatDrag = null;
  }
  view.addEventListener('pointerup', endPointer);
  view.addEventListener('pointercancel', endPointer);
  view.addEventListener('wheel', (e) => { e.preventDefault(); nudge(e.deltaY > 0 ? 0.92 : 1.08, 0); }, { passive: false });

  function nudge(fScale, dRot) {
    const lim = scaleLimits();
    if (S.autoOn && S.auto) { S.adj.scale = clamp(S.adj.scale * fScale, lim[0], lim[1]); S.adj.rot += dRot; }
    else if (S.manual) { const r = wRange(); S.manual.w = clamp(S.manual.w * fScale, r[0], r[1]); S.manual.rot += dRot; }
    S.dirty = true;
  }
  function resetHat() {
    S.adj = { dx: 0, dy: 0, scale: 1, rot: 0 };
    if (!S.autoOn) S.manual = S.auto ? { x: S.auto.x, y: S.auto.y, w: S.auto.w, rot: S.auto.rot } : defaultPose();
    S.dirty = true;
  }
  function setAuto(on) {
    if (S.autoOn === on) return;
    if (!on) { const p = currentPose(); if (p) S.manual = { x: p.x, y: p.y, w: p.w, rot: p.rot }; }
    S.autoOn = on;
    S.dirty = true;
    syncUi();
    showTip(on ? (S.auto ? '帽子会跟着脸走，刚才的调整仍然保留' : '找到脸后自动戴上') : '自动跟随已关：帽子钉在原地，随便拖', 1800);
  }
  $('#btnHatAuto').addEventListener('click', () => { U.haptic('toggle'); setAuto(!S.autoOn); });
  $('#btnHatSmaller').addEventListener('click', () => { U.haptic('tap'); nudge(0.9, 0); });
  $('#btnHatBigger').addEventListener('click', () => { U.haptic('tap'); nudge(1.1, 0); });
  $('#btnHatRotL').addEventListener('click', () => { U.haptic('tap'); nudge(1, -6 * Math.PI / 180); });
  $('#btnHatRotR').addEventListener('click', () => { U.haptic('tap'); nudge(1, 6 * Math.PI / 180); });
  $('#btnHatReset').addEventListener('click', () => { U.haptic('toggle'); resetHat(); showTip('帽子回到自动戴好的位置', 1400); });
  $('#btnHatFlip').addEventListener('click', () => { U.haptic('tap'); S.flip = !S.flip; S.dirty = true; syncUi(); showTip(S.flip ? '帽子已左右翻转' : '帽子翻回来了', 1200); });
  // 翻转镜头：前置 ↔ 后置，重新开相机（清掉后台恢复的标记，避免切回来时又用旧朝向重开）
  $('#btnCamFlip').addEventListener('click', () => {
    U.haptic('toggle');
    S.facing = S.facing === 'user' ? 'environment' : 'user';
    S.resumeCam = false;
    if (S.cam === 'running') { stopCam(); startCam(); }
    syncUi();
    showTip(S.facing === 'user' ? '已切到前置相机' : '已切到后置相机', 1500);
  });
  // 美颜开关：磨皮 + 提亮
  $('#btnBeauty').addEventListener('click', () => {
    U.haptic('toggle');
    S.beauty = !S.beauty;
    S.dirty = true; syncUi();
    showTip(S.beauty ? '美颜已开：磨皮提亮' : '美颜已关', 1500);
  });

  /* ---------- 人脸检测 ---------- */
  const detOpt = () => new faceapi.TinyFaceDetectorOptions({ inputSize: FACE_SIZE, scoreThreshold: 0.4 });
  async function detect(src) {
    const r = await faceapi.detectSingleFace(src, detOpt()).withFaceLandmarks(true);
    return r || null;
  }
  async function loadFace() {
    if (S.faceReady) return true;
    setStatus('正在加载人脸检测…', '');
    if (!window.faceapi) { setStatus('检测库没加载', 'warn'); showTip('人脸检测没加载出来，可以手动把帽子拖到头上'); return false; }
    try {
      await Promise.all([
        faceapi.nets.tinyFaceDetector.isLoaded ? Promise.resolve() : faceapi.nets.tinyFaceDetector.loadFromUri(WEIGHTS),
        faceapi.nets.faceLandmark68TinyNet.isLoaded ? Promise.resolve() : faceapi.nets.faceLandmark68TinyNet.loadFromUri(WEIGHTS)
      ]);
      S.faceReady = true;
      return true;
    } catch (e) {
      setStatus('检测没加载出来', 'warn');
      showTip('人脸检测没加载出来，可以手动把帽子拖到头上');
      return false;
    }
  }
  let loopId = 0;
  async function camLoop() {
    const id = ++loopId;
    while (id === loopId && S.cam === 'running') {
      if (S.faceReady && video.readyState >= 2 && !S.busy) {
        S.busy = true;
        try { const r = await detect(video); if (id !== loopId) break; if (r) onFace(r, true); else onNoFace(true); }
        catch (e) { /* 这一帧检测失败就等下一帧 */ }
        S.busy = false;
      }
      await sleep(90);
    }
  }

  /* ---------- 相机 ---------- */
  function camFail(msg) {
    S.cam = 'error';
    setStatus('相机没开', 'warn');
    showTip(msg);
    U.toast(msg, 2800);
    syncUi();
  }
  async function startCam() {
    if (S.cam === 'running' || S.cam === 'starting') return;
    setMode('cam');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camFail(window.isSecureContext ? '这个浏览器打不开相机' : '开相机需要 https（或 localhost）'); return; }
    S.cam = 'starting';
    setStatus('正在开启相机…', '');
    showTip('');
    syncUi();
    loadFace();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: S.facing, width: { ideal: 720 }, height: { ideal: 1280 } } });
      S.stream = stream;
      video.srcObject = stream;
      await video.play();
      if (!video.videoWidth) await new Promise((res) => { const t = setTimeout(res, 2500); video.addEventListener('loadedmetadata', () => { clearTimeout(t); res(); }, { once: true }); });
      S.cam = 'running';
      S.auto = null; S.manual = null; S.adj = { dx: 0, dy: 0, scale: 1, rot: 0 }; S.seenAt = performance.now();
      setStatus('相机已开启', 'lock');
      showTip('正对镜头，找到脸会自动戴上；拖动帽子可以调整，双指缩放旋转', 5000);
      syncUi(); layout();
      camLoop();
    } catch (e) {
      stopCam();
      camFail(e && e.name === 'NotAllowedError' ? '没有拿到相机权限，在浏览器设置里允许后重试' : '相机打不开：' + ((e && e.message) || '未知原因'));
    }
  }
  function stopCam() {
    loopId++;
    if (S.stream) S.stream.getTracks().forEach((t) => t.stop());
    S.stream = null; video.srcObject = null;
    S.cam = 'idle';
  }

  /* ---------- 照片 ---------- */
  function loadPhoto(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { U.toast('请选一张图片'); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      // 大图先缩到 1600 以内：检测快、内存小，保存出来也够清楚
      const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(2, Math.round(img.naturalWidth * k)); c.height = Math.max(2, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      S.photo = { el: c, w: c.width, h: c.height };
      S.auto = null; S.manual = null; S.adj = { dx: 0, dy: 0, scale: 1, rot: 0 }; S.seenAt = 0;
      S.dirty = true; syncUi();
      setStatus('照片已载入', 'lock');
      (async () => {
        if (!(await loadFace())) { S.manual = defaultPose(); S.dirty = true; return; }
        setStatus('正在找脸…', '');
        try {
          const r = await detect(S.photo.el);
          if (S.photo && S.photo.el === c) {
            if (r) { onFace(r, false); setStatus('已经戴上', 'lock'); showTip('拖动帽子可以调整，双指缩放旋转', 4000); }
            else { S.manual = defaultPose(); S.dirty = true; setStatus('没找到脸', 'warn'); showTip('这张照片里没检测到人脸，把帽子拖到头上就行'); }
          }
        } catch (e) { S.manual = defaultPose(); S.dirty = true; setStatus('检测失败', 'warn'); }
      })();
    };
    img.onerror = () => { URL.revokeObjectURL(url); U.toast('这张图片读不出来，换一张试试'); };
    img.src = url;
  }
  function pickPhoto() { el.file.value = ''; el.file.click(); }
  el.file.addEventListener('change', () => { if (el.file.files && el.file.files[0]) loadPhoto(el.file.files[0]); });

  /* ---------- 模式切换 ---------- */
  function setMode(m) {
    if (S.mode === m) return;
    if (S.mode === 'cam') stopCam();
    S.mode = m;
    S.auto = null; S.manual = null; S.adj = { dx: 0, dy: 0, scale: 1, rot: 0 };
    S.dirty = true;
    if (m === 'photo') { if (S.photo) setStatus('照片已载入', 'lock'); else setStatus('等一张照片', ''); showTip(S.photo ? '' : '选一张正面照片，自动戴上圣诞帽'); }
    else setStatus(S.cam === 'running' ? '相机已开启' : '相机没开', S.cam === 'running' ? 'lock' : '');
    syncUi();
  }
  el.modeCam.addEventListener('click', () => { U.haptic('tap'); if (S.mode !== 'cam') setMode('cam'); if (S.cam !== 'running') startCam(); });
  el.modePhoto.addEventListener('click', () => { U.haptic('tap'); setMode('photo'); });

  /* ---------- 拍照 / 保存 ---------- */
  // 把这一刻的画面和帽子合成一张原图尺寸的图
  function compose() {
    const src = source(); if (!src) return null;
    const p = currentPose();
    const c = document.createElement('canvas');
    c.width = src.w; c.height = src.h;
    const g = c.getContext('2d');
    const mir = mirrored();
    // 先把来源画好（需要美颜就先磨皮提亮），再统一按镜像处理
    if (S.beauty) {
      const b = beautyProcess(src.el, src.w, src.h);
      if (mir) { g.translate(src.w, 0); g.scale(-1, 1); }
      g.drawImage(b, 0, 0);
    } else {
      if (mir) { g.translate(src.w, 0); g.scale(-1, 1); }
      g.drawImage(src.el, 0, 0, src.w, src.h);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (p) drawHat(g, mir ? src.w - p.x : p.x, p.y, p.w, mir ? -p.rot : p.rot);
    return c;
  }
  async function save(c) {
    const blob = await U.canvasToBlob(c, 'image/jpeg', 0.92);
    U.showResult(blob, { kind: 'photo', name: 'santa-hat.jpg' });
  }
  $('#btnShutter').addEventListener('click', () => {
    const c = compose(); if (!c) return;
    U.haptic('star');
    save(c);
  });
  $('#btnSavePhoto').addEventListener('click', () => { const c = compose(); if (c) save(c); });
  $('#btnPick').addEventListener('click', () => { U.haptic('tap'); pickPhoto(); });

  /* ---------- 入口 ---------- */
  $('#btnStartCam').addEventListener('click', () => { U.haptic('tap'); startCam(); });
  $('#btnStartPhoto').addEventListener('click', () => { U.haptic('tap'); setMode('photo'); pickPhoto(); });
  $('#btnPickFirst').addEventListener('click', () => { U.haptic('tap'); pickPhoto(); });
  // 切到后台 / 锁屏：停掉相机（不然摄像头一直采集，耗电、隐私指示灯常亮）；
  // 回来时如果之前在相机模式，重新开。照片模式只标记重绘。
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (S.mode === 'cam' && S.cam === 'running') { S.resumeCam = true; stopCam(); syncUi(); }
    } else {
      S.dirty = true;
      if (S.resumeCam && S.mode === 'cam') { S.resumeCam = false; startCam(); }
    }
  });
  window.addEventListener('pagehide', () => { if (S.cam === 'running') stopCam(); });

  syncUi(); layout();
  loadFace().then((ok) => { if (ok && !S.mode) { showTip(''); setStatus('检测就绪', 'lock'); } });
  document.body.classList.toggle('tier-low', U.perf.tier() === 'low');

  // 给自动化测试 / 调试用
  window.__hat = { S: S, autoPose: autoPose, currentPose: currentPose, defaultPose: defaultPose, detect: detect, loadFace: loadFace,
    loadPhoto: loadPhoto, setMode: setMode, startCam: startCam, compose: compose, nudge: nudge, resetHat: resetHat, setAuto: setAuto,
    hitHat: hitHat, drawHat: drawHat, syncUi: syncUi, box: box, fit: () => fit };
})();
