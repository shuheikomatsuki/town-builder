// キーボードの状態
export class Input {
  constructor() {
    this.keys = new Set(); this.handlers = [];
    addEventListener('keydown', e => {
      if (e.target instanceof HTMLInputElement) return;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.handlers.forEach(h => h(e.code));
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  down(...codes) { return codes.some(c => this.keys.has(c)); }
  onPress(f) { this.handlers.push(f); }
}
