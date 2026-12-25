/* utils/sparks.js — 轻点撒星尘（Canvas 2D 粒子特效，叠在 3D 舞台/AR 画布之上）
 * 用法：const sp = Sparks.create(); sp.setPalette(theme); sp.burst(x, y); 每帧 sp.update(dt); sp.draw(ctx);
 */
'use strict';

function create() {
  const parts = [];
  let colors = ['#fff3cf', '#ffd58a', '#9fe3ff', '#ff9ad5'];
  const api = {
    setPalette: function (th) {
      if (!th) return;
      colors = [th.star || '#fff3cf', th.accent || '#ffd58a', '#ffffff'];
    },
    burst: function (x, y, n) {
      n = n || 22;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 170;
        parts.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 55,
          life: 0.55 + Math.random() * 0.55, max: 1.1, r: 1.6 + Math.random() * 2.8,
          c: colors[(Math.random() * colors.length) | 0]
        });
      }
      if (parts.length > 220) parts.splice(0, parts.length - 220);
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
