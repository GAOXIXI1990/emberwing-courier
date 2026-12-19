import { newFlight, stepFlight, terrainHeight, headingDeg, clamp, RING_COUNT } from './logic.js';
import { initAudio, engineSound, sfx } from './audio.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const overlay = document.getElementById('overlay');
const W = 1280, H = 720;
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let f = newFlight();
let keys = {};
let mouse = { x: 0, y: 0, active: false };
let lastRing = 0, shake = 0, particles = [];
let cam = { x: 0, y: 0, z: 0 };

function reset(state = 'flying') {
  f = newFlight();
  f.state = state;
  lastRing = 0; particles = [];
  cam = { x: f.x, y: f.y + 14, z: f.z - 46 };
  renderOverlay();
}

function renderOverlay() {
  if (f.state === 'title') {
    overlay.innerHTML = `<div class="panel">
      <h1>EMBERWING COURIER</h1>
      <p class="sub">Thread 12 glowing rings over the sunset archipelago before the light runs out.</p>
      <div class="keys">
        <span><b>Mouse / ← → ↑ ↓</b></span><span>steer &amp; climb</span>
        <span><b>W / S</b></span><span>throttle up / down</span>
        <span><b>Shift</b></span><span>boost</span>
        <span><b>Space</b></span><span>air brake (for landing)</span>
        <span><b>R</b></span><span>restart</span>
      </div>
      <p>Dead-centre rings score double. Each ring adds 8 seconds.
      Land slow and flat on a beach, or finish all 12 rings.</p>
      <button id="start-btn">Take off</button></div>`;
    document.getElementById('start-btn').onclick = () => { initAudio(); sfx.click(); reset('flying'); };
  } else if (f.state !== 'flying') {
    const titles = { delivered: 'DELIVERY COMPLETE!', landed: 'TOUCHDOWN — SAFE LANDING',
      crashed: 'CRASHED INTO THE ISLES', timeout: 'THE LIGHT RAN OUT' };
    overlay.innerHTML = `<div class="panel">
      <h2>${titles[f.state] || f.state}</h2>
      <p class="big-score">${f.score.toLocaleString()} pts</p>
      <p>Rings ${f.next}/${RING_COUNT} · hull ${Math.round(f.hull)}% ·
      time ${f.elapsed.toFixed(1)}s</p>
      <button id="again-btn">Fly again (R)</button></div>`;
    document.getElementById('again-btn').onclick = () => { initAudio(); reset('flying'); };
  } else overlay.innerHTML = '';
}

// --- 3D projection -------------------------------------------------------
function project(x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sh = Math.sin(-f.heading), ch = Math.cos(-f.heading);
  let rx = dx * ch - dz * sh;
  let rz = dx * sh + dz * ch;
  const sp = Math.sin(-f.pitch * 0.55), cp = Math.cos(-f.pitch * 0.55);
  let ry = dy * cp - rz * sp;
  rz = dy * sp + rz * cp;
  if (rz < 4) return null;
  const focal = 760;
  return { x: W / 2 + (rx / rz) * focal, y: H * 0.52 - (ry / rz) * focal, z: rz, s: focal / rz };
}

function fogMix(color, depth) {
  const t = clamp(depth / 4200, 0, 0.92);
  const fog = [255, 166, 120];
  return `rgb(${color.map((c, i) => Math.round(c + (fog[i] - c) * t)).join(',')})`;
}

function drawSky(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2b1a5e'); g.addColorStop(0.42, '#8e3a7a');
  g.addColorStop(0.62, '#ff7e5f'); g.addColorStop(0.78, '#feb47b'); g.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun low ahead-left, drifting with heading.
  const sunA = -0.5 - f.heading;
  const sunX = W / 2 + Math.sin(sunA) * 900, sunY = H * 0.60 + f.pitch * 300;
  const sg = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 260);
  sg.addColorStop(0, 'rgba(255,244,200,0.95)'); sg.addColorStop(0.18, 'rgba(255,190,110,0.75)');
  sg.addColorStop(1, 'rgba(255,140,80,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#fff3cf';
  ctx.beginPath(); ctx.arc(sunX, sunY, 44, 0, 7); ctx.fill();
  // Clouds: deterministic billboards.
  ctx.fillStyle = 'rgba(255,205,190,0.34)';
  for (let i = 0; i < 26; i++) {
    const cx = ((i * 1737 + 400 - f.x * 0.4 - f.heading * 500) % 1800 + 1800) % 1800 - 260;
    const cy = 60 + (i * 97) % 300 - f.pitch * 220;
    const s = 0.6 + (i % 5) * 0.22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 64 * s, 13 * s, 0, 0, 7);
    ctx.ellipse(cx + 55 * s, cy + 6, 62 * s, 13 * s, 0, 0, 7);
    ctx.fill();
  }
  void t;
}

