/* pages/naked/naked.js — 裸眼 3D 舞台（Canvas 2D 软件渲染 + 陀螺仪/手势视差 + 拍照分享） */
const StageLib = require('../../utils/stage.js');
const Sparks = require('../../utils/sparks.js');
const RAD = Math.PI / 180;

Page({
  data: {
    sb: 24,
    safeBottom: 16,
    statusText: '自动视差 · 拖动环视',
    viewText: '正视 0° · 40cm',
    clock: '--:--',
    gyroOn: false,
    clean: false,
    toast: '',
    photo: ''
  },

  onLoad: function () {
    let sys = {};
    try { sys = wx.getSystemInfoSync() || {}; } catch (e) { /* ignore */ }
    const safeBottom = sys.safeArea && sys.screenHeight ? Math.max(0, sys.screenHeight - sys.safeArea.bottom) : 0;
    this.setData({ sb: sys.statusBarHeight || 24, safeBottom: safeBottom });
    this._toastTimer = null;
  },

  onReady: function () {
    this.initCanvas();
  },

  onShow: function () {
    if (this.canvas) {
      this.last = Date.now();
      this.running = true;
      this.loop();
    }
    this.startClock();
  },

  onHide: function () {
    this.running = false;
    this.stopClock();
    this.stopGyro(true);
  },

  onUnload: function () {
    this.running = false;
    this.stopClock();
    this.stopGyro(true);
    if (this._toastTimer) clearTimeout(this._toastTimer);
  },

  /* ---------- 画布与循环 ---------- */
  initCanvas: function () {
    const q = wx.createSelectorQuery().in(this);
    q.select('#stage').fields({ node: true, size: true }).exec((res) => {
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
      this.view = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, zoom: 1, tZoom: 1 };
      this.lastInteract = 0;
      this.touching = false;
      this.gyroOn = false;
      this.gyroData = null;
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
    const t = now / 1000;
    const v = this.view;

    // 陀螺仪 / 自动视差
    if (this.gyroOn && this.gyroData && this.gyroData.has) {
      v.tYaw = this.gyroData.yaw;
      v.tPitch = this.gyroData.pitch;
    } else if (!this.gyroOn && !this.touching && (now - this.lastInteract > 2600)) {
      v.tYaw = 0.10 * Math.sin(t * 0.55);
      v.tPitch = 0.022 * Math.sin(t * 0.4 + 0.6);
    }
    const k = 1 - Math.exp(-dt * 9);
    v.yaw += (v.tYaw - v.yaw) * k;
    v.pitch += (v.tPitch - v.pitch) * k;
    v.zoom += (v.tZoom - v.zoom) * k;

    this.stage.orbit.yaw = v.yaw;
    this.stage.orbit.pitch = v.pitch;
    this.stage.orbit.zoom = v.zoom;
    this.stage.update(dt);
    this.stage.draw(this.ctx, this.w, this.h, 'stage');
    if (this.sparks) { this.sparks.update(dt); this.sparks.draw(this.ctx); }

    if (now - this.pillAt > 180) {
      this.pillAt = now;
      this.updatePills();
    }
  },

  updatePills: function () {
    const deg = Math.round(this.view.yaw * 180 / Math.PI);
    const dir = Math.abs(deg) < 1 ? '正视 0°' : (deg > 0 ? '右视 ' + Math.abs(deg) + '°' : '左视 ' + Math.abs(deg) + '°');
    const viewText = dir + ' · ' + Math.round(40 / this.view.zoom) + 'cm';
    let statusText = '自动视差 · 拖动环视';
    if (this.gyroOn) {
      if (this.gyroData && this.gyroData.has) {
        const g = this.gyroData.rawGamma;
        statusText = '陀螺仪 · ' + (Math.abs(g) < 1.5 ? '水平' : (g > 0 ? '右倾 ' : '左倾 ') + Math.abs(g).toFixed(0) + '°');
      } else {
        statusText = '陀螺仪已开启 · 等待数据';
      }
    }
    if (viewText !== this.data.viewText) this.setData({ viewText: viewText });
    if (statusText !== this.data.statusText) this.setData({ statusText: statusText });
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

  /* ---------- 手势 ---------- */
  onTouchStart: function (e) {
    if (this.data.clean) { this.setData({ clean: false }); return; }
    this.touching = true;
    this.lastInteract = Date.now();
    const ts = e.touches || [];
    if (ts.length === 1) {
      const now = Date.now();
      // 双击复位
      if (this._lastTap && now - this._lastTap < 300 && this._tapMoved !== true) {
        this.view.tYaw = 0; this.view.tPitch = 0; this.view.tZoom = 1;
        this.showToast('视角已复位', 1200);
        this._lastTap = 0;
      } else {
        this._lastTap = now;
        this._tapMoved = false;
      }
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
      this._moveAcc = 0;
      this._downX = ts[0].clientX; this._downY = ts[0].clientY; this._downT = Date.now(); this._downMoved = false;
    } else if (ts.length >= 2) {
      this._downMoved = true;
      this._tapMoved = true;
      this._pinchD = Math.hypot(ts[1].clientX - ts[0].clientX, ts[1].clientY - ts[0].clientY) || 1;
      this._zoom0 = this.view.tZoom;
    }
  },
  onTouchMove: function (e) {
    const ts = e.touches || [];
    this.lastInteract = Date.now();
    if (ts.length === 1 && this._tx !== undefined && !(ts.length >= 2)) {
      const dx = ts[0].clientX - this._tx, dy = ts[0].clientY - this._ty;
      this._moveAcc = (this._moveAcc || 0) + Math.abs(dx) + Math.abs(dy);
      if (this._moveAcc > 10) { this._tapMoved = true; this._downMoved = true; }
      this.view.tYaw = Math.max(-0.62, Math.min(0.62, this.view.tYaw - dx * 0.0052));
      this.view.tPitch = Math.max(-0.24, Math.min(0.24, this.view.tPitch + dy * 0.0036));
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
    } else if (ts.length >= 2) {
      const d = Math.hypot(ts[1].clientX - ts[0].clientX, ts[1].clientY - ts[0].clientY) || 1;
      this.view.tZoom = Math.max(0.66, Math.min(1.9, this._zoom0 * d / this._pinchD));
      this._tapMoved = true;
    }
  },
  onTouchEnd: function (e) {
    const ts = e.touches || [];
    if (ts.length === 1) {
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
    } else if (ts.length === 0) {
      this.touching = false;
      this._tx = undefined; this._ty = undefined;
      // 轻点（未拖动、够快）→ 撒星尘
      if (!this._downMoved && this._downT && Date.now() - this._downT < 360 && this.sparks) {
        this.sparks.burst(this._downX, this._downY);
      }
      this._downT = 0;
    }
  },

  /* ---------- 按钮 ---------- */
  onTheme: function () {
    const name = this.stage.cycleTheme();
    if (this.sparks) this.sparks.setPalette(this.stage.theme());
    this.showToast('主题：' + StageLib.THEMES[name].label);
  },
  onClean: function () {
    this.setData({ clean: !this.data.clean });
    if (this.data.clean) setTimeout(() => { if (this.data.clean) this.showToast('轻触屏幕恢复界面', 1500); }, 50);
  },
  onPhoto: function () {
    if (!this.canvas) return;
    // 保证拍到最新一帧
    try { this.frame(); } catch (e) { /* ignore */ }
    wx.canvasToTempFilePath({
      canvas: this.canvas,
      fileType: 'png',
      success: (res) => {
        if (res && res.tempFilePath) this.setData({ photo: res.tempFilePath });
      },
      fail: (err) => { this.showToast('导出失败：' + ((err && err.errMsg) || '')); }
    }, this);
  },
  onClosePhoto: function () { this.setData({ photo: '' }); },
  onSharePhoto: function () {
    const path = this.data.photo;
    if (!path) return;
    if (wx.showShareImageMenu) {
      wx.showShareImageMenu({
        path: path,
        fail: () => { this.previewPhoto(path); }
      });
    } else {
      this.previewPhoto(path);
    }
  },
  previewPhoto: function (path) {
    wx.previewImage({ urls: [path], current: path });
  },
  noop: function () {},

  /* ---------- 陀螺仪 ---------- */
  onGyro: function () {
    if (this.gyroOn) { this.stopGyro(false); this.showToast('陀螺仪已关闭', 1400); return; }
    if (!wx.startDeviceMotionListening) { this.showToast('当前环境不支持陀螺仪，继续使用自动视差'); return; }
    wx.startDeviceMotionListening({
      interval: 'game',
      success: () => {
        this.gyroOn = true;
        this.gyroData = { has: false, yaw: 0, pitch: 0, rawGamma: 0, baseBeta: 0, baseGamma: 0 };
        this.gyroHandler = (res) => {
          if (!res || res.beta === undefined || res.gamma === undefined) return;
          const gd = this.gyroData;
          if (!gd.has) { gd.baseBeta = res.beta; gd.baseGamma = res.gamma; gd.has = true; return; }
          let db = res.beta - gd.baseBeta, dg = res.gamma - gd.baseGamma;
          if (dg > 180) dg -= 360; if (dg < -180) dg += 360;
          if (db > 180) db -= 360; if (db < -180) db += 360;
          gd.rawGamma = dg;
          gd.yaw = Math.max(-0.62, Math.min(0.62, dg * RAD * 1.15));
          gd.pitch = Math.max(-0.24, Math.min(0.24, db * RAD * 0.5));
        };
        wx.onDeviceMotionChange(this.gyroHandler);
        this.setData({ gyroOn: true });
        this.showToast('陀螺仪已开启 · 倾斜手机看立体层次', 1800);
      },
      fail: () => {
        this.showToast('陀螺仪不可用，继续使用自动视差');
      }
    });
  },
  stopGyro: function (silent) {
    if (!this.gyroOn) return;
    this.gyroOn = false;
    if (wx.stopDeviceMotionListening) {
      try { wx.stopDeviceMotionListening({}); } catch (e) { /* ignore */ }
    }
    if (this.gyroHandler && wx.offDeviceMotionChange) {
      try { wx.offDeviceMotionChange(this.gyroHandler); } catch (e) { /* ignore */ }
    }
    this.gyroData = null;
    if (!silent) this.setData({ gyroOn: false });
    else this.setData({ gyroOn: false });
  },

  onShareAppMessage: function () {
    return { title: '送你一棵会发光的圣诞树', path: '/pages/index/index' };
  }
});
