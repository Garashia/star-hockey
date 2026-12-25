// The table is 1000 × 540 regardless of the orientation of the screen.
// Coordinates, velocities and accelerations use table units and seconds.
const STEP = 1 / 120;
const CAP = 925;
export const GOAL_TIME = 1.1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const bot = {
  easy:   {speed: 235, delay: 0.32, miss: 64, lead: 0.12, front:650},
  normal: {speed: 365, delay: 0.22, miss: 42, lead: 0.11, front:610},
  hard:   {speed: 600, delay: 0.11, miss: 22, lead: 0.07, front:547}
};

// Slowing velocity and acceleration together preserves the orbit through space.
const modes = {
  easy:   {pace:0.60, radius:46, preview:0.53, warning:1.1},
  normal: {pace:0.76, radius:40, preview:0.32, warning:0.8},
  hard:   {pace:1,    radius:34, preview:0,    warning:0},
  duo:    {pace:0.76, radius:40, preview:0.32, warning:0.8}
};

function limitSpeed(p, minimum, pace) {
  minimum *= pace;
  const length = Math.hypot(p.vx, p.vy);
  if (length < 1e-6) {
    p.vx = p.x < 500 ? -minimum : minimum;
    p.vy = 0;
    return;
  }
  const ratio = clamp(length, minimum, CAP * pace) / length;
  p.vx *= ratio;
  p.vy *= ratio;
}

// Project onto the rink with 70-unit corner radii. The returned outward
// normal handles the four arcs and all straight edges identically.
function contain(body) {
  const cx = clamp(body.x, 70, 930), cy = clamp(body.y, 70, 470);
  const dx = body.x - cx, dy = body.y - cy;
  const radius = 70 - body.r;
  if (dx * dx + dy * dy <= radius * radius) return null;
  const d = Math.hypot(dx, dy);
  const x = dx / d, y = dy / d;
  body.x = cx + radius * x;
  body.y = cy + radius * y;
  return {x, y};
}

function confinePad(pad, i) {
  pad.x = i ? Math.max(pad.x, 500 + pad.r) : Math.min(pad.x, 500 - pad.r);
  contain(pad);
}

function movePad(pad, target, speed, dt, i) {
  const dx = target.x - pad.x, dy = target.y - pad.y;
  const fraction = Math.min(1, speed * dt / (Math.hypot(dx, dy) || 1));
  const x = pad.x, y = pad.y;
  pad.x += dx * fraction;
  pad.y += dy * fraction;
  confinePad(pad, i);
  pad.vx = (pad.x - x) / dt;
  pad.vy = (pad.y - y) / dt;
}

function orbit(i, level, t) {
  // Secondary frequencies disappear at match point. The remaining single
  // sine wave has both lower speed and smaller amplitude.
  const complexity = Math.max(0, 1 - level / 4);
  const phase = t * (0.99 - 0.115 * level);
  const extra = Math.sin(2.17 * phase) * 32 + Math.sin(3.53 * phase) * 14;
  return 270 + (i ? -1 : 1) *
    ((87 - 8 * level) * Math.sin(phase) + complexity * extra);
}

export class Game {
  get settings() {return modes[this.mode]}

  // Keep the end of the serve guide in view during launch. A paddle contact
  // invalidates the serve forecast, so then use the regular rally horizon.
  get previewSeconds() {
    const {pace, preview, warning} = this.settings;
    if (this.state === 'serve') return this.timer <= warning ? 0.78 / pace : 0;
    if (this.state !== 'play') return 0;
    const level = this.score[this.puck.vx > 0 ? 0 : 1];
    if (!preview) return level ? 0.10 + 0.135 * level : 0;
    return Math.max(preview + 0.12 * level, this._guideUntil - this.time);
  }

  constructor(random = Math.random) {
    this.random = random;
    this.mode = 'normal';
    this.onEvent = () => {};
    this.reset();
  }

  reset() {
    this.state = 'ready';
    this.score = [0, 0];
    this.time = 0;
    this.timer = 0;
    this._toward = 0;
    this._place();
  }

  _place() {
    const {radius} = this.settings;
    const hard = this.mode === 'hard';
    this.pads = [
      {x: hard?275:230, y: hard?322:250, r: radius, vx: 0, vy: 0},
      {x: hard?725:770, y: hard?218:290, r: this.mode==='duo'?radius:34, vx: 0, vy: 0}
    ];
    this.targets = this.pads.map(({x, y, r}) => ({x, y, r}));
    this.puck = {x: 500, y: 270, r: 24, vx: 0, vy: 0};
    this._lastHit = [-1, -1];
    this._lastWall = -1;
    this._recoilUntil = -1;
    this._thinkAt = 0;
  }

  start() {
    if (this.state !== 'ready' && this.state !== 'over') return;
    this.reset();
    this.state = 'serve';
    this.timer = 2.4;
    this._planServe();
  }

