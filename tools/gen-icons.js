// 生成小程序用的线条图标样式（lucide 风格 24×24 线稿，转成 base64 data URL 写进 WXSS）
// 用法：node gen-icons.js <输出 wxss 路径>
'use strict';
const fs = require('fs');

const ICONS = {
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'sliders': '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  'camera': '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/>',
  'reset': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  'bulb': '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  'close': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'tree': '<path d="m17 14 3 3.3a1 1 0 0 1-.7 1.7H4.7a1 1 0 0 1-.7-1.7L7 14h-.3a1 1 0 0 1-.7-1.7L9 9h-.2A1 1 0 0 1 8 7.3L12 3l4 4.3a1 1 0 0 1-.8 1.7H15l3 3.3a1 1 0 0 1-.7 1.7H17Z"/><path d="M12 22v-3"/>',
  'scan': '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/>',
  'hand': '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  'hold': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/>',
  'phone': '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>',
  'ball': '<circle cx="12" cy="13.5" r="6.5"/><path d="M10 4h4"/><path d="M12 4v3"/>',
  'star': '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  'bell': '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>',
  'cane': '<path d="M15 22V8.5a4.5 4.5 0 0 0-9 0V10"/><path d="M12.4 14.5h5.2"/><path d="M12.4 18.5h5.2"/>',
  'bow': '<path d="M10.6 11.2 5.6 8.4a1.7 1.7 0 0 0-2.6 1.5v4.2a1.7 1.7 0 0 0 2.6 1.5l5-2.8"/><path d="m13.4 11.2 5-2.8a1.7 1.7 0 0 1 2.6 1.5v4.2a1.7 1.7 0 0 1-2.6 1.5l-5-2.8"/><rect x="10.4" y="10.2" width="3.2" height="3.6" rx="1"/><path d="m11.4 13.8-1.6 6.4 2.2-1.4 2.2 1.4-1.6-6.4"/>',
  'icicle': '<path d="M3 7h18"/><path d="m6 7 1.5 9L9 7"/><path d="m10.5 7 1.5 13L13.5 7"/><path d="m15 7 1.5 8L18 7"/>',
  'snowflake': '<path d="M2 12h20"/><path d="M12 2v20"/><path d="m20 16-4-4 4-4"/><path d="m4 8 4 4-4 4"/><path d="m16 4-4 4-4-4"/><path d="m8 20 4-4 4 4"/>',
  'undo': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  'trash': '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  'share': '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" x2="12" y1="2" y2="15"/>'
};
const COLORS = { light: '#eef0f5', dim: '#7a8296', ink: '#241705' };

const out = process.argv[2];
if (!out) { console.error('usage: node gen-icons.js <out.wxss>'); process.exit(1); }

let css = '/* 由脚本生成的线条图标（lucide 风格，ISC License）。用法：<view class="ico ic-camera-ink"></view> */\n';
css += '.ico { display: inline-block; flex: none; width: 44rpx; height: 44rpx; background: center / contain no-repeat; }\n';
for (const [name, body] of Object.entries(ICONS)) {
  for (const [ck, color] of Object.entries(COLORS)) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
    const b64 = Buffer.from(svg, 'utf8').toString('base64');
    const cls = ck === 'light' ? 'ic-' + name : 'ic-' + name + '-' + ck;
    css += '.' + cls + ' { background-image: url("data:image/svg+xml;base64,' + b64 + '"); }\n';
  }
}
fs.writeFileSync(out, css, 'utf8');
console.log('wrote', out, Object.keys(ICONS).length * 3, 'icons');
