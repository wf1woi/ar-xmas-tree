/* utils/kit.js — 页面共用的小工具：偏好存取、震动反馈、摇一摇监听、吐司、系统信息
 * 所有接口都做了存在性判断，在低版本基础库 / 不支持的机型上静默降级，不会抛错。
 */
'use strict';

const PREF_KEY = 'xmas.prefs';
const HAPTIC_TYPE = {
  tap: 'light', toggle: 'light', place: 'light', remove: 'light',
  hold: 'medium', star: 'medium', gust: 'heavy', shake: 'heavy'
};

const kit = {};

/* ---------- 偏好（一个存储键，读写都带 try） ---------- */
kit.loadPrefs = function () {
  try { const p = wx.getStorageSync(PREF_KEY); return p && typeof p === 'object' ? p : {}; } catch (e) { return {}; }
};
kit.savePrefs = function (p) {
  try { wx.setStorageSync(PREF_KEY, p); } catch (e) { /* 存储满了或被禁用：忽略 */ }
};
kit.storage = {
  get: function (k, fallback) { try { const v = wx.getStorageSync(k); return v === '' || v == null ? fallback : v; } catch (e) { return fallback; } },
  set: function (k, v) { try { wx.setStorageSync(k, v); } catch (e) { /* ignore */ } }
};

/* ---------- 系统信息 ---------- */
kit.sysInfo = function () {
  let sys = {};
  try { sys = wx.getSystemInfoSync() || {}; } catch (e) { sys = {}; }
  const sb = sys.statusBarHeight || 24;
  const safeBottom = sys.safeArea && sys.screenHeight ? Math.max(0, sys.screenHeight - sys.safeArea.bottom) : 0;
  const dpr = Math.min(sys.pixelRatio || 2, 2);
  return { sb: sb, safeBottom: safeBottom, dpr: dpr, windowW: sys.windowWidth || 375, windowH: sys.windowHeight || 667, benchmark: sys.benchmarkLevel };
};

/* ---------- 震动反馈（page.prefs.haptics === false 时关闭） ---------- */
kit.haptic = function (page, kind) {
  if (page && page.prefs && page.prefs.haptics === false) return;
  try {
    if (!wx.vibrateShort) return;
    wx.vibrateShort({ type: HAPTIC_TYPE[kind] || 'light', fail: function () { /* 机型不支持：忽略 */ } });
  } catch (e) { /* ignore */ }
};

/* ---------- 摇一摇：加速度计 1.1 秒内 ≥3 次突变，带 1.7 秒冷却 ---------- */
kit.watchShake = function (onShake) {
  if (!wx.onAccelerometerChange || !wx.startAccelerometer) return null;
  let last = null, peaks = [], lastFire = 0, stopped = false;
  function handler(res) {
    if (stopped || !res || res.x == null) return;
    const now = Date.now();
    if (last) {
      const d = Math.sqrt((res.x - last.x) * (res.x - last.x) + (res.y - last.y) * (res.y - last.y) + (res.z - last.z) * (res.z - last.z));
      if (d > 15) {
        peaks.push(now);
        peaks = peaks.filter(function (t) { return now - t < 1100; });
        if (peaks.length >= 3 && now - lastFire > 1700) { lastFire = now; peaks = []; onShake(); }
      }
    }
    last = { x: res.x, y: res.y, z: res.z };
  }
  try {
    wx.startAccelerometer({ interval: 'game', fail: function () { /* ignore */ } });
    wx.onAccelerometerChange(handler);
  } catch (e) { return null; }
  return {
    stop: function () {
      stopped = true;
      try { if (wx.offAccelerometerChange) wx.offAccelerometerChange(handler); } catch (e) { /* ignore */ }
      try { if (wx.stopAccelerometer) wx.stopAccelerometer({}); } catch (e) { /* ignore */ }
    }
  };
};

/* ---------- 吐司 ---------- */
kit.toast = function (page, text, ms) {
  if (page._toastTimer) clearTimeout(page._toastTimer);
  page.setData({ toast: text });
  page._toastTimer = setTimeout(function () {
    page._toastTimer = null;
    page.setData({ toast: '' });
  }, ms || 1600);
};
kit.clearToast = function (page) {
  if (page._toastTimer) { clearTimeout(page._toastTimer); page._toastTimer = null; }
};

/* ---------- 日期 ---------- */
kit.todayStr = function () {
  const d = new Date();
  const p = function (n) { return n < 10 ? '0' + n : '' + n; };
  return d.getFullYear() + '.' + p(d.getMonth() + 1) + '.' + p(d.getDate());
};
kit.stamp = function () {
  const d = new Date();
  const p = function (n) { return n < 10 ? '0' + n : '' + n; };
  return '' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
};

/* ---------- 照片落款：右下角 Merry Christmas + 日期（画在画布上，导出后擦掉） ---------- */
kit.drawWatermark = function (ctx, w, h, accent, safeBottom) {
  const pad = Math.round(w * 0.045);
  const x = w - pad, base = h - pad - Math.round((safeBottom || 0) * 0.6);
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 8;
  ctx.fillStyle = accent || '#e9b65b';
  ctx.font = 'italic ' + Math.round(w * 0.072) + 'px Georgia, "Songti SC", serif';
  ctx.fillText('Merry Christmas', x, base - Math.round(w * 0.04));
  ctx.fillStyle = 'rgba(255,255,255,.88)';
  ctx.font = Math.round(w * 0.032) + 'px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(kit.todayStr() + ' · AR 圣诞树', x, base);
  ctx.restore();
};

module.exports = kit;
