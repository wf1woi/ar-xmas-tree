/* xmas-scene.js — 圣诞树 3D 世界（Three.js r128 UMD，H5 裸眼 3D 与真实 AR 共用）
 * 素材（CC0，见 assets/models/CREDITS.md）：4 套可切换的圣诞树 GLB + 8 个可多选的场景好物 GLB
 * 叠加程序化特效：彩球 / 双路彩灯 / 星星 / 雪 / 光环舞台 / 极光 / 流星 / 星尘 / 烟花 / 许愿灯
 * 互动：点树摇晃 / 点星星爆发 / 点礼物拆盒 / 点道具弹跳 / 点地面放烟花 / 长按放许愿灯 / 甩动起雪 / 连击触发灯光秀
 * 暴露 window.XmasScene = { THEMES, THEME_KEYS, TREES, TREE_KEYS, PROPS, PROP_KEYS, create(opts) -> Promise<world> }
 */
(function (global) {
  'use strict';
  const THREE = global.THREE;

  const THEMES = {
    classic: {
      label: '圣诞经典', accent: 0xffd58a, star: 0xfff3cf, snow: 0xfff6e8,
      key: 0xffe7c8, rim: 0x8fb4ff, hemiSky: 0xbcd3ff, hemiGround: 0x2a2035,
      bg: ['#170b2c', '#2a1032', '#05040c'], dot: '255,205,150', flare: '255,226,180',
      aurora: [0x25e39a, 0x2fb8ff], farStar: 0xffffff, frost: 0xa9c8ff
    },
    ice: {
      label: '冰蓝极光', accent: 0x9fe3ff, star: 0xe6f8ff, snow: 0xeaf7ff,
      key: 0xdfeeff, rim: 0x6ea8ff, hemiSky: 0xa8d4ff, hemiGround: 0x101d33,
      bg: ['#04142b', '#0a2542', '#01050d'], dot: '150,220,255', flare: '190,235,255',
      aurora: [0x35d6ff, 0x8f7bff], farStar: 0xd8f0ff, frost: 0xbfe9ff
    },
    gold: {
      label: '香槟金', accent: 0xffc76b, star: 0xfff0c8, snow: 0xfff1dc,
      key: 0xffe2b8, rim: 0xff9f6e, hemiSky: 0xffd9b0, hemiGround: 0x2a1508,
      bg: ['#1b0f06', '#321a09', '#070302'], dot: '255,200,120', flare: '255,215,150',
      aurora: [0xffb347, 0xff5468], farStar: 0xffe9c8, frost: 0xffd9a8
    },
    rose: {
      label: '玫瑰星云', accent: 0xff9ad5, star: 0xffe6f4, snow: 0xffe9f6,
      key: 0xffd6ec, rim: 0x9a7bff, hemiSky: 0xffc4e6, hemiGround: 0x221030,
      bg: ['#1a0826', '#351046', '#08030f'], dot: '255,170,230', flare: '255,190,235',
      aurora: [0xff5ac8, 0x7b5cff], farStar: 0xffd6ef, frost: 0xffc2e6
    }
  };
  const THEME_KEYS = ['classic', 'ice', 'gold', 'rose'];

  const ORNAMENT_COLORS = [0xc81e1e, 0xf09a12, 0x1f5bd8, 0xe4ebf5, 0xe84e16, 0x8335e8];
  const FIREWORK_COLORS = [0xff6b5a, 0xffd166, 0x7cf1c0, 0x7fb4ff, 0xc98bff, 0xff8ac8];

  /* ---------- 可选圣诞树造型（GLB，CC0） ---------- */
  const TREES = {
    fir:     { label: '写实冷杉', url: 'assets/models/fir-real.glb', density: 1.0 },
    frosted: { label: '雪松银装', url: 'assets/models/fir-frosted.glb', density: 0.85 },
    candy:   { label: '奶油雪松', url: 'assets/models/tree-candy.glb', density: 0.22, ownStar: true, minimal: true },
    classic: { label: '原版低模', url: 'assets/models/christmas-tree.glb', legacyAtlas: true, ownStar: true, density: 0.9 }
  };
  const TREE_KEYS = ['fir', 'frosted', 'candy', 'classic'];
  const DEFAULT_TREE = 'fir';

  /* ---------- 可选场景好物（GLB，CC0，可多选） ----------
   * h：高度占树高的比例；ang：绕树摆放的角度（0=右，π/2=正前）；d：距树心 = d × 光环半径 */
  const PROPS = {
    snowman:    { label: '雪人',     url: 'assets/models/prop-snowman.glb',    h: 0.40, ang: 2.50, d: 1.00 },
    reindeer:   { label: '驯鹿',     url: 'assets/models/prop-reindeer.glb',   h: 0.44, ang: 0.04, d: 1.02 },
    gnome:      { label: '小矮人',   url: 'assets/models/prop-gnome.glb',      h: 0.30, ang: 3.45, d: 1.00 },
    nutcracker: { label: '胡桃夹子', url: 'assets/models/prop-nutcracker.glb', h: 0.44, ang: 5.25, d: 1.00 },
    presents:   { label: '礼物堆',   url: 'assets/models/prop-presents.glb',   h: 0.30, ang: 1.28, d: 0.94 },
    wreath:     { label: '花环',     url: 'assets/models/prop-wreath.glb',     h: 0.30, ang: 3.92, d: 1.00 },
    bells:      { label: '金铃铛',   url: 'assets/models/prop-bells.glb',      h: 0.24, ang: 2.92, d: 1.00 },
    ball:       { label: '大彩球',   url: 'assets/models/prop-ball.glb',       h: 0.26, ang: 4.55, d: 1.00 }
  };
  const PROP_KEYS = ['snowman', 'reindeer', 'gnome', 'nutcracker', 'presents', 'wreath', 'bells', 'ball'];

  const SPEC = {
    ar: { treeH: 1.05, ringR: 0.43, snowN: 200, snowSpan: 0.56, snowH: 1.4, snowSize: 0.017, gifts: false, ledSize: 0.0135 },
    stage: { treeH: 2.15, ringR: 0.84, snowN: 680, snowSpan: 2.3, snowH: 3.3, snowSize: 0.028, gifts: true, ledSize: 0.030 }
  };

  /* ---------- utils ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hexCss(hex) { return '#' + ('000000' + hex.toString(16)).slice(-6); }

  /* ---------- canvas textures ---------- */
  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function texFromCanvas(c) {
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  function texGlow(size) {
    size = size || 128;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, 'rgba(255,255,255,0.72)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return texFromCanvas(c);
  }
  function texFlake(size) {
    size = size || 64;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    return texFromCanvas(c);
  }
  /* 六角雪花：主干 + 两侧枝杈 + 中心柔光 */
  function texSnowflake(size) {
    size = size || 128;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    x.translate(size / 2, size / 2);
    const R = size * 0.42;
    let g = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R * 0.55, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.96)'; x.lineCap = 'round';
    x.shadowColor = 'rgba(255,255,255,0.8)'; x.shadowBlur = size * 0.05;
    for (let i = 0; i < 6; i++) {
      x.save(); x.rotate(i * Math.PI / 3);
      x.lineWidth = Math.max(1.4, size * 0.055);
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -R); x.stroke();
      x.lineWidth = Math.max(1, size * 0.04);
      [[0.42, 0.26], [0.64, 0.22], [0.84, 0.15]].forEach(function (b) {
        const yy = -R * b[0], l = R * b[1];
        x.beginPath(); x.moveTo(0, yy); x.lineTo(l * 0.74, yy - l * 0.74);
        x.moveTo(0, yy); x.lineTo(-l * 0.74, yy - l * 0.74); x.stroke();
      });
      x.restore();
    }
    return texFromCanvas(c);
  }

  /* 星形柔光贴图：五角星 + 径向辉光 */
  function texStarGlow(size) {
    size = size || 256;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const cx = size / 2, cy = size / 2, R = size * 0.30;
    // 底层圆形光晕
    let g = x.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.16, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    // 五角星本体（带模糊光边）
    function path(rOut, rIn) {
      x.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? rOut : rIn;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath();
    }
    x.save();
    x.shadowColor = 'rgba(255,255,255,0.95)'; x.shadowBlur = size * 0.09;
    x.fillStyle = 'rgba(255,255,255,0.98)';
    path(R, R * 0.42); x.fill(); x.fill();
    x.restore();
    // 四向星芒
    x.globalCompositeOperation = 'lighter';
    const lg = x.createLinearGradient(cx - size * 0.48, cy, cx + size * 0.48, cy);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.55)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = lg; x.fillRect(cx - size * 0.48, cy - 1.6, size * 0.96, 3.2);
    const vg = x.createLinearGradient(cx, cy - size * 0.48, cx, cy + size * 0.48);
    vg.addColorStop(0, 'rgba(255,255,255,0)'); vg.addColorStop(0.5, 'rgba(255,255,255,0.5)'); vg.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = vg; x.fillRect(cx - 1.6, cy - size * 0.48, 3.2, size * 0.96);
    x.globalCompositeOperation = 'source-over';
    return texFromCanvas(c);
  }

  /* 圆形舞台光环：同心圆 + 刻度 + 虚线 + 光晕，白色绘制，靠材质颜色染色 */
  function texRing() {
    const S = 1024, c = makeCanvas(S, S), x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    const R = S / 2 - 6;
    // 光晕
    let g = x.createRadialGradient(0, 0, R * 0.3, 0, 0, R);
    g.addColorStop(0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.05)');
    g.addColorStop(0.8, 'rgba(255,255,255,0.26)');
    g.addColorStop(0.93, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
    // 外圈实线
    x.strokeStyle = 'rgba(255,255,255,0.95)'; x.lineWidth = 4;
    x.beginPath(); x.arc(0, 0, R * 0.905, 0, Math.PI * 2); x.stroke();
    // 刻度环
    for (let i = 0; i < 120; i++) {
      const a = i / 120 * Math.PI * 2;
      const long = i % 10 === 0, mid = i % 5 === 0;
      const r1 = R * 0.79, r2 = R * (long ? 0.885 : mid ? 0.86 : 0.838);
      x.strokeStyle = 'rgba(255,255,255,' + (long ? 0.85 : 0.45) + ')';
      x.lineWidth = long ? 3.5 : 2;
      x.beginPath(); x.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); x.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); x.stroke();
    }
    // 虚线环
    x.setLineDash([9, 15]); x.lineWidth = 3.2; x.strokeStyle = 'rgba(255,255,255,0.72)';
    x.beginPath(); x.arc(0, 0, R * 0.74, 0, Math.PI * 2); x.stroke();
    // 内圈实线
    x.setLineDash([]); x.lineWidth = 2.6; x.strokeStyle = 'rgba(255,255,255,0.58)';
    x.beginPath(); x.arc(0, 0, R * 0.67, 0, Math.PI * 2); x.stroke();
    // 内圈小菱形节点
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + Math.PI / 12;
      const px = Math.cos(a) * R * 0.67, py = Math.sin(a) * R * 0.67;
      x.save(); x.translate(px, py); x.rotate(a + Math.PI / 4);
      x.fillStyle = 'rgba(255,255,255,0.95)'; x.fillRect(-5, -5, 10, 10); x.restore();
    }
    // 中心淡光
    g = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.66);
    g.addColorStop(0, 'rgba(255,255,255,0.20)'); g.addColorStop(0.7, 'rgba(255,255,255,0.04)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R * 0.66, 0, Math.PI * 2); x.fill();
    const t = texFromCanvas(c);
    t.anisotropy = 8;
    return t;
  }

  /* 背景幕布（每次切主题重绘）
   * 画布 1280×2240 映射到 24×42 单位的大幕布；手机竖屏默认只看到中间约 260×540px 的一小块
   *（yaw ±0.62 / pitch ±0.24 时可见窗约 x∈[260,1020]、y∈[560,1830]），
   * 所以星点、星云、月亮都按这个“可视窗”来排布。点阵用 pattern 平铺，小屏也秒出。
   */
  function paintBackdrop(canvas, th) {
    const W = canvas.width, H = canvas.height, x = canvas.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, W, H);
    const hexRgb = function (n) { return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); };
    // 纵向渐变：可视窗内 上紫 → 中紫 → 深黑
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.bg[0]); g.addColorStop(0.30, th.bg[0]); g.addColorStop(0.60, th.bg[1]); g.addColorStop(0.84, th.bg[2]); g.addColorStop(1, '#000000');
    x.fillStyle = g; x.fillRect(0, 0, W, H);

    // 星云团（可视窗两侧，随视角倾斜进入画面）
    [[400, 860, 300, th.aurora[0], 0.085], [930, 1040, 320, th.aurora[1], 0.08], [640, 1000, 260, th.accent, 0.045]].forEach(function (b) {
      const nb = x.createRadialGradient(b[0], b[1], 0, b[0], b[1], b[2]);
      nb.addColorStop(0, 'rgba(' + hexRgb(b[3]) + ',' + b[4] + ')');
      nb.addColorStop(0.55, 'rgba(' + hexRgb(b[3]) + ',' + (b[4] * 0.32).toFixed(3) + ')');
      nb.addColorStop(1, 'rgba(' + hexRgb(b[3]) + ',0)');
      x.fillStyle = nb; x.fillRect(0, 0, W, H);
    });
    // 树后月晕
    const halo = x.createRadialGradient(640, 1210, 0, 640, 1210, 420);
    halo.addColorStop(0, 'rgba(' + th.flare + ',0.10)');
    halo.addColorStop(0.5, 'rgba(' + th.flare + ',0.04)');
    halo.addColorStop(1, 'rgba(' + th.flare + ',0)');
    x.fillStyle = halo; x.fillRect(0, 0, W, H);

    // 点阵（pattern 平铺：小圆点 + 半格错位，像星图坐标网）
    (function () {
      const T = 18, tile = makeCanvas(T * 2, T * 2), tc = tile.getContext('2d');
      tc.fillStyle = 'rgba(' + th.dot + ',0.17)';
      [[T * 0.5, T * 0.5], [T * 1.5, T * 1.5], [T * 1.5 - T * 2 + T * 2, T * 1.5]].forEach(function (p, i) {
        if (i === 1) return;
      });
      [[T * 0.5, T * 0.5], [T * 1.5, T * 1.5]].forEach(function (p) {
        tc.beginPath(); tc.arc(p[0], p[1], 0.95, 0, Math.PI * 2); tc.fill();
      });
      const pat = x.createPattern(tile, 'repeat');
      x.fillStyle = pat;
      x.fillRect(0, 0, W, H);
      // 上下渐隐（让点阵只在可视段清楚）
      const fadeTop = x.createLinearGradient(0, 420, 0, 760);
      fadeTop.addColorStop(0, th.bg[0]); fadeTop.addColorStop(1, 'rgba(0,0,0,0)');
      // 用 source-atop 无法只栅格化 pattern；直接叠一条与底色相同的渐变遮罩
      x.save();
      x.globalCompositeOperation = 'source-over';
      const topMask = x.createLinearGradient(0, 380, 0, 720);
      topMask.addColorStop(0, th.bg[0]); topMask.addColorStop(1, 'rgba(23,11,44,0)');
      x.restore();
      void fadeTop; void topMask;
    })();

    // 随机星星 + 十字星芒 + 星座连线（只排在可视窗及周边）
    const rnd = mulberry32(20241225);
    const starPts = [];
    const N = 560;
    for (let i = 0; i < N; i++) {
      const sx = 250 + rnd() * 780, sy = 560 + rnd() * 1290;
      const big = rnd() > 0.9;
      const a = 0.22 + rnd() * 0.62, r = big ? 1.9 + rnd() * 1.3 : 0.45 + rnd() * 0.95;
      starPts.push([sx, sy, a, big]);
      x.fillStyle = 'rgba(255,255,255,' + (a * (big ? 1 : 0.85)).toFixed(3) + ')';
      x.beginPath(); x.arc(sx, sy, r, 0, Math.PI * 2); x.fill();
      if (big) {
        const L = 5 + rnd() * 8;
        x.strokeStyle = 'rgba(' + th.flare + ',' + (a * 0.6).toFixed(3) + ')';
        x.lineWidth = 1.1;
        x.beginPath();
        x.moveTo(sx - L, sy); x.lineTo(sx + L, sy);
        x.moveTo(sx, sy - L); x.lineTo(sx, sy + L);
        x.stroke();
      }
    }
    // 星座连线
    x.lineWidth = 0.9;
    let lines = 0;
    for (let i = 0; i < starPts.length && lines < 22; i++) {
      for (let j = i + 1; j < Math.min(starPts.length, i + 10) && lines < 22; j++) {
        const a = starPts[i], b = starPts[j];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d > 34 && d < 120 && rnd() > 0.5) {
          x.strokeStyle = 'rgba(' + th.dot + ',' + (0.12 + rnd() * 0.16).toFixed(3) + ')';
          x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
          lines++;
        }
      }
    }

    // 右上角弯月（月牙 + 柔光）
    (function () {
      const mx = 714, my = 1156, mr = 21;
      const mg = x.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 6.0);
      mg.addColorStop(0, 'rgba(' + th.flare + ',0.17)');
      mg.addColorStop(0.45, 'rgba(' + th.flare + ',0.05)');
      mg.addColorStop(1, 'rgba(' + th.flare + ',0)');
      x.fillStyle = mg; x.beginPath(); x.arc(mx, my, mr * 6.0, 0, Math.PI * 2); x.fill();
      x.save();
      x.beginPath();
      x.arc(mx, my, mr, -Math.PI / 2, Math.PI / 2, false);
      x.ellipse(mx - mr * 0.22, my, mr * 0.76, mr * 0.97, 0, Math.PI / 2, -Math.PI / 2, true);
      x.closePath();
      x.fillStyle = 'rgba(255,245,214,0.95)';
      x.shadowColor = 'rgba(' + th.flare + ',0.9)';
      x.shadowBlur = mr * 0.5;
      x.fill();
      x.restore();
    })();

    // 底部渐隐，让幕布下方自然沉入夜色
    const fadeB = x.createLinearGradient(0, 1500, 0, H);
    fadeB.addColorStop(0, 'rgba(0,0,0,0)'); fadeB.addColorStop(0.55, 'rgba(0,0,0,0.55)'); fadeB.addColorStop(1, '#000000');
    const fadeB2 = x.createLinearGradient(0, 1500, 0, H);
    void fadeB2;
    x.save(); x.globalCompositeOperation = 'source-over'; x.fillStyle = fadeB; x.fillRect(0, 1500, W, H - 1500); x.restore();
  }
  function makeBackdropTex() {
    const c = makeCanvas(1280, 2240);
    paintBackdrop(c, THEMES.classic);
    return { canvas: c, tex: texFromCanvas(c) };
  }

  /* ---------- geometry helpers ---------- */
  function starShape(outer, inner) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 === 0) ? outer : inner;
      const a = Math.PI / 2 + i * Math.PI / 5;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) s.moveTo(px, py); else s.lineTo(px, py);
    }
    s.closePath();
    return s;
  }

  function buildFallbackTree(treeH) {
    // 模型加载失败时的程序化备胎：三层锥形松树
    const g = new THREE.Group();
    const layers = [
      { r: treeH * 0.27, h: treeH * 0.46, y: treeH * 0.24, c: 0x2c6e49 },
      { r: treeH * 0.215, h: treeH * 0.42, y: treeH * 0.46, c: 0x347d54 },
      { r: treeH * 0.155, h: treeH * 0.38, y: treeH * 0.70, c: 0x3f8c60 }
    ];
    layers.forEach(l => {
      const m = new THREE.Mesh(
        new THREE.ConeGeometry(l.r, l.h, 10, 2),
        new THREE.MeshStandardMaterial({ color: l.c, roughness: 0.85, metalness: 0.0, flatShading: true })
      );
      m.position.y = l.y;
      g.add(m);
    });
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(treeH * 0.035, treeH * 0.045, treeH * 0.16, 8),
      new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 })
    );
    trunk.position.y = treeH * 0.06;
    g.add(trunk);
    return g;
  }

  /* ---------- main factory ---------- */
  function create(opts) {
    opts = opts || {};
    const mode = opts.mode === 'ar' ? 'ar' : 'stage';
    const spec = SPEC[mode];
    const state = {
      themeName: opts.theme && THEMES[opts.theme] ? opts.theme : 'classic',
      snow: opts.snow !== false,
      autoRotate: !!opts.autoRotate,
      rotateSpeed: mode === 'stage' ? 0.22 : 0.12,
      pop: { t: 1, dur: 0.75 },
      time: 0
    };
    const world = { mode: mode, spec: spec, ready: false };

    const scene = new THREE.Scene();
    world.scene = scene;

    /* 相机（stage 用普通透视相机；ar 模式由外部传入 AR 相机） */
    const camera = opts.camera || new THREE.PerspectiveCamera(38, 1, 0.05, 80);
    world.camera = camera;
    let ornMats = null, aurora = null, shooting = null, sparkles = null, flakes = null, giftLight = null;
    const ledColorRef = { mat: null };
    const hangSprites = [];
    const bursts = [];
    let burstIdx = 0;

    /* ---------- 灯光 ---------- */
    const hemi = new THREE.HemisphereLight(0xbcd3ff, 0x2a2035, mode === 'ar' ? 0.8 : 0.42);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight(0xffffff, mode === 'ar' ? 0.5 : 0.16);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffe7c8, mode === 'ar' ? 1.2 : 1.35);
    key.position.set(2.2, 4.2, 3.4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 0.78);
    rim.position.set(-2.8, 2.4, -2.2);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, mode === 'ar' ? 0.35 : 0.22);
    fill.position.set(-1.5, 1.2, 3.0);
    scene.add(fill);
    world.lights = { hemi: hemi, ambient: ambient, key: key, rim: rim, fill: fill };

    /* ---------- 根节点 ---------- */
    const anchor = new THREE.Group();
    anchor.name = 'anchor';
    scene.add(anchor);
    world.anchor = anchor;

    // 树底暖光（照亮礼物与光环内侧）
    giftLight = new THREE.PointLight(THEMES[state.themeName].accent, 0.5, spec.ringR * 3.4, 2);
    giftLight.position.set(0, spec.treeH * 0.07, spec.ringR * 0.34);
    anchor.add(giftLight);

    /* ---------- 舞台：地面光晕 / 光环 / 霜面 ---------- */
    const gloTex = texGlow(128), flakeTex = texFlake(64), ringTex = texRing(), starGlowTex = texStarGlow(256), snowFlakeTex = texSnowflake(128);

    const groundGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.ringR * 4.6, spec.ringR * 4.6),
      new THREE.MeshBasicMaterial({
        map: gloTex, color: THEMES[state.themeName].accent, transparent: true, opacity: mode === 'ar' ? 0.22 : 0.42,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      })
    );
    groundGlow.rotation.x = -Math.PI / 2;
    groundGlow.position.y = 0.001;
    groundGlow.renderOrder = 1;
    anchor.add(groundGlow);

    const ringGroup = new THREE.Group();
    anchor.add(ringGroup);

    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex, color: THEMES[state.themeName].accent, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide
    });
    const ringOuter = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 2.12, spec.ringR * 2.12), ringMat);
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.y = 0.004;
    ringOuter.renderOrder = 3;
    ringGroup.add(ringOuter);

    const ringMat2 = ringMat.clone();
    ringMat2.opacity = 0.55;
    const ringInner = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 1.5, spec.ringR * 1.5), ringMat2);
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 0.006;
    ringInner.renderOrder = 4;
    ringGroup.add(ringInner);

    // 冷色霜面光斑
    const frostMat = new THREE.MeshBasicMaterial({
      map: gloTex, color: 0xa9c8ff, transparent: true, opacity: mode === 'ar' ? 0.14 : 0.30,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
    });
    const frost = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 1.75, spec.ringR * 1.75), frostMat);
    frost.rotation.x = -Math.PI / 2;
    frost.position.y = 0.002;
    frost.renderOrder = 2;
    anchor.add(frost);

    /* ---------- 树（旋转体） ---------- */
    const rotor = new THREE.Group();
    rotor.name = 'rotor';
    anchor.add(rotor);
    world.rotor = rotor;

    // 随树造型重建的挂饰层（彩球 / 灯串 / 挂饰 / 星星 / 树身饰物）
    const overlayRoot = new THREE.Group();
    overlayRoot.name = 'overlay';
    rotor.add(overlayRoot);
    // 礼物盒 / 场景好物（不随树旋转）
    const giftRoot = new THREE.Group();
    giftRoot.name = 'gifts';
    anchor.add(giftRoot);
    const propRoot = new THREE.Group();
    propRoot.name = 'props';
    anchor.add(propRoot);

    let treeH = spec.treeH;
    let treeBaseR = treeH * 0.27;
    const ornaments = [];
    const ledPointsRef = { mat: null };
    let starGroup = null, starGlow = null, starMat = null, starLight = null;
    let starInfo = null; // 模型自带星形：半径 R 与中心 (cx, cy, cz)

    function treeDef() { return TREES[state.treeId] || TREES[DEFAULT_TREE]; }
    function density() { const d = treeDef().density; return d == null ? 1 : d; }

    let profile = null; // 从网格顶点统计出的真实轮廓半径（按高度分桶）
    function computeProfile(root) {
      const BINS = 26, prof = new Float32Array(BINS);
      const v = new THREE.Vector3();
      root.updateMatrixWorld(true);
      root.traverse(function (o) {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        if (!pos) return;
        const step = Math.max(1, Math.floor(pos.count / 1600));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          const u = Math.max(0, Math.min(0.999, v.y / treeH));
          const b = Math.floor(u * BINS);
          const r = Math.sqrt(v.x * v.x + v.z * v.z);
          if (r > prof[b]) prof[b] = r;
        }
      });
      // 取相邻桶最大值并轻微平滑，避免凹口
      const smooth = new Float32Array(BINS);
      for (let i = 0; i < BINS; i++) {
        smooth[i] = Math.max(prof[i], prof[Math.max(0, i - 1)] * 0.94, prof[Math.min(BINS - 1, i + 1)] * 0.94);
      }
      for (let i = 1; i < BINS - 1; i++) prof[i] = (smooth[i - 1] + smooth[i] * 2 + smooth[i + 1]) / 4;
      profile = prof;
      treeBaseR = Math.max(prof[1] || 0, prof[2] || 0, treeH * 0.2);
    }
    function silhouetteR(u) {
      // u: 0(底) → 1(顶) 的外轮廓半径：优先用网格统计值，退化时用锥形近似
      if (!profile) return treeBaseR * Math.pow(Math.max(0.001, 1 - u), 0.95);
      const BINS = profile.length;
      const f = Math.max(0, Math.min(0.999, u)) * BINS - 0.5;
      const i0 = Math.max(0, Math.min(BINS - 1, Math.floor(f)));
      const i1 = Math.max(0, Math.min(BINS - 1, i0 + 1));
      const k = Math.max(0, Math.min(1, f - i0));
      return Math.max(0.0001, profile[i0] * (1 - k) + profile[i1] * k);
    }

    function buildOrnaments() {
      const rnd = mulberry32(777);
      const sphereGeo = new THREE.SphereGeometry(1, 12, 10);
      const mats = ORNAMENT_COLORS.map(c => new THREE.MeshStandardMaterial({
        color: c, roughness: 0.26, metalness: 0.1,
        emissive: new THREE.Color(c), emissiveIntensity: 0.16
      }));
      ornMats = mats;
      const dens = density();
      const count = Math.round((mode === 'ar' ? 34 : 76) * dens);
      for (let i = 0; i < count; i++) {
        const u = 0.07 + rnd() * 0.74;
        const a = rnd() * Math.PI * 2;
        const r = silhouetteR(u) * (0.86 + rnd() * 0.06);
        const rad = treeH * (0.0135 + rnd() * 0.009) * (i % 9 === 0 ? 1.28 : 1);
        const m = new THREE.Mesh(sphereGeo, mats[(i * 5 + Math.floor(rnd() * 4)) % mats.length]);
        m.position.set(Math.cos(a) * r, u * treeH, Math.sin(a) * r);
        m.scale.setScalar(rad);
        overlayRoot.add(m);
        ornaments.push(m);
      }
      // 灯串：沿树身螺旋的暖色光点
      const N = Math.round((mode === 'ar' ? 90 : 150) * Math.max(0.55, dens));
      const pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        const u = 0.06 + (i / N) * 0.9;
        const a = u * Math.PI * 2 * 5.2 + 0.7;
        const r = silhouetteR(u) * 1.03 + treeH * 0.012;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = u * treeH;
        pos[i * 3 + 2] = Math.sin(a) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: spec.ledSize, map: flakeTex, color: THEMES[state.themeName].star, transparent: true, opacity: 0.95,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false
      });
      const pts = new THREE.Points(geo, mat);
      overlayRoot.add(pts);
      ledPointsRef.mat = mat;
      ledPointsRef.pts = pts;

      // 彩色灯串（第二路：红 / 绿 / 金 / 冰蓝交替）
      const M = Math.round((mode === 'ar' ? 46 : 82) * Math.max(0.55, dens));
      const cpos = new Float32Array(M * 3), ccol = new Float32Array(M * 3);
      const pal = [[1.0, 0.36, 0.32], [0.45, 1.0, 0.58], [1.0, 0.84, 0.48], [0.45, 0.72, 1.0]];
      for (let i = 0; i < M; i++) {
        const u = 0.05 + (i / M) * 0.88;
        const a = u * Math.PI * 2 * 4.6 + 1.9;
        const r = silhouetteR(u) * 1.04 + treeH * 0.014;
        cpos[i * 3] = Math.cos(a) * r; cpos[i * 3 + 1] = u * treeH; cpos[i * 3 + 2] = Math.sin(a) * r;
        const c = pal[i % pal.length];
        ccol[i * 3] = c[0]; ccol[i * 3 + 1] = c[1]; ccol[i * 3 + 2] = c[2];
      }
      const cgeo = new THREE.BufferGeometry();
      cgeo.setAttribute('position', new THREE.BufferAttribute(cpos, 3));
      cgeo.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
      const cmat = new THREE.PointsMaterial({
        size: spec.ledSize * 0.82, map: flakeTex, vertexColors: true, transparent: true, opacity: 0.95,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false
      });
      const cpts = new THREE.Points(cgeo, cmat);
      overlayRoot.add(cpts);
      ledColorRef.mat = cmat;

      // 枝头挂饰：小星星 + 小雪花（始终面向相机的加色贴片，像挂着的小灯）
      const rnd2 = mulberry32(31337);
      const hCount = Math.round((mode === 'ar' ? 9 : 16) * Math.max(0.4, dens));
      for (let i = 0; i < hCount; i++) {
        const u = 0.14 + rnd2() * 0.56;
        const a = rnd2() * Math.PI * 2;
        const r = silhouetteR(u) * 1.03 + treeH * 0.012;
        const isFlake = i % 3 === 1;
        const smat = new THREE.SpriteMaterial({
          map: isFlake ? snowFlakeTex : starGlowTex,
          color: isFlake ? 0xcfe8ff : 0xffe9a8,
          transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
        });
        const sp = new THREE.Sprite(smat);
        sp.position.set(Math.cos(a) * r, u * treeH, Math.sin(a) * r);
        const sz = treeH * (isFlake ? 0.052 : 0.062);
        sp.scale.setScalar(sz);
        sp.userData.base = sz; sp.userData.ph = rnd2() * 6.283;
        overlayRoot.add(sp);
        hangSprites.push(sp);
      }
    }

    /* 手杖糖 / 金铃铛 / 树根蝴蝶结（挂在树上的小物） */
    function buildTreeJewelry() {
      // 糖杖条纹贴图
      const sc = makeCanvas(64, 128), sx = sc.getContext('2d');
      sx.fillStyle = '#f8f4ec'; sx.fillRect(0, 0, 64, 128);
      sx.strokeStyle = '#d8232a'; sx.lineWidth = 17;
      for (let i = -160; i < 220; i += 46) { sx.beginPath(); sx.moveTo(-12, i); sx.lineTo(76, i + 64); sx.stroke(); }
      const stripeTex = texFromCanvas(sc);
      stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
      const caneMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.32, metalness: 0.05, emissive: 0x2a1414, emissiveIntensity: 0.5 });
      const cr = treeH * 0.027, cTube = treeH * 0.0115, stemH = treeH * 0.1;
      const caneGeoHook = new THREE.TorusGeometry(cr, cTube, 8, 18, Math.PI * 1.15);
      const caneGeoStem = new THREE.CylinderGeometry(cTube, cTube, stemH, 8);
      [[0.88, 0.95, 0.16], [2.12, 0.88, -0.12]].forEach(function (d) {
        const g = new THREE.Group();
        const hook = new THREE.Mesh(caneGeoHook, caneMat);
        hook.position.set(-cr, stemH + cr * 0.0, 0);
        hook.rotation.z = Math.PI * 0.98;
        g.add(hook);
        const stem = new THREE.Mesh(caneGeoStem, caneMat);
        stem.position.set(0, stemH / 2, 0);
        g.add(stem);
        g.position.set(Math.cos(d[0]) * d[1] * spec.ringR, 0.004, Math.sin(d[0]) * d[1] * spec.ringR);
        g.rotation.y = d[2];
        anchor.add(g);
      });

      // 金铃铛（挂在树下层两侧）
      const bellMat = new THREE.MeshStandardMaterial({ color: 0xffc94d, metalness: 0.85, roughness: 0.26, emissive: 0x4a2f00, emissiveIntensity: 0.55 });
      [[0.95, 0.24], [-0.42 + Math.PI, 0.3]].forEach(function (d) {
        const a = d[0], u = d[1];
        const r = silhouetteR(u) * 1.03 + treeH * 0.012;
        const g = new THREE.Group();
        const ballR = treeH * 0.022;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(ballR, 12, 10), bellMat);
        ball.scale.set(1, 1.08, 1);
        g.add(ball);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(ballR * 0.95, ballR * 1.12, ballR * 0.32, 12), bellMat);
        rim.position.y = -ballR * 0.9;
        g.add(rim);
        const loop = new THREE.Mesh(new THREE.TorusGeometry(ballR * 0.34, ballR * 0.12, 6, 10), bellMat);
        loop.position.y = ballR * 1.14;
        g.add(loop);
        g.position.set(Math.cos(a) * r, u * treeH, Math.sin(a) * r);
        g.rotation.z = 0.18;
        overlayRoot.add(g);
      });

      // 树根前的红色蝴蝶结
      const bowMat = new THREE.MeshStandardMaterial({ color: 0xd8252a, roughness: 0.42, metalness: 0.05, emissive: 0x3a0a0c, emissiveIntensity: 0.6 });
      const bg = new THREE.Group();
      const R = treeH * 0.026, tb = treeH * 0.009;
      const l1 = new THREE.Mesh(new THREE.TorusGeometry(R, tb, 6, 14), bowMat);
      l1.scale.set(1.35, 0.82, 0.7); l1.position.x = -R * 1.05; l1.rotation.z = 0.35;
      const l2 = l1.clone(); l2.position.x = R * 1.05; l2.rotation.z = -0.35;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(tb * 1.6, 8, 8), bowMat);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(tb * 1.6, R * 2.2, tb * 0.9), bowMat);
      t1.position.set(-R * 0.45, -R * 1.25, 0); t1.rotation.z = 0.3;
      const t2 = t1.clone(); t2.position.x = R * 0.45; t2.rotation.z = -0.3;
      bg.add(l1); bg.add(l2); bg.add(knot); bg.add(t1); bg.add(t2);
      bg.position.set(0, treeH * 0.075, silhouetteR(0.075) * 1.02 + treeH * 0.012);
      overlayRoot.add(bg);
    }

    function buildStar() {
      const th = THEMES[state.themeName];
      starGroup = new THREE.Group();
      const own = !!(starInfo && starInfo.own);
      const R = (starInfo && starInfo.R) || treeH * 0.05;
      const si = starInfo || { R: R, cy: treeH * 1.0, cx: 0, cz: 0, own: false };

      // 星体：素材自带星形的只叠光晕；冷杉 / 雪松没有星 → 生成一颗实体发光五角星
      if (!own) {
        starMat = new THREE.MeshBasicMaterial({ color: th.star, toneMapped: false, side: THREE.DoubleSide, transparent: true, opacity: 0.98 });
        const flat = new THREE.Mesh(new THREE.ShapeGeometry(starShape(R, R * 0.42)), starMat);
        flat.position.z = 0.008;
        starGroup.add(flat);
        const solid = new THREE.Mesh(new THREE.ExtrudeGeometry(starShape(R * 0.64, R * 0.27), { depth: R * 0.24, bevelEnabled: false }), starMat);
        solid.geometry.center();
        solid.rotation.y = 0.58;
        starGroup.add(solid);
      }

      // 星形柔光贴图里星半径占 30%，sprite 缩放 = R / 0.30 时与实体星同大
      starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: starGlowTex, color: th.star, transparent: true, opacity: own ? 0.95 : 0.8, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false
      }));
      const glowSize = R / 0.3;
      starGlow.scale.setScalar(glowSize);
      starGlow.position.z = 0.012;
      starGlow.userData.base = glowSize;
      starGroup.add(starGlow);

      const glowMat2 = new THREE.SpriteMaterial({
        map: gloTex, color: th.accent, transparent: true, opacity: own ? 0.26 : 0.22, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false
      });
      const glow2 = new THREE.Sprite(glowMat2);
      glow2.scale.setScalar(R * 8.5);
      glow2.position.z = -0.03;
      starGroup.add(glow2);
      starGroup.userData.glow2 = glow2;

      // 点击命中代理（不可见球，不渲染，只给射线用）
      const pick = new THREE.Mesh(new THREE.SphereGeometry(R * 1.85, 8, 6), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
      pick.name = 'starPick';
      pick.visible = false;
      starGroup.add(pick);

      starGroup.position.set(si.cx || 0, si.cy, si.cz || 0);
      starGroup.userData.starR = R;
      overlayRoot.add(starGroup);

      starLight = new THREE.PointLight(th.star, 1.25, treeH * 2.4, 2);
      starLight.position.set(si.cx || 0, si.cy + R * 0.2, 0.3);
      overlayRoot.add(starLight);
    }

    function buildGifts() {
      if (!spec.gifts) return;
      const R = spec.ringR;
      const defs = [
        { a: 1.32, d: 0.93, w: 0.20, h: 0.16, dp: 0.18, c: 0xc9302a, rib: 0xffd27a },
        { a: 1.64, d: 0.82, w: 0.16, h: 0.13, dp: 0.16, c: 0x2a5fd0, rib: 0xffe9a8 },
        { a: 0.64, d: 0.86, w: 0.15, h: 0.115, dp: 0.15, c: 0xece6da, rib: 0xd8402f },
        { a: 0.30, d: 0.78, w: 0.14, h: 0.17, dp: 0.14, c: 0xf0b62e, rib: 0xc9302a },
        { a: 0.96, d: 0.78, w: 0.15, h: 0.12, dp: 0.14, c: 0xd6427a, rib: 0xffe9a8 }
      ];
      defs.forEach(function (d, i) {
        const g = new THREE.Group();
        const w = d.w * R, h = d.h * R, dp = d.dp * R;
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), new THREE.MeshStandardMaterial({ color: d.c, roughness: 0.55, metalness: 0.05 }));
        box.position.y = h / 2;
        g.add(box);
        const ribMat = new THREE.MeshStandardMaterial({ color: d.rib, roughness: 0.35, metalness: 0.35, emissive: new THREE.Color(d.rib).multiplyScalar(0.18) });
        const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.02, dp * 1.02), ribMat);
        r1.position.y = h / 2;
        g.add(r1);
        const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, dp * 0.16), ribMat);
        r2.position.y = h / 2;
        g.add(r2);
        // 蝴蝶结
        const bow1 = new THREE.Mesh(new THREE.TorusGeometry(w * 0.13, w * 0.045, 6, 12), ribMat);
        bow1.position.set(-w * 0.13, h + w * 0.02, 0); bow1.rotation.y = 0.5;
        const bow2 = bow1.clone(); bow2.position.x = w * 0.13;
        g.add(bow1); g.add(bow2);
        g.position.set(Math.cos(d.a) * d.d * R, 0.012, Math.sin(d.a) * d.d * R);
        g.rotation.y = (i * 0.7 + 0.3);
        g.userData.hit = 'gift'; g.userData.idx = i; g.userData.pop = 0;
        g.userData.baseY = g.position.y; g.userData.baseRotY = g.rotation.y;
        giftRoot.add(g);
      });
    }

    /* 雪：循环下落的 Points */
    let snow = null;
    function buildSnow() {
      const N = spec.snowN;
      const pos = new Float32Array(N * 3);
      const meta = { baseX: new Float32Array(N), baseZ: new Float32Array(N), y: new Float32Array(N), speed: new Float32Array(N), sway: new Float32Array(N), phase: new Float32Array(N) };
      const rnd = mulberry32(4242);
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.pow(rnd(), 0.62) * spec.snowSpan;
        meta.baseX[i] = Math.cos(a) * r;
        meta.baseZ[i] = Math.sin(a) * r;
        meta.y[i] = rnd() * spec.snowH;
        meta.speed[i] = 0.10 + rnd() * 0.22;
        meta.sway[i] = 0.35 + rnd() * 0.9;
        meta.phase[i] = rnd() * Math.PI * 2;
        pos[i * 3] = meta.baseX[i]; pos[i * 3 + 1] = meta.y[i]; pos[i * 3 + 2] = meta.baseZ[i];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: spec.snowSize, map: flakeTex, color: 0xfff6e8, transparent: true, opacity: 0.72,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false
      });
      snow = new THREE.Points(geo, mat);
      snow.frustumCulled = false;
      snow.renderOrder = 6;
      snow.userData.meta = meta;
      anchor.add(snow);
    }

    /* 背景幕布（仅裸眼 3D 舞台模式） */
    let backdrop = null;
    if (mode === 'stage') {
      const bt = makeBackdropTex();
      const mat = new THREE.MeshBasicMaterial({ map: bt.tex, depthWrite: false, toneMapped: false });
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(24, 42), mat);
      plane.position.set(0, 4.0, -7.2);
      plane.renderOrder = -10;
      scene.add(plane);
      backdrop = { canvas: bt.canvas, tex: bt.tex, mat: mat, plane: plane };

      // 3D 远景星点（视差层次）
      const N = 320, rnd = mulberry32(9090);
      const pos = new Float32Array(N * 3);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (rnd() - 0.5) * 26;
        pos[i * 3 + 1] = rnd() * 11 - 1.5;
        pos[i * 3 + 2] = -6.4 + rnd() * 2.6;
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const m2 = new THREE.PointsMaterial({
        size: 0.045, map: flakeTex, color: 0xffffff, transparent: true, opacity: 0.7,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false
      });
      const farStars = new THREE.Points(g2, m2);
      farStars.renderOrder = -5;
      scene.add(farStars);
      world.farStars = farStars;
    }

    /* ---------- 氛围特效：极光 / 流星 / 星尘旋绕 / 六角雪花 / 星尘爆裂 ---------- */
    function buildAurora() {
      if (mode !== 'stage') return;
      const th = THEMES[state.themeName];
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 1 },
          uC1: { value: new THREE.Color(th.aurora[0]) },
          uC2: { value: new THREE.Color(th.aurora[1]) }
        },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: [
          'uniform float uTime; uniform float uOpacity; uniform vec3 uC1; uniform vec3 uC2; varying vec2 vUv;',
          'void main(){',
          '  vec2 uv = vUv;',
          '  float t = uTime * 0.11;',
          '  float w = 0.52 + 0.085 * sin(uv.x * 8.0 + t * 1.3) + 0.04 * sin(uv.x * 17.0 - t * 2.1) + 0.02 * sin(uv.x * 33.0 + t * 3.0);',
          '  float d = uv.y - w;',
          '  float body = exp(-pow(d * 6.2, 2.0));',
          '  float ribs = 0.5 + 0.5 * sin(uv.x * 70.0 + 2.6 * sin(uv.x * 11.0 + t * 1.2) + t * 0.9);',
          '  float ribs2 = 0.5 + 0.5 * sin(uv.x * 26.0 - 1.7 * sin(uv.x * 6.0 - t * 0.8) + t * 0.5);',
          '  float ray = (0.22 + 0.78 * ribs * ribs) * (0.55 + 0.45 * ribs2);',
          '  float env = smoothstep(0.04, 0.24, uv.x) * (1.0 - smoothstep(0.76, 0.96, uv.x));',
          '  float a = body * ray * env * 0.95 * uOpacity;',
          '  vec3 col = mix(uC1, uC2, clamp(0.42 + d * 2.6 + 0.18 * sin(uv.x * 13.0 + t * 1.4), 0.0, 1.0));',
          '  gl_FragColor = vec4(col * (0.55 + 0.6 * ray), a);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 5.2), mat);
      mesh.position.set(0, 3.9, -6.9);
      mesh.renderOrder = -8;
      scene.add(mesh);
      aurora = { mesh: mesh, mat: mat };
    }

    function launchShooting() {
      const s = shooting;
      if (!s) return;
      const sx = -6.2 + Math.random() * 6.6, sy = 4.0 + Math.random() * 1.8;
      s.from.set(sx, sy, -6.2);
      s.to.set(sx + 3.8 + Math.random() * 2.4, sy - 1.9 - Math.random() * 1.1, -6.2);
      s.mesh.rotation.z = Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x);
      s.active = true; s.t = 0; s.dur = 0.9 + Math.random() * 0.5;
      s.mesh.position.copy(s.from);
      s.mesh.visible = true;
    }
    function buildShooting() {
      if (mode !== 'stage') return;
      const mat = new THREE.MeshBasicMaterial({
        map: gloTex, color: THEMES[state.themeName].star, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.2), mat);
      mesh.renderOrder = -7; mesh.visible = false; mesh.frustumCulled = false;
      scene.add(mesh);
      shooting = { mesh: mesh, mat: mat, active: false, t: 0, dur: 1.1, next: 2.4, from: new THREE.Vector3(), to: new THREE.Vector3() };
    }

    function buildSparkles() {
      const N = mode === 'ar' ? 34 : 60;
      const pos = new Float32Array(N * 3);
      const meta = { r: new Float32Array(N), a: new Float32Array(N), sp: new Float32Array(N), y: new Float32Array(N), vy: new Float32Array(N) };
      const rnd = mulberry32(1357);
      for (let i = 0; i < N; i++) {
        meta.r[i] = spec.ringR * (0.36 + rnd() * 0.6);
        meta.a[i] = rnd() * Math.PI * 2;
        meta.sp[i] = (0.32 + rnd() * 0.78) * (rnd() > 0.35 ? 1 : -1);
        meta.y[i] = rnd() * spec.treeH * 1.05;
        meta.vy[i] = 0.06 + rnd() * 0.16;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: mode === 'ar' ? 0.028 : 0.036, map: gloTex, color: THEMES[state.themeName].star, transparent: true, opacity: 0.75,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false; pts.renderOrder = 5;
      anchor.add(pts);
      sparkles = { pts: pts, mat: mat, meta: meta, N: N };
    }

    function buildFlakes() {
      const N = mode === 'ar' ? 26 : 64;
      const pos = new Float32Array(N * 3);
      const meta = { bx: new Float32Array(N), bz: new Float32Array(N), y: new Float32Array(N), sp: new Float32Array(N), sw: new Float32Array(N), ph: new Float32Array(N) };
      const rnd = mulberry32(8642);
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2, r = (0.25 + rnd() * 0.8) * spec.snowSpan;
        meta.bx[i] = Math.cos(a) * r; meta.bz[i] = Math.sin(a) * r;
        meta.y[i] = rnd() * spec.snowH;
        meta.sp[i] = 0.16 + rnd() * 0.22;
        meta.sw[i] = 0.5 + rnd() * 0.8;
        meta.ph[i] = rnd() * Math.PI * 2;
        pos[i * 3] = meta.bx[i]; pos[i * 3 + 1] = meta.y[i]; pos[i * 3 + 2] = meta.bz[i];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        size: mode === 'ar' ? 0.055 : 0.10, map: snowFlakeTex, color: THEMES[state.themeName].snow, transparent: true, opacity: 0.86,
        depthWrite: false, blending: THREE.NormalBlending, sizeAttenuation: true, toneMapped: false, alphaTest: 0.02
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false; pts.renderOrder = 7;
      anchor.add(pts);
      flakes = { pts: pts, mat: mat, meta: meta, N: N };
    }

    function buildBursts() {
      const N = 46;
      for (let s = 0; s < 3; s++) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
        const mat = new THREE.PointsMaterial({
          size: spec.treeH * 0.03, map: gloTex, color: THEMES[state.themeName].star, transparent: true, opacity: 0,
          depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false
        });
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false; pts.visible = false; pts.renderOrder = 9;
        scene.add(pts);
        bursts.push({ pts: pts, mat: mat, vel: new Float32Array(N * 3), life: 0, max: 1, N: N, active: false });
      }
    }

    function initEffects() {
      buildAurora();
      buildShooting();
      buildSparkles();
      buildFlakes();
      buildBursts();
      world.fx = { aurora: aurora, shooting: shooting, sparkles: sparkles, flakes: flakes, bursts: bursts };
    }

    /* 在任意世界坐标炸开一簇星尘（页面把点击点反投影到场景后调用） */
    world.spawnBurst = function (pos, colorHex) {
      if (!bursts.length) return;
      const b = bursts[burstIdx++ % bursts.length];
      const p = b.pts.geometry.attributes.position.array, v = b.vel;
      const spd = spec.treeH * 0.58;
      for (let i = 0; i < b.N; i++) {
        p[i * 3] = pos.x; p[i * 3 + 1] = pos.y; p[i * 3 + 2] = pos.z;
        const u = Math.random() * 2 - 1, th2 = Math.random() * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - u * u));
        const sp = (0.4 + Math.random() * 0.8) * spd;
        v[i * 3] = Math.cos(th2) * r * sp;
        v[i * 3 + 1] = (u * 0.72 + 0.45) * sp;
        v[i * 3 + 2] = Math.sin(th2) * r * sp;
      }
      b.pts.geometry.attributes.position.needsUpdate = true;
      b.max = b.life = 0.95 + Math.random() * 0.35;
      b.active = true; b.pts.visible = true;
      b.mat.color.setHex(colorHex || THEMES[state.themeName].star);
      b.mat.size = spec.treeH * 0.034;
    };

    /* 把模型自带的纯色贴图重绘：绿色区块→深松绿，黄色区块→暖金，棕色区块→暖褐 */
    function recolorAtlas(tex) {
      try {
        const img = tex.image;
        if (!img || !img.width || !img.height) return null;
        const w = img.width, h = img.height;
        const c = makeCanvas(w, h), x = c.getContext('2d');
        x.drawImage(img, 0, 0, w, h);
        const id = x.getImageData(0, 0, w, h), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          if (g > r + 10 && g > b + 10) {                 // 针叶 → 深松绿
            const k = g / 255;
            d[i] = Math.min(255, 20 + k * 44);
            d[i + 1] = Math.min(255, 70 + k * 78);
            d[i + 2] = Math.min(255, 42 + k * 46);
          } else if (r > 150 && g > 150 && b < 160) {     // 星星 → 暖金
            d[i] = 255;
            d[i + 1] = Math.min(255, 182 + (g - 150) * 0.55);
            d[i + 2] = Math.min(255, 64 + b * 0.42);
          } else if (r > g + 8 && g > b + 8) {            // 树干 → 暖褐
            d[i] = Math.min(255, r * 0.82);
            d[i + 1] = Math.min(255, g * 0.74);
            d[i + 2] = Math.min(255, b * 0.72);
          }
        }
        x.putImageData(id, 0, 0);
        const t = new THREE.CanvasTexture(c);
        t.flipY = false;                       // 与 glTF 贴图约定一致
        t.encoding = THREE.sRGBEncoding;
        t.anisotropy = 4;
        t.needsUpdate = true;
        return t;
      } catch (e) {
        return null;
      }
    }

    /* 从网格顶点里找出模型自带的顶部星形（顶部 22% 高度内、水平方向明显变宽的顶点簇） */
    function detectModelStar(root) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, cz = 0, n = 0;
      const v = new THREE.Vector3();
      root.updateMatrixWorld(true);
      root.traverse(function (o) {
        if (!o.isMesh) return;
        const pos = o.geometry.attributes.position;
        if (!pos) return;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
          if (v.y > treeH * 0.78) {
            if (v.x < minX) minX = v.x;
            if (v.x > maxX) maxX = v.x;
            if (v.y < minY) minY = v.y;
            if (v.y > maxY) maxY = v.y;
            cz += v.z; n++;
          }
        }
      });
      if (!n) return null;
      const width = maxX - minX;
      if (width < treeH * 0.10) return null;     // 没找到星形
      const R = width / 1.902;                   // 五角星包围盒宽 ≈ 1.902R
      return { R: R, cx: (minX + maxX) / 2, cy: maxY - R, cz: cz / n };
    }

    /* ---------- 素材：造型切换（GLB 缓存 + 按需加载） ---------- */
    const treeCache = {};
    let currentTreeModel = null;
    let treeToken = 0;

    function polishMaterials(root) {
      root.traverse(function (o) {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m) return;
          if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.anisotropy = 4; m.map.needsUpdate = true; }
          m.needsUpdate = true;
        });
      });
      return root;
    }

    /* 把任意 GLB 等比缩放到目标高度，底面贴 y=0、水平居中 */
    function fitModel(model, hTarget) {
      let box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const k = hTarget / (size.y || 1);
      model.scale.setScalar(k);
      box = new THREE.Box3().setFromObject(model);
      const c = box.getCenter(new THREE.Vector3());
      model.position.x -= c.x;
      model.position.z -= c.z;
      model.position.y -= box.min.y;
      return model;
    }

    function loadTreeAsset(id) {
      if (treeCache[id]) return treeCache[id];
      const def = TREES[id];
      treeCache[id] = new Promise(function (resolve) {
        if (!global.THREE.GLTFLoader || !def) { resolve(null); return; }
        new THREE.GLTFLoader().load(def.url, function (gltf) {
          const model = polishMaterials(fitModel(gltf.scene, treeH));
          if (def.legacyAtlas) {
            model.traverse(function (o) {
              if (!o.isMesh) return;
              const mats = Array.isArray(o.material) ? o.material : [o.material];
              mats.forEach(function (m) {
                const recolored = m.map ? recolorAtlas(m.map) : null;
                if (recolored) { m.map = recolored; m.color = new THREE.Color(0xffffff); }
                else if (m.map) m.color = new THREE.Color(0x4f7d5f);
                m.emissiveMap = m.map || null;
                m.emissive = new THREE.Color(0xffffff);
                m.emissiveIntensity = 0.10;
                m.roughness = 0.78;
                m.metalness = 0.0;
                m.needsUpdate = true;
              });
            });
          }
          resolve(model);
        }, undefined, function () { resolve(null); });
      });
      return treeCache[id];
    }

    function clearOverlay() {
      const kids = overlayRoot.children.slice();
      for (let i = 0; i < kids.length; i++) {
        const o = kids[i];
        overlayRoot.remove(o);
        o.traverse(function (c) {
          if ((c.isMesh || c.isPoints) && c.geometry && c.geometry.dispose) c.geometry.dispose();
          if (c.material) {
            const ms = Array.isArray(c.material) ? c.material : [c.material];
            ms.forEach(function (m) { if (m && m.dispose) m.dispose(); });
          }
        });
      }
      hangSprites.length = 0;
      ornaments.length = 0;
      ornMats = null;
      ledPointsRef.mat = null; ledPointsRef.pts = null;
      ledColorRef.mat = null;
      starGroup = null; starGlow = null; starMat = null; starLight = null;
    }

    function applyTree(id, first) {
      if (!TREES[id]) id = DEFAULT_TREE;
      const token = ++treeToken;
      state.treeId = id;
      return loadTreeAsset(id).then(function (model) {
        if (token !== treeToken) return false;
        if (currentTreeModel) rotor.remove(currentTreeModel);
        currentTreeModel = model || buildFallbackTree(treeH);
        polishMaterials(currentTreeModel);
        currentTreeModel.userData.hit = 'tree';
        rotor.add(currentTreeModel);
        anchor.updateMatrixWorld(true);
        computeProfile(currentTreeModel);
        const def = TREES[id];
        starInfo = def && def.ownStar ? detectModelStar(currentTreeModel) : null;
        if (starInfo) {
          starInfo.own = true;
          // 顶部 22% 的包围盒会把枝叶也算进来：把光晕半径压回合理范围，避免糊成一团白光
          starInfo.R = Math.min(starInfo.R, treeH * 0.062);
          starInfo.cy = Math.max(starInfo.cy, treeH * 0.965);
        }
        clearOverlay();
        buildOrnaments();
        buildStar();
        if (!def || !def.minimal) buildTreeJewelry();
        world.treeId = id; world.starInfo = starInfo; world.treeBaseR = treeBaseR;
        world.modelUsed = model ? 'glb' : 'procedural';
        retheme(false);
        if (!first) {
          startPop();
          if (global.U && U.toast) U.toast('圣诞树：' + def.label, 1500);
        }
        return true;
      });
    }
    world.setTree = function (id) { return applyTree(id); };

    /* ---------- 场景好物（可多选 GLB 道具） ---------- */
    const propCache = {}, propObjs = {};
    let propWanted = [];

    function loadProp(id) {
      if (propCache[id]) return propCache[id];
      const def = PROPS[id];
      propCache[id] = new Promise(function (resolve) {
        if (!global.THREE.GLTFLoader || !def) { resolve(null); return; }
        new THREE.GLTFLoader().load(def.url, function (g) { resolve(g.scene); }, undefined, function () { resolve(null); });
      });
      return propCache[id];
    }

    function placeProp(id, raw) {
      const def = PROPS[id];
      const wrap = new THREE.Group();
      wrap.add(polishMaterials(fitModel(raw.clone(true), def.h * treeH)));
      const ang = def.ang, d = (def.d || 1.0) * spec.ringR;
      wrap.position.set(Math.cos(ang) * d, 0.004, Math.sin(ang) * d);
      // 略向树心 / 镜头转一点，避免侧面
      wrap.rotation.y = U.clamp(-wrap.position.x / (spec.ringR * 1.7), -0.5, 0.5);
      wrap.userData.hit = 'prop'; wrap.userData.propId = id; wrap.userData.pop = 0;
      wrap.userData.baseY = wrap.position.y; wrap.userData.baseRotY = wrap.rotation.y; wrap.userData.baseScale = 1;
      propRoot.add(wrap);
      propObjs[id] = wrap;
    }

    function syncProps(ids) {
      propWanted = [];
      (ids || []).forEach(function (k) { if (PROPS[k] && propWanted.indexOf(k) < 0) propWanted.push(k); });
      Object.keys(propObjs).forEach(function (k) {
        if (propWanted.indexOf(k) < 0) { propRoot.remove(propObjs[k]); delete propObjs[k]; }
      });
      // 上了「礼物堆」大礼盒就收起程序化小礼物，避免前排放不下两拨盒子
      if (giftRoot) giftRoot.visible = propWanted.indexOf('presents') < 0;
      propWanted.forEach(function (k) {
        if (propObjs[k]) return;
        loadProp(k).then(function (raw) {
          if (!raw || propWanted.indexOf(k) < 0 || propObjs[k]) return;
          placeProp(k, raw);
        });
      });
      world.props = propWanted.slice();
    }
    world.setProps = syncProps;
    world.getProps = function () { return propWanted.slice(); };

    function animPops(root, dt, strength, hop) {
      const ch = root.children;
      for (let i = 0; i < ch.length; i++) {
        const g = ch[i], ud = g.userData;
        if (ud.pop == null || ud.pop <= 0) continue;
        ud.pop = Math.max(0, ud.pop - dt * 2.2);
        const k = 1 - ud.pop;
        const bump = Math.sin(k * Math.PI) * (1 - ud.pop * 0.15);
        g.position.y = (ud.baseY || 0) + bump * hop;
        g.scale.setScalar((ud.baseScale || 1) * (1 + bump * strength));
        g.rotation.y = (ud.baseRotY || 0) + bump * 0.4;
        if (ud.pop === 0) { g.position.y = ud.baseY || 0; g.scale.setScalar(ud.baseScale || 1); g.rotation.y = ud.baseRotY || 0; }
      }
    }

    /* ---------- 互动特效：许愿灯 / 地面烟花 / 树身摇晃 / 灯光秀 ---------- */
    const fx = { wob: 0, wobV: 0, flash: 0, starPop: 0, gust: 0, show: 0, showTick: 0, combo: 0, comboT: 0 };
    const rockets = [], lanterns = [];
    world.fxState = fx;
    world.debug = function () {
      let lit = 0, fly = 0, liveBurst = 0;
      for (let i = 0; i < lanterns.length; i++) if (lanterns[i].active) lit++;
      for (let i = 0; i < rockets.length; i++) if (rockets[i].active) fly++;
      for (let i = 0; i < bursts.length; i++) if (bursts[i].active) liveBurst++;
      return { lanTerns: lit, rockets: fly, bursts: liveBurst, props: Object.keys(propObjs), wob: fx.wob, gust: fx.gust, show: fx.show, flash: fx.flash, combo: fx.combo };
    };

    function buildRockets() {
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.SpriteMaterial({ map: gloTex, color: 0xffd58a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
        const sp = new THREE.Sprite(mat);
        sp.scale.setScalar(treeH * 0.09); sp.visible = false; sp.renderOrder = 9;
        anchor.add(sp);
        rockets.push({ sp: sp, mat: mat, active: false, t: 0, dur: 0.55, col: 0xffd166, from: new THREE.Vector3(), to: new THREE.Vector3() });
      }
    }
    function launchFirework(localPt) {
      let r = null;
      for (let i = 0; i < rockets.length; i++) if (!rockets[i].active) { r = rockets[i]; break; }
      if (!r) r = rockets[0];
      if (!r) return;
      r.from.set(localPt.x, 0.03, localPt.z);
      r.to.set(localPt.x * 0.72, treeH * (1.02 + Math.random() * 0.42), localPt.z * 0.72);
      r.active = true; r.t = 0; r.dur = 0.48 + Math.random() * 0.22;
      r.col = FIREWORK_COLORS[(Math.random() * FIREWORK_COLORS.length) | 0];
      r.mat.color.setHex(r.col);
      r.mat.opacity = 1; r.sp.visible = true;
      fx.gust = Math.max(fx.gust, 0.3);
    }

    function buildLanterns() {
      for (let i = 0; i < 5; i++) {
        const g = new THREE.Group();
        const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloTex, color: 0xffb05a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        aura.scale.setScalar(treeH * 0.36);
        const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloTex, color: 0xfff3cf, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        core.scale.setScalar(treeH * 0.09);
        g.add(aura); g.add(core);
        g.visible = false; g.renderOrder = 8;
        anchor.add(g);
        lanterns.push({ g: g, aura: aura, core: core, active: false, delay: 0, t: 0, dur: 4.6, x: 0, z: 0, y0: 0, ph: 0 });
      }
    }
    function spawnLantern(delay) {
      let l = null;
      for (let i = 0; i < lanterns.length; i++) if (!lanterns[i].active) { l = lanterns[i]; break; }
      if (!l) return;
      l.active = true; l.t = 0; l.delay = delay || 0; l.dur = 4.2 + Math.random() * 1.1;
      l.x = (Math.random() - 0.5) * spec.ringR * 0.8;
      l.z = (Math.random() - 0.5) * spec.ringR * 0.5;
      l.y0 = spec.treeH * (0.98 + Math.random() * 0.08);
      l.ph = Math.random() * 6.283;
      l.g.visible = false;
      l.g.position.set(l.x, l.y0, l.z);
    }

    world.showTime = function () {
      fx.show = 3.2; fx.showTick = 0; fx.flash = 1; fx.starPop = 1; fx.gust = Math.max(fx.gust, 0.85);
      return true;
    };
    world.gust = function () {
      fx.gust = 1; fx.flash = Math.max(fx.flash, 0.5);
      fx.wobV += (Math.random() > 0.5 ? 1 : -1) * 1.1;
      return true;
    };
    world.wishLantern = function () {
      for (let i = 0; i < 3; i++) spawnLantern(i * 0.5);
      fx.starPop = Math.max(fx.starPop, 0.8);
      return true;
    };

    /* ---------- 点击拾取：命中树 / 星星 / 礼物 / 好物 / 地面 / 天空 ---------- */
    const raycaster = new THREE.Raycaster();
    const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const _invM = new THREE.Matrix4(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
    const _camPos = new THREE.Vector3(), _rayTarget = new THREE.Vector3(), _rayDir = new THREE.Vector3();

    function ownerOf(o) {
      while (o) { if (o.userData && o.userData.hit) return o; o = o.parent; }
      return null;
    }

    function launchBurstWorld(p, colorHex) {
      world.spawnBurst(p.clone(), colorHex);
    }

    world.pick = function (nx, ny, cam) {
      cam = cam || camera;
      const out = { kind: 'sky', point: null, owner: null, local: null };
      // 自己拼射线，不用 Raycaster.setFromCamera：
      // AR 追踪模式下传给世界的是 AR.js 的裸 THREE.Camera（没有 isPerspectiveCamera 标记），
      // setFromCamera 会跳过透视分支导致射线留在原点；而且也不能调 cam.updateMatrixWorld，
      // 那会把 AR.js 直接写进 matrixWorld 的位姿覆盖掉。
      _camPos.setFromMatrixPosition(cam.matrixWorld);
      _rayTarget.set(nx, ny, 0.5).applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld);
      _rayDir.copy(_rayTarget).sub(_camPos).normalize();
      raycaster.ray.origin.copy(_camPos);
      raycaster.ray.direction.copy(_rayDir);
      raycaster.camera = cam;
      raycaster.near = 0; raycaster.far = Infinity;

      // 1) 星星（专属代理球）
      if (starGroup) {
        const sp = starGroup.getObjectByName('starPick');
        if (sp) {
          const hs = raycaster.intersectObject(sp, false);
          if (hs.length) { out.kind = 'star'; out.point = hs[0].point.clone(); return out; }
        }
      }
      // 2) 礼物盒
      if (giftRoot.children.length) {
        const hs = raycaster.intersectObjects(giftRoot.children, true);
        if (hs.length) {
          const o = ownerOf(hs[0].object);
          if (o && o.userData.hit === 'gift') { out.kind = 'gift'; out.owner = o; out.point = hs[0].point.clone(); return out; }
        }
      }
      // 3) 场景好物
      const pkeys = Object.keys(propObjs);
      if (pkeys.length) {
        const arr = [];
        for (let i = 0; i < pkeys.length; i++) arr.push(propObjs[pkeys[i]]);
        const hs = raycaster.intersectObjects(arr, true);
        if (hs.length) {
          const o = ownerOf(hs[0].object);
          if (o && o.userData.hit === 'prop') { out.kind = 'prop'; out.owner = o; out.point = hs[0].point.clone(); return out; }
        }
      }
      // 4) 圣诞树本体
      if (currentTreeModel) {
        const hs = raycaster.intersectObject(currentTreeModel, true);
        if (hs.length) { out.kind = 'tree'; out.point = hs[0].point.clone(); return out; }
      }
      // 5) 地面（光环内 → 放烟花） / 天空
      anchor.updateMatrixWorld(true);
      _invM.copy(anchor.matrixWorld).invert();
      const rayL = raycaster.ray.clone().applyMatrix4(_invM);
      const hitP = new THREE.Vector3();
      if (rayL.intersectPlane(_groundPlane, hitP)) {
        if (Math.sqrt(hitP.x * hitP.x + hitP.z * hitP.z) <= spec.ringR * 1.25) {
          out.kind = 'ground';
          out.local = hitP.clone();
          out.point = hitP.clone().applyMatrix4(anchor.matrixWorld);
          return out;
        }
      }
      // 天空：取到树附近距离处的点
      anchor.getWorldPosition(_v2);
      const d = Math.max(0.4, _camPos.distanceTo(_v2) * 0.85);
      out.point = raycaster.ray.at(d, new THREE.Vector3());
      return out;
    };

    function bumpCombo(kind) {
      if (kind === 'ground' || kind === 'sky') return;
      const now = performance.now();
      if (now - fx.comboT > 4200) fx.combo = 0;
      fx.comboT = now; fx.combo++;
      if (fx.combo >= 5 && fx.show <= 0) {
        fx.combo = 0;
        world.showTime();
        if (global.U && U.toast) U.toast('连击达成 · 极光灯光秀开始！', 2200);
      }
    }

    world.tap = function (nx, ny, cam) {
      const hit = world.pick(nx, ny, cam);
      const th = THEMES[state.themeName];
      bumpCombo(hit.kind);
      if (hit.kind === 'star') {
        fx.starPop = 1; fx.flash = Math.max(fx.flash, 1); fx.gust = Math.max(fx.gust, 0.35);
        if (starGroup) {
          starGroup.getWorldPosition(_v1);
          launchBurstWorld(_v1, th.star);
          launchBurstWorld(_v1, th.accent);
        }
      } else if (hit.kind === 'gift') {
        if (hit.owner) hit.owner.userData.pop = 1;
        fx.flash = Math.max(fx.flash, 0.6);
        if (hit.point) launchBurstWorld(hit.point, th.accent);
      } else if (hit.kind === 'prop') {
        if (hit.owner) hit.owner.userData.pop = 1;
        fx.wobV += (Math.random() > 0.5 ? 1 : -1) * 0.7;
        if (hit.point) launchBurstWorld(hit.point, th.star);
      } else if (hit.kind === 'tree') {
        fx.wobV += (nx >= 0 ? -1 : 1) * 2.4;
        fx.flash = Math.max(fx.flash, 0.85);
        fx.gust = Math.max(fx.gust, 0.55);
        if (hit.point) launchBurstWorld(hit.point, th.star);
      } else if (hit.kind === 'ground') {
        launchFirework(hit.local || _v1.set(0, 0, 0));
      } else if (hit.point) {
        launchBurstWorld(hit.point, th.star);
      }
      return hit;
    };

    /* ---------- 一次性搭景（不随树造型变化） ---------- */
    function initStatics() {
      buildGifts();
      buildSnow();
      buildRockets();
      buildLanterns();
      initEffects();
    }

    function defaultProps() {
      return mode === 'ar' ? ['snowman', 'reindeer'] : ['snowman', 'reindeer'];
    }

    world.readyPromise = applyTree(opts.tree && TREES[opts.tree] ? opts.tree : DEFAULT_TREE, true).then(function () {
      initStatics();
      syncProps(Array.isArray(opts.props) ? opts.props : defaultProps());
      world.ready = true;
      startPop();
      return world;
    });

    /* ---------- 主题（只换配色，不重画幕布） ---------- */
    function retheme(repaint) {
      const name = state.themeName, th = THEMES[name] || THEMES.classic;
      ringMat.color.setHex(th.accent);
      ringMat2.color.setHex(th.accent);
      groundGlow.material.color.setHex(th.accent);
      frostMat.color.setHex(th.frost);
      if (starMat) starMat.color.setHex(th.star);
      if (starGlow) {
        starGlow.material.color.setHex(th.star);
        const g2 = starGroup && starGroup.userData.glow2;
        if (g2) g2.material.color.setHex(th.accent);
      }
      if (world.farStars) world.farStars.material.color.setHex(th.farStar);
      if (starLight) starLight.color.setHex(th.star);
      if (snow) snow.material.color.setHex(th.snow);
      if (flakes) flakes.mat.color.setHex(th.snow);
      if (ledPointsRef.mat) ledPointsRef.mat.color.setHex(th.star);
      for (let i = 0; i < hangSprites.length; i++) {
        const isFlake = i % 3 === 1;
        hangSprites[i].material.color.setHex(isFlake ? (name === 'gold' ? 0xffe9c8 : name === 'rose' ? 0xffd6ef : 0xcfe8ff) : th.star);
      }
      if (sparkles) sparkles.mat.color.setHex(th.star);
      if (aurora) {
        aurora.mat.uniforms.uC1.value.setHex(th.aurora[0]);
        aurora.mat.uniforms.uC2.value.setHex(th.aurora[1]);
      }
      if (shooting) shooting.mat.color.setHex(th.star);
      if (giftLight) giftLight.color.setHex(th.accent);
      hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround);
      key.color.setHex(th.key); rim.color.setHex(th.rim);
      if (repaint && backdrop) {
        paintBackdrop(backdrop.canvas, th);
        backdrop.tex.needsUpdate = true;
      }
      world.themeName = name;
    }
    function applyTheme(name) {
      if (!THEMES[name]) return;
      state.themeName = name;
      retheme(true);
    }

    /* ---------- 动画 ---------- */
    function startPop() {
      state.pop.t = 0;
    }

    world.setTheme = applyTheme;
    world.cycleTheme = function () {
      const i = THEME_KEYS.indexOf(state.themeName);
      applyTheme(THEME_KEYS[(i + 1) % THEME_KEYS.length]);
      return THEME_KEYS[(i + 1) % THEME_KEYS.length];
    };
    world.setSnow = function (on) {
      state.snow = !!on;
      if (snow) snow.visible = state.snow;
    };
    world.setAutoRotate = function (on) { state.autoRotate = !!on; };
    world.popIn = startPop;

    const _v = new THREE.Vector3();
    world.update = function (dt, t, cam) {
      dt = Math.min(dt || 0.016, 0.05);
      state.time += dt;
      const th = THEMES[state.themeName];

      /* ---- 特效强度衰减 ---- */
      fx.flash = Math.max(0, fx.flash - dt * 2.4);
      fx.starPop = Math.max(0, fx.starPop - dt * 1.9);
      fx.gust = Math.max(0, fx.gust - dt * 0.85);
      let showK = 0;
      if (fx.show > 0) {
        fx.show = Math.max(0, fx.show - dt);
        showK = Math.min(1, fx.show / 0.45, (3.2 - fx.show) / 0.25);
        showK = Math.max(0, Math.min(1, showK));
        fx.showTick -= dt;
        if (fx.showTick <= 0) {
          fx.showTick = 0.24;
          const a = Math.random() * Math.PI * 2, rr = spec.ringR * (0.35 + Math.random() * 0.85);
          _v.set(Math.cos(a) * rr, treeH * (0.18 + Math.random() * 0.95), Math.sin(a) * rr).applyMatrix4(anchor.matrixWorld);
          world.spawnBurst(_v, FIREWORK_COLORS[(Math.random() * FIREWORK_COLORS.length) | 0]);
        }
      }

      /* ---- 出场：弹性放大 ---- */
      if (state.pop.t < 1) {
        state.pop.t = Math.min(1, state.pop.t + dt / state.pop.dur);
        const p = state.pop.t;
        const k = Math.max(0.001, 0.3 + 0.7 * U.easeOutBack(p));
        rotor.scale.setScalar(k);
        ringGroup.scale.setScalar(0.72 + 0.28 * U.easeOutCubic(p));
      }

      /* ---- 树体旋转 + 被点后的弹性摇晃 ---- */
      if (state.autoRotate) rotor.rotation.y += dt * (state.rotateSpeed + showK * 0.9);
      if (Math.abs(fx.wob) > 0.0004 || Math.abs(fx.wobV) > 0.0004) {
        fx.wobV += (-fx.wob * 52 - fx.wobV * 4.2) * dt;
        fx.wob += fx.wobV * dt;
        rotor.rotation.z = fx.wob * 0.05;
        rotor.rotation.x = fx.wob * 0.014;
      } else if (fx.wob !== 0 || fx.wobV !== 0) {
        fx.wob = 0; fx.wobV = 0; rotor.rotation.z = 0; rotor.rotation.x = 0;
      }

      /* ---- 星星：面向相机 + 呼吸 + 点击爆发 ---- */
      if (starGroup) {
        if (cam) starGroup.quaternion.copy(cam.quaternion);
        const R = starGroup.userData.starR || treeH * 0.05;
        const pulse = 1 + Math.sin(t * 3.1) * 0.07 + Math.sin(t * 7.3) * 0.025 + fx.flash * 0.18;
        if (starGlow) {
          starGlow.scale.setScalar(starGlow.userData.base * pulse * (1 + fx.starPop * 1.5));
          starGlow.material.rotation = Math.sin(t * 0.85) * 0.14 + fx.starPop * Math.sin(t * 14) * 0.4;
        }
        const g2 = starGroup.userData.glow2;
        if (g2) g2.scale.setScalar(R * 8.5 * (1 + 0.1 * Math.sin(t * 1.7 + 1) + fx.starPop * 1.3 + fx.flash * 0.3));
        if (starLight) starLight.intensity = 1.15 + Math.sin(t * 3.1) * 0.2 + fx.starPop * 2.6 + fx.flash * 0.5;
      }

      /* ---- 彩球 / 灯串 / 挂饰 ---- */
      if (ornMats) {
        for (let i = 0; i < ornMats.length; i++) {
          ornMats[i].emissiveIntensity = 0.14 + 0.2 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.05)) + fx.flash * 0.5
            + showK * 0.35 * Math.max(0, Math.sin(t * 9 + i * 1.9));
        }
      }
      if (ledPointsRef.mat) ledPointsRef.mat.opacity = Math.min(1, 0.72 + 0.26 * (0.5 + 0.5 * Math.sin(t * 2.4)) + 0.06 * Math.sin(t * 9.1) + fx.flash * 0.2 + showK * 0.2);
      if (ledColorRef.mat) ledColorRef.mat.opacity = Math.min(1, 0.62 + 0.34 * (0.5 + 0.5 * Math.sin(t * 3.0 + 1.4)) + fx.flash * 0.25);
      for (let i = 0; i < hangSprites.length; i++) {
        const hs = hangSprites[i], ph = hs.userData.ph;
        hs.material.opacity = Math.min(1, 0.5 + 0.42 * (0.5 + 0.5 * Math.sin(t * 2.7 + ph)) + fx.flash * 0.3);
        hs.scale.setScalar(hs.userData.base * (1 + 0.14 * Math.sin(t * 3.4 + ph)));
      }

      /* ---- 光环（灯光秀时加速） ---- */
      ringInner.rotation.z = -t * (0.28 + showK * 3.2) - fx.flash * 0.6;
      ringOuter.rotation.z = t * (0.06 + showK * 1.2);
      ringInner.material.opacity = Math.min(1, 0.55 + showK * 0.4 + fx.flash * 0.2);

      /* ---- 礼物盒 / 场景好物：被点后蹦一下 ---- */
      animPops(giftRoot, dt, 0.2, treeH * 0.05);
      animPops(propRoot, dt, 0.16, treeH * 0.065);

      /* ---- 落雪（柔光雪粒） ---- */
      if (snow && state.snow) {
        const gm = 1 + fx.gust * 2.6 + showK * 0.5;
        const meta = snow.userData.meta;
        const pos = snow.geometry.attributes.position.array;
        const N = meta.y.length, H = spec.snowH;
        for (let i = 0; i < N; i++) {
          meta.y[i] -= meta.speed[i] * gm * dt;
          if (meta.y[i] < -0.02) meta.y[i] = H;
          pos[i * 3] = meta.baseX[i] + Math.sin(t * meta.sway[i] + meta.phase[i]) * 0.075;
          pos[i * 3 + 1] = meta.y[i];
          pos[i * 3 + 2] = meta.baseZ[i] + Math.cos(t * meta.sway[i] * 0.7 + meta.phase[i]) * 0.05;
        }
        snow.geometry.attributes.position.needsUpdate = true;
        snow.material.size = spec.snowSize * (1 + fx.gust * 0.85);
        snow.material.opacity = Math.min(1, 0.72 + fx.gust * 0.24);
      }
      /* ---- 六角雪花 ---- */
      if (flakes) {
        flakes.pts.visible = state.snow;
        if (state.snow) {
          const gm2 = 1 + fx.gust * 2.2 + showK * 0.4;
          const m = flakes.meta, pos = flakes.pts.geometry.attributes.position.array, H = spec.snowH;
          for (let i = 0; i < flakes.N; i++) {
            m.y[i] -= m.sp[i] * gm2 * dt;
            if (m.y[i] < -0.05) m.y[i] = H + Math.random() * 0.2;
            pos[i * 3] = m.bx[i] + Math.sin(t * m.sw[i] + m.ph[i]) * 0.16;
            pos[i * 3 + 1] = m.y[i];
            pos[i * 3 + 2] = m.bz[i] + Math.cos(t * m.sw[i] * 0.8 + m.ph[i]) * 0.12;
          }
          flakes.pts.geometry.attributes.position.needsUpdate = true;
          flakes.mat.opacity = Math.min(1, 0.76 + 0.14 * Math.sin(t * 1.6) + fx.gust * 0.2);
        }
      }

      /* ---- 极光（仅舞台） ---- */
      if (aurora) {
        aurora.mat.uniforms.uTime.value = t;
        aurora.mat.uniforms.uOpacity.value = (0.78 + 0.22 * Math.sin(t * 0.6)) * (1 + 0.5 * showK) + fx.gust * 0.25;
      }
      /* ---- 流星（仅舞台） ---- */
      if (shooting) {
        const s = shooting;
        if (s.active) {
          s.t += dt;
          const k = s.t / s.dur;
          if (k >= 1) {
            s.active = false; s.mesh.visible = false; s.next = 1.8 + Math.random() * 3.8;
          } else {
            s.mesh.position.lerpVectors(s.from, s.to, k);
            s.mat.opacity = Math.sin(Math.PI * k) * 0.95;
            s.mesh.scale.set(2.4 + 1.4 * (1 - k), 1 + 0.4 * Math.sin(Math.PI * k), 1);
          }
        } else {
          s.next -= dt;
          if (s.next <= 0) launchShooting();
        }
      }
      /* ---- 旋绕星尘 ---- */
      if (sparkles) {
        const m = sparkles.meta, pos = sparkles.pts.geometry.attributes.position.array, H = spec.treeH * 1.08, N = sparkles.N;
        for (let i = 0; i < N; i++) {
          m.a[i] += m.sp[i] * dt * (1 + fx.gust * 1.6 + showK * 1.2);
          m.y[i] += m.vy[i] * dt;
          if (m.y[i] > H) m.y[i] = 0.02;
          const r = m.r[i] * (1 - 0.32 * (m.y[i] / H));
          pos[i * 3] = Math.cos(m.a[i]) * r;
          pos[i * 3 + 1] = m.y[i];
          pos[i * 3 + 2] = Math.sin(m.a[i]) * r;
        }
        sparkles.pts.geometry.attributes.position.needsUpdate = true;
        sparkles.mat.opacity = Math.min(1, 0.42 + 0.34 * (0.5 + 0.5 * Math.sin(t * 2.0)) + fx.flash * 0.3);
      }
      /* ---- 星尘爆裂 ---- */
      for (let i = 0; i < bursts.length; i++) {
        const b = bursts[i];
        if (!b.active) continue;
        b.life -= dt;
        if (b.life <= 0) { b.active = false; b.pts.visible = false; continue; }
        const p = b.pts.geometry.attributes.position.array, v = b.vel;
        for (let j = 0; j < b.N; j++) {
          v[j * 3 + 1] -= 1.35 * dt;
          v[j * 3] *= 0.986; v[j * 3 + 1] *= 0.986; v[j * 3 + 2] *= 0.986;
          p[j * 3] += v[j * 3] * dt; p[j * 3 + 1] += v[j * 3 + 1] * dt; p[j * 3 + 2] += v[j * 3 + 2] * dt;
        }
        b.pts.geometry.attributes.position.needsUpdate = true;
        const k = b.life / b.max;
        b.mat.opacity = Math.min(1, k * 1.7);
        b.mat.size = spec.treeH * (0.018 + 0.024 * k);
      }

      /* ---- 地面烟花：小火箭升空 → 炸开 ---- */
      for (let i = 0; i < rockets.length; i++) {
        const r = rockets[i];
        if (!r.active) continue;
        r.t += dt;
        const k = Math.min(1, r.t / r.dur);
        r.sp.position.lerpVectors(r.from, r.to, k);
        r.sp.scale.setScalar(treeH * (0.05 + 0.035 * Math.sin(k * Math.PI)));
        r.mat.opacity = 0.95;
        if (k >= 1) {
          r.active = false; r.sp.visible = false;
          _v.copy(r.to).applyMatrix4(anchor.matrixWorld);
          world.spawnBurst(_v, r.col);
          world.spawnBurst(_v, 0xffffff);
          fx.flash = Math.max(fx.flash, 0.55);
        }
      }

      /* ---- 许愿灯：从树顶升起、摇曳、淡出 ---- */
      for (let i = 0; i < lanterns.length; i++) {
        const l = lanterns[i];
        if (!l.active) continue;
        if (l.delay > 0) { l.delay -= dt; continue; }
        l.t += dt;
        const p = l.t / l.dur;
        if (p >= 1) { l.active = false; l.g.visible = false; continue; }
        l.g.visible = true;
        l.g.position.set(
          l.x + Math.sin(t * 0.8 + l.ph) * 0.14 * p * 3,
          l.y0 + (treeH * 1.9 + 1.4) * p * p + treeH * 0.12 * p,
          l.z + Math.cos(t * 0.6 + l.ph) * 0.08
        );
        const fade = Math.min(1, p * 9) * Math.pow(1 - p, 0.7);
        const flick = 0.88 + 0.12 * Math.sin(t * 9 + l.ph);
        l.aura.material.opacity = 0.72 * fade * flick;
        l.core.material.opacity = 0.95 * fade;
        l.aura.scale.setScalar(treeH * (0.34 + 0.06 * p));
        l.core.scale.setScalar(treeH * (0.085 + 0.02 * Math.sin(t * 11 + l.ph)));
      }

      if (giftLight) giftLight.intensity = (mode === 'ar' ? 0.3 : 0.5) + 0.12 * Math.sin(t * 2.0) + fx.flash * 0.35;
      if (world.farStars) world.farStars.material.opacity = 0.48 + 0.24 * Math.sin(t * 1.3);
    };

    world.getState = function () { return state; };
    world.tex = { glow: gloTex, flake: flakeTex, snowflake: snowFlakeTex };

    applyTheme(state.themeName);
    return world;
  }

  global.XmasScene = {
    THEMES: THEMES, THEME_KEYS: THEME_KEYS,
    TREES: TREES, TREE_KEYS: TREE_KEYS, DEFAULT_TREE: DEFAULT_TREE,
    PROPS: PROPS, PROP_KEYS: PROP_KEYS,
    create: create, hexCss: hexCss
  };
})(window);
