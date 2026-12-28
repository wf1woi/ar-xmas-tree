/* pages/naked/naked.js — 裸眼 3D 舞台（Canvas 2D 软件渲染 + 陀螺仪 / 手势视差 + 拍照分享）
 * 手势：单指拖动环视、双指缩放、轻点互动、长按放许愿灯、横向甩动让树转起来、双击复位、摇一摇下雪暴；
 * 按住场景小景拖动可以自己摆放（位置会记住，在「更多」里能恢复默认）。 */
const StageLib = require('../../utils/stage.js');
const Sparks = require('../../utils/sparks.js');
const kit = require('../../utils/kit.js');
const sound = require('../../utils/sound.js');

const RAD = Math.PI / 180;
const HINT_DEFAULT = '点树、星星、礼物都有反应 · 长按放许愿灯 · 摇一摇下雪';
const HOLD_SHOW = 140;      // 按下多久出现进度环
const HOLD_MS = 500;        // 按住多久触发许愿灯
const PITCH_MIN = -0.16;    // 抬头：视线压到地平线略往下，能看到月亮和整片星空
const PITCH_MAX = 0.42;     // 低头：俯角约 31°，再低这棵「纸片树」就不好看了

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
function propChips(current) {
  return StageLib.PROP_KEYS.map(function (k) {
    return { key: k, label: StageLib.PROPS[k].label, on: current.indexOf(k) >= 0 };
  });
}
function normProps(list) {
  return StageLib.PROP_KEYS.filter(function (k) { return Array.isArray(list) && list.indexOf(k) >= 0; });
}

