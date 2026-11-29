// Wreckwright — the game itself. Builds the toolbar and overlays, owns the
// game object, runs the loop, and turns physics events into dust, sound and
// screen shake. The world is 1280×720; the canvas letterboxes it.
import { WORLD_W, WORLD_H, STEP, BUDGETS } from './config.js';
import { createWorld, stepWorld, removePoint } from './physics.js';
import { createRandom } from './random.js';
import { LEVELS, levelById, starsForWin } from './levels.js';
import { TOOLS, partsLeft } from './parts.js';
import { createParticles, stepParticles, burstConfetti, burstDust, burstExplosion, burstSplinters, burstSparks } from './particles.js';
import { createAudio, soundBoom, soundClick, soundPop, soundSnap, soundThud, soundWin, unlockAudio } from './audio.js';
import { createRenderer, drawFrame } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';

export function createGame(seed = 20261129) {
  const random = createRandom(seed);
  return {
    seed,
    random,
    world: createWorld(random),
    particles: createParticles(random),
    audio: createAudio(),
    level: LEVELS[0],
    levelState: null,
    budget: { ...BUDGETS.sandbox },
    mode: 'build',
    tool: 'beam',
    drag: null,
    grabbed: null,
    grabLast: null,
    won: false,
    stars: 0,
    time: 0,
    totalParts: 0,
    camera: null, // screenshot mode only: { cx, cy, zoom } into the action
  };
}

/** Load a level fresh: new world, new budget, build mode, no win yet. */
export function loadLevel(game, levelId) {
  game.level = levelById(levelId);
  game.world = createWorld(game.random);
  game.particles = createParticles(game.random);
  game.budget = { ...BUDGETS[game.level.budgetKey] };
  game.totalParts = Object.values(game.budget).reduce((s, n) => s + n, 0);
  game.levelState = game.level.setup(game.world);
  game.mode = 'build';
  game.drag = null;
  game.grabbed = null;
  game.won = false;
  game.stars = 0;
  game.time = 0;
  return game;
}

/** Turn physics events into dust, sparks, sound and shake. */
export function applyEvents(game, events) {
  for (const e of events) {
    if (e.type === 'break') {
      if (e.kind === 'balloon') {
        burstSparks(game.particles, e.x, e.y, 6);
        soundPop(game.audio);
      } else if (e.kind === 'rope') {
        burstDust(game.particles, e.x, e.y, 5);
        soundSnap(game.audio);
      } else {
        burstSplinters(game.particles, e.x, e.y, 8);
        soundSnap(game.audio);
      }
    } else if (e.type === 'thud') {
      if (e.power > 0.35) burstDust(game.particles, e.x, e.y, Math.round(e.power * 8));
      if (e.power > 0.25) soundThud(game.audio, e.power);
    } else if (e.type === 'explode') {
      burstExplosion(game.particles, e.x, e.y);
      soundBoom(game.audio);
    }
  }
}

// ---- the page ----

const $ = (id) => document.getElementById(id);
const SHOT_LEVEL = { cover: 'gap', flight: 'gap', tower: 'tower', build: 'sandbox' };
// The screenshot camera per shot: zoom into the action so the frame is the
// bridge / the cart / the collapse, not mostly empty sky. The toolbar (DOM)
// stays visible above the canvas whatever the camera does.
const SHOT_CAMERA = {
  cover: { cx: 700, cy: 540, zoom: 2.0 }, // the sagging bridge, ball, flag
  flight: { cx: 570, cy: 460, zoom: 1.4 }, // balloon cart above, wheeled cart below
  tower: { cx: 780, cy: 520, zoom: 1.8 }, // the tower mid-collapse (pieces fly left)
  build: null, // the whole sandbox
};

