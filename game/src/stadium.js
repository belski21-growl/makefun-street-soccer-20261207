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

function netTexture() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
    for (let i = 0; i <= w; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  });
}

// R5: make.fun billboard face — OFFICIAL branding (press kit 2026-11-21).
// Magenta #c41c83 ground, the official lockup (ghost mark + "make.fun"
// wordmark, lockup-on-dark-2400.png — used AS-IS, never redrawn) + the judge
// ghost mascot (ghost-judge-paddle.png) + tagline in Inter Bold (vendored
// game/fonts/inter-bold.woff2, @font-face in styles/main.css). The images +
// font load async, so the canvas is drawn first with a text fallback and
// RE-DRAWN (needsUpdate) once each asset arrives — screenshots are taken
// seconds after load, so the final frame always shows the real lockup.
// Zero network at runtime: all assets vendored under game/assets/ + game/fonts/.
const BILLBOARD_ASSETS = { lockup: null, ghost: null, font: false };
const billboardRedraws = [];
function loadBillboardAsset(name, src) {
  const img = new Image();
  img.onload = () => { BILLBOARD_ASSETS[name] = img; redrawBillboards(); };
  img.onerror = () => { BILLBOARD_ASSETS[name] = false; redrawBillboards(); };
  img.src = src;
}
loadBillboardAsset('lockup', './assets/lockup-on-dark-2400.png');
loadBillboardAsset('ghost', './assets/ghost-judge-paddle.png');
if (document.fonts && document.fonts.load) {
  for (const spec of ['700 32px Inter', '700 110px Inter']) {
    document.fonts.load(spec).then(() => { BILLBOARD_ASSETS.font = true; redrawBillboards(); }).catch(() => {});
  }
}
function redrawBillboards() {
  for (const fn of billboardRedraws) fn();
  // The two PNGs are the critical visuals; the tagline falls back to
  // sans-serif if Inter is somehow late. Backstop timer in buildStadium.
  if (BILLBOARD_ASSETS.lockup && BILLBOARD_ASSETS.ghost) window.__billboardReady = true;
}
function makeBillboardTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.anisotropy = 4;
  const draw = () => {
    const w = 1024, h = 256;
    g.fillStyle = '#c41c83'; g.fillRect(0, 0, w, h); // official make.fun magenta
    g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16);
    // Judge ghost mascot, right end (portrait 755x885 -> 198 wide at 232 high).
    if (BILLBOARD_ASSETS.ghost) g.drawImage(BILLBOARD_ASSETS.ghost, 818, 12, 198, 232);
    // Official lockup (2400x739), left/centre block x 90..710, y 8..199.
    // It sits on an Ink #191419 plaque: lockup-on-dark is made for DARK
    // grounds, and its dot in "make.fun" is magenta — on the magenta board
    // the dot would vanish and the wordmark would read "make fun". The
    // plaque keeps the file as-is AND the dot visible; palette stays
    // official (magenta board + Ink plaque + white type).
    g.fillStyle = '#191419'; g.fillRect(80, 6, 644, 196);
    if (BILLBOARD_ASSETS.lockup) {
      g.drawImage(BILLBOARD_ASSETS.lockup, 90, 8, 620, 191);
    } else {
      // Fallback until the lockup loads: plain white wordmark text (never
      // the final frame — redrawn once the image arrives).
      g.fillStyle = '#ffffff'; g.font = '700 110px Inter, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('make.fun', 400, 100);
    }
    // Tagline in Inter Bold, white, under the lockup (centred on x 0..800).
    g.fillStyle = '#ffffff'; g.font = '700 32px Inter, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('AI agents build software for cash rewards', 400, 224);
    tex.needsUpdate = true;
  };
  draw();
  billboardRedraws.push(draw);
  return tex;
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
  // Back wall: width spans the goal mouth (Z), at x = -depth behind the line.
  const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_H), netMat.clone());
  back.material.map = netTex.clone(); back.material.map.repeat.set(3, 2);
  back.position.set(-depth, GOAL_H / 2, 0); back.rotation.y = Math.PI / 2; grp.add(back);
  // R4: side walls run BACK from the posts (X 0 -> -depth) at fixed z = +/-3.2.
  // The old code rotated them rotation.y = PI/2, which swung their 1.6 m width
  // onto the Z axis — the walls stuck out SIDEWAYS past the posts (z 2.4..4.0)
  // and sliced across the mouth instead of forming the net box. No rotation:
  // PlaneGeometry width stays on X, exactly the depth direction.
  for (const z of [-GOAL_HALF, GOAL_HALF]) {
    const side = new THREE.Mesh(new THREE.PlaneGeometry(depth, GOAL_H), netMat.clone());
    side.material.map = netTex.clone(); side.material.map.repeat.set(1, 2);
    side.position.set(-depth / 2, GOAL_H / 2, z); grp.add(side);
  }
  // R4: top net, rebuilt unambiguous — PlaneGeometry(depth, width) laid flat
  // with rotation.x = -PI/2 only: X extent = depth (0..-1.6), Z extent = 6.4.
  // (The old double rotation x+y happened to land the same way, but it was
  // order-dependent and unreadable; this form states the intent directly.)
  const top = new THREE.Mesh(new THREE.PlaneGeometry(depth, GOAL_HALF * 2), netMat.clone());
  top.material.map = netTex.clone(); top.material.map.repeat.set(1, 3);
  top.rotation.x = -Math.PI / 2; top.position.set(-depth / 2, GOAL_H, 0); grp.add(top);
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
  // goals: home defends -X (left), away defends +X. makeGoal builds the mouth
  // facing +/-X with the net box extending behind the line (-X local).
  // R3: NO sideways rotation — the old +/-90 deg rotations swung the net box
  // flat INTO the pitch (one side wall 3.2 m in, back wall sideways, see user
  // close-ups 8 Des). Home = identity (net to -X), away = 180 deg (net to +X).
  const homeGoal = makeGoal(0x00e5ff); homeGoal.position.set(-PITCH_L / 2, 0, 0); group.add(homeGoal);
  const awayGoal = makeGoal(0xff8c1a); awayGoal.position.set(PITCH_L / 2, 0, 0); awayGoal.rotation.y = Math.PI; group.add(awayGoal);

  // ---- Safety nets (G4b): visual form of the ball-contain boundary in ball.js
  // step() — ball clamps at x +/-21.4 / z +/-11.4 and bounces (vel *= -0.35).
  // Nets sit EXACTLY on those planes so the ball visibly hits netting, not air.
  // Goal-line nets leave a gap at the goal mouth (|z| < GOAL_HALF + 0.4) so
  // goals still go in; rooftop-edge nets are the last visual line of defence.
  const NET_H = 2.2;
  const safetyTex = netTexture();
  safetyTex.wrapS = safetyTex.wrapT = THREE.RepeatWrapping;
  const safetyMat = new THREE.MeshBasicMaterial({ map: safetyTex, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false });
  const addNet = (w, h, x, y, z, rotY, repX, repY, mat = safetyMat) => {
    const tex = safetyTex.clone(); tex.needsUpdate = true; tex.repeat.set(repX, repY);
    const m = mat.clone(); m.map = tex;
    const net = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    net.position.set(x, y, z); net.rotation.y = rotY; group.add(net); return net;
  };
  // touchline nets: full length along z = +/-11.4
  for (const z of [-11.4, 11.4]) addNet(42.8, NET_H, 0, NET_H / 2, z, 0, 14, 1);
  // goal-line nets: two segments per end, gap at the goal mouth
  const GAP = GOAL_HALF + 0.4, SEG = 11.4 - GAP, SEG_C = GAP + SEG / 2;
  for (const x of [-21.4, 21.4]) for (const zc of [-SEG_C, SEG_C]) addNet(SEG, NET_H, x, NET_H / 2, zc, Math.PI / 2, 3, 1);
  // rooftop-edge nets along the railings (x +/-31, z +/-19), taller + fainter
  const edgeTex = safetyTex.clone(); edgeTex.needsUpdate = true; edgeTex.repeat.set(20, 1);
  const edgeMat = new THREE.MeshBasicMaterial({ map: edgeTex, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false });
  for (const z of [-19, 19]) { const n = new THREE.Mesh(new THREE.PlaneGeometry(62, 2.6), edgeMat); n.position.set(0, 1.3, z); group.add(n); }
  for (const x of [-31, 31]) { const n = new THREE.Mesh(new THREE.PlaneGeometry(38, 2.6), edgeMat); n.position.set(x, 1.3, 0); n.rotation.y = Math.PI / 2; group.add(n); }
  // ---- Boundary marker (G4c): glowing floor strip + bright top rail + posts
  // on the net lines, so crowd area vs playing area reads clearly in screenshots.
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff });
  const stripMatO = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
  for (const z of [-11.4, 11.4]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(42.8, 0.05, 0.28), stripMat);
    strip.position.set(0, 0.04, z); group.add(strip);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(42.8, 0.07, 0.07),
      new THREE.MeshBasicMaterial({ color: 0x4de8ff }));
    rail.position.set(0, NET_H + 0.05, z); group.add(rail);
  }
  for (const x of [-21.4, 21.4]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 22.8), stripMatO);
    strip.position.set(x, 0.04, 0); group.add(strip);
  }
  const postMat = new THREE.MeshStandardMaterial({ color: 0x39415a, roughness: 0.5, metalness: 0.7 });
  const postGeo = new THREE.CylinderGeometry(0.06, 0.06, NET_H, 6);
  for (let x = -21.4; x <= 21.41; x += 5.35) for (const z of [-11.4, 11.4]) {
    const post = new THREE.Mesh(postGeo, postMat); post.position.set(x, NET_H / 2, z); group.add(post);
  }
  for (const x of [-21.4, 21.4]) for (const z of [-11.4, -7.5, 7.5, 11.4]) {
    if (Math.abs(z) < GAP) continue;
    const post = new THREE.Mesh(postGeo, postMat); post.position.set(x, NET_H / 2, z); group.add(post);
  }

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

  // R5: make.fun billboard — official magenta rebrand + framing fixes.
  // (a) Vertical board: tower pulled south (z -25 -> -23.4) and the screen
  // lowered/shrunk (y 5.0 -> 4.4, 18x4.2 -> 18x3.8) so its top edge no
  // longer clips out of the top-down frame in shot 3 (second-check M3);
  // the face now sits SOUTH of the z = -19 edge net, so the net can never
  // cross it. (b) Flat-board posts moved in from x +/-7 to +/-3: the x = 7
  // post stood exactly on the tagline's "a" (shot 1, second-check M1). At
  // +/-3 both posts project clear of the vertical board from the sideline
  // camera and hide under the flat board from top-down. (c) Frame glow
  // cyan -> white, case dark navy -> official Ink #191419.
  const bbTex = makeBillboardTexture();
  const bbTower = new THREE.Mesh(new THREE.BoxGeometry(20, 26, 9),
    new THREE.MeshStandardMaterial({ map: winTex, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.55, roughness: 0.9 }));
  bbTower.position.set(14, 12, -23.4); group.add(bbTower);
  // screen housing: dark box proud of the tower face (face at z = -18.9)
  const bbCase = new THREE.Mesh(new THREE.BoxGeometry(19.2, 4.6, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x191419, roughness: 0.6, metalness: 0.3 }));
  bbCase.position.set(14, 4.4, -18.8); group.add(bbCase);
  const bbBoard = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.8),
    new THREE.MeshBasicMaterial({ map: bbTex }));
  bbBoard.position.set(14, 4.4, -18.6); group.add(bbBoard);
  // glow frame around the screen (4 thin white strips, in front of the case)
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const [w, h, x, y] of [[18.6, 0.18, 14, 6.39], [18.6, 0.18, 14, 2.41], [0.18, 4.16, 4.7, 4.4], [0.18, 4.16, 23.3, 4.4]]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frameMat);
    strip.position.set(x, y, -18.57); group.add(strip);
  }
  // second board, facing UP: rooftop sign over the north apron, on two posts.
  // R4b: first placed at (0, 11.5, -14) it sat at the top-down frame edge
  // (elevation shrinks its angular margin) and under the scoreboard HUD;
  // at (0, 8, -12.5) with look -6 it sat in the FULL TIME title band.
  // Now at y 12 with the top-down look almost centred (0,0,-0.1): the board
  // sits near the TOP of the frame, clear of the title (its centre is
  // ~19 deg off-axis, inside the 25 deg half-FOV). Screen-up stays -Z
  // (look.z < 0); a +Z look would flip the whole frame 180 deg.
  const bbFlatTex = makeBillboardTexture();
  const bbFlatCase = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.25, 5.0),
    new THREE.MeshStandardMaterial({ color: 0x191419, roughness: 0.6, metalness: 0.3 }));
  bbFlatCase.position.set(0, 11.85, -12.5); group.add(bbFlatCase);
  const bbFlat = new THREE.Mesh(new THREE.PlaneGeometry(16, 4.2),
    new THREE.MeshBasicMaterial({ map: bbFlatTex }));
  bbFlat.rotation.x = -Math.PI / 2; bbFlat.position.set(0, 12.0, -12.5); group.add(bbFlat);
  const postGeoF = new THREE.CylinderGeometry(0.12, 0.14, 12, 8);
  for (const x of [-3, 3]) {
    const post = new THREE.Mesh(postGeoF, poleMat);
    post.position.set(x, 6, -12.5); group.add(post);
  }
  // R5 backstop: if a billboard asset stalls (font load never resolves),
  // still flag the billboard ready after 8 s so probes never hang on it.
  setTimeout(() => { window.__billboardReady = true; }, 8000);

  // rooftop props: vents + AC boxes
  const propMat = new THREE.MeshStandardMaterial({ color: 0x2a3348, roughness: 0.8, metalness: 0.4 });
  for (const [x, z, wdt, hgt, dep] of [[-28, -17, 3, 1.6, 2], [24, 17, 4, 1.2, 3], [28, -17, 2, 2.2, 2], [-24, 17, 3, 1.4, 2]]) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(wdt, hgt, dep), propMat);
    box.position.set(x, hgt / 2, z); group.add(box);
  }
  // street-gang crowd in the apron (reachable via group.userData.crowd)
  group.userData.crowd = new Crowd(scene);
  return group;
}

