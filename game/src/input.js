// Lantern Vale — keyboard and mouse. Held keys are polled each frame for
// smooth movement; single presses (interact, map, cart) queue as events the
// game drains. Left click swings the lantern toward the cursor; right
// click drops a waypoint the hero can walk toward.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = [];
    this.waypointClick = null;
    this.attackClick = null;
    this.zoomDelta = 0;
    this.canvas = canvas;

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
      if (!event.repeat) this.pressed.push(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const click = {
        sx: ((event.clientX - rect.left) / rect.width) * canvas.width,
        sy: ((event.clientY - rect.top) / rect.height) * canvas.height,
      };
      if (event.button === 2) this.waypointClick = click;
      else this.attackClick = click;
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.zoomDelta += event.deltaY < 0 ? 0.12 : -0.12;
    }, { passive: false });
  }

  moveVector() {
    let x = 0;
    let y = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) y -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) y += 1;
    const length = Math.hypot(x, y);
    return length ? { x: x / length, y: y / length } : { x: 0, y: 0 };
  }

  running() {
    return this.keys.has('shift');
  }

  drainPressed() {
    const out = this.pressed;
    this.pressed = [];
    return out;
  }

  takeWaypointClick() {
    const click = this.waypointClick;
    this.waypointClick = null;
    return click;
  }

  takeAttackClick() {
    const click = this.attackClick;
    this.attackClick = null;
    return click;
  }

  takeZoomDelta() {
    const delta = this.zoomDelta;
    this.zoomDelta = 0;
    return delta;
  }
}
