/* pages/ar/ar.js — 真实 AR：camera 实景 + Canvas 2D 透明层叠加 3D 圣诞树（拖 / 缩放 / 旋转）+ 点按互动 + 拍照合成 */
const StageLib = require('../../utils/stage.js');
const Sparks = require('../../utils/sparks.js');
const kit = require('../../utils/kit.js');
const sound = require('../../utils/sound.js');

const BASE_SCALE = 1.15;
const HINT_DEFAULT = '拖动摆放 · 双指缩放 / 旋转 · 点树互动 · 长按许愿灯';
const HOLD_SHOW = 140;
const HOLD_MS = 500;

function themeMeta(name) {
  const th = StageLib.THEMES[name] || StageLib.THEMES.classic;
  return { key: name, label: th.label, dot: th.dot };
}
function themeList(current) {
  return StageLib.THEME_KEYS.map(function (k) {
    const th = StageLib.THEMES[k];
    return { key: k, label: th.label, dot: th.dot, on: k === current };
  });
}

Page({
  data: {
    sb: 24,
    safeBottom: 0,
    ready: false,
    clean: false,
    flash: 'off',
    camError: '',
    toast: '',
    hint: HINT_DEFAULT,
    showTip: true,
    statusText: '',
    statusCls: '',
    theme: themeMeta('classic'),
    themeList: themeList('classic'),
    sheet: false,
    sheetMount: false,
    decor: false,
    decorType: 'ballRed',
    decorTypes: [
      { key: 'ballRed', label: '红球', cls: 'orn orn-red' },
      { key: 'ballGold', label: '金球', cls: 'orn orn-gold' },
      { key: 'ballIce', label: '冰蓝球', cls: 'orn orn-ice' },
      { key: 'star', label: '星星', cls: 'ico ic-star' },
      { key: 'bell', label: '铃铛', cls: 'ico ic-bell' },
      { key: 'cane', label: '糖杖', cls: 'ico ic-cane' },
      { key: 'bow', label: '蝴蝶结', cls: 'ico ic-bow' },
      { key: 'icicle', label: '冰凌', cls: 'ico ic-icicle' },
      { key: 'snowflake', label: '雪花', cls: 'ico ic-snowflake' }
    ],
    snow: true,
    haptics: true,
    shake: false,
    music: false,
    photo: '',
    press: { on: false, x: 0, y: 0, deg: 0 }
  },

  onLoad: function () {
    const sys = kit.sysInfo();
    this.sys = sys;
    this.prefs = kit.loadPrefs();
    this.prefs.haptics = this.prefs.haptics !== false;
    this.sound = sound;          // 调试 / 自动化测试时能看到播放状态（sound.debug()）
    const themeName = StageLib.THEMES[this.prefs.theme] ? this.prefs.theme : 'classic';
    this.setData({
      sb: sys.sb, safeBottom: sys.safeBottom,
      theme: themeMeta(themeName), themeList: themeList(themeName),
      snow: this.prefs.snow !== false, haptics: this.prefs.haptics, shake: !!this.prefs.shake,
      music: !!this.prefs.music
    });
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
    if (this.stage && this.data.shake) this.startShake(true);
    // 上次开着铃声：回到这个页面就续播
    if (this.data.music) sound.start();
  },

  onHide: function () {
    this.running = false;
    sound.stop();
    this.stopShake(true);
    this.saveDecor();
  },

  onUnload: function () {
    this.running = false;
    sound.destroy();
    this.stopShake(true);
    this.cancelPress();
    kit.clearToast(this);
    if (this._tipTimer) clearTimeout(this._tipTimer);
    this.saveDecor();
  },

  /* ---------- 画布 ---------- */
  initCanvas: function () {
    const q = wx.createSelectorQuery().in(this);
    q.select('#ar').fields({ node: true, size: true }).exec((res) => {
      const info = res && res[0];
      if (!info || !info.node) { kit.toast(this, '画布初始化失败', 2400); return; }
      this.canvas = info.node;
      this.w = info.width;
      this.h = info.height;
      this.applyDpr(this.sys.dpr);

      const stage = this.stage = StageLib.create();
      stage.setTheme(this.data.theme.key);
      stage.state.inset = { top: this.sys.sb + 72, bottom: this.sys.safeBottom + 176 };
      stage.state.snowOn = this.data.snow;
      stage.state.autoRotate = false;
      stage.state.rotateSpeed = 0.2;
      stage.anchor.scale = BASE_SCALE;
      stage.setDecor(kit.storage.get('xmas.decor', []));
      this.userScale = 1;
      stage.popIn();

      this.sparks = Sparks.create();
      this.sparks.setPalette(stage.theme());
      this.touching = false;
      this.lastInteract = 0;
      this.quality = 'high';
      this._perfAvg = 0.016;
      this._perfSlowSince = 0;
      this.last = Date.now();
      this.running = true;
      this.loop();
      if (this.data.shake) this.startShake(true);
      this._tipTimer = setTimeout(() => { if (this.data.showTip) this.setData({ showTip: false }); }, 9000);
    });
  },

  applyDpr: function (dpr) {
    this.dpr = dpr;
    this.canvas.width = Math.max(2, Math.round(this.w * dpr));
    this.canvas.height = Math.max(2, Math.round(this.h * dpr));
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(dpr, dpr);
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
    const rawDt = (now - this.last) / 1000;
    let dt = rawDt;
    this.last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    // 空闲时缓慢自转展示
    this.stage.state.autoRotate = !this.touching && (now - this.lastInteract > 2600) && !this.data.decor;
    this.stage.update(dt);
    this.stage.draw(this.ctx, this.w, this.h, 'ar');
    if (this.sparks) { this.sparks.update(dt); this.sparks.draw(this.ctx); }
    if (!this.data.ready) this.setData({ ready: true });
    this.watchPerf(now, rawDt);
  },

  watchPerf: function (now, rawDt) {
    if (!(rawDt > 0.002 && rawDt < 1)) return;
    this._perfAvg = this._perfAvg * 0.92 + rawDt * 0.08;
    if (this._perfAvg > 0.032) {
      if (!this._perfSlowSince) this._perfSlowSince = now;
      else if (now - this._perfSlowSince > 2200) {
        this._perfSlowSince = 0;
        if (this.quality === 'high') {
          this.quality = 'low';
          this.stage.setQuality('low');
          if (this.dpr > 1.01) this.applyDpr(1);
          console.info('[perf] 帧率偏低，已降配');
        }
      }
    } else this._perfSlowSince = 0;
  },

  /* 世界单位 / 屏幕像素（与 stage.js 的取景保持一致） */
  worldPerPx: function () {
    const S = this.stage.state;
    if (!S.cam) return 0.002;
    return S.dist / S.cam.focal;
  },

  /* ---------- 手势：摆放 / 长按 / 双击复位 ---------- */
  onTouchStart: function (e) {
    if (this.data.clean) { this.setData({ clean: false }); kit.haptic(this, 'toggle'); return; }
    if (this.data.showTip) { this.setData({ showTip: false }); if (this._tipTimer) clearTimeout(this._tipTimer); }
    this.touching = true;
    this.lastInteract = Date.now();
    const ts = e.touches || [];
    if (ts.length === 1) {
      const now = Date.now();
      const x = ts[0].clientX, y = ts[0].clientY;
      // 只有「双击空白处」才复位摆放：连点树 / 礼物是在连着互动、连着挂装饰，不复位
      const onBlank = this._lastTapBlank && Math.hypot(x - this._lastTapX, y - this._lastTapY) < 32;
      if (this._lastTap && now - this._lastTap < 300 && !this._tapMoved && onBlank) {
        this._lastTap = 0;
        this._lastTapBlank = false;
        this._downT = 0;
        this.cancelPress();
        this.resetAnchor();
      } else {
        this._lastTap = now;
        this._lastTapBlank = false;
        this._lastTapX = x; this._lastTapY = y;
        this._tapMoved = false;
        this._moveAcc = 0;
        this._downX = x; this._downY = y; this._downT = now; this._downMoved = false;
        this.startPress(x, y);
      }
      this._tx = x; this._ty = y;
    } else if (ts.length >= 2) {
      this._tapMoved = true;
      this._downMoved = true;
      this.cancelPress();
      const a = ts[0], b = ts[1];
      this._pinch = {
        d: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1,
        ang: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX),
        cx: (a.clientX + b.clientX) / 2, cy: (a.clientY + a.clientY) / 2,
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
      if (this._moveAcc > 10) { this._tapMoved = true; this._downMoved = true; this.cancelPress(); }
      A.x = Math.max(-0.75, Math.min(0.75, A.x + dx * k));
      A.y = Math.max(-0.35, Math.min(0.95, A.y - dy * k));
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
    } else if (ts.length >= 2 && this._pinch) {
      const a = ts[0], b = ts[1];
      const p = this._pinch;
      const d = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1;
      const ang = Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX);
      const cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + a.clientY) / 2;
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
      return;
    }
    if (ts.length !== 0) return;
    this.touching = false;
    this._tx = undefined; this._ty = undefined;
    this._pinch = null;
    this.cancelPress();
    if (!this._downMoved && this._downT && Date.now() - this._downT < 380) {
      this.onTap(this._downX, this._downY);
      // 这一下点在空白处、且不在挂装饰，下一下才算「双击空白」
      this._lastTapBlank = this._lastHit === 'sky' && !this.stage.isDecorMode();
    }
    this._downT = 0;
  },

  startPress: function (x, y) {
    this.cancelPress();
    this._pressShow = setTimeout(() => {
      if (this._tapMoved || !this.touching) return;
      this.setData({ press: { on: true, x: x, y: y, deg: 0 } });
      const t0 = Date.now();
      this._pressTick = setInterval(() => {
        const p = Math.min(1, (Date.now() - t0) / (HOLD_MS - HOLD_SHOW));
        if (!this.touching || this._tapMoved) { this.cancelPress(); return; }
        this.setData({ 'press.deg': Math.round(p * 360) });
        if (p >= 1) {
          this._downMoved = true;
          this.cancelPress();
          this.stage.wishLantern();
          kit.haptic(this, 'hold');
          sound.chime('wish');
          kit.toast(this, '许愿灯已放飞', 1400);
        }
      }, 40);
    }, HOLD_SHOW);
  },

  cancelPress: function () {
    if (this._pressShow) { clearTimeout(this._pressShow); this._pressShow = null; }
    if (this._pressTick) { clearInterval(this._pressTick); this._pressTick = null; }
    if (this.data.press.on) this.setData({ 'press.on': false });
  },

  /* 轻点：命中树 / 星星 / 礼物 / 自己挂的装饰 */
  onTap: function (x, y) {
    const stage = this.stage, sp = this.sparks;
    if (!stage || !sp) return;
    const hit = stage.hitTest(x, y);
    this._lastHit = hit.kind;
    if (stage.isDecorMode()) {
      if (hit.kind === 'tree') {
        if (stage.placeDecor(hit)) { kit.haptic(this, 'place'); sound.chime('gift'); sp.burst(x, y, 10); }
      } else if (hit.kind === 'decor') {
        stage.removeDecor(hit.index);
        kit.haptic(this, 'remove');
        sound.chime('prop');
        sp.burst(hit.x, hit.y, 12);
      } else {
        kit.toast(this, '点树枝才能挂上装饰', 1400);
      }
      return;
    }
    if (hit.kind === 'tree') {
      stage.wobble();
      kit.haptic(this, 'tap');
      sound.chime('tree');
    } else if (hit.kind === 'star') {
      stage.pulseStar();
      sp.burst(hit.x, hit.y, 36, 'star');
      kit.haptic(this, 'star');
      sound.chime('star');
    } else if (hit.kind === 'gift') {
      sp.burst(hit.x, hit.y, 16);
      kit.haptic(this, 'tap');
      sound.chime('gift');
    } else {
      sp.burst(x, y, 18);
      kit.haptic(this, 'tap');
      sound.chime('tap');
    }
  },

  resetAnchor: function () {
    const A = this.stage.anchor;
    A.x = 0; A.y = 0; A.z = 0; A.rotY = 0;
    this.userScale = 1;
    A.scale = BASE_SCALE;
    this.stage.popIn();
    kit.haptic(this, 'toggle');
    kit.toast(this, '已复位', 1100);
  },
  onReset: function () { if (this.stage) this.resetAnchor(); },

  /* ---------- 按钮 ---------- */
  onFlash: function () {
    kit.haptic(this, 'toggle');
    const next = this.data.flash === 'off' ? 'torch' : 'off';
    this.setData({ flash: next });
    kit.toast(this, next === 'torch' ? '已开启补光（部分机型不支持）' : '已关闭补光', 1400);
  },
  onBack: function () { wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) }); },
  onCamError: function (e) {
    const msg = (e && e.detail && e.detail.errMsg) || '摄像头不可用';
    this.setData({ camError: msg });
  },
  onOpenSetting: function () {
    if (wx.openSetting) wx.openSetting({ complete: () => { this.setData({ camError: '' }); } });
  },
  noop: function () {},

  /* ---------- 主题 / 面板 / 开关 ---------- */
  applyTheme: function (name, quiet) {
    const stage = this.stage;
    if (!stage || !StageLib.THEMES[name]) return;
    stage.setTheme(name);
    this.prefs.theme = name;
    kit.savePrefs(this.prefs);
    this.sparks.setPalette(stage.theme());
    this.setData({ theme: themeMeta(name), themeList: themeList(name) });
    if (!quiet) {
      kit.haptic(this, 'toggle');
      kit.toast(this, '主题：' + StageLib.THEMES[name].label, 1300);
    }
  },
  onThemePick: function (e) {
    const key = e.currentTarget.dataset.key;
    if (key && key !== this.data.theme.key) this.applyTheme(key);
  },
  onMore: function () {
    kit.haptic(this, 'tap');
    this.setData({ sheetMount: true }, () => this.setData({ sheet: true }));
  },
  onSheetClose: function () {
    if (!this.data.sheet) return;
    this.setData({ sheet: false });
    setTimeout(() => { if (!this.data.sheet) this.setData({ sheetMount: false }); }, 380);
  },
  savePref: function (key, value) {
    this.prefs[key] = value;
    kit.savePrefs(this.prefs);
  },
  onSwitchSnow: function (e) {
    const on = !!e.detail.value;
    this.stage.state.snowOn = on;
    this.savePref('snow', on);
    this.setData({ snow: on });
    kit.haptic(this, 'toggle');
  },
  onSwitchMusic: function (e) {
    this.setMusic(!!e.detail.value);
  },
  setMusic: function (on) {
    this.savePref('music', on);
    this.setData({ music: on });
    if (!on) { sound.stop(); kit.toast(this, '铃声已关闭', 1200); return; }
    sound.start();
    kit.toast(this, sound.ok ? '铃声已开启 · Jingle Bells 与互动音效' : '当前环境不支持播放音频', 1600);
  },
  onSwitchHaptics: function (e) {
    const on = !!e.detail.value;
    this.savePref('haptics', on);
    this.setData({ haptics: on });
    if (on) kit.haptic(this, 'star');
  },
  onSwitchShake: function (e) {
    const on = !!e.detail.value;
    this.savePref('shake', on);
    this.setData({ shake: on });
    if (on) this.startShake(false); else this.stopShake(false);
  },
  onClean: function () {
    kit.haptic(this, 'toggle');
    this.onSheetClose();
    this.setData({ clean: true });
    setTimeout(() => { if (this.data.clean) kit.toast(this, '轻触屏幕恢复界面', 1500); }, 380);
  },

  /* ---------- 摇一摇 ---------- */
  startShake: function (silent) {
    if (this.shakeWatch) return;
    const page = this;
    this.shakeWatch = kit.watchShake(function () {
      if (!page.stage) return;
      page.stage.gust();
      kit.haptic(page, 'shake');
      sound.chime('gust');
      kit.toast(page, '摇出一阵雪暴', 1300);
    });
    if (!this.shakeWatch) {
      this.savePref('shake', false);
      this.setData({ shake: false });
      if (!silent) kit.toast(this, '当前环境不支持摇一摇', 1800);
      return;
    }
    if (!silent) kit.toast(this, '摇一摇已开启', 1300);
  },
  stopShake: function (silent) {
    if (!this.shakeWatch) return;
    this.shakeWatch.stop();
    this.shakeWatch = null;
    if (!silent) kit.toast(this, '摇一摇已关闭', 1200);
  },

  /* ---------- 自己挂装饰 ---------- */
  onDecorStart: function () {
    kit.haptic(this, 'toggle');
    this.onSheetClose();
    this.stage.setDecorMode(true, this.data.decorType);
    this.setData({ decor: true, hint: '点树枝挂上' + StageLib.DECOR[this.data.decorType].label + ' · 点已挂的摘下' });
    kit.toast(this, '挑一颗装饰，点树枝挂上去', 2000);
  },
  onDecorType: function (e) {
    const key = e.currentTarget.dataset.key;
    if (!StageLib.DECOR[key]) return;
    this.stage.setDecorMode(true, key);
    kit.haptic(this, 'toggle');
    this.setData({ decorType: key, hint: '点树枝挂上' + StageLib.DECOR[key].label + ' · 点已挂的摘下' });
  },
  onDecorUndo: function () {
    if (this.stage.undoDecor()) { kit.haptic(this, 'remove'); sound.chime('prop'); kit.toast(this, '已撤销上一件', 1100); }
    else kit.toast(this, '还没有挂装饰', 1100);
  },
  onDecorClear: function () {
    if (!this.stage.decorCount()) { kit.toast(this, '还没有挂装饰', 1100); return; }
    this.stage.clearDecor();
    kit.haptic(this, 'remove');
    kit.toast(this, '装饰已清空', 1200);
  },
  saveDecor: function () {
    if (!this.stage) return;
    kit.storage.set('xmas.decor', this.stage.getDecor());
  },
  onDecorDone: function () {
    kit.haptic(this, 'toggle');
    this.stage.setDecorMode(false);
    this.saveDecor();
    this.setData({ decor: false, hint: '' });
    kit.toast(this, '已保存这棵树的装饰', 1500);
  },

  /* ---------- 拍照：相机照片 + 透明 3D 画布合成 ---------- */
  onPhoto: function () {
    if (!this.camCtx) { kit.toast(this, '当前环境不支持拍照', 1800); return; }
    if (this.taking || !this.canvas) return;
    this.taking = true;
    kit.haptic(this, 'tap');
    kit.toast(this, '拍照中…', 800);
    try {
      this.camCtx.takePhoto({
        quality: 'high',
        success: (res) => {
          if (res && res.tempImagePath) this.compositePhoto(res.tempImagePath);
          else { this.taking = false; kit.toast(this, '拍照失败，请重试', 1800); }
        },
        fail: (err) => {
          this.taking = false;
          kit.toast(this, '拍照失败：' + ((err && err.errMsg) || '未知原因'), 2200);
        }
      });
    } catch (e) {
      this.taking = false;
      kit.toast(this, '拍照失败：' + ((e && e.message) || ''), 2200);
    }
  },
  compositePhoto: function (photoPath) {
    const outW = Math.round(this.w * this.dpr), outH = Math.round(this.h * this.dpr);
    try {
      if (!wx.createOffscreenCanvas) throw new Error('no offscreen canvas');
      const off = wx.createOffscreenCanvas({ type: '2d', width: outW, height: outH });
      const octx = off.getContext('2d');
      const img = off.createImage();
      const self = this;
      img.onload = function () {
        try {
          // 相机照片按 cover 铺满画面（与 camera 预览的裁切方式一致）
          const iw = img.width, ih = img.height;
          const s = Math.max(outW / iw, outH / ih);
          const dw = iw * s, dh = ih * s;
          octx.fillStyle = '#000';
          octx.fillRect(0, 0, outW, outH);
          octx.drawImage(img, (outW - dw) / 2, (outH - dh) / 2, dw, dh);
          // 再叠加透明 3D 画布，最后写落款
          try { self.frame(); octx.drawImage(self.canvas, 0, 0, outW, outH); } catch (e2) { /* 叠加失败则仅用实景 */ }
          try { kit.drawWatermark(octx, outW, outH, self.stage.theme().accent, self.sys.safeBottom * self.dpr); } catch (e3) { /* ignore */ }
          wx.canvasToTempFilePath({
            canvas: off,
            fileType: 'png',
            success: function (r) {
              self.taking = false;
              if (r && r.tempFilePath) self.setData({ photo: r.tempFilePath });
              else self.fallbackPhoto(photoPath);
            },
            fail: function () { self.fallbackPhoto(photoPath); }
          }, self);
        } catch (e) {
          self.fallbackPhoto(photoPath);
        }
      };
      img.onerror = function () { self.fallbackPhoto(photoPath); };
      img.src = photoPath;
    } catch (e) {
      this.fallbackPhoto(photoPath);
    }
  },
  fallbackPhoto: function (photoPath) {
    this.taking = false;
    this.setData({ photo: photoPath });
    kit.toast(this, '当前微信版本不支持叠加合成，已使用实景照片', 2400);
  },
  onClosePhoto: function () { this.setData({ photo: '' }); },
  onSharePhoto: function () {
    const path = this.data.photo;
    if (!path) return;
    kit.haptic(this, 'tap');
    if (wx.showShareImageMenu) {
      wx.showShareImageMenu({ path: path, fail: () => this.previewPhoto(path) });
    } else {
      this.previewPhoto(path);
    }
  },
  previewPhoto: function (path) { wx.previewImage({ urls: [path], current: path }); },

  onShareAppMessage: function () {
    return { title: '我在桌上放了一棵 AR 圣诞树', path: '/pages/index/index' };
  }
});
