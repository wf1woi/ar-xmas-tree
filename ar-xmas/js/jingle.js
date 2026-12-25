/* jingle.js — 纯 Web Audio 合成《Jingle Bells》八音盒铃声 + 点击星尘音效（无外部音频文件）
 * 用法：JingleBox.start() / JingleBox.stop() / JingleBox.chime() / JingleBox.isOn() / JingleBox.state()
 * 注意：必须在用户手势（点击）后调用 start()，否则浏览器会拦截音频。
 * iPhone 上出声还有三件事要处理（都在这里了）：
 *  1. 只有「手指抬起 / 点击 / 按键」才算出声授权，手指按下不算。这里挂了这几个事件，铃声开着时每次都顺手把音频拉起来
 *     （切后台、锁屏、来电之后状态会停在 suspended / interrupted，也是靠这个恢复）；
 *  2. 侧边静音键拨到静音时，Safari 默认把合成声当成「环境音」整个静掉。用 Audio Session API（Safari 16.4+）
 *     把自己声明成「媒体播放」，和视频一样不受静音键影响；
 *  3. 更老的系统没有上面的接口：播一段静音的 <audio>，让页面拿到媒体播放的身份（老办法，不保证每次都管用）。
 */
(function (global) {
  'use strict';
  let ctx = null, master = null, timer = 0, on = false;
  let noteTime = 0, cursor = 0, chimeAt = 0;
  let silentEl = null, silentSrc = '';
  const nav = global.navigator;

  // 音名 → 频率（清亮的高八度区间，八音盒质感）
  const F = {
    G4: 392.00, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99,
    A5: 880.00, B5: 987.77, C6: 1046.50, E6: 1318.51, G6: 1567.98, C7: 2093.00
  };
  // Jingle Bells 主旋律（[音名, 拍数]），1 拍 = 四分音符
  const MELODY = [
    ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
    ['E5', 1], ['G5', 1], ['C5', 1], ['D5', 1], ['E5', 4],
    ['F5', 1], ['F5', 1], ['F5', 1], ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1],
    ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
    ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2],
    ['E5', 1], ['G5', 1], ['C5', 1], ['D5', 1], ['E5', 4],
    ['F5', 1], ['F5', 1], ['F5', 1], ['F5', 1], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 1],
    ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4]
  ];
  const BEAT = 0.41;      // 秒/拍（约 146 bpm）
  const LOOKAHEAD = 1.1;  // 提前排程窗口（秒）
  // 算作「出声授权」的事件：手指抬起、点击、按键（手指按下不算）
  const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];
  // 总音量。合成的铃音本身很轻（峰值约 -15 dB），手机外放上几乎听不见，所以整体推高约 8.5 dB；
  // 点得很快时几声音效叠在一起由后面的限幅器兜底，不会削波失真
  const MASTER = 2.4;

  function usePlaybackSession() {
    try {
      if (nav && nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
    } catch (e) { /* ignore */ }
  }

  // 一段静音的 wav（8kHz / 16bit / 单声道），运行时拼出来，不用带文件
  function silentWav(ms) {
    if (silentSrc) return silentSrc;
    const rate = 8000, n = Math.round(rate * ms / 1000), buf = new Uint8Array(44 + n * 2), dv = new DataView(buf.buffer);
    const str = (o, s) => { for (let i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); };
    str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, n * 2, true);
    let s = '';
    for (let i = 0; i < buf.length; i++) s += String.fromCharCode(buf[i]);
    silentSrc = 'data:audio/wav;base64,' + global.btoa(s);
    return silentSrc;
  }
  function playSilent() {
    if (nav && nav.audioSession) return;                       // 新系统走 Audio Session，不需要
    if (!global.document || !global.btoa) return;
    try {
      if (!silentEl) {
        silentEl = global.document.createElement('audio');
        silentEl.setAttribute('playsinline', '');
        silentEl.preload = 'auto';
        silentEl.src = silentWav(400);
        silentEl.load();
      }
      const p = silentEl.play();
      if (p && p.catch) p.catch(() => { /* ignore */ });
    } catch (e) { /* ignore */ }
  }

  function ensure() {
    if (ctx) return true;
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try {
      usePlaybackSession();
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER;
      if (ctx.createDynamicsCompressor) {
        // 限幅：旋律峰值在门限以下不受影响，只有叠加后冲上去的部分会被压回来
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -4; limiter.knee.value = 6; limiter.ratio.value = 20;
        limiter.attack.value = 0.002; limiter.release.value = 0.12;
        master.connect(limiter); limiter.connect(ctx.destination);
      } else master.connect(ctx.destination);
      return true;
    } catch (e) { ctx = null; return false; }
  }

  function resume() {
    if (!ctx || ctx.state === 'running') return;
    try {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => { /* ignore */ });
    } catch (e) { /* ignore */ }
  }
  // 每次有效手势都顺手拉一下：开关刚打开、或者被系统打断之后，音频可能还停在挂起状态
  function kick() { if (on) resume(); }
  if (global.document) GESTURES.forEach((t) => global.document.addEventListener(t, kick, true));
  if (global.document) global.document.addEventListener('visibilitychange', () => { if (!global.document.hidden) kick(); });

  function bell(freq, t, dur, vol, type) {
    const o1 = ctx.createOscillator(), g1 = ctx.createGain();
    o1.type = type || 'triangle';
    o1.frequency.value = freq;
    g1.gain.setValueAtTime(0.0001, t);
    g1.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.012);
    g1.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol * 0.34), t + Math.min(0.17, dur * 0.5));
    g1.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o1.connect(g1); g1.connect(master);
    o1.start(t); o1.stop(t + dur + 0.05);
    // 高八度正弦叠音 → 铃片泛光
    const o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o2.type = 'sine'; o2.frequency.value = freq * 2;
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * 0.4), t + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + Math.min(0.3, dur * 0.85));
    o2.connect(g2); g2.connect(master);
    o2.start(t); o2.stop(t + dur + 0.05);
  }

  function sleighBell(t, vol) {
    // 雪橇铃：高频衰减短音 + 一点失谐，模拟小铃铛「叮」
    for (let i = 0; i < 2; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime((2600 + Math.random() * 900) * (i ? 1.19 : 1), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * (i ? 0.55 : 1)), t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12 + i * 0.03);
      o.connect(g); g.connect(master);
      o.start(t); o.stop(t + 0.2);
    }
  }

  function schedule() {
    if (!on || !ctx) return;
    resume();
    const now = ctx.currentTime;
    if (noteTime < now - 0.25) { noteTime = now + 0.08; cursor = 0; }   // 切后台/掉队后恢复
    let guard = 0;
    while (noteTime < now + LOOKAHEAD && guard++ < 24) {
      const nt = MELODY[cursor];
      const dur = nt[1] * BEAT;
      const f = F[nt[0]] || 440;
      bell(f, noteTime, Math.min(0.85, dur * 0.9), 0.145);
      if (nt[1] >= 1) {
        bell(f * 2, noteTime, 0.24, 0.04, 'sine');
        sleighBell(noteTime, 0.028);
      }
      if (cursor % 4 === 2) sleighBell(noteTime + dur * 0.5, 0.016);
      noteTime += dur;
      cursor++;
      if (cursor >= MELODY.length) cursor = 0;
    }
  }

  const api = {
    supported: function () { return !!(global.AudioContext || global.webkitAudioContext); },
    isOn: function () { return on; },
    /* 音频上下文的状态：running 才真的在出声；suspended / interrupted 说明还没拿到出声授权或被系统打断了 */
    state: function () { return ctx ? ctx.state : 'none'; },
    start: function () {
      if (!ensure()) return false;
      usePlaybackSession();
      if (on) { resume(); return true; }
      on = true;
      resume();
      playSilent();
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(MASTER, ctx.currentTime);
      noteTime = ctx.currentTime + 0.1;
      cursor = 0;
      schedule();
      timer = setInterval(schedule, 240);
      return true;
    },
    stop: function () {
      if (!on) return;
      on = false;
      if (timer) { clearInterval(timer); timer = 0; }
      if (ctx && master) {
        try {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setTargetAtTime(0, ctx.currentTime, 0.07);
        } catch (e) { /* ignore */ }
      }
    },
    /* 互动音效（仅音乐开启时响）：kind = star / gift / prop / tree / ground / wish / gust / 默认 */
    chime: function (kind) {
      if (!on || !ctx) return;
      resume();
      const now = ctx.currentTime;
      if (now - chimeAt < 0.07) return;
      chimeAt = now;
      try {
        if (kind === 'star') {
          bell(F.C6, now + 0.00, 0.3, 0.07, 'sine');
          bell(F.E6, now + 0.05, 0.3, 0.065, 'sine');
          bell(F.G6, now + 0.10, 0.34, 0.06, 'sine');
          bell(F.C7, now + 0.15, 0.46, 0.06, 'sine');
          sleighBell(now + 0.05, 0.03);
        } else if (kind === 'gift' || kind === 'prop') {
          // 拆礼物：短促上行「啵」+ 小铃
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(520, now);
          o.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
          o.connect(g); g.connect(master); o.start(now); o.stop(now + 0.2);
          sleighBell(now + 0.07, 0.022);
          bell(F.E6, now + 0.08, 0.3, 0.045, 'sine');
        } else if (kind === 'tree') {
          // 碰树：两声铃 + 雪橇铃
          bell(F.G5, now + 0.00, 0.34, 0.06, 'triangle');
          bell(F.C6, now + 0.07, 0.4, 0.055, 'triangle');
          sleighBell(now + 0.02, 0.03);
        } else if (kind === 'ground') {
          // 放烟花：上行哨音
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(420, now);
          o.frequency.exponentialRampToValueAtTime(1250, now + 0.34);
          g.gain.setValueAtTime(0.0001, now);
          g.gain.exponentialRampToValueAtTime(0.05, now + 0.05);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
          o.connect(g); g.connect(master); o.start(now); o.stop(now + 0.45);
          sleighBell(now + 0.42, 0.02);
        } else if (kind === 'wish') {
          // 许愿灯：柔和三连音
          bell(F.A5, now + 0.00, 0.42, 0.05, 'sine');
          bell(F.C6, now + 0.11, 0.42, 0.045, 'sine');
          bell(F.E6, now + 0.22, 0.5, 0.04, 'sine');
        } else if (kind === 'gust') {
          for (let i = 0; i < 5; i++) sleighBell(now + i * 0.045, 0.026 - i * 0.003);
        } else {
          bell(F.E6, now + 0.00, 0.32, 0.06, 'sine');
          bell(F.G6, now + 0.055, 0.32, 0.055, 'sine');
          bell(F.C7, now + 0.11, 0.42, 0.05, 'sine');
          sleighBell(now + 0.02, 0.02);
        }
      } catch (e) { /* ignore */ }
    }
  };

  global.JingleBox = api;
})(window);