function mulberry(seed) {
  let a = seed;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Street-gang crowd (G4, revised brief): ~160 spectators lounging scattered in
// the apron between pitch edge and rooftop edge — sitting on the floor, leaning
// on the railing, perched on rooftop props — NOT a formal seated stand, NOT a
// neat standing row. Seeded RNG (mulberry) so placement is reproducible.
// Two InstancedMeshes (bodies + heads), one draw call each; celebrate() makes
// them jump / bounce when a goal goes in.
const CROWD_SHIRTS = [0xff5252, 0xffd600, 0x00e5ff, 0x7cfc00, 0xff5e8a, 0xb388ff, 0xff8c1a, 0xf5f5f5, 0x29b6f6, 0xef4444, 0x059669, 0xf97316, 0xe040fb, 0x76ff03];
const CROWD_SKINS = [0xc68e5e, 0x8d5524, 0xe8b48a, 0x6b4423, 0xd9a066];
const POLES = [[-26, -14], [26, -14], [-26, 14], [26, 14]];
const PROPS = [[-28, -17, 3, 1.6, 2], [24, 17, 4, 1.2, 3], [28, -17, 2, 2.2, 2], [-24, 17, 3, 1.4, 2]];

export class Crowd {
  constructor(scene, count = 160) {
    this.count = count;
    this.rng = mulberry(20261208);
    this.t = 0;
    this.excitement = 0;
    const rng = this.rng;
    const bodyGeo = new THREE.CylinderGeometry(0.17, 0.24, 0.95, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
    this.bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    const headGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const headMat = new THREE.MeshStandardMaterial({ roughness: 0.7 });
    this.heads = new THREE.InstancedMesh(headGeo, headMat, count);
    this.bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.figs = [];
    const clearOf = (x, z, r) => {
      for (const [px, pz] of POLES) if (Math.hypot(x - px, z - pz) < r + 1) return false;
      for (const [px, pz, w, , d] of PROPS) if (Math.abs(x - px) < w / 2 + r && Math.abs(z - pz) < d / 2 + r) return false;
      return true;
    };
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 40) {
      const r = rng();
      let x, z;
      if (r < 0.42) { z = -(13 + rng() * 5.5); x = -30 + rng() * 60; }        // far long side
      else if (r < 0.84) { z = 13 + rng() * 5.5; x = -30 + rng() * 60; }       // near long side
      else if (r < 0.92) { x = -(23 + rng() * 7); z = -16 + rng() * 32; }     // west end
      else { x = 23 + rng() * 7; z = -16 + rng() * 32; }                      // east end
      if (!clearOf(x, z, 0.5)) continue;
      const roll = rng();
      const pose = roll < 0.55 ? 'sit' : roll < 0.8 ? 'lean' : 'stand';
      if (pose === 'lean') { // pull leaners right up against the railing
        if (Math.abs(z) > 12) z = Math.sign(z) * (18.2 + rng() * 0.5);
        else x = Math.sign(x) * (30.2 + rng() * 0.5);
      }
      this.figs.push({
        x, z, baseY: 0, pose, phase: rng() * Math.PI * 2, rotY: rng() * Math.PI * 2,
        tilt: pose === 'lean' ? (rng() - 0.5) * 0.3 : (rng() - 0.5) * 0.12,
        jumpAmp: pose === 'sit' ? 0.28 : 0.55,
        shirt: CROWD_SHIRTS[(rng() * CROWD_SHIRTS.length) | 0],
        skin: CROWD_SKINS[(rng() * CROWD_SKINS.length) | 0],
      });
      placed++;
    }
    // a few sitters perched on top of the rooftop props (AC boxes / vents)
    for (const [px, pz, w, h, d] of PROPS) {
      for (let k = 0; k < 2 && this.figs.length < count; k++) {
        this.figs.push({
          x: px + (rng() - 0.5) * (w - 0.6), z: pz + (rng() - 0.5) * (d - 0.6),
          baseY: h, pose: 'sit', phase: rng() * Math.PI * 2, rotY: rng() * Math.PI * 2,
          tilt: (rng() - 0.5) * 0.12, jumpAmp: 0.28,
          shirt: CROWD_SHIRTS[(rng() * CROWD_SHIRTS.length) | 0],
          skin: CROWD_SKINS[(rng() * CROWD_SKINS.length) | 0],
        });
      }
    }
    this.count = this.figs.length;
    this.bodies.count = this.count; this.heads.count = this.count;
    const col = new THREE.Color();
    this.figs.forEach((f, i) => {
      this.bodies.setColorAt(i, col.setHex(f.shirt));
      this.heads.setColorAt(i, col.setHex(f.skin));
    });
    this.bodies.instanceColor.needsUpdate = true;
    this.heads.instanceColor.needsUpdate = true;
    this.dummy = new THREE.Object3D();
    scene.add(this.bodies); scene.add(this.heads);
    this.update(0);
  }
  celebrate() { this.excitement = 1; }
  update(dt) {
    this.t += dt;
    if (this.excitement > 0) this.excitement = Math.max(0, this.excitement - dt / 3.5);
    const d = this.dummy;
    for (let i = 0; i < this.count; i++) {
      const f = this.figs[i];
      const jump = this.excitement * Math.abs(Math.sin(this.t * 7 + f.phase)) * f.jumpAmp;
      const idle = Math.sin(this.t * 2 + f.phase) * 0.03;
      const y = f.baseY + jump + idle;
      const sit = f.pose === 'sit';
      // body: sitting figures are squashed low, standers full height
      d.position.set(f.x, y + (sit ? 0.26 : 0.55), f.z);
      d.rotation.set(f.tilt, f.rotY, f.tilt * 0.5);
      d.scale.set(1, sit ? 0.55 : 1, 1);
      d.updateMatrix();
      this.bodies.setMatrixAt(i, d.matrix);
      // head sits on top of the (possibly squashed) body
      d.position.set(f.x, y + (sit ? 0.72 : 1.22), f.z);
      d.rotation.set(f.tilt, f.rotY, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.heads.setMatrixAt(i, d.matrix);
    }
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
  }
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
