/* Sleigh Invaders — entities.js
 *
 * Snow, particles, floating text, the attacker formation, the player
 * team (sleigh + reindeer), the presents and the boss. Pure data +
 * update/draw functions; orchestration lives in game.js.
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  const u = SI.u;
  const C = SI.CONST;
  const S = SI.Sprites;

  // ---- snow ----------------------------------------------------------------
  const Snow = {
    flakes: [],
    init() {
      this.flakes = [];
      for (let i = 0; i < 80; i++) {
        const front = Math.random() < 0.4;
        this.flakes.push({
          x: u.rnd(0, C.W),
          y: u.rnd(0, C.H),
          front,
          s: front ? 2 : 1,
          spd: front ? u.rnd(46, 70) : u.rnd(18, 34),
          phase: u.rnd(0, 6.28),
        });
      }
    },
    update(dt, t) {
      for (const f of this.flakes) {
        f.y += f.spd * dt;
        f.x += Math.sin(t * 0.9 + f.phase) * 14 * dt;
        if (f.y > C.H + 4) { f.y = -4; f.x = u.rnd(0, C.W); }
        if (f.x > C.W + 4) f.x = -4;
        if (f.x < -4) f.x = C.W + 4;
      }
    },
    drawBack(ctx) { this._draw(ctx, false); },
    drawFront(ctx) { this._draw(ctx, true); },
    _draw(ctx, front) {
      for (const f of this.flakes) {
        if (f.front !== front) continue;
        ctx.fillStyle = front ? 'rgba(235,242,250,0.75)' : 'rgba(210,222,240,0.35)';
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
      }
    },
  };

  // ---- particles -------------------------------------------------------------
  const Particles = {
    list: [],
    burst(x, y, color, n, speed) {
      for (let i = 0; i < n; i++) {
        const ang = u.rnd(0, Math.PI * 2);
        const spd = u.rnd(speed * 0.25, speed);
        this.list.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 20,
          life: u.rnd(0.25, 0.7),
          max: 0.7,
          color,
          s: u.rndi(2, 3),
          grav: 160,
        });
      }
    },
    sparkle(x, y, color) {
      this.list.push({
        x: x + u.rnd(-6, 6),
        y: y + u.rnd(-4, 4),
        vx: u.rnd(-15, 15),
        vy: u.rnd(-70, -30),
        life: u.rnd(0.4, 0.9),
        max: 0.9,
        color,
        s: 2,
        grav: -20,
      });
    },
    update(dt) {
      for (const p of this.list) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.grav * dt;
        p.life -= dt;
      }
      this.list = this.list.filter((p) => p.life > 0);
    },
    draw(ctx) {
      for (const p of this.list) {
        ctx.globalAlpha = Math.max(0, p.life / p.max);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
      }
      ctx.globalAlpha = 1;
    },
    clear() { this.list = []; },
  };

  // ---- floating score/event text -----------------------------------------------
  const Floats = {
    list: [],
    add(x, y, str, color) {
      this.list.push({ x, y, str, color, life: 1.4, max: 1.4 });
    },
    update(dt) {
      for (const f of this.list) {
        f.y -= 26 * dt;
        f.life -= dt;
      }
      this.list = this.list.filter((f) => f.life > 0);
    },
    draw(ctx) {
      for (const f of this.list) {
        ctx.globalAlpha = Math.min(1, f.life / 0.5);
        SI.text(ctx, f.str, f.x, f.y, {
          size: 10, align: 'center', color: f.color, ls: 0, bold: true,
        });
      }
      ctx.globalAlpha = 1;
    },
    clear() { this.list = []; },
  };

  // ---- attacker formation --------------------------------------------------------
  function makeFormation(cfg) {
    const attackers = [];
    for (let r = 0; r < cfg.rows; r++) {
      for (let c = 0; c < cfg.cols; c++) {
        attackers.push({ r, c, type: cfg.rowTypes[r], alive: true });
      }
    }
    return {
      cfg,
      attackers,
      total: attackers.length,
      alive: attackers.length,
      x: (C.W - ((cfg.cols - 1) * C.CELL_W + C.CELL_W)) / 2,
      y: C.FORMATION_TOP,
      dir: 1,
      stepT: 0,
      frame: 0,
      stepCount: 0,
    };
  }

  function updateFormation(f, dt, cb) {
    if (f.alive === 0) return;
    // Fewer attackers -> faster march (classic Space Invaders curve);
    // speedMul raises it further per level (higher = faster).
    const interval = Math.max(
      0.07,
      (0.78 * Math.pow(f.alive / f.total, 0.9) + 0.06) / f.cfg.speedMul
    );
    f.stepT += dt;
    let guard = 0;
    while (f.stepT >= interval && guard++ < 4) {
      f.stepT -= interval;
      f.frame ^= 1;
      f.stepCount++;

      let minCx = Infinity, maxCx = -Infinity, maxCy = -Infinity;
      for (const a of f.attackers) {
        if (!a.alive) continue;
        const cx = f.x + a.c * C.CELL_W + C.CELL_W / 2;
        const cy = f.y + a.r * C.CELL_H + C.CELL_H / 2;
        if (cx < minCx) minCx = cx;
        if (cx > maxCx) maxCx = cx;
        if (cy > maxCy) maxCy = cy;
      }
      if (maxCy === -Infinity) return;

      // Invaders reaching the present row ends the game.
      if (maxCy + 12 >= C.PRESENT_Y - 10) {
        cb.onInvasion();
        return;
      }

      const stepPx = 10 * f.dir;
      if (minCx + stepPx < 16 || maxCx + stepPx > C.W - 16) {
        f.dir *= -1;
        f.y += 14;
      } else {
        f.x += stepPx;
      }
      if (cb.onStep) cb.onStep(f.stepCount);
    }
  }

  function attackerRect(f, a) {
    const cx = f.x + a.c * C.CELL_W + C.CELL_W / 2;
    const cy = f.y + a.r * C.CELL_H + C.CELL_H / 2;
    const cv = S[a.type][0];
    const w = cv.width * C.SCALE;
    const h = cv.height * C.SCALE;
    return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy };
  }

  function lowestPerColumn(f) {
    const map = new Map();
    for (const a of f.attackers) {
      if (!a.alive) continue;
      const cur = map.get(a.c);
      if (!cur || a.r > cur.r) map.set(a.c, a);
    }
    return Array.from(map.values());
  }

  function drawFormation(ctx, f) {
    for (const a of f.attackers) {
      if (!a.alive) continue;
      const r = attackerRect(f, a);
      SI.blit(ctx, S[a.type][f.frame], r.x, r.y, C.SCALE);
    }
  }

  // ---- presents -----------------------------------------------------------------
  function makePresents() {
    const arr = [];
    for (let i = 0; i < 4; i++) {
      arr.push({
        i,
        x: (C.W * (i + 0.5)) / 4,
        y: C.PRESENT_Y,
        hp: 3,
        maxHp: 3,
        alive: true,
        cve: null,
        flash: 0,
        variant: i,
      });
    }
    return arr;
  }

  function presentRect(pr) {
    const w = S.presents[0].width * C.SCALE;
    const h = S.presents[0].height * C.SCALE;
    return { x: pr.x - w / 2, y: C.PRESENT_Y, w, h };
  }

  function updatePresents(list, dt) {
    for (const pr of list) pr.flash = Math.max(0, pr.flash - dt);
  }

  function drawPresents(ctx, list) {
    for (const pr of list) {
      if (!pr.alive) continue;
      const r = presentRect(pr);
      SI.blit(ctx, S.presents[pr.variant], r.x, r.y, C.SCALE);
      // HP pips
      for (let i = 0; i < pr.maxHp; i++) {
        ctx.fillStyle = i < pr.hp ? '#ffd23f' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(Math.round(pr.x - 10 + i * 8), Math.round(r.y + r.h + 4), 5, 3);
      }
      if (pr.flash > 0) {
        ctx.globalAlpha = Math.min(0.75, pr.flash * 2.2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(r.x, r.y, r.w, r.h);
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---- boss --------------------------------------------------------------------
  function makeBoss() {
    return {
      x: C.W / 2,
      y: C.BOSS_Y,
      dir: 1,
      hp: 14,
      maxHp: 14,
      flash: 0,
      bombT: 2.5,
      alive: true,
    };
  }

  function bossRect(b) {
    const w = S.boss.width * C.SCALE;
    const h = S.boss.height * C.SCALE;
    return { x: b.x - w / 2, y: b.y - h / 2, w, h };
  }

  function drawBoss(ctx, b) {
    if (!b.alive) return;
    const r = bossRect(b);
    SI.blit(ctx, S.boss, r.x, r.y, C.SCALE);
    if (b.flash > 0) {
      ctx.globalAlpha = Math.min(0.8, b.flash * 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.globalAlpha = 1;
    }
    const w = 44;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(Math.round(b.x - w / 2), Math.round(r.y + r.h + 3), w, 4);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(Math.round(b.x - w / 2), Math.round(r.y + r.h + 3), Math.round(w * (b.hp / b.maxHp)), 4);
  }

  // ---- player team ----------------------------------------------------------------
  function makePlayer(reindeer) {
    return {
      x: C.W / 2,
      y: C.PLAYER_TOP,
      reindeer,
      cooldown: 0,
      invuln: 1.2,
      stun: 0,
    };
  }

  // Layout of sleigh + reindeer chain, relative to the anchor (center x).
  function teamLayout(reindeer) {
    const sleighW = S.sleigh.width * C.SCALE;               // 60
    const deerW = S.deerFrames.normal[0].width * C.SCALE;   // 39
    const totalW = sleighW + (reindeer > 0 ? 10 + (reindeer - 1) * 8 + deerW : 0);
    const parts = [{ kind: 'sleigh', x: -totalW / 2, w: sleighW }];
    if (reindeer > 0) {
      let x = -totalW / 2 + sleighW + 10;
      for (let i = 0; i < reindeer; i++) {
        parts.push({ kind: 'deer', x, w: deerW, rudolph: i === 0, i });
        x += deerW + 8;
      }
    }
    return { parts, totalW };
  }

  // Forgiving hitbox: much smaller than the visual sprite.
  function playerRect(p) {
    const { totalW } = teamLayout(p.reindeer);
    return { x: p.x - totalW * 0.2, y: p.y + 14, w: totalW * 0.4, h: 18 };
  }

  function drawPlayer(ctx, p, t) {
    const { parts } = teamLayout(p.reindeer);
    const top = p.y;
    const frame = Math.floor(t * 5) % 2;

    // Reins from the sleigh front to each reindeer.
    let sleighRight = 0;
    for (const part of parts) {
      if (part.kind === 'sleigh') sleighRight = p.x + part.x + part.w - 2;
    }
    ctx.strokeStyle = 'rgba(138,90,51,0.9)';
    ctx.lineWidth = 2;
    for (const part of parts) {
      if (part.kind !== 'deer') continue;
      const px = p.x + part.x;
      ctx.beginPath();
      ctx.moveTo(sleighRight, top + 26);
      ctx.quadraticCurveTo((sleighRight + px + 6) / 2, top + 10, px + 6, top + 14);
      ctx.stroke();
    }

    for (const part of parts) {
      const px = p.x + part.x;
      if (part.kind === 'sleigh') {
        SI.blit(ctx, S.sleigh, px, top, C.SCALE);
      } else {
        const set = part.rudolph ? S.deerFrames.rudolph : S.deerFrames.normal;
        const bob = Math.round(Math.sin(t * 3 + part.i * 1.7) * 1.5);
        SI.blit(ctx, set[frame], px, top + 10 + bob, C.SCALE);
      }
    }
  }

  // ---- exports ----------------------------------------------------------------------
  SI.Snow = Snow;
  SI.Particles = Particles;
  SI.Floats = Floats;
  SI.makeFormation = makeFormation;
  SI.updateFormation = updateFormation;
  SI.attackerRect = attackerRect;
  SI.lowestPerColumn = lowestPerColumn;
  SI.drawFormation = drawFormation;
  SI.makePresents = makePresents;
  SI.presentRect = presentRect;
  SI.updatePresents = updatePresents;
  SI.drawPresents = drawPresents;
  SI.makeBoss = makeBoss;
  SI.bossRect = bossRect;
  SI.drawBoss = drawBoss;
  SI.makePlayer = makePlayer;
  SI.teamLayout = teamLayout;
  SI.playerRect = playerRect;
  SI.drawPlayer = drawPlayer;
})(window.SI);
