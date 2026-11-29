// Wreckwright — the painter. Canvas 2D, one logical world of 1280×720,
// letterboxed into whatever window it gets. Every part is drawn with its own
// texture and weight: wood grain and strain tint on beams, spoked wheels,
// stringed balloons, bolted joints.
import { WORLD_W, WORLD_H, FLOOR_Y, BEAM_BREAK_STRAIN } from './config.js';
import { drawParticles } from './particles.js';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0, dpr: 1 };
  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(cw * dpr));
    canvas.height = Math.max(1, Math.round(ch * dpr));
    const scale = Math.min(cw / WORLD_W, ch / WORLD_H) * dpr;
    view = { scale, ox: (canvas.width - WORLD_W * scale) / 2, oy: (canvas.height - WORLD_H * scale) / 2, dpr };
  }
  window.addEventListener('resize', resize);
  resize();
  return { ctx, get view() { return view; }, resize };
}

/**
 * A camera is { cx, cy, zoom }: the world point at the centre of the frame
 * and how far in to zoom. The visible rect is clamped inside the world so
 * the frame never shows the void past the world's edges.
 */
export function resolveCamera(camera) {
  if (!camera) return null;
  const vw = WORLD_W / camera.zoom;
  const vh = WORLD_H / camera.zoom;
  return {
    cx: Math.max(vw / 2, Math.min(WORLD_W - vw / 2, camera.cx)),
    cy: Math.max(vh / 2, Math.min(WORLD_H - vh / 2, camera.cy)),
    zoom: camera.zoom,
  };
}

/**
 * Convert a client (mouse) position into world coordinates. When a camera
 * is active (screenshot mode) the camera transform is inverted instead of
 * the plain letterbox, so a click still lands on the world point it shows.
 */
export function clientToWorld(renderer, clientX, clientY, camera) {
  const rect = renderer.ctx.canvas.getBoundingClientRect();
  const { scale, ox, oy, dpr } = renderer.view;
  const cam = resolveCamera(camera);
  if (!cam) {
    return {
      x: (clientX - rect.left) * dpr / scale - ox / scale,
      y: (clientY - rect.top) * dpr / scale - oy / scale,
    };
  }
  const eff = scale * cam.zoom;
  const cx = (clientX - rect.left) * dpr;
  const cy = (clientY - rect.top) * dpr;
  return {
    x: (cx - ox - (WORLD_W * scale) / 2) / eff + cam.cx,
    y: (cy - oy - (WORLD_H * scale) / 2) / eff + cam.cy,
  };
}

