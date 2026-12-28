/* xmas-scene.js — 圣诞树 3D 世界（Three.js r128 UMD，H5 首页 / 裸眼 3D / 真实 AR 共用）
 * 素材（CC0，见 assets/models/CREDITS.md）：4 套可切换的圣诞树 GLB + 8 个可多选的场景好物 GLB
 *      + 6 个代码绘制的小景（雪地灯 / 路灯 / 木栅栏 / 雪橇 / 姜饼屋 / 企鹅一家，不用下载）
 * 渲染：程序化环境贴图（PMREM）给彩球 / 金属件真实反射、实时阴影落在雪地上、远山树线与雾把场景收进同一个冬夜
 * 叠加程序化特效：彩球 / 双路彩灯 / 星星 / 雪 / 光环舞台 / 极光 / 流星 / 星尘 / 烟花 / 许愿灯
 * 互动：点树摇晃 / 点星星爆发 / 点礼物拆盒 / 点道具弹跳 / 点地面放烟花 / 长按放许愿灯 / 甩动起雪 / 连击灯光秀 / 甩动旋转 / 自己挂装饰
 * 暴露 window.XmasScene = { THEMES, THEME_KEYS, TREES, TREE_KEYS, PROPS, PROP_KEYS, DECOR, create(opts) -> Promise<world> }
 */