  aim(i, x, y) {
    if ((i !== 0 && i !== 1) || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const target = this.targets[i];
    target.x = x;
    target.y = y;
    confinePad(target, i);
  }

  goal(i, secondsAhead = 0) {
    const level = this.score[1 - i];
    let y = orbit(i, level, (this.time + secondsAhead)*this.settings.pace);
    if (this.state === 'goal' && i === this._toward) {
      const s = clamp(1 - (this.timer - secondsAhead) / GOAL_TIME, 0, 1);
      y = this._caughtY + (y - this._caughtY) * s * s * (3 - 2 * s);
    }
    return {
      x: i ? 926 : 74, y,
      r: 42 + level * 6, range: 690 + level * 18, power: 1450 + level * 255
    };
  }

  _planServe() {
    const angle = (this.random() * 2 - 1) * 0.75;
    const speed = 390 * this.settings.pace;
    this.serveVelocity = {vx:(this._toward ? 1 : -1) * speed * Math.cos(angle),vy:speed*Math.sin(angle)};
  }

  _launch() {
    // The cue and the serve use the same velocity, including its launch angle.
    Object.assign(this.puck,this.serveVelocity);
    this._guideUntil = this.time + 0.78 / this.settings.pace;
    this.state = 'play';
    this.timer = 0;
    this.onEvent('serve', {toward: this._toward});
  }

  _capture(i) {
    const g = this.goal(i);
    const entry = {...this.puck};
    this._caughtY = g.y;
    this._toward = i;
    this.score[1 - i]++;
    this.state = 'goal';
    this.timer = GOAL_TIME;
    Object.assign(this.puck, {x: g.x, y: g.y, vx: 0, vy: 0});
    this.onEvent('goal', {scorer: 1 - i, conceded: i, x: g.x, y: g.y, entry});
  }

  _think(ai) {
    if (this.time < this._thinkAt) return;
    this._thinkAt = this.time + ai.delay * (0.85 + 0.3 * this.random());
    const p = this.puck;
    const guard = this.goal(1, 0.25);
    const error = (2 * this.random() - 1) * ai.miss;
    if (p.x < 475 && p.vx <= 0) {
      this.aim(1, 766, guard.y * 0.65 + p.y * 0.35 + error * 0.45);
      return;
    }
    // Estimate an intercept with finite reaction time, no perfect forecast.
    // Strike a little off-centre to steer the rebound toward the other goal.
    const x = p.x + p.vx * ai.lead;
    let y = p.y + p.vy * ai.lead;
    let vy = p.vy;
    if (y < p.r || y > 540 - p.r) {
      y = y < p.r ? 2 * p.r - y : 2 * (540 - p.r) - y;
      vy = -vy;
    }
    const targetY = this.goal(0, (x - 74) / 680).y;
    const offset = 29 * (vy / (Math.hypot(p.vx, vy) || 1) - (targetY - y) / Math.max(300, x - 74));
    const attack = x < 510 ? 727 : clamp(x + 36, ai.front, 847);
    this.aim(1, attack, y + offset + error);
  }

  _hit(i) {
    const p = this.puck, pad = this.pads[i];
    const dx = p.x - pad.x, dy = p.y - pad.y;
    const r = p.r + pad.r;
    if (dx * dx + dy * dy >= r * r) return;
    const d = Math.hypot(dx, dy);
    const nx = d ? dx / d : i ? -1 : 1, ny = d ? dy / d : 0;
    p.x = pad.x + nx * r;
    p.y = pad.y + ny * r;
    const approach = (pad.vx - p.vx) * nx + (pad.vy - p.vy) * ny;
    if (approach <= 0) return;
    this._guideUntil = 0;
    const pace = this.settings.pace;
    p.vx += 1.96 * approach * nx;
    p.vy += 1.96 * approach * ny;
    limitSpeed(p, 310, pace);
    if (this.time - this._lastHit[i] > 0.075) {
      this._lastHit[i] = this.time;
      // Both paddles crowding the centre can trap the star between them.
      // A small recoil after a rapid exchange opens a route out.
      if (this.time - this._lastHit[1 - i] < 0.14) {
        this._recoilUntil = this.time + 0.22;
        if (Math.abs(p.vy) < 435 * pace) {
          p.vy = (p.y < 270 ? 435 : -435) * pace;
          limitSpeed(p, 310, pace);
        }
      }
      this.onEvent('hit', {i, x: p.x - nx * p.r, y: p.y - ny * p.r, speed: Math.hypot(p.vx, p.vy)});
    }
  }

  _wall(p, live) {
    const pace=this.settings.pace;
    const normal = contain(p);
    if (!normal) return;
    const {x, y} = normal;
    const outward = p.vx * x + p.vy * y;
    if (outward > 0) {
      p.vx -= 1.985 * outward * x;
      p.vy -= 1.985 * outward * y;
      // Break perfectly vertical rallies that would never reach a goal.
      if (Math.abs(p.vx) < 95 * pace) p.vx = Math.sign(p.vx || (p.x < 500 ? -1 : 1)) * 95 * pace;
      limitSpeed(p, 280, pace);
      if (live && this.time - this._lastWall > 0.06) {
        this._lastWall = this.time;
        this.onEvent('wall', {x: p.x + x * p.r, y: p.y + y * p.r, speed: Math.hypot(p.vx, p.vy)});
      }
    }
    if (!live) return;
    // A fast pointer can pin the star against a wall. Yield the paddle and
    // slide the star along the rail until there is space for a clean bounce.
    for (const [i, pad] of this.pads.entries()) {
      const dx = pad.x - p.x, dy = pad.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= pad.r + p.r || !d) continue;
      const multiple = (pad.r + p.r) / d;
      pad.x = p.x + dx * multiple;
      pad.y = p.y + dy * multiple;
      confinePad(pad, i);
      const along = p.vy * x - p.vx * y;
      if (Math.abs(along) < 275 * pace) {
        const boost = Math.sign(along || 1) * 275 * pace - along;
        p.vx -= y * boost;
        p.vy += x * boost;
        limitSpeed(p, 280, pace);
      }
    }
  }