function lerpColor(c1, c2, t) {
  const a = parseInt(c1.slice(1), 16);
  const b = parseInt(c2.slice(1), 16);
  const r = Math.round(((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t);
  const g = Math.round(((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t);
  const bl = Math.round((a & 255) + ((b & 255) - (a & 255)) * t);
  return `rgb(${r},${g},${bl})`;
}

function drawSky(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  grad.addColorStop(0, '#7ec3ee');
  grad.addColorStop(0.55, '#a8d8f5');
  grad.addColorStop(0.8, '#e8f3d8');
  grad.addColorStop(1, '#f7e9c8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Sun.
  ctx.save();
  ctx.fillStyle = '#fff3b0';
  ctx.shadowColor = '#ffe98a';
  ctx.shadowBlur = 40;
  ctx.beginPath();
  ctx.arc(1080, 110, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const clouds = [[180, 90, 1], [520, 150, 0.7], [860, 70, 0.9], [1150, 200, 0.6]];
  for (const [bx, by, s] of clouds) {
    const x = ((bx + time * 12 * s) % 1500) - 110;
    ctx.beginPath();
    ctx.ellipse(x, by, 64 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 40 * s, by + 6 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 44 * s, by + 8 * s, 40 * s, 14 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#8fb8a0';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  for (let x = 0; x <= WORLD_W; x += 40) ctx.lineTo(x, 560 - Math.sin(x * 0.006 + 1.2) * 46 - Math.sin(x * 0.013) * 18);
  ctx.lineTo(WORLD_W, WORLD_H);
  ctx.lineTo(0, WORLD_H);
  ctx.fill();
  ctx.fillStyle = '#6f9e7e';
  ctx.beginPath();
  ctx.moveTo(0, 610);
  for (let x = 0; x <= WORLD_W; x += 40) ctx.lineTo(x, 610 - Math.sin(x * 0.009 + 4) * 30);
  ctx.lineTo(WORLD_W, WORLD_H);
  ctx.lineTo(0, WORLD_H);
  ctx.fill();
}

function drawGround(ctx, world) {
  for (const seg of world.segments) {
    const horizontal = Math.abs(seg.y1 - seg.y2) < 1;
    if (horizontal) {
      // Dirt body below the line, grass lip on top.
      ctx.fillStyle = '#8a6a42';
      ctx.fillRect(Math.min(seg.x1, seg.x2), seg.y1, Math.abs(seg.x2 - seg.x1), WORLD_H - seg.y1);
      ctx.fillStyle = '#7c5a36';
      for (let x = Math.min(seg.x1, seg.x2); x < Math.max(seg.x1, seg.x2); x += 26) {
        ctx.fillRect(x, seg.y1 + 14, 12, 8);
      }
      ctx.fillStyle = '#5da24a';
      ctx.fillRect(Math.min(seg.x1, seg.x2), seg.y1 - 4, Math.abs(seg.x2 - seg.x1), 10);
      ctx.fillStyle = '#79bd63';
      ctx.fillRect(Math.min(seg.x1, seg.x2), seg.y1 - 4, Math.abs(seg.x2 - seg.x1), 4);
    } else {
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
      ctx.strokeStyle = '#5da24a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
  }
}

// ---- parts ----

function drawBeam(ctx, stick) {
  const { a, b } = stick;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return;
  const strainT = Math.min(1, stick.load ?? (stick.strain || 0) / BEAM_BREAK_STRAIN);
  const face = lerpColor('#c69a68', '#e0483e', strainT);
  const edge = lerpColor('#7d5a33', '#8f2b24', strainT);
  const angle = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  ctx.strokeStyle = edge;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.strokeStyle = face;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(90,60,25,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(4, -2);
  ctx.lineTo(len - 4, -2);
  ctx.stroke();
  ctx.restore();
}

function drawRope(ctx, stick) {
  const { a, b } = stick;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2 + Math.hypot(b.x - a.x, b.y - a.y) * 0.06 + 4;
  ctx.strokeStyle = '#8a7a55';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx, my, b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = '#d8c9a3';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.quadraticCurveTo(mx, my, b.x, b.y);
  ctx.stroke();
}

function drawJoint(ctx, p) {
  ctx.fillStyle = '#3a3f47';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, p) {
  const grad = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
  grad.addColorStop(0, '#f2f5f9');
  grad.addColorStop(0.55, '#9aa1ad');
  grad.addColorStop(1, '#4a5058');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2f333a';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawWheel(ctx, p) {
  ctx.fillStyle = '#23262c';
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3d434d';
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c8ccd4';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i += 1) {
    const a = p.angle + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * p.r * 0.85, p.y + Math.sin(a) * p.r * 0.85);
    ctx.stroke();
  }
  ctx.fillStyle = '#e8ecf2';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawBalloon(ctx, p, time) {
  const wobble = Math.sin(time * 2 + p.id) * 3;
  const grad = ctx.createRadialGradient(p.x - 8 + wobble, p.y - 12, 4, p.x, p.y, p.r + 6);
  grad.addColorStop(0, '#ff9a9a');
  grad.addColorStop(0.5, '#f05050');
  grad.addColorStop(1, '#b32727');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(p.x + wobble, p.y, p.r * 0.82, p.r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(p.x - 8 + wobble, p.y - 10, 6, 10, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7a4a21';
  ctx.fillRect(p.x + wobble - 4, p.y + p.r - 2, 8, 6);
}

function drawBomb(ctx, p, time) {
  ctx.fillStyle = '#1d1f24';
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4a4f58';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#c8ccd4';
  ctx.beginPath();
  ctx.arc(p.x - 4, p.y - 4, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a6a3e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - p.r);
  ctx.quadraticCurveTo(p.x + 6, p.y - p.r - 8, p.x + 2, p.y - p.r - 12);
  ctx.stroke();
  const spark = 2 + Math.sin(time * 30 + p.id) * 1.2;
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.arc(p.x + 2, p.y - p.r - 12, Math.max(1, spark), 0, Math.PI * 2);
  ctx.fill();
}

function drawAnchor(ctx, p) {
  ctx.fillStyle = '#4a4f58';
  ctx.beginPath();
  ctx.moveTo(p.x - 10, p.y + 8);
  ctx.lineTo(p.x + 10, p.y + 8);
  ctx.lineTo(p.x, p.y - 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd23d';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2f333a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawFlag(ctx, p, time) {
  ctx.strokeStyle = '#5a5f68';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x, p.y - 36);
  ctx.stroke();
  const wave = Math.sin(time * 5 + p.x * 0.05) * 4;
  ctx.fillStyle = '#ff5d5d';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 36);
  ctx.quadraticCurveTo(p.x + 14, p.y - 34 + wave, p.x + 26, p.y - 30 + wave);
  ctx.quadraticCurveTo(p.x + 14, p.y - 28 + wave, p.x, p.y - 24);
  ctx.closePath();
  ctx.fill();
}

// ---- the frame ----

/**
 * Paint one frame. `game` carries the world, the particles, the level state,
 * the drag preview and the mode; `time` is seconds since the page loaded.
 */
export function drawFrame(renderer, game, time) {
  const { ctx, view } = renderer;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#7ec3ee';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const shake = game.world.trauma * 10;
  const shx = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
  const shy = shake > 0.2 ? (Math.random() - 0.5) * shake : 0;
  // The camera (screenshot mode only): zoom into the action instead of the
  // whole world, so the frame is the bridge / the cart / the collapse, not
  // 60% empty sky. Normal play keeps the plain letterbox.
  const cam = resolveCamera(game.camera);
  let scale = view.scale;
  let ox = view.ox;
  let oy = view.oy;
  if (cam) {
    scale = view.scale * cam.zoom;
    ox = view.ox + (WORLD_W * view.scale) / 2 - cam.cx * scale;
    oy = view.oy + (WORLD_H * view.scale) / 2 - cam.cy * scale;
  }
  ctx.setTransform(scale, 0, 0, scale, ox + shx * scale, oy + shy * scale);
  drawSky(ctx, time);
  drawGround(ctx, game.world);

  // The lift challenge's goal line.
  if (game.levelState && game.levelState.goalLineY) {
    const y = game.levelState.goalLineY;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(WORLD_W - 40, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LIFT THE CRATE ABOVE THIS LINE', 48, y - 12);
    ctx.restore();
  }

  // Sticks first (ropes under beams), then joints and round parts.
  for (const s of game.world.sticks) {
    if (s.kind === 'rope') drawRope(ctx, s);
  }
  for (const s of game.world.sticks) {
    if (s.kind === 'beam') drawBeam(ctx, s);
  }
  for (const p of game.world.points) {
    if (p.kind === 'joint' && !p.pinned) drawJoint(ctx, p);
  }
  for (const p of game.world.points) {
    if (p.kind === 'ball') drawBall(ctx, p);
    else if (p.kind === 'wheel') drawWheel(ctx, p);
    else if (p.kind === 'balloon') drawBalloon(ctx, p, time);
    else if (p.kind === 'bomb') drawBomb(ctx, p, time);
    else if (p.kind === 'anchor') drawAnchor(ctx, p);
    else if (p.kind === 'flag') drawFlag(ctx, p, time);
  }

  drawParticles(ctx, game.particles);

  // The beam/rope drag preview: a ghost of the span about to be laid.
  if (game.drag) {
    const d = game.drag;
    const sx = d.startPoint ? d.startPoint.x : d.startX;
    const sy = d.startPoint ? d.startPoint.y : d.startY;
    const ex = d.endPoint ? d.endPoint.x : d.x;
    const ey = d.endPoint ? d.endPoint.y : d.y;
    const len = Math.hypot(ex - sx, ey - sy);
    const ok = len >= 24 && len <= 260;
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = ok ? '#ffffff' : '#ff5d5d';
    ctx.lineWidth = d.kind === 'rope' ? 3 : 9;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ok ? '#ffffff' : '#ff5d5d';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(len)} px`, (sx + ex) / 2, (sy + ey) / 2 - 12);
    ctx.restore();
  }

  // The grabbed point, ringed so the player sees what they hold.
  if (game.grabbed) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(game.grabbed.x, game.grabbed.y, (game.grabbed.r || 4) + 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}


