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
  const cv = document.getElementById('game');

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

  // ---- touch smoke test ---------------------------------------------------
  // Synthetic-pointer pass over the core touch paths: tap-to-start, drag
  // steering, hold-to-autofire, GUI veto on icon taps, pause/resume and
  // mute round-trip. Prints a pass/fail table; leaves the game PAUSED
  // mid-level-1 so the keyboard pass can pick up from there.
  async function touchSmoke() {
    const pe = (type, gx, gy, id = 7) => {
      const rect = cv.getBoundingClientRect();
      cv.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, composed: true,
        pointerId: id, pointerType: 'touch', isPrimary: true,
        clientX: rect.left + (gx / cv.width) * rect.width,
        clientY: rect.top + (gy / cv.height) * rect.height,
      }));
    };
    const results = [];
    const check = (name, pass, detail) => {
      results.push({ name, pass: !!pass, detail: String(detail) });
      console[pass ? 'log' : 'warn']('touch smoke:', name, pass ? 'ok' : 'FAIL', detail);
      return pass;
    };

    if (st().state !== 'title') {
      console.warn('touch smoke: run from the title screen, skipping');
      return results;
    }
    window.SI.Input.isTouch = true; // force touch affordances on

    // Tap to start.
    pe('pointerdown', 240, 300);
    pe('pointerup', 240, 300);
    await sleep(450);
    check('tap-to-start', ['intro', 'play'].includes(st().state), st().state);

    // Tap past the intro (needs the 0.5s anti-double-tap guard to pass).
    await sleep(600);
    if (st().state === 'intro') {
      pe('pointerdown', 240, 300);
      pe('pointerup', 240, 300);
      await sleep(250);
    }
    check('intro tap-through', st().state === 'play', st().state);
    if (st().state !== 'play') return results;

    // Drag steering + hold-to-autofire.
    pe('pointerdown', 200, 480);
    await sleep(280);
    const s1 = st();
    check('steering follows pointer', Math.abs(s1.playerX - 200) <= 30, s1.playerX);
    check('autofire while holding', s1.bullets > 0 || s1.score > 0, 'b=' + s1.bullets + ' s=' + s1.score);

    pe('pointermove', 360, 480);
    await sleep(650);
    const s2 = st();
    check('drag to new x', Math.abs(s2.playerX - 360) <= 40, s2.playerX);
    pe('pointerup', 360, 480);

    // Pause icon + GUI veto: the icon tap must not steer.
    const beforeX = st().playerX;
    pe('pointerdown', 421, 541);
    pe('pointerup', 421, 541);
    await sleep(150);
    const s3 = st();
    check('pause icon pauses', s3.paused === true, s3.paused);
    check('icon tap does not steer', Math.abs(s3.playerX - beforeX) <= 2, s3.playerX);

    // Tap to resume.
    pe('pointerdown', 240, 300);
    pe('pointerup', 240, 300);
    await sleep(150);
    check('tap resumes', st().paused === false, st().paused);

    // Mute icon round-trip.
    pe('pointerdown', 458, 541);
    pe('pointerup', 458, 541);
    await sleep(120);
    const muted = window.SI.Audio.muted;
    pe('pointerdown', 458, 541);
    pe('pointerup', 458, 541);
    await sleep(120);
    check('mute icon round-trip', muted === true && window.SI.Audio.muted === false,
      muted + ' -> ' + window.SI.Audio.muted);

    // Leave the game paused for the keyboard pass.
    pe('pointerdown', 421, 541);
    pe('pointerup', 421, 541);
    await sleep(120);

    console.table(results);
    const failed = results.filter((r) => !r.pass);
    console.log(failed.length
      ? 'TOUCH SMOKE: ' + failed.length + ' FAILED'
      : 'TOUCH SMOKE: ALL PASS');
    return results;
  }

  (async () => {
    // Touch smoke first (from the title screen), then the keyboard bot
    // resumes wherever the smoke left off.
    try {
      await touchSmoke();
    } catch (e) {
      console.warn('touch smoke error:', e);
    }
    const s = await play();
    console.log('Bot finished:', s.state, '— score', s.score);
  })();
})();
