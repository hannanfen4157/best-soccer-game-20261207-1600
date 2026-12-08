// The ball and the bodies: how both move, bounce, and change hands.
// Pure functions over the world state — no drawing, no input, no DOM.
import { BALL, PITCH, PLAYER } from './config.js';
import { clamp, distance } from './random.js';

const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

/** Move every player by its velocity, with friction and the pitch as its walls. */
export function movePlayers(world, dt) {
  for (const player of world.players) {
    player.tackleTimer = Math.max(0, player.tackleTimer - dt);
    player.lungeTimer = Math.max(0, player.lungeTimer - dt);
    const keep = Math.pow(PLAYER.friction, dt);
    player.vx *= keep;
    player.vy *= keep;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    // Outfielders stay on the pitch; goalkeepers may step into their net mouth.
    const margin = player.role === 'GK' ? PITCH.goalDepth : 0;
    player.x = clamp(player.x, PITCH.left - margin, PITCH.right + margin);
    player.y = clamp(player.y, PITCH.top, PITCH.bottom);
  }
}

/**
 * Move the ball one step. A ball its carrier dribbles stays glued to their feet;
 * a free ball rolls, bounces off the lines, and may cross a goal line.
 * Returns 'left' or 'right' when a goal is scored on that side, else null.
 */
export function moveBall(world, dt) {
  const ball = world.ball;
  if (ball.noTrap > 0) ball.noTrap -= dt;

  if (ball.owner) {
    const carrier = ball.owner;
    const targetX = carrier.x + carrier.faceX * BALL.dribbleLead;
    const targetY = carrier.y + carrier.faceY * BALL.dribbleLead;
    ball.x += (targetX - ball.x) * Math.min(1, BALL.dribblePull * dt);
    ball.y += (targetY - ball.y) * Math.min(1, BALL.dribblePull * dt);
    ball.z = 0;
    ball.vx = carrier.vx;
    ball.vy = carrier.vy;
    ball.vz = 0;
    pushTrail(ball);
    return null;
  }

  ball.vz -= BALL.gravity * dt;
  ball.z += ball.vz * dt;
  if (ball.z <= 0) {
    ball.z = 0;
    if (ball.vz < -140) ball.vz = -ball.vz * 0.35;
    else ball.vz = 0;
  }
  const keep = Math.pow(ball.z > 0 ? BALL.airRoll : BALL.roll, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  pushTrail(ball);

  const inMouth = Math.abs(ball.y - CENTRE_Y) < PITCH.goalHalf;
  if (ball.x < PITCH.left) {
    if (inMouth && ball.z < PITCH.crossbar) {
      if (ball.x < PITCH.left - PITCH.goalDepth) {
        ball.x = PITCH.left - PITCH.goalDepth;
        ball.vx = Math.abs(ball.vx) * 0.25;
      }
      return 'left';
    }
    ball.x = PITCH.left;
    ball.vx = Math.abs(ball.vx) * 0.55;
  }
  if (ball.x > PITCH.right) {
    if (inMouth && ball.z < PITCH.crossbar) {
      if (ball.x > PITCH.right + PITCH.goalDepth) {
        ball.x = PITCH.right + PITCH.goalDepth;
        ball.vx = -Math.abs(ball.vx) * 0.25;
      }
      return 'right';
    }
    ball.x = PITCH.right;
    ball.vx = -Math.abs(ball.vx) * 0.55;
  }
  if (ball.y < PITCH.top) {
    ball.y = PITCH.top;
    ball.vy = Math.abs(ball.vy) * 0.55;
  }
  if (ball.y > PITCH.bottom) {
    ball.y = PITCH.bottom;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  return null;
}

function pushTrail(ball) {
  ball.trail.push({ x: ball.x, y: ball.y, z: ball.z });
  if (ball.trail.length > 14) ball.trail.shift();
}

/** A loose ball close to a player, slow enough or meant for them, is trapped. */
export function tryTrapBall(world) {
  const ball = world.ball;
  if (ball.owner || ball.noTrap > 0 || ball.z > 14) return;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d > PLAYER.trapRadius) continue;
    const meantForThem = ball.receiver === player;
    if (!meantForThem && speed > BALL.trapSpeed) continue;
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  if (best) {
    ball.owner = best;
    ball.receiver = null;
    ball.lastTouch = best;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.trail = [];
  }
}