function drawTerrain() {
  const step = 130, range = 3900;
  const gx = Math.round(cam.x / step) * step, gz = Math.round(cam.z / step) * step;
  const quads = [];
  for (let ix = -range; ix < range; ix += step) {
    for (let iz = -step * 2; iz < range; iz += step) {
      const x = gx + ix, z = gz + iz;
      const corners = [[x, z], [x + step, z], [x + step, z + step], [x, z + step]];
      const hs = corners.map(([cx, cz]) => terrainHeight(cx, cz));
      const avg = hs.reduce((a, b) => a + b, 0) / 4;
      const pts = corners.map(([cx, cz], i) => project(cx, Math.max(hs[i], 0), cz));
      if (pts.some(p => !p)) continue;
      const depth = pts.reduce((a, p) => a + p.z, 0) / 4;
      if (depth > 4400) continue;
      quads.push({ pts, avg, depth, slope: Math.max(...hs) - Math.min(...hs), seed: (x * 31 + z * 17) % 23 });
    }
  }
  quads.sort((a, b) => b.depth - a.depth);
  for (const q of quads) {
    let col;
    if (q.avg <= 1) col = q.seed % 3 ? [38, 92, 140] : [46, 108, 152];       // sea
    else if (q.avg < 22) col = [232, 196, 138];                               // sand
    else if (q.avg < 95) col = q.seed % 4 ? [62, 140, 82] : [74, 156, 90];     // grass
    else if (q.avg < 190) col = [96, 110, 78];                                 // scrub
    else if (q.avg < 300) col = [122, 96, 84];                                // rock
    else col = [238, 228, 220];                                               // snowcap
    const shade = clamp(1 - q.slope / 260, 0.62, 1.08);
    col = col.map(c => Math.min(255, Math.round(c * shade)));
    ctx.fillStyle = fogMix(col, q.depth);
    ctx.beginPath();
    ctx.moveTo(q.pts[0].x, q.pts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(q.pts[i].x, q.pts[i].y);
    ctx.closePath(); ctx.fill();
    if (q.avg > 24 && q.avg < 170 && q.depth < 2100 && q.seed % 2 === 0) {
      const c = q.pts[0];
      const th = clamp(c.s * 26, 3, 30);
      ctx.fillStyle = fogMix([34, 96, 58], q.depth);
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - th); ctx.lineTo(c.x - th * 0.32, c.y); ctx.lineTo(c.x + th * 0.32, c.y);
      ctx.closePath(); ctx.fill();
    }
  }
  // Home runway: floating dock strip behind the start.
  const rw = [[-26, 2, -260], [26, 2, -260], [26, 2, 620], [-26, 2, 620]]
    .map(([x, y, z]) => project(x, y, z));
  if (rw.every(Boolean)) {
    ctx.fillStyle = '#3a3f4a';
    ctx.beginPath(); rw.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,0.9)'; ctx.lineWidth = 3; ctx.setLineDash([18, 22]);
    const a = project(0, 3, -240), b = project(0, 3, 600);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    ctx.setLineDash([]);
  }
}

