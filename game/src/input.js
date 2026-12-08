// Keyboard and mouse, read fresh every frame into one plain control object.
// The world never sees keys directly, only this: a move vector, sprint, and the
// edge-triggered actions (pass, shoot, tackle) the player pressed this frame.
import { VIEW } from './config.js';

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Fresh input state, bound to a canvas and a function that maps screen to world. */
export function createInput(canvas, toWorld) {
  const input = {
    keys: new Set(),
    mouseX: VIEW.width / 2,
    mouseY: VIEW.height / 2,
    mouseDown: false,
    passQueued: false,
    shootQueued: false,
    tackleQueued: false,
    passTarget: null,
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    if (event.code === 'KeyJ' || event.code === 'KeyZ') input.passQueued = true;
    if (event.code === 'KeyK' || event.code === 'KeyX') {
      if (event.code === 'KeyX') input.tackleQueued = true;
      else input.shootQueued = true;
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const world = toWorld(event.clientX, event.clientY);
    input.mouseX = world.x;
    input.mouseY = world.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const world = toWorld(event.clientX, event.clientY);
    input.mouseX = world.x;
    input.mouseY = world.y;
    input.mouseDown = true;
    input.shootQueued = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  return input;
}

/** A test-only input state with no listeners, for headless play-tests. */
export function createTestInput() {
  return {
    keys: new Set(),
    mouseX: VIEW.width / 2,
    mouseY: VIEW.height / 2,
    mouseDown: false,
    passQueued: false,
    shootQueued: false,
    tackleQueued: false,
    passTarget: null,
  };
}

/**
 * Read the current control object for this frame. Edge-triggered actions are
 * consumed here, so holding a key never fires them twice.
 */
export function readControl(input, world) {
  let moveX = 0;
  let moveY = 0;
  for (const code of input.keys) {
    const dir = MOVE_KEYS[code];
    if (dir) {
      moveX += dir[0];
      moveY += dir[1];
    }
  }
  const len = Math.sqrt(moveX * moveX + moveY * moveY);
  if (len > 0) {
    moveX /= len;
    moveY /= len;
  }
  // Clicking a teammate passes to them; clicking anywhere else shoots that way.
  let passTarget = null;
  if (input.mouseDown && world && world.ball.owner && world.ball.owner.team === 'home') {
    let best = null;
    let bestDistance = 46;
    for (const mate of world.players) {
      if (mate.team !== 'home' || mate === world.ball.owner) continue;
      const d = Math.sqrt((mate.x - input.mouseX) ** 2 + (mate.y - input.mouseY) ** 2);
      if (d < bestDistance) {
        bestDistance = d;
        best = mate;
      }
    }
    passTarget = best;
  }
  const control = {
    moveX,
    moveY,
    sprint: input.keys.has('ShiftLeft') || input.keys.has('ShiftRight'),
    passPressed: input.passQueued,
    shootPressed: input.shootQueued,
    tacklePressed: input.tackleQueued,
    aimX: input.mouseX,
    aimY: input.mouseY,
    passTarget,
  };
  input.passQueued = false;
  input.shootQueued = false;
  input.tackleQueued = false;
  return control;
}
