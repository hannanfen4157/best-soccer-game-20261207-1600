// The loop that ties it together: canvas and scaling, the title → play → goal →
// half-time → full-time flow, sounds on events, and the ?shot= scenes plus an
// ?autodrive= self-test for headless play-testing.
import { BEST_KEY, FONT, STEP, VIEW } from './config.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL_AWAY,
  EVENT_GOAL_HOME,
  EVENT_HALFTIME,
  PHASE_FULLTIME,
  PHASE_GOAL,
  PHASE_HALFTIME,
  PHASE_PLAY,
  PHASE_TITLE,
  createWorld,
  pickControlled,
  resetMatch,
  stepWorld,
  teamAttacksRight,
} from './world.js';
import { drawScene } from './render.js';
import { createAudio } from './audio.js';
import { createInput, readControl } from './input.js';
import { worldForShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;
const autodriveSeconds = Number(params.get('autodrive') ?? 0) || 0;

const audio = createAudio();
const input = createInput(canvas, toWorld);
let world = createWorld(autodriveSeconds > 0 ? 7 : (Math.random() * 2147483647) | 0);
// A read-only handle for headless play-tests and debugging; the game never uses it.
window.__foxes = { get world() { return world; } };
let paused = false;
let lastKickCount = 0;
let statusTimer = 0;

if (shotName) {
  world = worldForShot(shotName, seed);
  world.best = readBest();
  requestAnimationFrame(drawShotFrame);
} else {
  world.best = readBest();
  pickControlled(world);
  if (autodriveSeconds > 0) {
    startMatch();
  }
  let lastTime = performance.now();
  let accumulator = 0;
  const frame = (now) => {
    const elapsed = Math.min(0.25, (now - lastTime) / 1000);
    lastTime = now;
    if (!paused) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        stepOnce();
      }
    }
    drawScene(ctx, world, now / 1000);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function drawShotFrame(now) {
  drawScene(ctx, world, now / 1000);
  requestAnimationFrame(drawShotFrame);
}

function toWorld(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * VIEW.width,
    y: ((clientY - rect.top) / rect.height) * VIEW.height,
  };
}

function startMatch() {
  audio.unlock();
  resetMatch(world);
  pickControlled(world);
  audio.whistle(1);
  announce();
}

function stepOnce() {
  if (world.phase !== PHASE_PLAY && world.phase !== PHASE_GOAL && world.phase !== PHASE_HALFTIME) return;
  let control;
  if (autodriveSeconds > 0) {
    control = autodriveControl();
  } else {
    control = readControl(input, world);
  }
  const events = stepWorld(world, STEP, control);
  if (world.kickCount !== lastKickCount) {
    lastKickCount = world.kickCount;
    audio.kick();
  }
  if (events & EVENT_GOAL_HOME || events & EVENT_GOAL_AWAY) {
    audio.goal();
    announce();
  }
  if (events & EVENT_HALFTIME) {
    audio.whistle(2);
    announce();
  }
  if (events & EVENT_FULLTIME) {
    audio.whistle(3);
    saveBest();
    announce();
  }
  if (autodriveSeconds > 0) {
    statusTimer += STEP;
    if (statusTimer >= 1) {
      statusTimer = 0;
      document.title = autodriveSummary();
      announce();
    }
    if (world.clock >= autodriveSeconds || world.phase === PHASE_FULLTIME) {
      document.title = `AUTODRIVE DONE ${autodriveSummary()}`;
      announce();
    }
  }
}

/** The autopilot drives the human's player while a headless test runs. */
function autodriveControl() {
  const ball = world.ball;
  const controlled = world.players.find((p) => p.controlled);
  const foeGoalX = teamAttacksRight(world, 'home') ? 1204 : 76;
  const control = {
    moveX: 0, moveY: 0, sprint: false,
    passPressed: false, shootPressed: false, tacklePressed: false,
    aimX: foeGoalX, aimY: 360,
  };
  if (!controlled) return control;
  const runAt = (x, y, sprint) => {
    const dx = x - controlled.x;
    const dy = y - controlled.y;
    const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    control.moveX = dx / len;
    control.moveY = dy / len;
    control.sprint = sprint;
  };
  if (ball.owner === controlled) {
    const distGoal = Math.hypot(controlled.x - foeGoalX, controlled.y - 360);
    if (distGoal < 280) {
      control.shootPressed = true;
      control.aimX = foeGoalX;
      control.aimY = controlled.y > 360 ? 304 : 416;
      return control;
    }
    runAt(foeGoalX, 360, true);
    return control;
  }
  if (ball.owner && ball.owner.team !== 'home') {
    runAt(ball.owner.x, ball.owner.y, true);
    return control;
  }
  runAt(ball.x + ball.vx * 0.15, ball.y + ball.vy * 0.15, true);
  return control;
}

function autodriveSummary() {
  const clock = `${String(Math.floor(world.clock / 60)).padStart(2, '0')}:${String(Math.floor(world.clock % 60)).padStart(2, '0')}`;
  return `score=${world.score.home}-${world.score.away} clock=${clock} half=${world.half} phase=${world.phase} kicks=${world.kickCount}`;
}

function announce() {
  if (!statusLine) return;
  const clock = `${String(Math.floor(world.clock / 60)).padStart(2, '0')}:${String(Math.floor(world.clock % 60)).padStart(2, '0')}`;
  statusLine.textContent = `Ember Foxes ${world.score.home}, Azure Herons ${world.score.away}, ${clock}, ${world.phase}`;
}

function readBest() {
  try {
    return localStorage.getItem(BEST_KEY);
  } catch {
    return null;
  }
}

function saveBest() {
  const result = `Foxes ${world.score.home} – ${world.score.away} Herons`;
  try {
    const previous = localStorage.getItem(BEST_KEY);
    if (!previous || world.score.home > world.score.away) {
      localStorage.setItem(BEST_KEY, result);
      world.best = result;
    }
  } catch {
    // Private mode or no storage: the game plays on without it.
  }
}

window.addEventListener('keydown', (event) => {
  audio.unlock();
  if (event.code === 'Enter' && world.phase === PHASE_TITLE) {
    startMatch();
  } else if (event.code === 'KeyR' && world.phase === PHASE_FULLTIME) {
    startMatch();
  } else if (event.code === 'KeyM') {
    audio.toggleMute();
  } else if (event.code === 'KeyP' && world.phase === PHASE_PLAY) {
    paused = !paused;
  }
});
window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
