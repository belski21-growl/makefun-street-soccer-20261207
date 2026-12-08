// Neon Rooftop Legends — bootstrap, render loop, controls, shooting/passing,
// goalkeeper saves, abilities, camera and debug hooks (?shot, ?auto, ?quick).
import * as THREE from 'three';
import { CLUBS, ROLES, lineupFor, playerStats, formationByKey, strategyByKey } from './clubs.js';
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

const stadiumGroup = buildStadium(scene);
const crowd = stadiumGroup.userData.crowd; // street-gang spectators (G4)
const particles = new BurstParticles(scene);
const sounds = new SoundBank();

const ballMesh = makeBall(); scene.add(ballMesh);
const ball = new Ball(ballMesh);

// Ball trail (G16, R4): TWO Points clouds sharing one rebuilt position
// attribute — a bright white core + a wider cyan halo. Per
// threejs-particle-system 1.0.0 (GPU Points + size attenuation): a
// LineBasicMaterial is ALWAYS 1 px in WebGL (linewidth is ignored), so a
// line can never read thicker in a still — points with world-size attenuation
// are the fix, not a wider linewidth.
const TRAIL_N = 24;
const trailPts = [];
const trailGeo = new THREE.BufferGeometry();
// Round soft sprite (radial gradient) so the points read as glowing dots,
// not the hard squares PointsMaterial draws without a map — per
// threejs-particle-system 1.0.0 (round points via gl_PointCoord discard;
// the map is the PointsMaterial equivalent).
const trailSprite = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const trailCore = new THREE.Points(trailGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, map: trailSprite }));
const trailHalo = new THREE.Points(trailGeo, new THREE.PointsMaterial({ color: 0x00e5ff, size: 0.62, sizeAttenuation: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, map: trailSprite }));
trailCore.frustumCulled = false; trailHalo.frustumCulled = false;
scene.add(trailCore); scene.add(trailHalo);
function updateTrail(dt) {
  // M2(d): freeze the trail once play stops — during the goal celebration the
  // old code kept pushing the (frozen) ball pos every frame, shifting the
  // flight path out of the 24-point buffer until only a dot was left.
  if (match.state !== 'playing') return;
  if (!ball.owner && ball.vel.length() > 8) {
    trailPts.push(ball.pos.clone());
    if (trailPts.length > TRAIL_N) trailPts.shift();
  } else if (trailPts.length) {
    trailPts.shift();
  }
  // NOTE: do NOT use trailGeo.setFromPoints here — vendored three r170's
  // BufferGeometry.setFromPoints REUSES the existing position attribute and
  // never grows it: the first call runs with trailPts empty (ball owned at
  // kick-off), creating a 0-vertex attribute, and every later call updates
  // 0 vertices. The trail therefore NEVER rendered in any round (Goldfish
  // r3: "trail tidak terlihat di satu pun still" — this is why). Rebuild the
  // attribute each frame instead (<=24 points, negligible cost).
  const pos = new Float32Array(trailPts.length * 3);
  for (let i = 0; i < trailPts.length; i++) {
    pos[i * 3] = trailPts[i].x; pos[i * 3 + 1] = trailPts[i].y; pos[i * 3 + 2] = trailPts[i].z;
  }
  trailGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
}

