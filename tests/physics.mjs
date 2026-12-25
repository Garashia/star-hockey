// Run with node --test tests/physics.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {Game} from '../game/physics.mjs';

function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function near(a, b) {
  assert.ok(Math.abs(a - b) < 1e-6, `${a} is not close to ${b}`);
}
function rally() {
  const g = new Game(() => 0.5);
  g.mode = 'duo';
  g.start();
  g.step(2.4);
  return g;
}
function sink(g, i) {
  const {x, y} = g.goal(i, 1 / 120);
  Object.assign(g.puck, {x, y, vx: 310, vy: 0});
  g.step(1 / 120);
  assert.equal(g.state, 'goal');
  near(g.puck.x, x);
  near(g.puck.y, y);
}

test('ready pose, countdown, launch and simultaneous inputs', () => {
  const game = new Game(() => 0.5);
  const events = [];
  game.onEvent = (type, data) => events.push({type, ...data});
  game.mode = 'duo';
  game.step(20);
  assert.equal(game.time, 0);
  assert.equal(game.state, 'ready');
  assert.deepEqual(game.goal(0), {x: 74, y: 270, r: 42, range: 690, power: 1450});
  game.start();
  game.aim(0, 900, -100);
  game.aim(1, -20, 1000);
  game.step(2);
  assert.equal(game.state, 'serve');
  near(game.timer, 0.4);
  near(game.puck.x, 500);
  near(game.puck.y, 270);
  assert.ok(game.pads[0].x <= 466);
  assert.ok(game.pads[1].x >= 534);
  near(game.pads[0].y, 34);
  near(game.pads[1].y, 506);
  game.step(0.4);
  assert.equal(game.state, 'play');
  assert.ok(game.puck.vx < 0);
  assert.deepEqual(events, [{type: 'serve', toward: 0}]);
  game.start();
  assert.equal(game.state, 'play');
});

test('each capture grows only the conceding core and the fifth goal ends the match', () => {
  for (const side of [0, 1]) {
    const game = rally();
    const events = [];
    game.onEvent = (type, data) => events.push({type, ...data});
    for (let point = 1; point <= 5; point++) {
      const old = game.goal(side);
      const other = game.goal(1 - side);
      sink(game, side);
      const grown = game.goal(side);
      assert.ok(grown.r > old.r && grown.range > old.range && grown.power > old.power);
      assert.equal(game.goal(1 - side).r, other.r);
      assert.equal(game.score[1 - side], point);
      assert.equal(game.score[side], 0);
      game.step(1.1);
      if (point < 5) {
        assert.equal(game.state, 'serve');
        game.step(1.2);
        assert.equal(game.state, 'play');
        assert.equal(events.at(-1).toward, side);
      }
    }
    assert.equal(game.state, 'over');
    assert.equal(events.filter(e => e.type === 'goal' && e.conceded === side && e.scorer === 1 - side).length, 5);
    assert.deepEqual(events.at(-1), {type: 'over', winner: 1 - side});
    const finalTime = game.time;
    game.step(50);
    assert.equal(game.time, finalTime);
    game.start();
    assert.equal(game.mode, 'duo');
    assert.equal(game.state, 'serve');
    assert.deepEqual(game.score, [0, 0]);
  }
});

test('growth increases actual acceleration and reduces vertical travel and speed', () => {
  let lastPull = 0, lastTravel = Infinity, lastPeak = Infinity;
  for (let level = 0; level <= 4; level++) {
    const game = rally();
    game.score[1] = level;
    const g = game.goal(0);
    Object.assign(game.puck, {x: g.x + 140, y: g.y, vx: -380, vy: 0});
    game.step(1 / 120);
    const pull = -game.puck.vx - 380;
    assert.ok(pull > lastPull);
    lastPull = pull;
    let travel = 0, peak = 0, y = game.goal(0).y;
    for (let j = 1; j <= 1800; j++) {
      const next = game.goal(0, j / 30).y;
      travel += Math.abs(next - y);
      peak = Math.max(peak, Math.abs(next - y));
      y = next;
    }
    assert.ok(travel < lastTravel && peak < lastPeak);
    lastTravel = travel;
    lastPeak = peak;
  }
});

