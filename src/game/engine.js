/* 渲染引擎：Three 场景/相机/主循环 + 射线检测（AABB 手写射线，性能优于逐网格 Raycaster） */
import * as THREE from 'three';
import { clamp } from '../core/utils.js';

const CFG = window.VOX_CONFIG;

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, CFG.render.maxPixelRatio));
    this.renderer.shadowMap.enabled = CFG.render.shadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CFG.render.fov, 1, 0.08, 500);
    this.scene.add(this.camera);

    this.clock = new THREE.Clock();
    this.onUpdate = null;      // (dt, t) => {}
    this.running = false;
    this._acc = 0;

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    const loop = () => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      let dt = this.clock.getDelta();
      dt = clamp(dt, 0, 0.05);         // 掉帧保护
      const t = this.clock.elapsedTime;
      if (this.onUpdate) this.onUpdate(dt, t);
      this.renderer.render(this.scene, this.camera);
    };
    requestAnimationFrame(loop);
  }

  stop() { this.running = false; }

  setFov(f) {
    if (Math.abs(this.camera.fov - f) > 0.01) {
      this.camera.fov = f;
      this.camera.updateProjectionMatrix();
    }
  }

  /* ---------- 射线检测 ---------- */

  /** 射线 vs AABB 列表，返回 {t, point, normal} 或 null */
  static rayAABBs(origin, dir, boxes, maxDist) {
    let best = null;
    for (let i = 0; i < boxes.length; i++) {
      const hit = Engine.rayBox(origin, dir, boxes[i], best ? best.t : maxDist);
      if (hit && (!best || hit.t < best.t)) {
        best = { t: hit.t, point: new THREE.Vector3().copy(dir).multiplyScalar(hit.t).add(origin), normal: hit.normal };
      }
    }
    return best;
  }

  /** slab 法：单 AABB */
  static rayBox(o, d, box, maxT) {
    let tmin = 0, tmax = maxT, axis = -1, sign = 1;
    const mins = [box.min.x, box.min.y, box.min.z];
    const maxs = [box.max.x, box.max.y, box.max.z];
    const os = [o.x, o.y, o.z];
    const ds = [d.x, d.y, d.z];
    for (let a = 0; a < 3; a++) {
      if (Math.abs(ds[a]) < 1e-9) {
        if (os[a] < mins[a] || os[a] > maxs[a]) return null;
      } else {
        const inv = 1 / ds[a];
        let t1 = (mins[a] - os[a]) * inv;
        let t2 = (maxs[a] - os[a]) * inv;
        let s = -1;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
        if (t1 > tmin) { tmin = t1; axis = a; sign = s; }
        if (t2 < tmax) tmax = t2;
        if (tmin > tmax) return null;
      }
    }
    if (axis < 0) return null;   // 起点在盒内（忽略）
    const n = [0, 0, 0];
    n[axis] = sign;
    return { t: tmin, normal: new THREE.Vector3(n[0], n[1], n[2]) };
  }
}
