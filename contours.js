/* Level sets of a slowly changing landscape f(x, y).
   Cursor: adds a Gaussian hill.
   Click:  drops a ball that runs gradient descent with momentum. */
(() => {
const cv = document.getElementById('bg'), ctx = cv.getContext('2d');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- tweakable ---- */
const CELL    = 12;     // grid spacing in px (smaller = smoother, slower)
const GAP     = .28;    // height between contours (smaller = more lines)
const OPACITY = .16;    // strength of the lines
const HILL    = 1.3;    // height of the cursor hill
const RADIUS  = 130;    // width of the cursor hill, px
const SPEED   = 1;      // how fast the landscape drifts

let W, H, nx, ny, grid, ink, acc, t = 0, last = 0;
const rand = (a, b) => a + Math.random() * (b - a);
const waves = Array.from({length: 5}, () => {
  const k = 2 * Math.PI / rand(320, 800), d = rand(0, 6.28);
  return {kx: k * Math.cos(d), ky: k * Math.sin(d), w: rand(-.12, .12), p: rand(0, 6.28)};
});
const m = {x: 0, y: 0, tx: 0, ty: 0, on: 0, target: 0};
const balls = [];

function f(x, y) {
  let v = 0;
  for (const q of waves) v += .55 * Math.sin(q.kx * x + q.ky * y + q.w * t + q.p);
  if (m.on > .01) {
    const dx = x - m.x, dy = y - m.y;
    v += HILL * m.on * Math.exp(-(dx * dx + dy * dy) / (RADIUS * RADIUS));
  }
  return v;
}

/* marching squares: find where each level crosses each grid cell */
function contours() {
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) grid[j * (nx + 1) + i] = f(i * CELL, j * CELL);
  const plain = new Path2D(), marked = new Path2D();
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = j * (nx + 1) + i;
    const a = grid[o], b = grid[o + 1], c = grid[o + nx + 2], d = grid[o + nx + 1];
    const lo = Math.ceil(Math.min(a, b, c, d) / GAP);
    const hi = Math.floor(Math.max(a, b, c, d) / GAP);
    const x = i * CELL, y = j * CELL;
    for (let n = lo; n <= hi; n++) {
      const L = n * GAP, p = [];
      if ((a > L) !== (b > L)) p.push(x + CELL * (L - a) / (b - a), y);
      if ((b > L) !== (c > L)) p.push(x + CELL, y + CELL * (L - b) / (c - b));
      if ((d > L) !== (c > L)) p.push(x + CELL * (L - d) / (c - d), y + CELL);
      if ((a > L) !== (d > L)) p.push(x, y + CELL * (L - a) / (d - a));
      const path = n % 5 === 0 ? marked : plain;   // every fifth line in accent
      for (let s = 0; s + 3 < p.length; s += 4) {
        path.moveTo(p[s], p[s + 1]); path.lineTo(p[s + 2], p[s + 3]);
      }
    }
  }
  return [plain, marked];
}

function step(dt) {
  t += dt * SPEED;
  m.on += (m.target - m.on) * Math.min(1, dt * 3);
  m.x += (m.tx - m.x) * Math.min(1, dt * 8);
  m.y += (m.ty - m.y) * Math.min(1, dt * 8);
  const h = 2;
  for (const b of balls) {
    const gx = (f(b.x + h, b.y) - f(b.x - h, b.y)) / (2 * h);
    const gy = (f(b.x, b.y + h) - f(b.x, b.y - h)) / (2 * h);
    const drag = Math.exp(-1.4 * dt);
    b.vx = b.vx * drag - 24000 * gx * dt;
    b.vy = b.vy * drag - 24000 * gy * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.age += dt;
    b.trail.push([b.x, b.y]);
    if (b.trail.length > 90) b.trail.shift();
  }
  while (balls.length && balls[0].age > 9) balls.shift();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  const [plain, marked] = contours();
  ctx.lineWidth = 1; ctx.lineCap = 'round';
  ctx.globalAlpha = OPACITY; ctx.strokeStyle = ink; ctx.stroke(plain);
  ctx.globalAlpha = OPACITY * 2.2; ctx.strokeStyle = acc; ctx.stroke(marked);
  ctx.fillStyle = acc;
  for (const b of balls) {
    const fade = Math.min(1, (9 - b.age) / 2);
    ctx.globalAlpha = .5 * fade; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const [x, y] of b.trail) ctx.lineTo(x, y);
    ctx.stroke();
    ctx.globalAlpha = fade;
    ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, 6.29); ctx.fill();
  }
}

function palette() {
  ink = getComputedStyle(document.body).color;
  const probe = document.getElementById('probe');
  acc = probe ? getComputedStyle(probe).color : '#d97757';
}

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  nx = Math.ceil(W / CELL); ny = Math.ceil(H / CELL);
  grid = new Float32Array((nx + 1) * (ny + 1));
  draw();
}

addEventListener('pointermove', e => {
  m.tx = e.clientX; m.ty = e.clientY;
  if (!m.target) { m.x = m.tx; m.y = m.ty; m.target = 1; }
}, {passive: true});
addEventListener('pointerdown', e => {
  if (still || e.target.closest('a,button')) return;
  balls.push({x: e.clientX, y: e.clientY, vx: 0, vy: 0, age: 0, trail: []});
  if (balls.length > 8) balls.shift();
}, {passive: true});
const leave = () => m.target = 0;
document.documentElement.addEventListener('pointerleave', leave);
addEventListener('pointercancel', leave);
addEventListener('pointerup', e => { if (e.pointerType === 'touch') leave(); });

function loop(now) {
  step(Math.min(.05, (now - last) / 1000 || 0));
  last = now;
  draw();
  requestAnimationFrame(loop);
}

const recolour = () => { palette(); draw(); };
new MutationObserver(recolour).observe(document.documentElement,
  {attributes: true, attributeFilter: ['data-theme', 'class', 'style']});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', recolour);
addEventListener('resize', resize);
palette(); resize();
if (!still) requestAnimationFrame(loop);
})();
