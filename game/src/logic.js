// Emberwing Courier — pure flight logic (no DOM), shared by game and tests.
// World: x east, z north, y up (metres). Heading 0 = north, clockwise.

export const RING_COUNT = 12;
export const START_TIME = 75;

export function terrainHeight(x, z) {
  // Sunset archipelago: a few gaussian islands plus rolling ridges.
  let h = -14; // seabed
  const islands = [
    [0, 900, 620, 150], [-1400, 2200, 700, 210], [1500, 2600, 760, 240],
    [-600, 4200, 900, 300], [1300, 5200, 820, 260], [-1700, 6200, 760, 280],
    [300, 7200, 1000, 340], [1900, 8200, 700, 230], [-1200, 9000, 900, 320],
    [600, 10200, 1100, 380],
  ];
  for (const [ix, iz, r, peak] of islands) {
    const dx = x - ix, dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 < 9) h += peak * Math.exp(-d2 * 1.6);
  }
  h += 26 * Math.sin(x * 0.0016 + z * 0.0009) * Math.cos(z * 0.0013);
  h += 12 * Math.sin(x * 0.006) * Math.sin(z * 0.005);
  return h;
}

// The delivery route: rings threading the islands, alternating banks.
export function makeRings() {
  const pts = [
    [0, 260, 1500], [-500, 320, 2300], [350, 280, 3100], [900, 380, 3900],
    [150, 330, 4700], [-800, 420, 5500], [-150, 360, 6300], [750, 460, 7100],
    [100, 400, 7900], [-650, 500, 8700], [250, 440, 9500], [600, 520, 10300],
  ];
  return pts.map(([x, y, z], i) => {
    const next = pts[Math.min(i + 1, pts.length - 1)];
    const prev = pts[Math.max(i - 1, 0)];
    const heading = Math.atan2(next[0] - prev[0], next[2] - prev[2]);
    return { x, y, z, r: 62, heading, done: false };
  });
}

export function newFlight() {
  return {
    x: 0, y: 300, z: 0, heading: 0, pitch: 0, roll: 0,
    speed: 88, throttle: 0.62, hull: 100, score: 0, combo: 0,
    rings: makeRings(), next: 0, timeLeft: START_TIME,
    state: 'title', message: '', messageT: 0, elapsed: 0,
  };
}

// input: {pitch:-1..1 (up+), roll:-1..1, throttleDelta, boost, brake}
export function stepFlight(f, input, dt) {
  if (f.state !== 'flying') return f;
  f.elapsed += dt;
  f.timeLeft -= dt;
  f.throttle = clamp(f.throttle + (input.throttleDelta || 0) * dt, 0.15, 1);

  const targetRoll = clamp(input.roll || 0, -1, 1) * 1.05;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 4.5);
  f.heading += Math.sin(f.roll) * dt * 0.85 * (70 / Math.max(40, f.speed));

  const targetPitch = clamp(input.pitch || 0, -1, 1) * 0.42;
  f.pitch += (targetPitch - f.pitch) * Math.min(1, dt * 3.2);

  const thrust = f.throttle * 150 + (input.boost ? 55 : 0);
  const drag = f.speed * 0.92 + Math.sin(f.pitch) * 95 + (input.brake ? 70 : 0);
  f.speed = clamp(f.speed + (thrust - drag) * dt * 0.55, 34, 215);

  const vx = Math.sin(f.heading) * Math.cos(f.pitch);
  const vz = Math.cos(f.heading) * Math.cos(f.pitch);
  const vy = Math.sin(f.pitch);
  const prev = { x: f.x, y: f.y, z: f.z };
  f.x += vx * f.speed * dt;
  f.z += vz * f.speed * dt;
  f.y += vy * f.speed * dt;
  f.y = Math.min(f.y, 1400);

  // Stall: too slow and nose high -> sink.
  if (f.speed < 52) f.y -= (52 - f.speed) * dt * 1.4;

  checkRing(f, prev);
  const ground = terrainHeight(f.x, f.z);
  if (f.y <= Math.max(ground, 0) + 6) {
    if (f.speed < 62 && Math.abs(f.pitch) < 0.12 && ground > 2 && ground < 60) {
      f.state = 'landed';
      f.score += Math.round(f.hull) * 5 + Math.round(Math.max(0, f.timeLeft)) * 10;
    } else {
      f.state = 'crashed';
      f.hull = 0;
    }
    return f;
  }
  if (f.timeLeft <= 0) { f.state = 'timeout'; return f; }
  if (f.next >= f.rings.length) {
    f.state = 'delivered';
    f.score += Math.round(Math.max(0, f.timeLeft)) * 25 + Math.round(f.hull) * 5;
  }
  if (f.messageT > 0) f.messageT -= dt;
  return f;
}

function checkRing(f, prev) {
  const ring = f.rings[f.next];
  if (!ring) return;
  // Signed distance to the ring plane along its heading axis.
  const ax = Math.sin(ring.heading), az = Math.cos(ring.heading);
  const dPrev = (prev.x - ring.x) * ax + (prev.z - ring.z) * az;
  const dNow = (f.x - ring.x) * ax + (f.z - ring.z) * az;
  if (dPrev < 0 && dNow >= 0) {
    const t = dNow - dPrev === 0 ? 0 : -dPrev / (dNow - dPrev);
    const cx = prev.x + (f.x - prev.x) * t;
    const cy = prev.y + (f.y - prev.y) * t;
    const cz = prev.z + (f.z - prev.z) * t;
    // Lateral offset in the ring plane.
    const lat = (cx - ring.x) * az - (cz - ring.z) * ax;
    const dist = Math.hypot(lat, cy - ring.y);
    if (dist <= ring.r) {
      const centre = 1 - dist / ring.r;
      f.combo += 1;
      const pts = Math.round((500 + centre * 500) * (1 + (f.combo - 1) * 0.25));
      f.score += pts;
      f.timeLeft += 8;
      ring.done = true;
      f.next += 1;
      f.message = centre > 0.75 ? `DEAD CENTRE +${pts}` : `RING CLEAR +${pts}`;
      f.messageT = 1.6;
    } else if (dist <= ring.r * 2.2) {
      f.combo = 0;
      f.message = 'MISSED THE RING — LOOP BACK';
      f.messageT = 1.8;
    }
  }
}

export function headingDeg(f) {
  return ((f.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
