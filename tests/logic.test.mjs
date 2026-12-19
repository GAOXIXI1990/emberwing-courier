import assert from 'node:assert';
import { newFlight, stepFlight, terrainHeight, headingDeg, RING_COUNT } from '../game/src/logic.js';

// Terrain: islands rise above the sea, open water stays below.
assert.ok(terrainHeight(0, 900) > 60, 'home island rises');
assert.ok(terrainHeight(6000, -3000) < 5, 'open sea is low');

// Autopilot: steer toward each ring centre, must clear several rings.
const f = newFlight();
f.state = 'flying';
for (let i = 0; i < 60 * 90 && f.state === 'flying'; i++) {
  const ring = f.rings[f.next];
  if (!ring) break;
  const bearing = Math.atan2(ring.x - f.x, ring.z - f.z);
  let rel = bearing - f.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const dy = ring.y - f.y;
  stepFlight(f, {
    roll: Math.max(-1, Math.min(1, rel * 2.2)),
    pitch: Math.max(-1, Math.min(1, dy / 90)),
    throttleDelta: f.speed < 105 ? 0.4 : 0,
  }, 1 / 60);
}
console.log('autopilot:', f.state, 'rings', f.next, 'score', f.score, 'time', f.elapsed.toFixed(1));
assert.ok(f.next >= 6, `autopilot clears at least 6 rings (got ${f.next})`);
assert.ok(f.score > 3000, 'score accumulates');

// Ring pass: fly straight through ring 1 centre.
const g = newFlight();
g.state = 'flying';
g.x = g.rings[0].x; g.y = g.rings[0].y; g.z = g.rings[0].z - 300; g.speed = 110;
for (let i = 0; i < 60 * 6 && g.next === 0; i++) stepFlight(g, {}, 1 / 60);
assert.equal(g.next, 1, 'centre pass counts');
assert.ok(g.score >= 900, 'dead centre scores near double');

// Crash: dive into the sea.
const c = newFlight();
c.state = 'flying'; c.y = 40; c.pitch = -0.4; c.speed = 120;
for (let i = 0; i < 60 * 5 && c.state === 'flying'; i++) stepFlight(c, { pitch: -1 }, 1 / 60);
assert.equal(c.state, 'crashed');

// Timeout ends the run.
const t = newFlight();
t.state = 'flying'; t.timeLeft = 0.01; t.y = 800;
stepFlight(t, {}, 1 / 30);
assert.equal(t.state, 'timeout');

assert.ok(headingDeg({ heading: -Math.PI / 2 }) === 270);
assert.equal(RING_COUNT, 12);
console.log('all logic tests passed');
