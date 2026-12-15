/* Sleigh Invaders — main.js
 *
 * Bootstrap: canvas setup and the fixed-timestep game loop (60 Hz
 * updates, rendering every animation frame).
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const STEP = 1 / 60;
  let last = performance.now();
  let acc = 0;

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // don't chase after a long tab-sleep
    acc += dt;
    while (acc >= STEP) {
      SI.Game.update(STEP);
      SI.Input.endFrame();
      acc -= STEP;
    }
    SI.Game.draw(ctx);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Losing focus mid-level shouldn't get Santa killed — and unfocused
  // windows (visible but not focused) still run rAF, so freeze everything.
  window.addEventListener('blur', () => SI.Game.autopause());
  window.addEventListener('focus', () => SI.Game.refocus());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) SI.Game.autopause();
    else SI.Game.refocus();
  });
})(window.SI);
