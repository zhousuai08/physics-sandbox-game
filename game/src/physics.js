// Wreckwright — the physics engine. Plain Verlet point masses: a point keeps
// its position now and its position last step, and the gap between them is its
// velocity. Sticks (beams and ropes) are distance constraints relaxed over
// several passes. No DOM here: this file runs in the browser and in Node, so
// the simulation can be unit-tested headlessly.
import { GRAVITY, STEP, SUBSTEPS, SOLVE_PASSES, MAX_POINT_SPEED, DAMPING, BEAM_BREAK_STRAIN, ROPE_BREAK_STRAIN, BOMB_BREAK_RADIUS, STICK_HALF_WIDTH, BEND_BREAK_PX, BEND_SUSTAIN_STEPS, BALLOON_RISE, BALLOON_CEILING_Y } from './config.js';

let nextPointId = 1;
let nextStickId = 1;

/** A fresh, empty world. `random` seeds only the cosmetic scatter the engine needs. */
export function createWorld(random) {
  return {
    random,
    points: [],
    sticks: [],
    segments: [],
    events: [],
    time: 0,
    trauma: 0,
  };
}

/** Add a static ground segment (a line the points collide with). */
export function addSegment(world, x1, y1, x2, y2) {
  const segment = { x1, y1, x2, y2 };
  world.segments.push(segment);
  return segment;
}

/**
 * Add a point. `opts`: pinned (never moves), r (collision radius, 0 for a
 * joint), kind ('joint' | 'ball' | 'wheel' | 'balloon' | 'bomb' | 'anchor'),
 * invMass (0 = pinned), fuse (bomb countdown, seconds).
 */
export function addPoint(world, x, y, opts = {}) {
  const point = {
    id: nextPointId,
    x, y, px: x, py: y,
    pinned: opts.pinned === true,
    r: opts.r ?? 0,
    kind: opts.kind ?? 'joint',
    // Joints are light (mass 0.5): a structure holds its shape under its own
    // weight, and a steel ball (mass ~2.2) still loads it visibly.
    invMass: opts.pinned === true ? 0 : (opts.invMass ?? ((opts.kind ?? 'joint') === 'joint' ? 2 : 1)),
    angle: 0,
    fuse: opts.fuse ?? 0,
    lastThud: -1,
  };
  world.points.push(point);
  return point;
}

/** A beam (rigid both ways) or a rope (pulls only, never pushes). */
export function addStick(world, a, b, kind = 'beam') {
  const stick = {
    id: nextStickId,
    a, b,
    rest: Math.hypot(b.x - a.x, b.y - a.y),
    kind,
    broken: false,
    strain: 0,
  };
  world.sticks.push(stick);
  return stick;
}

export function addBall(world, x, y, r = 20) {
  return addPoint(world, x, y, { kind: 'ball', r, invMass: 0.45 });
}

export function addWheel(world, x, y, r = 24) {
  return addPoint(world, x, y, { kind: 'wheel', r, invMass: 0.6 });
}

export function addBalloon(world, x, y) {
  // Heavy for its size (mass 50): a rope tied to a balloon pulls the load
  // up instead of the load dragging the balloon down.
  return addPoint(world, x, y, { kind: 'balloon', r: 26, invMass: 0.02 });
}

export function addBomb(world, x, y) {
  return addPoint(world, x, y, { kind: 'bomb', r: 12, invMass: 0.8, fuse: 1.6 });
}

export function addAnchor(world, x, y) {
  return addPoint(world, x, y, { kind: 'anchor', r: 6, pinned: true });
}

/** Remove a point and every stick attached to it. */
export function removePoint(world, point) {
  world.points = world.points.filter((p) => p !== point);
  world.sticks = world.sticks.filter((s) => s.a !== point && s.b !== point);
}

export function removeStick(world, stick) {
  world.sticks = world.sticks.filter((s) => s !== stick);
}

/** The nearest point within `radius` of (x, y), or null. */
export function pointAt(world, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const p of world.points) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

