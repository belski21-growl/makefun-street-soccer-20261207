// Neon Rooftop Legends — bootstrap, render loop, controls, shooting/passing,
// goalkeeper saves, abilities, camera and debug hooks (?shot, ?auto, ?quick).
import * as THREE from 'three';
import { CLUBS, ROLES, lineupFor } from './clubs.js';
import { buildStadium, BurstParticles, PITCH_L, PITCH_W, GOAL_HALF } from './stadium.js';
import { buildPlayerMesh, animatePlayer } from './players.js';
import { makeBall, Ball } from './ball.js';
import { decideAI, steerPlayer, separate, dist2D, formationAnchor } from './ai.js';
import { Match, MATCH_SECONDS } from './match.js';
import { Input } from './input.js';
import { UI } from './ui.js';
import { SoundBank } from './audio.js';

const params = new URLSearchParams(location.search);
const DEBUG_SHOT = params.get('shot') || '';
const AUTO_DEMO = params.get('auto') === '1';
const QUICK = parseInt(params.get('quick') || '0', 10); // quick match length in seconds, 0 = full 3:00

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050816);
scene.fog = new THREE.Fog(0x050816, 55, 130);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 300);

scene.add(new THREE.AmbientLight(0x8899bb, 0.85));
const moon = new THREE.DirectionalLight(0xbfd4ff, 1.1);
moon.position.set(18, 30, 12); moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
moon.shadow.camera.left = -30; moon.shadow.camera.right = 30;
moon.shadow.camera.top = 30; moon.shadow.camera.bottom = -30;
scene.add(moon);
const neonCyan = new THREE.PointLight(0x00e5ff, 260, 40, 1.8); neonCyan.position.set(0, 6, -12); scene.add(neonCyan);
const neonOrange = new THREE.PointLight(0xff8c1a, 220, 40, 1.8); neonOrange.position.set(0, 6, 12); scene.add(neonOrange);

buildStadium(scene);
const particles = new BurstParticles(scene);
const sounds = new SoundBank();

const ballMesh = makeBall(); scene.add(ballMesh);
const ball = new Ball(ballMesh);

// ---- teams ----
let homeClub = CLUBS[0], awayClub = CLUBS[6];
let players = [];
let controlled = null;
let autoDemo = AUTO_DEMO;

function makeTeams() {
  for (const p of players) scene.remove(p.mesh);
  players = [];
  const mk = (club, clubIndex, team, dir) => {
    const lineup = lineupFor(clubIndex);
    return lineup.map((slot, i) => {
      const role = ROLES[i];
      const mesh = buildPlayerMesh(club, role, slot.name, clubIndex * 5 + i);
      scene.add(mesh);
      const traits = club.traits;
      const p = {
        team, role: role.key, roleName: role.name, roleNumber: role.number,
        name: slot.name, abilityName: role.ability, club,
        pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(),
        facing: dir > 0 ? Math.PI / 2 : -Math.PI / 2, speed: 0,
        topSpeed: 7.2 * (traits.speed || 1) * (role.key === 'WINGER' ? 1.08 : role.key === 'GK' ? 0.9 : 1),
        stamina: 100, controlled: false, state: 'Recover',
        abilityT: 0, abilityCd: 0, recoverT: 0, dive: 0, mesh,
      };
      players.push(p);
      return p;
    });
  };
  mk(homeClub, CLUBS.indexOf(homeClub), 'home', 1);
  mk(awayClub, CLUBS.indexOf(awayClub), 'away', -1);
}
makeTeams();

const match = new Match((type, data) => {
  if (type === 'banner') ui.setBanner(data.text, data.cls);
  if (type === 'toast') ui.toast(data.text);
  if (type === 'goal') {
    sounds.goal();
    particles.burst(ball.pos.x, 2, ball.pos.z, data.team === 'home' ? 0x00e5ff : 0xff8c1a, 8);
    ui.setScoreboard(homeClub, awayClub, match.scoreHome, match.scoreAway, match.clockText());
  }
  if (type === 'kickoff') sounds.whistle(1);
  if (type === 'fulltime') { sounds.whistle(3); ui.showResults(match); }
});
// Spread the formation for the menu backdrop (players start at the centre otherwise).
match.resetPositions(players, ball, 'home');

