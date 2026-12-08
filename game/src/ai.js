// The other nine players: what each one tries to do, and the goalkeeper's saves.
// Every decision here is a small, readable rule; the jitter comes from the world's
// seeded random so staged scenes replay identically.
import { AI, BALL, PITCH, PLAYER } from './config.js';
import { clamp, distance } from './random.js';
import { bestPassTarget, passBall, shootBall, teamAttacksRight, tryPlayerTackle } from './world.js';

const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

/** Steer every player the human is not driving, one step at a time. */
export function steerTeam(world, dt) {
  for (const player of world.players) {
    if (player.controlled) continue;
    player.planTimer -= dt;
    if (player.planTimer <= 0) {
      pickPlan(world, player);
      player.planTimer = AI.rethink;
    }
    runPlan(world, player, dt);
    spendStamina(world, player, dt);
  }
}

function spendStamina(world, player, dt) {
  if (player.sprinting) player.stamina = Math.max(0, player.stamina - 26 * dt);
  else player.stamina = Math.min(100, player.stamina + 13 * dt);
}

function pickPlan(world, player) {
  const ball = world.ball;
  const forward = teamAttacksRight(world, player.team) ? 1 : -1;
  const ownGoalX = teamAttacksRight(world, player.team) ? PITCH.left : PITCH.right;
  const foeGoalX = teamAttacksRight(world, player.team) ? PITCH.right : PITCH.left;
  const jitterX = (world.random() - 0.5) * AI.jitter * 2;
  const jitterY = (world.random() - 0.5) * AI.jitter * 2;

  if (player.role === 'GK') {
    // Guard the mouth: shuffle along the line tracking the ball, ready to dive.
    player.plan = 'guard';
    player.targetX = ownGoalX + (teamAttacksRight(world, player.team) ? -8 : 8);
    player.targetY = clamp(ball.y, CENTRE_Y - PITCH.goalHalf, CENTRE_Y + PITCH.goalHalf);
    // A ball flying at the goal: dive for where it will cross the line.
    const ballSpeed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
    const towardOwnGoal = teamAttacksRight(world, player.team) ? ball.vx < 0 : ball.vx > 0;
    if (!ball.owner && ballSpeed > 500 && towardOwnGoal && ball.vx !== 0) {
      const secondsToLine = (ownGoalX - ball.x) / ball.vx;
      if (secondsToLine > 0 && secondsToLine < 0.8) {
        player.plan = 'dive';
        player.targetY = clamp(ball.y + ball.vy * secondsToLine, CENTRE_Y - PITCH.goalHalf, CENTRE_Y + PITCH.goalHalf);
      }
    }
    return;
  }

  if (ball.owner === player) {
    // With the ball: dribble at the goal, shoot in range, pass when crowded.
    const distGoal = distance(player.x, player.y, foeGoalX, CENTRE_Y);
    let nearestFoe = Infinity;
    for (const foe of world.players) {
      if (foe.team !== player.team) nearestFoe = Math.min(nearestFoe, distance(player.x, player.y, foe.x, foe.y));
    }
    if (distGoal < AI.shootRange && Math.abs(player.y - CENTRE_Y) < 190) {
      player.plan = 'shoot';
    } else if (nearestFoe < 52 && world.random() < 0.6) {
      player.plan = 'pass';
    } else {
      player.plan = 'dribble';
      player.targetX = foeGoalX - forward * 60;
      player.targetY = CENTRE_Y + jitterY;
    }
    return;
  }

  if (ball.owner && ball.owner.team === player.team) {
    // A teammate has it: push upfield into space, ahead of the ball.
    player.plan = 'support';
    player.targetX = clamp(player.homeX + forward * 150 + jitterX, PITCH.left + 40, PITCH.right - 40);
    player.targetY = clamp(player.homeY + (ball.y - CENTRE_Y) * 0.25 + jitterY, PITCH.top + 30, PITCH.bottom - 30);
    return;
  }

  if (ball.owner) {
    // The other team has it: the nearest presses, the rest fall goal-side.
    const d = distance(player.x, player.y, ball.owner.x, ball.owner.y);
    let nearest = true;
    for (const mate of world.players) {
      if (mate.team !== player.team || mate === player || mate.role === 'GK' || mate.controlled) continue;
      if (distance(mate.x, mate.y, ball.owner.x, ball.owner.y) < d) nearest = false;
    }
    if (nearest && d < AI.chaseRadius) {
      player.plan = 'press';
      player.targetX = ball.owner.x;
      player.targetY = ball.owner.y;
    } else {
      player.plan = 'mark';
      player.targetX = clamp(player.homeX + forward * 60 + jitterX, PITCH.left + 40, PITCH.right - 40);
      player.targetY = clamp(ball.y * 0.4 + player.homeY * 0.6 + jitterY, PITCH.top + 30, PITCH.bottom - 30);
    }
    return;
  }

  // Loose ball: the nearest chases it, the rest hold their shape.
  const d = distance(player.x, player.y, ball.x, ball.y);
  let nearest = true;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate === player || mate.role === 'GK' || mate.controlled) continue;
    if (distance(mate.x, mate.y, ball.x, ball.y) < d) nearest = false;
  }
  if (nearest && d < AI.chaseRadius + 120) {
    player.plan = 'chase';
    player.targetX = ball.x + ball.vx * 0.12;
    player.targetY = ball.y + ball.vy * 0.12;
  } else {
    player.plan = 'hold';
    player.targetX = player.homeX + jitterX;
    player.targetY = player.homeY + jitterY;
  }
}

