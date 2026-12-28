/* util.js — 共用工具（无依赖）
 * DOM / 提示 / 偏好 / 分享导出 / 录像 / 水印 + 界面图标 / 触感反馈 / 性能分级 / 摇一摇检测 / dialog 面板 */
(function (global) {
  'use strict';
  const U = {};
  const doc = document;

  /* ---------- 基础 ---------- */
  U.$ = (s, r) => (r || doc).querySelector(s);
  U.$$ = (s, r) => Array.from((r || doc).querySelectorAll(s));
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.easeOutBack = function (t) {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  U.easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  U.isWeChat = /MicroMessenger/i.test(navigator.userAgent);
  U.isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  U.isAndroid = /Android/i.test(navigator.userAgent);
  U.isTouch = !!(global.matchMedia && global.matchMedia('(pointer: coarse)').matches);
  U.reduceMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const pad = n => (n < 10 ? '0' + n : '' + n);
  U.clockText = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

  /* ---------- 提示（吐司） ---------- */
  let toastTimer = 0;
  U.toast = function (msg, ms) {
    const el = U.$('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2200);
  };

  /* ---------- 界面图标：lucide 线条风格（24 网格 / 1.5 描边），内联 SVG ---------- */
  const ICONS = {
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
    video: '<path d="m22 8-6 4 6 4V8Z"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
    more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
    'volume-on': '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
    'volume-off': '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6"/><path d="m16 9 6 6"/>',
    palette: '<circle cx="13.5" cy="6.5" r=".6"/><circle cx="17.5" cy="10.5" r=".6"/><circle cx="8.5" cy="7.5" r=".6"/><circle cx="6.5" cy="12.5" r=".6"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.7-.4-1.1a1.6 1.6 0 0 1 1.6-1.7h2a5.5 5.5 0 0 0 5.5-5.5C22 6 17.5 2 12 2z"/>',
    tree: '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z"/><path d="M12 22v-3"/>',
    lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5C17.7 10.6 18 9.3 18 8A6 6 0 0 0 6 8c0 1.3.3 2.6 1.5 3.5.8.8 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    reset: '<path d="M3 12a9 9 0 1 0 9-9 9.7 9.7 0 0 0-6.7 2.7L3 8"/><path d="M3 3v5h5"/>',
    sliders: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
    close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    sparkles: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 16v4"/><path d="M17 18h4"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    hat: '<path d="M4 18.5a8 2.5 0 1 0 16 0a8 2.5 0 1 0-16 0"/><path d="M6.4 17.4c-.5-4.8 1.9-9.5 7-12.3 1.6-.9 3.6-.2 4.1 1.5.4 1.4-.7 2.7-2.2 2.7"/><circle cx="18.6" cy="8.4" r="1.6"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
    share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
    'eye-off': '<path d="M9.9 9.9a3 3 0 1 0 4.2 4.2"/><path d="M10.7 5.1A10.4 10.4 0 0 1 12 5c7 0 10 7 10 7a13.2 13.2 0 0 1-1.7 2.7"/><path d="M6.6 6.6A13.5 13.5 0 0 0 2 12s3 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="m2 2 20 20"/>',
    phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
    orbit: '<circle cx="12" cy="12" r="3"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><path d="M10.4 21.9a10 10 0 0 0 9.9-15.4"/><path d="M13.5 2.1a10 10 0 0 0-9.8 15.4"/>',
    vibrate: '<path d="m2 8 2 2-2 2 2 2-2 2"/><path d="m22 8-2 2 2 2-2 2 2 2"/><rect x="8" y="4" width="8" height="16" rx="1"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
    snowflake: '<path d="M2 12h20"/><path d="M12 2v20"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
    rotate: '<path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.7L21 8"/><path d="M21 3v5h-5"/>',
    flipH: '<path d="M12 3v18"/><path d="M8 7 3 12l5 5V7Z"/><path d="m16 7 5 5-5 5V7Z"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3z"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
    ball: '<circle cx="12" cy="13.5" r="6.5"/><path d="M10 4h4v3h-4z"/>',
    cane: '<path d="M15 21V8a4 4 0 0 0-8 0v1"/><path d="M7 11h3"/>',
    bow: '<path d="M10.6 11.2 5.6 8.4a1.7 1.7 0 0 0-2.6 1.5v4.2a1.7 1.7 0 0 0 2.6 1.5l5-2.8"/><path d="m13.4 11.2 5-2.8a1.7 1.7 0 0 1 2.6 1.5v4.2a1.7 1.7 0 0 1-2.6 1.5l-5-2.8"/><rect x="10.4" y="10.2" width="3.2" height="3.6" rx="1"/><path d="m11.4 13.8-1.6 6.4 2.2-1.4 2.2 1.4-1.6-6.4"/>',
    icicle: '<path d="M3 7h18"/><path d="m6 7 1.5 9L9 7"/><path d="m10.5 7 1.5 13L13.5 7"/><path d="m15 7 1.5 8L18 7"/>',
    hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="m7 15-1.8-1.8a2 2 0 0 0-2.8 2.8l3.6 3.6C7.5 21.1 9.2 22 12 22h2a8 8 0 0 0 8-8V7a2 2 0 0 0-4 0v5"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
    zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
    'long-press': '<circle cx="12" cy="11" r="7"/><path d="M12 8v3"/><path d="M5 21h14"/>',
    shake: '<path d="m2 8 2 2-2 2 2 2-2 2"/><path d="m22 8-2 2 2 2-2 2 2 2"/><rect x="8" y="4" width="8" height="16" rx="1"/>'
  };
  U.icon = function (name) {
    const body = ICONS[name] || ICONS.info;
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  };
  /* 把页面里的 <span class="ico" data-ico="camera"></span> 换成内联 SVG */
  U.hydrateIcons = function (root) {
    U.$$('[data-ico]', root || doc).forEach(function (el) {
      if (el.dataset.ready) return;
      el.innerHTML = U.icon(el.dataset.ico);
      el.dataset.ready = '1';
      el.setAttribute('aria-hidden', 'true');
    });
  };
  U.setPressed = function (el, on) { if (el) el.setAttribute('aria-pressed', on ? 'true' : 'false'); };

  /* ---------- 触感反馈（Android Chrome / 微信内核支持；iOS Safari 无此 API，静默跳过） ---------- */
  const HAPTIC = {
    tap: 8, toggle: 6, place: 10, gift: 12, hold: 18,
    star: [10, 40, 14], remove: [10, 30, 10],
    gust: [8, 40, 8, 40, 8], shake: [12, 50, 12, 50, 12]
  };
  U.hapticsSupported = typeof navigator.vibrate === 'function';
  U.hapticsOn = function () { return U.hapticsSupported && U.prefs.get('haptics', true) !== false; };
  U.haptic = function (kind) {
    if (!U.hapticsOn()) return;
    try { navigator.vibrate(HAPTIC[kind] || kind || HAPTIC.tap); } catch (e) { /* ignore */ }
  };

  /* ---------- 性能分级：先按 GPU / 内存 / 核数预估，运行中再按实测帧率逐级下调 ---------- */
  U.perf = (function () {
    let gpu = '';
    try {
      const c = doc.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    } catch (e) { gpu = ''; }
    const cores = navigator.hardwareConcurrency || 4;
    const mem = navigator.deviceMemory || 4;
    let tier = 'high';
    if (/Mali-4|Mali-T?(4|5|6|7|8)[ _]|Adreno \(TM\) [1-4]|PowerVR|SwiftShader|llvmpipe|Software/i.test(gpu) || mem <= 2) tier = 'low';
    else if (/Mali-G5|Mali-G7[01]|Adreno \(TM\) 5|Adreno \(TM\) 6[01]/i.test(gpu) || cores <= 6 || mem <= 3) tier = 'mid';
    const CFG = {
      high: { dpr: 2, bloom: true, bloomScale: 1, shadow: 1024, particles: 1 },
      mid: { dpr: 1.75, bloom: true, bloomScale: 0.6, shadow: 512, particles: 0.72 },
      low: { dpr: 1.3, bloom: false, bloomScale: 0.5, shadow: 0, particles: 0.48 }
    };
    const api = {
      gpu: gpu,
      tier: () => tier,
      cfg: () => CFG[tier],
      maxDpr: () => Math.min(global.devicePixelRatio || 1, CFG[tier].dpr),
      downgrade: function () {
        if (tier === 'high') tier = 'mid'; else if (tier === 'mid') tier = 'low'; else return false;
        (api.listeners || []).forEach(function (fn) { fn(tier, CFG[tier]); });
        return true;
      },
      onChange: function (fn) { (api.listeners = api.listeners || []).push(fn); }
    };
    return api;
  })();

  /* ---------- 帧率哨兵：指数滑动平均，连续 2.5 秒低于阈值才回调；刚就绪 / 刚回到前台 / 刚降配后宽限 1.5 秒 ---------- */
  U.fpsGuard = function (onSlow, opts) {
    opts = opts || {};
    const limit = opts.limit || 38, hold = opts.hold || 2500, grace = opts.grace || 1500;
    let fps = 60, slowSince = 0, ignoreUntil = 0;
    const api = {
      fps: function () { return fps; },
      reset: function () { fps = 60; slowSince = 0; ignoreUntil = performance.now() + grace; },
      frame: function (rawDt, now) {
        if (now < ignoreUntil) return;
        if (rawDt > 0.002 && rawDt < 1) fps = fps * 0.9 + (1 / rawDt) * 0.1;
        if (fps >= limit) { slowSince = 0; return; }
        if (!slowSince) { slowSince = now; return; }
        if (now - slowSince > hold) { api.reset(); onSlow(fps); }
      }
    };
    document.addEventListener('visibilitychange', function () { if (!document.hidden) api.reset(); });
    api.reset();
    return api;
  };

  /* ---------- 摇一摇：devicemotion 加速度突变计数（1.1 秒内 ≥3 次峰值），带冷却 ---------- */
  U.watchShake = function (onShake, opts) {
    opts = opts || {};
    const threshold = opts.threshold || 15, windowMs = opts.windowMs || 1100, cooldown = opts.cooldown || 1700;
    let last = null, peaks = [], lastFire = 0, stopped = false;
    function onMotion(e) {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x == null) return;
      if (last) {
        const d = Math.hypot(a.x - last.x, a.y - last.y, a.z - last.z);
        const now = performance.now();
        if (d > threshold) {
          peaks.push(now);
          peaks = peaks.filter(function (t) { return now - t < windowMs; });
          if (peaks.length >= 3 && now - lastFire > cooldown) {
            peaks = []; lastFire = now;
            onShake();
          }
        }
      }
      last = { x: a.x, y: a.y, z: a.z };
    }
    function start() { if (!stopped) global.addEventListener('devicemotion', onMotion, true); }
    const api = { stop: function () { stopped = true; global.removeEventListener('devicemotion', onMotion, true); } };
    U.requestMotionPermission().then(function (ok) { if (ok) start(); else if (opts.onDenied) opts.onDenied(); });
    return api;
  };
  /* iOS 13+ 的运动传感器需要用户手势里请求授权；其他环境直接可用 */
  U.motionPermissionNeeded = !!(global.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function');
  U.requestMotionPermission = function () {
    if (!U.motionPermissionNeeded) return Promise.resolve(true);
    try {
      return DeviceOrientationEvent.requestPermission().then(function (r) { return r === 'granted'; }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  };

  /* ---------- dialog 面板（原生 <dialog>；老内核无此 API 时退回 open 属性） ---------- */
  U.openPanel = function (dlg) {
    if (!dlg || dlg.open) return;
    if (typeof dlg.show === 'function') { try { dlg.show(); return; } catch (e) { /* fall through */ } }
    dlg.setAttribute('open', '');
  };
  U.closePanel = function (dlg) {
    if (!dlg) return;
    if (typeof dlg.close === 'function') { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } }
    else dlg.removeAttribute('open');
  };
  U.openModal = function (dlg) {
    if (!dlg || dlg.open) return;
    if (typeof dlg.showModal === 'function') { try { dlg.showModal(); return; } catch (e) { /* fall through */ } }
    U.openPanel(dlg);
  };

  /* ---------- 导出 / 分享 / 录像 ---------- */
  U.canvasToBlob = function (canvas, type, quality) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) {
        canvas.toBlob(b => resolve(b), type || 'image/png', quality);
      } else {
        const data = atob(canvas.toDataURL(type || 'image/png').split(',')[1]);
        const arr = new Uint8Array(data.length);
        for (let i = 0; i < data.length; i++) arr[i] = data.charCodeAt(i);
        resolve(new Blob([arr], { type: type || 'image/png' }));
      }
    });
  };

  U.download = function (blob, name) {
    const url = URL.createObjectURL(blob);
    const a = doc.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    doc.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };

  /* 系统分享（支持文件分享时），否则降级下载 */
  U.shareOrSave = async function (blob, name) {
    let file = null;
    try { file = new File([blob], name, { type: blob.type || 'application/octet-stream' }); } catch (e) { /* ignore */ }
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
      try {
        await navigator.share({ files: [file], title: 'AR 圣诞树', text: '送你一棵会发光的圣诞树' });
        return 'shared';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
      }
    }
    U.download(blob, name);
    return 'downloaded';
  };

  /* 成品预览（模态 dialog）：预览 + 分享 / 保存 */
  U.showResult = function (blob, opt) {
    opt = opt || {};
    const kind = opt.kind || 'photo';
    const name = opt.name || (kind === 'photo' ? 'ar-xmas.png' : 'ar-xmas.webm');
    const url = URL.createObjectURL(blob);
    let modal = U.$('#resultModal');
    if (!modal) {
      modal = doc.createElement('dialog');
      modal.id = 'resultModal';
      modal.className = 'result';
      doc.body.appendChild(modal);
    }
    const wechat = U.isWeChat;
    const tip = opt.tip || (kind === 'photo'
      ? (wechat ? '长按图片可保存或发给朋友' : '分享给朋友，或长按图片保存')
      : (wechat ? '微信内若无法保存视频，请点右上角「在浏览器打开」' : '分享给朋友，或保存到相册'));
    modal.innerHTML =
      '<h2 id="resultTitle" class="visually-hidden">成品预览</h2>' +
      '<div class="result-media">' +
        (kind === 'photo'
          ? '<img alt="AR 圣诞树成品" src="' + url + '">'
          : '<video src="' + url + '" controls autoplay loop playsinline muted></video>') +
      '</div>' +
      '<div class="result-body">' +
        '<p class="result-tip">' + tip + '</p>' +
        '<div class="result-actions">' +
          '<button class="btn" data-act="close" type="button">继续玩</button>' +
          '<button class="btn btn-primary" data-act="share" type="button">' + (kind === 'photo' && wechat ? '知道了' : '分享 / 保存') + '</button>' +
        '</div>' +
      '</div>';
    modal.setAttribute('aria-labelledby', 'resultTitle');
    U.hydrateIcons(modal);
    const close = function () {
      U.closePanel(modal);
      modal.innerHTML = '';
      setTimeout(() => URL.revokeObjectURL(url), 800);
      if (opt.onClose) opt.onClose();
    };
    modal.onclick = function (e) {
      const actEl = e.target.closest ? e.target.closest('[data-act]') : null;
      const act = actEl ? actEl.dataset.act : null;
      if (e.target === modal || act === 'close') close();
      if (act === 'share') {
        if (kind === 'photo' && wechat) { U.toast('长按上方图片即可保存或发送'); return; }
        U.shareOrSave(blob, name).then(function (r) {
          if (r === 'downloaded') U.toast(U.isIOS ? '已尝试保存，若未弹出请长按预览图保存' : '已开始下载');
        });
      }
    };
    U.openModal(modal);
    return { close: close };
  };

  U.pickVideoMime = function (lowFps) {
    if (!global.MediaRecorder) return '';
    // 部分 Chrome 版本 isTypeSupported('video/mp4;codecs=avc1.42E01E') 返回 true 却录不出数据，改用不带 codecs 的 'video/mp4'；
    // 帧率很低（<12fps）时 mp4 硬编可能一个数据块都不吐，所以低帧率优先 WebM（Safari 不支持 WebM 时会自动选到 mp4）。
    const list = lowFps
      ? ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/mp4', 'video/webm']
      : ['video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    for (let i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) { /* ignore */ }
    }
    return '';
  };

  /* 录制一块 canvas（2D 合成画布），返回控制器 */
  U.CanvasRecorder = function (canvas, opt) {
    opt = opt || {};
    this.canvas = canvas;
    this.fps = opt.fps || 30;
    this.maxMs = opt.maxMs || 15000;
    this.bitrate = opt.bitrate || 5000000;
    this.onTick = opt.onTick || function () {};
    this.onDone = opt.onDone || function () {};
    this.onError = opt.onError || function () {};
    this.mime = opt.mime || U.pickVideoMime();
    this.rec = null;
    this.stream = null;
    this.chunks = [];
    this.timer = 0;
    this.tickTimer = 0;
    this.startedAt = 0;
    this.active = false;
  };
  U.CanvasRecorder.prototype.start = function () {
    if (this.active) return false;
    if (!global.MediaRecorder || !this.mime) { this.onError({ message: '浏览器不支持录像（MediaRecorder）' }); return false; }
    try {
      this.stream = this.canvas.captureStream(this.fps);
      const opts = { videoBitsPerSecond: this.bitrate };
      if (this.mime) opts.mimeType = this.mime;
      this.rec = new MediaRecorder(this.stream, opts);
    } catch (e) {
      this.onError(e);
      return false;
    }
    const self = this;
    this.chunks = [];
    this.rec.ondataavailable = function (e) { if (e.data && e.data.size) self.chunks.push(e.data); };
    this.rec.onstop = function () {
      const type = (self.mime || 'video/webm').split(';')[0];
      const blob = new Blob(self.chunks, { type: type });
      self.chunks = [];
      self.onDone(blob, type);
    };
    this.rec.onerror = function (e) { self.onError(e); };
    try { this.rec.start(250); } catch (e) { this.onError(e); return false; }
    this.active = true;
    this.startedAt = Date.now();
    this.timer = setTimeout(() => self.stop(), this.maxMs);
    this.tickTimer = setInterval(function () {
      self.onTick(Math.min(self.maxMs, Date.now() - self.startedAt), self.maxMs);
    }, 200);
    return true;
  };
  U.CanvasRecorder.prototype.stop = function () {
    if (!this.active) return;
    this.active = false;
    clearTimeout(this.timer);
    clearInterval(this.tickTimer);
    try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch (e) { /* ignore */ }
    try { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ }
  };

  U.fmtSec = function (ms) {
    const s = Math.floor(ms / 1000);
    return (s < 10 ? '0' : '') + s;
  };

  /* ---------- 本地偏好（localStorage 不可用时静默退化） ---------- */
  U.prefs = {
    get: function (k, def) {
      try {
        const v = localStorage.getItem('xmas.' + k);
        return v === null ? def : JSON.parse(v);
      } catch (e) { return def; }
    },
    set: function (k, v) {
      try { localStorage.setItem('xmas.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ }
    }
  };

  U.todayStr = function (d) {
    d = d || new Date();
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate());
  };

  /* 成品水印：底部轻压暗 + 衬线 Merry Christmas + 日期 · AR 圣诞树。先画进离屏画布缓存，之后每帧 / 每张只是 drawImage。 */
  const _wmCache = {};
  U.drawWatermark = function (ctx, W, H, opt) {
    opt = opt || {};
    const key = W + 'x' + H + '|' + (opt.color || '') + '|' + (opt.sub || '');
    let c = _wmCache[key];
    if (!c) {
      c = doc.createElement('canvas');
      c.width = W; c.height = H;
      paintWatermark(c.getContext('2d'), W, H, opt);
      _wmCache[key] = c;
      const keys = Object.keys(_wmCache);
      if (keys.length > 6) delete _wmCache[keys[0]];
    }
    ctx.drawImage(c, 0, 0);
  };
  function paintWatermark(ctx, W, H, opt) {
    const s = Math.max(15, Math.min(W, H) * 0.042);
    const m = s * 0.95;
    const col = opt.color || '#e9b65b';
    ctx.save();
    const g = ctx.createLinearGradient(0, H - s * 4.6, 0, H);
    g.addColorStop(0, 'rgba(7,8,13,0)');
    g.addColorStop(1, 'rgba(7,8,13,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - s * 4.6, W, s * 4.6);

    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = s * 0.36;
    ctx.shadowOffsetY = s * 0.06;

    ctx.textAlign = 'left';
    ctx.fillStyle = col;
    ctx.font = 'italic 400 ' + (s * 1.3).toFixed(1) + 'px Georgia, "Times New Roman", "Songti SC", "Noto Serif SC", serif';
    ctx.fillText('Merry Christmas', m, H - m - s * 0.62);

    ctx.shadowBlur = s * 0.24;
    ctx.fillStyle = 'rgba(238,240,245,0.88)';
    ctx.font = '400 ' + (s * 0.54).toFixed(1) + 'px -apple-system, "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", sans-serif';
    ctx.fillText(opt.sub || (U.todayStr() + '  ·  AR 圣诞树'), m + s * 0.04, H - m);
    ctx.restore();
  }

  /* 加载进度条：把 loaded / total 写进 <progress> 与彩球填充 */
  U.setProgress = function (p) {
    const wrap = U.$('#loading');
    if (!wrap) return;
    const bar = U.$('progress', wrap);
    if (bar) {
      if (p == null) bar.removeAttribute('value');
      else bar.value = U.clamp(p, 0, 1);
    }
    wrap.style.setProperty('--p', p == null ? 0 : U.clamp(p, 0, 1));
    const pct = U.$('[data-pct]', wrap);
    if (pct) pct.textContent = p == null ? '' : Math.round(p * 100) + '%';
  };

  /* 横向可滑的一排按钮：没滑到头时给行加 edge-end（样式里做右缘渐隐）。返回手动同步的函数，行从隐藏变显示后要调一次 */
  U.scrollFade = function (el) {
    if (!el) return null;
    const sync = function () {
      const more = el.scrollWidth - el.clientWidth - el.scrollLeft;
      el.classList.toggle('edge-end', more > 4);
    };
    el.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
    return sync;
  };

  global.U = U;
})(window);
