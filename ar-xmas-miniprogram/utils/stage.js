/* utils/stage.js — 小程序端轻量 3D 舞台渲染器（纯 Canvas 2D 软件投影，无 WebGL / 无三方依赖）
 * 与 H5 版同一套美术方向「电影感暖冬夜」：深青夜空 × 烛光金，月牙、远处树线、月光雪地、细光环。
 * 同一份代码服务三个页面：首页主视觉、裸眼 3D（stage）、真实 AR（ar，透明底叠在 camera 上）。
 * 用法：
 *   const stage = Stage.create();
 *   stage.state.inset = { top: 60, bottom: 120 };   // 取景时避开顶栏 / 底栏（CSS 像素）
 *   stage.update(dt);                                // 每帧推进动画
 *   stage.draw(ctx, w, h, 'stage');                  // 或 'ar'
 *   stage.hitTest(x, y)                              // 轻点命中：star / decor / gift / tree / ground / sky
 */
'use strict';

const THEMES = {
  classic: {
    label: '暖冬之夜', dot: '#e9b65b', accent: '#e9b65b', star: '#fff0c6', snow: '#fdf7ec',
    sky: ['#0a1824', '#122c3f', '#05090e'], glow: ['63,208,168', '58,159,214'], haze: '42,66,82',
    ground: [132,152,172], groundDark: [52,68,84], treeLine: ['#1b3d50', '#0c1e2a'],
    leaf: [52,122,80], led: '255,190,104', moon: '#fff0c6',
    ornaments: [[200,32,42], [226,165,60], [241,236,226], [47,107,79], [201,106,46], [159,211,232]],
    gifts: [[196,56,48], [214,170,78], [78,128,96]], ribbon: ['#f3d9a4', '#fbf3e6', '#f0d9a6']
  },
  ice: {
    label: '极光冰蓝', dot: '#9fdcff', accent: '#9fdcff', star: '#eef9ff', snow: '#f2fbff',
    sky: ['#030d1c', '#0b2540', '#02060c'], glow: ['73,230,192', '90,168,255'], haze: '28,68,104',
    ground: [126,148,174], groundDark: [48,68,92], treeLine: ['#154070', '#081f36'],
    leaf: [56,124,118], led: '176,222,255', moon: '#eef9ff',
    ornaments: [[230,238,245], [169,220,245], [247,251,255], [240,217,166], [47,111,208], [31,127,122]],
    gifts: [[64,112,196], [230,238,245], [169,220,245]], ribbon: ['#f0d9a6', '#2f6fd0', '#f7fbff']
  },
  gold: {
    label: '香槟金', dot: '#f0c070', accent: '#f0c070', star: '#fff2d2', snow: '#fff4e4',
    sky: ['#140d07', '#2e1c0c', '#060302'], glow: ['255,192,106', '255,138,92'], haze: '74,48,24',
    ground: [156,132,104], groundDark: [74,56,40], treeLine: ['#4a2e14', '#1c1108'],
    leaf: [92,124,66], led: '255,190,110', moon: '#fff2d2',
    ornaments: [[243,217,164], [217,164,65], [250,243,230], [31,90,64], [122,31,43], [224,138,46]],
    gifts: [[122,31,43], [243,217,164], [31,90,64]], ribbon: ['#f3d9a4', '#7a1f2b', '#f0d9a6']
  },
  rose: {
    label: '莓果玫瑰', dot: '#f0a0b8', accent: '#f0a0b8', star: '#ffe9ee', snow: '#fff0f4',
    sky: ['#150813', '#381428', '#060206'], glow: ['255,122,168', '255,176,112'], haze: '74,32,56',
    ground: [142,120,136], groundDark: [62,46,62], treeLine: ['#5e2140', '#240a16'],
    leaf: [64,124,96], led: '255,184,196', moon: '#ffe9ee',
    ornaments: [[230,164,140], [246,201,210], [251,240,238], [140,29,58], [92,35,71], [243,217,164]],
    gifts: [[140,29,58], [246,201,210], [243,217,164]], ribbon: ['#fbf0ee', '#8c1d3a', '#f6c9d2']
  }
};
const THEME_KEYS = ['classic', 'ice', 'gold', 'rose'];

/* 自己挂的装饰（固定配色，不随主题变） */
const DECOR = {
  ballRed: { label: '红球', kind: 'ball', c: [200, 44, 52], hi: [246, 170, 160] },
  ballGold: { label: '金球', kind: 'ball', c: [230, 172, 62], hi: [255, 236, 180] },
  ballIce: { label: '冰蓝球', kind: 'ball', c: [150, 208, 236], hi: [236, 250, 255] },
  star: { label: '星星', kind: 'star', c: [255, 214, 120] },
  bell: { label: '铃铛', kind: 'bell', c: [232, 178, 70] },
  cane: { label: '糖杖', kind: 'cane', c: [214, 48, 52] }
};
const DECOR_KEYS = ['ballRed', 'ballGold', 'ballIce', 'star', 'bell', 'cane'];
const DECOR_MAX = 40;

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const ELEV = 0.13;              // 相机俯角
const NO_INSET = { top: 0, bottom: 0 };
const LAYER_PAD = 56;           // 静态背景层上下多画一段，俯仰时整层平移不露边

