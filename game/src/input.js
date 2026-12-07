// Keyboard + mouse input. WASD move, J pass, K shoot, L tackle, Q switch,
// Space ability, Shift sprint, Esc pause. Mouse: left-click pass, right-click shoot.
// Aim comes from the pointer position on the pitch (raycast in main.js).
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, consumed each frame
    this.pointer = { x: 0.5, y: 0.5, px: 0, py: 0 };
    this.pointerMoved = false;
    this.mousePass = false; this.mouseShoot = false;
    this.onPause = null;
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (e.code === 'Escape' && this.onPause) this.onPause();
      if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', (e) => {
      this.pointerMoved = true;
      const r = canvas.getBoundingClientRect();
      this.pointer.px = e.clientX - r.left; this.pointer.py = e.clientY - r.top;
      this.pointer.x = this.pointer.px / r.width; this.pointer.y = this.pointer.py / r.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mousePass = true;
      if (e.button === 2) this.mouseShoot = true;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  moveVec() {
    let x = 0, z = 0;
    if (this.keys.has('KeyW')) z -= 1;
    if (this.keys.has('KeyS')) z += 1;
    if (this.keys.has('KeyA')) x -= 1;
    if (this.keys.has('KeyD')) x += 1;
    const len = Math.hypot(x, z);
    if (len > 0) { x /= len; z /= len; }
    return { x, z };
  }
  get sprint() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'); }
  take(code) { if (this.pressed.has(code)) { this.pressed.delete(code); return true; } return false; }
  consumeMouse() { const p = this.mousePass, s = this.mouseShoot; this.mousePass = false; this.mouseShoot = false; return { pass: p, shoot: s }; }
  endFrame() { this.pressed.clear(); }
}