test('central serves and fast straight shots bend by at least a puck radius in either direction', () => {
  for (const speed of [390, 900]) {
    for (const sign of [-1, 1]) {
      const game = rally();
      game.puck.vx = sign * speed;
      game.puck.vy = 0;
      for (const i of [0, 1]) game.aim(i, i ? 900 : 100, 480);
      const events = [];
      game.onEvent = type => events.push(type);
      game.step(0.32);
      assert.deepEqual(events, []);
      assert.ok((game.puck.x - 500) * sign > 100);
      assert.ok((game.puck.y - 270) * sign > game.puck.r);
      assert.ok(game.puck.vy * sign > 100);
    }
  }
});

test('a close pass hooks back toward the moving hole before hitting the wall', () => {
  const game = rally();
  const events = [];
  game.onEvent = type => events.push(type);
  game.aim(0, 275, 410);
  game.step(0.6);
  assert.ok(game.puck.vy < -100);
  game.step(0.4);
  assert.deepEqual(events, []);
  assert.ok(game.puck.vy > 150);
  assert.ok(game.puck.y < game.goal(0).y);
  game.step(0.3);
  assert.deepEqual(events, ['wall', 'goal']);
});

test('both holes shape the trajectory before the star crosses midfield', () => {
  const fly = (blue, pink) => {
    const game = rally();
    game.score = [pink, blue];
    Object.assign(game.puck, {x: 470, y: 160, vx: -400, vy: 0});
    game.step(0.15);
    return game.puck;
  };
  const initial = fly(0, 0);
  for (const changed of [fly(4, 0), fly(0, 4)]) {
    assert.ok(changed.x < 500);
    assert.ok(Math.hypot(changed.vx - initial.vx, changed.vy - initial.vy) > 10);
  }
});

test('forecast follows a real rebound and curved flight without mutating the game', () => {
  const game = rally();
  game.score[1] = 3;
  game.aim(0, 350, 470);
  Object.assign(game.puck, {x: 370, y: 80, vx: -440, vy: -360});
  const before = JSON.stringify(game);
  const events = [];
  game.onEvent = type => events.push(type);
  const path = game.predict(0.7);
  assert.equal(JSON.stringify(game), before);
  assert.deepEqual(events, []);
  assert.equal(path.length, 22);
  for (const point of path.slice(1)) {
    game.step(1 / 30);
    near(game.puck.x, point.x);
    near(game.puck.y, point.y);
  }
  assert.deepEqual(events, ['wall', 'wall']);
});

test('striking the star transfers momentum and a centre-line squeeze releases it', () => {
  const game = rally();
  let hit;
  game.onEvent = (type, data) => {
    if (type === 'hit') hit = data;
  };
  game.aim(0, 480, 270);
  game.step(0.16);
  assert.equal(hit.i, 0);
  assert.ok(game.puck.vx > 0 && hit.speed > 390 && hit.speed <= 926);

  const squeeze = new Game(() => 0.5);
  squeeze.mode = 'duo';
  squeeze.start();
  squeeze.aim(0, 500, 270);
  squeeze.aim(1, 500, 270);
  squeeze.step(2.4);
  let excursion = 0;
  for (let i = 0; i < 120; i++) {
    squeeze.step(1 / 120);
    excursion = Math.max(excursion, Math.abs(squeeze.puck.x - 500));
  }
  assert.ok(excursion > 225);
});

test('seeded CPU matches finish with the puck in bounds under repeated drag input', () => {
  const random = seeded(827);
  for (const mode of ['easy', 'normal', 'hard']) {
    for (let n = 0; n < 10; n++) {
      const game = new Game(random);
      game.mode = mode;
      game.start();
      for (let step = 0; step < 180 * 120 && game.state !== 'over'; step++) {
        if (step % 16 === 0) game.aim(0, game.puck.x, game.puck.y + (random() - 0.5) * 36);
        game.step(1 / 120);
        const {x, y, r, vx, vy} = game.puck;
        assert.ok(x >= r && x <= 1000 - r && y >= r && y <= 540 - r, JSON.stringify(game.puck));
        assert.ok(Math.hypot(vx, vy) <= 925.000001);
      }
      assert.equal(game.state, 'over');
      assert.equal(Math.max(...game.score), 5);
      assert.ok(Math.min(...game.score) < 5);
    }
  }
});