Page({
  data: {
    sb: 24,
    safeBottom: 0,
    ready: false,
    loading: true,
    clean: false,
    toast: '',
    hint: HINT_DEFAULT,
    statusText: '',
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
    propList: [],
    snow: true,
    haptics: true,
    shake: false,
    music: false,
    gyroOn: false,
    photo: '',
    press: { on: false, x: 0, y: 0, deg: 0 }
  },

  /* ---------- 生命周期 ---------- */
  onLoad: function () {
    const sys = kit.sysInfo();
    this.sys = sys;
    this.prefs = kit.loadPrefs();
    this.prefs.haptics = this.prefs.haptics !== false;
    this.sound = sound;          // 调试 / 自动化测试时能看到播放状态（sound.debug()）
    // 场景小景：没存过就用默认那几样
    this.props = Array.isArray(this.prefs.props) ? normProps(this.prefs.props) : StageLib.DEFAULT_PROPS.slice();
    const themeName = StageLib.THEMES[this.prefs.theme] ? this.prefs.theme : 'classic';
    this.setData({
      sb: sys.sb, safeBottom: sys.safeBottom,
      theme: themeMeta(themeName), themeList: themeList(themeName), propList: propChips(this.props),
      snow: this.prefs.snow !== false, haptics: this.prefs.haptics, shake: !!this.prefs.shake,
      music: !!this.prefs.music
    });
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
    if (this.stage && this.data.shake) this.startShake(true);
    // 上次开着铃声：回到这个页面就续播
    if (this.data.music) sound.start();
  },

  onHide: function () {
    this.running = false;
    sound.stop();
    this.stopShake(true);
    this.stopGyro(true);
    this.saveDecor();
  },

  onUnload: function () {
    this.running = false;
    sound.destroy();
    this.stopShake(true);
    this.stopGyro(true);
    this.cancelPress();
    kit.clearToast(this);
    if (this._hintTimer) clearTimeout(this._hintTimer);
    this.saveDecor();
  },

  /* ---------- 画布与循环 ---------- */
  initCanvas: function () {
    const q = wx.createSelectorQuery().in(this);
    q.select('#stage').fields({ node: true, size: true }).exec((res) => {
      const info = res && res[0];
      if (!info || !info.node) { this.setData({ loading: false, ready: true }); kit.toast(this, '画布初始化失败', 2400); return; }
      this.canvas = info.node;
      this.w = info.width;
      this.h = info.height;
      this.applyDpr(this.sys.dpr);

      const stage = this.stage = StageLib.create();
      stage.setTheme(this.data.theme.key);
      stage.state.inset = { top: this.sys.sb + 76, bottom: this.sys.safeBottom + 176 };
      stage.state.snowOn = this.data.snow;
      // 静态背景（夜空 / 月亮 / 树线 / 雪地）画进离屏画布缓存，每帧只贴一张图
      try {
        if (wx.createOffscreenCanvas) {
          stage.setLayerFactory((w, h) => {
            const c = wx.createOffscreenCanvas({ type: '2d', width: Math.max(2, Math.round(w * this.dpr)), height: Math.max(2, Math.round(h * this.dpr)) });
            return { canvas: c, ctx: c.getContext('2d'), dpr: this.dpr };
          });
        }
      } catch (e) { /* 没有离屏画布就每帧直接画 */ }
      stage.setDecor(kit.storage.get('xmas.decor', []));
      stage.setProps(this.props);
      stage.setPropDrag(this.prefs.propPos);     // 上次拖动摆放小景的位置
      stage.popIn();

      // baseYaw / basePitch 是手指停下的朝向；空闲摆动和陀螺仪都叠在它上面，不会把镜头拉回正面
      this.view = { yaw: 0, pitch: 0, tYaw: 0, tPitch: 0, zoom: 1, tZoom: 1, baseYaw: 0, basePitch: 0 };
      this.sparks = Sparks.create();
      this.sparks.setPalette(stage.theme());
      this.lastInteract = 0;
      this.touching = false;
      this.gyroOn = false;
      this.gyroData = null;
      this.quality = 'high';
      this._perfAvg = 0.016;
      this._perfSlowSince = 0;
      this.last = Date.now();
      this.running = true;
      this.loop();
      if (this.data.shake) this.startShake(true);
      this._hintTimer = setTimeout(() => { if (!this.data.decor) this.setData({ hint: '' }); }, 10000);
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
    const t = now / 1000;
    const v = this.view;

    // 陀螺仪 / 自动视差
    if (this.gyroOn && this.gyroData && this.gyroData.has) {
      v.tYaw = v.baseYaw + this.gyroData.yaw;
      v.tPitch = v.basePitch + this.gyroData.pitch;
    } else if (!this.gyroOn && !this.touching && (now - this.lastInteract > 2600)) {
      v.tYaw = v.baseYaw + 0.10 * Math.sin(t * 0.55);
      v.tPitch = v.basePitch + 0.022 * Math.sin(t * 0.4 + 0.6);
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

    if (!this.data.ready) {
      this.setData({ ready: true });
      setTimeout(() => { if (this.data.loading) this.setData({ loading: false }); }, 600);
    }
    this.watchPerf(now, rawDt);
  },

  /* 持续掉帧就降配：减少粒子和星星，再把像素比降到 1 */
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

  /* ---------- 手势 ---------- */
  onTouchStart: function (e) {
    if (this.data.clean) { this.setData({ clean: false }); kit.haptic(this, 'toggle'); return; }
    this.touching = true;
    this.lastInteract = Date.now();
    // 从当前看到的角度接着拖：把摆动 / 陀螺仪的偏移收进基准，手指一动镜头不跳
    if (this.view) { this.view.baseYaw = this.view.tYaw; this.view.basePitch = this.view.tPitch; }
    const ts = e.touches || [];
    if (ts.length === 1) {
      const now = Date.now();
      const x = ts[0].clientX, y = ts[0].clientY;
      // 按在小景上：这一下是拖动摆放（挪过 10px 才算拖），不转镜头、不出长按环
      this._dragKey = this.stage && this.stage.propAt ? this.stage.propAt(x, y) : null;
      this._dragMoved = false;
      this._moveAcc = 0;
      // 只有「双击空白处」才复位：连点地面 / 树枝 / 星星是在连着互动、连着挂装饰，不复位
      const onBlank = this._lastTapBlank && !this._dragKey && Math.hypot(x - this._lastTapX, y - this._lastTapY) < 32;
      if (this._lastTap && now - this._lastTap < 300 && !this._tapMoved && onBlank) {
        this._lastTap = 0;
        this._lastTapBlank = false;
        this._downT = 0;
        this.cancelPress();
        this.resetView();
      } else {
        this._lastTap = now;
        this._lastTapBlank = false;
        this._lastTapX = x; this._lastTapY = y;
        this._tapMoved = false;
        this._moveAcc = 0;
        this._downX = x; this._downY = y; this._downT = now; this._downMoved = false;
        this._vx = 0; this._lastMoveX = x; this._lastMoveT = now;
        if (this._dragKey) this.stage.grabProp(this._dragKey, x, y);
        else this.startPress(x, y);
      }
      this._tx = x; this._ty = y;
    } else if (ts.length >= 2) {
      // 正拖着小景时落下第二根手指：进入旋转小景模式（小程序里是左右镜像换朝向）；否则是缩放镜头
      if (this._dragKey) {
        this._propRot = { key: this._dragKey, a0: Math.atan2(ts[1].clientY - ts[0].clientY, ts[1].clientX - ts[0].clientX), acc: 0 };
        if (this._dragMoved) this.savePref('propPos', this.stage.propDragged());
        this._dragKey = null; this._dragMoved = false;
      } else {
        this._dragKey = null; this._dragMoved = false;
        this._pinchD = Math.hypot(ts[1].clientX - ts[0].clientX, ts[1].clientY - ts[0].clientY) || 1;
        this._zoom0 = this.view.tZoom;
      }
      this._tapMoved = true;
      this._downMoved = true;
      this.cancelPress();
    }
  },

  onTouchMove: function (e) {
    const ts = e.touches || [];
    this.lastInteract = Date.now();
    const v = this.view;
    if (ts.length === 1 && this._tx !== undefined) {
      const x = ts[0].clientX, y = ts[0].clientY;
      const dx = x - this._tx, dy = y - this._ty;
      this._moveAcc = (this._moveAcc || 0) + Math.abs(dx) + Math.abs(dy);
      if (this._dragKey) {
        // 按在小景上：只挪小景，镜头不动
        if (!this._dragMoved && this._moveAcc > 10) { this._dragMoved = true; this._tapMoved = true; this._downMoved = true; kit.haptic(this, 'tap'); }
        if (this._dragMoved) this.stage.dragProp(this._dragKey, x, y);
        this._tx = x; this._ty = y; this._vx = 0; this._lastMoveT = Date.now();
        return;
      }
      if (this._moveAcc > 10) { this._tapMoved = true; this._downMoved = true; this.cancelPress(); }
      // 水平不受限，可以绕着树转一整圈；角度收回 ±π 里，免得越转越大
      v.baseYaw -= dx * 0.0052;
      if (v.baseYaw > Math.PI || v.baseYaw < -Math.PI) v.baseYaw -= Math.PI * 2 * Math.floor((v.baseYaw + Math.PI) / (Math.PI * 2));
      v.tYaw = v.baseYaw;
      v.basePitch = v.tPitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, v.basePitch + dy * 0.0036));
      // 横向速度（px/s），松手时用来判断「甩动」
      const now = Date.now(), ms = Math.max(8, now - this._lastMoveT);
      this._vx = this._vx * 0.5 + ((x - this._lastMoveX) / ms * 1000) * 0.5;
      this._lastMoveX = x; this._lastMoveT = now;
      this._tx = x; this._ty = y;
    } else if (ts.length >= 2) {
      // 旋转小景：双指转动调朝向（小程序里是转过一定角度就左右镜像）
      if (this._propRot) {
        const a = Math.atan2(ts[1].clientY - ts[0].clientY, ts[1].clientX - ts[0].clientX);
        let da = a - this._propRot.a0;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        this._propRot.acc = (this._propRot.acc || 0) + da;
        this._propRot.a0 = a;
        // 累计转过约 35° 就翻转一次（小程序小景是纸片，镜像即换朝向）
        if (Math.abs(this._propRot.acc) > 0.6) {
          if (this.stage.rotateProp) this.stage.rotateProp(this._propRot.key, this._propRot.acc);
          this._propRot.acc = 0;
          kit.haptic(this, 'tap');
        }
        this._tapMoved = true;
        return;
      }
      const d = Math.hypot(ts[1].clientX - ts[0].clientX, ts[1].clientY - ts[0].clientY) || 1;
      v.tZoom = Math.max(0.66, Math.min(1.9, this._zoom0 * d / this._pinchD));
      this._tapMoved = true;
    }
  },

  onTouchEnd: function (e) {
    const ts = e.touches || [];
    if (ts.length === 1) {
      this._tx = ts[0].clientX; this._ty = ts[0].clientY;
      return;
    }
    if (ts.length !== 0) return;
    this.touching = false;
    this._tx = undefined; this._ty = undefined;
    this.cancelPress();
    const now = Date.now();
    // 旋转小景结束：记住朝向
    if (this._propRot) {
      this.savePref('propPos', this.stage.propDragged());
      this._propRot = null;
      kit.haptic(this, 'place');
      return;
    }
    // 拖完小景：记下位置，这一次不算点按（没挪动的照常当轻点）
    if (this._dragKey && this._dragMoved) {
      this._dragKey = null; this._dragMoved = false;
      this._lastTap = 0; this._lastTapBlank = false;
      this._downT = 0;
      this.savePref('propPos', this.stage.propDragged());
      kit.haptic(this, 'place');
      if (!this.prefs.propPosHint) { this.savePref('propPosHint', true); kit.toast(this, '摆放已记住 · 在「更多」里可以恢复默认', 2200); }
      return;
    }
    this._dragKey = null;
    if (!this._downMoved && this._downT && now - this._downT < 380) {
      this.onTap(this._downX, this._downY);
      // 这一下点在空白处、且不在挂装饰，下一下才算「双击空白」
      this._lastTapBlank = this._lastHit === 'sky' && !this.stage.isDecorMode();
    } else if (this._tapMoved && Math.abs(this._vx) > 900 && now - this._lastMoveT < 90) {
      // 甩动：松手后继续转一会儿
      this.stage.spin(Math.max(-6, Math.min(6, this._vx / 420)));
      kit.haptic(this, 'gust');
      sound.chime('gust');
    }
    this._downT = 0;
  },

  resetView: function () {
    const v = this.view;
    // 先把当前角度折回 ±π，再回正面：转了大半圈也只走最近的那段路
    v.yaw = ((v.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    v.baseYaw = v.tYaw = 0; v.basePitch = v.tPitch = 0; v.tZoom = 1;
    this.stage.spin(0);
    kit.haptic(this, 'toggle');
    kit.toast(this, '视角已复位', 1200);
  },

  /* 长按：140ms 后出现进度环，转满一圈（500ms）放飞许愿灯 */
  startPress: function (x, y) {
    this.cancelPress();
    this._pressFired = false;
    this._pressShow = setTimeout(() => {
      if (this._tapMoved || !this.touching) return;
      this.setData({ press: { on: true, x: x, y: y, deg: 0 } });
      const t0 = Date.now();
      this._pressTick = setInterval(() => {
        const p = Math.min(1, (Date.now() - t0) / (HOLD_MS - HOLD_SHOW));
        if (!this.touching || this._tapMoved) { this.cancelPress(); return; }
        this.setData({ 'press.deg': Math.round(p * 360) });
        if (p >= 1) {
          this._pressFired = true;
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

  /* 轻点：按命中对象给反馈 */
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
      stage.giftHop(hit.index);
      sp.burst(hit.x, hit.y, 16);
      kit.haptic(this, 'tap');
      sound.chime('gift');
    } else if (hit.kind === 'ground') {
      sp.burst(x, y, 26, 'snow');
      kit.haptic(this, 'tap');
      sound.chime('ground');
    } else {
      sp.burst(x, y, 18);
      kit.haptic(this, 'tap');
      sound.chime('tap');
    }
  },

  /* ---------- 主题 ---------- */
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
  onTheme: function () { this.applyTheme(this.stage.cycleTheme()); },
  onThemePick: function (e) {
    const key = e.currentTarget.dataset.key;
    if (key && key !== this.data.theme.key) this.applyTheme(key);
  },

  /* ---------- 面板 / 开关 ---------- */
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
  onShakeToggle: function () {
    const on = !this.data.shake;
    this.savePref('shake', on);
    this.setData({ shake: on });
    if (on) this.startShake(false); else this.stopShake(false);
  },
  /* ---------- 场景小景 ---------- */
  onPropToggle: function (e) {
    const key = e.currentTarget.dataset.key;
    if (!StageLib.PROPS[key] || !this.stage) return;
    const i = this.props.indexOf(key);
    if (i >= 0) this.props.splice(i, 1); else this.props.push(key);
    this.props = normProps(this.props);
    this.stage.setProps(this.props);
    this.savePref('props', this.props);
    this.setData({ propList: propChips(this.props) });
    kit.haptic(this, 'toggle');
    // 第一次打开小景：提一句可以拖动摆放
    if (i < 0 && !this.prefs.propTip) { this.savePref('propTip', true); kit.toast(this, '关掉面板后，按住小景拖动摆放，加一根手指转动换朝向', 2200); }
  },
  // 小景拖乱了自己摆：清掉拖过的位置，回到默认摆位
  onPropsReset: function () {
    if (!this.stage) return;
    const n = this.stage.resetPropDrag();
    this.savePref('propPos', {});
    kit.haptic(this, 'toggle');
    kit.toast(this, n ? '小景已恢复默认摆放' : '小景已经是默认摆放', 1400);
  },
  onClean: function () {
    kit.haptic(this, 'toggle');
    this.onSheetClose();
    this.setData({ clean: true });
    setTimeout(() => { if (this.data.clean) kit.toast(this, '轻触屏幕恢复界面', 1500); }, 380);
  },
  onBack: function () {
    wx.navigateBack({ fail: () => wx.reLaunch({ url: '/pages/index/index' }) });
  },
  noop: function () {},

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
      // 当前环境不支持加速度计：把开关拨回去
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

  /* ---------- 陀螺仪 ---------- */
  onGyro: function () {
    if (this.gyroOn) { this.stopGyro(false); return; }
    if (!wx.startDeviceMotionListening) { kit.toast(this, '当前环境不支持陀螺仪，继续使用自动视差', 2000); return; }
    const page = this;
    wx.startDeviceMotionListening({
      interval: 'game',
      success: () => {
        page.gyroOn = true;
        page.gyroData = { has: false, yaw: 0, pitch: 0, baseBeta: 0, baseGamma: 0 };
        page.gyroHandler = (res) => {
          if (!res || res.beta === undefined || res.gamma === undefined) return;
          const gd = page.gyroData;
          if (!gd.has) { gd.baseBeta = res.beta; gd.baseGamma = res.gamma; gd.has = true; return; }
          let db = res.beta - gd.baseBeta, dg = res.gamma - gd.baseGamma;
          if (dg > 180) dg -= 360;
          if (dg < -180) dg += 360;
          if (db > 180) db -= 360;
          if (db < -180) db += 360;
          gd.yaw = Math.max(-0.62, Math.min(0.62, dg * RAD * 1.15));
          gd.pitch = Math.max(-0.24, Math.min(0.24, db * RAD * 0.5));
        };
        wx.onDeviceMotionChange(page.gyroHandler);
        page.setData({ gyroOn: true, statusText: '陀螺仪视差' });
        kit.haptic(page, 'toggle');
        kit.toast(page, '倾斜手机看立体层次', 1600);
      },
      fail: () => { kit.toast(page, '陀螺仪不可用，继续使用自动视差', 1800); }
    });
  },
  stopGyro: function (silent) {
    if (!this.gyroOn) return;
    this.gyroOn = false;
    try { if (wx.stopDeviceMotionListening) wx.stopDeviceMotionListening({}); } catch (e) { /* ignore */ }
    try { if (this.gyroHandler && wx.offDeviceMotionChange) wx.offDeviceMotionChange(this.gyroHandler); } catch (e) { /* ignore */ }
    this.gyroData = null;
    this.setData({ gyroOn: false, statusText: '' });
    if (!silent) kit.toast(this, '陀螺仪已关闭', 1400);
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

  /* ---------- 拍照：先在画布角落写上落款，导出后下一帧自动擦掉 ---------- */
  onPhoto: function () {
    if (!this.canvas || !this.stage || this._taking) return;
    this._taking = true;
    kit.haptic(this, 'tap');
    try { this.frame(); } catch (e) { /* ignore */ }
    try {
      kit.drawWatermark(this.ctx, this.w, this.h, this.stage.theme().accent, this.sys.safeBottom);
    } catch (e) { /* 没有落款也要出图 */ }
    wx.canvasToTempFilePath({
      canvas: this.canvas,
      fileType: 'png',
      success: (res) => {
        this._taking = false;
        if (res && res.tempFilePath) this.setData({ photo: res.tempFilePath });
        else kit.toast(this, '导出失败，请重试', 1800);
      },
      fail: (err) => {
        this._taking = false;
        kit.toast(this, '导出失败：' + ((err && err.errMsg) || ''), 2200);
      }
    }, this);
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
    return { title: '送你一棵会发光的圣诞树', path: '/pages/index/index' };
  }
});