const ui = new UI({
  onSound: (n) => { if (n === 'click') sounds.click(); },
  onStartMatch: (hi, ai) => {
    homeClub = CLUBS[hi]; awayClub = CLUBS[ai];
    makeTeams();
    startMatch();
  },
  onResume: () => { match.resume(); ui.show(null); },
  onQuitToMenu: (staySelect) => { match.state = 'menu'; if (!staySelect) ui.show('menu'); },
  onRematch: () => { makeTeams(); startMatch(); },
  onVolume: (k, v) => sounds.setVolumes({ [k]: v }),
  onQuality: (q) => {
    renderer.shadowMap.enabled = q === 'high';
    renderer.setPixelRatio(q === 'high' ? Math.min(devicePixelRatio, 2) : 1);
  },
  onAutoDemo: (v) => { autoDemo = v; },
});

const input = new Input(canvas);
input.onPause = () => {
  if (match.state === 'playing' || match.state === 'kickoff') { match.pause(); ui.show('pause'); }
  else if (match.state === 'paused') { match.resume(); ui.show(null); }
};

function startMatch() {
  match.startMatch(homeClub, awayClub);
  if (QUICK > 0) match.clock = QUICK;
  match.resetPositions(players, ball, 'home');
  setControlled(players.find((p) => p.team === 'home' && p.role === 'STRIKER'));
  sounds.ensure(); sounds.startCrowd();
  ui.show(null);
  ui.setScoreboard(homeClub, awayClub, 0, 0, match.clockText());
  ui.toast(`${homeClub.name} vs ${awayClub.name} — ${ui.lineupText(CLUBS.indexOf(homeClub)).split('\n')[0]}`);
}

function setControlled(p) {
  if (controlled) { controlled.controlled = false; controlled.mesh.userData.ring.visible = false; }
  controlled = p;
  if (p) { p.controlled = true; p.mesh.userData.ring.visible = true; }
}

// ---- actions ----
function aimDirection(from, fallbackDir) {
  // Mouse aim: raycast pointer onto the pitch plane once the mouse has moved;
  // before that, aim at the opponent goal (screen-centre raycast would aim backwards).
  if (!input.pointerMoved) return fallbackDir;
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(input.pointer.x * 2 - 1, -(input.pointer.y * 2 - 1)), camera);
  const t = -ray.ray.origin.y / ray.ray.direction.y;
  if (t > 0) {
    const hit = ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
    const d = new THREE.Vector3(hit.x - from.pos.x, 0, hit.z - from.pos.z);
    if (d.lengthSq() > 0.5) return d.normalize();
  }
  return fallbackDir;
}

function doPass(p) {
  if (ball.owner !== p) return false;
  const dir = p.team === 'home' ? 1 : -1;
  const goalDir = new THREE.Vector3(dir, 0, 0);
  const aim = aimDirection(p, goalDir);
  let best = null, bestScore = -Infinity;
  for (const t of players) {
    if (t.team !== p.team || t === p || t.role === 'GK') continue; // never pass back to the GK
    const to = new THREE.Vector3(t.pos.x - p.pos.x, 0, t.pos.z - p.pos.z);
    const d = to.length(); if (d < 1 || d > 26) continue;
    to.normalize();
    const align = to.dot(aim);
    const forward = to.dot(goalDir);
    const score = align * 2 + forward * 0.7 - d * 0.02 + (t.role === 'STRIKER' ? 0.25 : 0);
    if (score > bestScore) { bestScore = score; best = t; }
  }
  if (!best) return false;
  const lead = best.pos.clone().addScaledVector(best.vel, 0.35);
  const to = lead.clone().sub(p.pos); to.y = 0;
  const d = to.length();
  const err = p.abilityT > 0 && p.role === 'PLAYMAKER' ? 0 : 0.06;
  to.normalize();
  to.x += (Math.random() - 0.5) * err * 2; to.z += (Math.random() - 0.5) * err * 2;
  ball.kick(to, Math.min(16, 7 + d * 0.55), p.team);
  ball.targetPlayer = best; best.state = 'Receive';
  p.noTrapT = 0.7; // passer cannot instantly re-trap their own pass
  if (p.team === 'home') match.passesHome++; else match.passesAway++;
  sounds.pass();
  return true;
}

