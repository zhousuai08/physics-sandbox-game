// Wreckwright — the four places to play: a free sandbox and three challenges
// with a goal, a parts budget and a win check. Each setup builds its terrain
// and fixtures into the world and returns the level's live state.
import { FLOOR_Y, GOAL_LINE_Y, BUDGETS } from './config.js';
import { addAnchor, addBall, addPoint, addSegment, addStick } from './physics.js';

/** A truss tower of `rows` levels, `cols` bays wide. Returns its top point. */
export function buildTruss(world, x, yBase, cols, rows, bayW, bayH, levelOwned = false) {
  const grid = [];
  for (let r = 0; r <= rows; r += 1) {
    grid[r] = [];
    for (let c = 0; c <= cols; c += 1) {
      const p = addPoint(world, x + c * bayW, yBase - r * bayH);
      p.levelOwned = levelOwned;
      grid[r][c] = p;
    }
  }
  const mark = (s) => { s.levelOwned = levelOwned; return s; };
  for (let r = 0; r <= rows; r += 1) {
    for (let c = 0; c < cols; c += 1) mark(addStick(world, grid[r][c], grid[r][c + 1], 'beam'));
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c <= cols; c += 1) mark(addStick(world, grid[r][c], grid[r + 1][c], 'beam'));
  }
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      mark(addStick(world, grid[r][c], grid[r + 1][c + 1], 'beam'));
      mark(addStick(world, grid[r][c + 1], grid[r + 1][c], 'beam'));
    }
  }
  return grid[rows][Math.floor(cols / 2)];
}

/** A square crate of four points and five sticks. Returns its corner points. */
export function buildCrate(world, cx, cy, half, levelOwned = false) {
  const tl = addPoint(world, cx - half, cy - half);
  const tr = addPoint(world, cx + half, cy - half);
  const br = addPoint(world, cx + half, cy + half);
  const bl = addPoint(world, cx - half, cy + half);
  const corners = [tl, tr, br, bl];
  for (const p of corners) p.levelOwned = levelOwned;
  const mark = (s) => { s.levelOwned = levelOwned; return s; };
  mark(addStick(world, tl, tr, 'beam'));
  mark(addStick(world, tr, br, 'beam'));
  mark(addStick(world, br, bl, 'beam'));
  mark(addStick(world, bl, tl, 'beam'));
  mark(addStick(world, tl, br, 'beam'));
  return corners;
}

/** The centre height of a crate built by buildCrate (mean of its corners). */
export function crateCentreY(corners) {
  return corners.reduce((sum, p) => sum + p.y, 0) / corners.length;
}

function floorSegments(world, gaps = []) {
  let x = 0;
  const spans = [];
  for (const [gx1, gx2] of gaps) {
    if (gx1 > x) spans.push([x, gx1]);
    x = Math.max(x, gx2);
  }
  if (x < 1280) spans.push([x, 1280]);
  for (const [ax, bx] of spans) addSegment(world, ax, FLOOR_Y, bx, FLOOR_Y);
  return spans;
}

// ---- the four levels ----

function setupSandbox(world) {
  floorSegments(world);
  addSegment(world, 60, 540, 280, 540);
  addSegment(world, 60, 540, 60, FLOOR_Y);
  addSegment(world, 1150, 420, 1150, FLOOR_Y);
  addSegment(world, 1150, 420, 1220, 420);
  const ball = addBall(world, 200, 560, 22);
  ball.levelOwned = false;
  return {
    winCheck: () => false,
    hint: 'Free play — build anything, then press Space and watch it fall apart.',
  };
}

function setupGap(world) {
  floorSegments(world, [[520, 760]]);
  const flag = addPoint(world, 950, FLOOR_Y);
  flag.kind = 'flag';
  flag.pinned = true;
  flag.invMass = 0;
  const ball = addBall(world, 200, 580, 20);
  ball.levelOwned = true;
  ball.px = ball.x - 6; // rolls right at ~360 px/s once play starts
  // Two anchors bolted to the chasm's lips, just below floor level so the
  // ball rolls over them: the bridge hangs from these, so its ends cannot
  // rise into the ball's path.
  const anchorL = addAnchor(world, 520, FLOOR_Y + 12);
  anchorL.levelOwned = true;
  const anchorR = addAnchor(world, 760, FLOOR_Y + 12);
  anchorR.levelOwned = true;
  return {
    flag,
    ball,
    anchorL,
    anchorR,
    winCheck: () => ball.x > 880 && ball.y > FLOOR_Y - 40,
    hint: 'Bridge the gap so the steel ball rolls to the flag. Anchor the deck to the two bolts at the gap’s lips. Budget: 12 beams, 4 ropes, 4 anchors.',
  };
}

function setupTower(world) {
  floorSegments(world);
  const top = buildTruss(world, 780, FLOOR_Y, 2, 3, 52, 56, true);
  const flag = addPoint(world, top.x, top.y - 34);
  flag.kind = 'flag';
  flag.levelOwned = true;
  addStick(world, top, flag, 'beam').levelOwned = true;
  const anchorL = addAnchor(world, 120, 300);
  anchorL.levelOwned = true;
  const anchorR = addAnchor(world, 420, 240);
  anchorR.levelOwned = true;
  return {
    flag,
    winCheck: () => flag.y > FLOOR_Y - 90,
    hint: 'Topple the tower and bring its flag down. You have 3 steel balls and 1 bomb.',
  };
}

function setupLift(world) {
  floorSegments(world);
  const crate = buildCrate(world, 640, FLOOR_Y - 34, 34, true);
  const anchorL = addAnchor(world, 420, 180);
  anchorL.levelOwned = true;
  const anchorR = addAnchor(world, 860, 180);
  anchorR.levelOwned = true;
  return {
    crate,
    goalLineY: GOAL_LINE_Y,
    winCheck: () => crateCentreY(crate) < GOAL_LINE_Y,
    hint: 'Lift the crate above the dashed line with balloons. Budget: 4 balloons, 6 ropes.',
  };
}

export const LEVELS = [
  { id: 'sandbox', name: 'Sandbox', tagline: 'Free play', budgetKey: 'sandbox', setup: setupSandbox },
  { id: 'gap', name: 'Span the Gap', tagline: 'Bridge the chasm', budgetKey: 'gap', setup: setupGap },
  { id: 'tower', name: 'Topple the Tower', tagline: 'Bring the flag down', budgetKey: 'tower', setup: setupTower },
  { id: 'lift', name: 'Sky Lift', tagline: 'Raise the crate', budgetKey: 'lift', setup: setupLift },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

/** Stars for a win: 3 when half the budget is still unspent, 2 at a quarter, else 1. */
export function starsForWin(budgetKey, partsLeftCount) {
  const total = Object.values(BUDGETS[budgetKey]).reduce((s, n) => s + n, 0);
  if (total === 0) return 1;
  const fraction = partsLeftCount / total;
  if (fraction >= 0.5) return 3;
  if (fraction >= 0.25) return 2;
  return 1;
}

