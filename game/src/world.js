// The match itself: its state, its formations, and one fixed step of play.
// This file owns the state object and calls the physics and AI helpers; it never
// draws anything and never touches the DOM, so it can be tested headlessly.
import { BALL, MATCH, PITCH, PLAYER, ROLES, STEP, TEAMS } from './config.js';
import { clamp, distance, makeSeededRandom } from './random.js';
import { moveBall, movePlayers, tryTrapBall } from './physics.js';
import { steerTeam, tryGoalkeeperSave } from './ai.js';

export const EVENT_NONE = 0;
export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_HALFTIME = 4;
export const EVENT_FULLTIME = 8;
export const EVENT_KICK = 16;

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALFTIME = 'halftime';
export const PHASE_FULLTIME = 'fulltime';

/** A fresh match state, seeded so staged scenes replay identically. */
export function createWorld(seed) {
  const world = {
    seed,
    random: makeSeededRandom(seed),
    players: [],
    ball: freshBall(),
    score: { home: 0, away: 0 },
    clock: 0,
    half: 1,
    phase: PHASE_TITLE,
    phaseTimer: 0,
    lastScorer: null,
    kickoffTeam: 'home',
    crowd: 0.25,
    particles: [],
    events: EVENT_NONE,
    kickCount: 0,
  };
  buildSquads(world);
  setupKickoff(world, 'home');
  return world;
}

function freshBall() {
  return {
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    owner: null, receiver: null, lastTouch: null,
    noTrap: 0, trail: [],
  };
}

function buildSquads(world) {
  world.players = [];
  let number = 1;
  for (const teamKey of ['home', 'away']) {
    number = 1;
    for (const spot of ROLES) {
      world.players.push({
        team: teamKey,
        role: spot.role,
        number,
        x: 0, y: 0, vx: 0, vy: 0,
        faceX: teamKey === 'home' ? 1 : -1, faceY: 0,
        stamina: 100,
        sprinting: false,
        tackleTimer: 0,
        lungeTimer: 0,
        homeX: 0, homeY: 0,
        targetX: 0, targetY: 0,
        plan: 'hold',
        planTimer: 0,
        controlled: false,
      });
      number += 1;
    }
  }
}

/** Which way a team attacks right now: home attacks right in half 1, left in half 2. */
export function teamAttacksRight(world, teamKey) {
  const base = TEAMS[teamKey].attacksRight;
  return world.half === 1 ? base : !base;
}

/** The x of a spot fraction measured from the team's own goal line. */
function spotX(world, teamKey, fraction) {
  const width = PITCH.right - PITCH.left;
  return teamAttacksRight(world, teamKey)
    ? PITCH.left + fraction * width
    : PITCH.right - fraction * width;
}

function spotY(fraction) {
  return PITCH.top + fraction * (PITCH.bottom - PITCH.top);
}

/** Line both teams up for a kickoff; the kicking team's forward takes the ball. */
export function setupKickoff(world, kickingTeam) {
  for (const player of world.players) {
    const sameRole = world.players.filter((p) => p.team === player.team && p.role === player.role);
    const spots = ROLES.filter((spot) => spot.role === player.role);
    const spot = spots[sameRole.indexOf(player)] ?? spots[0];
    player.homeX = spotX(world, player.team, spot.spot[0]);
    player.homeY = spotY(spot.spot[1]);
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.max(player.stamina, 55);
    player.tackleTimer = 0;
    player.lungeTimer = 0;
    player.targetX = player.homeX;
    player.targetY = player.homeY;
    player.plan = 'hold';
    player.planTimer = 0;
    player.faceX = teamAttacksRight(world, player.team) ? 1 : -1;
    player.faceY = 0;
  }
  const centreX = (PITCH.left + PITCH.right) / 2;
  const centreY = (PITCH.top + PITCH.bottom) / 2;
  const kicker = world.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  kicker.x = centreX - (teamAttacksRight(world, kickingTeam) ? 16 : -16);
  kicker.y = centreY;
  kicker.faceX = teamAttacksRight(world, kickingTeam) ? 1 : -1;
  const partner = world.players.find((p) => p.team === kickingTeam && p.role === 'MF');
  partner.x = centreX - (teamAttacksRight(world, kickingTeam) ? 34 : -34);
  partner.y = centreY + 30;
  world.ball = freshBall();
  world.ball.x = centreX;
  world.ball.y = centreY;
  world.ball.owner = kicker;
  world.ball.lastTouch = kicker;
  world.kickoffTeam = kickingTeam;
}

