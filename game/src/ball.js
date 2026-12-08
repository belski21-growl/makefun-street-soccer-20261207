// Ball: classic panelled look via canvas texture + simple physics (friction,
// rolling, bounce off walls, goal-line crossing). No physics library needed.
import * as THREE from 'three';
import { PITCH_L, PITCH_W, GOAL_HALF, GOAL_H } from './stadium.js';

export function makeBall() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f6f8'; g.fillRect(0, 0, 256, 128);
  g.fillStyle = '#15181d';
  for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) {
    const cx = x * 64 + 32, cy = y * 64 + 32;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 2 / 5);
      const px = cx + Math.cos(a) * 16, py = cy + Math.sin(a) * 16;
      i === 0 ? g.moveTo(px, py) : g.lineTo(px, py);
    }
    g.closePath(); g.fill();
  }
  g.strokeStyle = 'rgba(0,229,255,0.8)'; g.lineWidth = 3;
  g.strokeRect(2, 2, 252, 124);
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 18),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  mesh.castShadow = true;
  return mesh;
}

// Vertical physics (G9): shots rise — vy on kick, gravity ~13, ground bounce
// damp 0.4. Passes stay flat (vy defaults 0, trap logic untouched).
// Goal check (pos.y < GOAL_H) and GK save (2D) are unchanged.
export const BALL_GRAVITY = 13;
export const BALL_REST_Y = 0.34;

export class Ball {
  constructor(mesh) {
    this.mesh = mesh;
    this.pos = new THREE.Vector3(0, 0.34, 0);
    this.vel = new THREE.Vector3();
    this.owner = null;      // player currently dribbling, or null
    this.lastTouch = null;  // 'home' | 'away' | null
    this.spin = 0;
  }
  reset() { this.pos.set(0, 0.34, 0); this.vel.set(0, 0, 0); this.owner = null; this.lastTouch = null; }
  kick(dir, power, ownerTeam, vy = 0) {
    this.owner = null;
    this.vel.set(dir.x, 0, dir.z).normalize().multiplyScalar(power);
    this.vel.y = vy;
    this.lastTouch = ownerTeam;
  }  // Returns 'home-goal' | 'away-goal' | 'touch' | 'goalline' | null
  step(dt) {
    if (this.owner) {
      const o = this.owner;
      const fwd = new THREE.Vector3(Math.sin(o.facing), 0, Math.cos(o.facing));
      this.pos.copy(o.pos).addScaledVector(fwd, 0.62);
      this.pos.y = 0.34;
      this.vel.set(0, 0, 0);
      this.mesh.rotation.x += o.speed * dt * 2;
    } else {
      this.pos.addScaledVector(this.vel, dt);
      // gravity + ground bounce (vertical only; horizontal keeps rolling friction)
      this.vel.y -= BALL_GRAVITY * dt;
      this.pos.y += this.vel.y * dt;
      if (this.pos.y < BALL_REST_Y) {
        this.pos.y = BALL_REST_Y;
        this.vel.y = Math.abs(this.vel.y) > 0.8 ? -this.vel.y * 0.4 : 0;
      }
      const f = Math.pow(0.55, dt); // rolling resistance (horizontal only)
      this.vel.x *= f; this.vel.z *= f;
      if (this.vel.lengthSq() < 0.01) this.vel.set(0, 0, 0);
      this.mesh.rotation.x += this.vel.z * dt / 0.34;
      this.mesh.rotation.z -= this.vel.x * dt / 0.34;
    }
    this.mesh.position.copy(this.pos);
    const gx = PITCH_L / 2, gz = PITCH_W / 2;
    // goal mouths first: crossing the goal line inside the mouth is a goal
    if (Math.abs(this.pos.z) < GOAL_HALF && this.pos.y < GOAL_H) {
      if (this.pos.x <= -gx) return 'home-goal'; // ball entered home goal -> away scores? see match: goal at -X = away goal
      if (this.pos.x >= gx) return 'away-goal';
    }
    // side walls: bounce softly (street soccer keeps play alive, but out-of-bounds
    // is handled by match via touchline events — here we clamp and report)
    if (Math.abs(this.pos.x) > gx + 1.4) {
      if (Math.abs(this.pos.z) >= GOAL_HALF) return 'goalline';
      this.pos.x = Math.sign(this.pos.x) * (gx + 1.4);
      this.vel.x *= -0.35;
    }
    if (Math.abs(this.pos.z) > gz + 1.4) {
      this.pos.z = Math.sign(this.pos.z) * (gz + 1.4);
      this.vel.z *= -0.35;
      return 'touch';
    }
    if (Math.abs(this.pos.x) > gx + 1.4) return 'goalline';
    return null;
  }
}
