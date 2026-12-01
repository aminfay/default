// input.js — keyboard + mouse untuk "Kapten Ombak Harta".
// Mendukung panah/WASD, spasi/Q/E untuk meriam, R/P/M/B/K/L, Enter,
// dan kemudi mouse (tahan klik kiri: kapal mengarah ke kursor).

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.justPressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 };

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.justPressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - r.left) * (canvas.width / r.width),
        y: (e.clientY - r.top) * (canvas.height / r.height),
      };
    };
    canvas.addEventListener('mousemove', (e) => {
      const p = pos(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = pos(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true;
      this.mouse.clicked = true; this.mouse.clickX = p.x; this.mouse.clickY = p.y;
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  down(code) { return this.keys.has(code); }

  // True sekali pada frame saat tombol ditekan.
  pressed(code) { return this.justPressed.has(code); }

  anyOf(codes) { return codes.some((c) => this.keys.has(c)); }
  pressedAny(codes) { return codes.some((c) => this.justPressed.has(c)); }

  // Dipanggil di akhir tiap frame oleh main loop.
  endFrame() {
    this.justPressed.clear();
    this.mouse.clicked = false;
  }
}
