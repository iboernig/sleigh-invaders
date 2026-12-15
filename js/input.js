/* Sleigh Invaders — input.js
 *
 * Keyboard state with edge-triggered "pressed" actions, consumed once
 * per fixed update step by main.js (Input.endFrame()).
 *
 * Pointer/touch support: the primary pointer on the canvas steers the
 * sleigh (drag-to-steer) and autofires while held. pointerdown events
 * are queued as "taps" that game.js drains once per step (tap to
 * start/resume, on-screen pause and mute buttons). Taps that land on a
 * GUI element are vetoed from steering via Input.guiTest so the icon
 * buttons don't yank the sleigh around.
 *
 * Actions: left, right, fire, confirm, mute, pause
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  const keys = Object.create(null);
  const pressed = Object.create(null);

  const MAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'fire', ArrowUp: 'fire', KeyW: 'fire',
    Enter: 'confirm',
    KeyM: 'mute',
    KeyP: 'pause',
  };

  function onKey(e, down) {
    const action = MAP[e.code];
    if (!action) return;
    if (e.code === 'Space' || e.code.indexOf('Arrow') === 0) e.preventDefault();
    if (down) {
      if (SI.Audio && SI.Audio.ensure) SI.Audio.ensure();
      if (!keys[action]) pressed[action] = true;
      keys[action] = true;
    } else {
      keys[action] = false;
    }
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));

  // ---- pointer / touch --------------------------------------------------
  const canvas = document.getElementById('game');

  // The steering pointer, in game coordinates (480x560 space).
  const touch = { active: false, x: 240, y: 500, id: null };
  let taps = [];

  // Map client coordinates into the 480x560 game space. Returns null on
  // a degenerate (zero-size) rect, which would otherwise poison the
  // steering position with NaN.
  function gameCoords(e) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    // Left mouse button only — right/middle clicks (context menus) must
    // not steer or tap.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    // iOS only unlocks audio inside a user gesture — same rule as keydown.
    if (SI.Audio && SI.Audio.ensure) SI.Audio.ensure();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older engines */ }
    const p = gameCoords(e);
    if (!p) return; // degenerate layout — drop the event
    const gui =
      typeof SI.Input === 'object' &&
      typeof SI.Input.guiTest === 'function' &&
      SI.Input.guiTest(p.x, p.y);
    taps.push({ x: p.x, y: p.y, gui });
    if (!gui && touch.id === null) {
      // First-pointer-wins: a second finger can still tap the pause or
      // mute icons, but never steals steering. If the steering finger
      // lifts while another is down, steering stops until a fresh touch
      // — a deliberate simplification.
      touch.id = e.pointerId;
      touch.active = true;
      touch.x = p.x;
      touch.y = p.y;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== touch.id) return; // hover and unbound pointers
    const p = gameCoords(e);
    if (!p) return;
    touch.x = p.x;
    touch.y = p.y;
  });

  function release(e) {
    if (e.pointerId !== touch.id) return;
    touch.id = null;
    touch.active = false;
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  SI.Input = {
    down(action) { return !!keys[action]; },
    pressed(action) { return !!pressed[action]; },
    endFrame() { for (const k in pressed) pressed[k] = false; },
    clear() {
      for (const k in keys) keys[k] = false;
      for (const k in pressed) pressed[k] = false;
      taps = [];
      touch.id = null;
      touch.active = false;
      // Note: blur releases a held steering pointer without a pointerup,
      // so a finger held through a blur is inert after refocus until
      // lifted — benign (app switching implies re-touching anyway).
    },

    // Pointer/touch surface (shared object, game coordinates).
    touch,
    drainTaps() { const t = taps; taps = []; return t; },

    // Set by game.js: (x, y) => true when a tap lands on a tappable GUI
    // element (pause/mute icons) and must not start steering.
    guiTest: null,

    // Touch affordances (TAP labels, on-screen icons). Mutable so
    // tests can force it on in desktop browsers.
    isTouch: (window.matchMedia && matchMedia('(pointer: coarse)').matches) ||
      (navigator.maxTouchPoints || 0) > 0,
  };
})(window.SI);