/** The nearest unbroken stick whose segment passes within `radius` of (x, y). */
export function stickAt(world, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const s of world.sticks) {
    if (s.broken) continue;
    const d = distanceToSegment(x, y, s.a.x, s.a.y, s.b.x, s.b.y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

// ---- integration ----

function integrate(world, dt) {
  const dtSq = dt * dt;
  for (const p of world.points) {
    if (p.pinned) continue;
    let ax = 0;
    let ay = GRAVITY;
    const vx = (p.x - p.px) * DAMPING;
    const vy = (p.y - p.py) * DAMPING;
    let nx = p.x + vx + ax * dtSq;
    let ny = p.y + vy + ay * dtSq;
    if (p.kind === 'balloon') {
      // A balloon rises at a steady speed whatever it carries, and bobs at
      // the ceiling: the rope below it carries the load, not the balloon.
      ny = p.y - BALLOON_RISE * dt;
      if (ny < BALLOON_CEILING_Y) ny = BALLOON_CEILING_Y;
    }
    p.px = p.x;
    p.py = p.y;
    p.x = nx;
    p.y = ny;
    // Clamp the speed so a hard hit can never fling a point across the world.
    const dx = p.x - p.px;
    const dy = p.y - p.py;
    const speed = Math.hypot(dx, dy) / dt;
    if (speed > MAX_POINT_SPEED) {
      const k = (MAX_POINT_SPEED * dt) / Math.hypot(dx, dy);
      p.x = p.px + dx * k;
      p.y = p.py + dy * k;
    }
    // A point that has almost stopped is put to sleep, so a standing tower
    // never accumulates jitter from the solver.
    if (Math.abs(p.x - p.px) < 0.02 && Math.abs(p.y - p.py) < 0.02) {
      p.px = p.x;
      p.py = p.y;
    }
  }
}

// ---- collision ----

function collidePointWithSegment(world, p, seg) {
  const radius = p.r > 0 ? p.r : 3;
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((p.x - seg.x1) * dx + (p.y - seg.y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = seg.x1 + t * dx;
  const cy = seg.y1 + t * dy;
  let nx = p.x - cx;
  let ny = p.y - cy;
  let dist = Math.hypot(nx, ny);
  if (dist >= radius) return;
  if (dist === 0) { nx = 0; ny = -1; dist = 1; }
  nx /= dist;
  ny /= dist;
  // One-sided ground: a point that arrived from above a horizontal segment
  // belongs above it. Gravity dips a joint resting exactly on the floor a
  // tenth of a pixel below the line each substep; without this the normal
  // points down and the floor shoves the joint into the dirt, through which
  // it then falls forever. A point that arrived from below (under a ledge)
  // keeps the two-sided push.
  const horizontal = Math.abs(seg.y1 - seg.y2) < 1;
  if (horizontal && t > 0 && t < 1 && p.py <= seg.y1 + 0.01 && ny > 0) {
    nx = 0;
    ny = -1;
  }
  const push = radius - dist;
  // Velocity is the pre-collision velocity: the push is a positional
  // correction, not motion. Counting it as velocity launches a joint resting
  // exactly on the floor upward on the first substep.
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  p.x += nx * push;
  p.y += ny * push;
  // Velocity along the normal: bounce a little for balls, stop for joints.
  const restitution = p.kind === 'ball' || p.kind === 'wheel' ? 0.3 : 0;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    const tx = -ny;
    const ty = nx;
    const vt = vx * tx + vy * ty;
    const friction = p.kind === 'wheel' ? 0.9995 : p.kind === 'ball' ? 0.999 : 0.94;
    const newVn = -vn * restitution;
    const newVt = vt * friction;
    const nvx = nx * newVn + tx * newVt;
    const nvy = ny * newVn + ty * newVt;
    p.px = p.x - nvx;
    p.py = p.y - nvy;
    if (-vn > 170 && world.time - p.lastThud > 0.25) {
      p.lastThud = world.time;
      world.events.push({ type: 'thud', x: p.x, y: p.y, power: Math.min(1, -vn / 700) });
    }
    if (p.kind === 'wheel') p.angle += newVt / Math.max(8, p.r);
  }
}

function collidePoints(world, structuralJoints) {
  const pts = world.points;
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[i];
    if (a.r <= 0) continue;
    for (let j = i + 1; j < pts.length; j += 1) {
      const b = pts[j];
      if (b.r <= 0) continue;
      // A round part rolls on a beam's surface (the capsule in
      // collidePointWithStick), not on the joint's little circle: a joint
      // that ends a beam is part of the structure, so the ball rolls over it
      // instead of clipping it and bouncing back. A free joint still
      // collides as a point.
      if (structuralJoints) {
        const aRound = a.kind === 'ball' || a.kind === 'wheel' || a.kind === 'balloon' || a.kind === 'bomb';
        const bRound = b.kind === 'ball' || b.kind === 'wheel' || b.kind === 'balloon' || b.kind === 'bomb';
        if ((aRound && b.kind === 'joint' && structuralJoints.has(b)) || (bRound && a.kind === 'joint' && structuralJoints.has(a))) continue;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const dSq = dx * dx + dy * dy;
      if (dSq >= min * min || dSq === 0) continue;
      const d = Math.sqrt(dSq);
      const overlap = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      const totalInv = a.invMass + b.invMass;
      if (totalInv === 0) continue;
      const aShare = (a.invMass / totalInv) * overlap;
      const bShare = (b.invMass / totalInv) * overlap;
      a.x -= nx * aShare;
      a.y -= ny * aShare;
      b.x += nx * bShare;
      b.y += ny * bShare;
    }
  }
}

// A beam is a capsule: a segment with a half-width of STICK_HALF_WIDTH. A
// round part (ball, wheel, balloon, bomb) resting on one pushes the beam's
// ends down as hard as the beam pushes it up, so a ball's weight really
// loads the bridge it rolls across — that is what the bend check reads.
function collidePointWithStick(world, p) {
  for (const s of world.sticks) {
    if (s.broken || s.kind !== 'beam') continue;
    const dx = s.b.x - s.a.x;
    const dy = s.b.y - s.a.y;
    const lenSq = dx * dx + dy * dy;
    let t = lenSq === 0 ? 0 : ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = s.a.x + t * dx;
    const cy = s.a.y + t * dy;
    let nx = p.x - cx;
    let ny = p.y - cy;
    let dist = Math.hypot(nx, ny);
    const min = p.r + STICK_HALF_WIDTH;
    if (dist >= min) continue;
    if (dist === 0) { nx = 0; ny = -1; dist = 1; }
    nx /= dist;
    ny /= dist;
    const push = min - dist;
    const totalInv = p.invMass + s.a.invMass + s.b.invMass;
    if (totalInv === 0) continue;
    const pShare = (p.invMass / totalInv) * push;
    const aShare = (s.a.invMass / totalInv) * push * 0.5;
    const bShare = (s.b.invMass / totalInv) * push * 0.5;
    // Velocity is the pre-collision velocity (same reason as in
    // collidePointWithSegment: the push is a correction, not motion).
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    p.x += nx * pShare;
    p.y += ny * pShare;
    s.a.x -= nx * aShare;
    s.a.y -= ny * aShare;
    s.b.x -= nx * bShare;
    s.b.y -= ny * bShare;
    // Rest the part on the beam: kill most of the velocity into it, keep
    // the slide along it (with a little friction).
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      const tx = -ny;
      const ty = nx;
      const vt = vx * tx + vy * ty;
      const newVn = -vn * 0.2;
      const friction = p.kind === 'wheel' ? 0.9995 : p.kind === 'ball' ? 0.999 : 0.97;
      p.px = p.x - (nx * newVn + tx * vt * friction);
      p.py = p.y - (ny * newVn + ty * vt * friction);
      if (p.kind === 'wheel') p.angle += (vt * friction) / Math.max(8, p.r);
      if (-vn > 170 && world.time - p.lastThud > 0.25) {
        p.lastThud = world.time;
        world.events.push({ type: 'thud', x: p.x, y: p.y, power: Math.min(1, -vn / 700) });
      }
    }
  }
}

// ---- constraints ----

function solveSticks(world) {
  for (const s of world.sticks) {
    if (s.broken) continue;
    const a = s.a;
    const b = s.b;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) continue;
    const diff = dist - s.rest;
    // A rope only pulls: it never pushes its ends apart.
    if (s.kind === 'rope' && diff < 0) continue;
    const totalInv = a.invMass + b.invMass;
    if (totalInv === 0) continue;
    const k = diff / dist / totalInv;
    const ax = dx * k * a.invMass;
    const ay = dy * k * a.invMass;
    const bx = dx * k * b.invMass;
    const by = dy * k * b.invMass;
    a.x += ax;
    a.y += ay;
    b.x -= bx;
    b.y -= by;
  }
}

/** Measure strain after solving; snap anything stretched past its limit. */
function breakStrained(world) {
  for (const s of world.sticks) {
    if (s.broken) continue;
    const dist = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    const strain = s.rest === 0 ? 0 : Math.abs(dist - s.rest) / s.rest;
    s.strain = strain;
    const limit = s.kind === 'rope' ? ROPE_BREAK_STRAIN : BEAM_BREAK_STRAIN;
    s.load = Math.max(s.bendLoad || 0, strain / limit);
    if (strain > limit) {
      s.broken = true;
      world.events.push({
        type: 'break',
        x: (s.a.x + s.b.x) / 2,
        y: (s.a.y + s.b.y) / 2,
        kind: s.kind,
      });
      world.trauma = Math.min(1, world.trauma + 0.35);
    }
  }
  world.sticks = world.sticks.filter((s) => !s.broken);
}

/**
 * Beams fail by bending, not by stretching: a short beam under a ball barely
 * stretches at all, but the joint at its middle sags visibly. At every joint
 * whose beams run most nearly straight (a chord, not a corner), measure how
 * far the joint sits off the line through its two far neighbours — the
 * sagitta. Past BEND_BREAK_PX for BEND_SUSTAIN_STEPS substeps in a row, the
 * more strained of the two beams snaps. A corner joint (beams at 90°) is
 * never checked: its rest shape is already bent.
 */
function breakBent(world) {
  const STRAIGHT = 2.62; // 150°, in radians
  for (const p of world.points) {
    const beams = world.sticks.filter((s) => !s.broken && s.kind === 'beam' && (s.a === p || s.b === p));
    if (beams.length < 2) continue;
    let best = null;
    let bestAngle = STRAIGHT;
    for (let i = 0; i < beams.length; i += 1) {
      for (let j = i + 1; j < beams.length; j += 1) {
        const a = beams[i].a === p ? beams[i].b : beams[i].a;
        const b = beams[j].a === p ? beams[j].b : beams[j].a;
        const vax = a.x - p.x;
        const vay = a.y - p.y;
        const vbx = b.x - p.x;
        const vby = b.y - p.y;
        const la = Math.hypot(vax, vay);
        const lb = Math.hypot(vbx, vby);
        if (la === 0 || lb === 0) continue;
        const cos = Math.max(-1, Math.min(1, (vax * vbx + vay * vby) / (la * lb)));
        const angle = Math.acos(cos);
        if (angle > bestAngle) { bestAngle = angle; best = { a, b, s1: beams[i], s2: beams[j] }; }
      }
    }
    if (!best) continue;
    // The sagitta: the joint's distance from the line through its neighbours.
    const dx = best.b.x - best.a.x;
    const dy = best.b.y - best.a.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) continue;
    const sagitta = Math.abs((p.x - best.a.x) * dy - (p.y - best.a.y) * dx) / len;
    const load = sagitta / BEND_BREAK_PX;
    for (const s of [best.s1, best.s2]) {
      s.bendLoad = Math.max(s.bendLoad || 0, load);
      s.load = Math.max(s.load || 0, load);
      if (load > 1) s.bendSteps = (s.bendSteps || 0) + 1;
      else s.bendSteps = 0;
    }
    if ((best.s1.bendSteps || 0) > BEND_SUSTAIN_STEPS || (best.s2.bendSteps || 0) > BEND_SUSTAIN_STEPS) {
      const victim = (best.s1.strain || 0) >= (best.s2.strain || 0) ? best.s1 : best.s2;
      victim.broken = true;
      world.events.push({
        type: 'break',
        x: (victim.a.x + victim.b.x) / 2,
        y: (victim.a.y + victim.b.y) / 2,
        kind: victim.kind,
      });
      world.trauma = Math.min(1, world.trauma + 0.4);
      world.sticks = world.sticks.filter((s) => !s.broken);
      return;
    }
  }
  // The bend load is a live reading: fade it each step so the tint follows
  // the load instead of remembering the worst moment.
  for (const s of world.sticks) s.bendLoad = (s.bendLoad || 0) * 0.9;
}

