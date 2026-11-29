// Wreckwright — visual particles only: dust, splinters, sparks, smoke and
// confetti. They never touch the simulation; they just make it look like the
// world felt the hit.
export function createParticles(random) {
  return { random, list: [] };
}

function spawn(sys, x, y, vx, vy, life, size, color, kind, gravity = 900) {
  sys.list.push({ x, y, vx, vy, life, maxLife: life, size, color, kind, gravity, rot: sys.random() * Math.PI * 2, spin: (sys.random() - 0.5) * 12 });
}

export function burstDust(sys, x, y, count = 10) {
  for (let i = 0; i < count; i += 1) {
    const a = sys.random() * Math.PI * 2;
    const speed = 30 + sys.random() * 120;
    spawn(sys, x, y, Math.cos(a) * speed, Math.sin(a) * speed - 40, 0.5 + sys.random() * 0.5, 3 + sys.random() * 5, 'rgba(190,175,150,0.7)', 'dust', 500);
  }
}

export function burstSplinters(sys, x, y, count = 8) {
  const colors = ['#a9804e', '#8a6a3e', '#c49a63'];
  for (let i = 0; i < count; i += 1) {
    const a = sys.random() * Math.PI * 2;
    const speed = 80 + sys.random() * 260;
    spawn(sys, x, y, Math.cos(a) * speed, Math.sin(a) * speed - 120, 0.6 + sys.random() * 0.6, 3 + sys.random() * 5, colors[i % colors.length], 'splinter', 1300);
  }
}

export function burstSparks(sys, x, y, count = 16) {
  for (let i = 0; i < count; i += 1) {
    const a = sys.random() * Math.PI * 2;
    const speed = 120 + sys.random() * 380;
    spawn(sys, x, y, Math.cos(a) * speed, Math.sin(a) * speed - 60, 0.25 + sys.random() * 0.4, 2 + sys.random() * 2, '#ffd76a', 'spark', 300);
  }
}

export function burstExplosion(sys, x, y) {
  burstSparks(sys, x, y, 26);
  for (let i = 0; i < 12; i += 1) {
    const a = sys.random() * Math.PI * 2;
    const speed = 20 + sys.random() * 90;
    spawn(sys, x, y, Math.cos(a) * speed, Math.sin(a) * speed - 90, 1 + sys.random() * 1.2, 8 + sys.random() * 14, 'rgba(120,120,120,0.55)', 'smoke', -160);
  }
  for (let i = 0; i < 10; i += 1) {
    const a = sys.random() * Math.PI * 2;
    const speed = 60 + sys.random() * 200;
    spawn(sys, x, y, Math.cos(a) * speed, Math.sin(a) * speed, 0.3 + sys.random() * 0.4, 4 + sys.random() * 8, '#ff9a3d', 'flame', -200);
  }
}

export function burstConfetti(sys, x, y, count = 40) {
  const colors = ['#ff5d5d', '#ffd23d', '#4ecb71', '#4ea8ff', '#c77dff'];
  for (let i = 0; i < count; i += 1) {
    const a = -Math.PI / 2 + (sys.random() - 0.5) * 1.6;
    const speed = 180 + sys.random() * 320;
    spawn(sys, x, y, Math.cos(a) * speed, Math.sin(a) * speed, 1.2 + sys.random() * 0.8, 4 + sys.random() * 4, colors[i % colors.length], 'confetti', 700);
  }
}

/** Advance every particle one step; dead ones drop out. */
export function stepParticles(sys, dt) {
  for (const p of sys.list) {
    p.vy += p.gravity * dt;
    p.vx *= 0.995;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    p.life -= dt;
  }
  sys.list = sys.list.filter((p) => p.life > 0 && p.y < 900);
}

/** Paint every particle on `ctx` (canvas 2D). */
export function drawParticles(ctx, sys) {
  for (const p of sys.list) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.kind === 'splinter' || p.kind === 'confetti') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.6 - alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha + 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

