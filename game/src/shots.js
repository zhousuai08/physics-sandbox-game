// Wreckwright — the screenshot scenes behind ?shot=cover|flight|tower|build.
// Each one builds a real structure with the game's own tools, runs the real
// physics forward a fixed number of steps from a fixed seed, and leaves the
// frame exactly as a short game really looks — so the screenshots are honest
// renders of the game's own code, and the same seed always gives the same
// frame.
import { STEP, FLOOR_Y } from './config.js';
import { addBall, addBalloon, addBomb, addPoint, addStick, addWheel, removePoint, stepWorld } from './physics.js';
import { buildCrate, buildTruss } from './levels.js';
import { burstDust, burstSplinters } from './particles.js';

function runSteps(game, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = stepWorld(game.world, STEP);
    for (const e of events) {
      if (e.type === 'break') burstSplinters(game.particles, e.x, e.y, 5);
      else if (e.type === 'thud' && e.power > 0.4) burstDust(game.particles, e.x, e.y, 6);
      else if (e.type === 'explode') burstDust(game.particles, e.x, e.y, 14);
    }
  }
  game.world.trauma = 0;
}

/** A deck-truss bridge across the gap, hung from the level's two lip anchors
 * so its ends cannot rise into the ball's path. The deck sits just below
 * floor level (its top surface is flush with the ground), and the whole
 * truss hangs BELOW the deck — nothing crosses the ball's path, so it rolls
 * straight across. The middle span has no diagonals, so it sags visibly
 * under the ball instead of holding stiff. */
export function buildGapBridge(game) {
  const world = game.world;
  const { anchorL, anchorR } = game.levelState;
  const deckY = FLOOR_Y + 12;
  const deck = [anchorL];
  for (let i = 1; i < 8; i += 1) {
    const x = anchorL.x + ((anchorR.x - anchorL.x) * i) / 8;
    deck.push(addPoint(world, x, deckY));
  }
  deck.push(anchorR);
  for (let i = 0; i < 8; i += 1) addStick(world, deck[i], deck[i + 1], 'beam');
  const bottom = [];
  for (let i = 0; i <= 4; i += 1) {
    const x = anchorL.x + ((anchorR.x - anchorL.x) * i) / 4;
    bottom.push(addPoint(world, x, deckY + 50));
  }
  for (let i = 0; i < 4; i += 1) addStick(world, bottom[i], bottom[i + 1], 'beam');
  for (let i = 0; i <= 4; i += 1) {
    addStick(world, deck[i * 2], bottom[i], 'beam');
    // Diagonals only in the end bays: the middle span is a plain beam deck
    // that sags visibly under the ball (with light joints and 20 solve
    // passes it holds its shape under its own weight and only bends
    // under load).
    if (i === 0 || i === 3) {
      addStick(world, deck[i * 2 + 1], bottom[i], 'beam');
      addStick(world, deck[i * 2 + 1], bottom[i + 1], 'beam');
    }
  }
  return deck;
}

/** A balloon-lifted cart: two wheels, a beam chassis, four balloons. */
function buildBalloonCart(game, cx, cy) {
  const world = game.world;
  const w1 = addWheel(world, cx - 46, cy + 26, 22);
  const w2 = addWheel(world, cx + 46, cy + 26, 22);
  const c1 = addPoint(world, cx - 46, cy - 6);
  const c2 = addPoint(world, cx + 46, cy - 6);
  addStick(world, w1, c1, 'beam');
  addStick(world, w2, c2, 'beam');
  addStick(world, c1, c2, 'beam');
  addStick(world, w1, c2, 'beam');
  addStick(world, w2, c1, 'beam');
  const balloons = [];
  for (const bx of [cx - 52, cx - 18, cx + 18, cx + 52]) {
    const b = addBalloon(world, bx, cy - 78, 24);
    balloons.push(b);
    addStick(world, b, bx < cx ? c1 : c2, 'rope');
  }
  return { wheels: [w1, w2], chassis: [c1, c2], balloons };
}

const SCENES = {
  // The cover: a truss bridge sagging under the steel ball, mid-crossing.
  cover(game) {
    removeLevelBall(game);
    buildGapBridge(game);
    const ball = addBall(game.world, 540, 560, 20);
    ball.px = 539; // slow roll right, ~60 px/s, so it is mid-bridge at shot time
    runSteps(game, 1.0);
    return ball;
  },
  // A balloon cart mid-flight over the gap, a wheeled cart rolling below.
  flight(game) {
    removeLevelBall(game);
    buildGapBridge(game);
    buildBalloonCart(game, 640, 420);
    const w1 = addWheel(game.world, 300, 600, 24);
    const w2 = addWheel(game.world, 356, 600, 24);
    const c1 = addPoint(game.world, 300, 560);
    const c2 = addPoint(game.world, 356, 560);
    addStick(game.world, w1, c1, 'beam');
    addStick(game.world, w2, c2, 'beam');
    addStick(game.world, c1, c2, 'beam');
    addStick(game.world, w1, c2, 'beam');
    addStick(game.world, w2, c1, 'beam');
    w1.px = 270; w2.px = 326;
    runSteps(game, 0.7); // any longer and the balloon cart rises out of frame
  },
  // A bomb wedged in the tower's base: it leans the tower, then blows it
  // apart at 1.6 s — at shot time (2.0 s) the tower is mid-collapse, still
  // recognisable as a tower. A ball cannot topple a triangulated truss
  // (verified: even 720 px/s leaves it standing); the bomb is the tool the
  // level itself gives the player.
  tower(game) {
    addBomb(game.world, 832, 620);
    runSteps(game, 2.0);
  },
  // The busy sandbox: a truss tower, a cart, a crate on balloons, a bomb.
  build(game) {
    buildTruss(game.world, 180, FLOOR_Y, 2, 3, 54, 58, false);
    buildCrate(game.world, 980, FLOOR_Y - 34, 34, false);
    buildBalloonCart(game, 640, 480);
    addBomb(game.world, 1120, 560);
    runSteps(game, 1.4);
  },
};

/** The level's own ball would double the staged one in the frame, so the
 * cover and flight scenes drop it first. */
function removeLevelBall(game) {
  const ball = game.world.points.find((p) => p.kind === 'ball');
  if (ball) removePoint(game.world, ball);
}

/**
 * Stage a screenshot scene into `game` (which must already hold a fresh
 * level of the scene's kind). Throws on an unknown name.
 */
export function stageShot(name, game) {
  const scene = SCENES[name];
  if (!scene) throw new Error(`unknown shot: ${name}`);
  game.mode = 'playing';
  game.won = false;
  scene(game);
  game.world.trauma = 0;
}

export const SHOT_NAMES = Object.keys(SCENES);

