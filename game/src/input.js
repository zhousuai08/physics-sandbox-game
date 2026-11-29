// Wreckwright — pointer and keyboard input. The canvas reads the pointer in
// world coordinates; the toolbar (DOM, built by main.js) reads the keys. A
// beam drag previews its span live, a click drops a part, the grabber holds a
// point and the eraser clears what it touches.
import { clientToWorld } from './render.js';
import { eraseAt, finishBeamDrag, moveBeamDrag, placeClickPart, startBeamDrag, toolById } from './parts.js';

/**
 * Wire the canvas. `hooks` is main.js's side of the conversation:
 * getTool / setTool, isPlaying / setPlaying, reset, clearAll, sound(name),
 * unlockAudio, and game (the live game object).
 */
export function createInput(canvas, hooks) {
  const input = { pointerDown: false, lastX: 0, lastY: 0 };
  const game = hooks.game;

  function toWorld(event) {
    return clientToWorld(hooks.renderer, event.clientX, event.clientY, game.camera);
  }

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    hooks.unlockAudio();
    canvas.setPointerCapture(event.pointerId);
    const { x, y } = toWorld(event);
    input.pointerDown = true;
    input.lastX = x;
    input.lastY = y;
    const tool = toolById(hooks.getTool());
    if (tool.place === 'drag' && (tool.id === 'beam' || tool.id === 'rope')) {
      if (!hooks.isPlaying()) {
        game.drag = startBeamDrag(game, x, y, tool.id);
      }
    } else if (tool.id === 'grab') {
      const point = nearestGrabbable(game, x, y);
      if (point) {
        game.grabbed = point;
        game.grabLast = { x, y };
      }
    } else if (tool.id === 'erase') {
      const done = eraseAt(game, x, y);
      if (done.erased) hooks.sound('snap');
    } else if (tool.place === 'click') {
      const point = placeClickPart(game, tool.id, x, y);
      if (point) hooks.sound(point.kind === 'balloon' ? 'pop' : 'click');
      else hooks.flashBudget();
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const { x, y } = toWorld(event);
    if (game.drag) moveBeamDrag(game, game.drag, x, y);
    if (game.grabbed) {
      const dx = x - game.grabLast.x;
      const dy = y - game.grabLast.y;
      game.grabbed.x += dx;
      game.grabbed.y += dy;
      game.grabbed.px += dx;
      game.grabbed.py += dy;
      game.grabLast = { x, y };
    } else if (input.pointerDown && hooks.getTool() === 'erase') {
      const done = eraseAt(game, x, y);
      if (done.erased) hooks.sound('snap');
    }
    input.lastX = x;
    input.lastY = y;
  });

  function endPointer(event) {
    if (game.drag) {
      const done = finishBeamDrag(game, game.drag);
      game.drag = null;
      if (done.stick) hooks.sound('click');
      else if (done.reason) hooks.flashReason(done.reason);
    }
    game.grabbed = null;
    input.pointerDown = false;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      event.preventDefault();
      hooks.togglePlay();
    } else if (key === 'r') hooks.reset();
    else if (key === 'm') hooks.toggleMute();
    else if (key === 'g') hooks.setTool('grab');
    else if (key === 'e') hooks.setTool('erase');
    else if (key >= '1' && key <= '7') {
      const tool = toolById(TOOLS_ORDER[Number(key) - 1]);
      if (tool) hooks.setTool(tool.id);
    }
  });

  return input;
}

const TOOLS_ORDER = ['beam', 'rope', 'wheel', 'ball', 'balloon', 'bomb', 'anchor'];

/** The nearest point the grabber can hold (joints, balls, wheels, balloons). */
function nearestGrabbable(game, x, y) {
  let best = null;
  let bestD = 22;
  for (const p of game.world.points) {
    if (p.pinned || p.kind === 'flag' || p.kind === 'bomb') continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}
