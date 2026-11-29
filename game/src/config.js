// Wreckwright — shared constants. One place for every number the sim, the
// renderer and the levels agree on, so a tweak here retunes the whole game.
export const WORLD_W = 1280;
export const WORLD_H = 720;
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const SUBSTEPS = 2;
export const SOLVE_PASSES = 20;
export const MAX_POINT_SPEED = 1400;
export const DAMPING = 0.999;
export const AIR_DRAG = 0.998;

// Beam and rope break when their stretch passes these strains.
export const BEAM_BREAK_STRAIN = 0.30;
export const ROPE_BREAK_STRAIN = 0.38;
export const BOMB_BREAK_RADIUS = 130;
// A balloon rises at a steady speed no matter what it carries (a kinematic
// balloon): it drags its load up with it instead of accelerating away from
// it, so a balloon can actually lift a crate. It bobs at the ceiling.
export const BALLOON_RISE = 120;
export const BALLOON_CEILING_Y = 24;
// A beam is a capsule this wide on each side of its centre line; a round
// part rests on it and loads it (see physics.js collidePointWithStick).
export const STICK_HALF_WIDTH = 5;
// Bending failure: a chord joint whose sagitta (its distance off the line
// through its two far neighbours) passes this many pixels, held for
// BEND_SUSTAIN_STEPS substeps in a row, snaps its more strained beam.
export const BEND_BREAK_PX = 7;
export const BEND_SUSTAIN_STEPS = 24;

// Ground and goal lines.
export const FLOOR_Y = 648;
export const GOAL_LINE_Y = 300;

// Brush and snapping.
export const SNAP_RADIUS = 16;
export const ERASE_RADIUS = 18;
export const MIN_BEAM_LEN = 24;
export const MAX_BEAM_LEN = 260;

// Challenge part budgets.
export const BUDGETS = {
  gap: { beam: 12, rope: 4, wheel: 0, ball: 1, balloon: 0, bomb: 0, anchor: 4 },
  tower: { beam: 0, rope: 0, wheel: 0, ball: 3, balloon: 0, bomb: 1, anchor: 0 },
  lift: { beam: 2, rope: 6, wheel: 0, ball: 0, balloon: 4, bomb: 0, anchor: 2 },
  sandbox: { beam: 40, rope: 20, wheel: 6, ball: 6, balloon: 8, bomb: 3, anchor: 10 },
};

// Points for a win, by parts left over (stars are a display of the same idea).
export const STAR_PARTS = [0.5, 0.25, 0];
