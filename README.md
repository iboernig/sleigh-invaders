# Sleigh Invaders 🎄

A festive Space Invaders-style arcade game. Santa and his reindeer defend
the Christmas presents from attackers from space — and patch the CVEs that
keep popping up on them — using the Lightwell sleigh's patch-beam.

## Play

Open `index.html` in any modern browser — desktop or mobile. No build
step, no dependencies, no network access needed. Or serve it:

    python3 -m http.server 8080
    # → http://localhost:8080

## How it works

- **Desktop — Move:** ← → or A D — **Fire:** Space (or ↑ / W) —
  **Pause:** P — **Mute:** M — **Confirm:** Enter
- **Touch — Steer:** drag anywhere on the canvas — **Fire:** hold your
  finger down — **Start / resume:** tap — on-screen pause and mute
  buttons sit in the bottom-right corner. Hybrid devices (touch laptops)
  show the touch UI while keyboard controls keep working.
- The patch-beam destroys attackers **and** patches CVE-infected presents.
  A patch consumes the shot — you're constantly triaging: shoot the threat
  or fix the vuln?
- A bomb hitting a CVE-infected present compromises it instantly. Patch fast.
- Healthy presents soak 3 bomb hits each. Lose them all and Christmas is over.
- If the invaders reach the present row, they break through. Game over.
- Survive 3 levels:
  1. **Script Kiddies** — Santa solo, single beam
  2. **Botnet Brigade** — Rudolph joins → dual beam
  3. **APT Offensive** — Dancer joins → spread beam, plus the Zero-Day
     mothership boss with its aimed bombs
- Clearing a level pays +100 per surviving present.
- Extra life at 3,000 points (max 4 lives). High score is saved locally.

## Testing

Open the browser console on the page:

    SI.Game.getState()              // read-only state snapshot
    SI.Game._debug.startLevel(2)    // jump straight to level 3 (0-indexed)
    SI.Game._debug.winGame()        // force the victory screen

These hooks are for development and automated testing only — the game
never calls them itself.

`tests/bot.js` is a self-playing harness built on them. Copy the file's
contents into the browser console on the title screen and it first runs
a synthetic-touch smoke test (tap-to-start, drag steering, hold-to-fire,
icon taps, GUI veto) that prints a pass/fail table, then plays on with
the keyboard bot — dodging bombs, patching CVEs, and logging progress
until it wins or dies. (The page CSP intentionally blocks `eval`, so
fetch-and-eval tricks won't work — paste it.)

## Container

Served by the Red Hat Hardened Images Apache image — CIS-hardened,
signed, SBOM attached, non-root by design. The catalog entry is
https://images.redhat.com/?name=httpd (registry endpoint
`registry.access.redhat.com/hi/httpd`); the Containerfile pins the
hardened `2.4` stream.

    podman build -t sleigh-invaders .
    podman run --rm -p 8080:8080 localhost/sleigh-invaders
    # → http://localhost:8080

To playtest from a phone, publish the port and open the page from a
device on the same network:

    podman run --rm -p 0.0.0.0:8080:8080 localhost/sleigh-invaders
    # → http://<host-ip>:8080
    #
    # Plain HTTP, no auth — fine for home-network playtesting; keep the
    # publish short-lived on shared networks.

Only the game itself ships in the image (`index.html`, `style.css`,
`js/`) — the build context excludes the repo, docs, and tests, and the
served files stay root-owned so the `apache` user can read but not
modify them.

## License

Apache License 2.0 — see [LICENSE](LICENSE).

## Tech

Vanilla JS + Canvas 2D. All sprites are pixel grids in code
(`js/sprites.js`) baked to offscreen canvases at load. All audio is
procedural Web Audio (`js/audio.js`) — no asset files anywhere. Levels are
pure data in `js/levels.js`, so difficulty tuning is just numbers.

Layout:

    index.html      page + arcade cabinet shell
    style.css       CRT bezel, scanlines, scaling
    js/sprites.js   palette, pixel grids, sprite baking
    js/levels.js    data-driven level configs
    js/audio.js     procedural SFX and jingles
    js/input.js     keyboard + pointer/touch input
    js/entities.js  snow, particles, formation, player, presents, boss
    js/game.js      state machine, collisions, CVEs, HUD, screens
    js/main.js      fixed-timestep game loop