/** Start a fresh match from the title screen. */
export function resetMatch(world) {
  world.score = { home: 0, away: 0 };
  world.clock = 0;
  world.half = 1;
  world.phase = PHASE_PLAY;
  world.phaseTimer = 0;
  world.lastScorer = null;
  world.crowd = 0.25;
  world.particles = [];
  world.kickCount = 0;
  for (const player of world.players) player.stamina = 100;
  setupKickoff(world, 'home');
}

/** The player the human drives: the home outfielder nearest the ball. */
export function pickControlled(world) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.players) {
    if (player.team !== 'home' || player.role === 'GK') continue;
    const d = distance(player.x, player.y, world.ball.x, world.ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  for (const player of world.players) player.controlled = player === best;
  return best;
}

/** Launch the ball from `kicker` toward a point, on the ground or lifted. */
export function kickBall(world, kicker, aimX, aimY, speed, lift) {
  const dx = aimX - world.ball.x;
  const dy = aimY - world.ball.y;
  const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
  world.ball.vx = (dx / len) * speed;
  world.ball.vy = (dy / len) * speed;
  world.ball.vz = lift;
  world.ball.owner = null;
  world.ball.receiver = null;
  world.ball.lastTouch = kicker;
  world.ball.noTrap = 0.18;
  world.ball.trail = [];
  world.kickCount += 1;
  return EVENT_KICK;
}

/** Pass to a teammate: lead the receiver a little so the ball meets them running. */
export function passBall(world, passer, receiver) {
  const lead = 0.35;
  const aimX = receiver.x + receiver.vx * lead;
  const aimY = receiver.y + receiver.vy * lead;
  kickBall(world, passer, aimX, aimY, BALL.passSpeed, 0);
  world.ball.receiver = receiver;
}

/** Shoot at a point, lifting the ball off the ground. */
export function shootBall(world, shooter, aimX, aimY) {
  // A longer shot is a wilder one: the spread grows with distance, so goals
  // from far out are earned, not routine.
  const dist = distance(shooter.x, shooter.y, aimX, aimY);
  const spread = (world.random() - 0.5) * (20 + dist * 0.22);
  kickBall(world, shooter, aimX, aimY + spread, BALL.shotSpeed, 180 + world.random() * 80);
}

/** The best pass target: the teammate furthest upfield who is open. */
export function bestPassTarget(world, passer) {
  const forward = teamAttacksRight(world, passer.team) ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== passer.team || mate === passer || mate.role === 'GK') continue;
    const upfield = (mate.x - passer.x) * forward;
    let nearestFoe = Infinity;
    for (const foe of world.players) {
      if (foe.team === passer.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
    }
    const score = upfield * 1.4 + nearestFoe * 0.9 + world.random() * 30;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/** Burst of confetti from the goal mouth, in the scorer's colours. */
function celebrate(world, scorerTeam) {
  const goalX = teamAttacksRight(world, scorerTeam) ? PITCH.right : PITCH.left;
  const goalY = (PITCH.top + PITCH.bottom) / 2;
  const colours = scorerTeam === 'home' ? ['#f97316', '#fbbf24', '#fff7ed'] : ['#2563eb', '#93c5fd', '#f8fafc'];
  for (let i = 0; i < 90; i += 1) {
    world.particles.push({
      x: goalX + (world.random() - 0.5) * 120,
      y: goalY + (world.random() - 0.5) * 160,
      vx: (world.random() - 0.5) * 320,
      vy: -60 - world.random() * 260,
      life: 1.4 + world.random() * 0.8,
      age: 0,
      colour: colours[i % colours.length],
      size: 3 + world.random() * 4,
    });
  }
  world.crowd = 1;
}

/** One fixed step. `input` is the human's control (see input.js); returns event flags. */
export function stepWorld(world, dt, input) {
  let events = EVENT_NONE;
  updateParticles(world, dt);
  world.crowd = Math.max(0.25, world.crowd - dt * 0.12);

  if (world.phase === PHASE_GOAL) {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      const conceding = world.lastScorer === 'home' ? 'away' : 'home';
      setupKickoff(world, conceding);
      world.phase = PHASE_PLAY;
    }
    return events;
  }
  if (world.phase === PHASE_HALFTIME) {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      world.half = 2;
      setupKickoff(world, 'away');
      world.phase = PHASE_PLAY;
    }
    return events;
  }
  if (world.phase !== PHASE_PLAY) return events;

  world.clock += dt;
  if (world.clock >= MATCH.halfSeconds * MATCH.halves) {
    world.phase = PHASE_FULLTIME;
    world.phaseTimer = 0;
    return EVENT_FULLTIME;
  }
  if (world.half === 1 && world.clock >= MATCH.halfSeconds) {
    world.phase = PHASE_HALFTIME;
    world.phaseTimer = MATCH.halftimeHold;
    return EVENT_HALFTIME;
  }

  const controlled = world.players.find((p) => p.controlled) ?? pickControlled(world);
  driveControlled(world, controlled, input, dt);
  steerTeam(world, dt);
  movePlayers(world, dt);
  const goal = moveBall(world, dt);
  if (goal && !tryGoalkeeperSave(world, goal)) {
    const scorer = goal === 'right' ? (teamAttacksRight(world, 'home') ? 'home' : 'away')
      : (teamAttacksRight(world, 'home') ? 'away' : 'home');
    world.score[scorer] += 1;
    world.lastScorer = scorer;
    world.phase = PHASE_GOAL;
    world.phaseTimer = MATCH.goalHold;
    celebrate(world, scorer);
    events |= scorer === 'home' ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY;
  }
  tryTrapBall(world);
  if (world.ball.owner && world.ball.owner.team === 'home') pickControlled(world);
  return events;
}

