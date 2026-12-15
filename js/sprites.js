/* Sleigh Invaders — sprites.js
 *
 * All sprites are pixel grids defined in code and baked to offscreen
 * canvases at load time. No image assets anywhere.
 *
 * Grid characters map to palette colors via PAL (with per-sprite
 * overrides); '.' and ' ' are transparent.
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  // ---- shared layout constants ------------------------------------------
  SI.CONST = {
    W: 480,
    H: 560,
    HUD_H: 26,
    BOSS_Y: 36,
    FORMATION_TOP: 70,
    PRESENT_Y: 392,   // top edge of the present row
    PLAYER_TOP: 464,  // top edge of the sleigh art
    GROUND_Y: 520,    // where bombs splat
    CELL_W: 40,       // formation cell size (px)
    CELL_H: 34,
    SCALE: 3,         // one grid cell -> 3 canvas px
  };

  // ---- small utilities ----------------------------------------------------
  const u = {
    rnd(a, b) { return a + Math.random() * (b - a); },
    rndi(a, b) { return Math.floor(a + Math.random() * (b - a + 1)); },
    pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    clamp(v, a, b) { return v < a ? a : v > b ? b : v; },
    pad(n, w) { return String(Math.max(0, Math.floor(n))).padStart(w || 6, '0'); },
    overlap(a, b) {
      return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    },
    store: {
      get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
    },
  };
  SI.u = u;

  // ---- palette -------------------------------------------------------------
  const PAL = {
    R: '#e03131', r: '#8f1d1d',   // santa red / sleigh dark red
    W: '#f8fafc', w: '#aab8c8',   // white / shade
    S: '#f2c49b',                 // skin
    G: '#ffd23f', g: '#b98a12',   // gold / dark gold
    B: '#a2703f', b: '#6b4523',   // brown / dark brown
    N: '#ff4d4d',                 // rudolph nose
    K: '#0c1018',                 // near black
    A: '#3ddc5a',                 // grinch green
    C: '#4dd6ff',                 // cyan
    M: '#ff5ec4',                 // magenta
    D: 'rgba(255,210,63,0.45)',   // beam soft edge
    F: 'rgba(255,210,63,0.16)',   // beam faint glow
  };

  // ---- baking ---------------------------------------------------------------
  function bake(grid, overrides) {
    const h = grid.length;
    let w = 0;
    for (const row of grid) w = Math.max(w, row.length);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    for (let y = 0; y < h; y++) {
      const row = grid[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const color = (overrides && overrides[ch]) || PAL[ch];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    return cv;
  }

  function blit(ctx, cv, x, y, scale) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(cv, Math.round(x), Math.round(y), cv.width * scale, cv.height * scale);
  }

  function blitCenter(ctx, cv, cx, cy, scale) {
    blit(ctx, cv, cx - (cv.width * scale) / 2, cy - (cv.height * scale) / 2, scale);
  }

  // ---- text helper (monospace, upscaled by CSS for the chunky look) ---------------
  // Lives here, with the other render helpers, so every module can use it
  // regardless of script load order.
  function text(ctx, str, x, y, o) {
    o = o || {};
    ctx.font = (o.bold === false ? '' : 'bold ') + (o.size || 12) + 'px "Courier New", monospace';
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'top';
    ctx.letterSpacing = (o.ls == null ? 1 : o.ls) + 'px';
    if (o.shadow) {
      ctx.fillStyle = o.shadow;
      ctx.fillText(str, x + (o.sx || 2), y + (o.sy || 2));
    }
    ctx.fillStyle = o.color || '#ffffff';
    ctx.fillText(str, x, y);
    ctx.letterSpacing = '0px';
  }

  // ---- sprite data -----------------------------------------------------------
  const GRIDS = {
    // Attacker type A — "grinch squid" (top rows, most points)
    attackerA: [
      [
        '...XX...',
        '..XXXX..',
        '.XXXXXX.',
        'XX.XX.XX',
        'XXXXXXXX',
        '..XXXX..',
        '.X.XX.X.',
        'X.X..X.X',
      ],
      [
        '...XX...',
        '..XXXX..',
        '.XXXXXX.',
        'XX.XX.XX',
        'XXXXXXXX',
        '.X.XX.X.',
        'X......X',
        '.X....X.',
      ],
    ],
    // Attacker type B — "cyan crab" (middle rows)
    attackerB: [
      [
        '..X.....X..',
        '...X...X...',
        '..XXXXXXX..',
        '.XX.XXX.XX.',
        'XXXXXXXXXXX',
        'X.XXXXXXX.X',
        'X.X.....X.X',
        '...XX.XX...',
      ],
      [
        '..X.....X..',
        '...X...X...',
        '..XXXXXXX..',
        '.XX.XXX.XX.',
        'XXXXXXXXXXX',
        '..XXXXXXX..',
        '.XX.....XX.',
        'XX.......XX',
      ],
    ],
    // Attacker type C — "magenta octopus" (bottom rows)
    attackerC: [
      [
        '....XXXX....',
        '.XXXXXXXXXX.',
        'XXXXXXXXXXXX',
        'XXX..XX..XXX',
        'XXXXXXXXXXXX',
        '...XX..XX...',
        '..XX.XX.XX..',
        'XX........XX',
      ],
      [
        '....XXXX....',
        '.XXXXXXXXXX.',
        'XXXXXXXXXXXX',
        'XXX..XX..XXX',
        'XXXXXXXXXXXX',
        '..XXX..XXX..',
        '.XX..XX..XX.',
        '..XX....XX..',
      ],
    ],
    // Zero-Day mothership (level 3 boss)
    boss: [
      '....GGGGGGGG....',
      '..GGrrrrrrrrGG..',
      '.rrrrrrrrrrrrrr.',
      'rrWrrCrrWrrCrrrr',
      'rrrrrrrrrrrrrrrr',
      '..rrr..rr..rrr..',
      '...r........r...',
    ],
    // Santa in his sleigh, facing right (reindeer attach to the right)
    sleigh: [
      '......WW............',
      '.....WWW............',
      '.....RR.............',
      '....RRR.............',
      '....RRWWS...........',
      '....WSSSS...........',
      '.....WWWW...........',
      '...RRRRRR...........',
      '..rrrrrrrrr.........',
      '.rrrrrrrrrr..GG.....',
      '.rrrrrrrrrrr.G..G...',
      '.rrrrrrrrrrrrr..GG..',
      '..B.........B.......',
    ],
    // Reindeer, facing right. 'N' is the nose: red for Rudolph,
    // dark brown for the rest. Two frames animate the legs.
    deer: [
      [
        '......b..b...',
        '......b..b...',
        '......b.b....',
        '.....BBKBBN..',
        '.b..BBBBBBB..',
        '..BBBBBBBBB..',
        '..BBBBBBBB...',
        '..B..B..B....',
        '..B..B..B....',
        '.B...B...B...',
      ],
      [
        '......b..b...',
        '......b..b...',
        '......b.b....',
        '.....BBKBBN..',
        '.b..BBBBBBB..',
        '..BBBBBBBBB..',
        '..BBBBBBBB...',
        '...B..B..B...',
        '...B..B..B...',
        '....B..B.....',
      ],
    ],
    // Christmas present. 'X' box color and 'G' ribbon color vary per present.
    present: [
      '..GG.GG.....',
      '...GGGG.....',
      '.XXXXGGXXXX.',
      '.XXXXGGXXXX.',
      'GGGGGGGGGGGG',
      '.XXXXGGXXXX.',
      '.XXXXGGXXXX.',
      '.XXXXGGXXXX.',
      '.wXXXGGXXXw.',
      '.wwwwwwwwww.',
    ],
    // Lightwell beam, vertical (drawn rotated along its velocity).
    // The baked alpha edges replace runtime shadowBlur, which is a
    // serious FPS cost on iOS canvas implementations.
    beam: [
      '..DGWD..',
      '..DGWD..',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      'FDGGWWDF',
      '..DGWD..',
      '..DGWD..',
    ],
  };

  // ---- baked sprites ------------------------------------------------------------
  const S = {};

  S.attackerMeta = {
    A: { pts: 30, color: '#3ddc5a' },
    B: { pts: 20, color: '#4dd6ff' },
    C: { pts: 10, color: '#ff5ec4' },
  };
  S.A = GRIDS.attackerA.map((g) => bake(g, { X: S.attackerMeta.A.color }));
  S.B = GRIDS.attackerB.map((g) => bake(g, { X: S.attackerMeta.B.color }));
  S.C = GRIDS.attackerC.map((g) => bake(g, { X: S.attackerMeta.C.color }));

  S.boss = bake(GRIDS.boss);
  S.sleigh = bake(GRIDS.sleigh);

  S.deerFrames = {
    rudolph: GRIDS.deer.map((g) => bake(g, { N: '#ff4d4d' })),
    normal: GRIDS.deer.map((g) => bake(g, { N: '#4a3320' })),
  };

  S.presentVariants = [
    { box: '#e03131', ribbon: '#ffd23f' },
    { box: '#2ea44f', ribbon: '#f0f4f8' },
    { box: '#3f7fd6', ribbon: '#ffd23f' },
    { box: '#9b6dff', ribbon: '#ffd23f' },
  ];
  S.presents = S.presentVariants.map((v) => bake(GRIDS.present, { X: v.box, G: v.ribbon }));

  S.beam = bake(GRIDS.beam);
  S.beamStraight = S.beam;

  // Pre-rotated variants for the spread beam (level 3). Runtime rotation
  // of the pixelated sprite at ±tilt produced staircase artifacts and
  // stray fragments, so the tilt is baked once here — with smoothing on,
  // which is fine for a one-time render. TILT must match the spread
  // angles in game.js BEAM_SPECS, and the rotation below mirrors how
  // drawBullets computes it (atan2(vy, vx) + PI/2).
  function bakeRotated(cv, ang) {
    const c = Math.abs(Math.cos(ang));
    const s = Math.abs(Math.sin(ang));
    const w = Math.ceil(cv.width * c + cv.height * s);
    const h = Math.ceil(cv.width * s + cv.height * c);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(ang);
    ctx.drawImage(cv, -cv.width / 2, -cv.height / 2);
    return out;
  }
  const TILT = 0.3; // matches BEAM_SPECS spread angles in game.js
  const tiltAng = Math.atan2(-Math.cos(TILT), Math.sin(TILT)) + Math.PI / 2;
  S.beamRight = bakeRotated(S.beam, tiltAng);  // bullet drifting right
  S.beamLeft = bakeRotated(S.beam, -tiltAng);  // bullet drifting left

  SI.Sprites = S;
  SI.PAL = PAL;
  SI.bake = bake;
  SI.blit = blit;
  SI.blitCenter = blitCenter;
  SI.text = text;
})(window.SI);
