// Wreckwright — the build toolbar: every part the player can place, what it
// costs, and how a drag or a click turns into points and sticks in the world.
import { SNAP_RADIUS, ERASE_RADIUS, MIN_BEAM_LEN, MAX_BEAM_LEN } from './config.js';
import { addAnchor, addBall, addBalloon, addBomb, addPoint, addStick, addWheel, pointAt, removePoint, removeStick, stickAt } from './physics.js';

export const TOOLS = [
  { id: 'beam', name: 'Beam', hotkey: '1', cost: 'beam', place: 'drag', hint: 'Drag between two points to lay a wooden beam' },
  { id: 'rope', name: 'Rope', hotkey: '2', cost: 'rope', place: 'drag', hint: 'Drag to hang a rope — it pulls, never pushes' },
  { id: 'wheel', name: 'Wheel', hotkey: '3', cost: 'wheel', place: 'click', hint: 'Click to drop a rolling wheel' },
  { id: 'ball', name: 'Steel Ball', hotkey: '4', cost: 'ball', place: 'click', hint: 'Click to drop a heavy steel ball' },
  { id: 'balloon', name: 'Balloon', hotkey: '5', cost: 'balloon', place: 'click', hint: 'Click to release a lifting balloon' },
  { id: 'bomb', name: 'Bomb', hotkey: '6', cost: 'bomb', place: 'click', hint: 'Click to plant a bomb — it blows in a moment' },
  { id: 'anchor', name: 'Anchor', hotkey: '7', cost: 'anchor', place: 'click', hint: 'Click to pin a fixed anchor in the air' },
  { id: 'grab', name: 'Grab', hotkey: 'G', cost: null, place: 'drag', hint: 'Drag parts around while the world runs' },
  { id: 'erase', name: 'Eraser', hotkey: 'E', cost: null, place: 'click', hint: 'Click a beam or part to remove it' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) ?? TOOLS[0];
}

/** Find a joint to snap to, or null: existing points win over empty space. */
export function snapTarget(world, x, y) {
  return pointAt(world, x, y, SNAP_RADIUS);
}

/**
 * Start a beam/rope drag. Returns a drag object the input layer keeps while
 * the pointer is down; `finishBeamDrag` commits it on release.
 */
export function startBeamDrag(game, x, y, kind) {
  const start = snapTarget(game.world, x, y);
  return { kind, start, startPoint: start, startX: x, startY: y, x, y };
}

/** Move the drag preview to (x, y); returns the snapped end point, if any. */
export function moveBeamDrag(game, drag, x, y) {
  drag.x = x;
  drag.y = y;
  drag.endPoint = snapTarget(game.world, x, y);
  return drag.endPoint;
}

/**
 * Commit a beam/rope drag. Reuses snapped joints, creates free points in
 * empty space, and refuses spans that are too short, too long, or already
 * joined. Returns the new stick, or null with `reason` set.
 */
export function finishBeamDrag(game, drag) {
  const end = drag.endPoint ?? null;
  const start = drag.startPoint ?? null;
  const sx = start ? start.x : drag.startX ?? drag.x0;
  const sy = start ? start.y : drag.startY ?? drag.y0;
  const ex = end ? end.x : drag.x;
  const ey = end ? end.y : drag.y;
  const len = Math.hypot(ex - sx, ey - sy);
  if (len < MIN_BEAM_LEN) return { stick: null, reason: 'too short' };
  if (len > MAX_BEAM_LEN) return { stick: null, reason: 'too long' };
  if (start && end && start === end) return { stick: null, reason: 'same joint' };
  if (!canAfford(game, drag.kind)) return { stick: null, reason: 'no parts left' };
  const a = start ?? addPoint(game.world, sx, sy);
  const b = end ?? addPoint(game.world, ex, ey);
  for (const s of game.world.sticks) {
    if (!s.broken && ((s.a === a && s.b === b) || (s.a === b && s.b === a))) {
      return { stick: null, reason: 'already joined' };
    }
  }
  spend(game, drag.kind);
  return { stick: addStick(game.world, a, b, drag.kind), reason: null };
}

/** Place a click part (wheel, ball, balloon, bomb, anchor). Returns the point or null. */
export function placeClickPart(game, toolId, x, y) {
  if (!canAfford(game, toolId)) return null;
  let point = null;
  if (toolId === 'wheel') point = addWheel(game.world, x, y);
  else if (toolId === 'ball') point = addBall(game.world, x, y);
  else if (toolId === 'balloon') point = addBalloon(game.world, x, y);
  else if (toolId === 'bomb') point = addBomb(game.world, x, y);
  else if (toolId === 'anchor') point = addAnchor(game.world, x, y);
  if (point) spend(game, toolId);
  return point;
}

/** Erase whatever the pointer hits: a stick first, else a point (never a level fixture). */
export function eraseAt(game, x, y) {
  const stick = stickAt(game.world, x, y, ERASE_RADIUS);
  if (stick && !stick.levelOwned) {
    removeStick(game.world, stick);
    return { erased: 'stick' };
  }
  const point = pointAt(game.world, x, y, ERASE_RADIUS);
  if (point && !point.levelOwned) {
    removePoint(game.world, point);
    return { erased: 'point' };
  }
  return { erased: null };
}

// ---- budgets ----

export function canAfford(game, costKey) {
  if (!costKey) return true;
  return (game.budget[costKey] ?? 0) > 0;
}

export function spend(game, costKey) {
  if (!costKey) return;
  game.budget[costKey] = Math.max(0, (game.budget[costKey] ?? 0) - 1);
}

export function partsLeft(game) {
  return Object.values(game.budget).reduce((sum, n) => sum + n, 0);
}

