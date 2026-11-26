// Input for Valley Runway: keyboard + mouse, no pointer lock.
// Arrow keys / WASD fly the jet; the mouse steers by offset from the
// centre of the canvas; click (or Enter) starts and restarts the game.

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };
  let clicked = false;
  let enterPressed = false;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (k === 'enter') enterPressed = true;
    keys.add(k);
    keys.add(event.key);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(keyName(event));
    keys.delete(event.key);
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) / rect.width - 0.5;
    mouse.y = (event.clientY - rect.top) / rect.height - 0.5;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.active = false;
  });
  canvas.addEventListener('mousedown', () => {
    mouse.down = true;
    clicked = true;
  });
  window.addEventListener('mouseup', () => {
    mouse.down = false;
  });

  function held(...names) {
    return names.some((n) => keys.has(n));
  }

  return {
    // -1..1 pitch input: positive pulls the nose up.
    pitchInput() {
      let v = 0;
      if (held('ArrowUp')) v += 1;
      if (held('ArrowDown')) v -= 1;
      if (mouse.active) v += Math.max(-1, Math.min(1, -mouse.y * 2.4));
      return Math.max(-1, Math.min(1, v));
    },
    // -1..1 roll input: positive banks right.
    rollInput() {
      let v = 0;
      if (held('ArrowRight', 'd')) v += 1;
      if (held('ArrowLeft', 'a')) v -= 1;
      if (mouse.active) v += Math.max(-1, Math.min(1, mouse.x * 2.4));
      return Math.max(-1, Math.min(1, v));
    },
    // -1..1 throttle input: positive spools the engine up.
    throttleInput() {
      let v = 0;
      if (held('w')) v += 1;
      if (held('s')) v -= 1;
      if (held('Shift')) v += 1;
      if (held('Control')) v -= 1;
      return Math.max(-1, Math.min(1, v));
    },
    pausedPressed() {
      return held('p', 'P');
    },
    restartPressed() {
      return held('r', 'R');
    },
    // True once after a click or Enter; consumed by the caller.
    consumeStart() {
      const was = clicked || enterPressed;
      clicked = false;
      enterPressed = false;
      return was;
    },
    get mouseDown() {
      return mouse.down;
    },
  };
}