/* 固定种子随机数，保证每次生成的装饰位置一致 */
function makeRnd(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function rgb(c, k) {
  const m = k === undefined ? 1 : k;
  const r = clamp(Math.round(c[0] * m), 0, 255), g = clamp(Math.round(c[1] * m), 0, 255), b = clamp(Math.round(c[2] * m), 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function hexToRgbStr(hex) {
  hex = String(hex || '#ffffff').replace('#', '');
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  return parseInt(hex.slice(0, 2), 16) + ',' + parseInt(hex.slice(2, 4), 16) + ',' + parseInt(hex.slice(4, 6), 16);
}
function easeOutBack(x) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }

/* ---------- 固定几何常量（树高 = 1 个单位） ---------- */
const RING_R = 0.39;    // 光环半径
const SEG = 9;          // 每层锥体分段
const TIERS = [
  { y: 0.045, h: 0.40, r: 0.300 },
  { y: 0.255, h: 0.36, r: 0.232 },
  { y: 0.455, h: 0.34, r: 0.170 },
  { y: 0.635, h: 0.365, r: 0.112 }
];

/* 树在高度 u 处的外轮廓半径（分层锥面取最大） */
function silR(u) {
  let r = 0;
  for (let i = 0; i < TIERS.length; i++) {
    const t = TIERS[i];
    if (u >= t.y && u <= t.y + t.h) {
      const rr = t.r * (1 - (u - t.y) / t.h);
      if (rr > r) r = rr;
    }
  }
  return r;
}

function buildGeometry() {
  const rnd = makeRnd(20241225);
  const world = [];   // 需要按深度排序的面：{type, pts, n, shade, kind, ...}
  // 1) 锥体层（每层 SEG 个三角面）
  for (let k = 0; k < TIERS.length; k++) {
    const t = TIERS[k];
    const apex = [0, t.y + t.h, 0];
    const pts = [];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * TAU + k * 0.35;
      const r = t.r * (1 + (rnd() - 0.5) * 0.14);
      pts.push([Math.cos(a) * r, t.y + (rnd() - 0.5) * 0.035, Math.sin(a) * r, a]);
    }
    for (let i = 0; i < SEG; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const tri = [apex, [p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]]];
      const ux = p0[0] - apex[0], uy = p0[1] - apex[1], uz = p0[2] - apex[2];
      const vx = p1[0] - apex[0], vy = p1[1] - apex[1], vz = p1[2] - apex[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;
      // 让法线指向外侧
      const mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2;
      if (nx * mx + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      // 分层明暗：越靠上略亮，同一层相邻面交替，再加一点固定随机的叶片色差
      const shade = 0.82 + k * 0.06 + (i % 2 ? 0.07 : 0) + (rnd() - 0.5) * 0.08;
      world.push({ type: 'tri', pts: tri, n: [nx, ny, nz], shade: shade, kind: 'leaf', layer: k });
    }
  }
  // 2) 树干（8 边棱柱，y: 0 → 0.10）
  const TS = 8, tr = 0.05, ty0 = 0, ty1 = 0.10;
  for (let i = 0; i < TS; i++) {
    const a0 = (i / TS) * TAU, a1 = ((i + 1) / TS) * TAU;
    const p0 = [Math.cos(a0) * tr, ty0, Math.sin(a0) * tr];
    const p1 = [Math.cos(a1) * tr, ty0, Math.sin(a1) * tr];
    const p2 = [Math.cos(a1) * tr, ty1, Math.sin(a1) * tr];
    const p3 = [Math.cos(a0) * tr, ty1, Math.sin(a0) * tr];
    const am = (a0 + a1) / 2;
    world.push({ type: 'quad', pts: [p0, p1, p2, p3], n: [Math.cos(am), 0, Math.sin(am)], shade: 1, kind: 'trunk' });
  }
  // 3) 彩球
  const orn = [];
  const ORN_N = 30;
  for (let i = 0; i < ORN_N; i++) {
    const u = 0.10 + rnd() * 0.76;
    const a = rnd() * TAU;
    const r = Math.max(0.012, silR(u)) * (0.94 + rnd() * 0.05);
    orn.push({ p: [Math.cos(a) * r, u, Math.sin(a) * r], size: 0.018 + rnd() * 0.012 + (i % 8 === 0 ? 0.006 : 0), col: (i * 5 + Math.floor(rnd() * 4)) % 6 });
  }
  // 4) 灯串（螺旋分布的暖色小光点）
  const leds = [];
  const LED_N = 26;
  for (let i = 0; i < LED_N; i++) {
    const u = 0.08 + (i / LED_N) * 0.86;
    const a = u * TAU * 4.4 + 0.6;
    const r = Math.max(0.012, silR(u)) * 1.02 + 0.006;
    leds.push([Math.cos(a) * r, u, Math.sin(a) * r]);
  }
  // 5) 礼物盒（舞台 / 首页用）
  const giftDefs = [
    { ang: 1.02, d: 0.330, w: 0.090, h: 0.074, dp: 0.082 },
    { ang: 1.86, d: 0.325, w: 0.072, h: 0.056, dp: 0.072 },
    { ang: 0.40, d: 0.320, w: 0.064, h: 0.050, dp: 0.064 }
  ];
  giftDefs.forEach(function (g, idx) {
    const cx = Math.cos(g.ang) * g.d, cz = Math.sin(g.ang) * g.d, rot = idx * 0.7 + 0.35;
    const hw = g.w / 2, hh = g.h, hd = g.dp / 2;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    function V(lx, ly, lz) { return [cx + lx * cs + lz * sn, ly, cz - lx * sn + lz * cs]; }
    const A = V(-hw, 0, -hd), B = V(hw, 0, -hd), C = V(hw, 0, hd), D = V(-hw, 0, hd);
    const E = V(-hw, hh, -hd), F = V(hw, hh, -hd), G = V(hw, hh, hd), Hh = V(-hw, hh, hd);
    const faces = [
      { pts: [E, F, G, Hh], n: [0, 1, 0], top: true },
      { pts: [D, C, G, Hh], n: [sn, 0, cs] },
      { pts: [B, A, E, F], n: [-sn, 0, -cs] },
      { pts: [C, B, F, G], n: [cs, 0, -sn] },
      { pts: [A, D, Hh, E], n: [-cs, 0, sn] }
    ];
    faces.forEach(function (f, fi) {
      const face = { type: 'quad', pts: f.pts, n: f.n, shade: fi === 0 ? 1.12 : 1, kind: 'gift', rib: idx, top: !!f.top, gidx: idx, gh: hh };
      world.push(face);
    });
  });
  return { world: world, ornaments: orn, leds: leds };
}

/* 向量 / 相机 */
function norm(v) { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

function makeCam(eye, target, fovY, W, Hh, offY) {
  const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const focal = (Hh / 2) / Math.tan(fovY / 2);
  const cx = W / 2, cy = Hh / 2 + (offY || 0);
  return {
    eye: eye, focal: focal, yaw: Math.atan2(eye[0] - target[0], eye[2] - target[2]),
    proj: function (x, y, z) {
      const vx = x - eye[0], vy = y - eye[1], vz = z - eye[2];
      const xc = vx * r[0] + vy * r[1] + vz * r[2];
      const yc = vx * u[0] + vy * u[1] + vz * u[2];
      const zc = vx * f[0] + vy * f[1] + vz * f[2];
      if (zc < 0.08) return null;
      const s = focal / zc;
      return { x: cx + xc * s, y: cy - yc * s, z: zc, s: s };
    },
    proj3: function (p) { return this.proj(p[0], p[1], p[2]); }
  };
}

/* 取景：把树顶和光环外沿投影到画面上，按实际投影收放距离并上下居中，保证整棵树落在 [top, H - bottom] 之间 */
function fitCamera(W, Hh, fovY, bs, top, bottom) {
  const tan = Math.tan(fovY / 2);
  const contentH = 1.04 * bs, R = RING_R * bs;
  let d = (contentH + R * 0.8) / (2 * tan * Math.max(0.3, 1 - (top + bottom) / Hh));
  let offY = 0;
  const yHi = 1 - 2 * top / Hh, yLo = -1 + 2 * bottom / Hh, lx = 1 - 16 / W;
  for (let k = 0; k < 3; k++) {
    const cam = makeCam([0, 0.5 * bs + Math.sin(ELEV) * d, Math.cos(ELEV) * d], [0, 0.5 * bs, 0], fovY, W, Hh, offY);
    let xMax = 0, cTop = 1e9, cBot = -1e9;        // 画布坐标：cTop 最靠上（树顶），cBot 最靠下（光环近端）
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const q = cam.proj(Math.cos(a) * R, 0, Math.sin(a) * R);
      if (!q) continue;
      xMax = Math.max(xMax, Math.abs(q.x - W / 2));
      cTop = Math.min(cTop, q.y); cBot = Math.max(cBot, q.y);
    }
    const qs = cam.proj(0, contentH, 0);
    if (qs) cTop = Math.min(cTop, qs.y);
    const nTop = 1 - 2 * cTop / Hh, nBot = 1 - 2 * cBot / Hh;
    d *= clamp(Math.max(xMax / (W / 2) / lx, (nTop - nBot) / (yHi - yLo)), 0.5, 2.5);
    offY += ((nTop + nBot) / 2 - (yHi + yLo) / 2) * Hh / 2;
  }
  return { d: d, offY: offY, focal: (Hh / 2) / tan };
}

function create() {
  const geo = buildGeometry();
  const rnd = makeRnd(9091);
  const S = {
    W: 375, H: 667,
    mode: 'stage',
    themeName: 'classic',
    time: 0,
    autoRotate: true,
    rotateSpeed: 0.22,
    rotY: 0,
    spinV: 0,               // 甩动带来的自转速度（rad/s），带摩擦衰减
    wob: 0, wobV: 0,        // 点树后的摆动
    starPulse: 0,           // 点星后的脉冲
    pop: 1,                 // 入场：0 → 1
    gustT: 0,               // 雪暴剩余时间
    snowOn: true,
    quality: 'high',        // high | low
    inset: NO_INSET,        // { top, bottom } 取景留白
    orbit: { yaw: 0, pitch: 0, zoom: 1 },
    anchor: { x: 0, y: 0, z: 0, rotY: 0, scale: 1 },
    baseScale: 1.15,
    decorMode: false,
    decorType: 'ballRed',
    hits: null,             // 上一帧的命中信息
    cam: null
  };
  const decor = [];         // 自己挂的装饰（树的本地坐标）：{ type, p:[x,y,z], size }
  const lanterns = [];      // 许愿灯
  const giftHop = [9, 9, 9];// 每个礼物「蹦一下」的计时
  let layer = null, layerKey = '';   // 静态背景缓存
  let decorRot = 0;                  // 上一帧的树身朝向（装饰跟着树转）

  /* 背景星星 / 星芒 / 远处树线 */
  const bgStars = [];
  (function () {
    const g = makeRnd(777);
    for (let i = 0; i < 110; i++) bgStars.push({ x: g(), y: g() * 0.62, r: 0.5 + g() * 1.2, a: 0.25 + g() * 0.6, ph: g() * TAU });
  })();
  const flares = [];
  (function () {
    const g = makeRnd(778);
    for (let i = 0; i < 7; i++) flares.push({ x: 0.06 + g() * 0.88, y: 0.04 + g() * 0.5, len: 7 + g() * 9, a: 0.3 + g() * 0.35, ph: g() * TAU });
  })();
  const trees = [];
  (function () {
    const g = makeRnd(779);
    let x = 0;
    while (x < 1.02) { const h = 10 + g() * 12; trees.push({ x: x, h: h, w: 5 + g() * 5, row: 1 }); x += (9 + g() * 7) / 390; }
    x = 0.01;
    while (x < 1.02) { const h = 6 + g() * 6; trees.push({ x: x, h: h, w: 4 + g() * 3, row: 0 }); x += (6 + g() * 4) / 390; }
  })();
  const snow = [];
  function initSnow(n) {
    snow.length = 0;
    for (let i = 0; i < n; i++) {
      snow.push({ x: rnd(), y: rnd(), r: 0.9 + rnd() * 2.0, sp: 0.035 + rnd() * 0.07, dr: (rnd() - 0.5) * 0.05, ph: rnd() * TAU, a: 0.35 + rnd() * 0.5, vx: 0, vy: 0 });
    }
  }
  initSnow(60);

  const api = {};

  /* ---------- 主题 / 状态 ---------- */
  api.setTheme = function (name) { if (THEMES[name]) S.themeName = name; layerKey = ''; return S.themeName; };
  api.cycleTheme = function () {
    const i = THEME_KEYS.indexOf(S.themeName);
    S.themeName = THEME_KEYS[(i + 1) % THEME_KEYS.length];
    layerKey = '';
    return S.themeName;
  };
  api.state = S;
  api.orbit = S.orbit;
  api.anchor = S.anchor;
  api.theme = function () { return THEMES[S.themeName]; };
  api.resetOrbit = function () { S.orbit.yaw = 0; S.orbit.pitch = 0; S.orbit.zoom = 1; };
  api.resetAnchor = function () { S.anchor.x = 0; S.anchor.y = 0; S.anchor.z = 0; S.anchor.rotY = 0; S.anchor.scale = 1; };
  api.setQuality = function (q) {
    S.quality = q === 'low' ? 'low' : 'high';
    initSnow(S.quality === 'low' ? 30 : 60);
  };
  /* 静态背景缓存层（可选）：页面传入工厂 (w, h) => { canvas, ctx, dpr }，例如 wx.createOffscreenCanvas */
  api.setLayerFactory = function (fn) { api._layerFactory = fn; layer = null; layerKey = ''; };

  /* ---------- 互动 ---------- */
  api.wobble = function () { S.wobV += 2.6; };
  api.pulseStar = function () { S.starPulse = 1; };
  api.giftHop = function (idx) { if (giftHop[idx] !== undefined) giftHop[idx] = 0; };
  api.spin = function (v) { S.spinV = clamp(v, -7, 7); };
  api.popIn = function () { S.pop = 0; };
  api.wishLantern = function () {
    for (let i = 0; i < 3; i++) lanterns.push({ age: -i * 0.22, ph: rnd() * TAU, k: i });
    if (lanterns.length > 12) lanterns.splice(0, lanterns.length - 12);
  };
  api.gust = function () {
    S.gustT = 1.4;
    for (let i = 0; i < snow.length; i++) {
      const s = snow[i];
      const a = Math.random() * TAU, sp = 0.25 + Math.random() * 0.55;
      s.vx = Math.cos(a) * sp; s.vy = -Math.abs(Math.sin(a)) * sp - 0.25;
    }
  };

  /* ---------- 自己挂装饰 ---------- */
  api.setDecor = function (list) {
    decor.length = 0;
    (Array.isArray(list) ? list : []).slice(0, DECOR_MAX).forEach(function (d) {
      if (d && DECOR[d.type] && Array.isArray(d.p)) decor.push({ type: d.type, p: [d.p[0], d.p[1], d.p[2]], size: d.size || 0.034 });
    });
  };
  api.getDecor = function () { return decor.map(function (d) { return { type: d.type, p: d.p.slice(), size: d.size }; }); };
  api.decorCount = function () { return decor.length; };
  api.setDecorMode = function (on, type) { S.decorMode = !!on; if (type && DECOR[type]) S.decorType = type; };
  api.isDecorMode = function () { return S.decorMode; };
  api.placeDecor = function (hit) {
    if (!hit || hit.kind !== 'tree' || decor.length >= DECOR_MAX || !S.hits) return false;
    const cam = S.hits.cam;
    // 装饰面朝相机，再按横向比例左右偏；换算到树的本地坐标，树转动时装饰跟着走
    const aw = Math.PI / 2 - cam.yaw - Math.asin(clamp(hit.lat, -1, 1));
    const al = aw - decorRot;
    const r = silR(hit.u) * 0.99;
    decor.push({ type: S.decorType, p: [Math.cos(al) * r, hit.u, Math.sin(al) * r], size: 0.034 });
    return true;
  };
  api.removeDecor = function (idx) { if (idx < 0 || idx >= decor.length) return false; decor.splice(idx, 1); return true; };
  api.undoDecor = function () { if (!decor.length) return false; decor.pop(); return true; };
  api.clearDecor = function () { if (!decor.length) return false; decor.length = 0; return true; };

  api.update = function (dt) {
    dt = clamp(dt || 0.016, 0, 0.05);
    S.time += dt;
    // 挂装饰时暂停自转：树老在手指底下转，刚挂上去的那颗很难点中摘下来
    if (S.autoRotate && !S.decorMode) {
      if (S.mode === 'ar') S.anchor.rotY += dt * S.rotateSpeed; else S.rotY += dt * S.rotateSpeed;
    }
    if (Math.abs(S.spinV) > 0.01) { S.rotY += S.spinV * dt; S.spinV *= Math.exp(-dt * 2.4); } else S.spinV = 0;
    // 摆动是带阻尼的弹簧
    S.wobV += -S.wob * 46 * dt - S.wobV * 5.2 * dt;
    S.wob += S.wobV * dt;
    if (S.starPulse > 0) S.starPulse = Math.max(0, S.starPulse - dt * 2.2);
    if (S.pop < 1) S.pop = Math.min(1, S.pop + dt / 0.75);
    for (let i = 0; i < 3; i++) if (giftHop[i] < 9) giftHop[i] = Math.min(9, giftHop[i] + dt);
    for (let i = lanterns.length - 1; i >= 0; i--) { lanterns[i].age += dt; if (lanterns[i].age > 4.2) lanterns.splice(i, 1); }
    if (S.gustT > 0) S.gustT = Math.max(0, S.gustT - dt);
    if (S.snowOn) {
      for (let i = 0; i < snow.length; i++) {
        const s = snow[i];
        s.y += (s.sp + s.vy) * dt;
        s.x += (s.dr + Math.sin(S.time * 0.9 + s.ph) * 0.02) * dt + s.vx * dt;
        s.vx *= Math.exp(-dt * 1.6); s.vy *= Math.exp(-dt * 1.6);
        if (s.y > 1.04) { s.y = -0.04; s.x = Math.random(); s.vy = 0; }
        if (s.x > 1.04) s.x = -0.04; else if (s.x < -0.04) s.x = 1.04;
      }
    }
  };

  /* ---------- 命中检测（用上一帧的相机与投影） ---------- */
  api.hitTest = function (x, y) {
    const h = S.hits;
    if (!h || !h.cam) return { kind: 'sky', x: x, y: y };
    if (Math.hypot(x - h.star.x, y - h.star.y) < h.star.r * 1.7) return { kind: 'star', x: h.star.x, y: h.star.y };
    for (let i = h.decor.length - 1; i >= 0; i--) {
      const it = h.decor[i];
      if (Math.hypot(x - it.q.x, y - it.q.y) < Math.max(it.rad, 12)) return { kind: 'decor', index: it.idx, x: it.q.x, y: it.q.y };
    }
    for (let i = 0; i < h.gifts.length; i++) {
      const g = h.gifts[i];
      if (Math.abs(x - g.x) < g.hw && y > g.y0 && y < g.y1) return { kind: 'gift', index: g.idx, x: g.x, y: (g.y0 + g.y1) / 2 };
    }
    const base = h.cam.proj(0, h.ay, h.az), top = h.cam.proj(0, h.ay + 1.03 * h.sc, h.az);
    if (base && top && base.y > top.y) {
      const u = clamp((base.y - y) / (base.y - top.y), 0.05, 0.98);
      const q = h.cam.proj(0, h.ay + u * h.sc, h.az);
      const halfW = silR(u) * h.sc * (q ? q.s : base.s);
      if (q && Math.abs(x - q.x) <= halfW) return { kind: 'tree', u: u, lat: clamp((x - q.x) / Math.max(1, halfW), -1, 1), x: x, y: y };
      if (Math.hypot(x - base.x, (y - base.y) / 0.42) < RING_R * h.sc * base.s * 1.1) return { kind: 'ground', x: x, y: y };
    }
    return { kind: 'sky', x: x, y: y };
  };

  /* ---------- 静态背景（夜空 / 星云 / 月牙 / 地平线雾 / 雪地 / 树线），只在换主题或尺寸时重画 ---------- */
  function drawStatic(c, W, Hh, th, horizonY) {
    const H2 = Hh + LAYER_PAD * 2;
    const g = c.createLinearGradient(0, 0, 0, H2);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(clamp(horizonY / H2, 0.05, 0.95), th.sky[1]);
    g.addColorStop(1, th.sky[2]);
    c.fillStyle = g; c.fillRect(0, 0, W, H2);
    function glow(x, y, rr, col, a) {
      const rg = c.createRadialGradient(x, y, 0, x, y, rr);
      rg.addColorStop(0, 'rgba(' + col + ',' + a + ')'); rg.addColorStop(1, 'rgba(' + col + ',0)');
      c.fillStyle = rg; c.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    glow(W * 0.08, LAYER_PAD + Hh * 0.02, W * 0.75, th.glow[0], 0.16);
    glow(W * 0.95, LAYER_PAD + Hh * 0.1, W * 0.7, th.glow[1], 0.13);
    // 地平线雾带
    const hz = c.createLinearGradient(0, horizonY - Hh * 0.16, 0, horizonY + 2);
    hz.addColorStop(0, 'rgba(' + th.haze + ',0)'); hz.addColorStop(1, 'rgba(' + th.haze + ',.85)');
    c.fillStyle = hz; c.fillRect(0, horizonY - Hh * 0.16, W, Hh * 0.16 + 2);
    // 月牙
    const mx = W * 0.82, my = LAYER_PAD + Hh * 0.17, mr = Math.max(11, Math.min(W, Hh) * 0.032);
    glow(mx, my, mr * 4.2, hexToRgbStr(th.moon), 0.16);
    c.fillStyle = th.moon;
    c.beginPath();
    c.arc(mx, my, mr, 0, TAU);
    c.arc(mx + mr * 0.5, my - mr * 0.22, mr * 0.84, 0, TAU, true);
    c.fill();
    // 雪地：远处亮着月光，近处渐暗
    const gd = c.createLinearGradient(0, horizonY, 0, H2);
    gd.addColorStop(0, 'rgb(' + th.haze + ')');
    gd.addColorStop(0.07, rgb(th.ground));
    gd.addColorStop(0.5, rgb(th.ground, 0.86));
    gd.addColorStop(1, rgb(th.groundDark));
    c.fillStyle = gd; c.fillRect(0, horizonY, W, H2 - horizonY);
    // 远处树线（两排小三角）
    const k = Math.min(1.2, W / 390);
    for (let row = 0; row < 2; row++) {
      c.fillStyle = th.treeLine[row];
      for (let i = 0; i < trees.length; i++) {
        const tr = trees[i];
        if (tr.row !== row) continue;
        const x = tr.x * W, h = tr.h * k, w = tr.w * k;
        c.beginPath(); c.moveTo(x, horizonY + 1 - h); c.lineTo(x - w, horizonY + 2); c.lineTo(x + w, horizonY + 2); c.closePath(); c.fill();
      }
    }
  }

  /* 地面：细光环 + 月光（AR 里换成接触阴影）+ 树影 */
  function drawGround(ctx, cam, th, A, sc, isAR) {
    const cx = A.x, cz = A.z, y = A.y;
    const R = RING_R * sc;
    const c = cam.proj(cx, y, cz);
    if (!c) return;
    const ex = cam.proj(cx + R, y, cz), ez = cam.proj(cx, y, cz + R);
    const rx = ex ? Math.abs(ex.x - c.x) : 0, ry = ez ? Math.abs(ez.y - c.y) : rx * 0.2;
    if (rx > 2 && ry > 1) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(1, ry / rx);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * (isAR ? 1.15 : 1.7));
      if (isAR) {
        rg.addColorStop(0, 'rgba(0,0,0,.42)'); rg.addColorStop(0.7, 'rgba(0,0,0,.18)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        rg.addColorStop(0, 'rgba(255,246,228,.34)'); rg.addColorStop(0.6, 'rgba(255,240,214,.10)'); rg.addColorStop(1, 'rgba(255,240,214,0)');
      }
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(0, 0, rx * (isAR ? 1.15 : 1.7), 0, TAU); ctx.fill();
      if (!isAR) {
        // 月光把树影拉向左前方
        ctx.translate(-R * c.s * 1.0, 0);
        const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * 1.5);
        sg.addColorStop(0, 'rgba(10,16,24,.42)'); sg.addColorStop(0.6, 'rgba(10,16,24,.2)'); sg.addColorStop(1, 'rgba(10,16,24,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, rx * 1.5, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
    function ringPath(radius) {
      const N = 48;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU;
        const q = cam.proj(cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius);
        if (!q) return false;
        if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      return true;
    }
    const acc = hexToRgbStr(th.accent);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(' + acc + ',.9)';
    ctx.lineWidth = Math.max(1.2, 0.0034 * c.s);
    if (ringPath(R)) ctx.stroke();
    ctx.strokeStyle = 'rgba(' + acc + ',.28)';
    ctx.lineWidth = Math.max(1, 0.003 * c.s);
    if (ringPath(R * 0.86)) ctx.stroke();
    ctx.restore();
  }

  /* 顶部星：辉光 + 五角星 + 星芒 */
  function drawStar(ctx, q, th, R, t) {
    const pulse = (1 + 0.06 * Math.sin(t * 3.1)) * (1 + S.starPulse * 0.45);
    const starRgb = hexToRgbStr(th.star), accRgb = hexToRgbStr(th.accent);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R * 4.2 * pulse);
    g.addColorStop(0, 'rgba(' + accRgb + ',0.26)');
    g.addColorStop(0.4, 'rgba(' + accRgb + ',0.09)');
    g.addColorStop(1, 'rgba(' + accRgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R * 4.2 * pulse, 0, TAU); ctx.fill();
    g = ctx.createRadialGradient(q.x, q.y, R * 0.2, q.x, q.y, R * 1.9 * pulse);
    g.addColorStop(0, 'rgba(' + starRgb + ',0.7)');
    g.addColorStop(0.38, 'rgba(' + starRgb + ',0.26)');
    g.addColorStop(1, 'rgba(' + starRgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R * 1.9 * pulse, 0, TAU); ctx.fill();
    const ray = R * (4.4 + 0.5 * Math.sin(t * 2.2));
    const rg = ctx.createLinearGradient(q.x - ray, q.y, q.x + ray, q.y);
    rg.addColorStop(0, 'rgba(' + starRgb + ',0)'); rg.addColorStop(0.5, 'rgba(' + starRgb + ',0.32)'); rg.addColorStop(1, 'rgba(' + starRgb + ',0)');
    ctx.fillStyle = rg; ctx.fillRect(q.x - ray, q.y - Math.max(1, R * 0.09), ray * 2, Math.max(2, R * 0.18));
    const vg = ctx.createLinearGradient(q.x, q.y - ray, q.x, q.y + ray);
    vg.addColorStop(0, 'rgba(' + starRgb + ',0)'); vg.addColorStop(0.5, 'rgba(' + starRgb + ',0.3)'); vg.addColorStop(1, 'rgba(' + starRgb + ',0)');
    ctx.fillStyle = vg; ctx.fillRect(q.x - Math.max(1, R * 0.09), q.y - ray, Math.max(2, R * 0.18), ray * 2);
    ctx.restore();
    // 五角星本体
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(Math.sin(t * 1.3) * 0.06);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? R * pulse : R * 0.44 * pulse;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#fff4d6';
    ctx.fill();
    ctx.lineWidth = Math.max(1, R * 0.045);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.stroke();
    ctx.restore();
  }

  /* 自己挂的装饰 */
  function drawDecor(ctx, it) {
    const q = it.q, r = it.rad, D = DECOR[it.type];
    if (!D) return;
    if (D.kind === 'ball') {
      ctx.strokeStyle = 'rgba(255,226,170,.85)';
      ctx.lineWidth = Math.max(0.8, r * 0.12);
      ctx.beginPath(); ctx.moveTo(q.x, q.y - r * 1.9); ctx.lineTo(q.x, q.y - r * 1.2); ctx.stroke();
      ctx.fillStyle = '#d9b25a';
      ctx.fillRect(q.x - r * 0.34, q.y - r * 1.28, r * 0.68, r * 0.46);
      const bg = ctx.createRadialGradient(q.x - r * 0.35, q.y - r * 0.38, r * 0.08, q.x, q.y, r);
      bg.addColorStop(0, rgb(D.hi)); bg.addColorStop(0.5, rgb(D.c)); bg.addColorStop(1, rgb(D.c, 0.55));
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.beginPath(); ctx.arc(q.x - r * 0.32, q.y - r * 0.34, Math.max(0.8, r * 0.24), 0, TAU); ctx.fill();
    } else if (D.kind === 'star') {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r * 1.25 : r * 0.52;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        if (i === 0) ctx.moveTo(q.x + Math.cos(a) * rr, q.y + Math.sin(a) * rr); else ctx.lineTo(q.x + Math.cos(a) * rr, q.y + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = rgb(D.c); ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
    } else if (D.kind === 'bell') {
      ctx.fillStyle = rgb(D.c);
      ctx.beginPath();
      ctx.moveTo(q.x - r * 0.95, q.y + r * 0.55);
      ctx.quadraticCurveTo(q.x - r * 0.9, q.y - r * 0.9, q.x, q.y - r * 0.95);
      ctx.quadraticCurveTo(q.x + r * 0.9, q.y - r * 0.9, q.x + r * 0.95, q.y + r * 0.55);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(q.x - r * 1.05, q.y + r * 0.5, r * 2.1, r * 0.3);
      ctx.beginPath(); ctx.arc(q.x, q.y + r * 1.0, r * 0.32, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      ctx.beginPath(); ctx.ellipse(q.x - r * 0.35, q.y - r * 0.2, r * 0.16, r * 0.45, 0.3, 0, TAU); ctx.fill();
    } else {
      // 糖杖：白色粗钩 + 红色斜纹
      const w = r * 0.42;
      ctx.lineCap = 'round';
      ctx.lineWidth = w * 2;
      ctx.strokeStyle = '#fff8f0';
      ctx.beginPath(); ctx.moveTo(q.x + r * 0.45, q.y + r * 1.2); ctx.lineTo(q.x + r * 0.45, q.y - r * 0.5);
      ctx.arc(q.x - r * 0.1, q.y - r * 0.5, r * 0.55, 0, Math.PI, true); ctx.stroke();
      ctx.lineWidth = w * 0.9;
      ctx.strokeStyle = rgb(D.c);
      ctx.setLineDash([w * 1.1, w * 1.3]);
      ctx.beginPath(); ctx.moveTo(q.x + r * 0.45, q.y + r * 1.2); ctx.lineTo(q.x + r * 0.45, q.y - r * 0.5);
      ctx.arc(q.x - r * 0.1, q.y - r * 0.5, r * 0.55, 0, Math.PI, true); ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = 'butt';
    }
  }

  /* 许愿灯：从树顶放飞的三盏暖色小灯 */
  function drawLanterns(ctx, star) {
    if (!star) return;
    for (let i = 0; i < lanterns.length; i++) {
      const L = lanterns[i];
      if (L.age < 0) continue;
      const k = L.k - 1;
      const x = star.x + k * 34 + Math.sin(L.age * 1.3 + L.ph) * 14;
      const y = star.y - L.age * (58 + Math.abs(k) * 10) + Math.cos(L.age * 1.1 + L.ph) * 5;
      const a = Math.min(1, L.age / 0.4) * clamp((4.2 - L.age) / 0.9, 0, 1);
      if (a <= 0) continue;
      const s = 1 - Math.abs(k) * 0.12;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, 30 * s);
      g.addColorStop(0, 'rgba(255,196,110,.45)'); g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 30 * s, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffcf8a';
      if (ctx.roundRect) {
        ctx.beginPath(); ctx.roundRect(x - 8 * s, y - 10 * s, 16 * s, 20 * s, 5 * s); ctx.fill();
      } else {
        ctx.fillRect(x - 8 * s, y - 10 * s, 16 * s, 20 * s);
      }
      ctx.fillStyle = 'rgba(255,120,60,.9)';
      ctx.fillRect(x - 5 * s, y + 8 * s, 10 * s, 2.5 * s);
      ctx.restore();
    }
  }

  /* 礼物盒丝带：顶面画十字带，侧面画竖带 */
  function drawGiftRibbon(ctx, top, sp, rib) {
    if (sp.length !== 4) return;
    const a = sp[0], b = sp[1], c = sp[2], d = sp[3];
    function mid(p, q) { return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; }
    const lw = Math.max(1, 0.2 * Math.min(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - b.x, c.y - b.y)));
    ctx.save();
    ctx.strokeStyle = rib;
    ctx.lineCap = 'butt';
    ctx.lineWidth = lw;
    ctx.beginPath();
    let p = mid(a, b), q = mid(c, d);
    ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    if (top) { p = mid(b, c); q = mid(a, d); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); }
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- 绘制入口 ---------- */
  api.draw = function (ctx, W, Hh, mode) {
    S.W = W; S.H = Hh;
    if (mode) S.mode = mode;
    mode = S.mode;
    const isAR = mode === 'ar';
    const th = THEMES[S.themeName];
    const t = S.time;
    const fovY = 50 * RAD;

    /* ---------- 相机 ---------- */
    const A = isAR ? S.anchor : { x: 0, y: 0, z: 0, rotY: 0, scale: 1 };
    const bs = isAR ? S.baseScale : 1;
    const inset = S.inset || NO_INSET;
    const fit = fitCamera(W, Hh, fovY, bs, inset.top || 0, inset.bottom || 0);
    const d = fit.d / clamp(S.orbit.zoom, 0.6, 2.0);
    const yaw = S.orbit.yaw, elev = ELEV + S.orbit.pitch;
    const target = [0, 0.5 * bs, 0];
    const eye = [Math.sin(yaw) * Math.cos(elev) * d, target[1] + Math.sin(elev) * d, Math.cos(yaw) * Math.cos(elev) * d];
    const cam = makeCam(eye, target, fovY, W, Hh, fit.offY);
    S.cam = cam;
    S.dist = d;              // 相机到树心的距离（页面换算拖动像素用）

    /* ---------- 背景（仅舞台模式；静态部分走缓存层，俯仰时整层平移） ---------- */
    if (!isAR) {
      const horizon = Hh / 2 + fit.offY - fit.focal * Math.tan(elev);
      const dy = fit.focal * (Math.tan(ELEV) - Math.tan(elev));
      let drew = false;
      if (api._layerFactory) {
        const key = S.themeName + '|' + W + 'x' + Hh + '|' + Math.round(fit.offY);
        if (key !== layerKey || !layer) {
          layer = null; layerKey = '';
          try {
            layer = api._layerFactory(W, Hh + LAYER_PAD * 2);
            if (layer && layer.ctx) {
              const k = layer.dpr || 1;
              layer.ctx.setTransform(k, 0, 0, k, 0, 0);
              drawStatic(layer.ctx, W, Hh, th, horizon + LAYER_PAD);
              layerKey = key;
            } else layer = null;
          } catch (e) { layer = null; }
        }
        if (layer && layer.ctx) {
          ctx.drawImage(layer.canvas, 0, -LAYER_PAD + dy, W, Hh + LAYER_PAD * 2);
          if (dy > 0.5) { ctx.fillStyle = th.sky[0]; ctx.fillRect(0, 0, W, Math.min(dy, LAYER_PAD)); }
          drew = true;
        }
      }
      if (!drew) drawStatic(ctx, W, Hh, th, horizon);
      // 星星（每帧闪烁，不进缓存；只画在地平线以上）
      ctx.fillStyle = '#ffffff';
      const nStars = S.quality === 'low' ? 55 : bgStars.length;
      for (let i = 0; i < nStars; i++) {
        const s = bgStars[i];
        const sy = s.y * Hh;
        if (sy > horizon - 3) continue;
        ctx.globalAlpha = s.a * (0.72 + 0.28 * Math.sin(t * 1.6 + s.ph));
        ctx.beginPath(); ctx.arc(s.x * W, sy, s.r, 0, TAU); ctx.fill();
      }
      // 十字星芒
      ctx.lineWidth = 1;
      const flareRgb = hexToRgbStr(th.star);
      for (let i = 0; i < flares.length; i++) {
        const fl = flares[i];
        const fx = fl.x * W, fy = fl.y * Hh;
        if (fy > horizon - 6) continue;
        ctx.globalAlpha = fl.a * (0.7 + 0.3 * Math.sin(t * 1.2 + fl.ph));
        ctx.strokeStyle = 'rgba(' + flareRgb + ',0.9)';
        ctx.beginPath(); ctx.moveTo(fx - fl.len, fy); ctx.lineTo(fx + fl.len, fy); ctx.moveTo(fx, fy - fl.len); ctx.lineTo(fx, fy + fl.len); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.arc(fx, fy, 1.5, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.clearRect(0, 0, W, Hh);
    }

    /* ---------- 锚点变换 ---------- */
    const pop = S.pop < 1 ? 0.55 + 0.45 * easeOutBack(S.pop) : 1;
    const sc = A.scale * pop;
    const treeRot = (isAR ? 0 : S.rotY) + (isAR ? A.rotY : 0);
    const cT = Math.cos(treeRot), sT = Math.sin(treeRot);
    decorRot = treeRot;
    const wobK = S.wob * 0.06;

    /* ---------- 地面 ---------- */
    drawGround(ctx, cam, th, A, sc, isAR);

    /* ---------- 收集树体图元并深度排序 ---------- */
    const items = [];
    const giftTops = [];
    const decorHits = [];
    const lightDir = norm([0.45, 0.8, 0.55]);
    const baseP = cam.proj(A.x, A.y, A.z) || { y: Hh };

    function tw(p) {
      const x = p[0] * sc, y = p[1] * sc, z = p[2] * sc;
      return [A.x + x * cT + z * sT, A.y + y, A.z - x * sT + z * cT];
    }
    function twDir(n) {
      return [n[0] * cT + n[2] * sT, n[1], -n[0] * sT + n[2] * cT];
    }
    // 摆动：离地越高左右摆得越多
    function shear(q) { q.x += wobK * (baseP.y - q.y); return q; }

    for (let i = 0; i < geo.world.length; i++) {
      const f = geo.world[i];
      const isGift = f.kind === 'gift';
      const hop = isGift ? giftHop[f.gidx] : 9;
      const hopY = hop < 0.5 ? Math.sin(hop / 0.5 * Math.PI) * 0.07 * (1 - hop / 0.6) : 0;
      const wp = [];
      let wx = 0, wy = 0, wz = 0;
      for (let k = 0; k < f.pts.length; k++) {
        const src = f.pts[k];
        const w = isGift ? tw([src[0], src[1] + hopY, src[2]]) : tw(src);
        wp.push(w); wx += w[0]; wy += w[1]; wz += w[2];
      }
      wx /= wp.length; wy /= wp.length; wz /= wp.length;
      const n3 = twDir(f.n);
      // 背面剔除：法线与视线方向
      if (n3[0] * (cam.eye[0] - wx) + n3[1] * (cam.eye[1] - wy) + n3[2] * (cam.eye[2] - wz) <= 0) continue;
      const sp = [];
      let ok = true, zsum = 0, minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (let k = 0; k < wp.length; k++) {
        const q = cam.proj(wp[k][0], wp[k][1], wp[k][2]);
        if (!q) { ok = false; break; }
        shear(q);
        sp.push(q); zsum += q.z;
        if (q.x < minX) minX = q.x; if (q.x > maxX) maxX = q.x;
        if (q.y < minY) minY = q.y; if (q.y > maxY) maxY = q.y;
      }
      if (!ok) continue;
      const nl = Math.max(0, n3[0] * lightDir[0] + n3[1] * lightDir[1] + n3[2] * lightDir[2]);
      const shade = clamp(0.46 + 0.72 * nl, 0.3, 1.25) * f.shade;
      items.push({ kind: f.kind, f: f, sp: sp, z: zsum / sp.length, shade: shade });
      if (isGift && f.top) giftTops.push({ idx: f.gidx, x: (minX + maxX) / 2, hw: (maxX - minX) / 2 + 4, y0: minY, y1: maxY + f.gh * sc * sp[0].s });
    }
    // 彩球
    for (let i = 0; i < geo.ornaments.length; i++) {
      const o = geo.ornaments[i];
      const w = tw(o.p);
      const q = cam.proj(w[0], w[1], w[2]);
      if (!q) continue;
      shear(q);
      items.push({ kind: 'orn', q: q, rad: Math.max(1.6, o.size * sc * q.s), col: th.ornaments[o.col], z: q.z - 0.02 });
    }
    // 灯串
    for (let i = 0; i < geo.leds.length; i++) {
      const w = tw(geo.leds[i]);
      const q = cam.proj(w[0], w[1], w[2]);
      if (!q) continue;
      shear(q);
      items.push({ kind: 'led', q: q, rad: Math.max(1.1, 0.012 * sc * q.s), z: q.z - 0.012, tw: 0.6 + 0.4 * Math.sin(t * 2.6 + i * 1.7) });
    }
    // 自己挂的装饰（挂在朝向相机的一侧，永远排在树面前）
    for (let i = 0; i < decor.length; i++) {
      const dd = decor[i];
      const w = tw(dd.p);
      const q = cam.proj(w[0], w[1], w[2]);
      if (!q) continue;
      shear(q);
      items.push({ kind: 'decor', q: q, rad: Math.max(2.4, dd.size * sc * q.s), z: q.z - 0.03, type: dd.type });
      decorHits.push({ idx: i, q: q, rad: dd.size * sc * q.s });
    }
    // 远 → 近
    items.sort(function (a, b) { return b.z - a.z; });

    const leaf = th.leaf;
    const ledRgb = th.led;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'leaf' || it.kind === 'trunk' || it.kind === 'gift') {
        const f = it.f, sp = it.sp, sh = it.shade;
        let col;
        if (it.kind === 'leaf') col = [leaf[0] * sh, leaf[1] * sh + 10 * sh, leaf[2] * sh];
        else if (it.kind === 'trunk') col = [112 * sh, 78 * sh, 50 * sh];
        else col = [th.gifts[f.rib][0] * sh, th.gifts[f.rib][1] * sh, th.gifts[f.rib][2] * sh];
        ctx.beginPath();
        ctx.moveTo(sp[0].x, sp[0].y);
        for (let k = 1; k < sp.length; k++) ctx.lineTo(sp[k].x, sp[k].y);
        ctx.closePath();
        ctx.fillStyle = rgb(col);
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        if (it.kind === 'gift') drawGiftRibbon(ctx, f.top, sp, th.ribbon[f.rib]);
      } else if (it.kind === 'orn') {
        const q = it.q, r = it.rad, c = it.col;
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU);
        if (S.quality === 'low') {
          ctx.fillStyle = rgb(c);
        } else {
          // 高光偏左上、下缘压暗，做出釉面彩球的体积感
          const og = ctx.createRadialGradient(q.x - r * 0.35, q.y - r * 0.38, r * 0.08, q.x, q.y, r);
          og.addColorStop(0, rgb(c, 1.35)); og.addColorStop(0.5, rgb(c)); og.addColorStop(1, rgb(c, 0.55));
          ctx.fillStyle = og;
        }
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath(); ctx.arc(q.x - r * 0.32, q.y - r * 0.34, Math.max(0.6, r * 0.26), 0, TAU); ctx.fill();
      } else if (it.kind === 'led') {
        const q = it.q, a = 0.55 + 0.45 * it.tw;
        if (S.quality === 'low') {
          ctx.fillStyle = 'rgba(' + ledRgb + ',' + (a * 0.25).toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(q.x, q.y, it.rad * 2.6, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,244,220,' + a.toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(q.x, q.y, it.rad, 0, TAU); ctx.fill();
        } else {
          const rr = it.rad * 4;
          const lg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, rr);
          lg.addColorStop(0, 'rgba(255,246,224,' + (0.9 * a).toFixed(2) + ')');
          lg.addColorStop(0.25, 'rgba(' + ledRgb + ',' + (0.5 * a).toFixed(2) + ')');
          lg.addColorStop(1, 'rgba(' + ledRgb + ',0)');
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
      } else if (it.kind === 'decor') {
        drawDecor(ctx, it);
      }
    }

    /* ---------- 顶部星星（最后画，永远在最前） ---------- */
    const starW = tw([0, 1.035, 0]);
    let starQ = cam.proj(starW[0], starW[1], starW[2]);
    if (starQ) { shear(starQ); drawStar(ctx, starQ, th, 0.058 * sc * starQ.s, t); }

    /* ---------- 许愿灯 ---------- */
    drawLanterns(ctx, starQ);

    /* ---------- 落雪 ---------- */
    if (S.snowOn) {
      ctx.fillStyle = th.snow;
      for (let i = 0; i < snow.length; i++) {
        const s = snow[i];
        ctx.globalAlpha = s.a;
        ctx.beginPath(); ctx.arc(s.x * W, s.y * Hh, s.r, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /* ---------- 记录本帧命中信息 ---------- */
    S.hits = {
      cam: cam, sc: sc, ay: A.y, az: A.z,
      star: starQ ? { x: starQ.x, y: starQ.y, r: 0.058 * sc * starQ.s } : { x: -999, y: -999, r: 1 },
      decor: decorHits,
      gifts: giftTops
    };
  };

  return api;
}

module.exports = { THEMES: THEMES, THEME_KEYS: THEME_KEYS, DECOR: DECOR, DECOR_KEYS: DECOR_KEYS, create: create, _fitCamera: fitCamera };
