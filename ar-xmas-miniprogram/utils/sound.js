/* utils/sound.js — 铃声与互动音效
 * 音频文件是网页版那套合成代码（H5 的 js/jingle.js）离线渲染出来的：一段《Jingle Bells》八音盒 + 7 种短音效，
 * 统一放在 assets/audio/，用 InnerAudioContext 播放。
 * iPhone 上默认会被侧边静音键静掉：这里设了 obeyMuteSwitch = false，和网页版的处理一致。
 * 所有接口都做了存在性判断，在低版本基础库 / 不支持音频的环境里静默降级，不会抛错。
 */
'use strict';

const DIR = '/assets/audio/';
// 互动音效用的文件：gift / prop 共用一个（和网页版一样），默认那种是轻轻的一声「叮」
const CHIME_FILE = {
  star: 'ch-star.mp3', gift: 'ch-gift.mp3', prop: 'ch-gift.mp3', tree: 'ch-tree.mp3',
  ground: 'ch-ground.mp3', wish: 'ch-wish.mp3', gust: 'ch-gust.mp3', tap: 'ch-tap.mp3'
};

const sound = { on: false, ok: true };
let music = null;
const chimes = {};
let chimeAt = 0;
const events = [];          // 最近几次播放事件，测试时看

function log(kind, name) {
  events.push(Date.now() + ' ' + kind + ' ' + name);
  if (events.length > 16) events.shift();
}
function make(name, loop) {
  if (!wx.createInnerAudioContext) { sound.ok = false; return null; }
  let a;
  try { a = wx.createInnerAudioContext(); } catch (e) { sound.ok = false; return null; }
  try {
    a.src = DIR + name;
    a.loop = !!loop;
    a.obeyMuteSwitch = false;
    a.volume = 1;
    if (a.onCanplay) a.onCanplay(() => log('canplay', name));
    if (a.onPlay) a.onPlay(() => log('play', name));
    if (a.onError) a.onError((e) => log('error', name + ' ' + ((e && e.errMsg) || '')));
  } catch (e) { /* ignore */ }
  return a;
}

/* 铃声开关（偏好键 prefs.music，默认关）。开了以后互动才有音效，和网页版一致 */
sound.isOn = function () { return sound.on; };
sound.start = function () {
  if (!music) {
    music = make('jingle.mp3', true);
    Object.keys(CHIME_FILE).forEach((k) => { if (!chimes[CHIME_FILE[k]]) chimes[CHIME_FILE[k]] = make(CHIME_FILE[k], false); });
  }
  sound.on = true;
  try { if (music) music.play(); } catch (e) { /* ignore */ }
};
sound.stop = function () {
  sound.on = false;
  try { if (music) { music.stop(); log('stop', 'jingle.mp3'); } } catch (e) { /* ignore */ }
};
/* kind = star / gift / prop / tree / ground / wish / gust / 默认 */
sound.chime = function (kind) {
  if (!sound.on) return;
  const now = Date.now();
  if (now - chimeAt < 70) return;
  chimeAt = now;
  const a = chimes[CHIME_FILE[kind] || CHIME_FILE.tap];
  if (!a) return;
  try { a.stop(); a.play(); } catch (e) { /* ignore */ }
};
sound.destroy = function () {
  sound.stop();
  const all = [music].concat(Object.keys(chimes).map((k) => chimes[k]));
  all.forEach((a) => { try { if (a) a.destroy(); } catch (e) { /* ignore */ } });
  music = null;
  Object.keys(chimes).forEach((k) => { delete chimes[k]; });
};
/* 测试用：当前的播放状态 */
sound.debug = function () {
  const m = music && { src: music.src, paused: music.paused, t: Math.round(music.currentTime * 100) / 100, dur: Math.round(music.duration * 10) / 10 };
  return { on: sound.on, ok: sound.ok, music: m, chimes: Object.keys(chimes).length, events: events.slice() };
};

module.exports = sound;