function explode(world, bomb) {
  const radius = BOMB_BREAK_RADIUS;
  world.events.push({ type: 'explode', x: bomb.x, y: bomb.y, radius });
  world.trauma = 1;
  const dt = STEP / SUBSTEPS;
  for (const p of world.points) {
    if (p === bomb || p.pinned) continue;
    const dx = p.x - bomb.x;
    const dy = p.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d > radius + p.r || d === 0) continue;
    const power = (1 - d / (radius + p.r)) * 950;
    const nx = dx / d;
    const ny = dy / d;
    p.px -= nx * power * dt;
    p.py -= ny * power * dt;
  }
  for (const s of world.sticks) {
    if (s.broken) continue;
    const mx = (s.a.x + s.b.x) / 2;
    const my = (s.a.y + s.b.y) / 2;
    if (Math.hypot(mx - bomb.x, my - bomb.y) < radius) {
      s.broken = true;
      world.events.push({ type: 'break', x: mx, y: my, kind: s.kind });
    }
  }
  world.sticks = world.sticks.filter((s) => !s.broken);
  removePoint(world, bomb);
}

function tickBombs(world, dt) {
  for (const p of [...world.points]) {
    if (p.kind !== 'bomb') continue;
    p.fuse -= dt;
    if (p.fuse <= 0) explode(world, p);
  }
}

