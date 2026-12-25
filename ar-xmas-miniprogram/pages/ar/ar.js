/* pages/ar/ar.js — 真实 AR：camera 实景 + Canvas 2D 透明层叠加 3D 圣诞树（可拖 / 缩放 / 旋转）+ 拍照合成 */
const StageLib = require('../../utils/stage.js');
const Sparks = require('../../utils/sparks.js');

const TAN25 = Math.tan(25 * Math.PI / 180);
const BASE_SCALE = 1.15;

Page({
  data: {
    sb: 24,
    safeBottom: 16,
    clock: '--:--',
    clean: false,
    flash: 'off',
    camError: '',
    toast: '',
    photo: '',
    showTip: true
  },

  onLoad: function () {
    let sys = {};
    try { sys = wx.getSystemInfoSync() || {}; } catch (e) { /* ignore */ }
    const safeBottom = sys.safeArea && sys.screenHeight ? Math.max(0, sys.screenHeight - sys.safeArea.bottom) : 0;
    this.setData({ sb: sys.statusBarHeight || 24, safeBottom: safeBottom });
    this._toastTimer = null;
    this._tipTimer = null;
  },

  onReady: function () {
    try { this.camCtx = wx.createCameraContext(); } catch (e) { this.camCtx = null; }
    this.initCanvas();
  },

  onShow: function () {
    if (this.canvas) {
      this.last = Date.now();
      this.running = true;
      this.loop();
    }
    this.startClock();
    if (!this._tipTimer) {
      this._tipTimer = setTimeout(() => {
        if (this.data.showTip) this.setData({ showTip: false });
      }, 9000);
    }
  },

  onHide: function () {
    this.running = false;
    this.stopClock();
  },

  onUnload: function () {
    this.running = false;
    this.stopClock();
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._tipTimer) clearTimeout(this._tipTimer);
  },

  /* ---------- 画布 ---------- */
  initCanvas: function () {
    const q = wx.createSelectorQuery().in(this);
    q.select('#ar').fields({ node: true, size: true }).exec((res) => {
      const info = res && res[0];
      if (!info || !info.node) { this.showToast('画布初始化失败'); return; }
      const sys = wx.getSystemInfoSync();
      const dpr = Math.min(sys.pixelRatio || 2, 2);
      const w = info.width, h = info.height;
      const canvas = info.node;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      ctx.scale(dpr, dpr);

      this.canvas = canvas;
      this.ctx = ctx;
      this.w = w; this.h = h; this.dpr = dpr;

      this.stage = StageLib.create();
      this.stage.state.autoRotate = false;
      this.stage.state.rotateSpeed = 0.2;
      this.stage.anchor.x = 0;
      this.stage.anchor.y = 0;
      this.stage.anchor.z = 0;
      this.stage.anchor.rotY = 0;
      this.stage.anchor.scale = BASE_SCALE;
      this.userScale = 1;

      this.touching = false;
      this.lastInteract = 0;
      this.last = Date.now();
      this.pillAt = 0;
      this.sparks = Sparks.create();
      this.sparks.setPalette(this.stage.theme());
      this.running = true;
      this.loop();
    });
  },

  loop: function () {
    if (!this.running || !this.canvas) return;
    const raf = this.canvas.requestAnimationFrame ? this.canvas.requestAnimationFrame.bind(this.canvas) : (fn) => setTimeout(fn, 16);
    raf(() => {
      if (!this.running) return;
      this.frame();
      this.loop();
    });
  },

  frame: function () {
    const now = Date.now();
    let dt = (now - this.last) / 1000;
    this.last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    // 空闲时缓慢自转展示
    const idle = !this.touching && (now - this.lastInteract > 2600);
    this.stage.state.autoRotate = idle;
    this.stage.update(dt);
    this.stage.draw(this.ctx, this.w, this.h, 'ar');
    if (this.sparks) { this.sparks.update(dt); this.sparks.draw(this.ctx); }
  },

  /* 世界单位 / 屏幕像素（与 stage.js 的 AR 相机取景保持一致） */
  worldPerPx: function () {
    const bs = this.stage.state.baseScale;
    const aspect = this.w / this.h;
    const ringW = 0.39 * 2 * bs * 1.08;
    const d = Math.max((bs * 1.16 + 0.10) / (2 * TAN25), ringW / (0.94 * 2 * TAN25 * aspect));
    return (2 * TAN25 * d) / this.h;
  },

  /* ---------- 时钟 / 提示 ---------- */
  startClock: function () {
    this.stopClock();
    this.tickClock();
    this._clockTimer = setInterval(() => this.tickClock(), 10000);
  },
  stopClock: function () {
    if (this._clockTimer) { clearInterval(this._clockTimer); this._clockTimer = null; }
  },
  tickClock: function () {
    const d = new Date();
    const p = (n) => (n < 10 ? '0' + n : '' + n);
    const clock = p(d.getHours()) + ':' + p(d.getMinutes());
    if (clock !== this.data.clock) this.setData({ clock: clock });
  },
  showToast: function (text, ms) {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this.setData({ toast: text });
    this._toastTimer = setTimeout(() => { this.setData({ toast: '' }); }, ms || 1800);
  },

  /* ---------- 手势：摆放 ---------- */
  onTouchStart: function (e) {
    if (this.data.clean) { this.setData({ clean: false }); return; }
    if (this.data.showTip) { this.setData({ showTip: false }); if (this._tipTimer) clearTimeout(this._tipTimer); }
    this.touching = true;
    this.lastInteract = Date.now();
    const ts = e.touches || [];
    if (ts.length === 1) {
      const now = Date.now();
      if (this._lastTap && now - this._lastTap < 300 && this._tapMoved !== true) {
        this.resetAnchor();
        this._lastTap = 0;
      } else {
        this._lastTap = now;
        this._tapMoved = false;
        this._moveAcc = 0;
      }
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
      this._downX = ts[0].clientX; this._downY = ts[0].clientY; this._downT = Date.now(); this._downMoved = false;
    } else if (ts.length >= 2) {
      this._tapMoved = true; this._downMoved = true;
      const a = ts[0], b = ts[1];
      this._pinch = {
        d: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1,
        ang: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX),
        cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + b.clientY) / 2,
        scale0: this.userScale,
        rot0: this.stage.anchor.rotY,
        x0: this.stage.anchor.x, y0: this.stage.anchor.y
      };
    }
  },
  onTouchMove: function (e) {
    const ts = e.touches || [];
    this.lastInteract = Date.now();
    const A = this.stage.anchor;
    const k = this.worldPerPx();
    if (ts.length === 1 && this._tx !== undefined) {
      const dx = ts[0].clientX - this._tx, dy = ts[0].clientY - this._ty;
      this._moveAcc = (this._moveAcc || 0) + Math.abs(dx) + Math.abs(dy);
      if (this._moveAcc > 10) { this._tapMoved = true; this._downMoved = true; }
      A.x = Math.max(-0.75, Math.min(0.75, A.x + dx * k));
      A.y = Math.max(-0.35, Math.min(0.95, A.y - dy * k));
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
    } else if (ts.length >= 2 && this._pinch) {
      const a = ts[0], b = ts[1];
      const p = this._pinch;
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1;
      const ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
      const cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
      this.userScale = Math.max(0.55, Math.min(1.7, p.scale0 * d / p.d));
      A.scale = BASE_SCALE * this.userScale;
      A.rotY = p.rot0 - (ang - p.ang);
      A.x = Math.max(-0.75, Math.min(0.75, p.x0 + (cx - p.cx) * k));
      A.y = Math.max(-0.35, Math.min(0.95, p.y0 - (cy - p.cy) * k));
    }
  },
  onTouchEnd: function (e) {
    const ts = e.touches || [];
    if (ts.length === 1) {
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
      this._pinch = null;
    } else if (ts.length === 0) {
      this.touching = false;
      this._tx = undefined; this._ty = undefined;
      this._pinch = null;
      // 轻点（未拖动、够快）→ 撒星尘
      if (!this._downMoved && this._downT && Date.now() - this._downT < 380 && this.sparks) {
        this.sparks.burst(this._downX, this._downY);
      }
      this._downT = 0;
    }
  },

  resetAnchor: function () {
    const A = this.stage.anchor;
    A.x = 0; A.y = 0; A.z = 0; A.rotY = 0;
    this.userScale = 1;
    A.scale = BASE_SCALE;
    this.showToast('已复位', 1100);
  },

  /* ---------- 按钮 ---------- */
  onReset: function () { this.resetAnchor(); },
  onClean: function () {
    this.setData({ clean: !this.data.clean });
    if (this.data.clean) setTimeout(() => { if (this.data.clean) this.showToast('轻触屏幕恢复界面', 1500); }, 50);
  },
  onFlash: function () {
    const next = this.data.flash === 'off' ? 'torch' : 'off';
    this.setData({ flash: next }, () => {
      this.showToast(next === 'torch' ? '已开启补光（部分机型不支持）' : '已关闭补光', 1400);
    });
  },
  onBack: function () { wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) }); },
  onCamError: function (e) {
    const msg = (e && e.detail && e.detail.errMsg) || '摄像头不可用';
    this.setData({ camError: msg });
  },
  onOpenSetting: function () {
    if (wx.openSetting) {
      wx.openSetting({ complete: () => { this.setData({ camError: '' }); } });
    }
  },

  /* ---------- 拍照：相机照片 + 透明 3D 画布合成 ---------- */
  onPhoto: function () {
    if (!this.camCtx) { this.showToast('当前环境不支持拍照'); return; }
    if (this.taking) return;
    this.taking = true;
    this.showToast('拍照中…', 800);
    try {
      this.camCtx.takePhoto({
        quality: 'high',
        success: (res) => {
          if (res && res.tempImagePath) this.compositePhoto(res.tempImagePath);
          else { this.taking = false; this.showToast('拍照失败，请重试'); }
        },
        fail: (err) => {
          this.taking = false;
          this.showToast('拍照失败：' + ((err && err.errMsg) || '未知原因'), 2200);
        }
      });
    } catch (e) {
      this.taking = false;
      this.showToast('拍照失败：' + ((e && e.message) || ''));
    }
  },
  compositePhoto: function (photoPath) {
    const w = this.w, h = this.h, dpr = this.dpr;
    const outW = Math.round(w * dpr), outH = Math.round(h * dpr);
    try {
      if (!wx.createOffscreenCanvas) throw new Error('no offscreen canvas');
      const off = wx.createOffscreenCanvas({ type: '2d', width: outW, height: outH });
      const octx = off.getContext('2d');
      const img = off.createImage();
      img.onload = () => {
        try {
          // 相机照片按 cover 铺满画面（与 camera 预览的裁切方式一致）
          const iw = img.width, ih = img.height;
          const s = Math.max(outW / iw, outH / ih);
          const dw = iw * s, dh = ih * s;
          octx.fillStyle = '#000';
          octx.fillRect(0, 0, outW, outH);
          octx.drawImage(img, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
          // 再叠加透明 3D 画布
          try { octx.drawImage(this.canvas, 0, 0, outW, outH); } catch (e2) { /* 叠加失败则仅用实景 */ }
          wx.canvasToTempFilePath({
            canvas: off,
            fileType: 'png',
            success: (r) => {
              this.taking = false;
              if (r && r.tempFilePath) this.setData({ photo: r.tempFilePath });
              else this.fallbackPhoto(photoPath);
            },
            fail: () => this.fallbackPhoto(photoPath)
          }, this);
        } catch (e) {
          this.fallbackPhoto(photoPath);
        }
      };
      img.onerror = () => this.fallbackPhoto(photoPath);
      img.src = photoPath;
    } catch (e) {
      this.fallbackPhoto(photoPath, e);
    }
  },
  fallbackPhoto: function (photoPath) {
    this.taking = false;
    this.setData({ photo: photoPath });
    this.showToast('当前微信版本不支持叠加合成，已使用实景照片', 2400);
  },
  onClosePhoto: function () { this.setData({ photo: '' }); },
  onSharePhoto: function () {
    const path = this.data.photo;
    if (!path) return;
    if (wx.showShareImageMenu) {
      wx.showShareImageMenu({ path: path, fail: () => this.previewPhoto(path) });
    } else {
      this.previewPhoto(path);
    }
  },
  previewPhoto: function (path) { wx.previewImage({ urls: [path], current: path }); },
  noop: function () {},

  onShareAppMessage: function () {
    return { title: '我在桌上放了一棵 AR 圣诞树', path: '/pages/index/index' };
  }
});
