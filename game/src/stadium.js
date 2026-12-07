// Rooftop stadium: pitch, goals, railings, skyline, floodlights, neon boards.
// Pitch: X = length 40 (goals at x = +/-20), Z = width 20. Units are metres-ish.
import * as THREE from 'three';

export const PITCH_L = 40, PITCH_W = 20, GOAL_HALF = 3.2, GOAL_H = 2.6;

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

export function pitchTexture() {
  return canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = '#12264d'; g.fillRect(0, 0, w, h);
    // asphalt speckle
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = 'rgba(255,255,255,0.92)'; g.lineWidth = 5;
    g.strokeRect(18, 18, w - 36, h - 36); // touchlines
    g.beginPath(); g.moveTo(w / 2, 18); g.lineTo(w / 2, h - 18); g.stroke(); // halfway
    g.beginPath(); g.arc(w / 2, h / 2, 74, 0, Math.PI * 2); g.stroke(); // centre circle
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(w / 2, h / 2, 7, 0, Math.PI * 2); g.fill();
    // penalty + goal areas (left/right)
    const pw = 150, ph = 250, gw = 70, gh = 130;
    for (const left of [true, false]) {
      const x = left ? 18 : w - 18 - pw;
      g.strokeRect(x, (h - ph) / 2, pw, ph);
      const gx = left ? 18 : w - 18 - gw;
      g.strokeRect(gx, (h - gh) / 2, gw, gh);
      g.beginPath(); g.arc(left ? 18 + 104 : w - 18 - 104, h / 2, 5, 0, Math.PI * 2); g.fill();
    }
    // corner arcs
    for (const [cx, cy] of [[18, 18], [w - 18, 18], [18, h - 18], [w - 18, h - 18]]) {
      g.beginPath(); g.arc(cx, cy, 26, 0, Math.PI * 2); g.stroke();
    }
    // cyan/orange edge glow strips
    g.fillStyle = '#00e5ff'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
    g.fillStyle = '#ff8c1a'; g.fillRect(0, 0, 6, h); g.fillRect(w - 6, 0, 6, h);
  });
}

function makeGoal(color) {
  const grp = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.2 });
  const postGeo = new THREE.CylinderGeometry(0.09, 0.09, GOAL_H, 10);
  for (const z of [-GOAL_HALF, GOAL_HALF]) {
    const p = new THREE.Mesh(postGeo, postMat); p.position.set(0, GOAL_H / 2, z); grp.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, GOAL_HALF * 2, 10), postMat);
  bar.rotation.x = Math.PI / 2; bar.position.set(0, GOAL_H, 0); grp.add(bar);
  // net: translucent grid texture on back + sides + top
  const netTex = canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2;
    for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  });
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const depth = 1.6;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_H), netMat.clone());
  back.material.map = netTex.clone(); back.material.map.repeat.set(3, 2);
  back.position.set(-depth, GOAL_H / 2, 0); back.rotation.y = Math.PI / 2; grp.add(back);
  for (const z of [-GOAL_HALF, GOAL_HALF]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(depth, GOAL_H), netMat.clone());
    side.material.map = netTex.clone(); side.material.map.repeat.set(1, 2);
    side.position.set(-depth / 2, GOAL_H / 2, z); side.rotation.y = Math.PI / 2; grp.add(side);
  }
  const top = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, depth), netMat.clone());
  top.material.map = netTex.clone(); top.material.map.repeat.set(3, 1);
  top.rotation.x = Math.PI / 2; top.rotation.y = Math.PI / 2; top.position.set(-depth / 2, GOAL_H, 0); grp.add(top);
  // goal-line glow strip
  const glow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, GOAL_HALF * 2 + 0.4),
    new THREE.MeshBasicMaterial({ color }));
  glow.position.set(0, 0.03, 0); grp.add(glow);
  return grp;
}