// ---- stepping ----

/** Advance the world one fixed step (STEP seconds) and return its events. */
export function stepWorld(world, dt = STEP) {
  world.events = [];
  const subDt = dt / SUBSTEPS;
  for (let sub = 0; sub < SUBSTEPS; sub += 1) {
    integrate(world, subDt);
    for (const p of world.points) {
      for (const seg of world.segments) collidePointWithSegment(world, p, seg);
    }
    const structuralJoints = new Set();
    for (const s of world.sticks) {
      if (!s.broken && s.kind === 'beam') { structuralJoints.add(s.a); structuralJoints.add(s.b); }
    }
    collidePoints(world, structuralJoints);
    for (const p of world.points) {
      if (p.r > 0 && (p.kind === 'ball' || p.kind === 'wheel' || p.kind === 'balloon' || p.kind === 'bomb')) {
        collidePointWithStick(world, p);
      }
    }
    for (let pass = 0; pass < SOLVE_PASSES; pass += 1) solveSticks(world);
    breakStrained(world);
    breakBent(world);
    tickBombs(world, subDt);
  }
  world.time += dt;
  world.trauma = Math.max(0, world.trauma - dt * 1.6);
  return world.events;
}

/** Remove every point, stick and event (segments stay: the level owns them). */
export function clearDynamic(world) {
  world.points = [];
  world.sticks = [];
  world.events = [];
  world.trauma = 0;
}

