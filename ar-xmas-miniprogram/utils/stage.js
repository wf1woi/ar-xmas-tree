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
  cane: { label: '糖杖', kind: 'cane', c: [214, 48, 52] },
  bow: { label: '蝴蝶结', kind: 'bow', c: [214, 42, 52], hi: [255, 160, 160] },
  icicle: { label: '冰凌', kind: 'icicle', c: [206, 236, 255], hi: [255, 255, 255] },
  snowflake: { label: '雪花', kind: 'snowflake', c: [236, 250, 255] }
};
const DECOR_KEYS = ['ballRed', 'ballGold', 'ballIce', 'star', 'bell', 'cane', 'bow', 'icicle', 'snowflake'];

/* 场景小景：代码画的矢量小物，摆在树周围的雪地上（不随树转）。
 * ang：绕树的角度（0=右，π/2=正前）；d：离树心 = d × 光环半径；w：占位宽度（画影子用） */
const PROPS = {
  lantern: { label: '雪地灯', ang: 2.05, d: 0.86, w: 0.09 },
  lamp: { label: '路灯', ang: 5.75, d: 1.12, w: 0.06 },
  sled: { label: '雪橇', ang: 1.75, d: 1.30, w: 0.26 },
  house: { label: '姜饼屋', ang: 3.50, d: 1.35, w: 0.36 },
  penguins: { label: '企鹅一家', ang: 0.42, d: 1.18, w: 0.3 },
  fence: { label: '木栅栏', ang: 4.27, d: 1.35, w: 0.46 }
};
/* 竖屏默认摆位（手机竖屏用）：小景贴着树干两侧摆。绕圈摆只在宽屏下好看：竖屏里树后面的会被树挡住、两侧的会被屏幕裁掉。
 * u：落点离画面中心多远（单位是光环在画面上的半径，负数在左）；v：落点在光环前沿之下多远（同上，负数在光环后面）；
 * k：大小（离镜头近会按透视放大，用它收回一些）；
 * side：这个摆位要画面半边留出几个光环半径（取景据此退远一点，树让出两侧）。
 * 用户拖过的以拖动为准（S.propDrag），这里的只管没拖过的 */
const PORTRAIT_PROPS = {
  house:    { u: -0.95, v: 0.3, k: 0.8, side: 1.45 },   // 左侧：屋子在前，栅栏在屋后
  fence:    { u: -0.98, v: -0.75, k: 0.6, side: 1.4 },
  lantern:  { u: -0.5, v: 0.5, k: 0.9, side: 0.9 },      // 雪地灯挨着屋门口
  penguins: { u: 0.62, v: 0.25, k: 1.0, side: 1.15 },    // 右侧：企鹅站边上，雪橇在前面，路灯在后面
  sled:     { u: 0.9, v: 0.62, k: 0.72, side: 1.2 },
  lamp:     { u: 1.22, v: -0.6, k: 1.0, side: 1.35 }
};
/* 拖动小景时的感应范围 [半宽, 高]，单位和画法里的 u 一样；小东西给得比画的大一圈，手指好按 */
const PROP_BOX = { lantern: [0.07, 0.17], lamp: [0.07, 0.52], sled: [0.15, 0.12], house: [0.19, 0.32], penguins: [0.15, 0.19], fence: [0.24, 0.1] };
const PROP_KEYS = ['lantern', 'lamp', 'sled', 'house', 'penguins', 'fence'];
const DEFAULT_PROPS = ['lantern'];
const DECOR_MAX = 40;

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const ELEV = 0.13;              // 相机俯角
const NO_INSET = { top: 0, bottom: 0 };
const LAYER_PAD = 56;           // 静态背景层上下多画一段，俯仰时整层平移不露边
const PAN_K = 0.55;            // 树线的视差：星星在无穷远跟镜头 1 倍转，树线当成中景只转 0.55 倍
const STAR_SECTORS = 24;       // 星空按方位角分桶，每帧只算视野里的几桶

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
    eye: eye, focal: focal, yaw: Math.atan2(eye[0] - target[0], eye[2] - target[2]), cx: cx, cy: cy,
    proj: function (x, y, z) {
      const vx = x - eye[0], vy = y - eye[1], vz = z - eye[2];
      const xc = vx * r[0] + vy * r[1] + vz * r[2];
      const yc = vx * u[0] + vy * u[1] + vz * u[2];
      const zc = vx * f[0] + vy * f[1] + vz * f[2];
      if (zc < 0.08) return null;
      const s = focal / zc;
      return { x: cx + xc * s, y: cy - yc * s, z: zc, s: s };
    },
    proj3: function (p) { return this.proj(p[0], p[1], p[2]); },
    // 画面上的一个点落在雪地的什么地方：从相机过这个点发一条线，和地面（y = 0）的交点。
    // 线是平的、朝上的，或者交点在相机身后，都返回 null
    ground: function (xPx, yPx) {
      const dx = (xPx - cx) / focal, dy = -(yPx - cy) / focal;
      const gx = dx * r[0] + dy * u[0] + f[0], gy = dx * r[1] + dy * u[1] + f[1], gz = dx * r[2] + dy * u[2] + f[2];
      if (gy >= -1e-6) return null;
      const t = -eye[1] / gy;
      return t > 0 ? { x: eye[0] + gx * t, z: eye[2] + gz * t } : null;
    }
  };
}

