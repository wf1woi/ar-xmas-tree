/* utils/stage.js — 小程序端轻量 3D 舞台渲染器（纯 Canvas 2D 软件投影，无 WebGL / 无三方依赖）
 * 同一份代码服务两个页面：
 *   - 裸眼 3D：黑金星空背景 + 环形光带 + 圣诞树，陀螺仪/拖动视差
 *   - 真实 AR：透明画布，只画光环 + 圣诞树 + 星 + 落雪，叠在 camera 组件上
 * 用法：
 *   const stage = Stage.create();
 *   stage.setSize(w, h);            // CSS 像素
 *   stage.update(dt);               // 每帧推进动画
 *   stage.draw(ctx, w, h, 'stage'); // 或 'ar'（透明底）
 */
'use strict';

const THEMES = {
  classic: {
    label: '圣诞经典', accent: '#ffd58a', accent2: '#ff9f4d', star: '#fff3cf', snow: '#fff6e8',
    sky: ['#170b2c', '#2a1032', '#05040c'], dot: '255,205,150', leaf: [58, 142, 96]
  },
  ice: {
    label: '冰蓝极光', accent: '#9fe3ff', accent2: '#4aa8ff', star: '#e6f8ff', snow: '#eaf7ff',
    sky: ['#04142b', '#0a2542', '#01050d'], dot: '150,220,255', leaf: [52, 136, 122]
  },
  gold: {
    label: '香槟金', accent: '#ffc76b', accent2: '#ff9a3d', star: '#fff0c8', snow: '#fff1dc',
    sky: ['#1b0f06', '#321a09', '#070302'], dot: '255,200,120', leaf: [96, 132, 74]
  },
  rose: {
    label: '玫瑰星云', accent: '#ff9ad5', accent2: '#7b5cff', star: '#ffe6f4', snow: '#ffe9f6',
    sky: ['#1a0826', '#351046', '#08030f'], dot: '255,170,230', leaf: [70, 138, 112]
  }
};
const THEME_KEYS = ['classic', 'ice', 'gold', 'rose'];
const TAU = Math.PI * 2;
const RAD = Math.PI / 180;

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
function rgb(c, a) {
  const r = clamp(Math.round(c[0]), 0, 255), g = clamp(Math.round(c[1]), 0, 255), b = clamp(Math.round(c[2]), 0, 255);
  return a === undefined ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}

