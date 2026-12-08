// Everything the eye sees: the stands and their crowd, the striped pitch, the
// players and the ball, the scoreboard, and the title, goal and full-time boards.
// One draw call per frame, from the world state and a clock for animation.
import { CROWD, FONT, PALETTE, PITCH, TEAMS, VIEW } from './config.js';
import { clamp } from './random.js';
import { clockText } from './world.js';

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

/** A stable pseudo-random value in [0, 1) for a crowd seat, so dots never flicker. */
function seatValue(row, col) {
  const n = (row * 73856093) ^ (col * 19349663);
  const hashed = (n ^ (n >>> 13)) * 1274126177;
  return ((hashed ^ (hashed >>> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw the whole scene for the current phase, at `time` seconds for animation. */
export function drawScene(ctx, world, time) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackdrop(ctx);
  drawStands(ctx, world, time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawPlayers(ctx, world, time);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  drawScoreboard(ctx, world);
  drawPhaseBoard(ctx, world);
}

function drawBackdrop(ctx) {
  ctx.fillStyle = PALETTE.backdrop;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawStands(ctx, world, time) {
  ctx.fillStyle = PALETTE.stand;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const colours = ['#f87171', '#fbbf24', '#34d399', '#60a5fa', '#f472b6', '#e2e8f0', '#fb923c'];
  for (let row = 0; row < CROWD.rows; row += 1) {
    for (let col = 0; col < CROWD.cols; col += 1) {
      const v = seatValue(row, col);
      const x = 24 + col * ((VIEW.width - 48) / CROWD.cols);
      const excitement = world.crowd;
      const jump = excitement > 0.6
        ? -CROWD.jump * excitement * Math.abs(Math.sin(time * 9 + row * 1.7 + col * 0.6))
        : 0;
      let y;
      if (row < 2) y = 18 + row * 13 + jump;
      else if (row < 4) y = VIEW.height - 34 + (row - 2) * 13 + jump;
      else y = 44 + jump;
      ctx.fillStyle = colours[Math.floor(v * colours.length)];
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Side stands, sparser, so the pitch keeps its frame.
  for (let row = 0; row < 8; row += 1) {
    for (const side of [0, 1]) {
      const v = seatValue(row + 40, side);
      const x = side === 0 ? 20 : VIEW.width - 20;
      const y = 120 + row * 62;
      ctx.fillStyle = colours[Math.floor(v * colours.length)];
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPitch(ctx) {
  const stripeW = (PITCH.right - PITCH.left) / 12;
  for (let i = 0; i < 12; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
    ctx.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.bottom - PITCH.top);
  }
  ctx.strokeStyle = PALETTE.line;
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
  // Halfway line and centre circle, with a fox-paw dot at the spot.
  ctx.beginPath();
  ctx.moveTo(CENTRE_X, PITCH.top);
  ctx.lineTo(CENTRE_X, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.line;
  ctx.beginPath();
  ctx.arc(CENTRE_X, CENTRE_Y, 5, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeStyle = PALETTE.lineSoft;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(Math.min(x, x + dir * 150), CENTRE_Y - 150, 150, 300);
    ctx.strokeRect(Math.min(x, x + dir * 62), CENTRE_Y - 92, 62, 184);
    ctx.beginPath();
    ctx.arc(x + dir * 108, CENTRE_Y, 4, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.line;
    ctx.fill();
    // Corner arcs.
    ctx.beginPath();
    ctx.arc(x, side === 0 ? PITCH.top : PITCH.top, 16, 0, Math.PI / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, PITCH.bottom, 16, -Math.PI / 2, 0);
    ctx.stroke();
  }
  // A faint touchline label, so the pitch reads at a glance.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = `700 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('FOX PARK  ·  SUNDAY LEAGUE', CENTRE_X, PITCH.bottom - 12);
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const x = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(x, x + dir * PITCH.goalDepth), CENTRE_Y - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    ctx.strokeStyle = PALETTE.net;
    ctx.lineWidth = 2;
    for (let i = -5; i <= 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + dir * PITCH.goalDepth, CENTRE_Y + i * (PITCH.goalHalf / 5));
      ctx.lineTo(x, CENTRE_Y + i * (PITCH.goalHalf / 5));
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + dir * (i * PITCH.goalDepth) / 4, CENTRE_Y - PITCH.goalHalf);
      ctx.lineTo(x + dir * (i * PITCH.goalDepth) / 4, CENTRE_Y + PITCH.goalHalf);
      ctx.stroke();
    }
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, CENTRE_Y - PITCH.goalHalf);
    ctx.lineTo(x, CENTRE_Y + PITCH.goalHalf);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, CENTRE_Y - PITCH.goalHalf);
    ctx.lineTo(x + dir * PITCH.goalDepth, CENTRE_Y - PITCH.goalHalf);
    ctx.moveTo(x, CENTRE_Y + PITCH.goalHalf);
    ctx.lineTo(x + dir * PITCH.goalDepth, CENTRE_Y + PITCH.goalHalf);
    ctx.stroke();
  }
}

function drawPlayers(ctx, world, time) {
  const ball = world.ball;
  const ordered = [...world.players].sort((a, b) => a.y - b.y);
  for (const player of ordered) {
    const team = TEAMS[player.team];
    const bob = player.sprinting ? Math.sin(time * 14 + player.number * 2) * 1.5 : 0;
    // Shadow.
    ctx.fillStyle = PALETTE.shadow;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 13, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Lunge stretch while tackling.
    const stretch = player.lungeTimer > 0 ? 1.25 : 1;
    // Shirt.
    ctx.fillStyle = team.shirt;
    ctx.beginPath();
    ctx.arc(player.x, player.y + bob, 15 * stretch, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Shorts wedge at the feet.
    ctx.fillStyle = team.shorts;
    ctx.beginPath();
    ctx.arc(player.x, player.y + 9 + bob, 8, 0, Math.PI);
    ctx.fill();
    // Facing tick.
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y + bob);
    ctx.lineTo(player.x + player.faceX * 19, player.y + bob + player.faceY * 19);
    ctx.stroke();
    // Number.
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(player.number), player.x, player.y + bob + 0.5);
    // Controlled player: ring, arrow and stamina bar.
    if (player.controlled) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(player.x, player.y + bob, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(player.x, player.y - 30 + Math.sin(time * 5) * 2);
      ctx.lineTo(player.x - 6, player.y - 40 + Math.sin(time * 5) * 2);
      ctx.lineTo(player.x + 6, player.y - 40 + Math.sin(time * 5) * 2);
      ctx.closePath();
      ctx.fill();
      drawStaminaBar(ctx, player);
    }
    // Ball carrier: a small gold dot above the number.
    if (ball.owner === player) {
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(player.x + 11, player.y - 11 + bob, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStaminaBar(ctx, player) {
  const w = 40;
  const h = 5;
  const x = player.x - w / 2;
  const y = player.y + 26;
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x - 1, y - 1, w + 2, h + 2, 3);
  ctx.fill();
  ctx.fillStyle = player.stamina > 30 ? '#4ade80' : '#f87171';
  roundRect(ctx, x, y, w * clamp(player.stamina / 100, 0, 1), h, 2);
  ctx.fill();
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
  // Trail, so a pass travels and a shot rises visibly.
  if (speed > 260 && ball.trail.length > 1) {
    for (let i = 0; i < ball.trail.length; i += 1) {
      const point = ball.trail[i];
      const alpha = (i / ball.trail.length) * 0.4;
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(point.x, point.y - point.z, 4 + (i / ball.trail.length) * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Shadow stays on the grass; the ball lifts above it.
  const heightScale = clamp(1 - ball.z / 320, 0.45, 1);
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 7, 9 * heightScale, 3.5 * heightScale, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - ball.z;
  ctx.fillStyle = PALETTE.ball;
  ctx.beginPath();
  ctx.arc(ball.x, by, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(ball.x, by, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 5, by - 4, 1.6, 0, Math.PI * 2);
  ctx.arc(ball.x + 5, by - 4, 1.6, 0, Math.PI * 2);
  ctx.arc(ball.x - 5, by + 5, 1.6, 0, Math.PI * 2);
  ctx.arc(ball.x + 5, by + 5, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = alpha;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(ctx, world) {
  const { text, halfLabel } = clockText(world);
  const w = 430;
  const h = 52;
  const x = CENTRE_X - w / 2;
  const y = 12;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.fillStyle = TEAMS.home.shirt;
  ctx.fillRect(x + 14, y + 12, 12, 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 19px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('FOX', x + 32, y + 19);
  ctx.fillStyle = TEAMS.away.shirt;
  ctx.fillRect(x + 14, y + 30, 12, 12);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('HER', x + 32, y + 37);
  ctx.textAlign = 'center';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText(`${world.score.home}  –  ${world.score.away}`, CENTRE_X, y + 27);
  ctx.textAlign = 'right';
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(text, x + w - 16, y + 19);
  ctx.font = `700 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(halfLabel, x + w - 16, y + 39);
  // Controls hint, bottom left, out of the play.
  ctx.textAlign = 'left';
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('WASD move · SHIFT sprint · J pass · K / click shoot · X tackle · M mute', 16, VIEW.height - 12);
}

function drawPhaseBoard(ctx, world) {
  if (world.phase === 'goal') {
    const scorer = TEAMS[world.lastScorer];
    board(ctx, 'GOAL!', `${scorer.name} score — ${world.score.home} : ${world.score.away}`, PALETTE.gold);
  } else if (world.phase === 'halftime') {
    board(ctx, 'HALF TIME', `${TEAMS.home.short} ${world.score.home} : ${world.score.away} ${TEAMS.away.short} — second half coming up`, '#ffffff');
  } else if (world.phase === 'fulltime') {
    const winner = world.score.home === world.score.away
      ? 'A draw at Fox Park'
      : `${TEAMS[world.score.home > world.score.away ? 'home' : 'away'].name} take the match`;
    board(ctx, 'FULL TIME', `${winner} — ${world.score.home} : ${world.score.away} · press R to play again`, '#ffffff');
  } else if (world.phase === 'title') {
    titleBoard(ctx, world);
  }
}

function board(ctx, big, small, colour) {
  ctx.fillStyle = 'rgba(5, 12, 8, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.font = `900 92px ${FONT}`;
  ctx.fillText(big, CENTRE_X, CENTRE_Y - 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(small, CENTRE_X, CENTRE_Y + 44);
}

function titleBoard(ctx, world) {
  ctx.fillStyle = 'rgba(5, 12, 8, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `900 76px ${FONT}`;
  ctx.fillText('EMBER FOXES', CENTRE_X, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 26px ${FONT}`;
  ctx.fillText('a tiny Sunday-league football match', CENTRE_X, 248);
  ctx.font = `600 19px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const lines = [
    'WASD / arrows — run with the ball',
    'SHIFT — sprint (watch the green stamina bar)',
    'J — pass to a teammate   ·   K or click — shoot at goal',
    'X — tackle   ·   click a teammate — pass to them',
    'Two 60-second halves. Most goals wins. First to the whistle.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, CENTRE_X, 318 + i * 32));
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('Press ENTER to kick off', CENTRE_X, 520);
  if (world.best) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(`Best result so far: ${world.best}`, CENTRE_X, 556);
  }
}

export { CENTRE_X, CENTRE_Y };
