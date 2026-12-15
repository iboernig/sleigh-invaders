/* Sleigh Invaders — game.js
 *
 * State machine and orchestration: title -> intro -> play -> clear ->
 * (intro | victory), plus game over. Owns scoring, collisions, the CVE
 * spawner, screen shake, HUD and all state-specific drawing.
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  const C = SI.CONST;
  const S = SI.Sprites;
  const AU = SI.Audio;
  const IN = SI.Input;
  const u = SI.u;
  const LEVELS = SI.LEVELS;

  // ---- text helper (defined in sprites.js with the other render helpers) ---------
  const text = SI.text;

  // ---- game state -------------------------------------------------------------
  const G = {
    state: 'title',
    t: 0,
    stateT: 0,
    paused: false,
    score: 0,
    hi: parseInt(u.store.get('si_hi') || '0', 10) || 0,
    lives: 3,
    extraGiven: false,
    levelIndex: 0,
    reindeer: 0,
    beam: 'single',
    player: null,
    formation: null,
    boss: null,
    presents: [],
    bullets: [],
    bombs: [],
    cveT: 0,
    bombT: 0,
    shake: 0,
    clearBonus: 0,
    clearShown: 0,
    clearTick: 0,
    reason: '',
    flybyX: -240,
    stars: [],
    bgGrad: null,
    frozen: false, // window lost focus — all timers halt
  };

  for (let i = 0; i < 44; i++) {
    G.stars.push({
      x: u.rnd(0, C.W),
      y: u.rnd(34, 320),
      s: Math.random() < 0.8 ? 1 : 2,
      phase: u.rnd(0, 6.28),
    });
  }
  SI.Snow.init();

  // ---- helpers -----------------------------------------------------------------
  function shake(mag) { G.shake = Math.max(G.shake, mag); }

  function addScore(n, x, y, label, color) {
    G.score += n;
    if (label) SI.Floats.add(x, y, label, color || '#ffd23f');
    if (!G.extraGiven && G.score >= 3000) {
      G.extraGiven = true;
      G.lives = Math.min(4, G.lives + 1);
      if (G.player) {
        SI.Floats.add(G.player.x, C.PLAYER_TOP - 20, 'EXTRA LIFE!', '#39d353');
      }
      AU.SFX.extra();
    }
  }

  function saveHi() {
    if (G.score > G.hi) {
      G.hi = G.score;
      u.store.set('si_hi', String(G.hi));
    }
  }

  // ---- state transitions ---------------------------------------------------------
  function startGame() {
    G.score = 0;
    G.lives = 3;
    G.extraGiven = false;
    G.levelIndex = 0;
    G.reindeer = 0;
    showIntro();
  }

  function showIntro() {
    const cfg = LEVELS[G.levelIndex];
    G.state = 'intro';
    G.stateT = 0;
    G.reindeer += cfg.reindeer || 0;
    G.beam = cfg.beam;
    if (cfg.reindeer > 0) AU.SFX.join();
  }

  function startLevel() {
    const cfg = LEVELS[G.levelIndex];
    G.state = 'play';
    G.paused = false;
    G.stateT = 0;
    G.player = SI.makePlayer(G.reindeer);
    G.formation = SI.makeFormation(cfg);
    G.boss = cfg.boss ? SI.makeBoss() : null;
    G.presents = SI.makePresents();
    G.bullets = [];
    G.bombs = [];
    G.bombT = 2.2;
    G.cveT = u.rnd(cfg.cveInterval[0], cfg.cveInterval[1]) + 2;
    SI.Particles.clear();
    SI.Floats.clear();
  }

  function gameOver(reason) {
    G.state = 'gameover';
    G.stateT = 0;
    G.reason = reason;
    if (G.player && reason === 'SANTA IS DOWN') G.player.stun = 9999;
    saveHi();
    AU.SFX.gameOver();
  }

  function victory() {
    G.state = 'victory';
    G.stateT = 0;
    G.flybyX = -240;
    saveHi();
    AU.SFX.victory();
  }

  // ---- play: player ------------------------------------------------------------
  const BEAM_SPECS = {
    single: [{ dx: 0, ang: 0 }],
    dual: [{ dx: -12, ang: 0 }, { dx: 12, ang: 0 }],
    spread: [{ dx: 0, ang: 0 }, { dx: -8, ang: -0.3 }, { dx: 8, ang: 0.3 }],
  };

  function fireBullets() {
    const p = G.player;
    for (const spec of BEAM_SPECS[G.beam]) {
      G.bullets.push({
        x: p.x + spec.dx,
        y: C.PLAYER_TOP - 6,
        vx: Math.sin(spec.ang) * 540,
        vy: -Math.cos(spec.ang) * 540,
      });
    }
    p.cooldown = 0.32;
    AU.SFX.shoot();
  }

  function updatePlayer(dt) {
    const p = G.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.stun = Math.max(0, p.stun - dt);
    p.cooldown = Math.max(0, p.cooldown - dt);
    if (p.stun > 0) return;
    const { totalW } = SI.teamLayout(p.reindeer);
    const minX = totalW / 2 + 6;
    const maxX = C.W - totalW / 2 - 6;
    if (IN.touch.active) {
      // Drag-to-steer: follow the pointer at full speed — never teleport,
      // so the difficulty balance is unchanged from keyboard play.
      const d = IN.touch.x - p.x;
      const maxStep = 300 * dt;
      p.x += Math.abs(d) <= maxStep ? d : Math.sign(d) * maxStep;
      p.x = u.clamp(p.x, minX, maxX);
      if (p.cooldown <= 0) fireBullets();
    } else {
      const dir = (IN.down('left') ? -1 : 0) + (IN.down('right') ? 1 : 0);
      p.x = u.clamp(p.x + dir * 300 * dt, minX, maxX);
      if (IN.down('fire') && p.cooldown <= 0) fireBullets();
    }
  }

  // ---- play: spawners -------------------------------------------------------------
  function updateBombSpawner(dt) {
    const cfg = LEVELS[G.levelIndex];
    G.bombT -= dt;
    if (G.bombT > 0 || G.formation.alive === 0) return;
    G.bombT = (1 / cfg.bombRate) * u.rnd(0.5, 1.2);
    const shooters = SI.lowestPerColumn(G.formation);
    const a = u.pick(shooters);
    const cx = G.formation.x + a.c * C.CELL_W + C.CELL_W / 2;
    const cy = G.formation.y + a.r * C.CELL_H + C.CELL_H / 2;
    const aimed = Math.random() < cfg.aimedChance;
    const vx = aimed ? u.clamp((G.player.x - cx) * 0.9, -110, 110) : 0;
    G.bombs.push({ x: cx, y: cy + 14, vx, vy: cfg.bombSpeed, color: '#ff5ec4' });
  }

  function updateCveSpawner(dt) {
    const cfg = LEVELS[G.levelIndex];
    G.cveT -= dt;
    if (G.cveT > 0) return;
    const active = G.presents.filter((pr) => pr.cve).length;
    const eligible = G.presents.filter((pr) => pr.alive && !pr.cve);
    if (active < cfg.cveMax && eligible.length) {
      const pr = u.pick(eligible);
      pr.cve = { id: 'CVE-2026-' + u.rndi(1000, 9999) };
      SI.Floats.add(pr.x, C.PRESENT_Y - 26, '! NEW CVE !', '#ff5ec4');
      AU.SFX.cve();
      G.cveT = u.rnd(cfg.cveInterval[0], cfg.cveInterval[1]);
    } else {
      G.cveT = 1.2;
    }
  }

  function updateBoss(dt) {
    const b = G.boss;
    if (!b || !b.alive) return;
    b.x += b.dir * 70 * dt;
    if (b.x < 48) { b.x = 48; b.dir = 1; }
    if (b.x > C.W - 48) { b.x = C.W - 48; b.dir = -1; }
    b.flash = Math.max(0, b.flash - dt);
    b.bombT -= dt;
    if (b.bombT <= 0) {
      b.bombT = u.rnd(2.0, 3.0);
      G.bombs.push({
        x: b.x,
        y: b.y + 16,
        vx: u.clamp((G.player.x - b.x) * 0.7, -130, 130),
        vy: 230,
        color: '#ff4d4d',
      });
      AU.SFX.ufoDrop();
    }
  }

  // ---- play: projectiles -----------------------------------------------------------
  function updateProjectiles(dt) {
    for (const b of G.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < C.HUD_H - 10 || b.x < -10 || b.x > C.W + 10) b.dead = true;
    }
    for (const b of G.bombs) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > C.GROUND_Y || b.x < -10 || b.x > C.W + 10) {
        b.dead = true;
        if (b.y > C.GROUND_Y) SI.Particles.burst(b.x, C.GROUND_Y, '#aab8c8', 4, 60);
      }
    }
  }

  function bulletRect(b) { return { x: b.x - 2, y: b.y - 7, w: 4, h: 14 }; }
  function bombRect(b) { return { x: b.x - 3, y: b.y - 6, w: 6, h: 12 }; }

  // ---- play: collisions --------------------------------------------------------------
  function collide() {
    const p = G.player;

    // Beams patch CVE-infected presents (consumes the shot); they pass
    // through healthy presents untouched.
    for (const bl of G.bullets) {
      if (bl.dead) continue;
      const br = bulletRect(bl);
      for (const pr of G.presents) {
        if (!pr.alive || !pr.cve) continue;
        if (u.overlap(br, SI.presentRect(pr))) {
          pr.cve = null;
          pr.flash = 0.35;
          addScore(50, pr.x, C.PRESENT_Y - 14, '+50 PATCHED');
          SI.Particles.burst(pr.x, C.PRESENT_Y + 14, '#ffd23f', 14, 90);
          AU.SFX.patch();
          bl.dead = true;
          break;
        }
      }
    }

    // Beams vs boss.
    if (G.boss && G.boss.alive) {
      for (const bl of G.bullets) {
        if (bl.dead) continue;
        if (u.overlap(bulletRect(bl), SI.bossRect(G.boss))) {
          G.boss.hp--;
          G.boss.flash = 0.15;
          bl.dead = true;
          SI.Particles.burst(bl.x, bl.y, '#ffd23f', 3, 60);
          AU.SFX.tick();
          if (G.boss.hp <= 0) {
            G.boss.alive = false;
            addScore(500, G.boss.x, G.boss.y + 14, '+500');
            SI.Particles.burst(G.boss.x, G.boss.y + 8, '#ff4d4d', 26, 160);
            SI.Particles.burst(G.boss.x, G.boss.y + 8, '#ffd23f', 20, 120);
            shake(8);
            AU.SFX.bossDie();
          }
          break;
        }
      }
    }

    // Beams vs attackers.
    for (const bl of G.bullets) {
      if (bl.dead) continue;
      const br = bulletRect(bl);
      for (const a of G.formation.attackers) {
        if (!a.alive) continue;
        const r = SI.attackerRect(G.formation, a);
        if (u.overlap(br, r)) {
          a.alive = false;
          G.formation.alive--;
          const meta = S.attackerMeta[a.type];
          addScore(meta.pts, r.cx, r.y, '+' + meta.pts);
          SI.Particles.burst(r.cx, r.cy, meta.color, 10, 110);
          AU.SFX.kill();
          bl.dead = true;
          break;
        }
      }
    }

    // Beams vs bombs (defense in depth).
    for (const bl of G.bullets) {
      if (bl.dead) continue;
      for (const bm of G.bombs) {
        if (bm.dead) continue;
        if (u.overlap(bulletRect(bl), bombRect(bm))) {
          bl.dead = true;
          bm.dead = true;
          SI.Particles.burst(bm.x, bm.y, bm.color, 5, 80);
          AU.SFX.pop();
          break;
        }
      }
    }

    // Bombs vs presents. A bomb hitting a CVE-infected present
    // compromises it instantly — patch fast!
    for (const bm of G.bombs) {
      if (bm.dead) continue;
      const bmr = bombRect(bm);
      for (const pr of G.presents) {
        if (!pr.alive) continue;
        if (!u.overlap(bmr, SI.presentRect(pr))) continue;
        bm.dead = true;
        if (pr.cve) {
          pr.alive = false;
          pr.hp = 0;
          pr.cve = null;
          SI.Floats.add(pr.x, C.PRESENT_Y, 'PWNED!', '#ff4d4d');
          SI.Particles.burst(pr.x, C.PRESENT_Y + 14, '#ff4d4d', 24, 150);
          SI.Particles.burst(pr.x, C.PRESENT_Y + 14, '#ff9e2c', 16, 110);
          shake(7);
          AU.SFX.compromised();
        } else {
          pr.hp--;
          pr.flash = 0.3;
          SI.Particles.burst(bm.x, bm.y, '#ffffff', 6, 70);
          AU.SFX.thud();
          if (pr.hp <= 0) {
            pr.alive = false;
            SI.Floats.add(pr.x, C.PRESENT_Y, 'PRESENT LOST', '#ff4d4d');
            SI.Particles.burst(pr.x, C.PRESENT_Y + 14, '#ff9e2c', 18, 120);
            shake(6);
            AU.SFX.compromised();
          }
        }
        break;
      }
    }

    // Bombs vs sleigh.
    if (p.stun <= 0 && p.invuln <= 0) {
      const pr = SI.playerRect(p);
      for (const bm of G.bombs) {
        if (bm.dead) continue;
        if (u.overlap(bombRect(bm), pr)) {
          bm.dead = true;
          G.lives--;
          SI.Particles.burst(p.x, C.PLAYER_TOP + 16, '#e03434', 22, 150);
          shake(8);
          AU.SFX.hit();
          if (G.lives <= 0) {
            gameOver('SANTA IS DOWN');
            return;
          }
          p.stun = 0.8;
          p.invuln = 2.6;
          break;
        }
      }
    }
  }

  // ---- state updates -----------------------------------------------------------------
  function updatePlay(taps, dt) {
    if (IN.pressed('pause')) G.paused = !G.paused;
    // Touch: pause/mute icon hits (vetoed from steering in input.js),
    // and tap-anywhere to leave the pause overlay.
    for (const t of taps) {
      if (hitRect(t, pauseRect())) G.paused = !G.paused;
      else if (hitRect(t, muteRect())) AU.toggle();
      else if (G.paused) G.paused = false;
    }
    if (G.paused) return;

    updatePlayer(dt);
    if (G.state !== 'play') return;

    SI.updateFormation(G.formation, dt, {
      onStep: (n) => AU.SFX.march(n),
      onInvasion: () => gameOver('THE INVADERS BROKE THROUGH'),
    });
    if (G.state !== 'play') return;

    updateBombSpawner(dt);
    updateBoss(dt);
    updateCveSpawner(dt);
    updateProjectiles(dt);
    SI.updatePresents(G.presents, dt);
    collide();
    if (G.state !== 'play') return;

    G.bullets = G.bullets.filter((b) => !b.dead);
    G.bombs = G.bombs.filter((b) => !b.dead);

    if (G.presents.every((pr) => !pr.alive)) {
      gameOver('ALL PRESENTS COMPROMISED');
      return;
    }

    // Level clear: formation wiped (and boss down, if any).
    if (G.formation.alive === 0 && (!G.boss || !G.boss.alive)) {
      G.state = 'clear';
      G.stateT = 0;
      G.clearBonus = G.presents.filter((pr) => pr.alive).length * 100;
      G.clearShown = 0;
      G.clearTick = 0.6;
      G.bullets = [];
      G.bombs = [];
      AU.SFX.levelClear();
    }
  }

  function advanceClear() {
    if (G.levelIndex < LEVELS.length - 1) {
      G.levelIndex++;
      showIntro();
    } else {
      victory();
    }
  }

  function updateClear(taps, dt) {
    G.stateT += dt;
    G.clearTick -= dt;
    if (G.clearTick <= 0 && G.clearShown < G.clearBonus) {
      G.clearTick = 0.16;
      G.clearShown += 100;
      addScore(100);
      AU.SFX.tick();
    }
    const done = G.clearShown >= G.clearBonus;
    if (IN.pressed('confirm') || taps.length) {
      addScore(G.clearBonus - G.clearShown);
      G.clearShown = G.clearBonus;
      advanceClear();
    } else if (done && G.stateT > 2.8) {
      advanceClear();
    }
  }

  function updateIntro(taps, dt) {
    G.stateT += dt;
    // Enter skips immediately; taps need 0.5s so the "tap to start" tap
    // can't also skip the intro (anti-double-tap guard).
    const skip = IN.pressed('confirm') || (G.stateT > 0.5 && taps.length);
    if (G.stateT > 2.8 || skip) startLevel();
  }

  function updateTitle(taps) {
    if (IN.pressed('confirm') || IN.pressed('fire') || taps.length) startGame();
  }

  function updateGameOver(taps, dt) {
    G.stateT += dt;
    if (G.stateT > 0.8 && (IN.pressed('confirm') || taps.length)) G.state = 'title';
  }

  function updateVictory(taps, dt) {
    G.stateT += dt;
    G.flybyX += 130 * dt;
    if (G.flybyX > C.W + 240) G.flybyX = -240;
    if (Math.random() < 0.35) {
      SI.Particles.sparkle(G.flybyX - 60 + u.rnd(-20, 20), 320, '#ffd23f');
    }
    if (G.stateT > 1 && (IN.pressed('confirm') || taps.length)) G.state = 'title';
  }

  // ---- drawing --------------------------------------------------------------------
  function drawBg(ctx) {
    if (!G.bgGrad) {
      const g = ctx.createLinearGradient(0, 0, 0, C.H);
      g.addColorStop(0, '#0a0e1c');
      g.addColorStop(0.7, '#111a33');
      g.addColorStop(1, '#0a0e1c');
      G.bgGrad = g;
    }
    ctx.fillStyle = G.bgGrad;
    ctx.fillRect(0, 0, C.W, C.H);

    for (const s of G.stars) {
      const a = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(G.t * 1.7 + s.phase));
      ctx.fillStyle = 'rgba(200,215,235,' + a.toFixed(3) + ')';
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }

    // Moon
    ctx.fillStyle = '#dfe6f0';
    ctx.beginPath();
    ctx.arc(C.W - 52, 58, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,165,190,0.5)';
    ctx.beginPath();
    ctx.arc(C.W - 56, 54, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(C.W - 47, 62, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Snow ground
    ctx.fillStyle = '#dfe8f4';
    ctx.fillRect(0, 526, C.W, C.H - 526);
    ctx.fillStyle = 'rgba(150,170,200,0.35)';
    for (let x = 6; x < C.W; x += 16) {
      ctx.fillRect(x + ((x / 16) % 3) * 3, 532 + ((x * 7) % 9), 2, 2);
    }
  }

  function drawHUD(ctx) {
    text(ctx, 'SCORE', 10, 8, { size: 10, color: '#5b6b80' });
    text(ctx, u.pad(G.score), 62, 6, { size: 13, color: '#ffffff' });
    text(ctx, 'HI', C.W / 2 - 30, 8, { size: 10, color: '#5b6b80' });
    text(ctx, u.pad(Math.max(G.hi, G.score)), C.W / 2 - 6, 6, { size: 13, color: '#ffd23f' });
    text(ctx, 'LV' + (G.levelIndex + 1), C.W - 10, 6, { size: 13, align: 'right', color: '#ffd23f' });

    for (let i = 0; i < G.lives; i++) {
      SI.blit(ctx, S.sleigh, 10 + i * 30, C.H - 24, 1.2);
    }
    if (IN.isTouch) {
      if (G.state === 'play') drawTouchIcons(ctx);
    } else {
      text(ctx, AU.muted ? 'MUTED [M]' : 'SOUND [M]', C.W - 8, C.H - 18, {
        size: 9, align: 'right', color: '#4a5a70',
      });
    }
  }

  // ---- touch GUI: tappable pause / mute icons --------------------------------
  // Generous hitboxes (taps rarely land dead-center), bottom-right corner,
  // clear of the lives icons on the left.
  function pauseRect() { return { x: C.W - 76, y: C.H - 34, w: 34, h: 30 }; }
  function muteRect() { return { x: C.W - 38, y: C.H - 34, w: 32, h: 30 }; }
  function hitRect(p, r) {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  function iconPlate(ctx, r) {
    ctx.fillStyle = 'rgba(10,14,26,0.78)';
    ctx.fillRect(Math.round(r.x + 2), Math.round(r.y + 2), r.w - 4, r.h - 4);
    ctx.strokeStyle = 'rgba(200,215,235,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(r.x + 2) + 0.5, Math.round(r.y + 2) + 0.5, r.w - 5, r.h - 5);
  }

  function drawTouchIcons(ctx) {
    const pr = pauseRect();
    const mr = muteRect();
    iconPlate(ctx, pr);
    iconPlate(ctx, mr);

    // Pause: two bars.
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(Math.round(pr.x + 11), Math.round(pr.y + 7), 4, 16);
    ctx.fillRect(Math.round(pr.x + 19), Math.round(pr.y + 7), 4, 16);

    // Mute: speaker + waves, or a red slash when muted.
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(mr.x + 6, mr.y + 11);
    ctx.lineTo(mr.x + 11, mr.y + 11);
    ctx.lineTo(mr.x + 16, mr.y + 6);
    ctx.lineTo(mr.x + 16, mr.y + 24);
    ctx.lineTo(mr.x + 11, mr.y + 19);
    ctx.lineTo(mr.x + 6, mr.y + 19);
    ctx.closePath();
    ctx.fill();
    if (AU.muted) {
      ctx.strokeStyle = '#ff4d4d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(mr.x + 19, mr.y + 8);
      ctx.lineTo(mr.x + 26, mr.y + 22);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(mr.x + 18, mr.y + 15, 5, -0.9, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mr.x + 18, mr.y + 15, 9, -0.8, 0.8);
      ctx.stroke();
    }
  }

  // Icon taps must not steer the sleigh — input.js asks this before
  // binding a pointer to steering. Touch-only: desktop mouse clicks in
  // the bottom-right stay ordinary steering input, not invisible buttons.
  IN.guiTest = (x, y) =>
    IN.isTouch &&
    G.state === 'play' &&
    (hitRect({ x, y }, pauseRect()) || hitRect({ x, y }, muteRect()));

  function drawCveLabels(ctx) {
    for (const pr of G.presents) {
      if (!pr.alive || !pr.cve) continue;
      if (Math.sin(G.t * 9) < -0.35) continue;
      const label = pr.cve.id;
      ctx.font = 'bold 9px "Courier New", monospace';
      ctx.letterSpacing = '0px';
      const w = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(12,6,14,0.8)';
      ctx.fillRect(Math.round(pr.x - w / 2 - 3), C.PRESENT_Y - 20, Math.round(w + 6), 12);
      text(ctx, label, pr.x, C.PRESENT_Y - 19, { size: 9, align: 'center', color: '#ff5ec4', ls: 0 });
      const r = SI.presentRect(pr);
      ctx.strokeStyle = 'rgba(255,77,77,' + (0.45 + 0.4 * Math.sin(G.t * 9)).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
    }
  }

  function drawBullets(ctx) {
    // Baked beam sprites carry their own glow — no runtime shadowBlur,
    // which is prohibitively slow on iOS canvas implementations. The
    // spread beam's fixed tilt (±0.3 rad) has pre-baked variants so no
    // runtime rotation is needed at all; if a future beam spec adds
    // other angles, bake matching variants in sprites.js.
    for (const b of G.bullets) {
      const ang = Math.atan2(b.vy, b.vx) + Math.PI / 2;
      const cv = Math.abs(ang) < 0.05 ? S.beamStraight : (ang > 0 ? S.beamRight : S.beamLeft);
      SI.blit(ctx, cv, b.x - cv.width / 2, b.y - cv.height / 2, 1);
    }
  }

  function drawBombs(ctx) {
    for (const b of G.bombs) {
      for (let i = 0; i < 3; i++) {
        const yy = b.y - 5 + i * 4;
        const xx = b.x + Math.sin(b.y * 0.09 + i * 2.1) * 2;
        ctx.fillStyle = i === 1 ? '#ffffff' : b.color;
        ctx.fillRect(Math.round(xx) - 2, Math.round(yy), 4, 4);
      }
    }
  }

  function drawWorld(ctx) {
    const p = G.player;
    const sx = G.shake > 0 ? u.rnd(-G.shake, G.shake) : 0;
    const sy = G.shake > 0 ? u.rnd(-G.shake, G.shake) : 0;
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));

    SI.drawPresents(ctx, G.presents);
    drawCveLabels(ctx);
    SI.drawFormation(ctx, G.formation);
    if (G.boss) SI.drawBoss(ctx, G.boss);
    drawBombs(ctx);
    drawBullets(ctx);
    const blink = p.invuln > 0 && Math.floor(G.t * 14) % 2 === 0;
    if (!blink && p.stun <= 0) SI.drawPlayer(ctx, p, G.t);
    SI.Particles.draw(ctx);
    SI.Floats.draw(ctx);

    ctx.restore();
    drawHUD(ctx);
  }

  function drawTitle(ctx) {
    const cx = C.W / 2;
    const f = Math.floor(G.t * 2) % 2;

    SI.blitCenter(ctx, S.A[f], cx - 130, 252, C.SCALE);
    SI.blitCenter(ctx, S.B[f], cx, 252, C.SCALE);
    SI.blitCenter(ctx, S.C[f], cx + 130, 252, C.SCALE);
    for (let i = 0; i < 4; i++) {
      SI.blitCenter(ctx, S.presents[i], (C.W * (i + 0.5)) / 4, 301, C.SCALE);
    }

    text(ctx, 'SLEIGH', cx, 92, { size: 52, align: 'center', color: '#ffd23f', shadow: '#8f1d1d', sx: 3, sy: 3, ls: 8 });
    text(ctx, 'INVADERS', cx, 150, { size: 52, align: 'center', color: '#ffd23f', shadow: '#8f1d1d', sx: 3, sy: 3, ls: 8 });
    text(ctx, 'CHRISTMAS CVE DEFENSE', cx, 214, { size: 13, align: 'center', color: '#4dd6ff', ls: 4 });

    if (Math.sin(G.t * 4) > -0.25) {
      text(ctx, IN.isTouch ? 'TAP TO START' : 'PRESS ENTER TO START', cx, 342, { size: 15, align: 'center', color: '#ffffff', ls: 2 });
    }
    text(ctx, 'PROTECT THE PRESENTS · PATCH THE CVES', cx, 374, { size: 10, align: 'center', color: '#ff5ec4', ls: 1 });
    if (IN.isTouch) {
      text(ctx, 'DRAG TO STEER · HOLD TO FIRE', cx, 404, { size: 10, align: 'center', color: '#aab8c8', ls: 1 });
    } else {
      text(ctx, 'MOVE: ARROWS / A D      FIRE: SPACE', cx, 404, { size: 10, align: 'center', color: '#aab8c8', ls: 1 });
      text(ctx, 'PAUSE: P      MUTE: M', cx, 420, { size: 10, align: 'center', color: '#aab8c8', ls: 1 });
    }
    text(ctx, 'HI-SCORE  ' + u.pad(Math.max(G.hi, G.score)), cx, 448, { size: 12, align: 'center', color: '#ffd23f', ls: 2 });

    SI.drawPlayer(ctx, { x: cx, y: 474, reindeer: 2 }, G.t);
    text(ctx, 'NORTH POLE SEC-OPS · 2026', cx, C.H - 16, { size: 9, align: 'center', color: '#5b6b80', ls: 2 });
  }

  function drawIntro(ctx) {
    const cfg = LEVELS[G.levelIndex];
    const cx = C.W / 2;
    text(ctx, 'LEVEL ' + (G.levelIndex + 1), cx, 128, { size: 26, align: 'center', color: '#ffffff', ls: 6 });
    text(ctx, cfg.name, cx, 172, { size: 20, align: 'center', color: '#ffd23f', ls: 4 });
    text(ctx, cfg.flavor, cx, 208, { size: 11, align: 'center', color: '#aab8c8', ls: 1 });
    SI.drawPlayer(ctx, { x: cx, y: 280, reindeer: G.reindeer }, G.t);
    text(ctx, 'BEAM: ' + G.beam.toUpperCase(), cx, 350, { size: 12, align: 'center', color: '#4dd6ff', ls: 3 });
    if (cfg.joinName && Math.sin(G.t * 5) > -0.3) {
      text(ctx, '* ' + cfg.joinName + ' JOINS THE TEAM *', cx, 384, { size: 13, align: 'center', color: '#39d353', ls: 2 });
    }
    if (cfg.boss) {
      text(ctx, 'WARNING: ZERO-DAY MOTHERSHIP DETECTED', cx, 412, { size: 10, align: 'center', color: '#ff4d4d', ls: 1 });
    }
    if (Math.sin(G.t * 4) > -0.25) {
      text(ctx, 'GET READY...', cx, 448, { size: 12, align: 'center', color: '#ffffff', ls: 3 });
    }
  }

  function drawClear(ctx) {
    drawWorld(ctx);
    ctx.fillStyle = 'rgba(4,6,14,0.55)';
    ctx.fillRect(0, 0, C.W, C.H);
    const cx = C.W / 2;
    text(ctx, 'LEVEL CLEAR!', cx, 168, { size: 28, align: 'center', color: '#ffd23f', shadow: '#8f1d1d', sx: 2, sy: 2, ls: 5 });
    text(ctx, 'PRESENTS SAVED BONUS', cx, 224, { size: 12, align: 'center', color: '#aab8c8', ls: 3 });
    text(ctx, '+' + G.clearShown, cx, 248, { size: 20, align: 'center', color: '#ffffff', ls: 3 });
    const alive = G.presents.filter((pr) => pr.alive);
    alive.forEach((pr, i) => {
      SI.blitCenter(ctx, S.presents[pr.variant], cx - alive.length * 24 + i * 48 + 24, 300, 2);
    });
    if (G.clearShown >= G.clearBonus) {
      if (G.levelIndex < LEVELS.length - 1) {
        const nxt = LEVELS[G.levelIndex + 1];
        text(ctx, 'NEXT: LEVEL ' + (G.levelIndex + 2) + ' - ' + nxt.name, cx, 358, { size: 12, align: 'center', color: '#4dd6ff', ls: 2 });
      }
      if (Math.sin(G.t * 4) > -0.25) {
        text(ctx, IN.isTouch ? 'TAP' : 'PRESS ENTER', cx, 394, { size: 11, align: 'center', color: '#aab8c8', ls: 2 });
      }
    }
  }

  function drawGameOver(ctx) {
    drawWorld(ctx);
    ctx.fillStyle = 'rgba(10,2,2,0.62)';
    ctx.fillRect(0, 0, C.W, C.H);
    const cx = C.W / 2;
    text(ctx, 'GAME OVER', cx, 178, { size: 36, align: 'center', color: '#ff4d4d', shadow: '#5c0d0d', sx: 3, sy: 3, ls: 6 });
    text(ctx, G.reason, cx, 238, { size: 12, align: 'center', color: '#aab8c8', ls: 3 });
    text(ctx, 'SCORE  ' + u.pad(G.score), cx, 282, { size: 14, align: 'center', color: '#ffffff', ls: 3 });
    text(ctx, 'HI-SCORE  ' + u.pad(Math.max(G.hi, G.score)), cx, 308, { size: 12, align: 'center', color: '#ffd23f', ls: 3 });
    if (G.stateT > 0.8 && Math.sin(G.t * 4) > -0.25) {
      text(ctx, IN.isTouch ? 'TAP' : 'PRESS ENTER', cx, 362, { size: 12, align: 'center', color: '#aab8c8', ls: 2 });
    }
  }

  function drawVictory(ctx) {
    const cx = C.W / 2;
    SI.drawPlayer(ctx, { x: G.flybyX, y: 300, reindeer: 2 }, G.t);
    SI.Particles.draw(ctx);
    text(ctx, 'CHRISTMAS SAVED!', cx, 118, { size: 30, align: 'center', color: '#ffd23f', shadow: '#8f1d1d', sx: 2, sy: 2, ls: 4 });
    text(ctx, 'ALL CVES PATCHED - THE PRESENTS ARE SECURE', cx, 176, { size: 11, align: 'center', color: '#aab8c8', ls: 1 });
    text(ctx, 'MERRY CHRISTMAS! 🎄', cx, 244, { size: 16, align: 'center', color: '#ff5ec4', ls: 3 });
    for (let i = 0; i < 4; i++) {
      SI.blitCenter(ctx, S.presents[i], (C.W * (i + 0.5)) / 4, 420, C.SCALE);
    }
    text(ctx, 'SCORE  ' + u.pad(G.score), cx, 478, { size: 13, align: 'center', color: '#ffffff', ls: 3 });
    text(ctx, 'HI-SCORE  ' + u.pad(Math.max(G.hi, G.score)), cx, 502, { size: 11, align: 'center', color: '#ffd23f', ls: 3 });
    if (Math.sin(G.t * 4) > -0.25) {
      text(ctx, IN.isTouch ? 'TAP' : 'PRESS ENTER', cx, 534, { size: 11, align: 'center', color: '#aab8c8', ls: 2 });
    }
  }

  function drawPause(ctx) {
    const cx = C.W / 2;
    ctx.fillStyle = 'rgba(4,6,14,0.6)';
    ctx.fillRect(0, 0, C.W, C.H);
    text(ctx, 'PAUSED', cx, 256, { size: 26, align: 'center', color: '#ffd23f', ls: 6 });
    text(ctx, IN.isTouch ? 'TAP TO RESUME' : 'PRESS P TO RESUME', cx, 300, { size: 11, align: 'center', color: '#aab8c8', ls: 2 });
  }

  // ---- public API ---------------------------------------------------------------------
  SI.Game = {
    update(dt) {
      if (G.frozen) return; // unfocused: halt intro/clear/title timers too
      G.t += dt;
      if (IN.pressed('mute')) AU.toggle();
      const taps = IN.drainTaps();
      SI.Snow.update(dt, G.t);
      SI.Particles.update(dt);
      SI.Floats.update(dt);
      G.shake = Math.max(0, G.shake - 26 * dt);

      switch (G.state) {
        case 'title': updateTitle(taps); break;
        case 'intro': updateIntro(taps, dt); break;
        case 'play': updatePlay(taps, dt); break;
        case 'clear': updateClear(taps, dt); break;
        case 'gameover': updateGameOver(taps, dt); break;
        case 'victory': updateVictory(taps, dt); break;
      }
    },

    draw(ctx) {
      ctx.imageSmoothingEnabled = false;
      drawBg(ctx);
      SI.Snow.drawBack(ctx);

      switch (G.state) {
        case 'title': drawTitle(ctx); break;
        case 'intro': drawIntro(ctx); break;
        case 'play':
          drawWorld(ctx);
          if (G.paused) drawPause(ctx);
          break;
        case 'clear': drawClear(ctx); break;
        case 'gameover': drawGameOver(ctx); break;
        case 'victory': drawVictory(ctx); break;
      }

      SI.Snow.drawFront(ctx);
    },

    autopause() {
      IN.clear();
      G.frozen = true;
      if (G.state === 'play') G.paused = true;
    },

    refocus() {
      G.frozen = false;
    },

    // Debug/testing hook: read-only state snapshot.
    getState() {
      return {
        state: G.state,
        paused: G.paused,
        score: G.score,
        hi: G.hi,
        lives: G.lives,
        levelIndex: G.levelIndex,
        reindeer: G.reindeer,
        beam: G.beam,
        formationAlive: G.formation ? G.formation.alive : null,
        presents: G.presents.map((pr) => ({
          alive: pr.alive, hp: pr.hp, cve: pr.cve ? pr.cve.id : null,
        })),
        bullets: G.bullets.length,
        bombs: G.bombs.map((b) => ({ x: Math.round(b.x), y: Math.round(b.y) })),
        bossHp: G.boss ? G.boss.hp : null,
        playerX: G.player ? Math.round(G.player.x) : null,
        reason: G.reason,
        frozen: G.frozen,
      };
    },
  };

  // Dev/testing hooks — not used by the game itself. See README.
  SI.Game._debug = {
    startLevel(i) {
      i = u.clamp(i | 0, 0, LEVELS.length - 1);
      G.score = G.score || 0;
      G.lives = 3;
      G.extraGiven = false;
      G.levelIndex = i;
      // Reindeer that would have joined in earlier levels.
      G.reindeer = Math.max(0, i - 1);
      showIntro(); // adds this level's own join
    },
    winGame() {
      victory();
    },
  };
})(window.SI);
