/* Sleigh Invaders — audio.js
 *
 * Procedural Web Audio: every sound effect and jingle is synthesized.
 * No audio files. Mute state persists in localStorage.
 *
 * The AudioContext is created/resumed on the first keydown (user
 * gesture) via Input -> Audio.ensure().
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  const store = SI.u.store;
  const A = { ctx: null, muted: store.get('si_mute') === '1' };

  function ensure() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!A.ctx) {
      try { A.ctx = new AC(); } catch (e) { return; }
    }
    if (A.ctx.state === 'suspended') A.ctx.resume();
  }

  function tone(freq, dur, opts) {
    opts = opts || {};
    if (A.muted || !A.ctx) return;
    const ctx = A.ctx;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slide) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freq + opts.slide), t0 + dur);
    }
    const v = opts.vol == null ? 0.12 : opts.vol;
    g.gain.setValueAtTime(v, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, opts) {
    opts = opts || {};
    if (A.muted || !A.ctx) return;
    const ctx = A.ctx;
    const t0 = ctx.currentTime + (opts.delay || 0);
    const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = opts.freq == null ? 1200 : opts.freq;
    const g = ctx.createGain();
    g.gain.value = opts.vol == null ? 0.2 : opts.vol;
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(t0);
  }

  // Classic four-note descending march; tempo scales with the swarm size.
  const MARCH = [150, 134, 120, 106];

  A.SFX = {
    march(step) { tone(MARCH[step % 4], 0.07, { vol: 0.045 }); },
    shoot() { tone(920, 0.08, { vol: 0.07, slide: -650 }); },
    kill() {
      noise(0.14, { vol: 0.18, freq: 1600 });
      tone(340, 0.09, { type: 'sawtooth', vol: 0.07, slide: -220 });
    },
    pop() { noise(0.05, { vol: 0.1, freq: 2400 }); },
    thud() { noise(0.09, { vol: 0.16, freq: 700 }); },
    tick() { tone(880, 0.05, { vol: 0.06 }); },
    patch() {
      tone(660, 0.07, { vol: 0.09 });
      tone(880, 0.07, { vol: 0.09, delay: 0.07 });
      tone(1320, 0.1, { vol: 0.09, delay: 0.14 });
    },
    cve() {
      tone(220, 0.13, { type: 'sawtooth', vol: 0.08 });
      tone(175, 0.16, { type: 'sawtooth', vol: 0.08, delay: 0.14 });
    },
    compromised() {
      noise(0.5, { vol: 0.26, freq: 600 });
      tone(200, 0.45, { type: 'sawtooth', vol: 0.1, slide: -140 });
    },
    hit() {
      noise(0.35, { vol: 0.28, freq: 900 });
      tone(160, 0.3, { type: 'sawtooth', vol: 0.12, slide: -110 });
    },
    ufoDrop() { tone(560, 0.12, { type: 'triangle', vol: 0.07, slide: 180 }); },
    bossDie() {
      noise(0.7, { vol: 0.3, freq: 800 });
      tone(110, 0.6, { type: 'sawtooth', vol: 0.12, slide: -80 });
    },
    extra() {
      [880, 1109, 1318, 1760].forEach((f, i) => tone(f, 0.09, { vol: 0.08, delay: i * 0.08 }));
    },
    join() {
      [660, 784, 988, 1318].forEach((f, i) => tone(f, 0.1, { vol: 0.09, delay: i * 0.09 }));
    },
    levelClear() {
      // "Jingle bells, jingle bells..."
      const seq = [
        [659, 0], [659, 0.15], [659, 0.3],
        [659, 0.55], [659, 0.7], [659, 0.85],
        [659, 1.1], [784, 1.25], [523, 1.4], [587, 1.55], [659, 1.7],
      ];
      for (const [f, d] of seq) tone(f, 0.12, { vol: 0.09, delay: d });
    },
    victory() {
      const seq = [
        [523, 0], [659, 0.13], [784, 0.26], [1047, 0.39],
        [784, 0.6], [880, 0.73], [988, 0.86], [1047, 0.99], [1319, 1.25],
      ];
      for (const [f, d] of seq) tone(f, 0.16, { vol: 0.1, delay: d });
      tone(1568, 0.5, { type: 'triangle', vol: 0.09, delay: 1.5 });
    },
    gameOver() {
      const seq = [[392, 0], [330, 0.22], [262, 0.44], [196, 0.7]];
      for (const [f, d] of seq) tone(f, 0.24, { type: 'sawtooth', vol: 0.12, delay: d });
      noise(0.6, { vol: 0.14, freq: 400, delay: 0.7 });
    },
  };

  A.ensure = ensure;
  A.toggle = function () {
    A.muted = !A.muted;
    store.set('si_mute', A.muted ? '1' : '0');
    if (!A.muted) {
      ensure();
      A.SFX.tick();
    }
  };

  SI.Audio = A;
})(window.SI);