function runPlan(world, player, dt) {
  const ball = world.ball;
  if (player.plan === 'shoot') {
    const foeGoalX = teamAttacksRight(world, player.team) ? PITCH.right : PITCH.left;
    const corner = world.random() < 0.5 ? CENTRE_Y - PITCH.goalHalf + 8 : CENTRE_Y + PITCH.goalHalf - 8;
    shootBall(world, player, foeGoalX, corner);
    player.plan = 'hold';
    player.planTimer = 1.2;
    return;
  }
  if (player.plan === 'pass') {
    const target = bestPassTarget(world, player);
    if (target) passBall(world, player, target);
    player.plan = 'support';
    player.planTimer = 1.0;
    return;
  }
  if (player.plan === 'press') {
    const carrier = ball.owner;
    if (carrier && distance(player.x, player.y, carrier.x, carrier.y) < AI.pressRadius) {
      tryPlayerTackle(world, player);
    }
  }
  // Dribbling is slower than running free, so a press can catch the carrier.
  const carrying = ball.owner === player;
  steerToward(world, player, player.targetX, player.targetY, dt, carrying ? 0.88 : 1);
}

/** Run toward a point, sprinting when it is far and the legs allow it. */
function steerToward(world, player, x, y, dt, speedScale = 1) {
  const dx = x - player.x;
  const dy = y - player.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  if (dist < 6) {
    player.sprinting = false;
    return;
  }
  const tired = 1 - (1 - PLAYER.tiredScale) * (1 - player.stamina / 100);
  const far = dist > 60;
  const sprinting = far && player.stamina > PLAYER.sprintFloor;
  player.sprinting = sprinting;
  // Keepers shuffle rather than sprint: a shot across the mouth must be
  // beatable, or no match ever sees a goal — but a dive is a full stretch.
  const keeperPace = player.role === 'GK' ? (player.plan === 'dive' ? 1.35 : 0.7) : 1;
  const top = (sprinting ? PLAYER.sprint : PLAYER.walk) * tired * keeperPace * speedScale;
  const wantX = (dx / dist) * top;
  const wantY = (dy / dist) * top;
  player.vx += (wantX - player.vx) * Math.min(1, 10 * dt);
  player.vy += (wantY - player.vy) * Math.min(1, 10 * dt);
  player.faceX = dx / dist;
  player.faceY = dy / dist;
}

/**
 * A goal-line parry: when the ball has just crossed a goal line, the keeper standing
 * close enough, low enough, gloves it away instead of a goal. Returns true on a save.
 */
export function tryGoalkeeperSave(world, side) {
  const defending = side === 'right'
    ? (teamAttacksRight(world, 'home') ? 'away' : 'home')
    : (teamAttacksRight(world, 'home') ? 'home' : 'away');
  const keeper = world.players.find((p) => p.team === defending && p.role === 'GK');
  const ball = world.ball;
  if (!keeper) return false;
  if (ball.z > 24) return false;
  if (distance(keeper.x, keeper.y, ball.x, ball.y) > 38) return false;
  const out = side === 'right' ? -1 : 1;
  ball.x = side === 'right' ? PITCH.right - 8 : PITCH.left + 8;
  ball.vx = out * (320 + world.random() * 220);
  ball.vy = (world.random() - 0.5) * 520;
  ball.vz = 140 + world.random() * 120;
  ball.owner = null;
  ball.receiver = null;
  ball.noTrap = 0.25;
  ball.lastTouch = keeper;
  keeper.lungeTimer = 0.3;
  return true;
}

export { BALL };