/* ---------- 固定几何常量（树高 = 1 个单位） ---------- */
const H = 1.0;          // 树高
const RING_R = 0.39;    // 光环半径
const SEG = 9;          // 每层锥体分段
const TIERS = [
  { y: 0.045, h: 0.40, r: 0.300 },
  { y: 0.255, h: 0.36, r: 0.232 },
  { y: 0.455, h: 0.34, r: 0.170 },
  { y: 0.635, h: 0.365, r: 0.112 }
];
const ORN_COLORS = [[216, 41, 31], [255, 176, 31], [31, 95, 216], [238, 242, 248], [255, 90, 31], [138, 63, 240]];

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
  const world = [];   // 需要按深度排序的“面/球/点”：{type, pts:[[x,y,z]...], n:[nx,ny,nz], col, ...}
  // 1) 锥体层（每层 SEG 个三角面）
  for (let k = 0; k < TIERS.length; k++) {
    const t = TIERS[k];
    const apex = [0, t.y + t.h, 0];
    const pts = [];
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * TAU + k * 0.35;
      const r = t.r * (1 + (rnd() - 0.5) * 0.12);
      pts.push([Math.cos(a) * r, t.y + (rnd() - 0.5) * 0.03, Math.sin(a) * r, a]);
    }
    for (let i = 0; i < SEG; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const tri = [apex, [p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]]];
      // 法线（朝外）
      const ux = p0[0] - apex[0], uy = p0[1] - apex[1], uz = p0[2] - apex[2];
      const vx = p1[0] - apex[0], vy = p1[1] - apex[1], vz = p1[2] - apex[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      nx /= len; ny /= len; nz /= len;
      // 让法线指向外侧（与径向方向一致）
      const mx = (p0[0] + p1[0]) / 2, mz = (p0[2] + p1[2]) / 2;
      if (nx * mx + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      // 分层明暗：越靠上略亮，同一层相邻面交替
      const shade = 0.80 + k * 0.07 + (i % 2 ? 0.06 : 0);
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
  const ORN_N = 26;
  for (let i = 0; i < ORN_N; i++) {
    const u = 0.10 + rnd() * 0.74;
    const a = rnd() * TAU;
    const r = Math.max(0.012, silR(u)) * (0.93 + rnd() * 0.05);
    orn.push({ p: [Math.cos(a) * r, u, Math.sin(a) * r], size: 0.017 + rnd() * 0.011 + (i % 8 === 0 ? 0.006 : 0), col: ORN_COLORS[(i * 5 + Math.floor(rnd() * 4)) % ORN_COLORS.length] });
  }
  // 4) 灯串（螺旋分布的小光点）
  const leds = [];
  const LED_N = 22;
  for (let i = 0; i < LED_N; i++) {
    const u = 0.08 + (i / LED_N) * 0.84;
    const a = u * TAU * 4.4 + 0.6;
    const r = Math.max(0.012, silR(u)) * 1.02 + 0.006;
    leds.push([Math.cos(a) * r, u, Math.sin(a) * r]);
  }
  // 5) 礼物盒（裸眼 3D 舞台用）
  const gifts = [];
  const giftDefs = [
    { ang: 1.02, d: 0.315, w: 0.082, h: 0.068, dp: 0.076, c: [201, 48, 42], rib: '#ffd27a' },
    { ang: 1.80, d: 0.320, w: 0.068, h: 0.052, dp: 0.068, c: [42, 95, 208], rib: '#ffe9a8' },
    { ang: 0.42, d: 0.310, w: 0.060, h: 0.046, dp: 0.060, c: [236, 230, 218], rib: '#d8402f' }
  ];
  giftDefs.forEach(function (g, idx) {
    const cx = Math.cos(g.ang) * g.d, cz = Math.sin(g.ang) * g.d, rot = idx * 0.7 + 0.35;
    const hw = g.w / 2, hh = g.h, hd = g.dp / 2;
    const cs = Math.cos(rot), sn = Math.sin(rot);
    function V(lx, ly, lz) { return [cx + lx * cs + lz * sn, ly, cz - lx * sn + lz * cs]; }
    const A = V(-hw, 0, -hd), B = V(hw, 0, -hd), C = V(hw, 0, hd), D = V(-hw, 0, hd);
    const E = V(-hw, hh, -hd), F = V(hw, hh, -hd), G = V(hw, hh, hd), Hh = V(-hw, hh, hd);
    const faces = [
      { pts: [E, F, G, Hh], n: [0, 1, 0], c: g.c, top: true },
      { pts: [D, C, G, Hh], n: [sn, 0, cs], c: g.c },     // +z 面
      { pts: [B, A, E, F], n: [-sn, 0, -cs], c: g.c },    // -z 面
      { pts: [C, B, F, G], n: [cs, 0, -sn], c: g.c },     // +x 面
      { pts: [A, D, Hh, E], n: [-cs, 0, sn], c: g.c }     // -x 面
    ];
    faces.forEach(function (f, fi) {
      const face = { type: 'quad', pts: f.pts, n: f.n, shade: fi === 0 ? 1.10 : 1, kind: 'gift', col: f.c, rib: g.rib, top: !!f.top, gidx: idx };
      gifts.push(face);
      world.push(face);
    });
    // 丝带（在可见面上画一条带子，简化：盒子顶面与正面的细条由渲染时额外处理）
    g.rot = rot; g.cx = cx; g.cz = cz;
  });
  return { world: world, ornaments: orn, leds: leds, gifts: gifts };
}

/* 向量/相机 */
function norm(v) { const l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

function makeCam(eye, target, fovY, W, Hh) {
  const f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const focal = (Hh / 2) / Math.tan(fovY / 2);
  const cx = W / 2, cy = Hh / 2;
  return {
    eye: eye,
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
    snowOn: true,
    orbit: { yaw: 0, pitch: 0, zoom: 1 },
    anchor: { x: 0, y: 0, z: 0, rotY: 0, scale: 1 },
    baseScale: 1.15,
    snap: null           // 拍照用：冻结时间/旋转（可选）
  };

  /* 背景点阵 / 星星 / 落雪 */
  const gridDots = [];
  (function () {
    const g = makeRnd(555);
    for (let i = 0; i < 150; i++) {
      const x = g(), y = g();
      const dist = Math.hypot(x - 0.5, y - 0.5) / 0.62;
      const a = Math.max(0, 0.34 - dist * 0.24) * (0.7 + g() * 0.3);
      if (a > 0.03) gridDots.push([x, y, a]);
    }
  })();
  const bgStars = [];
  (function () {
    const g = makeRnd(777);
    for (let i = 0; i < 90; i++) bgStars.push({ x: g(), y: g(), r: 0.5 + g() * 1.1, a: 0.25 + g() * 0.55, ph: g() * TAU });
  })();
  const flares = [];
  (function () {
    const g = makeRnd(778);
    for (let i = 0; i < 7; i++) flares.push({ x: 0.08 + g() * 0.84, y: 0.05 + g() * 0.9, len: 6 + g() * 8, a: 0.25 + g() * 0.3, ph: g() * TAU });
  })();
  const snow = [];
  function initSnow() {
    snow.length = 0;
    for (let i = 0; i < 60; i++) {
      snow.push({ x: rnd(), y: rnd(), r: 0.9 + rnd() * 2.0, sp: 0.035 + rnd() * 0.07, dr: (rnd() - 0.5) * 0.05, ph: rnd() * TAU, a: 0.35 + rnd() * 0.5 });
    }
  }
  initSnow();

  const api = {};

  api.setTheme = function (name) {
    if (THEMES[name]) S.themeName = name;
    return S.themeName;
  };
  api.cycleTheme = function () {
    const i = THEME_KEYS.indexOf(S.themeName);
    S.themeName = THEME_KEYS[(i + 1) % THEME_KEYS.length];
    return S.themeName;
  };
  api.state = S;
  api.orbit = S.orbit;
  api.anchor = S.anchor;
  api.theme = function () { return THEMES[S.themeName]; };
  api.resetOrbit = function () { S.orbit.yaw = 0; S.orbit.pitch = 0; S.orbit.zoom = 1; };
  api.resetAnchor = function () { S.anchor.x = 0; S.anchor.y = 0; S.anchor.z = 0; S.anchor.rotY = 0; S.anchor.scale = 1; };

  api.update = function (dt) {
    dt = clamp(dt || 0.016, 0, 0.05);
    S.time += dt;
    if (S.autoRotate) S.rotY += dt * S.rotateSpeed;
    if (S.snowOn) {
      for (let i = 0; i < snow.length; i++) {
        const s = snow[i];
        s.y += s.sp * dt;
        if (s.y > 1.04) { s.y = -0.04; s.x = Math.random(); }
        s.x += (s.dr + Math.sin(S.time * 0.9 + s.ph) * 0.02) * dt;
      }
    }
  };

  /* 绘制入口 */
  api.draw = function (ctx, W, Hh, mode) {
    S.W = W; S.H = Hh;
    mode = mode || S.mode;
    const th = THEMES[S.themeName];
    const t = S.time;
    const isAR = mode === 'ar';

    /* ---------- 相机 ---------- */
    const aspect = W / Hh;
    const fov = 50 * RAD, tan = Math.tan(fov / 2);
    let cam, eye, target;
    if (isAR) {
      const bs = S.baseScale;
      const ringW = RING_R * 2 * bs * 1.08;
      const d = Math.max((H * bs * 1.16 + 0.10) / (2 * tan), ringW / (0.94 * 2 * tan * aspect));
      target = [0, 0.50 * bs, 0];
      eye = [0, target[1] + Math.sin(0.12) * d, Math.cos(0.12) * d];
    } else {
      const ringFull = RING_R * 2 * 1.10;
      const vh = Hh;
      const pad = vh < 560 ? 130 : (vh < 700 ? 96 : 0);
      const usable = Math.max(0.5, (vh - pad) / vh);
      const baseDist = Math.max((H * 1.15 + 0.08) / (2 * tan * usable), ringFull / (0.88 * 2 * tan * aspect)) * 1.06;
      const d = baseDist / clamp(S.orbit.zoom, 0.6, 2.0);
      const yaw = S.orbit.yaw, elev = 0.17 + S.orbit.pitch;
      target = [0, 0.47, 0];
      eye = [target[0] + Math.sin(yaw) * Math.cos(elev) * d, target[1] + Math.sin(elev) * d, target[2] + Math.cos(yaw) * Math.cos(elev) * d];
    }
    cam = makeCam(eye, target, fov, W, Hh);

    /* ---------- 背景（仅裸眼 3D 舞台） ---------- */
    if (!isAR) {
      const g = ctx.createLinearGradient(0, 0, 0, Hh);
      g.addColorStop(0, th.sky[0]); g.addColorStop(0.54, th.sky[1]); g.addColorStop(1, th.sky[2]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, Hh);
      // 顶部聚光
      const rg = ctx.createRadialGradient(W * 0.5, Hh * 0.16, 0, W * 0.5, Hh * 0.16, W * 0.95);
      rg.addColorStop(0, 'rgba(' + th.dot + ',0.20)'); rg.addColorStop(0.45, 'rgba(' + th.dot + ',0.05)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, Hh);
      // 点阵
      ctx.fillStyle = 'rgba(' + th.dot + ',0.16)';
      const step = Math.max(22, Math.min(W, Hh) / 17);
      for (let i = 0; i < gridDots.length; i++) {
        const dpt = gridDots[i];
        const gx = (Math.floor(dpt.x * W / step) + 0.5) * step, gy = (Math.floor(dpt.y * Hh / step) + (Math.floor(dpt.y * Hh / step) % 2) * step * 0.5) * step;
        if (gx > W || gy > Hh) continue;
        ctx.globalAlpha = clamp(dpt[2] * 1.1, 0, 1);
        ctx.beginPath(); ctx.arc(gx, gy, 1.1, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 星星
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < bgStars.length; i++) {
        const s = bgStars[i];
        ctx.globalAlpha = s.a * (0.72 + 0.28 * Math.sin(t * 1.6 + s.ph));
        ctx.beginPath(); ctx.arc(s.x * W, s.y * Hh, s.r, 0, TAU); ctx.fill();
      }
      // 十字星芒
      ctx.lineWidth = 1;
      for (let i = 0; i < flares.length; i++) {
        const fl = flares[i];
        const fx = fl.x * W, fy = fl.y * Hh;
        ctx.globalAlpha = fl.a * (0.7 + 0.3 * Math.sin(t * 1.2 + fl.ph));
        ctx.strokeStyle = 'rgba(' + th.dot + ',0.9)';
        ctx.beginPath(); ctx.moveTo(fx - fl.len, fy); ctx.lineTo(fx + fl.len, fy); ctx.moveTo(fx, fy - fl.len); ctx.lineTo(fx, fy + fl.len); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.beginPath(); ctx.arc(fx, fy, 1.5, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.clearRect(0, 0, W, Hh);
    }

    /* ---------- 锚点变换 ---------- */
    const A = isAR ? S.anchor : { x: 0, y: 0, z: 0, rotY: 0, scale: 1 };
    const sc = A.scale;
    const treeRot = (isAR ? 0 : S.rotY) + (isAR ? A.rotY : 0);
    const cT = Math.cos(treeRot), sT = Math.sin(treeRot);

    /* ---------- 地面光环 ---------- */
    drawGround(ctx, cam, th, A, sc);

    /* ---------- 收集树体图元并深度排序 ---------- */
    const items = [];
    const lightDir = norm([0.45, 0.8, 0.55]);

    // 本地(树坐标) → 世界
    function tw(p) {
      const x = p[0] * sc, y = p[1] * sc, z = p[2] * sc;
      return [A.x + x * cT + z * sT, A.y + y, A.z - x * sT + z * cT];
    }
    // 本地方向 → 世界方向（随树旋转）
    function twDir(n) {
      return [n[0] * cT + n[2] * sT, n[1], -n[0] * sT + n[2] * cT];
    }

    for (let i = 0; i < geo.world.length; i++) {
      const f = geo.world[i];
      if (!isAR && f.kind === 'gift') { /* 舞台里礼物也参与排序（见下） */ }
      const isGift = f.kind === 'gift';
      // 世界坐标顶点
      const wp = [];
      let wx = 0, wy = 0, wz = 0;
      for (let k = 0; k < f.pts.length; k++) {
        const w = isGift ? f.pts[k] : tw(f.pts[k]);
        wp.push(w); wx += w[0]; wy += w[1]; wz += w[2];
      }
      wx /= wp.length; wy /= wp.length; wz /= wp.length;
      const n3 = isGift ? f.n : twDir(f.n);
      // 背面剔除：法线与视线方向
      if (n3[0] * (cam.eye[0] - wx) + n3[1] * (cam.eye[1] - wy) + n3[2] * (cam.eye[2] - wz) <= 0) continue;
      const sp = [];
      let ok = true, zsum = 0;
      for (let k = 0; k < wp.length; k++) {
        const q = cam.proj(wp[k][0], wp[k][1], wp[k][2]);
        if (!q) { ok = false; break; }
        sp.push(q); zsum += q.z;
      }
      if (!ok) continue;
      const nl = Math.max(0, n3[0] * lightDir[0] + n3[1] * lightDir[1] + n3[2] * lightDir[2]);
      const shade = clamp(0.40 + 0.78 * nl, 0.22, 1.30) * f.shade;
      items.push({ kind: f.kind, f: f, sp: sp, z: zsum / sp.length, shade: shade });
    }
    // 彩球
    for (let i = 0; i < geo.ornaments.length; i++) {
      const o = geo.ornaments[i];
      const w = tw(o.p);
      const q = cam.proj(w[0], w[1], w[2]);
      if (!q) continue;
      items.push({ kind: 'orn', q: q, rad: Math.max(1.4, o.size * sc * q.s), col: o.col, z: q.z - 0.02 });
    }
    // 灯串
    for (let i = 0; i < geo.leds.length; i++) {
      const w = tw(geo.leds[i]);
      const q = cam.proj(w[0], w[1], w[2]);
      if (!q) continue;
      items.push({ kind: 'led', q: q, rad: Math.max(1.0, 0.011 * sc * q.s), z: q.z - 0.012, tw: 0.6 + 0.4 * Math.sin(t * 2.6 + i * 1.7) });
    }
    // 远 → 近
    items.sort(function (a, b) { return b.z - a.z; });

    const leaf = th.leaf;
    const starRgbStr = hexToRgbStr(th.star);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'leaf' || it.kind === 'trunk' || it.kind === 'gift') {
        const f = it.f, sp = it.sp, sh = it.shade;
        let col;
        if (it.kind === 'leaf') col = [leaf[0] * sh, leaf[1] * sh, leaf[2] * sh];
        else if (it.kind === 'trunk') col = [112 * sh, 78 * sh, 50 * sh];
        else col = [f.col[0] * sh, f.col[1] * sh, f.col[2] * sh];
        ctx.beginPath();
        ctx.moveTo(sp[0].x, sp[0].y);
        for (let k = 1; k < sp.length; k++) ctx.lineTo(sp[k].x, sp[k].y);
        ctx.closePath();
        ctx.fillStyle = rgb(col);
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 0.7;
        ctx.stroke();
        // 礼物丝带
        if (it.kind === 'gift') drawGiftRibbon(ctx, f, sp);
      } else if (it.kind === 'orn') {
        const q = it.q, r = it.rad;
        ctx.fillStyle = rgb(it.col);
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.arc(q.x - r * 0.3, q.y - r * 0.32, Math.max(0.6, r * 0.32), 0, TAU); ctx.fill();
      } else if (it.kind === 'led') {
        const q = it.q, a = 0.5 + 0.45 * it.tw;
        ctx.fillStyle = 'rgba(' + starRgbStr + ',' + (a * 0.22).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(q.x, q.y, it.rad * 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(' + starRgbStr + ',' + a.toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(q.x, q.y, it.rad, 0, TAU); ctx.fill();
      }
    }

    /* ---------- 顶部星星（最后画，永远在最前） ---------- */
    drawStar(ctx, cam, th, tw([0, 1.035, 0]), 0.075 * sc, t);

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
  };

  function hexToRgbStr(hex) {
    hex = String(hex || '#ffffff').replace('#', '');
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    return parseInt(hex.slice(0, 2), 16) + ',' + parseInt(hex.slice(2, 4), 16) + ',' + parseInt(hex.slice(4, 6), 16);
  }

  /* 地面：光晕 + 椭圆环 + 刻度 */
  function drawGround(ctx, cam, th, A, sc) {
    const cx = A.x, cz = A.z, y = A.y;
    const R = RING_R * sc;
    const c = cam.proj(cx, y, cz);
    if (!c) return;
    // 地面柔和光晕（径向渐变椭圆）
    const ex = cam.proj(cx + R * 1.8, y, cz), ez = cam.proj(cx, y, cz + R * 1.8);
    let rx = ex ? Math.abs(ex.x - c.x) : 0, ry = ez ? Math.abs(ez.y - c.y) : rx * 0.3;
    if (rx > 2 && ry > 1) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(1, ry / rx);
      const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      rg.addColorStop(0, 'rgba(' + hexToRgbStr(th.accent) + ',0.30)');
      rg.addColorStop(0.55, 'rgba(' + hexToRgbStr(th.accent) + ',0.10)');
      rg.addColorStop(1, 'rgba(' + hexToRgbStr(th.accent) + ',0)');
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
      ctx.restore();
    }
    function ringPath(radius) {
      const N = 44;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU;
        const q = cam.proj(cx + Math.cos(a) * radius, y, cz + Math.sin(a) * radius);
        if (!q) return false;
        if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      return true;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const acc = hexToRgbStr(th.accent);
    // 外圈实线
    ctx.strokeStyle = 'rgba(' + acc + ',0.95)';
    ctx.lineWidth = Math.max(1.4, 0.0048 * c.s);
    if (ringPath(R)) ctx.stroke();
    // 虚线环
    ctx.setLineDash([Math.max(3, R * c.s * 0.035), Math.max(4, R * c.s * 0.06)]);
    ctx.strokeStyle = 'rgba(' + acc + ',0.7)';
    ctx.lineWidth = Math.max(1, 0.0032 * c.s);
    if (ringPath(R * 0.80)) ctx.stroke();
    ctx.setLineDash([]);
    // 内圈
    ctx.strokeStyle = 'rgba(' + acc + ',0.55)';
    ctx.lineWidth = Math.max(0.9, 0.0026 * c.s);
    if (ringPath(R * 0.70)) ctx.stroke();
    // 刻度
    ctx.strokeStyle = 'rgba(' + acc + ',0.55)';
    ctx.lineWidth = Math.max(0.9, 0.0026 * c.s);
    ctx.beginPath();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      const long = i % 6 === 0;
      const r1 = R * 0.845, r2 = R * (long ? 0.985 : 0.915);
      const q1 = cam.proj(cx + Math.cos(a) * r1, y, cz + Math.sin(a) * r1);
      const q2 = cam.proj(cx + Math.cos(a) * r2, y, cz + Math.sin(a) * r2);
      if (!q1 || !q2) continue;
      ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y);
    }
    ctx.stroke();
    // 节点菱形
    ctx.fillStyle = 'rgba(' + acc + ',0.95)';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + TAU / 16;
      const q = cam.proj(cx + Math.cos(a) * R * 0.70, y, cz + Math.sin(a) * R * 0.70);
      if (!q) continue;
      const d = Math.max(1.4, R * c.s * 0.022);
      ctx.beginPath(); ctx.moveTo(q.x, q.y - d); ctx.lineTo(q.x + d, q.y); ctx.lineTo(q.x, q.y + d); ctx.lineTo(q.x - d, q.y); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  /* 礼物盒丝带：顶面画十字带，侧面画竖带 */
  function drawGiftRibbon(ctx, f, sp) {
    if (sp.length !== 4) return;
    const a = sp[0], b = sp[1], c = sp[2], d = sp[3];
    function mid(p, q) { return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; }
    const wAB = Math.hypot(b.x - a.x, b.y - a.y);
    const wBC = Math.hypot(c.x - b.x, c.y - b.y);
    const lw = Math.max(1, 0.2 * Math.min(wAB, wBC));
    ctx.save();
    ctx.strokeStyle = f.rib;
    ctx.lineCap = 'butt';
    ctx.lineWidth = lw;
    ctx.beginPath();
    if (f.top) {
      let p = mid(a, b), q = mid(c, d);
      ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
      p = mid(b, c); q = mid(a, d);
      ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    } else {
      const p = mid(a, b), q = mid(c, d);
      ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  /* 顶部星：辉光 + 五角星 + 星芒 */
  function drawStar(ctx, cam, th, wpos, s, t) {
    const q = cam.proj(wpos[0], wpos[1], wpos[2]);
    if (!q) return;
    const pulse = 1 + 0.08 * Math.sin(t * 3.1);
    const R = s * q.s;
    const starRgb = hexToRgbStr(th.star), accRgb = hexToRgbStr(th.accent);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // 大范围光雾
    let g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, R * 6.2);
    g.addColorStop(0, 'rgba(' + accRgb + ',0.34)');
    g.addColorStop(0.4, 'rgba(' + accRgb + ',0.11)');
    g.addColorStop(1, 'rgba(' + accRgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R * 6.2, 0, TAU); ctx.fill();
    // 近距辉光
    g = ctx.createRadialGradient(q.x, q.y, R * 0.2, q.x, q.y, R * 2.2 * pulse);
    g.addColorStop(0, 'rgba(' + starRgb + ',0.85)');
    g.addColorStop(0.38, 'rgba(' + starRgb + ',0.32)');
    g.addColorStop(1, 'rgba(' + starRgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, R * 2.2 * pulse, 0, TAU); ctx.fill();
    // 星芒
    const ray = R * (4.4 + 0.5 * Math.sin(t * 2.2));
    const rg = ctx.createLinearGradient(q.x - ray, q.y, q.x + ray, q.y);
    rg.addColorStop(0, 'rgba(' + starRgb + ',0)'); rg.addColorStop(0.5, 'rgba(' + starRgb + ',0.5)'); rg.addColorStop(1, 'rgba(' + starRgb + ',0)');
    ctx.fillStyle = rg; ctx.fillRect(q.x - ray, q.y - Math.max(1, R * 0.09), ray * 2, Math.max(2, R * 0.18));
    const vg = ctx.createLinearGradient(q.x, q.y - ray, q.x, q.y + ray);
    vg.addColorStop(0, 'rgba(' + starRgb + ',0)'); vg.addColorStop(0.5, 'rgba(' + starRgb + ',0.46)'); vg.addColorStop(1, 'rgba(' + starRgb + ',0)');
    ctx.fillStyle = vg; ctx.fillRect(q.x - Math.max(1, R * 0.09), q.y - ray, Math.max(2, R * 0.18), ray * 2);
    ctx.restore();
    // 五角星本体
    const rot = Math.sin(t * 1.3) * 0.06;
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(rot);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? R : R * 0.44;
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffeec2';
    ctx.shadowColor = 'rgba(' + starRgb + ',0.95)';
    ctx.shadowBlur = Math.max(4, R * 0.55);
    ctx.fill(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, R * 0.045);
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.stroke();
    ctx.restore();
  }

  return api;
}

module.exports = { THEMES: THEMES, THEME_KEYS: THEME_KEYS, create: create };