function buildToolbar(game, ui) {
  const levelsEl = $('level-tabs');
  for (const level of LEVELS) {
    const btn = document.createElement('button');
    btn.className = 'level-tab';
    btn.textContent = level.name;
    btn.title = level.tagline;
    btn.addEventListener('click', () => {
      loadLevel(game, level.id);
      ui.refresh();
      soundClick(game.audio);
    });
    levelsEl.appendChild(btn);
  }
  const toolsEl = $('tool-buttons');
  for (const tool of TOOLS) {
    const btn = document.createElement('button');
    btn.className = 'tool-btn';
    btn.dataset.tool = tool.id;
    btn.innerHTML = `<span class="tool-name">${tool.name}</span><span class="tool-key">${tool.hotkey}</span><span class="tool-count"></span>`;
    btn.title = tool.hint;
    btn.addEventListener('click', () => {
      game.tool = tool.id;
      ui.refresh();
      soundClick(game.audio);
    });
    toolsEl.appendChild(btn);
  }
  $('play-btn').addEventListener('click', () => ui.togglePlay());
  $('reset-btn').addEventListener('click', () => {
    loadLevel(game, game.level.id);
    ui.refresh();
    soundClick(game.audio);
  });
  $('clear-btn').addEventListener('click', () => {
    clearBuilt(game);
    ui.refresh();
    soundClick(game.audio);
  });
  $('sound-btn').addEventListener('click', () => ui.toggleMute());
}

function clearBuilt(game) {
  const world = game.world;
  world.points = world.points.filter((p) => p.levelOwned || p.kind === 'flag');
  world.sticks = world.sticks.filter((s) => s.levelOwned);
  game.budget = { ...BUDGETS[game.level.budgetKey] };
  game.drag = null;
  game.grabbed = null;
}

function createUI(game, renderer) {
  let toastTimer = null;
  let lastHud = '';
  const ui = {
    shotMode: false,
    togglePlay() {
      game.mode = game.mode === 'playing' ? 'build' : 'playing';
      game.drag = null;
      game.grabbed = null;
      soundClick(game.audio);
      ui.refresh();
    },
    toggleMute() {
      game.audio.muted = !game.audio.muted;
      ui.refresh();
    },
    toast(message) {
      const el = $('toast');
      el.textContent = message;
      el.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
    },
    refresh() {
      document.querySelectorAll('.level-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.textContent === game.level.name);
      });
      document.querySelectorAll('.tool-btn').forEach((btn) => {
        const tool = TOOLS.find((t) => t.id === btn.dataset.tool);
        btn.classList.toggle('active', game.tool === tool.id);
        const countEl = btn.querySelector('.tool-count');
        const left = tool.costKey ? game.budget[tool.costKey] : null;
        countEl.textContent = left === null ? '' : `×${left}`;
        btn.classList.toggle('empty', left !== null && left <= 0);
      });
      $('play-btn').textContent = game.mode === 'playing' ? '❚❚ Pause' : '▶ Play';
      $('sound-btn').textContent = game.audio.muted ? '♪ Muted' : '♪ Sound';
      $('status').textContent = game.levelState ? game.levelState.hint : '';
      $('level-name').textContent = game.level.name;
    },
    updateHud() {
      const left = partsLeft(game);
      const hud = `${game.level.name} · ${game.mode === 'playing' ? 'Playing' : 'Building'} · ${left} parts left`;
      if (hud !== lastHud) {
        lastHud = hud;
        $('hud-line').textContent = hud;
      }
    },
    onWin() {
      game.won = true;
      game.stars = starsForWin(game.level.budgetKey, partsLeft(game));
      game.mode = 'build'; // freeze the world behind the overlay
      // In screenshot mode the frame is the collapse itself, not confetti.
      if (ui.shotMode) return;
      const cx = game.levelState && game.levelState.flag ? game.levelState.flag.x : WORLD_W / 2;
      const cy = game.levelState && game.levelState.flag ? game.levelState.flag.y - 60 : 300;
      burstConfetti(game.particles, cx, cy, 60);
      soundWin(game.audio);
      $('win-stars').textContent = '★'.repeat(game.stars) + '☆'.repeat(3 - game.stars);
      $('win-title').textContent = `${game.level.name} — complete!`;
      $('win-overlay').hidden = false;
    },
  };
  $('win-next').addEventListener('click', () => {
    const idx = LEVELS.findIndex((l) => l.id === game.level.id);
    loadLevel(game, LEVELS[(idx + 1) % LEVELS.length].id);
    $('win-overlay').hidden = true;
    ui.refresh();
  });
  $('win-keep').addEventListener('click', () => {
    $('win-overlay').hidden = true;
    game.mode = 'build';
    ui.refresh();
  });
  $('win-replay').addEventListener('click', () => {
    loadLevel(game, game.level.id);
    $('win-overlay').hidden = true;
    ui.refresh();
  });
  $('title-overlay').addEventListener('click', () => {
    $('title-overlay').hidden = true;
    unlockAudio(game.audio);
  });
  return ui;
}

