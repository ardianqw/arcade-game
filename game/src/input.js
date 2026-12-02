// Keyboard and mouse input. The ship moves with WASD or the arrow keys, aims
// with the mouse, and fires while the mouse button or Space is held. Enter,
// Space or a click confirms (start / restart); P or Escape pauses.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const KEY_UP = ['KeyW', 'ArrowUp'];
const KEY_DOWN = ['KeyS', 'ArrowDown'];
const KEY_LEFT = ['KeyA', 'ArrowLeft'];
const KEY_RIGHT = ['KeyD', 'ArrowRight'];
const KEY_FIRE = ['Space'];
const KEY_CONFIRM = ['Enter', 'Space'];
const KEY_PAUSE = ['KeyP', 'Escape'];

export function createInput(canvas) {
  const keys = new Set();
  let queued = 0;
  const mouse = { x: 0, y: 0, down: false, seen: false };

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (KEY_CONFIRM.includes(event.code) && !event.repeat) queued |= ACTION_CONFIRM;
    if (KEY_PAUSE.includes(event.code) && !event.repeat) queued |= ACTION_PAUSE;
    if (KEY_FIRE.includes(event.code)) event.preventDefault();
    keys.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouse.down = false;
  });
  canvas.addEventListener('mousemove', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.seen = true;
  });
  canvas.addEventListener('mousedown', (event) => {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.seen = true;
    mouse.down = true;
    queued |= ACTION_CONFIRM;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  function axis(neg, pos) {
    let value = 0;
    for (const code of neg) if (keys.has(code)) value -= 1;
    for (const code of pos) if (keys.has(code)) value += 1;
    return value;
  }

  return {
    /** Movement direction, each axis -1, 0 or 1. */
    direction() {
      return { x: axis(KEY_LEFT, KEY_RIGHT), y: axis(KEY_UP, KEY_DOWN) };
    },
    /** Where the ship aims: the mouse when it has moved, else straight up. */
    aim(player) {
      if (!mouse.seen) return -Math.PI / 2;
      return Math.atan2(mouse.y - player.y, mouse.x - player.x);
    },
    firing() {
      return mouse.down || keys.has('Space');
    },
    mouseSeen() {
      return mouse.seen;
    },
    takeActions() {
      const actions = queued;
      queued = 0;
      return actions;
    },
  };
}
