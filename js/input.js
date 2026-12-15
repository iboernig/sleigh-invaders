/* Sleigh Invaders — input.js
 *
 * Keyboard state with edge-triggered "pressed" actions, consumed once
 * per fixed update step by main.js (Input.endFrame()).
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

  SI.Input = {
    down(action) { return !!keys[action]; },
    pressed(action) { return !!pressed[action]; },
    endFrame() { for (const k in pressed) pressed[k] = false; },
    clear() {
      for (const k in keys) keys[k] = false;
      for (const k in pressed) pressed[k] = false;
    },
  };
})(window.SI);
