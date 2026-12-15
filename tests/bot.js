/* Sleigh Invaders — tests/bot.js
 *
 * A self-playing harness for smoke-testing the game, built on the
 * SI.Game.getState() / SI.Game._debug hooks. Paste this file's contents
 * into the browser console while the game is running (title screen or
 * in-game) and it will play until it wins or dies, logging progress.
 *
 *   fetch('tests/bot.js').then(r => r.text()).then(eval)
 *
 * The bot camps under the healthiest present (presents soak bombs),
 * patches CVEs as they appear, and dodges bombs at the last moment.
 * It is deliberately simple — it verifies mechanics, it does not win
 * every run.
 */
(function () {
  'use strict';

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const st = () => window.SI.Game.getState();
  const kd = (c) => window.dispatchEvent(new KeyboardEvent('keydown', { code: c }));
  const ku = (c) => window.dispatchEvent(new KeyboardEvent('keyup', { code: c }));

  async function play() {
    const log = [];
    let lastKey = '';
    const mark = (s) => {
      const key = s.state + ':' + s.levelIndex + ':' + s.formationAlive + ':' + s.bossHp;
      if (key === lastKey) return;
      lastKey = key;
      log.push({
        t: Math.round((Date.now() - t0) / 1000),
        state: s.state,
        level: s.levelIndex + 1,
        score: s.score,
        formation: s.formationAlive,
        bossHp: s.bossHp,
        lives: s.lives,
        presents: s.presents.filter((p) => p.alive).length,
      });
    };

    const t0 = Date.now();
    let sweepDir = 1;
    let s = st();

    // Start from the title screen if necessary.
    if (s.state === 'title') {
      kd('Enter');
      await sleep(150);
      ku('Enter');
      await sleep(500);
      s = st();
    }

    while ((Date.now() - t0) < 300000) {
      s = st();
      mark(s);
      if (s.state === 'victory' || s.state === 'gameover') break;
      if (s.state === 'intro' || s.state === 'clear') {
        kd('Enter');
        await sleep(120);
        ku('Enter');
        await sleep(700);
        continue;
      }
      if (s.state !== 'play') {
        await sleep(200);
        continue;
      }
      if (s.paused) {
        kd('KeyP');
        await sleep(80);
        ku('KeyP');
        continue;
      }

      // Priority 1: patch any CVE.
      const cve = s.presents.findIndex((p) => p.cve && p.alive);
      let target = null;
      if (cve >= 0) target = [60, 180, 300, 420][cve];

      // Priority 2: last-second bomb dodge.
      let move = null;
      let dodged = false;
      for (const b of s.bombs) {
        if (b.y > 360 && b.y < 485 && Math.abs(b.x - s.playerX) < 40) {
          move = b.x > s.playerX ? 'ArrowLeft' : 'ArrowRight';
          dodged = true;
          break;
        }
      }

      // Priority 3: camp under the healthiest present (it soaks bombs).
      if (!dodged) {
        if (target !== null) {
          const d = target - s.playerX;
          if (Math.abs(d) > 5) move = d < 0 ? 'ArrowLeft' : 'ArrowRight';
        } else {
          const alive = s.presents
            .map((p, i) => ({ i, hp: p.hp, alive: p.alive }))
            .filter((p) => p.alive)
            .sort((a, b) => b.hp - a.hp);
          const camp = alive.length ? [60, 180, 300, 420][alive[0].i] : 240;
          const d = camp - s.playerX;
          if (Math.abs(d) > 30) move = d < 0 ? 'ArrowLeft' : 'ArrowRight';
          else {
            if (s.playerX > camp + 60) sweepDir = -1;
            if (s.playerX < camp - 60) sweepDir = 1;
            move = sweepDir > 0 ? 'ArrowRight' : 'ArrowLeft';
          }
        }
      }

      kd('Space');
      if (move) kd(move);
      await sleep(110);
      ku('Space');
      if (move) ku(move);
      await sleep(15);
    }

    s = st();
    console.log(
      '%c BOT DONE ' + s.state.toUpperCase() + ' ',
      'background:#ffd23f;color:#000;font-weight:bold',
      { score: s.score, level: s.levelIndex + 1, reason: s.reason || '-' }
    );
    console.table(log);
    return s;
  }

  play().then((s) => {
    console.log('Bot finished:', s.state, '— score', s.score);
  });
})();