(function (global) {
  'use strict';
  const THREE = global.THREE;

  /* ---------- 主题：同一个夜晚的四种情绪 ---------- */
  const THEMES = {
    classic: {
      label: '暖冬之夜', accent: 0xe9b65b, star: 0xfff0c6, snow: 0xfdf7ec,
      key: 0xffe3ba, rim: 0x86b6de, hemiSky: 0xa9cbe6, hemiGround: 0x1b2733,
      bg: ['#0a1824', '#122c3f', '#05090e'], dot: '236,214,170', flare: '255,228,176',
      aurora: [0x3fd0a8, 0x3a9fd6], farStar: 0xffffff, frost: 0xbcd6ea,
      ground: 0x6b8098, fog: 0x2a4252, treeLine: ['#1b3d50', '#0c1e2a'], led: [1.0, 0.62, 0.26],
      ornaments: [
        { c: 0xc8202a, m: 0.92, r: 0.14 }, { c: 0xe2a53c, m: 0.95, r: 0.13 }, { c: 0xf1ece2, m: 0.05, r: 0.09 },
        { c: 0x2f6b4f, m: 0.6, r: 0.18 }, { c: 0xc96a2e, m: 0.95, r: 0.18 }, { c: 0x9fd3e8, m: 0.05, r: 0.07 }
      ],
      env: { top: '#0d2231', horizon: '#27506a', ground: '#070b10', lights: [
        { x: 0.72, y: 0.34, s: 0.26, c: '#ffd696', a: 1 }, { x: 0.18, y: 0.42, s: 0.13, c: '#a8d4f0', a: 0.7 }, { x: 0.5, y: 0.5, s: 0.7, c: '#ffbf74', a: 0.18 }
      ] }
    },
    ice: {
      label: '极光冰蓝', accent: 0x9fdcff, star: 0xeef9ff, snow: 0xf2fbff,
      key: 0xeaf6ff, rim: 0x6f9cff, hemiSky: 0xbfe6ff, hemiGround: 0x0e1a2c,
      bg: ['#030d1c', '#0b2540', '#02060c'], dot: '170,220,255', flare: '200,238,255',
      aurora: [0x49e6c0, 0x5aa8ff], farStar: 0xd8f0ff, frost: 0xbfe9ff,
      ground: 0x7089a4, fog: 0x1c4468, treeLine: ['#154070', '#081f36'], led: [0.62, 0.84, 1.0],
      ornaments: [
        { c: 0xe6eef5, m: 0.96, r: 0.1 }, { c: 0xa9dcf5, m: 0.05, r: 0.06 }, { c: 0xf7fbff, m: 0.0, r: 0.5 },
        { c: 0xf0d9a6, m: 0.95, r: 0.14 }, { c: 0x2f6fd0, m: 0.1, r: 0.08 }, { c: 0x1f7f7a, m: 0.3, r: 0.16 }
      ],
      env: { top: '#06182c', horizon: '#164a78', ground: '#02060c', lights: [
        { x: 0.7, y: 0.32, s: 0.24, c: '#dff2ff', a: 1 }, { x: 0.22, y: 0.44, s: 0.14, c: '#8fe6ff', a: 0.8 }, { x: 0.5, y: 0.5, s: 0.7, c: '#7fb8ff', a: 0.16 }
      ] }
    },
    gold: {
      label: '香槟金', accent: 0xf0c070, star: 0xfff2d2, snow: 0xfff4e4,
      key: 0xffe6c2, rim: 0xffa86b, hemiSky: 0xffe0b8, hemiGround: 0x241408,
      bg: ['#140d07', '#2e1c0c', '#060302'], dot: '255,208,140', flare: '255,222,160',
      aurora: [0xffc06a, 0xff8a5c], farStar: 0xffe9c8, frost: 0xffd9a8,
      ground: 0x8a7358, fog: 0x4a3018, treeLine: ['#4a2e14', '#1c1108'], led: [1.0, 0.66, 0.3],
      ornaments: [
        { c: 0xf3d9a4, m: 0.96, r: 0.12 }, { c: 0xd9a441, m: 0.95, r: 0.16 }, { c: 0xfaf3e6, m: 0.05, r: 0.08 },
        { c: 0x1f5a40, m: 0.5, r: 0.16 }, { c: 0x7a1f2b, m: 0.6, r: 0.14 }, { c: 0xe08a2e, m: 0.2, r: 0.1 }
      ],
      env: { top: '#1a1008', horizon: '#5a3a16', ground: '#060302', lights: [
        { x: 0.72, y: 0.34, s: 0.26, c: '#ffe0a8', a: 1 }, { x: 0.2, y: 0.42, s: 0.12, c: '#ffb070', a: 0.6 }, { x: 0.5, y: 0.5, s: 0.7, c: '#ffb060', a: 0.2 }
      ] }
    },
    rose: {
      label: '莓果玫瑰', accent: 0xf0a0b8, star: 0xffe9ee, snow: 0xfff0f4,
      key: 0xffe0e6, rim: 0xff9fb0, hemiSky: 0xffc9d6, hemiGround: 0x2a0f1a,
      bg: ['#150813', '#381428', '#060206'], dot: '255,180,200', flare: '255,206,220',
      aurora: [0xff7aa8, 0xffb070], farStar: 0xffd6ef, frost: 0xffc2e6,
      ground: 0x80687a, fog: 0x4a2038, treeLine: ['#5e2140', '#240a16'], led: [1.0, 0.66, 0.74],
      ornaments: [
        { c: 0xe6a48c, m: 0.96, r: 0.13 }, { c: 0xf6c9d2, m: 0.05, r: 0.08 }, { c: 0xfbf0ee, m: 0.05, r: 0.07 },
        { c: 0x8c1d3a, m: 0.7, r: 0.14 }, { c: 0x5c2347, m: 0.4, r: 0.16 }, { c: 0xf3d9a4, m: 0.95, r: 0.13 }
      ],
      env: { top: '#1c0c1a', horizon: '#6a2448', ground: '#060206', lights: [
        { x: 0.72, y: 0.34, s: 0.24, c: '#ffd0dc', a: 1 }, { x: 0.2, y: 0.42, s: 0.12, c: '#ff9fb8', a: 0.7 }, { x: 0.5, y: 0.5, s: 0.7, c: '#ff8fb0', a: 0.18 }
      ] }
    }
  };
  const THEME_KEYS = ['classic', 'ice', 'gold', 'rose'];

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
    snowman:    { label: '雪人',     url: 'assets/models/prop-snowman.glb',    h: 0.38, ang: 2.50, d: 0.98 },
    reindeer:   { label: '驯鹿',     url: 'assets/models/prop-reindeer.glb',   h: 0.42, ang: 0.04, d: 1.00 },
    gnome:      { label: '小矮人',   url: 'assets/models/prop-gnome.glb',      h: 0.30, ang: 3.45, d: 1.00 },
    nutcracker: { label: '胡桃夹子', url: 'assets/models/prop-nutcracker.glb', h: 0.44, ang: 5.25, d: 1.00 },
    presents:   { label: '礼物堆',   url: 'assets/models/prop-presents.glb',   h: 0.30, ang: 1.28, d: 0.94 },
    wreath:     { label: '花环',     url: 'assets/models/prop-wreath.glb',     h: 0.30, ang: 3.92, d: 1.00 },
    bells:      { label: '金铃铛',   url: 'assets/models/prop-bells.glb',      h: 0.24, ang: 2.92, d: 1.00 },
    ball:       { label: '大彩球',   url: 'assets/models/prop-ball.glb',       h: 0.26, ang: 4.55, d: 1.00 },
    /* 下面 6 个是代码画的（见 PROP_BUILDERS），没有 url；rotY：自己定朝向（栅栏沿圆周摆） */
    lantern:   { label: '雪地灯',   code: 'lantern',  ang: 2.05, d: 0.86 },
    lamp:      { label: '路灯',     code: 'lamp',     ang: 5.75, d: 1.12 },
    fence:     { label: '木栅栏',   code: 'fence',    ang: 4.27, d: 1.35, rotY: function (ang) { return -ang - Math.PI / 2; } },
    sled:      { label: '雪橇',     code: 'sled',     ang: 1.75, d: 1.30 },
    house:     { label: '姜饼屋',   code: 'house',    ang: 3.50, d: 1.35 },
    penguins:  { label: '企鹅一家', code: 'penguins', ang: 0.70, d: 1.15 }
  };
  const PROP_KEYS = ['snowman', 'reindeer', 'gnome', 'nutcracker', 'presents', 'wreath', 'bells', 'ball', 'lantern', 'lamp', 'fence', 'sled', 'house', 'penguins'];

  /* 竖屏默认摆位（手机竖屏用）：好物贴着树干两侧摆。绕圈摆只在宽屏下好看：竖屏里树后面的会被树挡住、两侧的会被屏幕裁掉。
   * u：落点离画面中心多远（单位是光环在画面上的半径，负数在左）；v：落点在光环前沿之下多远（同上，负数在光环后面）；
   * k：大小（离镜头近会按透视放大，用它收回一些）；
   * side：这个摆位要画面半边留出几个光环半径（取景据此退远一点，树让出两侧）。
   * 用户拖过的以拖动为准（propDrag），这里的只管没拖过的 */
  /* 单位：r = 光环在画面上的半径。u：离画面中心多远（负数在左）；v：在光环前沿之下多远（负数在光环后面）。
   * 模型偏大的（屋子 / 企鹅 / 胡桃夹子）用 k 收一收。左边：栅栏最后，屋子贴着树，胡桃夹子在屋子前，企鹅和雪地灯在树根这头；
   * 右边：路灯最后，驯鹿贴着树，花环在驯鹿外侧，小矮人和雪橇在前面，雪人靠树根 */
  /* 单位：r = 光环在画面上的半径。u：离画面中心多远（负数在左）；v：在光环前沿之下多远（负数在光环后面）。
   * 模型偏大的（屋子 / 企鹅 / 胡桃夹子）用 k 收一收。左边：栅栏最后，屋子贴着树，胡桃夹子在屋子前，企鹅和雪地灯在树根这头；
   * 右边：路灯最后，驯鹿贴着树，花环在驯鹿外侧，小矮人和雪橇在前面，雪人靠树根 */
  const PORTRAIT_PROPS = {
    fence:      { u: -1.18, v: -0.72, k: 0.85, side: 1.6 },
    house:      { u: -1.02, v: 0.0, k: 0.62, side: 1.6 },
    nutcracker: { u: -1.26, v: 0.6, k: 0.62, side: 1.62 },
    lantern:    { u: -0.42, v: 0.42, k: 0.9, side: 0.9 },
    penguins:   { u: -0.72, v: 0.72, k: 0.68, side: 1.25 },
    ball:       { u: -0.12, v: 0.4, k: 0.7, side: 0.8 },
    lamp:       { u: 1.25, v: -0.6, side: 1.5 },
    reindeer:   { u: 0.86, v: -0.12, k: 0.7, side: 1.35 },
    wreath:     { u: 1.26, v: 0.08, k: 0.72, side: 1.65 },
    gnome:      { u: 1.26, v: 0.62, k: 0.72, side: 1.62 },
    sled:       { u: 0.98, v: 0.84, k: 0.8, side: 1.4 },
    snowman:    { u: 0.62, v: 0.36, k: 0.72, side: 1.1 },
    presents:   { u: 0.26, v: 0.7, k: 0.7, side: 0.9 },
    bells:      { u: 0.64, v: 0.9, k: 0.75, side: 1.0 }
  };

  /* ---------- 自己挂的装饰 ---------- */
  const DECOR = {
    ballRed:  { label: '红球' }, ballGold: { label: '金球' }, ballIce: { label: '冰蓝球' },
    star: { label: '星星' }, bell: { label: '铃铛' }, cane: { label: '糖杖' },
    bow: { label: '蝴蝶结' }, icicle: { label: '冰凌' }, snowflake: { label: '雪花' }
  };
  const DECOR_BALLS = { ballRed: { c: 0xc8202a, m: 0.92, r: 0.12 }, ballGold: { c: 0xe2a53c, m: 0.96, r: 0.12 }, ballIce: { c: 0xa9d8f0, m: 0.05, r: 0.05 } };
  const DECOR_MAX = 40;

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
  /* r128 的雾是在输出编码之后才混进画面的：远处被雾化的雪地实际显示成「雾色当线性值直接输出」，
   * 比色值本身暗得多。要和雪地远端接得上的背景（天幕地平线以下、远雪圆环）都得用这个颜色 */
  function fogOutCss(hex) {
    const c = new THREE.Color(hex).convertSRGBToLinear();
    return 'rgb(' + Math.round(c.r * 255) + ',' + Math.round(c.g * 255) + ',' + Math.round(c.b * 255) + ')';
  }
  function hexRgb(n) { return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
  function mixHex(a, b, t) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return 'rgb(' + Math.round(ar + (br - ar) * t) + ',' + Math.round(ag + (bg - ag) * t) + ',' + Math.round(ab + (bb - ab) * t) + ')';
  }
  function cssRgba(c, a) {
    const h = c.replace('#', '');
    return 'rgba(' + parseInt(h.slice(0, 2), 16) + ',' + parseInt(h.slice(2, 4), 16) + ',' + parseInt(h.slice(4, 6), 16) + ',' + a + ')';
  }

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

  /* 星形柔光贴图：五角星 + 径向辉光 + 四向星芒 */
  function texStarGlow(size) {
    size = size || 256;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const cx = size / 2, cy = size / 2, R = size * 0.30;
    let g = x.createRadialGradient(cx, cy, 0, cx, cy, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.16, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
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

  /* 舞台光环：雪地上的暖光池 + 一道细环 + 内侧虚线环。白色绘制，靠材质颜色染色 */
  function texRing() {
    const S = 1024, c = makeCanvas(S, S), x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    const R = S / 2 - 6;
    let g = x.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
    g.addColorStop(0, 'rgba(255,255,255,0.14)');
    g.addColorStop(0.62, 'rgba(255,255,255,0.06)');
    g.addColorStop(0.9, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.fill();
    // 细环的柔边
    x.strokeStyle = 'rgba(255,255,255,0.16)'; x.lineWidth = 14;
    x.beginPath(); x.arc(0, 0, R * 0.9, 0, Math.PI * 2); x.stroke();
    // 细环
    x.strokeStyle = 'rgba(255,255,255,0.92)'; x.lineWidth = 3;
    x.beginPath(); x.arc(0, 0, R * 0.9, 0, Math.PI * 2); x.stroke();
    // 内侧虚线环
    x.setLineDash([7, 20]); x.lineWidth = 2.6; x.strokeStyle = 'rgba(255,255,255,0.6)';
    x.beginPath(); x.arc(0, 0, R * 0.64, 0, Math.PI * 2); x.stroke();
    x.setLineDash([]); x.lineWidth = 1.6; x.strokeStyle = 'rgba(255,255,255,0.36)';
    x.beginPath(); x.arc(0, 0, R * 0.58, 0, Math.PI * 2); x.stroke();
    const t = texFromCanvas(c);
    t.anisotropy = 8;
    return t;
  }

  /* 雪地遮罩：以树为心的一圈不透明，向外渐隐；靠镜头的前景再压暗，形成暗角。远端保持不透明，让雾色与地平线衔接 */
  function texGroundMask(size) {
    size = size || 256;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const img = x.createImageData(size, size), d = img.data;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const u = (i + 0.5) / size, v = (j + 0.5) / size;        // 画布行 j=0（v=0）对应贴图 v=1，即远离镜头的一端
        const r = Math.hypot(u - 0.5, v - 0.5) / 0.5;
        const radial = r < 0.66 ? 1 : Math.max(0, 1 - (r - 0.66) / 0.3);
        const front = Math.min(1, Math.max(0, ((1 - v) - 0.2) / 0.3));
        const a = Math.round(255 * radial * (0.18 + 0.82 * front));
        const k = (j * size + i) * 4;
        d[k] = a; d[k + 1] = a; d[k + 2] = a; d[k + 3] = 255;
      }
    }
    x.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(c);
  }

  /* 柔边遮罩（白心黑边），给接触阴影用 */
  function texRadial(inner, outer, size) {
    size = size || 256;
    const c = makeCanvas(size, size), x = c.getContext('2d');
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(inner, 'rgba(255,255,255,1)');
    g.addColorStop(outer, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    return t;
  }

  /* 环形天幕的全景图（每次切主题重绘）
   * 画布贴在一圈圆柱的内壁上：横向绕一整圈（u = 0.5 正对默认镜头，也就是树的正后方），
   * 纵向从仰角 SKY_TOP 到 SKY_BOT、按世界高度线性分布，地平线落在 horizonY()。
   * 镜头能环视一圈，所以月亮、星云、树线都沿全周铺开，接缝处要首尾相接。
   * 星星不烘在这张图里（横向只有约 11px/度，会糊），单独用点云画，见 buildSky。 */
  const SKY_R = 20, SKY_TOP = 0.44, SKY_BOT = -0.14;
  const SKY_TAN = Math.tan(SKY_TOP) - Math.tan(SKY_BOT);
  function horizonY(H) { return Math.tan(SKY_TOP) / SKY_TAN * H; }
  function skyRow(H, elev) { return (Math.tan(SKY_TOP) - Math.tan(elev)) / SKY_TAN * H; }

  /* 全周的星表（固定种子）：点云和星座连线共用同一份坐标。az 从 +z 量起，和圆柱的 u 对齐 */
  function makeSkyStars() {
    const rnd = mulberry32(20241225), list = [];
    for (let i = 0; i < 3800; i++) {
      const az = rnd() * Math.PI * 2, e = 0.035 + Math.asin(rnd() * Math.sin(SKY_TOP - 0.05));
      list.push({ az: az, e: e, big: rnd() > 0.95, a: 0.2 + rnd() * 0.72, ph: rnd() * 6.283 });
    }
    return list;
  }

  /* 星座连线：从一颗星出发找 3°–9° 内最近的新星连过去，连成 3–5 颗的一串 */
  function constellationLinks(stars, count) {
    const rnd = mulberry32(4242), links = [];
    const dir = function (s) { return [Math.sin(s.az) * Math.cos(s.e), Math.sin(s.e), Math.cos(s.az) * Math.cos(s.e)]; };
    const pool = stars.filter(function (s) { return s.e > 0.08 && s.e < SKY_TOP - 0.06; });
    for (let c = 0; c < count; c++) {
      let cur = pool[Math.floor(rnd() * pool.length)], prev = null;
      for (let k = 0, n = 3 + Math.floor(rnd() * 3); k < n; k++) {
        let best = null, bestD = 0;
        const a = dir(cur);
        for (let j = 0; j < 260; j++) {                 // 随机抽样找近邻，不用全量两两比较
          const s = pool[Math.floor(rnd() * pool.length)];
          if (s === cur || s === prev) continue;
          const b = dir(s);
          const d = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
          if (d > 0.05 && d < 0.16 && (!best || d < bestD)) { best = s; bestD = d; }
        }
        if (!best) break;
        links.push([cur, best]);
        prev = cur; cur = best;
      }
    }
    return links;
  }

  function paintPine(x, cx, base, w, h) {
    for (let k = 0; k < 4; k++) {
      const t = k / 4;
      const tw = w * (1 - t * 0.6), th = h * (0.42 - t * 0.05), by = base - h * t * 0.46;
      x.moveTo(cx - tw / 2, by); x.lineTo(cx, by - th - h * 0.12); x.lineTo(cx + tw / 2, by); x.closePath();
    }
    x.rect(cx - w * 0.045, base - h * 0.1, w * 0.09, h * 0.1 + 2);
  }
  /* 树线沿全周铺一圈；靠近接缝的树在另一侧补画一遍 */
  function paintTreeRing(x, W, yBase, hMin, hMax, step, color, seed) {
    const rnd = mulberry32(seed), n = Math.round(W / step);
    x.fillStyle = color;
    x.beginPath();
    for (let i = 0; i < n; i++) {
      const h = hMin + rnd() * (hMax - hMin), w = step * (0.9 + rnd() * 0.5);
      const cx = (i + 0.5) * step + (rnd() - 0.5) * step * 0.5;
      paintPine(x, cx, yBase, w, h);
      if (cx - w < 0) paintPine(x, cx + W, yBase, w, h);
      if (cx + w > W) paintPine(x, cx - W, yBase, w, h);
    }
    x.fill();
  }
  function paintPanorama(canvas, th, stars) {
    const W = canvas.width, H = canvas.height, x = canvas.getContext('2d');
    const HZ = horizonY(H), PPD = H / SKY_TAN * (Math.PI / 180);     // 地平线附近的纵向像素 / 度
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    x.setLineDash([]);
    x.clearRect(0, 0, W, H);

    // 夜空：高处深 → 地平线处略亮并带一点主题色
    const c0 = parseInt(th.bg[0].slice(1), 16), c1 = parseInt(th.bg[1].slice(1), 16);
    const sky = x.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, th.bg[0]);
    sky.addColorStop(0.55, mixHex(c0, c1, 0.5));
    sky.addColorStop(1, mixHex(c1, th.accent, 0.07));
    x.fillStyle = sky; x.fillRect(0, 0, W, HZ);

    // 星云团：全周撒几处。画布横纵向像素密度不同，画的时候纵向拉一点补回来
    [[0.13, 0.40, 520, th.aurora[0], 0.075], [0.47, 0.27, 640, th.aurora[1], 0.07], [0.63, 0.58, 400, th.accent, 0.045], [0.84, 0.66, 460, th.aurora[0], 0.04]].forEach(function (b) {
      const cy = b[1] * HZ, r = b[2];
      [b[0] * W - W, b[0] * W, b[0] * W + W].forEach(function (cx) {
        if (cx + r < 0 || cx - r > W) return;
        x.save(); x.translate(cx, cy); x.scale(1, 1.3);
        const nb = x.createRadialGradient(0, 0, 0, 0, 0, r);
        nb.addColorStop(0, 'rgba(' + hexRgb(b[3]) + ',' + b[4] + ')');
        nb.addColorStop(0.55, 'rgba(' + hexRgb(b[3]) + ',' + (b[4] * 0.32).toFixed(3) + ')');
        nb.addColorStop(1, 'rgba(' + hexRgb(b[3]) + ',0)');
        x.fillStyle = nb; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill();
        x.restore();
      });
    });

    // 星座连线：很淡，只在大屏上细看才注意到
    x.lineWidth = 1.6; x.lineCap = 'round';
    const rndL = mulberry32(777);
    constellationLinks(stars, 16).forEach(function (lk) {
      const a = lk[0], b = lk[1];
      const ax = a.az / (Math.PI * 2) * W, ay = skyRow(H, a.e), by = skyRow(H, b.e);
      let dx = b.az / (Math.PI * 2) * W - ax;
      if (dx > W / 2) dx -= W;                       // 接缝两侧的星按最短的一段连
      if (dx < -W / 2) dx += W;
      x.strokeStyle = 'rgba(' + th.dot + ',' + (0.07 + rndL() * 0.08).toFixed(3) + ')';
      [-W, 0, W].forEach(function (off) {
        const x0 = ax + off, x1 = ax + dx + off;
        if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > W) return;
        x.beginPath(); x.moveTo(x0, ay); x.lineTo(x1, by); x.stroke();
      });
    });

    // 弯月：挂在默认镜头的右上方；转到树后面就看不到它
    (function () {
      // 圆柱上 u 比 0.5 小的一侧在默认镜头里是右边：月亮取在那里才是「右上角」
      const mx = (0.5 - 0.105 / (Math.PI * 2)) * W, my = skyRow(H, 0.215);
      const rx = 1.25 * W / 360, ry = 1.25 * PPD;
      x.save();
      x.translate(mx, my); x.scale(rx / ry, 1);       // 画成正圆，贴到圆柱上才不会被拉扁
      const mg = x.createRadialGradient(0, 0, ry * 0.4, 0, 0, ry * 6.5);
      mg.addColorStop(0, 'rgba(' + th.flare + ',0.18)');
      mg.addColorStop(0.45, 'rgba(' + th.flare + ',0.05)');
      mg.addColorStop(1, 'rgba(' + th.flare + ',0)');
      x.fillStyle = mg; x.beginPath(); x.arc(0, 0, ry * 6.5, 0, Math.PI * 2); x.fill();
      x.beginPath();
      x.arc(0, 0, ry, -Math.PI / 2, Math.PI / 2, false);
      x.ellipse(-ry * 0.22, 0, ry * 0.76, ry * 0.97, 0, Math.PI / 2, -Math.PI / 2, true);
      x.closePath();
      x.fillStyle = 'rgba(255,246,220,0.96)';
      x.shadowColor = 'rgba(' + th.flare + ',0.9)';
      x.shadowBlur = ry * 0.5;
      x.fill();
      x.restore();
    })();

    // 地平线薄雾
    const haze = x.createLinearGradient(0, HZ - 16 * PPD, 0, HZ);
    haze.addColorStop(0, 'rgba(' + th.dot + ',0)');
    haze.addColorStop(1, 'rgba(' + th.dot + ',0.10)');
    x.fillStyle = haze; x.fillRect(0, HZ - 16 * PPD, W, 16 * PPD);

    // 远山树线：两层（远层偏亮偏矮、近层更深），树脚正好接住 3D 雪地的远端
    paintTreeRing(x, W, HZ - 1.5, 0.9 * PPD, 1.7 * PPD, 0.68 * W / 360, th.treeLine[0], 7788);
    paintTreeRing(x, W, HZ + 2, 1.3 * PPD, 2.6 * PPD, 0.98 * W / 360, th.treeLine[1], 3344);

    // 树脚再压一层雾，和雪地接得柔一点
    const mist = x.createLinearGradient(0, HZ - 1.1 * PPD, 0, HZ + 3);
    mist.addColorStop(0, 'rgba(' + th.dot + ',0)');
    mist.addColorStop(1, 'rgba(' + th.dot + ',0.14)');
    x.fillStyle = mist; x.fillRect(0, HZ - 1.1 * PPD, W, 1.1 * PPD + 3);

    // 地平线以下：和雾化后的雪地同色的远雪，地面淡出的地方露出来就是这一块
    x.fillStyle = fogOutCss(th.fog); x.fillRect(0, HZ + 6, W, H - HZ - 6);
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
        new THREE.ConeGeometry(l.r, l.h, 12, 3),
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
    const renderer = opts.renderer || null;
    const perf = (global.U && U.perf) ? U.perf.cfg() : { shadow: 1024, particles: 1 };
    let quality = { shadow: mode === 'ar' ? 0 : perf.shadow, particles: perf.particles };
    const state = {
      themeName: opts.theme && THEMES[opts.theme] ? opts.theme : 'classic',
      snow: opts.snow !== false,
      autoRotate: !!opts.autoRotate,
      rotateSpeed: mode === 'stage' ? 0.22 : 0.12,
      pop: { t: 1, dur: 0.75 },
      time: 0,
      decorMode: false,
      decorType: 'ballRed'
    };
    const world = { mode: mode, spec: spec, ready: false };

    const scene = new THREE.Scene();
    world.scene = scene;

    /* 相机（stage 用普通透视相机；ar 模式由外部传入 AR 相机） */
    const camera = opts.camera || new THREE.PerspectiveCamera(38, 1, 0.05, 80);
    world.camera = camera;
    let ornMats = [], aurora = null, shooting = null, sparkles = null, flakes = null, giftLight = null;
    let ledWarm = null, ledColor = null, groundSparkles = null;
    const hangSprites = [];
    const bursts = [];
    let burstIdx = 0;

    /* ---------- 灯光：暖主光 + 冷轮廓光 + 半球底光，彩球 / 金属件靠环境贴图吃反射 ---------- */
    const hemi = new THREE.HemisphereLight(0xbcd3ff, 0x2a2035, mode === 'ar' ? 0.8 : 0.42);
    scene.add(hemi);
    const ambient = new THREE.AmbientLight(0xffffff, mode === 'ar' ? 0.5 : 0.14);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffe7c8, mode === 'ar' ? 1.2 : 1.0);
    key.position.set(3.2, 3.6, 2.0);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fb4ff, 0.86);
    rim.position.set(-2.8, 2.4, -2.2);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffffff, mode === 'ar' ? 0.35 : 0.18);
    fill.position.set(-1.5, 1.2, 3.0);
    scene.add(fill);
    world.lights = { hemi: hemi, ambient: ambient, key: key, rim: rim, fill: fill };

    if (mode === 'stage' && renderer) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    function applyShadow() {
      if (mode !== 'stage') return;
      const S = quality.shadow | 0;
      key.castShadow = S > 0;
      if (S > 0) {
        key.shadow.mapSize.set(S, S);
        const ext = spec.ringR * 2.6;
        key.shadow.camera.near = 0.5; key.shadow.camera.far = 16;
        key.shadow.camera.left = -ext; key.shadow.camera.right = ext;
        key.shadow.camera.top = ext; key.shadow.camera.bottom = -ext;
        key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
        key.shadow.camera.updateProjectionMatrix();
        if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
      }
    }
    applyShadow();

    /* ---------- 环境贴图（PMREM）：夜空渐变 + 两三块柔光源，给亮面材质真实的高光与反射 ---------- */
    let pmrem = null, envRT = null;
    function applyEnv() {
      if (!renderer || !THREE.PMREMGenerator) return;
      const e = THEMES[state.themeName].env;
      const c = makeCanvas(256, 128), x = c.getContext('2d');
      const g = x.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, e.top); g.addColorStop(0.5, e.horizon); g.addColorStop(0.53, e.ground); g.addColorStop(1, e.ground);
      x.fillStyle = g; x.fillRect(0, 0, 256, 128);
      e.lights.forEach(function (l) {
        const r = l.s * 128;
        const rg = x.createRadialGradient(l.x * 256, l.y * 128, 0, l.x * 256, l.y * 128, r);
        rg.addColorStop(0, cssRgba(l.c, l.a)); rg.addColorStop(0.4, cssRgba(l.c, l.a * 0.45)); rg.addColorStop(1, cssRgba(l.c, 0));
        x.fillStyle = rg; x.fillRect(0, 0, 256, 128);
      });
      const tex = new THREE.CanvasTexture(c);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      tex.encoding = THREE.sRGBEncoding;
      try {
        if (!pmrem) pmrem = new THREE.PMREMGenerator(renderer);
        const rt = pmrem.fromEquirectangular(tex);
        if (envRT) envRT.dispose();
        envRT = rt;
        scene.environment = rt.texture;
      } catch (err) { /* 环境贴图失败只影响反射，不影响运行 */ }
      tex.dispose();
    }

    /* ---------- 根节点 ---------- */
    const anchor = new THREE.Group();
    anchor.name = 'anchor';
    scene.add(anchor);
    world.anchor = anchor;

    // 树底暖光（照亮礼物、雪地与光环内侧）
    giftLight = new THREE.PointLight(THEMES[state.themeName].accent, mode === 'ar' ? 0.4 : 1.6, spec.ringR * (mode === 'ar' ? 3.4 : 3.6), 2);
    giftLight.position.set(0, spec.treeH * 0.05, spec.ringR * 0.3);
    anchor.add(giftLight);

    /* ---------- 贴图 ---------- */
    const gloTex = texGlow(128), flakeTex = texFlake(64), ringTex = texRing(), starGlowTex = texStarGlow(256), snowFlakeTex = texSnowflake(128);
    const maskTex = texGroundMask(256), shadowTex = texRadial(0.05, 0.9, 256);

    /* ---------- 舞台：雪地 / 光池 / 光环 / 接触阴影 ---------- */
    const groundGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.ringR * 4.6, spec.ringR * 4.6),
      new THREE.MeshBasicMaterial({
        map: gloTex, color: THEMES[state.themeName].accent, transparent: true, opacity: mode === 'ar' ? 0.2 : 0.34,
        depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false
      })
    );
    groundGlow.rotation.x = -Math.PI / 2;
    groundGlow.position.y = 0.012;
    groundGlow.renderOrder = 1;
    anchor.add(groundGlow);

    const ringGroup = new THREE.Group();
    anchor.add(ringGroup);

    const ringMat = new THREE.MeshBasicMaterial({
      map: ringTex, color: THEMES[state.themeName].accent, transparent: true, opacity: 0.9,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false
    });
    const ringOuter = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 2.12, spec.ringR * 2.12), ringMat);
    ringOuter.rotation.x = -Math.PI / 2;
    ringOuter.position.y = 0.014;
    ringOuter.renderOrder = 3;
    ringGroup.add(ringOuter);

    const ringMat2 = ringMat.clone();
    ringMat2.opacity = 0.45;
    const ringInner = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 1.5, spec.ringR * 1.5), ringMat2);
    ringInner.rotation.x = -Math.PI / 2;
    ringInner.position.y = 0.016;
    ringInner.renderOrder = 4;
    ringGroup.add(ringInner);

    // 雪地（仅舞台）：接收实时阴影；远处由雾融进夜色
    let ground = null, farGround = null;
    if (mode === 'stage') {
      const gm = new THREE.MeshStandardMaterial({
        color: THEMES[state.themeName].ground, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.15,
        transparent: true, alphaMap: maskTex, toneMapped: false
      });
      ground = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 28, spec.ringR * 28), gm);
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      ground.renderOrder = -1;
      anchor.add(ground);
      // 雪地外面再铺一圈纯雾色的「远雪」：环视时地面要一直铺到天幕脚下，树线才不会悬空
      farGround = new THREE.Mesh(
        new THREE.RingGeometry(spec.ringR * 13, spec.ringR * 33, 48),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(THEMES[state.themeName].fog).convertSRGBToLinear().convertSRGBToLinear(), toneMapped: false, fog: false })
      );
      farGround.rotation.x = -Math.PI / 2;
      farGround.position.y = -0.01;
      farGround.renderOrder = -2;
      anchor.add(farGround);
      scene.fog = new THREE.Fog(THEMES[state.themeName].fog, spec.ringR * 9.6, spec.ringR * 17.4);
    } else {
      // AR：树落在真实桌面上，用一团柔和的接触阴影把它“压”在桌面上
      const sm = new THREE.MeshBasicMaterial({ map: shadowTex, color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false, fog: false });
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(spec.ringR * 2.9, spec.ringR * 2.9), sm);
      sh.rotation.x = -Math.PI / 2;
      sh.position.y = 0.004;
      sh.renderOrder = 0;
      anchor.add(sh);
    }

    /* ---------- 树（旋转体） ---------- */
    const rotor = new THREE.Group();
    rotor.name = 'rotor';
    anchor.add(rotor);
    world.rotor = rotor;

    // 随树造型重建的挂饰层（彩球 / 灯串 / 挂饰 / 星星 / 树身饰物）
    const overlayRoot = new THREE.Group();
    overlayRoot.name = 'overlay';
    rotor.add(overlayRoot);
    // 用户自己挂的装饰（不随造型重建）
    const decorRoot = new THREE.Group();
    decorRoot.name = 'decor';
    rotor.add(decorRoot);
    // 礼物盒 / 场景好物（不随树旋转）
    const giftRoot = new THREE.Group();
    giftRoot.name = 'gifts';
    anchor.add(giftRoot);
    const propRoot = new THREE.Group();
    propRoot.name = 'props';
    anchor.add(propRoot);

    let treeH = spec.treeH;
    let treeBaseR = treeH * 0.27;
    const ledRef = { geo: null, col: null, phase: null, N: 0, base: [1, 0.84, 0.58] };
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

    /* 彩球：按颜色分组做实例化（每种颜色一次绘制），釉面 / 玻璃面靠环境贴图吃高光 */
    const ornGeo = new THREE.SphereGeometry(1, 18, 12);
    const ornIndex = [];      // ornMats[i] 对应主题 ornaments[ornIndex[i]]
    function buildOrnaments() {
      const rnd = mulberry32(777);
      const defs = THEMES[state.themeName].ornaments;
      const dens = density();
      const count = Math.round((mode === 'ar' ? 34 : 76) * dens);
      const buckets = defs.map(function () { return []; });
      for (let i = 0; i < count; i++) {
        const u = 0.07 + rnd() * 0.74;
        const a = rnd() * Math.PI * 2;
        const r = silhouetteR(u) * (0.86 + rnd() * 0.06);
        const rad = treeH * (0.0145 + rnd() * 0.009) * (i % 9 === 0 ? 1.28 : 1);
        const k = (i * 5 + Math.floor(rnd() * 4)) % defs.length;
        buckets[k].push([Math.cos(a) * r, u * treeH, Math.sin(a) * r, rad]);
      }
      ornMats = []; ornIndex.length = 0;
      const m4 = new THREE.Matrix4();
      buckets.forEach(function (list, k) {
        if (!list.length) return;
        const d = defs[k];
        const mat = new THREE.MeshStandardMaterial({
          color: d.c, roughness: d.r, metalness: d.m, envMapIntensity: 1.3,
          emissive: new THREE.Color(d.c), emissiveIntensity: 0.05
        });
        const im = new THREE.InstancedMesh(ornGeo, mat, list.length);
        for (let i = 0; i < list.length; i++) {
          const o = list[i];
          m4.makeScale(o[3], o[3], o[3]);
          m4.setPosition(o[0], o[1], o[2]);
          im.setMatrixAt(i, m4);
        }
        im.instanceMatrix.needsUpdate = true;
        im.frustumCulled = false;
        overlayRoot.add(im);
        ornMats.push(mat); ornIndex.push(k);
      });
    }
    function recolorOrnaments() {
      const defs = THEMES[state.themeName].ornaments;
      for (let i = 0; i < ornMats.length; i++) {
        const d = defs[ornIndex[i]];
        if (!d) continue;
        ornMats[i].color.setHex(d.c);
        ornMats[i].emissive.setHex(d.c);
        ornMats[i].metalness = d.m; ornMats[i].roughness = d.r;
      }
    }

    /* 彩灯：暖白主串（亮芯 + 柔光晕两层，逐灯闪烁写进顶点色）+ 彩色副串 */
    function buildLeds() {
      const dens = Math.max(0.55, density());
      // 主串
      const N = Math.round((mode === 'ar' ? 90 : 150) * dens);
      const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), phase = new Float32Array(N);
      const rnd = mulberry32(2718);
      for (let i = 0; i < N; i++) {
        const u = 0.06 + (i / N) * 0.9;
        const a = u * Math.PI * 2 * 5.2 + 0.7;
        const r = silhouetteR(u) * 1.03 + treeH * 0.012;
        pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = u * treeH; pos[i * 3 + 2] = Math.sin(a) * r;
        phase[i] = rnd() * Math.PI * 2;
      }
      const posAttr = new THREE.BufferAttribute(pos, 3), colAttr = new THREE.BufferAttribute(col, 3);
      const gCore = new THREE.BufferGeometry(), gHalo = new THREE.BufferGeometry();
      gCore.setAttribute('position', posAttr); gCore.setAttribute('color', colAttr);
      gHalo.setAttribute('position', posAttr); gHalo.setAttribute('color', colAttr);
      const common = { map: flakeTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false };
      const coreMat = new THREE.PointsMaterial(Object.assign({ size: spec.ledSize * 0.82, opacity: 1 }, common));
      const haloMat = new THREE.PointsMaterial(Object.assign({ size: spec.ledSize * 2.6, opacity: 0.16 }, common));
      const core = new THREE.Points(gCore, coreMat), halo = new THREE.Points(gHalo, haloMat);
      core.frustumCulled = false; halo.frustumCulled = false;
      overlayRoot.add(core); overlayRoot.add(halo);
      ledWarm = { N: N, col: colAttr, phase: phase, core: coreMat, halo: haloMat };

      // 彩色副串
      const M = Math.round((mode === 'ar' ? 46 : 82) * dens);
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
        size: spec.ledSize * 0.78, map: flakeTex, vertexColors: true, transparent: true, opacity: 0.95,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
      });
      const cpts = new THREE.Points(cgeo, cmat);
      cpts.frustumCulled = false;
      overlayRoot.add(cpts);
      ledColor = cmat;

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
          transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false
        });
        const sp = new THREE.Sprite(smat);
        sp.position.set(Math.cos(a) * r, u * treeH, Math.sin(a) * r);
        const sz = treeH * (isFlake ? 0.044 : 0.05);
        sp.scale.setScalar(sz);
        sp.userData.base = sz; sp.userData.ph = rnd2() * 6.283;
        overlayRoot.add(sp);
        hangSprites.push(sp);
      }
    }

    /* 糖杖 / 金铃铛材质（树上小物与用户挂的装饰共用） */
    let caneMat = null, bellMat = null, bowMat = null, starSolidMat = null, iceMat = null, flakeSolidMat = null;
    function ensureJewelryMats() {
      if (caneMat) return;
      const sc = makeCanvas(64, 128), sx = sc.getContext('2d');
      sx.fillStyle = '#f8f4ec'; sx.fillRect(0, 0, 64, 128);
      sx.strokeStyle = '#d8232a'; sx.lineWidth = 17;
      for (let i = -160; i < 220; i += 46) { sx.beginPath(); sx.moveTo(-12, i); sx.lineTo(76, i + 64); sx.stroke(); }
      const stripeTex = texFromCanvas(sc);
      stripeTex.wrapS = stripeTex.wrapT = THREE.RepeatWrapping;
      caneMat = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.18, metalness: 0.05, envMapIntensity: 1.1, emissive: 0x2a1414, emissiveIntensity: 0.35 });
      bellMat = new THREE.MeshStandardMaterial({ color: 0xffc94d, metalness: 0.96, roughness: 0.16, envMapIntensity: 1.4, emissive: 0x4a2f00, emissiveIntensity: 0.4 });
      bowMat = new THREE.MeshStandardMaterial({ color: 0xd8252a, roughness: 0.38, metalness: 0.08, envMapIntensity: 0.9, emissive: 0x3a0a0c, emissiveIntensity: 0.5 });
      starSolidMat = new THREE.MeshStandardMaterial({ color: 0xffd98a, metalness: 0.78, roughness: 0.26, envMapIntensity: 1.3, emissive: new THREE.Color(0xffb347), emissiveIntensity: 1.15 });
      iceMat = new THREE.MeshStandardMaterial({ color: 0xd8efff, roughness: 0.14, metalness: 0.0, envMapIntensity: 1.3, emissive: new THREE.Color(0x6fb6ff), emissiveIntensity: 0.45 });
      flakeSolidMat = new THREE.MeshStandardMaterial({ color: 0xeaf7ff, metalness: 0.3, roughness: 0.22, envMapIntensity: 1.2, emissive: new THREE.Color(0xbfe6ff), emissiveIntensity: 0.7 });
    }

    /* 手杖糖 / 金铃铛 / 树根蝴蝶结（挂在树上的小物） */
    function buildTreeJewelry() {
      ensureJewelryMats();
      const cr = treeH * 0.027, cTube = treeH * 0.0115, stemH = treeH * 0.1;
      const caneGeoHook = new THREE.TorusGeometry(cr, cTube, 8, 18, Math.PI * 1.15);
      const caneGeoStem = new THREE.CylinderGeometry(cTube, cTube, stemH, 8);
      [[0.88, 0.95, 0.16], [2.12, 0.88, -0.12]].forEach(function (d) {
        const g = new THREE.Group();
        const hook = new THREE.Mesh(caneGeoHook, caneMat);
        hook.position.set(-cr, stemH + cr * 0.0, 0);
        hook.rotation.z = Math.PI * 0.98;
        hook.castShadow = true;
        g.add(hook);
        const stem = new THREE.Mesh(caneGeoStem, caneMat);
        stem.position.set(0, stemH / 2, 0);
        stem.castShadow = true;
        g.add(stem);
        g.position.set(Math.cos(d[0]) * d[1] * spec.ringR, 0.004, Math.sin(d[0]) * d[1] * spec.ringR);
        g.rotation.y = d[2];
        anchor.add(g);
      });

      // 金铃铛（挂在树下层两侧）
      [[0.95, 0.24], [-0.42 + Math.PI, 0.3]].forEach(function (d) {
        const a = d[0], u = d[1];
        const r = silhouetteR(u) * 1.03 + treeH * 0.012;
        const g = buildBell(treeH * 0.022, bellMat);
        g.position.set(Math.cos(a) * r, u * treeH, Math.sin(a) * r);
        g.rotation.z = 0.18;
        overlayRoot.add(g);
      });

      // 树根前的红色蝴蝶结
      const bg = new THREE.Group();
      const R = treeH * 0.026, tb = treeH * 0.009;
      const l1 = new THREE.Mesh(new THREE.TorusGeometry(R, tb, 8, 18), bowMat);
      l1.scale.set(1.35, 0.82, 0.7); l1.position.x = -R * 1.05; l1.rotation.z = 0.35; l1.castShadow = true;
      const l2 = l1.clone(); l2.position.x = R * 1.05; l2.rotation.z = -0.35;
      const knot = new THREE.Mesh(new THREE.SphereGeometry(tb * 1.6, 10, 8), bowMat);
      const t1 = new THREE.Mesh(new THREE.BoxGeometry(tb * 1.6, R * 2.2, tb * 0.9), bowMat);
      t1.position.set(-R * 0.45, -R * 1.25, 0); t1.rotation.z = 0.3;
      const t2 = t1.clone(); t2.position.x = R * 0.45; t2.rotation.z = -0.3;
      bg.add(l1); bg.add(l2); bg.add(knot); bg.add(t1); bg.add(t2);
      bg.position.set(0, treeH * 0.075, silhouetteR(0.075) * 1.02 + treeH * 0.012);
      overlayRoot.add(bg);
    }
    function buildBell(ballR, mat) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(ballR, 16, 12), mat);
      ball.scale.set(1, 1.08, 1);
      g.add(ball);
      const rimB = new THREE.Mesh(new THREE.CylinderGeometry(ballR * 0.95, ballR * 1.12, ballR * 0.32, 16), mat);
      rimB.position.y = -ballR * 0.9;
      g.add(rimB);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(ballR * 0.34, ballR * 0.12, 8, 14), mat);
      loop.position.y = ballR * 1.14;
      g.add(loop);
      return g;
    }

    function buildStar() {
      const th = THEMES[state.themeName];
      starGroup = new THREE.Group();
      const own = !!(starInfo && starInfo.own);
      const R = (starInfo && starInfo.R) || treeH * 0.05;
      const si = starInfo || { R: R, cy: treeH * 1.0, cx: 0, cz: 0, own: false };

      ensureJewelryMats();
      // 素材自带星形的只叠光晕；冷杉 / 雪松没有星 → 生成一颗实体发光五角星
      if (!own) {
        starMat = starSolidMat;
        const geo = new THREE.ExtrudeGeometry(starShape(R, R * 0.44), { depth: R * 0.26, bevelEnabled: true, bevelThickness: R * 0.05, bevelSize: R * 0.04, bevelSegments: 2 });
        geo.center();
        const solid = new THREE.Mesh(geo, starMat);
        solid.rotation.y = 0.5;
        starGroup.add(solid);
      }

      // 星形柔光贴图里星半径占 30%，sprite 缩放 = R / 0.30 时与实体星同大
      starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: starGlowTex, color: th.star, transparent: true, opacity: own ? 0.95 : 0.72, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, fog: false
      }));
      const glowSize = R / 0.3;
      starGlow.scale.setScalar(glowSize);
      starGlow.position.z = 0.012;
      starGlow.userData.base = glowSize;
      starGroup.add(starGlow);

      const glowMat2 = new THREE.SpriteMaterial({
        map: gloTex, color: th.accent, transparent: true, opacity: own ? 0.24 : 0.2, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, fog: false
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
        { a: 1.32, d: 0.93, w: 0.20, h: 0.16, dp: 0.18, c: 0xc9302a, rib: 0xe9b65b },
        { a: 1.64, d: 0.82, w: 0.16, h: 0.13, dp: 0.16, c: 0x2a5fd0, rib: 0xf3d9a4 },
        { a: 0.64, d: 0.86, w: 0.15, h: 0.115, dp: 0.15, c: 0xece6da, rib: 0xd8402f },
        { a: 0.30, d: 0.78, w: 0.14, h: 0.17, dp: 0.14, c: 0xf0b62e, rib: 0xc9302a },
        { a: 0.96, d: 0.78, w: 0.15, h: 0.12, dp: 0.14, c: 0xd6427a, rib: 0xf3d9a4 }
      ];
      defs.forEach(function (d, i) {
        const g = new THREE.Group();
        const w = d.w * R, h = d.h * R, dp = d.dp * R;
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, dp), new THREE.MeshStandardMaterial({ color: d.c, roughness: 0.42, metalness: 0.06, envMapIntensity: 0.8 }));
        box.position.y = h / 2;
        box.castShadow = true;
        g.add(box);
        const ribMat = new THREE.MeshStandardMaterial({ color: d.rib, roughness: 0.28, metalness: 0.55, envMapIntensity: 1.1, emissive: new THREE.Color(d.rib).multiplyScalar(0.12) });
        const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 1.02, dp * 1.02), ribMat);
        r1.position.y = h / 2;
        const r2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, h * 1.02, dp * 0.16), ribMat);
        r2.position.y = h / 2;
        g.add(r1); g.add(r2);
        // 蝴蝶结
        const bow1 = new THREE.Mesh(new THREE.TorusGeometry(w * 0.13, w * 0.045, 8, 16), ribMat);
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

    /* 雪：循环下落的 Points（细雪 + 大片六角雪花两层） */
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
        size: spec.snowSize * 0.78, map: flakeTex, color: 0xfff6e8, transparent: true, opacity: 0.6,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
      });
      snow = new THREE.Points(geo, mat);
      snow.frustumCulled = false;
      snow.renderOrder = 6;
      snow.userData.meta = meta;
      anchor.add(snow);
    }

    /* 环形天幕 + 全周星空（仅舞台）：镜头能绕树环视一圈，背景四面都得有 */
    let sky = null;
    if (mode === 'stage') {
      // 低配用小一半的天幕贴图：省 9MB 显存，首帧也画得快些
      const wide = !!(renderer && renderer.capabilities.maxTextureSize >= 4096) && !(global.U && U.perf && U.perf.tier() === 'low');
      const sc = makeCanvas(wide ? 4096 : 2048, wide ? 768 : 384);
      const stars = makeSkyStars();
      paintPanorama(sc, THEMES[state.themeName], stars);
      const st = texFromCanvas(sc);
      st.wrapS = THREE.RepeatWrapping;
      const wall = new THREE.Mesh(
        new THREE.CylinderGeometry(SKY_R, SKY_R, SKY_R * SKY_TAN, 72, 1, true),
        new THREE.MeshBasicMaterial({ map: st, side: THREE.BackSide, depthWrite: false, toneMapped: false, fog: false })
      );
      wall.position.y = SKY_R * (Math.tan(SKY_TOP) + Math.tan(SKY_BOT)) / 2;
      wall.renderOrder = -10;
      wall.frustumCulled = false;
      scene.add(wall);

      // 星星：小星一大组静态，亮星单独一组做闪烁；都贴在天幕内侧
      const groups = [[stars.filter(function (s) { return !s.big; }), 0.030], [stars.filter(function (s) { return s.big; }), 0.062]].map(function (def) {
        const list = def[0], pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3), r = SKY_R * 0.97;
        list.forEach(function (s, i) {
          pos[i * 3] = Math.sin(s.az) * Math.cos(s.e) * r; pos[i * 3 + 1] = Math.sin(s.e) * r; pos[i * 3 + 2] = Math.cos(s.az) * Math.cos(s.e) * r;
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        const p = new THREE.Points(g, new THREE.PointsMaterial({
          size: def[1], map: flakeTex, vertexColors: true, transparent: true, depthWrite: false,
          blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
        }));
        p.frustumCulled = false; p.renderOrder = -6;
        scene.add(p);
        return { list: list, col: col, pts: p };
      });
      sky = { canvas: sc, tex: st, stars: stars, small: groups[0], big: groups[1], base: new Float32Array(3) };
      world.sky = sky;
      world.farStars = groups[0].pts;
      paintSkyStars();
    }
    /* 星表按主题重新上色；r128 把颜色当线性值，先从 sRGB 转一次输出才不会偏亮 */
    function paintSkyStars(theme) {
      if (!sky) return;
      const c = new THREE.Color((theme || THEMES[state.themeName]).farStar).convertSRGBToLinear();
      sky.base[0] = c.r; sky.base[1] = c.g; sky.base[2] = c.b;
      [sky.small, sky.big].forEach(function (o) {
        o.list.forEach(function (s, i) { o.col[i * 3] = c.r * s.a; o.col[i * 3 + 1] = c.g * s.a; o.col[i * 3 + 2] = c.b * s.a; });
        o.pts.geometry.attributes.color.needsUpdate = true;
      });
    }
    if (mode === 'stage') {
      // 雪地上的细碎闪光：像雪粒反光
      const K = 150;
      const gpos = new Float32Array(K * 3), gcol = new Float32Array(K * 3);
      const gmeta = { sp: new Float32Array(K), ph: new Float32Array(K) };
      const rnd3 = mulberry32(5150);
      for (let i = 0; i < K; i++) {
        const a = rnd3() * Math.PI * 2, r = spec.ringR * (0.35 + Math.pow(rnd3(), 0.7) * 2.1);
        gpos[i * 3] = Math.cos(a) * r; gpos[i * 3 + 1] = 0.02; gpos[i * 3 + 2] = Math.sin(a) * r;
        gmeta.sp[i] = 0.8 + rnd3() * 2.4; gmeta.ph[i] = rnd3() * 6.283;
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(gpos, 3));
      gg.setAttribute('color', new THREE.BufferAttribute(gcol, 3));
      const gmat = new THREE.PointsMaterial({
        size: spec.treeH * 0.016, map: gloTex, vertexColors: true, transparent: true, opacity: 0.9,
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
      });
      groundSparkles = { pts: new THREE.Points(gg, gmat), col: gg.attributes.color, meta: gmeta, N: K };
      groundSparkles.pts.frustumCulled = false; groundSparkles.pts.renderOrder = 2;
      anchor.add(groundSparkles.pts);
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
          // ax 是绕一圈的弧长：所有频率都取整数倍，接缝处首尾相接
          '  float ax = vUv.x * 6.2831853;',
          '  float t = uTime * 0.11;',
          '  float w = 0.56 + 0.085 * sin(ax * 24.0 + t * 1.3) + 0.04 * sin(ax * 51.0 - t * 2.1) + 0.02 * sin(ax * 100.0 + t * 3.0);',
          '  float d = vUv.y - w;',
          '  float body = exp(-pow(d * 6.2, 2.0));',
          '  float ribs = 0.5 + 0.5 * sin(ax * 210.0 + 2.6 * sin(ax * 33.0 + t * 1.2) + t * 0.9);',
          '  float ribs2 = 0.5 + 0.5 * sin(ax * 78.0 - 1.7 * sin(ax * 18.0 - t * 0.8) + t * 0.5);',
          '  float ray = (0.22 + 0.78 * ribs * ribs) * (0.55 + 0.45 * ribs2);',
          '  float lobe = 0.5 - 0.5 * cos(ax);',
          '  float env = 0.28 + 0.72 * lobe * lobe;',
          '  float a = body * ray * env * 0.62 * uOpacity * smoothstep(0.0, 0.3, vUv.y);',   // 下沿淡出：小景全开、镜头拉远时顶上只余一层薄纱
          '  vec3 col = mix(uC1, uC2, clamp(0.42 + d * 2.6 + 0.18 * sin(ax * 39.0 + t * 1.4), 0.0, 1.0));',
          '  gl_FragColor = vec4(col * (0.55 + 0.6 * ray), a);',
          '}'
        ].join('\n'),
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, side: THREE.BackSide
      });
      // 环带：lobe 在树的正后方（ax = π）最大，对面淡一些但不消失
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(SKY_R * 0.965, SKY_R * 0.965, 7.4, 96, 1, true), mat);
      mesh.position.set(0, 9.9, 0);               // 比默认镜头的视野上沿再高一些：平视看不到，抬头才看得到整条
      mesh.renderOrder = -8;
      mesh.frustumCulled = false;
      scene.add(mesh);
      aurora = { mesh: mesh, mat: mat };
    }

    /* 流星挂在一个可旋转的组里：换方位只要转组，轨迹始终在组内的同一块平面上算 */
    const _fw = new THREE.Vector3();
    function launchShooting(cam) {
      const s = shooting;
      if (!s) return;
      // 朝镜头正在看的那片天放：视野只有约 18° 宽，全周随机的话基本看不到。默认在树的正后方
      let view = Math.PI;
      if (cam && cam.matrixWorld) {
        _fw.setFromMatrixColumn(cam.matrixWorld, 2);
        view = Math.atan2(-_fw.x, -_fw.z);
      }
      s.group.rotation.y = view + Math.PI + (Math.random() - 0.5) * 0.16;
      const sx = -3.5 + Math.random() * 2.0, sy = 4.0 + Math.random() * 1.8, z = -SKY_R * 0.94;
      s.from.set(sx, sy, z);
      s.to.set(sx + 3.8 + Math.random() * 2.4, sy - 1.9 - Math.random() * 1.1, z);
      s.mesh.rotation.z = Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x);
      s.active = true; s.t = 0; s.dur = 0.9 + Math.random() * 0.5;
      s.mesh.position.copy(s.from);
      s.mesh.visible = true;
    }
    function buildShooting() {
      if (mode !== 'stage') return;
      const mat = new THREE.MeshBasicMaterial({
        map: gloTex, color: THEMES[state.themeName].star, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, fog: false
      });
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.07), mat);
      mesh.renderOrder = -7; mesh.visible = false; mesh.frustumCulled = false;
      group.add(mesh);
      scene.add(group);
      shooting = { mesh: mesh, mat: mat, group: group, active: false, t: 0, dur: 1.1, next: 2.4, from: new THREE.Vector3(), to: new THREE.Vector3() };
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
        depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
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
        size: mode === 'ar' ? 0.055 : 0.095, map: snowFlakeTex, color: THEMES[state.themeName].snow, transparent: true, opacity: 0.8,
        depthWrite: false, blending: THREE.NormalBlending, sizeAttenuation: true, toneMapped: false, alphaTest: 0.02, fog: false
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
          depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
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
      applyParticles();
      world.fx = { aurora: aurora, shooting: shooting, sparkles: sparkles, flakes: flakes, bursts: bursts };
    }
    function applyParticles() {
      const k = quality.particles;
      if (snow) snow.geometry.setDrawRange(0, Math.max(40, Math.round(spec.snowN * k)));
      if (flakes) flakes.pts.geometry.setDrawRange(0, Math.max(12, Math.round(flakes.N * k)));
    }
    world.setQuality = function (cfg) {
      quality = { shadow: mode === 'ar' ? 0 : (cfg.shadow | 0), particles: cfg.particles || 1 };
      applyShadow();
      applyParticles();
    };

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

    /* 把原版低模树的纯色贴图重绘：绿色区块→深松绿，黄色区块→暖金，棕色区块→暖褐 */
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
    const loadTrack = { loaded: 0, total: 0 };
    world.onProgress = opts.onProgress || null;
    function reportProgress() {
      if (!world.onProgress) return;
      if (loadTrack.total > 0) world.onProgress(Math.min(1, loadTrack.loaded / loadTrack.total));
      else world.onProgress(null);
    }

    function polishMaterials(root) {
      root.traverse(function (o) {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        if (mode === 'stage') o.castShadow = !o.userData.noShadow;      // 灯下的光斑是透明面，投影会投出一整块方形阴影
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m) return;
          if (m.map) { m.map.encoding = THREE.sRGBEncoding; m.map.anisotropy = 4; m.map.needsUpdate = true; }
          if (m.isMeshStandardMaterial) {
            m.envMapIntensity = 0.85;
            if (m.roughness != null && m.roughness > 0.92) m.roughness = 0.88;
          }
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
        let fileLoaded = 0, fileTotal = 0, started = false;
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
        }, function (xhr) {
          if (!xhr || !xhr.total) return;
          if (!started) { started = true; loadTrack.total += xhr.total; }
          loadTrack.loaded += Math.max(0, xhr.loaded - fileLoaded);
          fileLoaded = xhr.loaded; fileTotal = xhr.total;
          reportProgress();
        }, function () { resolve(null); });
      });
      return treeCache[id];
    }

    function clearOverlay() {
      const kids = overlayRoot.children.slice();
      for (let i = 0; i < kids.length; i++) {
        const o = kids[i];
        overlayRoot.remove(o);
        o.traverse(function (c) {
          if ((c.isMesh || c.isPoints) && c.geometry && c.geometry.dispose && c.geometry !== ornGeo && sharedGeos.indexOf(c.geometry) < 0) c.geometry.dispose();
          if (c.material) {
            const ms = Array.isArray(c.material) ? c.material : [c.material];
            ms.forEach(function (m) { if (m && m.dispose && m !== caneMat && m !== bellMat && m !== bowMat && m !== starSolidMat && m !== iceMat && m !== flakeSolidMat) m.dispose(); });
          }
        });
      }
      hangSprites.length = 0;
      ornMats = [];
      ledWarm = null; ledColor = null;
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
        buildLeds();
        buildStar();
        if (!def || !def.minimal) { buildTreeJewelry(); buildTreeExtras(); }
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

    /* ---------- 代码绘制的小景与装饰（不下载模型） ----------
     * 为了省绘制次数：同一材质的零件合并成一个几何体，重复的零件用实例化；
     * 发光的小灯不加真实光源（每盏灯都会让所有受光材质变贵），用自发光 + 叠加的光斑代替。 */
    const _pe = new THREE.Euler(), _pq = new THREE.Quaternion(), _pv = new THREE.Vector3(), _ps = new THREE.Vector3();
    function xf(px, py, pz, rx, ry, rz, s) {                 // 局部变换：位移 + 欧拉角 + 缩放（数或 [x, y, z]）
      _pe.set(rx || 0, ry || 0, rz || 0);
      _pq.setFromEuler(_pe);
      const a = Array.isArray(s) ? s[0] : (s == null ? 1 : s), b = Array.isArray(s) ? s[1] : a, c = Array.isArray(s) ? s[2] : a;
      return new THREE.Matrix4().compose(_pv.set(px, py, pz), _pq, _ps.set(a, b, c));
    }
    function mergeGeos(parts) {                             // 合并成不带索引的一个几何体
      const geos = parts.map(function (p) { const g = p.g.index ? p.g.toNonIndexed() : p.g.clone(); if (p.m) g.applyMatrix4(p.m); return g; });
      const n = geos.reduce(function (sum, g) { return sum + g.attributes.position.count; }, 0);
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
      let o = 0;
      geos.forEach(function (g) {
        pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
        o += g.attributes.position.count;
        g.dispose();
      });
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      return out;
    }
    function stdMat(hex, rough, metal, extra) {
      return new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: rough, metalness: metal, envMapIntensity: 0.9 }, extra || {}));
    }
    function sized(geo, k) { geo.scale(k, k, k); return geo; }
    function mk(geo, mat, px, py, pz, rx, ry, rz) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px || 0, py || 0, pz || 0);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      return m;
    }
    function instanced(geo, mat, mats) {                   // 一次实例化绘制；拍一下会蹦，所以也不剔除
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      mats.forEach(function (m, i) { im.setMatrixAt(i, m); });
      im.instanceMatrix.needsUpdate = true;
      im.frustumCulled = false;
      return im;
    }

    /* 树上自带的小物和自己挂的装饰共用的几何体：清场时不释放 */
    const sharedGeos = [];
    let _bowGeo = null, _icicleGeo = null, _flakeGeo = null;
    function bowGeo() {                                     // 宽约 2.4、高约 1.6，正面朝 +z
      if (_bowGeo) return _bowGeo;
      const loop = new THREE.TorusGeometry(0.5, 0.2, 6, 10);
      _bowGeo = mergeGeos([
        { g: loop, m: xf(-0.5, 0.08, 0, 0, 0, 0.3, [1, 0.74, 0.6]) },
        { g: loop, m: xf(0.5, 0.08, 0, 0, 0, -0.3, [1, 0.74, 0.6]) },
        { g: new THREE.SphereGeometry(0.27, 10, 8) },
        { g: new THREE.BoxGeometry(0.34, 0.72, 0.12), m: xf(-0.2, -0.42, 0, 0, 0, 0.35) },
        { g: new THREE.BoxGeometry(0.34, 0.72, 0.12), m: xf(0.2, -0.42, 0, 0, 0, -0.35) }
      ]);
      sharedGeos.push(_bowGeo);
      return _bowGeo;
    }
    function icicleGeo() {                                  // 挂点在上、尖朝下，总高 1.2
      if (_icicleGeo) return _icicleGeo;
      _icicleGeo = mergeGeos([
        { g: new THREE.ConeGeometry(0.22, 1, 6), m: xf(0, -0.5, 0, Math.PI, 0, 0) },
        { g: new THREE.SphereGeometry(0.2, 6, 4) }
      ]);
      sharedGeos.push(_icicleGeo);
      return _icicleGeo;
    }
    function snowflakeGeo() {                               // 六片薄瓣 + 中心小圆片，宽约 1，正对 +z
      if (_flakeGeo) return _flakeGeo;
      const parts = [{ g: new THREE.CylinderGeometry(0.11, 0.11, 0.09, 10), m: xf(0, 0, 0, Math.PI / 2, 0, 0) }];
      for (let i = 0; i < 6; i++) parts.push({ g: new THREE.BoxGeometry(0.5, 0.07, 0.06), m: xf(0.27, 0, 0, 0, 0, i * Math.PI / 3) });
      _flakeGeo = mergeGeos(parts);
      sharedGeos.push(_flakeGeo);
      return _flakeGeo;
    }

    /* 树上自带的冰凌和蝴蝶结：各一次实例化绘制（造型很简的树不加） */
    function buildTreeExtras() {
      ensureJewelryMats();
      const dens = density(), rnd = mulberry32(4242), small = mode === 'ar';
      const nI = Math.round((small ? 12 : 24) * dens), nB = Math.round((small ? 5 : 9) * dens);
      const ice = [], bows = [];
      for (let i = 0; i < nI; i++) {
        const u = 0.10 + (i / nI) * 0.56 + rnd() * 0.02, a = i * 2.39996 + rnd() * 0.3;   // 金角：一圈圈错开
        const r = silhouetteR(u) * 1.035 + treeH * 0.006;
        ice.push(xf(Math.cos(a) * r, u * treeH - treeH * 0.004, Math.sin(a) * r, 0, 0, 0, treeH * (0.020 + rnd() * 0.016)));
      }
      for (let i = 0; i < nB; i++) {
        const u = 0.13 + (i / nB) * 0.6 + rnd() * 0.03, a = i * 2.39996 + 1.1 + rnd() * 0.25;
        const r = silhouetteR(u) + treeH * 0.008;
        bows.push(xf(Math.cos(a) * r, u * treeH, Math.sin(a) * r, 0, Math.PI / 2 - a, 0, treeH * (0.022 + rnd() * 0.006)));
      }
      const im1 = instanced(icicleGeo(), iceMat, ice), im2 = instanced(bowGeo(), bowMat, bows);
      // 这么小的东西影子看不出来，不进阴影通道，省两次绘制
      overlayRoot.add(im1); overlayRoot.add(im2);
    }

    let _haloTex = null;
    function haloTex() {                                     // 环状柔光：灯罩本身会挡住 sprite 的中心，能量得放在外圈才看得见
      if (_haloTex) return _haloTex;
      const S = 128, c = makeCanvas(S, S), x = c.getContext('2d');
      const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.15, 'rgba(255,255,255,0.04)');
      g.addColorStop(0.3, 'rgba(255,255,255,0.62)');
      g.addColorStop(0.56, 'rgba(255,255,255,0.2)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, S, S);
      _haloTex = texFromCanvas(c);
      return _haloTex;
    }

    /* 暖光：灯罩处一个柔光点 + 地上一摊光斑。不写深度、不投影，也不参与点选（否则会抢走旁边的点击） */
    function warmGlow(y, size, poolSize, poolOpacity) {
      const g = new THREE.Group();
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, y, 0]), 3));
      const pts = new THREE.Points(pg, new THREE.PointsMaterial({
        size: size, map: haloTex(), color: 0xffc477, transparent: true, opacity: 0.9, depthWrite: false,
        blending: THREE.AdditiveBlending, sizeAttenuation: true, toneMapped: false, fog: false
      }));
      pts.frustumCulled = false; pts.renderOrder = 5; pts.raycast = function () {};
      g.add(pts);
      const pool = mk(new THREE.PlaneGeometry(poolSize, poolSize), new THREE.MeshBasicMaterial({
        map: gloTex, color: 0xffb866, transparent: true, opacity: poolOpacity, depthWrite: false,
        blending: THREE.AdditiveBlending, toneMapped: false, fog: false
      }), 0, 0.006, 0, -Math.PI / 2);
      pool.userData.noShadow = true;
      pool.renderOrder = 2;
      g.add(pool);
      return g;
    }
    function glassMat() {
      return stdMat(0xffd79a, 0.3, 0, { emissive: new THREE.Color(0xffb45a), emissiveIntensity: 2.2 });   // 够亮才会被泛光晕开
    }
    function ironMat() { return stdMat(0x1c2622, 0.55, 0.3); }     // 金属度压低：太高会把夜空环境反射成一根银柱

    /* 雪地灯：树前一盏小提灯（默认开，4 次绘制） */
    function buildGroundLantern() {
      const H = treeH * 0.13, g = new THREE.Group();
      g.add(mk(sized(mergeGeos([
        { g: new THREE.CylinderGeometry(0.17, 0.2, 0.05, 10), m: xf(0, 0.025, 0) },
        { g: new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), m: xf(0.115, 0.36, 0.115) },
        { g: new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), m: xf(-0.115, 0.36, 0.115) },
        { g: new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), m: xf(0.115, 0.36, -0.115) },
        { g: new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6), m: xf(-0.115, 0.36, -0.115) },
        { g: new THREE.CylinderGeometry(0.03, 0.21, 0.13, 4), m: xf(0, 0.735, 0, 0, Math.PI / 4, 0) },
        { g: new THREE.SphereGeometry(0.035, 8, 6), m: xf(0, 0.82, 0) }
      ]), H), ironMat()));
      g.add(mk(new THREE.BoxGeometry(0.2 * H, 0.54 * H, 0.2 * H), glassMat(), 0, 0.36 * H, 0));
      g.add(warmGlow(0.36 * H, 1.9 * H, 5.2 * H, 0.4));
      g.userData.radius = 0.3 * H;
      return g;
    }

    /* 路灯：一根带灯头的铁柱（4 次绘制） */
    function buildLamp() {
      const H = treeH * 0.52, g = new THREE.Group();
      g.add(mk(sized(mergeGeos([
        { g: new THREE.CylinderGeometry(0.075, 0.1, 0.04, 10), m: xf(0, 0.02, 0) },
        { g: new THREE.CylinderGeometry(0.016, 0.022, 0.76, 8), m: xf(0, 0.42, 0) },
        { g: new THREE.CylinderGeometry(0.03, 0.03, 0.02, 8), m: xf(0, 0.1, 0) },
        { g: new THREE.CylinderGeometry(0.09, 0.07, 0.035, 4), m: xf(0, 0.815, 0, 0, Math.PI / 4, 0) },
        { g: new THREE.CylinderGeometry(0.012, 0.115, 0.11, 4), m: xf(0, 0.95, 0, 0, Math.PI / 4, 0) },
        { g: new THREE.SphereGeometry(0.024, 8, 6), m: xf(0, 1.015, 0) }
      ]), H), ironMat()));
      g.add(mk(new THREE.CylinderGeometry(0.07, 0.058, 0.105, 4), glassMat(), 0, 0.893 * H, 0, 0, Math.PI / 4, 0));
      g.add(warmGlow(0.893 * H, 1.0 * H, 3.2 * H, 0.3));
      g.userData.radius = 0.16 * H;
      return g;
    }

    /* 木栅栏：一段五根柱子的矮栅栏（同一种木料，合成 1 次绘制） */
    function buildFence() {
      const h = treeH * 0.17, g = new THREE.Group(), parts = [];
      for (let i = 0; i < 5; i++) {
        const k = 0.94 + (i % 2) * 0.08;
        parts.push({ g: new THREE.BoxGeometry(0.045, h * k, 0.05), m: xf(-0.4 + i * 0.2, h * k / 2, 0, 0, (i % 2 ? 1 : -1) * 0.04, 0) });
      }
      parts.push({ g: new THREE.BoxGeometry(0.84, 0.05, 0.03), m: xf(0, h * 0.42, 0.035) });
      parts.push({ g: new THREE.BoxGeometry(0.84, 0.05, 0.03), m: xf(0, h * 0.8, 0.035) });
      g.add(mk(mergeGeos(parts), stdMat(0x6a4628, 0.88, 0)));
      g.userData.radius = 0.46;
      return g;
    }

    /* 雪橇：红漆木橇（1 次绘制） */
    function buildSled() {
      const L = treeH * 0.27, g = new THREE.Group(), curl = new THREE.TorusGeometry(0.1, 0.014, 5, 10, Math.PI * 0.72);
      g.add(mk(sized(mergeGeos([
        { g: new THREE.BoxGeometry(0.74, 0.026, 0.03), m: xf(0, 0.012, 0.17) },
        { g: new THREE.BoxGeometry(0.74, 0.026, 0.03), m: xf(0, 0.012, -0.17) },
        { g: curl, m: xf(0.27, 0.012, 0.17) },
        { g: curl, m: xf(0.27, 0.012, -0.17) },
        { g: new THREE.BoxGeometry(0.03, 0.09, 0.03), m: xf(-0.26, 0.06, 0.17) },
        { g: new THREE.BoxGeometry(0.03, 0.09, 0.03), m: xf(-0.26, 0.06, -0.17) },
        { g: new THREE.BoxGeometry(0.03, 0.09, 0.03), m: xf(0.2, 0.06, 0.17) },
        { g: new THREE.BoxGeometry(0.03, 0.09, 0.03), m: xf(0.2, 0.06, -0.17) },
        { g: new THREE.BoxGeometry(0.78, 0.02, 0.07), m: xf(-0.05, 0.115, 0.13) },
        { g: new THREE.BoxGeometry(0.78, 0.02, 0.07), m: xf(-0.05, 0.115, 0) },
        { g: new THREE.BoxGeometry(0.78, 0.02, 0.07), m: xf(-0.05, 0.115, -0.13) },
        { g: new THREE.BoxGeometry(0.02, 0.11, 0.34), m: xf(-0.44, 0.17, 0) }
      ]), L), stdMat(0xb52a2a, 0.5, 0.08)));
      g.userData.radius = 0.5 * L;
      return g;
    }

    /* 姜饼屋：饼干墙 + 积雪屋顶 + 亮着的窗（4 次绘制） */
    function buildHouse() {
      const T = treeH, W = 0.34 * T, D = 0.3 * T, hw = 0.2 * T, g = new THREE.Group();
      const r = W * 1.14 / Math.sqrt(3);                    // 三棱柱截面是等边三角形：半径 → 檐宽
      g.add(mk(mergeGeos([
        { g: new THREE.BoxGeometry(W, hw, D), m: xf(0, hw / 2, 0) },
        { g: new THREE.CylinderGeometry(r * 0.99, r * 0.99, D, 3), m: xf(0, hw + r / 2, 0, -Math.PI / 2, 0, 0) },   // 山墙
        { g: new THREE.BoxGeometry(0.09 * T, 0.33 * T, 0.09 * T), m: xf(0.24 * W, hw + 0.115 * T, -0.16 * D) }
      ]), stdMat(0x74451f, 0.9, 0)));
      g.add(mk(new THREE.CylinderGeometry(r, r, D * 1.1, 3, 1, true), stdMat(0xf4f7fb, 0.94, 0), 0, hw + r / 2, 0, -Math.PI / 2, 0, 0));
      g.add(mk(new THREE.BoxGeometry(0.13 * T, 0.19 * T, 0.02), stdMat(0x5a3418, 0.8, 0), 0, 0.095 * T, D / 2 + 0.01));
      g.add(mk(mergeGeos([
        { g: new THREE.BoxGeometry(0.1 * T, 0.09 * T, 0.02), m: xf(-0.27 * W, 0.12 * T, D / 2 + 0.01) },
        { g: new THREE.BoxGeometry(0.1 * T, 0.09 * T, 0.02), m: xf(0.27 * W, 0.12 * T, D / 2 + 0.01) }
      ]), glassMat()));
      g.userData.radius = 0.5 * T;
      return g;
    }

    /* 企鹅一家：三只，身体 / 肚皮 / 嘴各一次实例化绘制 */
    function buildPenguins() {
      const P = treeH * 0.19, g = new THREE.Group();
      const layout = [[-0.4, 0.1, 0.9, 0.5], [0.02, -0.12, 1.0, 0.1], [0.42, 0.14, 0.72, -0.7]];   // [x, z, 缩放, 转向]
      const mats = layout.map(function (p) { return xf(p[0] * P, 0, p[1] * P, 0, p[3], 0, p[2] * P); });
      g.add(instanced(mergeGeos([{ g: new THREE.SphereGeometry(0.5, 14, 12), m: xf(0, 0.52, 0, 0, 0, 0, [0.8, 1.04, 0.76]) }]), stdMat(0x0e1319, 0.55, 0.05), mats));
      g.add(instanced(mergeGeos([{ g: new THREE.SphereGeometry(0.5, 12, 10), m: xf(0, 0.5, 0.12, 0, 0, 0, [0.6, 0.8, 0.6]) }]), stdMat(0xf3f0e8, 0.7, 0), mats));
      g.add(instanced(mergeGeos([{ g: new THREE.ConeGeometry(0.07, 0.2, 6), m: xf(0, 0.62, 0.5, Math.PI / 2, 0, 0) }]), stdMat(0xf08a2a, 0.5, 0), mats));
      g.userData.radius = 0.8 * P;
      return g;
    }
    const PROP_BUILDERS = { lantern: buildGroundLantern, lamp: buildLamp, fence: buildFence, sled: buildSled, house: buildHouse, penguins: buildPenguins };

    /* ---------- 场景好物（可多选 GLB 道具） ---------- */
    const propCache = {}, propObjs = {};
    const propDrag = {};            // 用户拖过的好物位置 { id: { x, z（单位：光环半径）, k } }，没拖的用默认摆位
    let propWanted = [];

    function loadProp(id) {
      if (propCache[id]) return propCache[id];
      const def = PROPS[id];
      propCache[id] = new Promise(function (resolve) {
        if (def && def.code && PROP_BUILDERS[def.code]) { resolve(PROP_BUILDERS[def.code]()); return; }   // 代码画的：现做一个，之后和 GLB 一样用克隆
        if (!global.THREE.GLTFLoader || !def) { resolve(null); return; }
        let fileLoaded = 0, started = false;
        new THREE.GLTFLoader().load(def.url, function (g) { resolve(g.scene); }, function (xhr) {
          // 好物也计入下载进度，进度条才是真实进度（原来只有树计入）
          if (!xhr || !xhr.total) return;
          if (!started) { started = true; loadTrack.total += xhr.total; }
          loadTrack.loaded += Math.max(0, xhr.loaded - fileLoaded);
          fileLoaded = xhr.loaded;
          reportProgress();
        }, function () { resolve(null); });
      });
      return propCache[id];
    }

    function placeProp(id, raw) {
      const def = PROPS[id];
      const wrap = new THREE.Group();
      // 代码画的小景已经在自己的尺寸上，不用再等比缩放
      const inner = polishMaterials(def.code ? raw.clone(true) : fitModel(raw.clone(true), def.h * treeH));
      inner.traverse(function (o) { if (o.isPoints) o.raycast = function () {}; });   // 灯的柔光点不参与点选，免得抢走旁边的点击
      wrap.add(inner);
      const ang = def.ang, d = (def.d || 1.0) * spec.ringR;
      wrap.position.set(Math.cos(ang) * d, 0.004, Math.sin(ang) * d);
      // 略向树心 / 镜头转一点，避免侧面；栅栏这类沿圆周摆的自己定朝向
      wrap.rotation.y = def.rotY ? def.rotY(ang) : U.clamp(-wrap.position.x / (spec.ringR * 1.7), -0.5, 0.5);
      wrap.userData.hit = 'prop'; wrap.userData.propId = id; wrap.userData.pop = 0;
      wrap.userData.baseY = wrap.position.y; wrap.userData.baseRotY = wrap.rotation.y; wrap.userData.baseScale = 1;
      // 包围球半径：取景时保证好物完整入画。实例化网格量不出真实包围盒，代码画的小景自己带 radius
      let radius = inner.userData.radius;
      if (!radius) {
        const box = new THREE.Box3().setFromObject(inner);
        const size = box.getSize(new THREE.Vector3());
        radius = Math.max(size.x, size.z) * 0.52;
      }
      wrap.userData.radius = radius;
      propRoot.add(wrap);
      propObjs[id] = wrap;
      if (propDrag[id]) setPropPose(id, dragPose(id));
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
          if (world.onLayout) world.onLayout();      // 取景半径变了，页面重算相机
        });
      });
      world.props = propWanted.slice();
    }
    world.setProps = syncProps;
    world.getProps = function () { return propWanted.slice(); };

    /* ---------- 好物的落点 ----------
     * 没拖过的：宽屏按 PROPS 里的绕圈位置；竖屏按默认摆位贴着树干两侧（画面上的落点由页面用正面取景换算到雪地上，见 layoutProps）。
     * 拖过的：按拖到的位置（propDrag）。 */
    function circlePose(id) {
      const def = PROPS[id], d = (def.d || 1.0) * spec.ringR;
      return { x: Math.cos(def.ang) * d, z: Math.sin(def.ang) * d, k: 1 };
    }
    function dragPose(id) {
      const dg = propDrag[id];
      return dg ? { x: dg.x * spec.ringR, z: dg.z * spec.ringR, k: dg.k || 1, r: dg.r || 0 } : circlePose(id);
    }
    // 把一个好物摆到雪地上的某个点：k 是大小、r 是用户自转的弧度；没自转的朝向略转向树心，栅栏这类沿圆周摆的自己定
    function setPropPose(id, p) {
      const w = propObjs[id];
      if (!w) return;
      const def = PROPS[id], k = p.k || 1;
      w.position.set(p.x, 0.004, p.z);
      const autoRot = def.rotY ? def.rotY(Math.atan2(p.z, p.x)) : U.clamp(-p.x / (spec.ringR * 1.7), -0.5, 0.5);
      w.rotation.y = autoRot + (p.r || 0);
      w.scale.setScalar(k);
      w.userData.baseScale = k; w.userData.baseRotY = w.rotation.y;
    }

    /* 取景半径，页面按它算相机距离，窄屏也不裁切。
     * 宽屏：光环外沿与所有好物的包围半径取最大。
     * 竖屏：光环 + 两侧给默认摆位留的位——好物贴着树干两侧摆，不按它们的远近算（那样镜头会拉得很远、树变得很小）。
     * 拖过的不管：拖到哪儿是用户自己的事 */
    world.frameRadius = function (portrait) {
      const R0 = spec.ringR * 1.06;
      if (portrait) {
        let side = 1;
        propWanted.forEach(function (k) { const s = PORTRAIT_PROPS[k]; if (s && !propDrag[k]) side = Math.max(side, s.side); });
        return R0 + (side - 1) * spec.ringR;
      }
      let R = R0;
      Object.keys(propObjs).forEach(function (k) {
        if (propDrag[k]) return;
        const w = propObjs[k];
        const d = Math.hypot(w.position.x, w.position.z);
        R = Math.max(R, d + (w.userData.radius || 0) * (w.userData.baseScale || 1) * 0.92);
      });
      return R;
    };

    // 画面上的一个点（归一化坐标）落在雪地的什么地方（anchor 本地坐标）；视线是平的或朝上的返回 null
    function screenToGround(cam, nx, ny, inv) {
      return rayFromScreen(nx, ny, cam).ray.clone().applyMatrix4(inv).intersectPlane(_groundPlane, new THREE.Vector3());
    }
    /* 摆放所有好物。cam：页面按「正面、不缩放」取景时的相机（算完取景留下的就是），竖屏的默认摆位靠它落到雪地上；
     * portrait：是不是竖屏。转镜头不会重摆——好物是钉在雪地上的 */
    const _pp = new THREE.Vector3(), _pinv = new THREE.Matrix4();
    // cam 传 null（AR 页恢复默认摆放时）：只按拖过的位置 / 绕圈位置重摆，不算竖屏的默认摆位
    world.layoutProps = function (cam, portrait) {
      let vw = 0, vh = 0, c0 = { x: 0, y: 0 }, fr = { x: 0, y: 0 }, r = 0;
      if (cam) {
        state.portrait = !!portrait;
        anchor.updateMatrixWorld(true);
        _pinv.copy(anchor.matrixWorld).invert();
        const el = renderer && renderer.domElement;
        vw = (el && el.clientWidth) || global.innerWidth || 400; vh = (el && el.clientHeight) || global.innerHeight || 800;
        const toPx = function (lx, lz) {
          _pp.set(lx, 0, lz).applyMatrix4(anchor.matrixWorld).project(cam);
          return { x: (_pp.x + 1) / 2 * vw, y: (1 - _pp.y) / 2 * vh };
        };
        c0 = toPx(0, 0); fr = toPx(0, spec.ringR);
        r = Math.abs(toPx(spec.ringR, 0).x - c0.x);     // 光环在画面上的半径
      }
      Object.keys(propObjs).forEach(function (id) {
        if (propDrag[id]) { setPropPose(id, dragPose(id)); return; }
        const s = cam && portrait && PORTRAIT_PROPS[id];
        if (!s || !r) { setPropPose(id, circlePose(id)); return; }
        // u：离画面中心多远（单位：光环半径）；v：在光环前沿之下多远（同上）
        const g = screenToGround(cam, ((c0.x + s.u * r) / vw) * 2 - 1, 1 - ((fr.y + s.v * r) / vh) * 2, _pinv);
        if (g) setPropPose(id, { x: g.x, z: g.z, k: s.k || 1 }); else setPropPose(id, circlePose(id));
      });
    };
    /* 拖动摆放：位置记在 propDrag（光环半径为单位），页面存起来、下次用 setPropDrag 传回来 */
    world.setPropDrag = function (obj) {
      Object.keys(propDrag).forEach(function (k) { delete propDrag[k]; });
      if (!obj || typeof obj !== 'object') return;
      Object.keys(obj).forEach(function (k) {
        const v = obj[k];
        if (PROPS[k] && v && isFinite(v.x) && isFinite(v.z)) propDrag[k] = { x: v.x, z: v.z, k: isFinite(v.k) && v.k > 0 ? v.k : 1, r: isFinite(v.r) ? v.r : 0 };
      });
    };
    world.getPropDrag = function () {
      const out = {};
      Object.keys(propDrag).forEach(function (k) { const v = propDrag[k]; out[k] = { x: Math.round(v.x * 1000) / 1000, z: Math.round(v.z * 1000) / 1000, k: v.k || 1, r: Math.round((v.r || 0) * 1000) / 1000 }; });
      return out;
    };
    world.resetPropDrag = function () { const n = Object.keys(propDrag).length; Object.keys(propDrag).forEach(function (k) { delete propDrag[k]; }); return n; };
    // 按住的是不是好物：是就返回好物 id（拾取复用 world.pick）
    world.propAt = function (nx, ny, cam) {
      const hit = world.pick(nx, ny, cam);
      return hit.kind === 'prop' && hit.owner ? hit.owner.userData.propId : null;
    };
    // 好物落点在画面上的位置（像素），拖动时用它保持「按住哪儿就从哪儿挪」
    world.propScreenPos = function (id, cam) {
      const w = propObjs[id], el = renderer && renderer.domElement;
      if (!w || !el) return null;
      w.getWorldPosition(_v1).project(cam || camera);
      return { x: (_v1.x + 1) / 2 * el.clientWidth, y: (1 - _v1.y) / 2 * el.clientHeight };
    };
    // 画面上的一个点对应雪地上的点（anchor 本地坐标）
    world.groundAt = function (nx, ny, cam) {
      anchor.updateMatrixWorld(true);
      _pinv.copy(anchor.matrixWorld).invert();
      return screenToGround(cam || camera, nx, ny, _pinv);
    };
    // 把好物挪到雪地上的某个点（anchor 本地坐标）。拖不进光环里（会被树挡住），也拖不出雪地
    world.dragProp = function (id, p) {
      if (!PROPS[id] || !p) return false;
      let x = p.x, z = p.z;
      const rr = Math.hypot(x, z), lo = spec.ringR * 1.05, hi = spec.ringR * 4.2;
      if (rr < lo || rr > hi) { const kk = U.clamp(rr, lo, hi) / (rr || 1); x *= kk; z *= kk; }
      const k = propObjs[id] ? (propObjs[id].userData.baseScale || 1) : 1;
      const r0 = propDrag[id] ? (propDrag[id].r || 0) : 0;
      propDrag[id] = { x: x / spec.ringR, z: z / spec.ringR, k: k, r: r0 };
      setPropPose(id, { x: x, z: z, k: k, r: r0 });
      return true;
    };
    // 自转一个好物（弧度，累加）：没拖过的先按当前位置记一笔再转
    world.rotateProp = function (id, dRot) {
      if (!PROPS[id]) return false;
      if (!propDrag[id]) {
        const w = propObjs[id];
        if (w) propDrag[id] = { x: w.position.x / spec.ringR, z: w.position.z / spec.ringR, k: w.userData.baseScale || 1, r: 0 };
        else propDrag[id] = { x: 0, z: 0, k: 1, r: 0 };
      }
      propDrag[id].r = (propDrag[id].r || 0) + dRot;
      setPropPose(id, dragPose(id));
      return true;
    };
    // 调整一个好物的大小：k 是相对默认大小的倍率，限制在 0.4 ~ 2.5 倍
    world.scaleProp = function (id, k) {
      if (!PROPS[id]) return false;
      if (!propDrag[id]) {
        const w = propObjs[id];
        if (w) propDrag[id] = { x: w.position.x / spec.ringR, z: w.position.z / spec.ringR, k: w.userData.baseScale || 1, r: 0 };
        else propDrag[id] = { x: 0, z: 0, k: 1, r: 0 };
      }
      propDrag[id].k = U.clamp(k, 0.4, 2.5);
      setPropPose(id, dragPose(id));
      return true;
    };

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

    /* ---------- 自己挂装饰：射线打到树枝 → 贴着命中点的法线摆一颗；再点一下摘下来 ---------- */
    const decorList = [];
    const _zAxis = new THREE.Vector3(0, 0, 1);
    function addShared(inner, geo, mat, s, offset) {       // 共用几何体的装饰（蝴蝶结 / 冰凌 / 雪花）：几何体是单位大小，按树高缩放
      const m = new THREE.Mesh(geo, mat);
      m.scale.setScalar(s);
      inner.add(m);
      inner.userData.offset = offset;
    }
    function makeDecorInner(t) {
      const inner = new THREE.Group();
      ensureJewelryMats();
      if (DECOR_BALLS[t]) {
        const d = DECOR_BALLS[t], r = treeH * 0.022;
        const mat = new THREE.MeshStandardMaterial({ color: d.c, metalness: d.m, roughness: d.r, envMapIntensity: 1.4, emissive: new THREE.Color(d.c), emissiveIntensity: 0.06 });
        const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.26, r * 0.3, r * 0.34, 10), bellMat);
        cap.position.y = r * 1.1;
        const loop = new THREE.Mesh(new THREE.TorusGeometry(r * 0.2, r * 0.06, 6, 12), bellMat);
        loop.position.y = r * 1.38;
        inner.add(ball); inner.add(cap); inner.add(loop);
        inner.userData.offset = r * 0.5;
      } else if (t === 'star') {
        const R = treeH * 0.03;
        const geo = new THREE.ExtrudeGeometry(starShape(R, R * 0.44), { depth: R * 0.26, bevelEnabled: true, bevelThickness: R * 0.05, bevelSize: R * 0.04, bevelSegments: 2 });
        geo.center();
        inner.add(new THREE.Mesh(geo, starSolidMat));
        inner.userData.offset = treeH * 0.012;
      } else if (t === 'bell') {
        inner.add(buildBell(treeH * 0.024, bellMat));
        inner.userData.offset = treeH * 0.014;
      } else if (t === 'bow') {
        addShared(inner, bowGeo(), bowMat, treeH * 0.03, treeH * 0.014);
      } else if (t === 'icicle') {                           // 冰凌永远竖直往下垂，不跟法线
        addShared(inner, icicleGeo(), iceMat, treeH * 0.042, treeH * 0.006);
      } else if (t === 'snowflake') {
        addShared(inner, snowflakeGeo(), flakeSolidMat, treeH * 0.042, treeH * 0.008);
      } else {
        const cr = treeH * 0.03, cTube = treeH * 0.0125, stemH = treeH * 0.11;
        const hook = new THREE.Mesh(new THREE.TorusGeometry(cr, cTube, 8, 18, Math.PI * 1.15), caneMat);
        hook.position.set(-cr, stemH, 0); hook.rotation.z = Math.PI * 0.98;
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(cTube, cTube, stemH, 8), caneMat);
        stem.position.y = stemH / 2;
        inner.add(hook); inner.add(stem);
        inner.userData.offset = treeH * 0.012;
      }
      if (mode === 'stage') inner.traverse(function (o) { if (o.isMesh) o.castShadow = true; });
      return inner;
    }
    function addDecor(t, lp, n, animate) {
      if (decorList.length >= DECOR_MAX) return null;
      const inner = makeDecorInner(t);
      const g = new THREE.Group();
      g.add(inner);
      const pos = lp.clone().addScaledVector(n, inner.userData.offset || 0);
      g.position.copy(pos);
      if (t === 'star' || t === 'snowflake' || t === 'bow') inner.quaternion.setFromUnitVectors(_zAxis, n.clone());   // 正面朝外
      g.userData.hit = 'decor'; g.userData.idx = decorList.length;
      g.userData.baseY = pos.y; g.userData.baseRotY = 0; g.userData.baseScale = 1;
      g.userData.pop = animate ? 1 : 0;
      decorRoot.add(g);
      const item = { t: t, p: [lp.x, lp.y, lp.z], n: [n.x, n.y, n.z], mesh: g };
      decorList.push(item);
      return item;
    }
    const _invQ = new THREE.Quaternion();
    function decorNormal(nWorld) {
      rotor.updateMatrixWorld(true);
      rotor.getWorldQuaternion(_invQ).invert();
      return nWorld.applyQuaternion(_invQ);
    }
    world.placeDecor = function (nx, ny, cam, type) {
      if (!currentTreeModel || !DECOR[type]) return null;
      const ray = rayFromScreen(nx, ny, cam || camera);
      const hs = ray.intersectObject(currentTreeModel, true);
      if (!hs.length) return null;
      const hit = hs[0];
      const n = hit.face ? decorNormal(hit.face.normal.clone().transformDirection(hit.object.matrixWorld)) : new THREE.Vector3(0, 0, 1);
      if (n.y > 0.7) { n.y = 0.7; n.normalize(); }          // 顶着树梢朝上的面：压平一点，免得装饰“躺”在枝头上
      const lp = rotor.worldToLocal(hit.point.clone());
      const item = addDecor(type, lp, n, true);
      if (item) world.spawnBurst(hit.point.clone(), 0xfff0c6);
      return item;
    };
    world.removeDecor = function (owner) {
      if (!owner) return false;
      const idx = decorList.indexOf(decorList.find(function (d) { return d.mesh === owner; }));
      return removeDecorAt(idx);
    };
    function removeDecorAt(idx) {
      if (idx < 0 || idx >= decorList.length) return false;
      const item = decorList[idx];
      const wp = new THREE.Vector3();
      item.mesh.getWorldPosition(wp);
      decorRoot.remove(item.mesh);
      decorList.splice(idx, 1);
      decorList.forEach(function (d, i) { d.mesh.userData.idx = i; });
      world.spawnBurst(wp, 0xfff0c6);
      return true;
    }
    world.undoDecor = function () { return removeDecorAt(decorList.length - 1); };
    world.clearDecor = function () {
      while (decorList.length) { decorRoot.remove(decorList.pop().mesh); }
    };
    /* 存盘的位置按树高归一化：舞台页 treeH=2.15、AR 页 treeH=1.05，
     * 直接存世界单位的话，舞台页挂的装饰到了 AR 页会飘到树外。 */
    world.getDecor = function () {
      return decorList.map(function (d) { return { t: d.t, p: [d.p[0] / treeH, d.p[1] / treeH, d.p[2] / treeH], n: d.n }; });
    };
    world.setDecor = function (list) {
      world.clearDecor();
      (Array.isArray(list) ? list : []).slice(0, DECOR_MAX).forEach(function (d) {
        if (!d || !DECOR[d.t] || !d.p || !d.n) return;
        addDecor(d.t, new THREE.Vector3(d.p[0] * treeH, d.p[1] * treeH, d.p[2] * treeH), new THREE.Vector3(d.n[0], d.n[1], d.n[2]).normalize(), false);
      });
    };
    world.decorCount = function () { return decorList.length; };
    world.setDecorMode = function (on, type) {
      state.decorMode = !!on;
      if (type && DECOR[type]) state.decorType = type;
    };
    world.isDecorMode = function () { return state.decorMode; };

    /* 甩动旋转：手指快甩给树一个角速度，带阻尼衰减 */
    world.spin = function (vel) {
      fx.spinV += U.clamp(vel, -9, 9);
      return true;
    };

    /* ---------- 互动特效：许愿灯 / 地面烟花 / 树身摇晃 / 灯光秀 ---------- */
    const fx = { wob: 0, wobV: 0, flash: 0, starPop: 0, gust: 0, show: 0, showTick: 0, combo: 0, comboT: 0, spinV: 0 };
    const rockets = [], lanterns = [];
    world.fxState = fx;
    world.debug = function () {
      let lit = 0, fly = 0, liveBurst = 0;
      for (let i = 0; i < lanterns.length; i++) if (lanterns[i].active) lit++;
      for (let i = 0; i < rockets.length; i++) if (rockets[i].active) fly++;
      for (let i = 0; i < bursts.length; i++) if (bursts[i].active) liveBurst++;
      return { lanTerns: lit, rockets: fly, bursts: liveBurst, props: Object.keys(propObjs), propDrag: Object.keys(propDrag), portrait: !!state.portrait, wob: fx.wob, gust: fx.gust, show: fx.show, flash: fx.flash, combo: fx.combo, decor: decorList.length };
    };

    function buildRockets() {
      for (let i = 0; i < 3; i++) {
        const mat = new THREE.SpriteMaterial({ map: gloTex, color: 0xffd58a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false });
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
        const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloTex, color: 0xffb05a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
        aura.scale.setScalar(treeH * 0.36);
        const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: gloTex, color: 0xfff3cf, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false }));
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
    world.gust = function (power) {
      fx.gust = Math.max(fx.gust, power || 1); fx.flash = Math.max(fx.flash, 0.5);
      fx.wobV += (Math.random() > 0.5 ? 1 : -1) * 1.1;
      return true;
    };
    world.wishLantern = function () {
      for (let i = 0; i < 3; i++) spawnLantern(i * 0.5);
      fx.starPop = Math.max(fx.starPop, 0.8);
      return true;
    };

    /* ---------- 点击拾取：命中 装饰 / 星星 / 礼物 / 好物 / 树 / 地面 / 天空 ---------- */
    const raycaster = new THREE.Raycaster();
    const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const _invM = new THREE.Matrix4(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
    const _camPos = new THREE.Vector3(), _rayTarget = new THREE.Vector3(), _rayDir = new THREE.Vector3();

    function ownerOf(o) {
      while (o) { if (o.userData && o.userData.hit) return o; o = o.parent; }
      return null;
    }

    /* 装饰球在屏幕上只有十来个像素，手指点不准：射线没打中时，按屏幕距离找最近的一颗。
     * 只认没被树挡在后面的（比树面更靠近镜头）。只在挂装饰模式下用。 */
    const _dRight = new THREE.Vector3();
    function treeHitDist(ray) {
      const th = currentTreeModel ? ray.intersectObject(currentTreeModel, true) : [];
      return th.length ? th[0].distance : Infinity;
    }
    function nearDecor(ray, nx, ny, cam, treeDist) {
      const el = renderer && renderer.domElement;
      const vw = (el && el.clientWidth) || global.innerWidth || 400, vh = (el && el.clientHeight) || global.innerHeight || 800;
      const px = (nx + 1) / 2 * vw, py = (1 - ny) / 2 * vh;
      _dRight.setFromMatrixColumn(cam.matrixWorld, 0).normalize();    // 镜头右方向，用来估装饰在屏幕上的半径
      let best = null, bestD = 0;
      for (let i = 0; i < decorList.length; i++) {
        const g = decorList[i].mesh;
        _v1.setFromMatrixPosition(g.matrixWorld);
        if (_v1.distanceTo(ray.ray.origin) > treeDist + treeH * 0.06) continue;
        _v2.copy(_v1).project(cam);
        if (_v2.z >= 1) continue;
        const sx = (_v2.x + 1) / 2 * vw, sy = (1 - _v2.y) / 2 * vh;
        _v2.copy(_v1).addScaledVector(_dRight, treeH * 0.022).project(cam);
        const sr = Math.abs((_v2.x + 1) / 2 * vw - sx);
        const d = Math.hypot(sx - px, sy - py);
        if (d <= Math.max(10, sr * 1.5) && (!best || d < bestD)) { best = g; bestD = d; }
      }
      return best;
    }

    /* 自己拼射线，不用 Raycaster.setFromCamera：
     * AR 追踪模式下传给世界的是 AR.js 的裸 THREE.Camera（没有 isPerspectiveCamera 标记），
     * setFromCamera 会跳过透视分支导致射线留在原点；而且也不能调 cam.updateMatrixWorld，
     * 那会把 AR.js 直接写进 matrixWorld 的位姿覆盖掉。 */
    function rayFromScreen(nx, ny, cam) {
      _camPos.setFromMatrixPosition(cam.matrixWorld);
      _rayTarget.set(nx, ny, 0.5).applyMatrix4(cam.projectionMatrixInverse).applyMatrix4(cam.matrixWorld);
      _rayDir.copy(_rayTarget).sub(_camPos).normalize();
      raycaster.ray.origin.copy(_camPos);
      raycaster.ray.direction.copy(_rayDir);
      raycaster.camera = cam;
      raycaster.near = 0; raycaster.far = Infinity;
      return raycaster;
    }
    world.rayFromScreen = rayFromScreen;
    world.hitTree = function (nx, ny, cam) {
      if (!currentTreeModel) return null;
      const hs = rayFromScreen(nx, ny, cam || camera).intersectObject(currentTreeModel, true);
      return hs.length ? hs[0] : null;
    };

    function launchBurstWorld(p, colorHex) {
      world.spawnBurst(p.clone(), colorHex);
    }

    world.pick = function (nx, ny, cam) {
      cam = cam || camera;
      const out = { kind: 'sky', point: null, owner: null, local: null };
      const ray = rayFromScreen(nx, ny, cam);

      // 0) 自己挂的装饰：先精确射线；挂装饰模式下没打中再按屏幕距离找最近的一颗。
      //    射线穿得过树，手指点不到：被树挡在后面的装饰不算命中。
      if (decorRoot.children.length) {
        const ds = ray.intersectObjects(decorRoot.children, true);
        let o = null;
        if (ds.length || state.decorMode) {
          const treeDist = treeHitDist(ray);
          if (ds.length && ds[0].distance <= treeDist + treeH * 0.06) o = ownerOf(ds[0].object);
          else if (state.decorMode) o = nearDecor(ray, nx, ny, cam, treeDist);
        }
        if (o) {
          out.kind = 'decor'; out.owner = o;
          o.getWorldPosition(_v1); out.point = _v1.clone();
          return out;
        }
      }
      // 1) 星星（专属代理球）
      if (starGroup) {
        const sp = starGroup.getObjectByName('starPick');
        if (sp) {
          const hs = ray.intersectObject(sp, false);
          if (hs.length) { out.kind = 'star'; out.point = hs[0].point.clone(); return out; }
        }
      }
      // 2) 礼物盒
      if (giftRoot.children.length && giftRoot.visible) {
        const hs = ray.intersectObjects(giftRoot.children, true);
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
        const hs = ray.intersectObjects(arr, true);
        if (hs.length) {
          const o = ownerOf(hs[0].object);
          if (o && o.userData.hit === 'prop') { out.kind = 'prop'; out.owner = o; out.point = hs[0].point.clone(); return out; }
        }
      }
      // 4) 圣诞树本体
      if (currentTreeModel) {
        const hs = ray.intersectObject(currentTreeModel, true);
        if (hs.length) { out.kind = 'tree'; out.point = hs[0].point.clone(); return out; }
      }
      // 5) 地面（光环内 → 放烟花） / 天空
      anchor.updateMatrixWorld(true);
      _invM.copy(anchor.matrixWorld).invert();
      const rayL = ray.ray.clone().applyMatrix4(_invM);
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
      out.point = ray.ray.at(d, new THREE.Vector3());
      return out;
    };

    function bumpCombo(kind) {
      if (kind === 'ground' || kind === 'sky' || kind === 'decor' || kind === 'decorPlace') return;
      const now = performance.now();
      if (now - fx.comboT > 4200) fx.combo = 0;
      fx.comboT = now; fx.combo++;
      if (fx.combo >= 5 && fx.show <= 0) {
        fx.combo = 0;
        world.showTime();
        if (global.U && U.toast) U.toast('连击达成 · 灯光秀开始', 2200);
      }
    }

    world.tap = function (nx, ny, cam) {
      const hit = world.pick(nx, ny, cam);
      const th = THEMES[state.themeName];
      // 装饰模式：点树枝挂一颗，点已挂的摘下来
      if (state.decorMode) {
        if (hit.kind === 'decor') { world.removeDecor(hit.owner); hit.kind = 'decorRemove'; return hit; }
        if (hit.kind === 'tree') {
          const item = world.placeDecor(nx, ny, cam, state.decorType);
          if (item) { hit.kind = 'decorPlace'; return hit; }
        }
      }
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
      return ['snowman', 'reindeer', 'lantern'];
    }

    world.readyPromise = applyTree(opts.tree && TREES[opts.tree] ? opts.tree : DEFAULT_TREE, true).then(function () {
      initStatics();
      syncProps(Array.isArray(opts.props) ? opts.props : defaultProps());
      world.ready = true;
      startPop();
      return world;
    });

    /* ---------- 主题：换配色、重画幕布、重建环境贴图 ---------- */
    function retheme(repaint) {
      const name = state.themeName, th = THEMES[name] || THEMES.classic;
      ringMat.color.setHex(th.accent);
      ringMat2.color.setHex(th.accent);
      groundGlow.material.color.setHex(th.accent);
      if (starMat) starMat.color.setHex(th.star), starMat.emissive.setHex(th.accent);
      if (starGlow) {
        starGlow.material.color.setHex(th.star);
        const g2 = starGroup && starGroup.userData.glow2;
        if (g2) g2.material.color.setHex(th.accent);
      }
      paintSkyStars(th);
      if (starLight) starLight.color.setHex(th.star);
      if (snow) snow.material.color.setHex(th.snow);
      if (flakes) flakes.mat.color.setHex(th.snow);
      if (ledWarm) ledRef.base = th.led;
      for (let i = 0; i < hangSprites.length; i++) {
        const isFlake = i % 3 === 1;
        hangSprites[i].material.color.setHex(isFlake ? (name === 'gold' ? 0xffe9c8 : name === 'rose' ? 0xffd6ef : 0xcfe8ff) : th.star);
      }
      if (sparkles) sparkles.mat.color.setHex(th.star);
      recolorOrnaments();
      if (aurora) {
        aurora.mat.uniforms.uC1.value.setHex(th.aurora[0]);
        aurora.mat.uniforms.uC2.value.setHex(th.aurora[1]);
      }
      if (shooting) shooting.mat.color.setHex(th.star);
      if (giftLight) giftLight.color.setHex(th.accent);
      hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround);
      key.color.setHex(th.key); rim.color.setHex(th.rim);
      // r128 把十六进制色直接当线性值：雪地 / 雾色按 sRGB 直观取色后转线性，输出时才不会整体提亮
      if (ground) ground.material.color.setHex(th.ground).convertSRGBToLinear();
      if (scene.fog) scene.fog.color.setHex(th.fog).convertSRGBToLinear();
      // 转两次线性：雾化后的雪地显示成「雾色的线性值直接输出」，圆环的材质输出时还会再编码一次，所以要多转一层才对得上（见 fogOutCss）
      if (farGround) farGround.material.color.copy(scene.fog.color).convertSRGBToLinear();
      if (repaint && sky) {
        paintPanorama(sky.canvas, th, sky.stars);
        sky.tex.needsUpdate = true;
      }
      applyEnv();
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

      /* ---- 树体旋转（自动 + 甩动惯性）+ 被点后的弹性摇晃 ---- */
      // 挂装饰时暂停自转：树老在手指底下转的话，刚挂上去的那颗很难点中摘下来
      if (state.autoRotate && !state.decorMode) rotor.rotation.y += dt * (state.rotateSpeed + showK * 0.9);
      if (Math.abs(fx.spinV) > 0.01) {
        rotor.rotation.y += fx.spinV * dt;
        fx.spinV *= Math.exp(-dt * 2.4);
      } else fx.spinV = 0;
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
        if (starGlow) {
          const pulse = 1 + Math.sin(t * 3.1) * 0.06 + fx.flash * 0.16;
          starGlow.scale.setScalar(starGlow.userData.base * pulse * (1 + fx.starPop * 1.5));
          starGlow.material.rotation = Math.sin(t * 0.85) * 0.14 + fx.starPop * Math.sin(t * 14) * 0.4;
        }
        const g2 = starGroup.userData.glow2;
        if (g2) g2.scale.setScalar(R * 8.5 * (1 + 0.08 * Math.sin(t * 1.7 + 1) + fx.starPop * 1.3 + fx.flash * 0.3));
        if (starLight) starLight.intensity = 1.15 + Math.sin(t * 3.1) * 0.2 + fx.starPop * 2.6 + fx.flash * 0.5;
        if (starMat) starMat.emissiveIntensity = 1.05 + 0.25 * Math.sin(t * 3.1) + fx.flash * 1.2 + fx.starPop * 1.5;
      }

      /* ---- 彩球 / 彩灯 / 挂饰 ---- */
      for (let i = 0; i < ornMats.length; i++) {
        ornMats[i].emissiveIntensity = 0.05 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.05)) + fx.flash * 0.35 + showK * 0.25 * Math.max(0, Math.sin(t * 9 + i * 1.9));
      }
      if (ledWarm) {
        const col = ledWarm.col.array, ph = ledWarm.phase, base = ledRef.base, N = ledWarm.N;
        for (let i = 0; i < N; i++) {
          const k = 0.5 + 0.5 * Math.sin(t * 2.4 + ph[i]) * 0.55 + fx.flash * 0.5 + showK * 0.35 * Math.max(0, Math.sin(t * 10 + i * 0.7));
          col[i * 3] = base[0] * k; col[i * 3 + 1] = base[1] * k; col[i * 3 + 2] = base[2] * k;
        }
        ledWarm.col.needsUpdate = true;
        ledWarm.halo.opacity = 0.14 + fx.gust * 0.05 + showK * 0.1;
      }
      if (ledColor) ledColor.opacity = Math.min(1, 0.62 + 0.34 * (0.5 + 0.5 * Math.sin(t * 3.0 + 1.4)) + fx.flash * 0.25);
      for (let i = 0; i < hangSprites.length; i++) {
        const hs = hangSprites[i], ph = hs.userData.ph;
        hs.material.opacity = Math.min(1, 0.36 + 0.38 * (0.5 + 0.5 * Math.sin(t * 2.7 + ph)) + fx.flash * 0.3);
        hs.scale.setScalar(hs.userData.base * (1 + 0.12 * Math.sin(t * 3.4 + ph)));
      }

      /* ---- 光环（灯光秀时加速） ---- */
      ringInner.rotation.z = -t * (0.2 + showK * 3.2) - fx.flash * 0.6;
      ringOuter.rotation.z = t * (0.05 + showK * 1.2);
      ringInner.material.opacity = Math.min(1, 0.45 + showK * 0.4 + fx.flash * 0.2);

      /* ---- 礼物盒 / 场景好物 / 装饰：被点后蹦一下 ---- */
      animPops(giftRoot, dt, 0.2, treeH * 0.05);
      animPops(propRoot, dt, 0.16, treeH * 0.065);
      animPops(decorRoot, dt, 0.35, treeH * 0.02);

      /* ---- 落雪（细雪） ---- */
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
        snow.material.size = spec.snowSize * 0.78 * (1 + fx.gust * 0.85);
        snow.material.opacity = Math.min(1, 0.6 + fx.gust * 0.3);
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
          flakes.mat.opacity = Math.min(1, 0.72 + 0.12 * Math.sin(t * 1.6) + fx.gust * 0.2);
        }
      }
      /* ---- 雪地闪光 ---- */
      if (groundSparkles) {
        const gs = groundSparkles, col = gs.col.array;
        for (let i = 0; i < gs.N; i++) {
          const s = Math.sin(t * gs.meta.sp[i] + gs.meta.ph[i]);
          const k = Math.pow(Math.max(0, s), 10) * (0.55 + fx.flash * 0.6);
          col[i * 3] = k; col[i * 3 + 1] = k * 0.94; col[i * 3 + 2] = k * 0.8;
        }
        gs.col.needsUpdate = true;
      }

      /* ---- 雾：按镜头到树的距离走。拉近拉远时主体始终清楚，只有更远的地方才融进夜色 ---- */
      if (scene.fog && cam && cam.position) {
        const d = cam.position.distanceTo(anchor.position);
        scene.fog.near = d + spec.ringR * 0.9;
        scene.fog.far = d + spec.ringR * 8.7;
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
            s.mat.opacity = Math.sin(Math.PI * k) * 0.6;
            s.mesh.scale.set(2.0 + 1.6 * (1 - k), 1 + 0.5 * Math.sin(Math.PI * k), 1);
          }
        } else {
          s.next -= dt;
          if (s.next <= 0) launchShooting(cam);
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
        sparkles.mat.opacity = Math.min(1, 0.36 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.0)) + fx.flash * 0.3);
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

      if (giftLight) giftLight.intensity = (mode === 'ar' ? 0.3 : 1.6) + 0.15 * Math.sin(t * 2.0) + fx.flash * 0.5;
      // 亮星逐颗闪烁（只有两百来颗，每帧改一次颜色属性不贵）；低画质档改成整组呼吸
      if (sky && sky.big) {
        const o = sky.big, list = o.list, col = o.col, b = sky.base;
        if (quality.particles > 0.6) {
          for (let i = 0; i < list.length; i++) {
            const k = list[i].a * (0.6 + 0.4 * Math.sin(t * 1.3 + list[i].ph));
            col[i * 3] = b[0] * k; col[i * 3 + 1] = b[1] * k; col[i * 3 + 2] = b[2] * k;
          }
          o.pts.geometry.attributes.color.needsUpdate = true;
        } else {
          o.pts.material.opacity = 0.75 + 0.25 * Math.sin(t * 1.3);
        }
      }
    };

    world.getState = function () { return state; };
    world.tex = { glow: gloTex, flake: flakeTex, snowflake: snowFlakeTex };
    world.contentHeight = function () { return treeH * 1.2; };

    applyTheme(state.themeName);
    return world;
  }

  global.XmasScene = {
    THEMES: THEMES, THEME_KEYS: THEME_KEYS,
    TREES: TREES, TREE_KEYS: TREE_KEYS, DEFAULT_TREE: DEFAULT_TREE,
    PROPS: PROPS, PROP_KEYS: PROP_KEYS,
    DECOR: DECOR, DECOR_KEYS: Object.keys(DECOR),
    SKY_R: SKY_R,
    create: create, hexCss: hexCss
  };
})(window);
