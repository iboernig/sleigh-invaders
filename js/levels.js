/* Sleigh Invaders — levels.js
 *
 * Data-driven level configs. Difficulty is just numbers here; the game
 * logic reads these and behaves.
 *
 *   rowTypes    attacker type per formation row, top to bottom
 *   speedMul    raises the march speed (higher = faster)
 *   bombRate    average bombs per second from the formation
 *   bombSpeed   bomb fall speed in px/s
 *   aimedChance probability a bomb is aimed at the sleigh
 *   cveMax      max concurrent CVEs on the present row
 *   cveInterval [min, max] seconds between CVE spawns
 *   boss        persistent Zero-Day mothership on level 3
 *   reindeer    reindeer that JOIN the team when this level starts
 *   beam        beam mode granted: single | dual | spread
 */
window.SI = window.SI || {};
(function (SI) {
  'use strict';

  SI.LEVELS = [
    {
      name: 'SCRIPT KIDDIES',
      shortName: 'SKIDDIES',
      flavor: 'Script kiddies probe the North Pole perimeter.',
      rows: 4,
      cols: 8,
      rowTypes: ['A', 'B', 'C', 'C'],
      speedMul: 1,
      bombRate: 0.75,
      bombSpeed: 145,
      aimedChance: 0,
      cveMax: 1,
      cveInterval: [7, 11],
      boss: false,
      reindeer: 0,
      joinName: null,
      beam: 'single',
    },
    {
      name: 'BOTNET BRIGADE',
      shortName: 'BOTNET',
      flavor: 'A botnet swarm rains exploit bombs on the presents.',
      rows: 5,
      cols: 9,
      rowTypes: ['A', 'A', 'B', 'B', 'C'],
      speedMul: 1.15,
      bombRate: 1.35,
      bombSpeed: 175,
      aimedChance: 0.15,
      cveMax: 2,
      cveInterval: [5, 8],
      boss: false,
      reindeer: 1,
      joinName: 'RUDOLPH',
      beam: 'dual',
    },
    {
      name: 'APT OFFENSIVE',
      shortName: 'APT',
      flavor: 'The Zero-Day mothership leads the final assault.',
      rows: 5,
      cols: 10,
      rowTypes: ['A', 'A', 'B', 'B', 'C'],
      speedMul: 1.3,
      bombRate: 1.9,
      bombSpeed: 205,
      aimedChance: 0.4,
      cveMax: 3,
      cveInterval: [3.5, 6],
      boss: true,
      reindeer: 1,
      joinName: 'DANCER',
      beam: 'spread',
    },
  ];
})(window.SI);
