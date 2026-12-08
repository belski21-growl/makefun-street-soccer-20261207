// Stylized human footballers built from primitives (no boxes-as-people):
// capsule torso with jersey-number texture, sphere head + hair, limbs that swing.
import * as THREE from 'three';

function jerseyTexture(primary, secondary, number) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = primary; g.fillRect(0, 0, 128, 128);
  g.fillStyle = secondary; g.fillRect(0, 88, 128, 40); // hem stripe
  g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(0, 0, 128, 10);
  g.fillStyle = '#ffffff'; g.font = '900 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 6; g.strokeText(String(number), 64, 52);
  g.fillText(String(number), 64, 52);
  const t = new THREE.CanvasTexture(c); return t;
}

const SKINS = [0xc68e5e, 0x8d5524, 0xe8b48a, 0x6b4423, 0xd9a066];
const HAIRS = [0x1a1a1a, 0x3b2a1a, 0x111111, 0x6b4a1f, 0xd8d8d8, 0x8a2a1a];

export function buildPlayerMesh(club, role, name, seed) {
  const g = new THREE.Group();
  const skin = SKINS[seed % SKINS.length];
  const hairC = HAIRS[(seed * 3 + 1) % HAIRS.length];
  const jersey = new THREE.MeshStandardMaterial({ map: jerseyTexture(club.primary, club.secondary, role.number), roughness: 0.7 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: club.accent, roughness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.6 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairC, roughness: 0.9 });
  const sockMat = new THREE.MeshStandardMaterial({ color: club.primary, roughness: 0.7 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.35 });

  const build = role.key === 'GK' ? 1.06 : 0.97 + (seed % 3) * 0.03;
  // torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.30, 0.62, 12), jersey);
  torso.position.y = 1.02; torso.castShadow = true; g.add(torso);
  // shoulders / arms (upper + forearm as one swinging limb each side)
  const armGeo = new THREE.CylinderGeometry(0.07, 0.06, 0.58, 8);
  const armL = new THREE.Mesh(armGeo, jersey); armL.position.set(-0.34, 1.02, 0); armL.castShadow = true; g.add(armL);
  const armR = new THREE.Mesh(armGeo, jersey); armR.position.set(0.34, 1.02, 0); armR.castShadow = true; g.add(armR);
  const handGeo = new THREE.SphereGeometry(0.07, 8, 8);
  const handL = new THREE.Mesh(handGeo, skinMat); handL.position.set(-0.34, 0.7, 0); g.add(handL);
  const handR = new THREE.Mesh(handGeo, skinMat); handR.position.set(0.34, 0.7, 0); g.add(handR);
  // head + hair + face hint (G6: two simple dark eyes on the front of the head)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), skinMat);
  head.position.y = 1.52; head.castShadow = true; g.add(head);
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 0.4 });
  const eyeGeo = new THREE.SphereGeometry(0.028, 8, 6);
  for (const ex of [-0.07, 0.07]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(ex, 1.55, 0.19); g.add(eye);
  }
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hair.position.y = 1.56; g.add(hair);
  if (seed % 2 === 0) { // headband for some players
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.025, 6, 16), new THREE.MeshStandardMaterial({ color: club.secondary }));
    band.position.y = 1.58; band.rotation.x = Math.PI / 2 - 0.25; g.add(band);
  }
  // shorts
  const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.28, 12), shortsMat);
  shorts.position.y = 0.62; g.add(shorts);
  // legs: thigh + shin + boot, pivot at hip for swing
  const legL = new THREE.Group(); legL.position.set(-0.14, 0.52, 0);
  const legR = new THREE.Group(); legR.position.set(0.14, 0.52, 0);
  const thighGeo = new THREE.CylinderGeometry(0.09, 0.08, 0.30, 8);
  const shinGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.28, 8);
  for (const leg of [legL, legR]) {
    const thigh = new THREE.Mesh(thighGeo, skinMat); thigh.position.y = -0.15; leg.add(thigh);
    const shin = new THREE.Mesh(shinGeo, sockMat); shin.position.y = -0.40; leg.add(shin);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.26), bootMat);
    boot.position.set(0, -0.53, 0.05); leg.add(boot);
    g.add(leg);
  }
  g.scale.setScalar(build);
  // selection ring (shown only for the controlled player)
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32),
    new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; ring.name = 'ring';
  g.add(ring);
  // ability glow disc
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.78, 32),
    new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, opacity: 0, side: THREE.DoubleSide }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.04; glow.name = 'glow'; g.add(glow);
  g.userData = { armL, armR, legL, legR, torso, head, ring, glow, phase: seed * 1.7, runAmount: 0 };
  return g;
}

// Procedural run/idle animation: limb swing + bob, no canned clips needed.
export function animatePlayer(mesh, speed, dt, celebrating = false, diving = 0) {
  const u = mesh.userData;
  u.phase += dt * (4 + speed * 2.2);
  const swing = Math.min(1, speed / 6) * 0.75;
  const s = Math.sin(u.phase);
  u.legL.rotation.x = s * swing;
  u.legR.rotation.x = -s * swing;
  u.armL.rotation.x = -s * swing * 0.8;
  u.armR.rotation.x = s * swing * 0.8;
  const bob = Math.abs(Math.cos(u.phase)) * 0.06 * Math.min(1, speed / 6);
  mesh.position.y = bob + (diving ? Math.abs(diving) * 0.4 : 0);
  if (celebrating) {
    u.armL.rotation.x = -2.4 + Math.sin(u.phase * 2) * 0.3;
    u.armR.rotation.x = -2.4 - Math.sin(u.phase * 2) * 0.3;
    mesh.position.y = Math.abs(Math.sin(u.phase * 1.5)) * 0.35;
  }
  if (diving !== 0) {
    mesh.rotation.z = diving * 1.1; // sideways dive lean
    u.armL.rotation.x = -1.4; u.armR.rotation.x = -1.4;
  } else {
    mesh.rotation.z = 0;
  }
}