function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 420 * dt;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
}

/** Apply the human's input to the controlled player. */
function driveControlled(world, player, input, dt) {
  if (!player || !input) return;
  const sprinting = input.sprint && player.stamina > PLAYER.sprintFloor
    && (input.moveX !== 0 || input.moveY !== 0);
  player.sprinting = sprinting;
  const tired = 1 - (1 - PLAYER.tiredScale) * (1 - player.stamina / 100);
  // Dribbling is slower than running free, so a press can catch the carrier.
  const carrying = world.ball.owner === player;
  const top = (sprinting ? PLAYER.sprint : PLAYER.walk) * tired * (carrying ? 0.88 : 1);
  const len = Math.max(1, Math.sqrt(input.moveX * input.moveX + input.moveY * input.moveY));
  const ax = (input.moveX / len) * PLAYER.accel;
  const ay = (input.moveY / len) * PLAYER.accel;
  if (input.moveX !== 0 || input.moveY !== 0) {
    player.vx += ax * dt;
    player.vy += ay * dt;
    const speed = Math.sqrt(player.vx * player.vx + player.vy * player.vy);
    if (speed > top) {
      player.vx = (player.vx / speed) * top;
      player.vy = (player.vy / speed) * top;
    }
    player.faceX = input.moveX / len;
    player.faceY = input.moveY / len;
  }
  if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.sprintDrain * dt);
  else player.stamina = Math.min(100, player.stamina + PLAYER.recover * dt);

  if (input.tacklePressed) tryPlayerTackle(world, player);
  if (world.ball.owner !== player) return;
  if (input.passPressed) {
    const target = input.passTarget && input.passTarget.team === 'home'
      ? input.passTarget
      : bestPassTarget(world, player);
    if (target) passBall(world, player, target);
  } else if (input.shootPressed) {
    const goalX = teamAttacksRight(world, 'home') ? PITCH.right + 10 : PITCH.left - 10;
    const aimX = input.aimX ?? goalX;
    const aimY = input.aimY ?? (PITCH.top + PITCH.bottom) / 2;
    shootBall(world, player, aimX, aimY);
  }
}

/** A lunge at the ball carrier: close enough and the ball comes loose. */
export function tryPlayerTackle(world, tackler) {
  if (tackler.tackleTimer > 0) return false;
  const carrier = world.ball.owner;
  if (!carrier || carrier.team === tackler.team) return false;
  if (distance(tackler.x, tackler.y, carrier.x, carrier.y) > PLAYER.tackleRadius + 14) return false;
  tackler.tackleTimer = PLAYER.tackleCooldown;
  tackler.lungeTimer = PLAYER.tackleLunge;
  tackler.vx = (carrier.x - tackler.x) * 6;
  tackler.vy = (carrier.y - tackler.y) * 6;
  world.ball.owner = null;
  world.ball.receiver = null;
  world.ball.vx = (world.ball.x - tackler.x) * 2 + (world.random() - 0.5) * 120;
  world.ball.vy = (world.ball.y - tackler.y) * 2 + (world.random() - 0.5) * 120;
  world.ball.noTrap = 0.25;
  world.ball.lastTouch = tackler;
  return true;
}

/** Readable clock text, e.g. 01:23, plus which half is being played. */
export function clockText(world) {
  const total = Math.floor(world.clock);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  const halfLabel = world.half === 1 ? '1ST HALF' : '2ND HALF';
  return { text: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`, halfLabel };
}

export { STEP };
