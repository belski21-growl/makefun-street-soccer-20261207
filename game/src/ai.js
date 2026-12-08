// Team AI: small state machine per player — Defend / Support / Attack /
// Receive / Chase / Mark / Shoot / Recover. Believable spacing, no clustering.
import * as THREE from 'three';
import { PITCH_L, PITCH_W, GOAL_HALF } from './stadium.js';
import { formationByKey } from './clubs.js';

const tmp = new THREE.Vector3();

function clampPitch(p, margin = 0.6) {
  p.x = THREE.MathUtils.clamp(p.x, -PITCH_L / 2 + margin, PITCH_L / 2 - margin);
  p.z = THREE.MathUtils.clamp(p.z, -PITCH_W / 2 + margin, PITCH_W / 2 - margin);
}
function dist2D(a, b) { const dx = a.x - b.x, dz = a.z - b.z; return Math.hypot(dx, dz); }

// Formation anchor: where a role stands when the ball is at bx (attack dir = +1 for home).
// R5 item 8: `formation` ('balanced' | 'defensive' | 'attacking') shifts each
// role's x along the attack direction; 'balanced' offsets are all 0, so the
// old shape is exactly preserved. GK has no offset in any formation.
export function formationAnchor(role, teamDir, ballX, ballZ, formation = 'balanced') {
  const t = THREE.MathUtils.clamp(ballX / (PITCH_L / 2), -1, 1) * teamDir; // -1 own half .. 1 attacking
  let a;
  switch (role) {
    // R3(a): GK shadows the ball laterally harder (0.35 -> 0.6) so a 6 m
    // corner is savable sometimes, not automatically a goal. Same lever
    // as the live GK target in decideAI below — one lever, two anchor sites.
    case 'GK': a = { x: -teamDir * (PITCH_L / 2 - 1.6), z: THREE.MathUtils.clamp(ballZ * 0.6, -4, 4) }; break;
    case 'ANCHOR': a = { x: -teamDir * 9 + t * 5, z: -ballZ * 0.2 }; break;
    case 'PLAYMAKER': a = { x: t * 7, z: ballZ * 0.3 }; break;
    case 'WINGER': a = { x: t * 9, z: (ballZ >= 0 ? 1 : -1) * 7 }; break;
    case 'STRIKER': a = { x: teamDir * 10 + t * 5, z: ballZ * 0.35 }; break;
    default: a = { x: 0, z: 0 };
  }
  const off = formationByKey(formation).offsets[role];
  if (off) a.x += off.x * teamDir;
  return a;
}

