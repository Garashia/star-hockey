// Run with node tests/timing.mjs [optional path to another version of physics.mjs].
// This benchmark measures simulated flight time. It does not model a human player.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const source = process.argv[2] ? pathToFileURL(resolve(process.argv[2])) : new URL('../game/physics.mjs', import.meta.url);
const {Game} = await import(source);
const dt = 1 / 120;
const seed = n => () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;

// Once a CPU return crosses midfield, project it without paddle contacts.
// The target is the first possible contact plane for a paddle at its spawn depth.
function flightTime(game, line) {
  const p = {...game.puck};
  for (let i = 1; i <= 240; i++) {
    const goal = game._advance(p, dt, i * dt, false);
    if (p.x <= line) return i * dt;
    if (goal !== -1 || p.x > 500) break;
  }
  return null;
}

function match(mode, policy, n, results) {
  const key = Math.imul(n + 1, 0x9e3779b1);
  const game = new Game(seed(0xcc0240 ^ key));
  const noise = seed(0x81bd643 ^ key);
  game.mode = mode;
  game.start();
  const line = game.pads[0].x + game.pads[0].r + game.puck.r;
  let returned = false;
  const history = [];
  game.onEvent = (type, data) => {
    if (type === 'serve') {
      returned = false;
      history.length = 0;
    }
    if (type === 'hit') returned = data.i === 1;
  };
  for (let frame = 0; frame < 180 * 120 && game.state !== 'over'; frame++) {
    const p = game.puck;
    if (game.state === 'play') {
      history.push({y:p.y, vy:p.vy});
      if (history.length > 25) history.shift();
    }
    // Move every 100 ms. Two policies use observations delayed by 200 ms.
    if (game.state !== 'goal' && frame % 12 === 0) {
      const past = history.length === 25 ? history[0] : {y:270, vy:0};
      const error = (noise() - 0.5) * 32;
      if (policy === 'chase') game.aim(0, p.x, p.y + error);
      else {
        const target = policy === 'guard' ? p : past;
        game.aim(0, 185, target.y + error + (policy === 'predict' ? target.vy * 0.2 : 0));
      }
    }
    game.step(dt);
    if (game.state === 'play' && returned && game.puck.x <= 500 && game.puck.vx < 0) {
      results.push(flightTime(game, line));
      returned = false;
    }
  }
}

for (const mode of ['easy', 'normal', 'hard']) {
  const results = [];
  for (const policy of ['chase', 'guard', 'delayed', 'predict']) {
    for (let n = 0; n < 35; n++) match(mode, policy, n, results);
  }
  const times = results.filter(Number.isFinite).sort((a,b) => a - b);
  const median = (times[Math.floor((times.length - 1) / 2)] + times[Math.floor(times.length / 2)]) / 2;
  console.log(mode, {crossings: results.length, reached: times.length, medianMs: Math.round(1000 * median)});
}
