/* pages/index/index.js — 首页：实时主视觉（同一套 stage.js 渲染的圣诞树）+ 两个入口 */
const StageLib = require('../../utils/stage.js');
const kit = require('../../utils/kit.js');

Page({
  data: { sb: 24, capsulePad: 0 },

  onLoad: function () {
    const sys = kit.sysInfo();
    this.sys = sys;
    this.prefs = kit.loadPrefs();
    this.prefs.haptics = this.prefs.haptics !== false;
    // 标题栏右边那行「Merry Christmas」要让开微信的胶囊按钮，不然会被盖住
    let pad = 0;
    try {
      const cap = wx.getMenuButtonBoundingClientRect ? wx.getMenuButtonBoundingClientRect() : null;
      if (cap && cap.width && cap.left > 0) pad = Math.max(0, (sys.windowW || cap.right) - cap.left + 12);
    } catch (e) { pad = 0; }
    this.setData({ sb: sys.sb, capsulePad: pad });
  },

  onReady: function () {
    const q = wx.createSelectorQuery().in(this);
    q.select('#scene').fields({ node: true, size: true }).exec((res) => {
      const info = res && res[0];
      if (!info || !info.node) return;
      const canvas = this.canvas = info.node;
      this.w = info.width; this.h = info.height;
      const dpr = this.dpr = Math.min(this.sys.dpr, 2);
      canvas.width = Math.max(2, Math.round(this.w * dpr));
      canvas.height = Math.max(2, Math.round(this.h * dpr));
      this.ctx = canvas.getContext('2d');
      this.ctx.scale(dpr, dpr);

      const stage = this.stage = StageLib.create();
      stage.setTheme(StageLib.THEMES[this.prefs.theme] ? this.prefs.theme : 'classic');
      stage.state.inset = { top: 48, bottom: 44 };   // 让开场景段上下的渐隐带
      stage.state.rotateSpeed = 0.18;
      stage.state.snowOn = this.prefs.snow !== false;
      stage.setProps([]);            // 首页只留一棵树，小景都收起来
      try {
        if (wx.createOffscreenCanvas) {
          stage.setLayerFactory((w, h) => {
            const c = wx.createOffscreenCanvas({ type: '2d', width: Math.max(2, Math.round(w * dpr)), height: Math.max(2, Math.round(h * dpr)) });
            return { canvas: c, ctx: c.getContext('2d'), dpr: dpr };
          });
        }
      } catch (e) { /* ignore */ }
      stage.setDecor(kit.storage.get('xmas.decor', []));
      stage.popIn();
      this.last = Date.now();
      this.running = true;
      this.loop();
    });
  },

  onShow: function () {
    // 从裸眼 3D / AR 返回时页面不重建：把换过的主题和挂好的装饰同步过来
    if (this.stage) {
      const p = kit.loadPrefs();
      this.stage.setTheme(StageLib.THEMES[p.theme] ? p.theme : 'classic');
      this.stage.setDecor(kit.storage.get('xmas.decor', []));
    }
    if (!this.canvas || this.running) return;
    this.last = Date.now();
    this.running = true;
    this.loop();
  },

  onHide: function () { this.running = false; },

  onUnload: function () { this.running = false; },

  loop: function () {
    if (!this.running || !this.canvas) return;
    const raf = this.canvas.requestAnimationFrame ? this.canvas.requestAnimationFrame.bind(this.canvas) : (fn) => setTimeout(fn, 16);
    raf(() => {
      if (!this.running) return;
      const now = Date.now();
      let dt = (now - this.last) / 1000;
      this.last = now;
      if (!(dt > 0)) dt = 0.016;
      if (dt > 0.05) dt = 0.05;
      this.stage.update(dt);
      this.stage.draw(this.ctx, this.w, this.h, 'stage');
      this.loop();
    });
  },

  goNaked: function () { kit.haptic(this, 'tap'); wx.navigateTo({ url: '/pages/naked/naked' }); },
  goAR: function () { kit.haptic(this, 'tap'); wx.navigateTo({ url: '/pages/ar/ar' }); },

  onShareAppMessage: function () {
    return { title: '送你一棵会发光的圣诞树', path: '/pages/index/index' };
  }
});