// Decide one AI player's desired move target + whether it wants the ball.
// ctx: { ball, players (all), me, teamDir, hasBall (player), matchState,
//        formation, strategy }
// R5 item 8 — STRATEGY (ctx.strategy, default 'balanced' = old behaviour):
//   attacking: shoot from further out, a second player presses the carrier,
//     striker makes forward runs more often, support runs a touch faster.
//   defensive: shoot only from close, marking sits tighter goal-side, the
//     striker never leaves shape to run, support holds deeper and slower.
// GK is untouched by strategy (his dive/save tuning stays 4.5 / 0.12 s).
export function decideAI(me, ctx) {
  const { ball, players, teamDir } = ctx;
  const strategy = ctx.strategy || 'balanced';
  const formation = ctx.formation || 'balanced';
  const myTeam = players.filter((p) => p.team === me.team);
  const oppTeam = players.filter((p) => p.team !== me.team);
  const ballPos = ball.pos;
  const iAmClosest = !(me.noTrapT > 0) && myTeam.filter((p) => p.role !== 'GK')
    .every((p) => p === me || dist2D(p.pos, ballPos) >= dist2D(me.pos, ballPos));
  const ballFree = !ball.owner;
  const oppHasBall = ball.owner && ball.owner.team !== me.team;
  const weHaveBall = ball.owner && ball.owner.team === me.team;
  const goalX = teamDir * (PITCH_L / 2);
  const ownGoalX = -teamDir * (PITCH_L / 2);

  let target = null; let state = 'Support'; let wantBall = false; let speedMul = 1;

  if (me.role === 'GK') {
    state = 'Defend';
    // Track ball laterally, stay near goal line; rush out only for a loose ball close by.
    // R3(a): shadow gain 0.4 -> 0.6 (same lever as formationAnchor GK above).
    // NOTE: this is the anchor that actually moves the GK during a live shot —
    // formationAnchor alone never steers him once play starts.
    const dz = THREE.MathUtils.clamp(ballPos.z * 0.6, -GOAL_HALF + 0.6, GOAL_HALF - 0.6);
    target = { x: ownGoalX + teamDir * 1.7, z: dz };
    if (ballFree && dist2D(me.pos, ballPos) < 6 && Math.abs(ballPos.x - ownGoalX) < 8) {
      target = { x: ballPos.x, z: ballPos.z }; state = 'Chase'; wantBall = true; speedMul = 1.15;
    }
    return { target, state, wantBall, speedMul };
  }

  if (ball.owner === me) {
    // I have the ball: dribble toward goal, shoot in range, pass if pressured.
    state = 'Attack';
    const dGoal = Math.hypot(goalX - me.pos.x, 0 - me.pos.z);
    const nearestOpp = Math.min(...oppTeam.map((p) => dist2D(p.pos, me.pos)));
    target = { x: goalX, z: me.pos.z * 0.4 };
    if (me.role === 'WINGER' && Math.abs(me.pos.z) < 5) target.z = Math.sign(me.pos.z || 1) * 7.5;
    // R5 item 8 (strategy) + C(c)(2) (AI shot spam): shoot range by role and
    // strategy — striker 13, others 10; attacking +3, defensive -2. A
    // pressured non-striker passes instead of shooting from range.
    const shootRange = (me.role === 'STRIKER' ? 13 : 10) + (strategy === 'attacking' ? 3 : strategy === 'defensive' ? -2 : 0);
    if (dGoal < shootRange) state = 'Shoot';
    else if (nearestOpp < 2.2 && me.role !== 'STRIKER') state = 'Pass';
    if (state === 'Shoot' && nearestOpp < 2.2 && dGoal > 8 && me.role !== 'STRIKER') state = 'Pass';
    return { target, state, wantBall: false, speedMul: 1 };
  }

  if (weHaveBall) {
    // Support the carrier: spread out, offer a lane, make runs.
    const carrier = ball.owner;
    if (me.state === 'Receive' || dist2D(me.pos, carrier.pos) < 3) {
      const anchor = formationAnchor(me.role, teamDir, ballPos.x, ballPos.z, formation);
      target = { x: anchor.x + (me.role === 'STRIKER' ? 4 * teamDir : 0), z: anchor.z };
      state = 'Support';
    } else {
      const anchor = formationAnchor(me.role, teamDir, ballPos.x, ballPos.z, formation);
      // keep spacing from carrier and teammates
      target = { x: anchor.x, z: anchor.z };
      state = 'Support';
      // R5 item 8: striker forward-run frequency follows strategy.
      const runChance = strategy === 'attacking' ? 0.06 : strategy === 'defensive' ? 0 : 0.02;
      if (me.role === 'STRIKER' && Math.random() < runChance) { target = { x: goalX - teamDir * 5, z: -carrier.pos.z * 0.3 }; state = 'Attack'; }
    }
    // closest teammate chases a loose pass target
    if (ballFree) { target = { x: ballPos.x, z: ballPos.z }; state = 'Chase'; wantBall = iAmClosest; }
    return { target, state, wantBall, speedMul: strategy === 'attacking' ? 1.0 : strategy === 'defensive' ? 0.9 : 0.95 };
  }

  if (oppHasBall) {
    const carrier = ball.owner;
    if (iAmClosest && me.role !== 'STRIKER') {
      target = { x: carrier.pos.x, z: carrier.pos.z }; state = 'Chase'; wantBall = true; speedMul = 1.05;
    } else if (strategy === 'attacking' && me.role !== 'STRIKER' && me.role !== 'GK' && dist2D(me.pos, carrier.pos) < 5) {
      // R5 item 8: attacking strategy sends a SECOND presser at the carrier.
      target = { x: carrier.pos.x, z: carrier.pos.z }; state = 'Chase'; wantBall = true; speedMul = 1.05;
    } else if (me.role === 'ANCHOR') {
      target = { x: ownGoalX + teamDir * 8, z: carrier.pos.z * 0.5 }; state = 'Mark';
    } else {
      // mark nearest opponent, stay goal-side (defensive sits tighter: 0.30)
      let nearest = oppTeam[0]; let best = Infinity;
      for (const o of oppTeam) { const d = dist2D(o.pos, me.pos); if (d < best) { best = d; nearest = o; } }
      tmp.set(nearest.pos.x, 0, nearest.pos.z);
      const gx = ownGoalX;
      const markTight = strategy === 'defensive' ? 0.30 : 0.18;
      const mx = nearest.pos.x + (gx - nearest.pos.x) * markTight;
      const mz = nearest.pos.z + (0 - nearest.pos.z) * markTight;
      target = { x: mx, z: mz }; state = 'Mark';
    }
    return { target, state, wantBall, speedMul: 1 };
  }

  // Loose ball: closest player chases, others take formation shape.
  // A pass in flight belongs to its target: non-targets hold shape.
  if (ballFree) {
    // The pass target always chases its own pass; non-targets hold shape.
    if (ball.targetPlayer === me) {
      return { target: { x: ballPos.x, z: ballPos.z }, state: 'Chase', wantBall: true, speedMul: 1.1 };
    }
    if (ball.targetPlayer && ball.targetPlayer.team === me.team) {
      const a = formationAnchor(me.role, teamDir, ballPos.x, ballPos.z, formation);
      return { target: a, state: 'Support', wantBall: false, speedMul: 0.9 };
    }
    if (iAmClosest) { target = { x: ballPos.x, z: ballPos.z }; state = 'Chase'; wantBall = true; speedMul = 1.1; }
    else { const a = formationAnchor(me.role, teamDir, ballPos.x, ballPos.z, formation); target = a; state = 'Recover'; }
    return { target, state, wantBall, speedMul };
  }
  const a = formationAnchor(me.role, teamDir, ballPos.x, ballPos.z, formation);
  return { target: a, state: 'Recover', wantBall: false, speedMul: 0.9 };
}