  // Both moving fields overlap across midfield. Work in the star's local
  // frame so gravity can curve a fast return without killing its momentum.
  _gravity(p, dt, left, right) {
    const speed = Math.hypot(p.vx, p.vy) || 1;
    const tx = p.vx / speed, ty = p.vy / speed;
    let along = 0, across = 0;
    for (const g of [left, right]) {
      const dx = g.x - p.x, dy = g.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d >= g.range || d < 1e-6) continue;
      const strength = g.power * clamp((g.range - d) / (g.range - g.r), 0, 1) ** 1.25;
      const facing = (dx * tx + dy * ty) / d;
      const lateral = (dy * tx - dx * ty) / d;
      // The outer rotating flow bends even a head-on shot. Inside the
      // disk the spin fades out, so the core can pull a near miss back in.
      const outer = clamp((d - g.r) / 315, 0, 1);
      const swirl = outer * outer * (3 - 2 * outer) * Math.max(0, facing) ** 2;
      along += strength * facing * (facing > 0 ? 0.34 : 0.16);
      across += strength * (lateral + swirl);
    }
    const turn = across * dt * (1 + Math.max(0, speed/this.settings.pace - 390) / 1000);
    p.vx += tx * along * dt - ty * turn;
    p.vy += ty * along * dt + tx * turn;
  }

  // Shared by the actual physics and the no-contact trajectory preview.
  _advance(p, dt, ahead, live) {
    const left = this.goal(0, ahead), right = this.goal(1, ahead);
    const pace = this.settings.pace;
    this._gravity(p, dt*pace*pace, left, right);
    p.vx *= 1 - 0.085 * dt * pace;
    p.vy *= 1 - 0.085 * dt * pace;
    limitSpeed(p, 275, pace);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (live) {
      this._hit(0);
      this._hit(1);
    }
    this._wall(p, live);
    const i = p.x > 500 ? 1 : 0;
    const g = i ? right : left;
    return Math.hypot(g.x - p.x, g.y - p.y) < g.r + p.r * 0.32 ? i : -1;
  }

  predict(seconds) {
    const p = {...this.puck};
    const points = [{x: p.x, y: p.y}];
    const serving = this.state === 'serve';
    if ((!serving && this.state !== 'play') || !Number.isFinite(seconds) || seconds <= 0) return points;
    const delay = serving ? this.timer : 0;
    if (serving) Object.assign(p,this.serveVelocity);
    const steps = Math.ceil(seconds / STEP);
    for (let s = 1; s <= steps; s++) {
      const dt = s === steps ? seconds - (s - 1) * STEP : STEP;
      const hit = this._advance(p, dt, delay+Math.min(seconds, s * STEP), false);
      if (s % 4 === 0 || s === steps || hit !== -1) points.push({x: p.x, y: p.y});
      if (hit !== -1) break;
    }
    return points;
  }

  step(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return;
    const count = Math.ceil(seconds / STEP);
    for (let j = 0; j < count; j++) {
      if (this.state === 'ready' || this.state === 'over') return;
      this._step(seconds / count);
    }
  }

  _step(dt) {
    this.time += dt;
    if (this.state === 'goal') {
      this.timer -= dt;
      this.puck.y = this.goal(this._toward).y;
      if (this.timer > 1e-8) return;
      const winner = 1 - this._toward;
      if (this.score[winner] >= 5) {
        this.state = 'over';
        this.timer = 0;
        this.onEvent('over', {winner});
      } else {
        this._place();
        this.state = 'serve';
        this.timer = 1.2;
        this._planServe();
      }
      return;
    }

    const cpu = bot[this.mode];
    if (cpu && this.state === 'play') this._think(cpu);
    for (let i = 0; i < 2; i++) {
      let target = this.targets[i];
      if (this.time < this._recoilUntil || this.state === 'serve') {
        const clearance = this.state === 'serve' ? this.pads[i].r + this.puck.r + 2 : 124;
        target = {x: i ? Math.max(target.x, 500 + clearance) : Math.min(target.x, 500 - clearance), y: target.y};
      }
      movePad(this.pads[i], target, i && cpu ? cpu.speed : 1200, dt, i);
    }
    if (this.state === 'serve') {
      this.timer -= dt;
      if (this.timer <= 1e-8) this._launch();
      return;
    }
    const captured = this._advance(this.puck, dt, 0, true);
    if (captured !== -1) this._capture(captured);
  }
}