function doShoot(p, powerMul = 1) {
  if (ball.owner !== p) return false;
  const dir = p.team === 'home' ? 1 : -1;
  const goalX = dir * (PITCH_L / 2);
  const dGoal = Math.hypot(goalX - p.pos.x, p.pos.z);
  const spread = THREE.MathUtils.clamp(dGoal * 0.02, 0.05, 0.35) * (p.abilityT > 0 && p.role === 'STRIKER' ? 0.5 : 1);
  const aimZ = THREE.MathUtils.clamp(p.pos.z * 0.25 + (Math.random() - 0.5) * GOAL_HALF, -GOAL_HALF + 0.5, GOAL_HALF - 0.5);
  const to = new THREE.Vector3(goalX - p.pos.x, 0, aimZ - p.pos.z).normalize();
  to.x += (Math.random() - 0.5) * spread; to.z += (Math.random() - 0.5) * spread; to.normalize();
  const power = Math.min(24, (13 + dGoal * 0.45) * powerMul * (p.abilityT > 0 && p.role === 'STRIKER' ? 1.3 : 1));
  ball.kick(to, power, p.team);
  if (p.team === 'home') match.shotsHome++; else match.shotsAway++;
  sounds.kick();
  particles.burst(p.pos.x, 0.4, p.pos.z, 0xffffff, 2.5);
  return true;
}

function doTackle(p) {
  if (p.recoverT > 0) return;
  const carrier = ball.owner;
  if (!carrier || carrier.team === p.team) { p.recoverT = 0.5; return; }
  const d = dist2D(p.pos, carrier.pos);
  if (d < 1.5) {
    const shielded = carrier.abilityT > 0 && carrier.role === 'ANCHOR';
    if (!shielded && Math.random() < 0.62) {
      ball.owner = p; ball.lastTouch = p.team;
      sounds.kick();
      p.recoverT = 0.3;
    } else { p.recoverT = 0.9; }
  } else { p.recoverT = 0.6; }
}

function doAbility(p) {
  if (!p || p.abilityCd > 0 || p.abilityT > 0) return;
  p.abilityT = 3; p.abilityCd = 8;
  p.mesh.userData.glow.material.opacity = 0.9;
  sounds.tone(520, 0.25, 'triangle', 0.18, 880);
}

// Goalkeeper save: fast ball heading at a goal near the line.
function gkSaveCheck(dt) {
  if (ball.owner) return;
  const speed = ball.vel.length();
  if (speed < 9) return;
  for (const gk of players.filter((p) => p.role === 'GK' && !p.frozen)) {
    const dir = gk.team === 'home' ? -1 : 1; // ball moves toward gk's goal at x = dir*20
    const goalX = dir * (PITCH_L / 2);
    if (Math.sign(ball.vel.x) !== dir) continue;
    if (Math.abs(ball.pos.x - goalX) > 7) continue;
    if (Math.abs(ball.pos.z) > GOAL_HALF + 1.5) continue;
    // predicted z at the goal line
    const tHit = (goalX - ball.pos.x) / ball.vel.x;
    if (tHit < 0 || tHit > 0.9) continue;
    const zAtLine = ball.pos.z + ball.vel.z * tHit;
    const reach = 1.5 + (gk.abilityT > 0 ? 0.9 : 0);
    if (Math.abs(gk.pos.z - zAtLine) < reach && Math.abs(gk.pos.x - goalX) < 4) {
      // SAVE — parry wide, never straight back into play
      const side = zAtLine >= 0 ? 1 : -1;
      ball.vel.set(-dir * (5 + Math.random() * 3), 0, side * (6 + Math.random() * 4));
      ball.lastTouch = gk.team;
      gk.dive = side * (zAtLine >= gk.pos.z ? 1 : -1);
      gk.diveT = 0.55;
      sounds.save();
      particles.burst(ball.pos.x, 1, ball.pos.z, 0x00e5ff, 4);
      ui.toast(`${gk.name} — GREAT SAVE!`);
    }
  }
}