// ---- teams ----
// R5 item 8: per-team tactics picked on the select screen (home = your club;
// away stays balanced unless a test hook changes it).
let homeClub = CLUBS[0], awayClub = CLUBS[6];
const teamSettings = {
  home: { formation: 'balanced', strategy: 'balanced' },
  away: { formation: 'balanced', strategy: 'balanced' },
};
// R5 C(c): cheap counters for the playtest findings (tackle success, wide shots).
const stats = { tackles: 0, tackleWon: 0, shotsWide: 0, goalline: 0, touch: 0 };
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
      const pStats = playerStats(club, role.key);
      const p = {
        team, role: role.key, roleName: role.name, roleNumber: role.number,
        name: slot.name, abilityName: role.ability, club,
        stats: pStats, condition: 100, condFactor: 1,
        pos: new THREE.Vector3(0, 0, 0), vel: new THREE.Vector3(),
        facing: dir > 0 ? Math.PI / 2 : -Math.PI / 2, speed: 0,
        // R5 item 8: top speed now comes from the player's own speed stat
        // (6.0 + speed*0.02, x role factor) — old band preserved within ~1%
        // (Rio striker 7.64 vs 7.70 before), but a fast winger is now
        // measurably faster than a slow anchor of the same club.
        topSpeed: (6.0 + pStats.speed * 0.02) * (role.key === 'WINGER' ? 1.08 : role.key === 'GK' ? 1.1 : 1),
        stamina: 100, controlled: false, state: 'Recover',
        abilityT: 0, abilityCd: 0, recoverT: 0, dive: 0, diveT: 0, diveZ: undefined, mesh,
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
    crowd?.celebrate(); // spectators jump (G4)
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
  onFormation: (key) => { teamSettings.home.formation = formationByKey(key).key; },
  onStrategy: (key) => { teamSettings.home.strategy = strategyByKey(key).key; },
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
// R4: HUD camera button (same cycle as KeyC — player-chosen angle, gameplay).
const camBtn = document.getElementById('cam-btn');
if (camBtn) camBtn.addEventListener('click', () => cycleCamera());

const input = new Input(canvas);
input.onPause = () => {
  if (match.state === 'playing' || match.state === 'kickoff') { match.pause(); ui.show('pause'); }
  else if (match.state === 'paused') { match.resume(); ui.show(null); }
};

function startMatch() {
  match.startMatch(homeClub, awayClub, teamSettings);
  if (QUICK > 0) match.clock = QUICK;
  match.resetPositions(players, ball, 'home', true); // fresh condition at kick-off
  setControlled(players.find((p) => p.team === 'home' && p.role === 'STRIKER'));
  sounds.ensure(); sounds.startCrowd();
  ui.show(null);
  ui.setScoreboard(homeClub, awayClub, 0, 0, match.clockText());
  const f = formationByKey(teamSettings.home.formation), s = strategyByKey(teamSettings.home.strategy);
  ui.toast(`${homeClub.name} vs ${awayClub.name} — ${f.name} ${f.shape} · ${s.name}`);
}

function setControlled(p) {
  if (controlled) { controlled.controlled = false; controlled.mesh.userData.ring.visible = false; }
  controlled = p;
  if (p) { p.controlled = true; p.mesh.userData.ring.visible = true; }
}

// ---- actions ----
// Test-only aimed-shot override: __test.forceShotAt(z) sets this once; the
// next doShoot uses it as aimZ (same clamp as mouse aim) then clears it.
// Gameplay never sets it — mouse aim (aimDirection) is the real path.
let debugAimZ = null;
// Timestamp (performance.now) of the last shot — GK reaction delay (M1).
let lastShotAt = -Infinity;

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
  const powerShot = p.abilityT > 0 && p.role === 'STRIKER';
  // M1(a): aim with the mouse — project the aim ray onto the goal line so
  // aimZ is the player's choice, not a centre-biased random roll. Keyboard
  // only (mouse never moved) keeps the old fallback placement.
  const goalDir = new THREE.Vector3(dir, 0, 0);
  const aim = aimDirection(p, goalDir);
  const aimed = input.pointerMoved || debugAimZ !== null;
  let aimZ;
  if (debugAimZ !== null) {
    aimZ = THREE.MathUtils.clamp(debugAimZ, -GOAL_HALF + 0.5, GOAL_HALF - 0.5);
    debugAimZ = null;
  } else if (input.pointerMoved && aim.x * dir > 0.3) {
    const t = (goalX - p.pos.x) / aim.x;
    aimZ = THREE.MathUtils.clamp(p.pos.z + aim.z * t, -GOAL_HALF + 0.5, GOAL_HALF - 0.5);
  } else {
    aimZ = THREE.MathUtils.clamp(p.pos.z * 0.25 + (Math.random() - 0.5) * GOAL_HALF, -GOAL_HALF + 0.5, GOAL_HALF - 0.5);
  }
  // M1(c): Power Shot (Striker ability) picks a CORNER — the old code shrank
  // the spread 0.5x, which pushed shots central and made them EASIER to save.
  if (powerShot) aimZ = Math.sign(aimZ || 1) * (GOAL_HALF - 0.5);
  // R5 C(c)(1): shots CAN miss now. Aimed shots (mouse, or a test-forced
  // aimZ — so the 6 m GK corner/centre metrics are untouched) never miss;
  // an unaimed shot from over 18 m goes wide 25% of the time, which is what
  // produces goal kicks / corners. AI carriers shoot from <=16 m, so AI
  // behaviour is unchanged too.
  if (!aimed && !powerShot && dGoal > 18 && Math.random() < 0.25) {
    aimZ = (Math.random() < 0.5 ? -1 : 1) * (GOAL_HALF + 0.4 + Math.random() * 0.8);
    stats.shotsWide++;
  }
  // Aimed shots are precise (small spread); unaimed shots keep the old error.
  const spread = THREE.MathUtils.clamp(dGoal * 0.02, 0.05, 0.35) * (aimed ? 0.35 : 1);
  const to = new THREE.Vector3(goalX - p.pos.x, 0, aimZ - p.pos.z).normalize();
  to.x += (Math.random() - 0.5) * spread; to.z += (Math.random() - 0.5) * spread; to.normalize();
  // R5 item 8: a tired shooter hits it softer (condition 100 -> 1.00, 0 -> 0.85).
  const power = Math.min(24, (13 + dGoal * 0.45) * powerMul * (powerShot ? 1.3 : 1) * (0.85 + 0.15 * (p.condition / 100)));
  // M2(c): shots rise more — vy 2.8-4.2 (was 2.2-3.5). Measured peak
  // ~1.08 m from 6 m, ~1.23 m from 12 m (ball.step integrates y twice, so
  // the arc is higher than vy^2/2g); still ~0.5 m at the goal line from
  // 6 m, well under the 2.6 crossbar. Passes stay flat (vy = 0 in doPass).
  const vy = 2.8 + Math.min(1.4, dGoal * 0.05);
  ball.kick(to, power, p.team, vy);
  lastShotAt = gameTime; // GK reaction-delay window starts here (game-time, R4)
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
  if (d < 1.6) {
    // R5 C(c)(3): tackle was 62% @ 1.5 m and carriers kept the ball through
    // 3-4 straight tackles — now 72% @ 1.6 m. Still a coin flip, not a steal
    // button; GK tuning and the 6 m corner metric are untouched.
    stats.tackles++;
    const shielded = carrier.abilityT > 0 && carrier.role === 'ANCHOR';
    if (!shielded && Math.random() < 0.72) {
      stats.tackleWon++;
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
// M1(b): the GK does not react instantly — no save inside 0.12 s of the shot
// (was 0.20 s; R4: he reads a beat faster), and his reach is 1.1 m
// (+0.4 ability). R4 DIVE (M1 fix): the old gain lever only moved his
// *target* — he still only walked 0.8-1.3 m while the ball flew ~0.4 s, so a
// 6 m corner stayed 10/10. Now a shot predicted outside his reach but within
// a dive triggers a lateral DIVE: he sprints sideways toward the predicted
// line at GK_DIVE_SPEED (see updatePlayer) instead of formation-walking.
// Dive speed is the tuning knob — measured, not guessed (probe.mjs gk mode).
const GK_DIVE_SPEED = 4.5; // m/s lateral, while diving (tune vs 40-70% corner goals)
// Measured (probe.mjs gk, forceShotFrom 14,0 -> aimZ 2.7, 10 trials):
// 3.8 -> 10/10 goals, 4.4 -> 7/10, 4.5 -> 7/10 (x2 runs), 4.7 -> 3/10,
// 5.0 -> 0/10. 4.5 locked: corner 7/10, centre 0/10 (10/10 saves).
function gkSaveCheck(dt) {
  if (ball.owner) return;
  if (gameTime - lastShotAt < 0.12) return; // reaction delay (game-time, R4)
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
    const reach = 1.1 + (gk.abilityT > 0 ? 0.4 : 0);
    // DIVE: predicted line is past his reach but within one dive — commit.
    if (Math.abs(zAtLine - gk.pos.z) > reach && Math.abs(zAtLine - gk.pos.z) <= reach + 2.6 && gk.diveT <= 0) {
      gk.diveZ = zAtLine;
      gk.diveT = 0.6;
      gk.dive = zAtLine >= gk.pos.z ? 1 : -1;
    }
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
  // stamina (G8): controlled player drains on sprint input; AI drains when
  // actually sprinting (speed > 6.5), regens otherwise.
  const sprinting = p.controlled
    ? (input.sprint && p.speed > 3)
    : (p.speed > 6.5);
  p.stamina = THREE.MathUtils.clamp(p.stamina + (sprinting ? -22 : 12) * dt, 0, 100);
  // R5 item 8 — CONDITION (fitness): slow-burn fatigue, separate from the
  // fast stamina bar. Hard running drains it (-2.6/s over 6.5 m/s, -0.9/s
  // jogging), walking/idle recovers it (+1.6/s). condFactor 1.00 fresh ->
  // 0.72 exhausted scales top speed (steerPlayer + the human branch below)
  // and shot power (doShoot), so a tired player is genuinely slower/weaker.
  const hardRun = p.speed > 6.5, jogging = p.speed > 4;
  p.condition = THREE.MathUtils.clamp(p.condition + ((hardRun ? -2.6 : jogging ? -0.9 : 1.6) * dt), 0, 100);
  p.condFactor = 0.72 + 0.28 * (p.condition / 100);

  const isUser = p.controlled && !autoDemo && match.state === 'playing';
  if (isUser) {
    const mv = input.moveVec();
    // camera-relative: W = up-screen (toward -X/-Z diagonal), D = right-screen
    const fx = -0.52, fz = -0.85, rx = 0.85, rz = -0.52;
    const wx = fx * -mv.z + rx * mv.x, wz = fz * -mv.z + rz * mv.x;
    const want = Math.hypot(wx, wz);
    const sprintMul = input.sprint && p.stamina > 5 ? 1.32 : 1;
    const burstMul = p.abilityT > 0 && p.role === 'WINGER' ? 1.35 : 1;
    const maxSpeed = p.topSpeed * sprintMul * burstMul * (p.recoverT > 0 ? 0.45 : 1) * p.condFactor;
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
  } else if (p.role === 'GK' && p.diveT > 0 && p.diveZ !== undefined) {
    // R4 GK DIVE (M1): while diving, sprint laterally toward the predicted
    // line at GK_DIVE_SPEED — no formation steering, no acceleration ramp.
    // x stays on the goal line; z moves toward diveZ, then the normal save
    // check in gkSaveCheck can connect when he gets within reach.
    const dz = THREE.MathUtils.clamp(p.diveZ - p.pos.z, -GK_DIVE_SPEED * dt, GK_DIVE_SPEED * dt);
    p.pos.z += dz;
    p.vel.set(0, 0, dz / Math.max(dt, 1e-6));
    p.speed = Math.abs(p.vel.z);
    p.dive = p.diveZ >= p.pos.z ? 1 : -1;
  } else {
    // AI (teammates, opponents, and the user player in demo mode)
    const dec = decideAI(p, { ball, players, teamDir: p.team === 'home' ? 1 : -1, formation: teamSettings[p.team].formation, strategy: teamSettings[p.team].strategy });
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
// R4: four named views. Gameplay default = Broadcast (unchanged); the player
// cycles with C or the HUD button — the shot angles below are ONLY for the
// ?shot= hooks (screenshots), never hardcoded gameplay. Per threejs-game-builder:
// name the camera + genre intent explicitly instead of magic vectors.
const CAM_VIEWS = [
  { key: 'broadcast', name: 'Broadcast', pos: new THREE.Vector3(15, 25, 27) },
  { key: 'sideline', name: 'Sideline', pos: new THREE.Vector3(0, 11, 30) },
  // Top Down: height 48 + look almost centred (0,0,-0.1, z < 0 so screen-up
  // stays -Z) so the flat make.fun board (0, 12, -12.5) sits near the TOP
  // of the frame, clear of the full-time title (R4 item 7d). A look 6 m
  // north put the board in the title band; a +Z look flips the frame 180 deg.
  { key: 'topdown', name: 'Top Down', pos: new THREE.Vector3(0.01, 48, 0.01), look: new THREE.Vector3(0, 0, -0.1) },
  { key: 'close', name: 'Close', pos: new THREE.Vector3(9, 17, 19) },
];
let camViewIdx = 0; // gameplay view, player-chosen (C / HUD button)
let camOverride = null; // test-only fixed camera {pos, target} via __test.setCamera
const camTarget = new THREE.Vector3();
function shotView() {
  if (DEBUG_SHOT === 'play') return CAM_VIEWS[1]; // cover: sideline mid-pitch
  if (DEBUG_SHOT === 'fulltime') return CAM_VIEWS[2]; // results: top-down
  if (DEBUG_SHOT === 'active') return CAM_VIEWS[3]; // legacy close shot
  return CAM_VIEWS[0]; // goal + default: broadcast diagonal
}
function cycleCamera() {
  camViewIdx = (camViewIdx + 1) % CAM_VIEWS.length;
  camOverride = null;
  const v = CAM_VIEWS[camViewIdx];
  ui.toast(`Camera: ${v.name} — press C to change`);
  const btn = document.getElementById('cam-btn');
  if (btn) btn.textContent = `Camera: ${v.name} (C)`;
  return v;
}
function updateCamera(dt) {
  if (camOverride) {
    camera.position.lerp(camOverride.pos, Math.min(1, dt * 4));
    camTarget.lerp(camOverride.target, Math.min(1, dt * 4));
    camera.lookAt(camTarget);
    return;
  }
  const view = DEBUG_SHOT ? shotView() : CAM_VIEWS[camViewIdx];
  const base = view.pos;
  const bx = THREE.MathUtils.clamp(ball.pos.x * 0.14, -3, 3);
  const bz = THREE.MathUtils.clamp(ball.pos.z * 0.12, -2, 2);
  camera.position.lerp(new THREE.Vector3(base.x + bx, base.y, base.z + bz), Math.min(1, dt * 2));
  // Views with a fixed look (top-down) ignore the ball-follow target.
  const look = view.look || new THREE.Vector3(ball.pos.x * 0.15, 0, ball.pos.z * 0.1);
  camTarget.lerp(look, Math.min(1, dt * 3));
  camera.lookAt(camTarget);
}

// ---- main loop ----
const clock = new THREE.Clock();
let gameTime = 0; // R4: game-time clock (sum of clamped dt) — reaction delays
// are measured in this, NOT wall clock, so GK behaviour is identical at
// 60 fps in a real browser and at 2 fps under headless swiftshader.
let frames = 0;
// R5 perf instrumentation (read-only, no gameplay effect): time the
// renderer.render() call + the whole frame callback in JS wall ms, so the
// headless SwiftShader FPS (a software-rendering artefact, ~2 fps) is never
// mistaken for real performance. Read via window.__game.renderInfo/.perf.
let perfRenderMs = 0, perfRenderN = 0, perfFrameMs = 0, perfFrameN = 0;
let minimapT = 0;

function frame() {
  requestAnimationFrame(frame);
  const fT0 = performance.now(); // R5 perf: whole frame-callback JS time
  const dt = Math.min(0.05, clock.getDelta());
  gameTime += dt;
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
      else if (ev === 'touch' || ev === 'goalline') { if (ev === 'goalline') stats.goalline++; else stats.touch++; match.outOfBounds(ev, ball, players); }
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
  crowd?.update(dt); // idle sway + goal jumps (G4)
  updateTrail(dt);   // ball motion trail (G16)
  const rT0 = performance.now(); // R5 perf: renderer.render() JS time only
  renderer.render(scene, camera);
  perfRenderMs += performance.now() - rT0; perfRenderN++;
  perfFrameMs += performance.now() - fT0; perfFrameN++;
  if (input.take('KeyC')) cycleCamera(); // R4: player-chosen camera angle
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
    get ballY() { return +ball.pos.y.toFixed(2); },
    get crowdCount() { return crowd ? crowd.count : 0; },
    get crowdExcitement() { return crowd ? +crowd.excitement.toFixed(2) : 0; },
    // R5 perf: last frame's draw calls / triangles (renderer.info resets
    // each render, so this IS the per-frame cost) + JS time averages.
    get renderInfo() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
    get perf() {
      return {
        renderMsAvg: perfRenderN ? +(perfRenderMs / perfRenderN).toFixed(3) : 0,
        frameMsAvg: perfFrameN ? +(perfFrameMs / perfFrameN).toFixed(3) : 0,
        frames: perfFrameN,
      };
    },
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
    get ballY() { return +ball.pos.y.toFixed(2); },
    get ballVel() { return [+ball.vel.x.toFixed(2), +ball.vel.y.toFixed(2), +ball.vel.z.toFixed(2)]; },
    get trailCount() { return trailPts.length; },
    get trailInfo() {
      const a = trailGeo.attributes.position;
      const keys = Object.keys(trailGeo.attributes);
      if (!a || a.count === 0) return { count: 0, keys, hasSetFromPoints: typeof trailGeo.setFromPoints, drawRange: trailGeo.drawRange.count };
      return { count: a.count, first: [+a.getX(0).toFixed(1), +a.getY(0).toFixed(1), +a.getZ(0).toFixed(1)], last: [+a.getX(a.count - 1).toFixed(1), +a.getY(a.count - 1).toFixed(1), +a.getZ(a.count - 1).toFixed(1)], visible: trailCore.visible && trailHalo.visible, inScene: !!trailCore.parent && !!trailHalo.parent, keys };
    },
    get gkZ() { const gk = players.find((p) => p.team === 'away' && p.role === 'GK'); return gk ? +gk.pos.z.toFixed(2) : 0; },
    get gkAbility() { const gk = players.find((p) => p.team === 'away' && p.role === 'GK'); return gk ? +gk.abilityT.toFixed(2) : 0; },
    forceShotAt(z) {
      debugAimZ = z; // aimed shot at goal-line z (test only; gameplay uses mouse)
      return this.forceShot();
    },
    forceShotFrom(x, z, aimZ) {
      const s = players.find((p) => p.team === 'home' && p.role === 'STRIKER');
      s.pos.set(x, 0, z); s.vel.set(0, 0, 0); s.mesh.position.set(x, 0, z);
      ball.owner = s; ball.lastTouch = 'home';
      ball.pos.set(x, 0.34, z);
      debugAimZ = aimZ;
      return doShoot(s);
    },
    setClock(s) { match.clock = s; }, // test only (staging a clock for shots)
    setCamera(x, y, z, tx = 0, ty = 1, tz = 0) { // test only: fixed camera (goal close-ups)
      camOverride = { pos: new THREE.Vector3(x, y, z), target: new THREE.Vector3(tx, ty, tz) };
      return true;
    },
    clearCamera() { camOverride = null; return true; },
    cycleCamera() { const v = cycleCamera(); return v.key; },
    get camView() { return CAM_VIEWS[camViewIdx].key; },
    resetForShot() { // test only: back to live play, GK unfrozen, for GK measurement loops
      match.state = 'playing'; match.kickoffT = 0; match.bannerT = 0;
      match.resetPositions(players, ball, 'home');
      // abilityCd = 8 (full cooldown): measurement is the no-ability baseline;
      // the Reflex Save (+0.4 reach, 3 s) only makes real-match saves MORE likely.
      for (const p of players) { p.frozen = false; p.diveT = 0; p.dive = 0; p.diveZ = undefined; p.abilityT = 0; p.abilityCd = 8; p.condition = 100; p.condFactor = 1; }
      trailPts.length = 0;
      ui.setBanner('', '');
      return true;
    },
    // R5 item 8 test hooks: tactics + player state (read/write for probes only).
    setFormation(team, key) { const f = formationByKey(key); teamSettings[team].formation = f.key; match.formations[team] = f.key; return f.key; },
    setStrategy(team, key) { const s = strategyByKey(key); teamSettings[team].strategy = s.key; return s.key; },
    getTeamSettings() { return JSON.parse(JSON.stringify(teamSettings)); },
    getPlayers() {
      return players.map((p) => ({
        team: p.team, role: p.role, name: p.name,
        x: +p.pos.x.toFixed(2), z: +p.pos.z.toFixed(2),
        condition: Math.round(p.condition), condFactor: +p.condFactor.toFixed(3),
        topSpeed: +p.topSpeed.toFixed(2), speed: +p.speed.toFixed(2),
        stamina: Math.round(p.stamina), stats: { ...p.stats },
      }));
    },
    setCondition(team, role, v) {
      const p = players.find((q) => q.team === team && q.role === role);
      if (!p) return false;
      p.condition = Math.max(0, Math.min(100, v)); p.condFactor = 0.72 + 0.28 * (p.condition / 100);
      return true;
    },
    getMatchStats() {
      return { shotsHome: match.shotsHome, shotsAway: match.shotsAway, passesHome: match.passesHome, passesAway: match.passesAway, tackles: stats.tackles, tackleWon: stats.tackleWon, shotsWide: stats.shotsWide, goalline: stats.goalline, touch: stats.touch, score: [match.scoreHome, match.scoreAway] };
    },
    forceUnaimedShot(x, z) { // test only: unaimed shot (mouse never moved) — the C(c)(1) miss path
      const s = players.find((p) => p.team === 'home' && p.role === 'STRIKER');
      s.pos.set(x, 0, z); s.vel.set(0, 0, 0); s.mesh.position.set(x, 0, z);
      ball.owner = s; ball.lastTouch = 'home';
      ball.pos.set(x, 0.34, z);
      input.pointerMoved = false; debugAimZ = null;
      return doShoot(s);
    },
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
      const a = formationAnchor(p.role, p.team === 'home' ? 1 : -1, 6, 2, teamSettings[p.team].formation);
      p.pos.set(a.x, 0, a.z);
      p.mesh.position.set(a.x, 0, a.z);
    }
    const pm = players.find((p) => p.team === 'home' && p.role === 'PLAYMAKER');
    pm.pos.set(6, 0, 2); pm.mesh.position.set(6, 0, 2);
    ball.owner = pm; ball.lastTouch = 'home';
    if (DEBUG_SHOT === 'play') {
      // R8 M1: stage a REAL pass in flight for the cover (Goldfish r8: the
      // kick-off ball at the playmaker's feet read as a tiny white dot at
      // contact-sheet width). Ball ownerless mid-pass, PM (6,2) -> STRIKER
      // (11.5,0.7), airborne (y 0.85) in open field + seeded trail, mirroring
      // the ?shot=goal seed pattern below. Speed ~9 keeps updateTrail()
      // appending (it only records when speed > 8) so the trail survives the
      // screenshot wait; no targetPlayer, so nobody traps it while fast
      // (trap needs speed < 8 for a non-target). Score stays 0-0, clock 03:00.
      ball.owner = null; ball.lastTouch = 'home';
      ball.pos.set(8.75, 0.85, 1.35);
      ball.vel.set(8.7, 0.6, -2.1); // toward the striker, speed ~9
      ball.mesh.position.copy(ball.pos);
      pm.noTrapT = 0.7; // passer cannot instantly re-trap his own pass (doPass)
      trailPts.length = 0;
      for (let i = 0; i < 10; i++) {         // 10 pts along the pass arc
        const t = i / 9;                     // from the passer (6, 0.55, 2)
        trailPts.push(new THREE.Vector3(
          6 + 2.75 * t,
          0.55 + 0.3 * t + 0.15 * Math.sin(Math.PI * t),
          2 - 0.65 * t));
      }
      updateTrail(0.016); // appends the ball pos as point 11 + rebuilds geometry
    }
    if (DEBUG_SHOT === 'goal') {
      // R3(b): seed a REAL in-flight ball + trail (Goldfish r4 M1). Before,
      // the hook never flew the ball (owner = playmaker at (6,2), on the
      // ground) and updateTrail froze outside 'playing', so trailPts stayed
      // empty forever in this shot. State is still 'playing' here, so one
      // updateTrail() call records the seeded path before we freeze it.
      ball.owner = null; ball.lastTouch = 'home';
      // R4 (M2): seed the ball HIGHER (y 1.35, was 0.9) so the elevation
      // reads in the still, with the trail arc rising to meet it.
      ball.pos.set(17, 1.35, 2.0);          // airborne, ~3 m from the away goal
      ball.vel.set(14.5, 0.8, 5.5);          // toward the goal (speed ~15.6 > 8)
      ball.mesh.position.copy(ball.pos);
      trailPts.length = 0;
      for (let i = 0; i < 12; i++) {         // 12 pts along the shot's arc
        const t = i / 11;                    // from the shooter (14, 0.5, 0.3)
        trailPts.push(new THREE.Vector3(
          14 + 3 * t,
          0.5 + 0.85 * t + 0.3 * Math.sin(Math.PI * t),
          0.3 + 1.7 * t));
      }
      updateTrail(0.016); // appends the ball pos as point 13 + rebuilds geometry
      match.scoreHome = 1;
      match.state = 'goal'; match.celebrationT = 60;
      match.lastScorer = 'home';
      match.clock = 161; // 02:41 — a goal in the opening minutes, not at kick-off
      crowd?.celebrate(); // M2(a): crowd jumps in the staged goal shot too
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
    // R4: snap to the shot's angle at once (no 2-3 s lerp settle in screenshots).
    // R5 (m1): sync the HUD camera label + cycle index with the shot's view.
    // Before, ?shot=play rendered Sideline but #cam-btn still said Broadcast
    // (the label only changed in cycleCamera). Gameplay default is untouched:
    // this runs only inside the DEBUG_SHOT branch; pressing C afterwards
    // cycles onward from the shot's view instead of jumping back to Broadcast.
    const sv = shotView();
    camViewIdx = CAM_VIEWS.indexOf(sv);
    if (camBtn) camBtn.textContent = `Camera: ${sv.name} (C)`;
    camera.position.copy(sv.pos); camTarget.copy(sv.look || new THREE.Vector3(0, 0, 0));
    window.__shotReady = true;
    return;
  }
  window.__shotReady = true;
}
