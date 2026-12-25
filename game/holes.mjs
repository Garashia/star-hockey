// Pre-render the luminous gas in units of the capture radius. The two halves
// of a ring have different apparent heights, like a gravitationally lensed disk.
export function makeHole(i) {
  const canvas = document.createElement('canvas');
  const s = 140;
  canvas.width = canvas.height = s * 6;
  const c = canvas.getContext('2d');
  let seed = 25453 + i;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const TAU = Math.PI * 2;
  const dir = i ? -1 : 1;
  const [deep, cold, bright, fire, white] = i
    ? ['#6f0ceb', '#fa077a', '#ff348a', '#ff9abe', '#fff1f3']
    : ['#3623f4', '#0068ff', '#00caff', '#74f4ff', '#e8ffff'];
  const glow = (x, y, rx, ry, color, a) => {
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(0.25, color + '95');
    g.addColorStop(0.56, color + '38');
    g.addColorStop(1, color + '00');
    c.globalAlpha = a;
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  };
  const arc = (x, y, rx, ry, angle, a, b, width, color, alpha) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, a, b);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.globalAlpha = alpha;
    c.stroke();
  };
  c.translate(s * 3, s * 3);
  c.scale(s * dir, s);
  c.rotate(-0.293);
  c.globalCompositeOperation = 'lighter';
  glow(0, 0, 2.95, 2.8, deep, 0.85);
  glow(0, 0, 2.72, 2.26, cold, 0.73);
  glow(0, 0, 2.95, 1.54, bright, 0.38);
  // Diffuse equatorial flares, then streamers and dust on wider orbits.
  for (const side of [-1, 1]) {
    glow(side * 1.29, 0, 1.69, 0.64, cold, 0.48);
    glow(side * 1.21, 0, 1.45, 0.17, bright, 0.36);
  }
  for (let j = 0; j < 110; j++) {
    const r = 1.34 + random() ** 2 * 1.35;
    const f = (2.75 - r) / 1.45;
    const start = random() * TAU;
    arc(
      0,
      0,
      r,
      r * (0.67 + random() * 0.28),
      random() * 0.33,
      start,
      start + 0.1 + random() * 1.55,
      0.005 + random() ** 3 * 0.038,
      random() < 0.15 ? fire : cold,
      f * (0.048 + random() ** 2 * 0.32),
    );
  }
  for (let j = 0; j < 640; j++) {
    const theta = random() * TAU;
    const r = 1.15 + random() * 1.68;
    const h = r * (0.34 + random() * 0.6);
    const size = 0.005 + random() ** 5 * 0.025;
    arc(
      0,
      0,
      r,
      h,
      random() * 0.12,
      theta,
      theta + size * random() * 1.55,
      size,
      random() < 0.3 ? white : bright,
      (0.1 + random() * 0.86) * Math.min(1, (2.88 - r) * 1.75),
    );
  }
  function ring(front) {
    const a = front ? 0 : Math.PI;
    const y = (r) => (front ? 0.25 * r + 0.125 : 1.03 + (r - 1.05) * 0.56);
    for (let j = 0; j < 50; j++) {
      const f = j / 50,
        r = 1.04 + f * 1.62;
      const heat = Math.exp(-f * 4);
      arc(0, 0, r, y(r), 0, a, a + Math.PI, 0.081, f < 0.21 ? bright : cold, 0.125 * heat);
    }
    // Short arcs superposed on a dim continuous band make filaments.
    for (let j = 0; j < 460; j++) {
      const f = random() ** 1.45,
        r = 1.055 + f * 1.64;
      const start = random() * Math.PI;
      const w = random();
      const color = random() < 0.12 ? white : random() < 0.32 ? fire : f > 0.42 ? cold : bright;
      const a0 = start + a;
      arc(
        0,
        (random() - 0.5) * 0.048,
        r,
        y(r),
        0.066 * (random() - 0.5),
        a0,
        Math.min(a + Math.PI, a0 + 0.06 + random() * 0.58),
        0.004 + w ** 3 * 0.021,
        color,
        (0.062 + random() ** 2 * 0.62) * (1 - f),
      );
    }
  }
  ring(false);
  const halo = c.createRadialGradient(0, 0, 1, 0, 0, 1.54);
  halo.addColorStop(0, white);
  halo.addColorStop(0.04, fire);
  halo.addColorStop(0.14, bright + '96');
  halo.addColorStop(0.47, cold + '43');
  halo.addColorStop(1, deep + '00');
  c.fillStyle = halo;
  c.globalAlpha = 1;
  c.fillRect(-1.54, -1.54, 3.08, 3.08);
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000000';
  c.beginPath();
  c.arc(0, 0, 1, 0, TAU);
  c.fill();
  c.globalCompositeOperation = 'lighter';
  arc(0, 0, 1.006, 1.006, 0, 0, TAU, 0.019, white, 1);
  for (let j = 0; j < 80; j++) {
    const r = 1.008 + random() ** 2 * 0.2;
    const t = random() * TAU;
    arc(0, 0, r, r, 0, t, t + random() * 0.64, random() * 0.009, white, (1.24 - r) * 1.5);
  }
  // The much thinner lower image of the far side appears by the rim.
  for (let j = 0; j < 48; j++) {
    const r = 0.86 + random() * 0.14;
    const a = 0.4 + random() * 2.2;
    arc(0, 0, r, r, 0, a, a + random() * 0.66, 0.002 + random() * 0.016, bright, (r - 0.86) * 0.94);
  }
  ring(true);
  arc(0, 0, 1.075, 0.388, 0, 0, Math.PI, 0.018, white, 0.7);
  arc(0, 0, 1.075, 0.388, 0, 0, Math.PI, 0.052, fire, 0.24);
  glow(0, 0.42, 1.5, 0.38, cold, 0.46);
  for (const side of [-1, 1]) {
    glow(side * 1.13, 0.08, 0.54, 0.32, bright, 0.83);
    glow(side * 1.3, 0.08, 0.84, 0.044, fire, 0.85);
    glow(side * 1.1, 0.08, 0.22, 0.13, white, 0.9);
  }
  for (let j = 0; j < 88; j++) {
    const r = 1.4 + random() * 1.28;
    const a = random() * Math.PI;
    const h = r * 0.25 + 0.115;
    const opacity = Math.min(0.6, (2.68 - r) * 0.6) * random();
    arc(
      0,
      (random() - 0.5) * 0.02,
      r,
      h,
      0.02 * (random() - 0.5),
      a,
      Math.min(Math.PI, a + random() * 0.82),
      0.003 + random() * 0.012,
      fire,
      opacity,
    );
  }
  for (let j = 0; j < 210; j++) {
    const a = random() * Math.PI;
    const r = 1.14 + random() ** 1.43 * 1.41;
    const size = 0.002 + random() ** 5 * 0.02;
    arc(
      0,
      0,
      r,
      r * 0.25 + 0.13 + random() * 0.05,
      0.047 * (random() - 0.5),
      a,
      a + size,
      size,
      white,
      0.16 + random() * 0.7,
    );
  }
  for (const [x, y, k] of [
    [-1.74, 0.13, 0.72],
    [1.46, -0.46, 0.42],
    [1.18, -1.16, 0.48],
    [-0.36, -1.28, 0.23],
    [1.6, 0.39, 0.6],
    [-1.25, 0.8, 0.45],
  ]) {
    glow(x, y, 0.36 * k, 0.36 * k, bright, 0.7);
    glow(x, y, 0.44 * k, 0.022 * k, white, 1);
    glow(x, y, 0.024 * k, 0.21 * k, white, 1);
    glow(x, y, 0.042 * k, 0.042 * k, white, 1);
  }
  return canvas;
}
