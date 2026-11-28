import * as THREE from '../three.js';

// 煙や水しぶきなどの「もくもく」
const puffTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
})();

export class Effects {
  constructor(scene) { this.scene = scene; this.puffs = []; }
  emit(pos, { color = '#ddd', size = 2, life = 3, vel = new THREE.Vector3(0, 2, 0), spread = 0.6, opacity = 0.7 } = {}) {
    if (this.puffs.length > 220) return;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color, transparent: true, opacity, depthWrite: false }));
    s.position.copy(pos); s.scale.setScalar(size);
    this.scene.add(s);
    this.puffs.push({ s, life, max: life, vel: vel.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, 0, (Math.random() - 0.5) * spread)), size, opacity });
  }
  burst(pos, opts, n = 12) { for (let k = 0; k < n; k++) this.emit(pos, { ...opts, vel: new THREE.Vector3((Math.random() - 0.5) * 8, 3 + Math.random() * 5, (Math.random() - 0.5) * 8) }); }
  update(dt) {
    for (const p of this.puffs) {
      p.life -= dt; p.s.position.addScaledVector(p.vel, dt);
      const k = p.life / p.max;
      p.s.material.opacity = p.opacity * k; p.s.scale.setScalar(p.size * (1 + (1 - k) * 1.8));
    }
    this.puffs = this.puffs.filter(p => { if (p.life > 0) return true; p.s.removeFromParent(); p.s.material.dispose(); return false; });
  }
}