function ballPickup() {
  if (ball.owner) return;
  const speed = ball.vel.length();
  let best = null, bestD = Infinity;
  for (const p of players) {
    if (p.recoverT > 0 || p.noTrapT > 0) continue;
    const d = dist2D(p.pos, ball.pos);
    const trapRange = ball.targetPlayer === p ? 1.3 : 0.75;
    if (d < trapRange && speed < (ball.targetPlayer === p ? 13 : 8) && d < bestD) { best = p; bestD = d; }
  }
  if (best) {
    ball.owner = best; ball.lastTouch = best.team; ball.targetPlayer = null;
    if (best.role === 'GK') sounds.save();
  }
}

// ---- per-frame player update ----
function updatePlayer(p, dt) {
  if (p.frozen) { animatePlayer(p.mesh, 0, dt); return; }
  if (p.recoverT > 0) p.recoverT -= dt;
  if (p.noTrapT > 0) p.noTrapT -= dt;
  if (p.abilityT > 0) { p.abilityT -= dt; if (p.abilityT <= 0) p.mesh.userData.glow.material.opacity = 0; }
  if (p.abilityCd > 0) p.abilityCd -= dt;
  if (p.diveT > 0) { p.diveT -= dt; if (p.diveT <= 0) p.dive = 0; }
  // stamina
  const sprinting = p.controlled && input.sprint && p.speed > 3;
  p.stamina = THREE.MathUtils.clamp(p.stamina + (sprinting ? -22 : 12) * dt, 0, 100);

  const isUser = p.controlled && !autoDemo && match.state === 'playing';
  if (isUser) {
    const mv = input.moveVec();
    // camera-relative: W = up-screen (toward -X/-Z diagonal), D = right-screen
    const fx = -0.52, fz = -0.85, rx = 0.85, rz = -0.52;
    const wx = fx * -mv.z + rx * mv.x, wz = fz * -mv.z + rz * mv.x;
    const want = Math.hypot(wx, wz);
    const sprintMul = input.sprint && p.stamina > 5 ? 1.32 : 1;
    const burstMul = p.abilityT > 0 && p.role === 'WINGER' ? 1.35 : 1;
    const maxSpeed = p.topSpeed * sprintMul * burstMul * (p.recoverT > 0 ? 0.45 : 1);
    if (want > 0.05) {
      p.vel.x += ((wx / want) * maxSpeed - p.vel.x) * Math.min(1, dt * 8);
      p.vel.z += ((wz / want) * maxSpeed - p.vel.z) * Math.min(1, dt * 8);
      p.facing = Math.atan2(p.vel.x, p.vel.z);
    } else {
      p.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
    }
    p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt;
    if (p.pos.x > PITCH_L / 2 - 0.6) p.pos.x = PITCH_L / 2 - 0.6;
    if (p.pos.x < -PITCH_L / 2 + 0.6) p.pos.x = -PITCH_L / 2 + 0.6;
    if (p.pos.z > PITCH_W / 2 - 0.6) p.pos.z = PITCH_W / 2 - 0.6;
    if (p.pos.z < -PITCH_W / 2 + 0.6) p.pos.z = -PITCH_W / 2 + 0.6;
    p.speed = Math.hypot(p.vel.x, p.vel.z);
    // actions (edge-triggered)
    if (input.take('KeyJ')) doPass(p);
    if (input.take('KeyK')) doShoot(p);
    if (input.take('KeyL')) doTackle(p);
    if (input.take('Space')) doAbility(p);
    if (input.take('KeyQ')) {
      let best = null, bd = Infinity;
      for (const t of players) {
        if (t.team !== 'home' || t === p || t.role === 'GK') continue;
        const d = dist2D(t.pos, ball.pos);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) { setControlled(best); ui.toast(`Now controlling ${best.name} — ${best.roleName}`); }
    }
    const m = input.consumeMouse();
    if (m.pass) doPass(p);
    if (m.shoot) doShoot(p);
  } else {
    // AI (teammates, opponents, and the user player in demo mode)
    const dec = decideAI(p, { ball, players, teamDir: p.team === 'home' ? 1 : -1 });
    p.state = dec.state;
    if (ball.owner === p) {
      if (dec.state === 'Shoot') doShoot(p);
      else if (dec.state === 'Pass') doPass(p);
      else steerPlayer(p, dec.target, dt, dec.speedMul * (p.abilityT > 0 && p.role === 'WINGER' ? 1.3 : 1));
      // AI carrier dribbles: keep ball glued via ball.owner
    } else {
      steerPlayer(p, dec.target, dt, dec.speedMul);
      if (dec.wantBall && ball.owner && ball.owner.team !== p.team && dist2D(p.pos, ball.owner.pos) < 1.4 && p.recoverT <= 0) doTackle(p);
      // AI GK ability: reflex when a shot is incoming
      if (p.role === 'GK' && ball.vel.length() > 10 && p.abilityCd <= 0) doAbility(p);
    }
  }
  p.mesh.position.set(p.pos.x, 0, p.pos.z);
  p.mesh.rotation.y = p.facing;
  const celebrating = match.state === 'goal' && p.team === match.lastScorer && p.role !== 'GK';
  animatePlayer(p.mesh, p.speed, dt, celebrating, p.diveT > 0 ? p.dive : 0);
}

