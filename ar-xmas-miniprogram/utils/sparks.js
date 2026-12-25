/* utils/sparks.js — 轻点撒星尘 / 点星爆开 / 雪花飞溅（Canvas 2D 粒子特效，叠在 3D 舞台 / AR 画布之上）
 * 用法：const sp = Sparks.create(); sp.setPalette(theme); sp.burst(x, y, n, kind); 每帧 sp.update(dt); sp.draw(ctx);
 */
'use strict';

function create() {
  const parts = [];
  let colors = ['#fff3cf', '#ffd58a', '#ffffff'];
  const api = {
    setPalette: function (th) {
      if (!th) return;
      colors = [th.star || '#fff3cf', th.accent || '#ffd58a', '#ffffff'];
    },
    /* kind: 'tap' 通用一把星尘；'star' 点中星星，更大更散；'snow' 点地面，冷色向上溅 */
    burst: function (x, y, n, kind) {
      n = n || 22;
      kind = kind || 'tap';
      const big = kind === 'star' ? 1.5 : (kind === 'snow' ? 1.1 : 1);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = (50 + Math.random() * 170) * big;
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (kind === 'snow' ? 130 : 55) * big,
          life: 0.55 + Math.random() * 0.55, max: 1.1, r: (1.6 + Math.random() * 2.8) * big,
          c: kind === 'snow' ? '#eef7ff' : colors[(Math.random() * colors.length) | 0]
        });
      }
      if (parts.length > 260) parts.splice(0, parts.length - 260);
    },
    update: function (dt) {
      if (!parts.length) return;
      dt = Math.min(dt || 0.016, 0.05);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        p.vy += 170 * dt; p.vx *= 0.985; p.vy *= 0.985;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
    },
    draw: function (ctx) {
      if (!parts.length) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i], k = Math.min(1, p.life * 1.6);
        ctx.globalAlpha = k;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (0.45 + 0.55 * k), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    count: function () { return parts.length; }
  };
  return api;
}

module.exports = { create: create };
