/* shared ui helpers (no dependencies) */
(function (global) {
  'use strict';
  const U = {};

  U.$ = (s, r) => (r || document).querySelector(s);
  U.$$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  U.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.easeOutBack = function (t) {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  U.easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  U.isWeChat = /MicroMessenger/i.test(navigator.userAgent);
  U.isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);

  const pad = n => (n < 10 ? '0' + n : '' + n);
  U.clockText = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  U.startClock = function (el) {
    if (!el) return;
    const tick = () => { el.textContent = U.clockText(); };
    tick();
    return setInterval(tick, 1000);
  };

  let toastTimer = 0;
  U.toast = function (msg, ms) {
    const el = U.$('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), ms || 2200);
  };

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
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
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
        await navigator.share({ files: [file], title: 'AR 圣诞树', text: '送你一棵会发光的圣诞树 🎄' });
        return 'shared';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelled';
      }
    }
    U.download(blob, name);
    return 'downloaded';
  };

  /* 成品预览弹窗：预览 + 分享/保存 */
  U.showResult = function (blob, opt) {
    opt = opt || {};
    const kind = opt.kind || 'photo';
    const name = opt.name || (kind === 'photo' ? 'ar-xmas.png' : 'ar-xmas.webm');
    const url = URL.createObjectURL(blob);
    let modal = U.$('#resultModal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'resultModal';
      modal.className = 'result-modal';
      document.body.appendChild(modal);
    }
    const wechat = U.isWeChat;
    modal.innerHTML =
      '<div class="result-card">' +
        '<div class="result-media">' +
          (kind === 'photo'
            ? '<img alt="AR 圣诞树成品" src="' + url + '">'
            : '<video src="' + url + '" controls autoplay loop playsinline muted></video>') +
        '</div>' +
        '<div class="result-tip">' + (opt.tip || (kind === 'photo'
          ? (wechat ? '长按图片可保存 / 发送给朋友' : '点「分享 / 保存」发送给朋友，或长按图片保存')
          : (wechat ? '微信内若无法保存视频，请点右上角「在浏览器打开」' : '点「分享 / 保存」发送给朋友或存入相册'))) + '</div>' +
        '<div class="result-actions">' +
          '<button class="btn-ghost" data-act="close" type="button">继续玩</button>' +
          '<button class="btn-solid" data-act="share" type="button">' + (kind === 'photo' && wechat ? '保存图片' : '分享 / 保存') + '</button>' +
        '</div>' +
      '</div>';
    modal.classList.add('show');
    const close = function () {
      modal.classList.remove('show');
      modal.innerHTML = '';
      setTimeout(() => URL.revokeObjectURL(url), 800);
    };
    modal.onclick = function (e) {
      const act = e.target && e.target.dataset ? e.target.dataset.act : null;
      if (e.target === modal || act === 'close') close();
      if (act === 'share') {
        if (kind === 'photo' && wechat) {
          U.toast('长按上方图片即可保存或发送');
          return;
        }
        U.shareOrSave(blob, name).then(function (r) {
          if (r === 'downloaded') U.toast(U.isIOS ? '已尝试保存，若未弹出请长按预览图保存' : '已开始下载');
        });
      }
    };
    if (opt.onClose) {
      const orig = close;
      modal.addEventListener('click', function h(e) {
        if (e.target === modal || (e.target.dataset && e.target.dataset.act === 'close')) {
          modal.removeEventListener('click', h);
          opt.onClose();
        }
      });
    }
    return { close: close };
  };

  U.pickVideoMime = function (lowFps) {
    if (!window.MediaRecorder) return '';
    // 注意：
    // 1) 部分 Chrome 版本 isTypeSupported('video/mp4;codecs=avc1.42E01E') 返回 true 却录不出数据，改用不带 codecs 的 'video/mp4'；
    // 2) 实测帧率很低（<12fps，旧机/后台繁忙）时 mp4 硬编可能一个数据块都不吐，而 VP8/VP9 WebM 低帧率也能正常出片，
    //    所以低帧率时优先 WebM（Safari 不支持 WebM 时会自动跳过选到 mp4）。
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
    if (!window.MediaRecorder || !this.mime) { this.onError({ message: '浏览器不支持录像（MediaRecorder）' }); return false; }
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

  /* ---------- 本地偏好（主题 / 水印 / 铃声等，localStorage 不可用时静默退化） ---------- */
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
    const p = n => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
  };

  /* 成品水印：底部渐变压暗 + 手写体 Merry Christmas + 日期 + 右下角 ✦ AR XMAS
   * opt: { color:'#ffe9bd', sub:'2026.12.25 · AR XMAS' }，尺寸按画布短边自适应。
   * 水印先画到离屏画布缓存（含阴影的文字只画一次），之后每帧/每张照片只是 drawImage，录像逐帧也很轻。 */
  const _wmCache = {};
  U.drawWatermark = function (ctx, W, H, opt) {
    opt = opt || {};
    const key = W + 'x' + H + '|' + (opt.color || '') + '|' + (opt.sub || '');
    let c = _wmCache[key];
    if (!c) {
      c = document.createElement('canvas');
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
    const col = opt.color || '#ffe9bd';
    ctx.save();
    const g = ctx.createLinearGradient(0, H - s * 4.4, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.46)');
    ctx.fillStyle = g;
    ctx.fillRect(0, H - s * 4.4, W, s * 4.4);

    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = s * 0.42;
    ctx.shadowOffsetY = s * 0.08;

    // 左上主标题
    ctx.textAlign = 'left';
    ctx.fillStyle = col;
    ctx.font = 'italic 700 ' + (s * 1.3).toFixed(1) + 'px Georgia, "Times New Roman", "Songti SC", "Noto Serif SC", serif';
    ctx.fillText('Merry Christmas', m, H - m - s * 0.66);

    // 副标题（日期 + 标记）
    ctx.shadowBlur = s * 0.28;
    ctx.fillStyle = 'rgba(255,255,255,0.84)';
    ctx.font = '600 ' + (s * 0.56).toFixed(1) + 'px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText(opt.sub || (U.todayStr() + '  ·  AR XMAS'), m + s * 0.05, H - m);

    // 右下角小标
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,233,189,0.92)';
    ctx.font = '700 ' + (s * 0.56).toFixed(1) + 'px -apple-system, "PingFang SC", "Noto Sans SC", sans-serif';
    ctx.fillText('✦ AR XMAS', W - m, H - m);
    ctx.restore();
  }

  global.U = U;
})(window);