function boot() {
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = Number(params.get('seed') || 20261129) || 20261129;
  const game = createGame(seed);
  const canvas = $('game-canvas');
  const renderer = createRenderer(canvas);
  const ui = createUI(game, renderer);
  buildToolbar(game, ui);
  const shotMode = Boolean(shotName);
  ui.shotMode = shotMode;

  if (shotMode) {
    loadLevel(game, SHOT_LEVEL[shotName] ?? 'sandbox');
    game.camera = SHOT_CAMERA[shotName] ?? null;
    $('title-overlay').hidden = true;
    stageShot(shotName, game);
  } else {
    loadLevel(game, 'sandbox');
  }
  ui.refresh();
  window.__game = game;

  createInput(canvas, {
    game,
    renderer,
    getTool: () => game.tool,
    setTool: (id) => { game.tool = id; ui.refresh(); },
    isPlaying: () => game.mode === 'playing',
    togglePlay: () => ui.togglePlay(),
    reset: () => { loadLevel(game, game.level.id); ui.refresh(); },
    sound: (name) => { if (name === 'click') soundClick(game.audio); else if (name === 'snap') soundSnap(game.audio); else if (name === 'pop') soundPop(game.audio); },
    unlockAudio: () => unlockAudio(game.audio),
    flashReason: (reason) => ui.toast({ 'too short': 'Too short — drag a longer span', 'too long': 'Too long — max 260 px', 'same joint': 'Pick two different joints', 'no parts left': 'Out of parts — press R to restock', 'already joined': 'Those joints are already joined' }[reason] ?? reason),
    flashBudget: () => ui.toast('Out of parts — press R to restock'),
  });

  let last = performance.now();
  let acc = 0;
  let frames = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.time += dt;
    if (game.mode === 'playing') {
      acc += dt;
      while (acc >= STEP) {
        applyEvents(game, stepWorld(game.world, STEP));
        acc -= STEP;
      }
      if (!game.won && game.levelState && game.levelState.winCheck && game.levelState.winCheck()) {
        ui.onWin();
      }
    }
    stepParticles(game.particles, dt);
    game.world.trauma = Math.max(0, game.world.trauma - dt * 1.4);
    // Anything that fell out of the world is gone — except the gap level's
    // ball, which gets a second chance at the start, paused, so the player
    // can rebuild the bridge.
    for (const p of [...game.world.points]) {
      if (p.y <= 900) continue;
      if (game.level.id === 'gap' && game.levelState && p === game.levelState.ball) {
        p.x = 200;
        p.y = 580;
        p.px = 194;
        p.py = 580;
        game.mode = 'build';
        ui.toast('The ball fell in the chasm — build a bridge first!');
      } else {
        removePoint(game.world, p);
      }
    }
    drawFrame(renderer, game, game.time);
    ui.updateHud();
    frames += 1;
    if (shotMode && frames >= 2) window.__shotReady = true;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

boot();


