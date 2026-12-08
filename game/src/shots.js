// The screenshot scenes behind ?shot=kickoff|play|goal|fulltime. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (chase the ball, dribble at the goal, shoot in range), so the
// frame is what a short game really looks like — and the same seed always gives
// the same frame.
import { MATCH, PITCH, STEP } from './config.js';
import { distance } from './random.js';
import {
  EVENT_FULLTIME,
  EVENT_GOAL_HOME,
  PHASE_FULLTIME,
  PHASE_GOAL,
  PHASE_PLAY,
  createWorld,
  pickControlled,
  resetMatch,
  stepWorld,
  teamAttacksRight,
} from './world.js';

const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;
const PLAY_SECONDS = 16;
const GOAL_LIMIT_SECONDS = 90;
const SAMPLE_STEPS = 30;

/** Where the controlled player runs, and what they do when they get the ball. */
function autopilotControl(world) {
  const ball = world.ball;
  const controlled = world.players.find((p) => p.controlled) ?? pickControlled(world);
  const foeGoalX = teamAttacksRight(world, 'home') ? PITCH.right : PITCH.left;
  const control = {
    moveX: 0, moveY: 0, sprint: false,
    passPressed: false, shootPressed: false, tacklePressed: false,
    aimX: foeGoalX, aimY: CENTRE_Y,
  };
  if (!controlled) return control;
  const runAt = (x, y, sprint) => {
    const dx = x - controlled.x;
    const dy = y - controlled.y;
    const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    control.moveX = dx / len;
    control.moveY = dy / len;
    control.sprinting = sprint;
    control.sprint = sprint;
  };
  if (ball.owner === controlled) {
    const distGoal = distance(controlled.x, controlled.y, foeGoalX, CENTRE_Y);
    if (distGoal < 270) {
      control.shootPressed = true;
      control.aimX = foeGoalX;
      control.aimY = CENTRE_Y + (controlled.y > CENTRE_Y ? -1 : 1) * (PITCH.goalHalf - 8);
      return control;
    }
    let nearestFoe = Infinity;
    for (const foe of world.players) {
      if (foe.team !== 'home') nearestFoe = Math.min(nearestFoe, distance(controlled.x, controlled.y, foe.x, foe.y));
    }
    if (nearestFoe < 55) {
      control.passPressed = true;
      return control;
    }
    runAt(foeGoalX, CENTRE_Y, true);
    return control;
  }
  if (ball.owner && ball.owner.team === 'home') {
    runAt(controlled.homeX + (teamAttacksRight(world, 'home') ? 130 : -130), CENTRE_Y, false);
    return control;
  }
  if (ball.owner) {
    runAt(ball.owner.x, ball.owner.y, true);
    return control;
  }
  runAt(ball.x + ball.vx * 0.15, ball.y + ball.vy * 0.15, true);
  return control;
}

/** Play the world forward with the autopilot until `stop` says enough, or the limit. */
function playForward(world, seconds, stop) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const events = stepWorld(world, STEP, autopilotControl(world));
    if (stop && stop(events, i)) return events;
  }
  return 0;
}

/** Let a goal celebration bloom without letting it end: particles fly, the board stays. */
function bloomCelebration(world, seconds) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    stepWorld(world, STEP, autopilotControl(world));
    world.phaseTimer = MATCH.goalHold;
  }
}

/**
 * Set `world` to the named scene and return the phase to draw over it.
 * Any unknown name is the kickoff.
 */
export function stageShot(name, world) {
  resetMatch(world);
  if (name === 'kickoff') {
    playForward(world, 0.6);
    return { phase: PHASE_PLAY };
  }
  if (name === 'play') {
    playForward(world, PLAY_SECONDS);
    return { phase: PHASE_PLAY };
  }
  if (name === 'goal') {
    // A set piece: the Foxes' forward takes the ball close in, turns, and shoots
    // for the far corner while the keeper is still tracking the first touch.
    const forward = world.players.find((p) => p.team === 'home' && p.role === 'FW');
    const keeper = world.players.find((p) => p.team === 'away' && p.role === 'GK');
    const foeGoalX = teamAttacksRight(world, 'home') ? PITCH.right : PITCH.left;
    const dir = teamAttacksRight(world, 'home') ? 1 : -1;
    forward.x = foeGoalX - dir * 190;
    forward.y = CENTRE_Y + 34;
    forward.vx = 0;
    forward.vy = 0;
    keeper.y = CENTRE_Y + 40;
    world.ball.owner = forward;
    world.ball.x = forward.x + dir * 18;
    world.ball.y = forward.y;
    world.ball.lastTouch = forward;
    pickControlled(world);
    let scored = false;
    playForward(world, GOAL_LIMIT_SECONDS, (events) => {
      if (events & EVENT_GOAL_HOME) {
        scored = true;
        return true;
      }
      return false;
    });
    if (!scored) {
      // The keeper got lucky: take the shot again from closer in.
      forward.x = foeGoalX - dir * 130;
      forward.y = CENTRE_Y - 20;
      forward.vx = 0;
      forward.vy = 0;
      keeper.y = CENTRE_Y + 40;
      world.ball.owner = forward;
      world.ball.x = forward.x + dir * 18;
      world.ball.y = forward.y;
      world.phase = PHASE_PLAY;
      playForward(world, 6, (events) => (events & EVENT_GOAL_HOME) !== 0);
    }
    if (world.phase === PHASE_GOAL) bloomCelebration(world, 0.9);
    return { phase: PHASE_GOAL };
  }
  if (name === 'fulltime') {
    world.score = { home: 2, away: 1 };
    world.half = 2;
    world.clock = MATCH.halfSeconds * MATCH.halves - 1.5;
    playForward(world, 4, (events) => (events & EVENT_FULLTIME) !== 0);
    return { phase: PHASE_FULLTIME };
  }
  playForward(world, 0.6);
  return { phase: PHASE_PLAY };
}

/** Build a world already staged for `name`, from the seed in the query. */
export function worldForShot(name, seed) {
  const world = createWorld(seed);
  world.phase = PHASE_PLAY;
  const staged = stageShot(name, world);
  world.phase = staged.phase;
  return world;
}

export { SAMPLE_STEPS };