// Move a player toward a target with acceleration + separation from neighbours.
// R5 item 8: p.condFactor (1.00 fresh -> 0.72 exhausted) scales top speed,
// so a tired player is genuinely slower, AI and human alike.
export function steerPlayer(p, target, dt, speedMul = 1) {
  const dx = target.x - p.pos.x, dz = target.z - p.pos.z;
  const d = Math.hypot(dx, dz);
  const maxSpeed = p.topSpeed * speedMul * (p.stamina < 20 ? 0.8 : 1) * (p.condFactor ?? 1);
  if (d > 0.25) {
    const want = Math.min(maxSpeed, d * 2.2);
    const ax = (dx / d) * want, az = (dz / d) * want;
    p.vel.x += (ax - p.vel.x) * Math.min(1, dt * 6);
    p.vel.z += (az - p.vel.z) * Math.min(1, dt * 6);
  } else {
    p.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
  }
  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
  clampPitch(p.pos);
  p.speed = Math.hypot(p.vel.x, p.vel.z);
  if (p.speed > 0.4) p.facing = Math.atan2(p.vel.x, p.vel.z);
}

// Push overlapping players apart so they never stack.
export function separate(players) {
  for (let i = 0; i < players.length; i++) for (let j = i + 1; j < players.length; j++) {
    const a = players[i], b = players[j];
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.01 && d < 0.85) {
      const push = (0.85 - d) / 2, nx = dx / d, nz = dz / d;
      a.pos.x -= nx * push; a.pos.z -= nz * push;
      b.pos.x += nx * push; b.pos.z += nz * push;
      clampPitch(a.pos); clampPitch(b.pos);
    }
  }
}

export { clampPitch, dist2D };