function drawRings(t) {
  const sorted = f.rings.map((r, i) => ({ r, i, d: Math.hypot(r.x - cam.x, r.z - cam.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { r, i } of sorted) {
    const isNext = i === f.next;
    const right = { x: Math.cos(r.heading), z: -Math.sin(r.heading) };
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const px = r.x + right.x * Math.cos(a) * r.r;
      const pz = r.z + right.z * Math.cos(a) * r.r;
      const py = r.y + Math.sin(a) * r.r;
      pts.push(project(px, py, pz));
    }
    if (pts.some(p => !p)) continue;
    // Beacon pillar for the target ring.
    if (isNext) {
      const base = project(r.x, 0, r.z), top = project(r.x, r.y + r.r, r.z);
      if (base && top) {
        const grd = ctx.createLinearGradient(0, top.y, 0, base.y);
        grd.addColorStop(0, 'rgba(255,209,102,0.30)'); grd.addColorStop(1, 'rgba(255,209,102,0)');
        ctx.fillStyle = grd;
        const wdt = Math.max(3, top.s * 9);
        ctx.fillRect(top.x - wdt / 2, top.y, wdt, base.y - top.y);
      }
    }
    ctx.beginPath();
    pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    const pulse = isNext ? 0.75 + 0.25 * Math.sin(t * 5) : 1;
    ctx.strokeStyle = r.done ? 'rgba(120,255,170,0.35)'
      : isNext ? `rgba(255,209,102,${pulse})` : 'rgba(94,234,212,0.55)';
    ctx.lineWidth = clamp(pts[0].s * (isNext ? 7 : 4), 2, 16);
    ctx.shadowColor = isNext ? '#ffb703' : '#2dd4bf';
    ctx.shadowBlur = isNext ? 22 : 8;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (isNext) {
      const c = project(r.x, r.y, r.z);
      if (c) {
        ctx.fillStyle = '#fff3cf'; ctx.font = 'bold 20px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round(Math.hypot(r.x - f.x, r.z - f.z))}m`, c.x, c.y - r.r * c.s - 14);
      }
    }
  }
}

function drawPlane(t) {
  const cx = W / 2 + (shake ? (Math.random() - 0.5) * shake : 0);
  const cy = H * 0.705 + Math.sin(t * 2.1) * 3 + (shake ? (Math.random() - 0.5) * shake : 0);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-f.roll * 0.82);
  const s = 1.12;
  ctx.scale(s, s);
  // Tail fin + horizontal stabilisers.
  ctx.fillStyle = '#c73e2e';
  ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(0, -86); ctx.lineTo(10, -86); ctx.lineTo(12, -30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.moveTo(-72, -18); ctx.lineTo(72, -18); ctx.lineTo(58, -2); ctx.lineTo(-58, -2); ctx.closePath(); ctx.fill();
  // Main wing (swept, ember orange with cream tips).
  const wing = ctx.createLinearGradient(-190, 0, 190, 0);
  wing.addColorStop(0, '#f4e3c1'); wing.addColorStop(0.16, '#ff8c42');
  wing.addColorStop(0.5, '#e4572e'); wing.addColorStop(0.84, '#ff8c42'); wing.addColorStop(1, '#f4e3c1');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-196, 34); ctx.lineTo(-40, -6); ctx.lineTo(40, -6); ctx.lineTo(196, 34);
  ctx.lineTo(178, 52); ctx.lineTo(38, 22); ctx.lineTo(-38, 22); ctx.lineTo(-178, 52);
  ctx.closePath(); ctx.fill();
  // Fuselage.
  const fus = ctx.createLinearGradient(0, -70, 0, 40);
  fus.addColorStop(0, '#fff1d6'); fus.addColorStop(0.55, '#ffb26b'); fus.addColorStop(1, '#c73e2e');
  ctx.fillStyle = fus;
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.bezierCurveTo(20, -60, 24, -10, 18, 30);
  ctx.bezierCurveTo(10, 46, -10, 46, -18, 30);
  ctx.bezierCurveTo(-24, -10, -20, -60, 0, -78);
  ctx.fill();
  // Canopy glass.
  const can = ctx.createLinearGradient(0, -66, 0, -18);
  can.addColorStop(0, '#bdf3ff'); can.addColorStop(1, '#1d6f8e');
  ctx.fillStyle = can;
  ctx.beginPath(); ctx.ellipse(0, -42, 12, 24, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-4, -54, 4, 10, -0.3, 0, 7); ctx.fill();
  // Nav lights (blink) + strobe.
  const blink = (t % 1.2) < 0.14;
  ctx.fillStyle = blink ? '#ff3b30' : '#7a1f1a';
  ctx.beginPath(); ctx.arc(-192, 42, 6, 0, 7); ctx.fill();
  ctx.fillStyle = blink ? '#34ff88' : '#14532d';
  ctx.beginPath(); ctx.arc(192, 42, 6, 0, 7); ctx.fill();
  ctx.fillStyle = (t % 1.2) > 0.6 && (t % 1.2) < 0.72 ? '#ffffff' : '#cbd5e1';
  ctx.beginPath(); ctx.arc(0, -84, 4, 0, 7); ctx.fill();
  ctx.restore();
  // Exhaust puffs.
  if (f.state === 'flying' && Math.random() < 0.7) {
    particles.push({ x: cx + (Math.random() - 0.5) * 26, y: cy + 66, r: 4, life: 1 });
  }
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) {
    p.y += 3.4; p.r += 1.1; p.life -= 0.045;
    ctx.fillStyle = `rgba(255,230,210,${0.20 * p.life})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
}

function gauge(x, y, r, label, value, frac, color) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = 'rgba(14,20,34,0.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(142,242,226,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r - 7, Math.PI * 0.75, Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5);
  ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#fff7ea'; ctx.font = 'bold 21px Consolas, monospace'; ctx.textAlign = 'center';
  ctx.fillText(value, x, y + 4);
  ctx.fillStyle = '#8ef2e2'; ctx.font = 'bold 11px Consolas, monospace';
  ctx.fillText(label, x, y + 21);
}

function drawHUD() {
  if (f.state === 'title') return;
  const alt = Math.max(0, Math.round(f.y));
  const spd = Math.round(f.speed * 3.6);
  const hdg = Math.round(headingDeg(f));
  // Compass tape.
  ctx.fillStyle = 'rgba(14,20,34,0.72)';
  ctx.fillRect(W / 2 - 260, 14, 520, 40);
  ctx.strokeStyle = 'rgba(142,242,226,0.7)'; ctx.strokeRect(W / 2 - 260, 14, 520, 40);
  ctx.font = 'bold 16px Consolas, monospace'; ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round((hdg + d) / 15) * 15) % 360 + 360) % 360;
    const x = W / 2 + d * 4.2;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(Math.round(deg / 10));
    ctx.fillStyle = deg % 90 === 0 ? '#ffd166' : '#cfe8ff';
    ctx.fillText(label, x, 40);
  }
  ctx.fillStyle = '#ff8c42';
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, 54); ctx.lineTo(W / 2 + 8, 54); ctx.lineTo(W / 2, 66); ctx.closePath(); ctx.fill();
  ctx.font = 'bold 17px Consolas, monospace'; ctx.fillStyle = '#fff7ea';
  ctx.fillText(`HDG ${String(hdg).padStart(3, '0')}°`, W / 2, 88);
  // Score block.
  ctx.textAlign = 'left'; ctx.font = 'bold 24px Consolas, monospace';
  ctx.fillStyle = 'rgba(14,20,34,0.72)'; ctx.fillRect(16, 14, 300, 104);
  ctx.strokeStyle = 'rgba(255,209,102,0.7)'; ctx.strokeRect(16, 14, 300, 104);
  ctx.fillStyle = '#ffd166'; ctx.fillText(`SCORE ${f.score.toLocaleString()}`, 30, 46);
  ctx.fillStyle = '#8ef2e2'; ctx.font = 'bold 20px Consolas, monospace';
  ctx.fillText(`RINGS ${f.next}/${RING_COUNT}  COMBO x${Math.max(1, f.combo)}`, 30, 76);
  ctx.fillStyle = f.timeLeft < 15 ? '#ff6b6b' : '#fff7ea';
  ctx.fillText(`TIME ${Math.max(0, f.timeLeft).toFixed(0)}s  HULL ${Math.round(f.hull)}%`, 30, 104);
  // Instruments (lit gauges).
  gauge(92, H - 92, 62, 'ALT m', String(alt), alt / 900, '#ffd166');
  gauge(232, H - 92, 62, 'SPD km/h', String(spd), spd / 780, '#8ef2e2');
  gauge(W - 92, H - 92, 62, 'THR %', String(Math.round(f.throttle * 100)), f.throttle, '#ff8c42');
  // Artificial horizon.
  ctx.save();
  ctx.beginPath(); ctx.arc(W - 232, H - 92, 62, 0, 7); ctx.clip();
  ctx.translate(W - 232, H - 92); ctx.rotate(f.roll);
  ctx.fillStyle = '#2e7fb8'; ctx.fillRect(-90, -90 + f.pitch * 90, 180, 90);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-90, f.pitch * 90, 180, 90);
  ctx.restore();
  ctx.beginPath(); ctx.arc(W - 232, H - 92, 62, 0, 7);
  ctx.strokeStyle = 'rgba(142,242,226,0.8)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(W - 262, H - 92); ctx.lineTo(W - 242, H - 92);
  ctx.moveTo(W - 222, H - 92); ctx.lineTo(W - 202, H - 92); ctx.stroke();
  // Target arrow to next ring.
  const ring = f.rings[f.next];
  if (ring && f.state === 'flying') {
    const bearing = Math.atan2(ring.x - f.x, ring.z - f.z);
    let rel = bearing - f.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    ctx.save();
    ctx.translate(W / 2, 140); ctx.rotate(rel);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(13, 14); ctx.lineTo(0, 5); ctx.lineTo(-13, 14);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff7ea'; ctx.font = 'bold 14px Consolas, monospace'; ctx.textAlign = 'center';
    ctx.fillText('NEXT RING', W / 2, 186);
  }
  if (f.messageT > 0) {
    ctx.font = 'bold 40px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 10;
    ctx.fillText(f.message, W / 2, 250);
    ctx.shadowBlur = 0;
  }
  if (f.speed < 56 && f.state === 'flying') {
    ctx.font = 'bold 26px Consolas, monospace'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff6b6b';
    ctx.fillText('⚠ STALL — NOSE DOWN / THROTTLE UP', W / 2, 300);
  }
}

// --- input + main loop ---------------------------------------------------
addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR') { initAudio(); reset('flying'); }
  if ((e.code === 'Enter' || e.code === 'Space') && f.state === 'title') { initAudio(); reset('flying'); }
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
cv.addEventListener('pointermove', (e) => {
  const r = cv.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
  mouse.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  mouse.active = true;
});
cv.addEventListener('pointerleave', () => { mouse.active = false; });

function readInput() {
  let roll = 0, pitch = 0;
  if (keys.ArrowLeft || keys.KeyA) roll -= 1;
  if (keys.ArrowRight || keys.KeyD) roll += 1;
  if (keys.ArrowUp) pitch += 1;
  if (keys.ArrowDown) pitch -= 1;
  if (mouse.active && !roll && !pitch) {
    roll = clamp(mouse.x * 1.5, -1, 1);
    pitch = clamp(-mouse.y * 1.3, -1, 1);
  }
  return {
    roll, pitch,
    throttleDelta: (keys.KeyW ? 0.55 : 0) - (keys.KeyS ? 0.55 : 0),
    boost: !!(keys.ShiftLeft || keys.ShiftRight),
    brake: !!keys.Space,
  };
}

// Deterministic poses for screenshots (?shot=play|title|win|crash).
function applyShot() {
  if (!shot) return;
  reset('flying');
  if (shot === 'title') { f.state = 'title'; f.y = 340; f.z = 500; }
  if (shot === 'play') {
    f.x = -35; f.y = 272; f.z = 1040; f.heading = 0.045; f.roll = 0.24;
    f.pitch = 0.04; f.speed = 112; f.score = 2450; f.combo = 2; f.timeLeft = 63;
    f.next = 0;
    f.message = 'RING CLEAR +750'; f.messageT = 1.5;
  }
  if (shot === 'win') {
    f.x = 520; f.y = 500; f.z = 9900; f.heading = 0.12; f.roll = -0.2; f.speed = 120;
    f.next = RING_COUNT; f.rings.forEach(r => { r.done = true; });
    f.score = 18450; f.timeLeft = 23; f.state = 'delivered'; f.elapsed = 96.4; f.hull = 92;
  }
  if (shot === 'crash') {
    f.x = -300; f.y = 210; f.z = 3600; f.heading = 0.5; f.roll = 0.7; f.pitch = -0.3;
    f.speed = 60; f.next = 3; f.rings.slice(0, 3).forEach(r => { r.done = true; });
    f.score = 3200; f.timeLeft = 34; f.state = 'crashed'; f.elapsed = 41.2; f.hull = 0;
  }
  cam = { x: f.x - Math.sin(f.heading) * 46, y: f.y + 15, z: f.z - Math.cos(f.heading) * 46 };
  renderOverlay();
}

let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000);
  prev = now;
  const t = now / 1000;
  if (f.state === 'flying' && !shot) {
    const before = f.next;
    stepFlight(f, readInput(), dt);
    if (f.next > before) sfx.ring(f.combo);
    if (f.message.startsWith('MISSED') && f.messageT > 1.7) sfx.miss();
    if (f.state === 'crashed') { sfx.crash(); shake = 26; renderOverlay(); }
    if (f.state === 'delivered' || f.state === 'landed') { sfx.win(); renderOverlay(); }
    if (f.state === 'timeout') renderOverlay();
    lastRing = f.next;
    void lastRing;
  }
  if (shake > 0) shake = Math.max(0, shake - dt * 30);
  // Chase camera eases behind the aircraft.
  const tx = f.x - Math.sin(f.heading) * 46;
  const tz = f.z - Math.cos(f.heading) * 46;
  const ty = f.y + 15;
  const k = shot ? 1 : Math.min(1, dt * 5);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k; cam.z += (tz - cam.z) * k;
  engineSound(f.speed, f.throttle, f.state === 'flying' && !shot);
  drawSky(t);
  drawTerrain();
  drawRings(t);
  drawPlane(t);
  drawHUD();
  requestAnimationFrame(frame);
}

applyShot();
if (!shot) renderOverlay();
requestAnimationFrame(frame);
