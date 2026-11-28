import * as THREE from '../three.js';
import { DAY_LENGTH } from '../config.js';

// 昼と夜。空の色・太陽・月・窓の明かりをまとめて動かす
const SKY = {
  night:   { top: new THREE.Color('#050a1c'), hor: new THREE.Color('#1b2540') },
  dawn:    { top: new THREE.Color('#3f5f95'), hor: new THREE.Color('#f2a36b') },
  day:     { top: new THREE.Color('#3f8fd6'), hor: new THREE.Color('#cfe6f2') },
};

export class DayNight {
  constructor(scene, renderer) {
    this.scene = scene; this.t = 0.3; // 0 = 真夜中, 0.25 = 日の出, 0.5 = 昼, 0.75 = 日没
    this.sun = new THREE.DirectionalLight('#fff1dc', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 300 });
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
    this.moon = new THREE.DirectionalLight('#9fb4ff', 0.3);
    this.hemi = new THREE.HemisphereLight('#dcecff', '#5a6e45', 1);
    scene.add(this.sun, this.sun.target, this.moon, this.moon.target, this.hemi);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunCol: { value: new THREE.Color('#ffd9a0') } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP;
        void main(){ float h = max(vP.y, 0.0); vec3 c = mix(hor, top, pow(h, 0.55));
          float s = max(dot(vP, sunDir), 0.0); c += sunCol * (pow(s, 600.0) * 3.0 + pow(s, 12.0) * 0.25);
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 16), this.skyMat);
    scene.add(this.sky);
    scene.fog = new THREE.Fog('#cfe6f2', 120, 420);
    this.night = 0; this.speed = 1;
  }
  get hour() { return (this.t * 24) % 24; }
  clock() { const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  update(dt, focus, camera) {
    this.t = (this.t + dt * this.speed / DAY_LENGTH) % 1;
    const a = (this.t - 0.25) * Math.PI * 2;      // 日の出で 0
    const elev = Math.sin(a), sunDir = new THREE.Vector3(Math.cos(a) * 0.8, elev, 0.45).normalize();
    const day = THREE.MathUtils.smoothstep(elev, -0.08, 0.25);
    const dawn = Math.max(0, 1 - Math.abs(elev) / 0.25) * 0.9;
    this.night = 1 - THREE.MathUtils.smoothstep(elev, -0.12, 0.08);
    this.day = day;

    const top = SKY.night.top.clone().lerp(SKY.day.top, day).lerp(SKY.dawn.top, dawn * 0.4);
    const hor = SKY.night.hor.clone().lerp(SKY.day.hor, day).lerp(SKY.dawn.hor, dawn);
    this.skyMat.uniforms.top.value.copy(top); this.skyMat.uniforms.hor.value.copy(hor);
    this.skyMat.uniforms.sunDir.value.copy(sunDir);
    this.scene.fog.color.copy(hor);
    this.sky.position.copy(camera.position);

    this.sun.intensity = 3.2 * day;
    this.sun.color.set('#fff1dc').lerp(new THREE.Color('#ff9a5a'), dawn);
    this.sun.position.copy(focus).addScaledVector(sunDir, 120);
    this.sun.target.position.copy(focus);
    this.sun.castShadow = day > 0.02;
    this.moon.intensity = 0.35 * this.night;
    this.moon.position.copy(focus).add(new THREE.Vector3(-60, 90, -40)); this.moon.target.position.copy(focus);
    this.hemi.intensity = 0.18 + 0.9 * day;
    this.hemi.color.set('#dcecff').lerp(new THREE.Color('#41507a'), this.night);
    return this.night;
  }
}