/* 取景：把树顶和光环外沿投影到画面上，按实际投影收放距离并上下居中，保证整棵树落在 [top, H - bottom] 之间 */
function fitCamera(W, Hh, fovY, bs, top, bottom, extraR) {
  const tan = Math.tan(fovY / 2);
  const contentH = 1.04 * bs, R = RING_R * bs + (extraR || 0);   // extraR：树外围摆了小景时把取景放大一圈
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
    props: DEFAULT_PROPS.slice(),  // 树周围摆了哪些小景（PROPS 的键）
    propDrag: {},           // 用户拖过的小景位置 { key: { x, z（单位：光环半径）, k } }，没拖的用默认摆位
    propPos: null,          // 这一帧每个小景的落点（地面坐标）
    propPosKey: '',         // 上次算落点时的条件，变了才重算
    propRects: [],          // 上一帧小景在画面上的感应框
    propGrab: null,         // 拖动时手指和小景落点的偏移（按住哪儿就从哪儿挪，不跳到指尖下）
    hits: null,             // 上一帧的命中信息
    cam: null
  };
  const decor = [];         // 自己挂的装饰（树的本地坐标）：{ type, p:[x,y,z], size }
  const lanterns = [];      // 许愿灯
  const giftHop = [9, 9, 9];// 每个礼物「蹦一下」的计时
  let layer = null, layerKey = '';   // 静态背景缓存
  let decorRot = 0;                  // 上一帧的树身朝向（装饰跟着树转）

  /* 背景沿方位角铺满一整圈，镜头转到哪都有景。方位角：默认镜头的正前方为 0，向右为正。
   * 星星 / 星芒 / 月牙在无穷远，跟镜头 1 倍转；树线当中景，只转 PAN_K 倍。
   * 方向都预先算成单位向量存着，每帧只做乘加，不碰三角函数 */
  const skyStars = [];
  (function () {
    const g = makeRnd(777);
    for (let i = 0; i < STAR_SECTORS; i++) skyStars.push([]);
    // 默认视野一次能看到 50 颗左右；整圈约 15 个视野宽，所以总数要多放十几倍
    for (let i = 0; i < 3200; i++) {
      const az = g(), e = 0.02 + Math.pow(g(), 0.8) * 0.56, a = az * TAU;
      skyStars[Math.min(STAR_SECTORS - 1, Math.floor(az * STAR_SECTORS))].push({ dx: Math.sin(a), dz: -Math.cos(a), ce: Math.cos(e), se: Math.sin(e), r: 0.5 + g() * 1.2, a: 0.25 + g() * 0.6, ph: g() * TAU });
    }
  })();
  // 每帧把落到屏幕上的星星按亮度档收进这几组定长数组，同档一次画完（不逐帧新建数组）
  const STAR_CAP = 400, STAR_BUCKETS = 5;
  const starBuckets = { x: [], y: [], r: [], n: [0, 0, 0, 0, 0] };
  for (let i = 0; i < STAR_BUCKETS; i++) { starBuckets.x.push(new Float32Array(STAR_CAP)); starBuckets.y.push(new Float32Array(STAR_CAP)); starBuckets.r.push(new Float32Array(STAR_CAP)); }
  const flares = [];
  (function () {
    const g = makeRnd(778);
    for (let i = 0; i < 72; i++) {
      const az = g(), e = 0.06 + g() * 0.3, a = az * TAU;
      flares.push({ dx: Math.sin(a), dz: -Math.cos(a), ce: Math.cos(e), se: Math.sin(e), len: 7 + g() * 9, a: 0.3 + g() * 0.35, ph: g() * TAU });
    }
  })();
  let moonDir = null;       // 月牙的方向：第一次画时按「默认镜头里位于右上」反推
  // 树线：两排小三角，按中景的尺度沿整圈排。间距用的是屏幕像素，取景变了要重排
  let trees = [], treesFocal = 0;
  function buildTreeLine(focal) {
    if (treesFocal === focal) return;
    treesFocal = focal;
    trees = [];
    const g = makeRnd(779), circ = TAU * focal * PAN_K;     // 整圈摊开有多少像素
    for (let row = 0; row < 2; row++) {
      let x = row ? 0 : 4, gap0 = row ? 9 : 6, gap1 = row ? 16 : 10;
      while (x < circ) {
        const a = x / circ * TAU;
        trees.push({ dx: Math.sin(a), dz: Math.cos(a), h: row ? 10 + g() * 12 : 6 + g() * 6, w: row ? 5 + g() * 5 : 4 + g() * 3, row: row });
        x += gap0 + g() * (gap1 - gap0);
      }
    }
  }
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

  /* ---------- 场景小景（可多选） ---------- */
  api.setProps = function (list) {
    S.props = [];
    (Array.isArray(list) ? list : []).forEach(function (k) { if (PROPS[k] && S.props.indexOf(k) < 0) S.props.push(k); });
  };
  api.getProps = function () { return S.props.slice(); };
  /* 拖动摆放：propAt 看手指是不是按在小景上；dragProp 把它挪到手指指着的雪地上。
   * 位置记在 S.propDrag（光环半径为单位），页面存起来、下次用 setPropDrag 传回来；resetPropDrag 清掉、回到默认摆位 */
  api.setPropDrag = function (obj) {
    S.propDrag = {};
    if (!obj || typeof obj !== 'object') return;
    Object.keys(obj).forEach(function (k) {
      const v = obj[k];
      if (PROPS[k] && v && isFinite(v.x) && isFinite(v.z)) S.propDrag[k] = { x: v.x, z: v.z, k: isFinite(v.k) && v.k > 0 ? v.k : 1, r: isFinite(v.r) ? v.r : 0 };
    });
  };
  api.propDragged = function () {
    const out = {};
    Object.keys(S.propDrag).forEach(function (k) { const v = S.propDrag[k]; out[k] = { x: Math.round(v.x * 1000) / 1000, z: Math.round(v.z * 1000) / 1000, k: v.k || 1, r: Math.round((v.r || 0) * 1000) / 1000 }; });
    return out;
  };
  api.resetPropDrag = function () { const n = Object.keys(S.propDrag).length; S.propDrag = {}; return n; };
  api.propAt = function (x, y) {
    let best = null;
    const rs = S.propRects || [];
    for (let i = 0; i < rs.length; i++) {
      const a = rs[i];      // 几个叠在一起时取最靠前的那个
      if (Math.abs(x - a.x) <= a.hw + 8 && y >= a.y - a.h - 8 && y <= a.y + 10 && (!best || a.z > best.z)) best = a;
    }
    return best ? best.key : null;
  };
  // 按在小景上时先记下它的落点和手指在画面上的偏移：拖动时保持这个偏移，小景跟手走、不跳到指尖下。
  // （偏移按画面算而不是按雪地算：镜头压得低，画面上差几十像素在雪地上就是很远的纵深）
  api.grabProp = function (key, x, y) {
    const cur = S.propPos && S.propPos[key], q = cur && S.cam ? S.cam.proj(cur.x, 0, cur.z) : null;
    S.propGrab = q ? { dx: q.x - x, dy: q.y - y } : { dx: 0, dy: 0 };
  };
  // 把小景挪到手指指着的雪地上。拖不进光环里（会被树挡住），也拖不出雪地
  api.dragProp = function (key, x, y) {
    const off = S.propGrab || { dx: 0, dy: 0 };
    const g = PROPS[key] && S.cam ? S.cam.ground(x + off.dx, y + off.dy) : null;
    if (!g) return false;
    let px = g.x, pz = g.z;
    const rr = Math.hypot(px, pz), lo = RING_R * 1.05, hi = RING_R * 4.2;
    if (rr < lo || rr > hi) { const kk = clamp(rr, lo, hi) / (rr || 1); px *= kk; pz *= kk; }
    const cur = S.propPos && S.propPos[key];
    const k = cur ? (cur.k || 1) : 1;
    const r0 = S.propDrag[key] ? (S.propDrag[key].r || 0) : 0;
    S.propDrag[key] = { x: px / RING_R, z: pz / RING_R, k: k, r: r0 };
    if (cur) { cur.x = px; cur.z = pz; }
    return true;
  };
  // 小景是代码画的「纸片」，没有真正的 3D 旋转，用左右镜像模拟转向（跟圣诞帽翻转一个意思）。
  // r < 0 视为翻转；传进来的增量累计，转过一定角度就换向。
  api.rotateProp = function (key, dRot) {
    if (!PROPS[key]) return false;
    if (!S.propDrag[key]) {
      const cur = S.propPos && S.propPos[key];
      if (cur) S.propDrag[key] = { x: cur.x / RING_R, z: cur.z / RING_R, k: cur.k || 1, r: 0 };
      else S.propDrag[key] = { x: 0, z: 0, k: 1, r: 0 };
    }
    S.propDrag[key].r = (S.propDrag[key].r || 0) + dRot;
    // 小景落点里同步翻转标记，drawProp 按它镜像
    const cur = S.propPos && S.propPos[key];
    if (cur) cur.flip = S.propDrag[key].r < 0;
    return true;
  };
  api.setQuality = function (q) {
    S.quality = q === 'low' ? 'low' : 'high';
    initSnow(S.quality === 'low' ? 30 : 60);
  };
  /* 静态背景缓存层（可选）：页面传入工厂 (w, h) => { canvas, ctx, dpr }，例如 wx.createOffscreenCanvas */
  api.setLayerFactory = function (fn) { api._layerFactory = fn; layer = null; layerKey = ''; treeTile = null; treeTileKey = ''; };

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
    // 月牙、树线、星星都随镜头转，不进这一层（见 drawSky）
    // 雪地：远处亮着月光，近处渐暗
    const gd = c.createLinearGradient(0, horizonY, 0, H2);
    gd.addColorStop(0, 'rgb(' + th.haze + ')');
    gd.addColorStop(0.07, rgb(th.ground));
    gd.addColorStop(0.5, rgb(th.ground, 0.86));
    gd.addColorStop(1, rgb(th.groundDark));
    c.fillStyle = gd; c.fillRect(0, horizonY, W, H2 - horizonY);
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
    } else if (D.kind === 'bow') {
      // 蝴蝶结：两个圈 + 中间的结 + 两条飘带
      ctx.fillStyle = rgb(D.c);
      ctx.beginPath(); ctx.moveTo(q.x - r * 0.1, q.y + r * 0.2); ctx.lineTo(q.x - r * 0.62, q.y + r * 1.25); ctx.lineTo(q.x - r * 0.2, q.y + r * 1.1); ctx.lineTo(q.x + r * 0.05, q.y + r * 0.45); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(q.x + r * 0.1, q.y + r * 0.2); ctx.lineTo(q.x + r * 0.62, q.y + r * 1.25); ctx.lineTo(q.x + r * 0.2, q.y + r * 1.1); ctx.lineTo(q.x - r * 0.05, q.y + r * 0.45); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(q.x - r * 0.78, q.y - r * 0.12, r * 0.82, r * 0.55, -0.35, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(q.x + r * 0.78, q.y - r * 0.12, r * 0.82, r * 0.55, 0.35, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(D.hi, 0.9);
      ctx.beginPath(); ctx.ellipse(q.x - r * 0.95, q.y - r * 0.3, r * 0.24, r * 0.14, -0.35, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(q.x + r * 0.95, q.y - r * 0.3, r * 0.24, r * 0.14, 0.35, 0, TAU); ctx.fill();
      ctx.fillStyle = rgb(D.c, 0.8);
      ctx.beginPath(); ctx.ellipse(q.x, q.y, r * 0.34, r * 0.3, 0, 0, TAU); ctx.fill();
    } else if (D.kind === 'icicle') {
      // 冰凌：挂着的一根冰锥，上粗下尖
      const g = ctx.createLinearGradient(q.x - r * 0.4, 0, q.x + r * 0.4, 0);
      g.addColorStop(0, rgb(D.hi)); g.addColorStop(0.5, rgb(D.c)); g.addColorStop(1, 'rgb(140,196,232)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(q.x - r * 0.38, q.y - r * 0.7); ctx.quadraticCurveTo(q.x - r * 0.42, q.y + r * 0.2, q.x, q.y + r * 1.7); ctx.quadraticCurveTo(q.x + r * 0.42, q.y + r * 0.2, q.x + r * 0.38, q.y - r * 0.7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillRect(q.x - r * 0.2, q.y - r * 0.5, r * 0.1, r * 0.9);
      ctx.fillStyle = rgb(D.c);
      ctx.beginPath(); ctx.arc(q.x, q.y - r * 0.75, r * 0.3, 0, TAU); ctx.fill();
    } else if (D.kind === 'snowflake') {
      // 雪花：三根主轴 + 六片小杈
      ctx.strokeStyle = rgb(D.c); ctx.lineWidth = Math.max(1, r * 0.16); ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI / 3 + Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(q.x - Math.cos(a) * r * 1.15, q.y - Math.sin(a) * r * 1.15); ctx.lineTo(q.x + Math.cos(a) * r * 1.15, q.y + Math.sin(a) * r * 1.15); ctx.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + Math.PI / 2, bx = q.x + Math.cos(a) * r * 0.72, by = q.y + Math.sin(a) * r * 0.72;
        ctx.beginPath();
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 2.5) * r * 0.36, by + Math.sin(a + 2.5) * r * 0.36);
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 2.5) * r * 0.36, by + Math.sin(a - 2.5) * r * 0.36);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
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

  /* 暖光斑：叠加发亮的一团。低配不画 */
  function light(c, x, y, r, col, a) {
    if (S.quality === 'low') return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.restore();
  }

  /* 场景小景的画法：落点在雪地上，原点就是落点，向上为负。u = 树高在画面上的像素数 */
  const PROP_DRAW = {
    // 雪地灯：黑铁框里一团暖光
    lantern: function (c, u) {
      const w = u * 0.075, h = u * 0.11, y0 = -u * 0.012;
      light(c, 0, y0 - h * 0.5, u * 0.2, '255,196,110', 0.5);
      const g = c.createRadialGradient(0, y0 - h * 0.5, 0, 0, y0 - h * 0.5, w * 0.6);
      g.addColorStop(0, '#fff1c8'); g.addColorStop(0.6, '#ffc066'); g.addColorStop(1, '#e08a3a');
      c.fillStyle = g;
      c.fillRect(-w * 0.55, y0 - h * 0.88, w * 1.1, h * 0.76);                // 灯罩
      c.strokeStyle = '#1c2622'; c.lineWidth = Math.max(1, u * 0.006);
      c.strokeRect(-w * 0.55, y0 - h * 0.88, w * 1.1, h * 0.76);
      c.beginPath(); c.moveTo(0, y0 - h * 0.88); c.lineTo(0, y0 - h * 0.12); c.stroke();
      c.fillStyle = '#1c2622';
      c.fillRect(-w * 0.7, y0 - h * 0.1, w * 1.4, h * 0.1);                   // 底座
      c.beginPath(); c.moveTo(-w * 0.75, y0 - h * 0.88); c.lineTo(0, y0 - h * 1.0); c.lineTo(w * 0.75, y0 - h * 0.88); c.closePath(); c.fill();   // 顶盖
      c.fillRect(-w * 0.1, y0 - h * 1.14, w * 0.2, h * 0.16);                 // 提环
    },
    // 路灯：一根铁柱顶着一盏亮着的灯头
    lamp: function (c, u) {
      const H = u * 0.5;
      c.fillStyle = '#1c2622';
      c.fillRect(-u * 0.022, -u * 0.012, u * 0.044, u * 0.012);                // 底座
      c.fillRect(-u * 0.009, -H * 0.86, u * 0.018, H * 0.86);                  // 灯柱
      light(c, 0, -H * 0.87, u * 0.2, '255,196,110', 0.5);
      c.fillStyle = '#ffe6b0';
      c.fillRect(-u * 0.02, -H * 0.92, u * 0.04, u * 0.05);                    // 灯罩
      c.strokeStyle = '#1c2622'; c.lineWidth = Math.max(1, u * 0.005);
      c.strokeRect(-u * 0.02, -H * 0.92, u * 0.04, u * 0.05);
      c.fillStyle = '#1c2622';
      c.beginPath(); c.moveTo(-u * 0.036, -H * 0.92); c.lineTo(0, -H); c.lineTo(u * 0.036, -H * 0.92); c.closePath(); c.fill();   // 灯帽
    },
    // 雪橇：红漆木橇，前端翘起一个卷
    sled: function (c, u) {
      const L = u * 0.24, H = u * 0.055;
      c.strokeStyle = '#8e1f22'; c.lineWidth = Math.max(1.5, u * 0.008); c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(-L * 0.5, 0); c.lineTo(L * 0.38, 0);
      c.arc(L * 0.38, -H * 0.42, H * 0.42, Math.PI / 2, Math.PI * 1.55); c.stroke();
      c.fillStyle = '#b52a2a';
      c.fillRect(-L * 0.3, -H * 0.6, L * 0.05, H * 0.6);                      // 两根支柱
      c.fillRect(L * 0.18, -H * 0.6, L * 0.05, H * 0.6);
      c.fillRect(-L * 0.5, -H * 0.9, L * 0.86, H * 0.34);                     // 底板
      c.fillRect(-L * 0.56, -H * 1.75, L * 0.05, H * 1.75);                    // 靠背
      c.fillStyle = '#d8453f';
      c.fillRect(-L * 0.5, -H * 0.9, L * 0.86, H * 0.1);                      // 亮边
      c.lineCap = 'butt';
    },
    // 姜饼屋：饼干墙、积雪屋顶、亮着的窗
    house: function (c, u) {
      const w = u * 0.3, h = u * 0.17;
      light(c, 0, -h * 0.5, u * 0.2, '255,190,110', 0.35);
      c.fillStyle = '#8a5628';
      c.fillRect(-w / 2, -h, w, h);                                            // 墙
      c.fillRect(w * 0.2, -h * 1.7, w * 0.12, h * 0.7);                        // 烟囱
      c.fillStyle = '#f4f7fb';
      c.beginPath(); c.moveTo(-w * 0.58, -h); c.lineTo(0, -h * 1.62); c.lineTo(w * 0.58, -h); c.closePath(); c.fill();   // 屋顶
      c.fillRect(w * 0.16, -h * 1.74, w * 0.2, h * 0.08);                      // 烟囱口的雪
      c.fillStyle = '#4a2a12';
      c.fillRect(-w * 0.1, -h * 0.62, w * 0.2, h * 0.62);                     // 门
      c.fillStyle = '#ffe2a0';
      c.fillRect(-w * 0.4, -h * 0.66, w * 0.14, h * 0.3);                     // 两扇窗
      c.fillRect(w * 0.26, -h * 0.66, w * 0.14, h * 0.3);
    },
    // 企鹅一家：三只，大的站中间
    penguins: function (c, u) {
      const P = u * 0.17, list = [[-0.42, 0.9], [0.44, 0.72], [0.02, 1.0]];
      for (let i = 0; i < list.length; i++) {
        const x = list[i][0] * P, h = P * list[i][1];
        c.fillStyle = '#10151c';
        c.beginPath(); c.ellipse(x, -h * 0.5, h * 0.4, h * 0.5, 0, 0, TAU); c.fill();
        c.fillStyle = '#f3f0e8';
        c.beginPath(); c.ellipse(x, -h * 0.36, h * 0.2, h * 0.26, 0, 0, TAU); c.fill();              // 肚皮：小一圈，头顶留出黑脑袋
        c.fillStyle = '#f08a2a';
        c.beginPath(); c.ellipse(x - h * 0.16, 0, h * 0.11, h * 0.035, 0, 0, TAU); c.ellipse(x + h * 0.16, 0, h * 0.11, h * 0.035, 0, 0, TAU); c.fill();   // 脚
        c.beginPath(); c.moveTo(x - h * 0.07, -h * 0.76); c.lineTo(x + h * 0.07, -h * 0.76); c.lineTo(x, -h * 0.63); c.closePath(); c.fill();   // 嘴
        c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(x - h * 0.1, -h * 0.84, Math.max(0.8, h * 0.055), 0, TAU); c.arc(x + h * 0.1, -h * 0.84, Math.max(0.8, h * 0.055), 0, TAU); c.fill();
        c.fillStyle = '#10151c';
        c.beginPath(); c.arc(x - h * 0.1, -h * 0.84, Math.max(0.6, h * 0.028), 0, TAU); c.arc(x + h * 0.1, -h * 0.84, Math.max(0.6, h * 0.028), 0, TAU); c.fill();
      }
    },
    // 木栅栏：五根柱子两道横栏，横栏上压着一线雪
    fence: function (c, u) {
      const w = u * 0.42, h = u * 0.075;
      c.fillStyle = '#6a4628';
      for (let i = 0; i < 5; i++) { const x = -w / 2 + w * i / 4, hh = h * (0.94 + (i % 2) * 0.1); c.fillRect(x - u * 0.008, -hh, u * 0.016, hh); }
      c.fillRect(-w / 2 - u * 0.01, -h * 0.8, w + u * 0.02, u * 0.012);
      c.fillRect(-w / 2 - u * 0.01, -h * 0.42, w + u * 0.02, u * 0.012);
      c.fillStyle = 'rgba(244,247,251,.9)';
      c.fillRect(-w / 2 - u * 0.01, -h * 0.8 - u * 0.005, w + u * 0.02, u * 0.004);
    }
  };
  function drawProp(ctx, it) {
    const q = it.q, u = it.s, p = PROPS[it.key];
    ctx.save();
    ctx.translate(q.x, q.y);
    if (it.flip) ctx.scale(-1, 1);   // 翻转：左右镜像，换朝向
    ctx.fillStyle = 'rgba(10,16,24,.28)';
    ctx.beginPath(); ctx.ellipse(0, 0, u * p.w * 0.55, u * 0.016, 0, 0, TAU); ctx.fill();   // 影子
    PROP_DRAW[it.key](ctx, u);
    ctx.restore();
  }
  // 宽屏：小景摆得比光环远时，取景半径跟着放大一点，画面就不会被小景顶出去（拖过的不管，拖到哪儿是用户自己的事）
  function propFrameExtra() {
    let d = 0;
    for (let i = 0; i < S.props.length; i++) { const key = S.props[i], p = PROPS[key]; if (p && !S.propDrag[key]) d = Math.max(d, p.d); }
    return d > 1.1 ? (d - 1) * RING_R * 0.6 : 0;
  }
  function isPortraitView(W, Hh) { return Hh > W * 1.15; }
  // 竖屏：按默认摆位里最靠外的那一个，让画面两侧留出位置（拖过的同样不管）
  function portraitExtra() {
    let side = 1;
    for (let i = 0; i < S.props.length; i++) { const s = PORTRAIT_PROPS[S.props[i]]; if (s && !S.propDrag[S.props[i]]) side = Math.max(side, s.side); }
    return (side - 1) * RING_R;
  }
  // 每个小景的落点（地面坐标）。拖过的用拖到的位置；没拖过的宽屏按绕圈的位置、竖屏按默认摆位。
  // 竖屏的摆位是按画面定的，所以拿「正面、不缩放」的取景（cam0）把它落到雪地上
  function layoutProps(cam0, portrait) {
    const out = {};
    const c0 = cam0.proj(0, 0, 0), front = cam0.proj(0, 0, RING_R);
    const r = c0 ? RING_R * c0.s : 0;        // 光环在画面上的半径
    for (let i = 0; i < S.props.length; i++) {
      const key = S.props[i], p = PROPS[key];
      if (!p) continue;
      const dg = S.propDrag[key];
      if (dg) { out[key] = { x: dg.x * RING_R, z: dg.z * RING_R, k: dg.k || 1, flip: (dg.r || 0) < 0 }; continue; }
      const s = portrait ? PORTRAIT_PROPS[key] : null;
      if (!s || !c0 || !front) { out[key] = { x: Math.cos(p.ang) * p.d * RING_R, z: Math.sin(p.ang) * p.d * RING_R, k: 1 }; continue; }
      const g = cam0.ground(cam0.cx + s.u * r, front.y + s.v * r);
      if (g) out[key] = { x: g.x, z: g.z, k: s.k || 1 };
    }
    return out;
  }

  /* 树线缓存：把一条树线画进一小条首尾能循环的离屏图，每帧只贴一两次。
   * 整圈摊开约 3 条这么长，转一圈图案重复 3 遍，随机排布看不出来。没有离屏画布就返回 null，退回逐棵画 */
  const TILE_W = 1024, TILE_H = 44;
  let treeTile = null, treeTileKey = '';
  function getTreeTile(focal, W, low) {
    const key = S.themeName + '|' + Math.round(focal) + '|' + Math.round(W) + '|' + (low ? 'l' : 'h');
    if (treeTile && treeTileKey === key) return treeTile;
    treeTile = null; treeTileKey = '';
    if (!api._layerFactory) return null;
    try {
      const t = api._layerFactory(TILE_W, TILE_H);
      if (!t || !t.ctx) return null;
      const k = t.dpr || 1, c = t.ctx, g = makeRnd(779), kk = Math.min(1.2, W / 390), th = THEMES[S.themeName];
      c.setTransform(k, 0, 0, k, 0, 0);
      c.clearRect(0, 0, TILE_W, TILE_H);
      for (let row = low ? 1 : 0; row < 2; row++) {
        const list = [];
        let x = row ? 0 : 4, gap0 = row ? 9 : 6, gap1 = row ? 16 : 10;
        while (x < TILE_W) {
          list.push([x, (row ? 10 + g() * 12 : 6 + g() * 6) * kk, (row ? 5 + g() * 5 : 4 + g() * 3) * kk]);
          x += gap0 + g() * (gap1 - gap0);
        }
        c.fillStyle = th.treeLine[row];
        c.beginPath();
        for (let i = 0; i < list.length; i++) {
          const tr = list[i];
          // 压到左右两边的树在另一头再画一遍，首尾才接得上
          for (let c2 = -1; c2 <= 1; c2++) {
            const xx = tr[0] + c2 * TILE_W;
            if (xx < -14 || xx > TILE_W + 14) continue;
            c.moveTo(xx, TILE_H - tr[1]); c.lineTo(xx - tr[2], TILE_H); c.lineTo(xx + tr[2], TILE_H);
          }
        }
        c.fill();
      }
      treeTile = t; treeTileKey = key;
    } catch (e) { treeTile = null; }
    return treeTile;
  }

  /* 随镜头转的远景：星星 / 十字星芒 / 月牙 / 树线。相机基向量和 makeCam 一致 */
  function drawSky(ctx, W, Hh, th, yaw, elev, horizon, offY, focal, t) {
    const ce = Math.cos(elev), se = Math.sin(elev), cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const fx = -syw * ce, fy = -se, fz = -cyw * ce;          // 视线前向
    const ux = -syw * se, uy = ce, uz = -cyw * se;          // 上向
    const cx = W / 2, cy = Hh / 2 + offY;
    // 一个方向投影到画面上；在镜头背后返回 null
    function projDir(d) {
      const hx = d.dx * d.ce, hz = d.dz * d.ce;              // 方向 = (水平单位向量 × cos 仰角, sin 仰角)
      const xc = hx * cyw + hz * -syw;                       // 右向 = (cos yaw, 0, -sin yaw)
      const yc = hx * ux + d.se * uy + hz * uz;
      const zc = hx * fx + d.se * fy + hz * fz;
      if (zc < 0.3) return null;
      const k = focal / zc;
      return { x: cx + xc * k, y: cy - yc * k };
    }
    const low = S.quality === 'low';
    // 星星：只算视野两侧的几桶（默认镜头正前方的方位角 = -yaw）
    const half = Math.atan(W * 0.62 / focal) / TAU + 0.012, azc = -yaw / TAU;
    const a0 = Math.floor((azc - half) * STAR_SECTORS), a1 = Math.floor((azc + half) * STAR_SECTORS), step = low ? 2 : 1;
    const NB = STAR_BUCKETS, sx = starBuckets.x, sy = starBuckets.y, sr = starBuckets.r, sn = starBuckets.n;
    for (let b = 0; b < NB; b++) sn[b] = 0;
    for (let a = a0; a <= a1; a++) {
      const bucket = skyStars[((a % STAR_SECTORS) + STAR_SECTORS) % STAR_SECTORS];
      for (let j = 0; j < bucket.length; j += step) {
        const s = bucket[j], q = projDir(s);
        if (!q || q.x < -4 || q.x > W + 4 || q.y < -4 || q.y > horizon - 3) continue;
        const b = Math.min(NB - 1, Math.floor(s.a * (0.72 + 0.28 * Math.sin(t * 1.6 + s.ph)) * NB));
        if (sn[b] >= STAR_CAP) continue;
        const k = sn[b]++;
        sx[b][k] = q.x; sy[b][k] = q.y; sr[b][k] = s.r;
      }
    }
    ctx.fillStyle = '#ffffff';
    for (let b = 0; b < NB; b++) {
      if (!sn[b]) continue;
      ctx.globalAlpha = (b + 0.5) / NB;
      ctx.beginPath();
      for (let k = 0; k < sn[b]; k++) { ctx.moveTo(sx[b][k] + sr[b][k], sy[b][k]); ctx.arc(sx[b][k], sy[b][k], sr[b][k], 0, TAU); }
      ctx.fill();
    }
    // 十字星芒
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(' + hexToRgbStr(th.star) + ',0.9)';
    for (let i = 0; i < flares.length; i++) {
      const fl = flares[i], q = projDir(fl);
      if (!q || q.x < -12 || q.x > W + 12 || q.y > horizon - 6) continue;
      ctx.globalAlpha = fl.a * (0.7 + 0.3 * Math.sin(t * 1.2 + fl.ph));
      ctx.beginPath(); ctx.moveTo(q.x - fl.len, q.y); ctx.lineTo(q.x + fl.len, q.y); ctx.moveTo(q.x, q.y - fl.len); ctx.lineTo(q.x, q.y + fl.len); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(q.x, q.y, 1.5, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // 月牙：默认镜头里在右上（横向 0.82 屏宽、纵向 0.17 屏高），按这个反推出它在天上的方向
    if (!moonDir) {
      const mx = W * 0.82, my = Hh * 0.17, xc = (mx - cx) / focal, yc = (cy - my) / focal, e0 = ELEV;
      const Dx = xc, Dy = -Math.sin(e0) + yc * Math.cos(e0), Dz = -yc * Math.sin(e0) - Math.cos(e0);
      const len = Math.hypot(Dx, Dy, Dz) || 1, ex = Dx / len, ey = Dy / len, ez = Dz / len;
      moonDir = { dx: ex, dz: ez, ce: Math.hypot(ex, ez), se: ey };
    }
    const mq = projDir(moonDir);
    if (mq && mq.x > -80 && mq.x < W + 80 && mq.y < Hh + 60 && mq.y > -80) {
      const mr = Math.max(11, Math.min(W, Hh) * 0.032), moonRgb = hexToRgbStr(th.moon);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(mq.x, mq.y, 0, mq.x, mq.y, mr * 4.2);
      g.addColorStop(0, 'rgba(' + moonRgb + ',0.16)'); g.addColorStop(1, 'rgba(' + moonRgb + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mq.x, mq.y, mr * 4.2, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.fillStyle = th.moon;
      ctx.beginPath();
      ctx.arc(mq.x, mq.y, mr, 0, TAU);
      ctx.arc(mq.x + mr * 0.5, mq.y - mr * 0.22, mr * 0.84, 0, TAU, true);
      ctx.fill();
    }
    // 树线：优先贴缓存的小图条。镜头转 ψ，中景就在屏幕上移 ψ × 焦距 × PAN_K 像素
    buildTreeLine(focal);
    const tile = getTreeTile(focal, W, low);
    if (tile) {
      const TWS = TILE_W / PAN_K, O = PAN_K * yaw * focal, th2 = TILE_H / ce, first = Math.floor((O - W) / TWS);
      for (let n = first; n <= first + 3; n++) {
        const dx = cx + (O - n * TWS) / ce, dw = TWS / ce;
        if (dx > W + 20 || dx + dw < -20) continue;
        ctx.drawImage(tile.canvas, dx, horizon + 2 - th2, dw, th2);
      }
      return;
    }
    // 没有离屏画布：整圈里只画落到屏幕上的那一小段
    const b = PAN_K * yaw, cb = Math.cos(b), sb = Math.sin(b), inv = 1 / Math.cos(elev), kk = Math.min(1.2, W / 390);
    for (let row = low ? 1 : 0; row < 2; row++) {
      // 一排并成一条路径、一次填充：三角形自己会闭合，不用每棵 closePath
      ctx.fillStyle = th.treeLine[row];
      ctx.beginPath();
      for (let i = 0; i < trees.length; i++) {
        const tr = trees[i];
        if (tr.row !== row) continue;
        const den = tr.dz * cb + tr.dx * sb;                 // cos(视差角 − 方位角)
        if (den < 0.25) continue;
        const x = cx + focal * (tr.dz * sb - tr.dx * cb) / den * inv;
        if (x < -20 || x > W + 20) continue;
        const h = tr.h * kk, w = tr.w * kk;
        ctx.moveTo(x, horizon + 1 - h); ctx.lineTo(x - w, horizon + 2); ctx.lineTo(x + w, horizon + 2);
      }
      ctx.fill();
    }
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
    // 小景：竖屏（手机）贴着树干两侧摆，取景给两侧让一点位；宽屏绕圈摆，取景放大一圈
    const portrait = !isAR && isPortraitView(W, Hh);
    const fit = fitCamera(W, Hh, fovY, bs, inset.top || 0, inset.bottom || 0, isAR ? 0 : (portrait ? portraitExtra() : propFrameExtra()));
    const d = fit.d / clamp(S.orbit.zoom, 0.6, 2.0);
    const yaw = S.orbit.yaw, elev = ELEV + S.orbit.pitch;
    const target = [0, 0.5 * bs, 0];
    const eye = [Math.sin(yaw) * Math.cos(elev) * d, target[1] + Math.sin(elev) * d, Math.cos(yaw) * Math.cos(elev) * d];
    const cam = makeCam(eye, target, fovY, W, Hh, fit.offY);
    S.cam = cam;
    S.dist = d;              // 相机到树心的距离（页面换算拖动像素用）
    // 小景落点：按「正面、不缩放」的取景算（跟当前转到的角度无关），这样转动镜头时小景是钉在雪地上的，
    // 不会跟着镜头在屏幕上滑。画面尺寸、留白、开了哪些小景、哪些拖过变了才重算
    if (!isAR && S.props.length) {
      const pk = [W, Hh, inset.top || 0, inset.bottom || 0, portrait ? 1 : 0, S.props.join(','), Object.keys(S.propDrag).join(',')].join('|');
      if (pk !== S.propPosKey) {
        S.propPosKey = pk;
        const e0 = [0, target[1] + Math.sin(ELEV) * fit.d, Math.cos(ELEV) * fit.d];
        S.propPos = layoutProps(makeCam(e0, target, fovY, W, Hh, fit.offY), portrait);
      }
    } else { S.propPos = null; S.propPosKey = ''; }
    S.propRects = [];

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
              // 按默认俯角画；俯仰时靠整层平移，地平线始终对得上真实地平线
              drawStatic(layer.ctx, W, Hh, th, Hh / 2 + fit.offY - fit.focal * Math.tan(ELEV) + LAYER_PAD);
              layerKey = key;
            } else layer = null;
          } catch (e) { layer = null; }
        }
        if (layer && layer.ctx) {
          const top = -LAYER_PAD + dy;
          ctx.drawImage(layer.canvas, 0, top, W, Hh + LAYER_PAD * 2);
          // 俯仰范围放开后这一层可能整段移出屏幕：抬头露出来的用天顶色补，低头露出来的用脚下的雪色补
          if (top > 0) { ctx.fillStyle = th.sky[0]; ctx.fillRect(0, 0, W, top); }
          const bot = top + Hh + LAYER_PAD * 2;
          if (bot < Hh) { ctx.fillStyle = rgb(th.groundDark); ctx.fillRect(0, Math.max(0, bot - 1), W, Hh - bot + 1); }
          drew = true;
        }
      }
      if (!drew) drawStatic(ctx, W, Hh, th, horizon);
      // 星星 / 星芒 / 月牙 / 树线：随镜头转，每帧现画（星星闪烁，本来就不进缓存）
      drawSky(ctx, W, Hh, th, yaw, elev, horizon, fit.offY, fit.focal, t);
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
    // 场景小景：贴着雪地的「纸片」，按落点深度参与排序，转到树后面就被树挡住
    if (!isAR) {
      for (let i = 0; i < S.props.length; i++) {
        const key = S.props[i], p = PROPS[key], pp = (S.propPos && S.propPos[key]) || { x: Math.cos(p.ang) * p.d * RING_R, z: Math.sin(p.ang) * p.d * RING_R };
        const q = cam.proj(pp.x, 0, pp.z);
        if (!q) continue;
        const u = sc * q.s * (pp.k || 1), box = PROP_BOX[key];
        items.push({ kind: 'prop', key: key, q: q, z: q.z + 0.02, s: u, flip: !!pp.flip });
        if (box) S.propRects.push({ key: key, x: q.x, y: q.y, hw: box[0] * u, h: box[1] * u, z: q.z });   // 拖动摆放的感应框
      }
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
      } else if (it.kind === 'prop') {
        drawProp(ctx, it);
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

module.exports = { THEMES: THEMES, THEME_KEYS: THEME_KEYS, DECOR: DECOR, DECOR_KEYS: DECOR_KEYS, PROPS: PROPS, PROP_KEYS: PROP_KEYS, DEFAULT_PROPS: DEFAULT_PROPS, create: create, _fitCamera: fitCamera };