export function buildStadium(scene) {
  const group = new THREE.Group(); scene.add(group);
  // rooftop slab under pitch
  const slab = new THREE.Mesh(new THREE.BoxGeometry(64, 1.2, 40),
    new THREE.MeshStandardMaterial({ color: 0x1a2233, roughness: 0.9 }));
  slab.position.y = -0.65; slab.receiveShadow = true; group.add(slab);
  // pitch
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_L + 2, PITCH_W + 2),
    new THREE.MeshStandardMaterial({ map: pitchTexture(), roughness: 0.55, metalness: 0.15 }));
  pitch.rotation.x = -Math.PI / 2; pitch.position.y = 0.01; pitch.receiveShadow = true; group.add(pitch);
  // goals: home defends -X (left), away defends +X
  const homeGoal = makeGoal(0x00e5ff); homeGoal.position.set(-PITCH_L / 2, 0, 0); homeGoal.rotation.y = Math.PI / 2; group.add(homeGoal);
  const awayGoal = makeGoal(0xff8c1a); awayGoal.position.set(PITCH_L / 2, 0, 0); awayGoal.rotation.y = -Math.PI / 2; group.add(awayGoal);

  // railings around rooftop
  const railMat = new THREE.MeshStandardMaterial({ color: 0x8a97ad, roughness: 0.4, metalness: 0.8 });
  const railGeo = new THREE.BoxGeometry(0.08, 1.1, 0.08);
  const railCount = 90;
  const rails = new THREE.InstancedMesh(railGeo, railMat, railCount);
  const m = new THREE.Matrix4(); let ri = 0;
  for (let x = -31; x <= 31 && ri < railCount; x += 2.2) {
    for (const z of [-19, 19]) { m.setPosition(x, 0.55, z); rails.setMatrixAt(ri++, m); }
  }
  group.add(rails);
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(64, 0.08, 0.12), railMat);
  for (const z of [-19, 19]) { const r = topRail.clone(); r.position.set(0, 1.12, z); group.add(r); }

  // floodlight poles + heads
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x39415a, roughness: 0.5, metalness: 0.7 });
  for (const [x, z] of [[-26, -14], [26, -14], [-26, 14], [26, 14]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 11, 8), poleMat);
    pole.position.set(x, 5.5, z); group.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.9, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xfff2c0, emissiveIntensity: 1.6 }));
    head.position.set(x, 11.2, z); head.lookAt(0, 0, 0); group.add(head);
    const spot = new THREE.SpotLight(0xfff1c4, 420, 70, 0.7, 0.5, 1.6);
    spot.position.set(x, 11, z); spot.target.position.set(0, 0, 0); group.add(spot); group.add(spot.target);
  }

  // neon advertising boards along touchlines
  const boardTexts = ['NEON ROOFTOP', 'VOLTAGE COLA', 'ORBIT AIR', 'NOVA BANK', 'BLITZ ENERGY', 'ECLIPSE TV'];
  const boardCols = ['#00e5ff', '#ff8c1a', '#7CFC00', '#ff5e8a', '#ffe45e', '#b388ff'];
  boardTexts.forEach((txt, i) => {
    const tex = canvasTexture(512, 96, (g, w, h) => {
      g.fillStyle = '#070d1f'; g.fillRect(0, 0, w, h);
      g.fillStyle = boardCols[i % boardCols.length]; g.font = 'bold 44px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 2);
    });
    const board = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 1.4),
      new THREE.MeshBasicMaterial({ map: tex }));
    const side = i < 3 ? -1 : 1; const x = (i % 3 - 1) * 13;
    board.position.set(x, 0.85, side * (PITCH_W / 2 + 2.6));
    if (side === 1) board.rotation.y = Math.PI;
    group.add(board);
  });

  // city skyline: instanced boxes, varied heights, emissive windows texture
  const winTex = canvasTexture(64, 128, (g, w, h) => {
    g.fillStyle = '#0a0f1e'; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 6; y += 12) for (let x = 6; x < w - 6; x += 10) {
      if (Math.random() < 0.45) { g.fillStyle = Math.random() < 0.7 ? '#ffd27c' : '#4de8ff'; g.fillRect(x, y, 5, 7); }
    }
  });
  const bMat = new THREE.MeshStandardMaterial({ map: winTex, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.55, roughness: 0.9 });
  const bGeo = new THREE.BoxGeometry(1, 1, 1);
  const buildings = new THREE.InstancedMesh(bGeo, bMat, 70);
  let bi = 0;
  const rng = mulberry(1337);
  while (bi < 70) {
    const angle = rng() * Math.PI * 2;
    const r = 46 + rng() * 42;
    const x = Math.cos(angle) * r, z = Math.sin(angle) * r * 0.8;
    if (Math.abs(x) < 34 && Math.abs(z) < 24) continue;
    const wdt = 4 + rng() * 6, hgt = 8 + rng() * 30, dep = 4 + rng() * 6;
    m.makeScale(wdt, hgt, dep); m.setPosition(x, hgt / 2 - 1, z);
    buildings.setMatrixAt(bi++, m);
  }
  buildings.count = bi; group.add(buildings);

  // rooftop props: vents + AC boxes
  const propMat = new THREE.MeshStandardMaterial({ color: 0x2a3348, roughness: 0.8, metalness: 0.4 });
  for (const [x, z, wdt, hgt, dep] of [[-28, -17, 3, 1.6, 2], [24, 17, 4, 1.2, 3], [28, -17, 2, 2.2, 2], [-24, 17, 3, 1.4, 2]]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(wdt, hgt, dep), propMat);
    box.position.set(x, hgt / 2, z); group.add(box);
  }
  return group;
}

function mulberry(seed) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Simple burst particles (goal confetti / shot dust) — one Points cloud, reused.
export class BurstParticles {
  constructor(scene, count = 260) {
    this.count = count;
    this.pos = new Float32Array(count * 3); this.vel = new Float32Array(count * 3);
    this.life = new Float32Array(count); this.maxLife = 1.2;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe45e, size: 0.22, transparent: true, opacity: 0.95 }));
    this.points.frustumCulled = false; scene.add(this.points);
    for (let i = 0; i < count; i++) { this.pos[i * 3 + 1] = -10; this.life[i] = 0; }
  }
  burst(x, y, z, color = 0xffe45e, speed = 7) {
    this.points.material.color.setHex(color);
    for (let i = 0; i < this.count; i++) {
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.vel[i * 3] = Math.cos(a) * Math.cos(e) * s;
      this.vel[i * 3 + 1] = Math.abs(Math.sin(e)) * s + 2;
      this.vel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * s;
      this.life[i] = this.maxLife * (0.6 + Math.random() * 0.4);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue; any = true;
      this.life[i] -= dt;
      this.vel[i * 3 + 1] -= 9 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.05) { this.pos[i * 3 + 1] = 0.05; this.vel[i * 3 + 1] *= -0.4; }
      if (this.life[i] <= 0) this.pos[i * 3 + 1] = -10;
    }
    if (any) this.points.geometry.attributes.position.needsUpdate = true;
  }
}