// ---- camera ----
const camBase = new THREE.Vector3(15, 25, 27);
const camTarget = new THREE.Vector3();
function updateCamera(dt) {
  const close = DEBUG_SHOT === 'active';
  const base = close ? new THREE.Vector3(9, 17, 19) : camBase;
  const bx = THREE.MathUtils.clamp(ball.pos.x * 0.14, -3, 3);
  const bz = THREE.MathUtils.clamp(ball.pos.z * 0.12, -2, 2);
  camera.position.lerp(new THREE.Vector3(base.x + bx, base.y, base.z + bz), Math.min(1, dt * 2));
  camTarget.lerp(new THREE.Vector3(ball.pos.x * 0.15, 0, ball.pos.z * 0.1), Math.min(1, dt * 3));
  camera.lookAt(camTarget);
}

// ---- main loop ----
const clock = new THREE.Clock();
let frames = 0;
let minimapT = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  frames++;
  if (match.state === 'playing' || match.state === 'kickoff' || match.state === 'goal') {
    if (match.state === 'playing') {
      for (const p of players) updatePlayer(p, dt);
      separate(players);
      gkSaveCheck(dt);
      ballPickup();
      const ev = ball.step(dt);
      if (ev === 'home-goal') match.goalScored('away', players, ball);
      else if (ev === 'away-goal') match.goalScored('home', players, ball);
      else if (ev === 'touch' || ev === 'goalline') match.outOfBounds(ev, ball, players);
      match.update(dt, players, ball);
    } else if (match.state === 'kickoff') {
      match.update(dt, players, ball);
      for (const p of players) animatePlayer(p.mesh, 0, dt);
    } else if (match.state === 'goal') {
      match.update(dt, players, ball);
      for (const p of players) {
        const celebrating = p.team === match.lastScorer && p.role !== 'GK';
        animatePlayer(p.mesh, 0, dt, celebrating, 0);
      }
      particles.update(dt);
    }
    ui.setScoreboard(homeClub, awayClub, match.scoreHome, match.scoreAway, match.clockText());
    ui.setPlayerPanel(controlled, homeClub);
    minimapT -= dt;
    if (minimapT <= 0) { minimapT = 0.12; ui.drawMinimap(players, ball); }
  }
  if (match.state === 'menu' || match.state === 'select') {
    // gentle idle orbit behind the menu so the arena is alive
    const t = clock.elapsedTime * 0.05;
    camera.position.set(Math.sin(t) * 26, 20 + Math.sin(t * 0.7) * 2, Math.cos(t) * 26);
    camera.lookAt(0, 0, 0);
    for (const p of players) animatePlayer(p.mesh, 0, dt);
  }
  updateCamera(dt);
  renderer.render(scene, camera);
  input.endFrame();
  if (frames === 5) onReady();
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// ---- debug / screenshot hooks ----
function onReady() {
  window.__game = {
    get state() { return match.state; },
    get score() { return [match.scoreHome, match.scoreAway]; },
    get clock() { return match.clockText(); },
    get playerCount() { return players.length; },
    get controlled() { return controlled ? controlled.name : null; },
    get ballOwner() { return ball.owner ? ball.owner.name : null; },
    get ballPos() { return [ball.pos.x.toFixed(1), ball.pos.z.toFixed(1)]; },
  };
  // Test hooks (used by the local Playwright probes, not by gameplay).
  window.__test = {
    forceShot() {
      const s = players.find((p) => p.team === 'home' && p.role === 'STRIKER');
      s.pos.set(14, 0, 0); s.vel.set(0, 0, 0); s.mesh.position.set(14, 0, 0);
      ball.owner = s; ball.lastTouch = 'home';
      ball.pos.set(14, 0.34, 0); // shot starts at the shooter's feet
      return doShoot(s);
    },
    forcePass() { const o = ball.owner; return o ? doPass(o) : false; },
    forceGoal() {
      // Deterministic goal test: freeze the away GK out of the way, then shoot.
      const gk = players.find((p) => p.team === 'away' && p.role === 'GK');
      gk.pos.set(19, 0, 9); gk.mesh.position.set(19, 0, 9); gk.frozen = true;
      return this.forceShot();
    },
    get ballOwner() { return ball.owner ? ball.owner.name : null; },
    get ballSpeed() { return +ball.vel.length().toFixed(2); },
  };
  if (DEBUG_SHOT === 'select') { ui.show('select'); window.__shotReady = true; return; }
  if (DEBUG_SHOT === 'menu') { ui.show('menu'); window.__shotReady = true; return; }
  if (DEBUG_SHOT === 'play' || DEBUG_SHOT === 'active' || DEBUG_SHOT === 'goal' || DEBUG_SHOT === 'fulltime') {
    // Demo mode by default for screenshots; an explicit ?auto=0 keeps user control.
    autoDemo = params.has('auto') ? AUTO_DEMO : true;
    startMatch();
    match.state = 'playing';
    match.kickoffT = 0;
    ui.setBanner('', '');
    // Midfield action for the cover: spread both teams around a ball at (6, 2)
    // instead of the bunched kick-off shape.
    match.resetPositions(players, ball, 'home');
    for (const p of players) {
      const a = formationAnchor(p.role, p.team === 'home' ? 1 : -1, 6, 2);
      p.pos.set(a.x, 0, a.z);
      p.mesh.position.set(a.x, 0, a.z);
    }
    const pm = players.find((p) => p.team === 'home' && p.role === 'PLAYMAKER');
    pm.pos.set(6, 0, 2); pm.mesh.position.set(6, 0, 2);
    ball.owner = pm; ball.lastTouch = 'home';
    if (DEBUG_SHOT === 'goal') {
      match.scoreHome = 1;
      match.state = 'goal'; match.celebrationT = 60;
      match.lastScorer = 'home';
      ui.setBanner('GOAL!', 'goal');
      ui.setScoreboard(homeClub, awayClub, 1, 0, match.clockText());
      particles.burst(14, 2, 0, 0x00e5ff, 8);
    }
    if (DEBUG_SHOT === 'fulltime') {
      match.clock = 0; match.state = 'fulltime';
      ui.setScoreboard(homeClub, awayClub, 2, 1, '00:00');
      match.scoreHome = 2; match.scoreAway = 1;
      match.shotsHome = 4; match.shotsAway = 3; match.passesHome = 14; match.passesAway = 11;
      ui.showResults(match);
    }
    window.__shotReady = true;
    return;
  }
  window.__shotReady = true;
}
