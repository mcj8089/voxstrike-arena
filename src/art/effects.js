/* 战斗特效：枪口火光、曳光弹、火花、血雾、弹壳、击杀爆彩、受击数字（全部对象池） */
import * as THREE from 'three';
import { rand } from '../core/utils.js';

function flashTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, 'rgba(255,255,230,1)');
  g.addColorStop(0.3, 'rgba(255,210,110,0.95)');
  g.addColorStop(0.7, 'rgba(255,140,40,0.4)');
  g.addColorStop(1, 'rgba(255,120,30,0)');
  x.fillStyle = g;
  x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill();
  // 星芒
  x.strokeStyle = 'rgba(255,240,190,0.9)'; x.lineWidth = 5; x.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2, l = 34 + Math.random() * 22;
    x.beginPath(); x.moveTo(64, 64);
    x.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); x.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dotTexture(color = '255,255,255') {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, `rgba(${color},1)`);
  g.addColorStop(1, `rgba(${color},0)`);
  x.fillStyle = g; x.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
}

export function makeEffects(scene) {
  const flashTex = flashTexture();
  const sparkTex = dotTexture('255,200,90');
  const bloodTex = dotTexture('200,40,40');
  const smokeTex = dotTexture('150,150,150');
  const confettiTexs = [dotTexture('255,90,70'), dotTexture('90,200,255'), dotTexture('255,220,80'), dotTexture('120,255,120')];

  // ---- 枪口火光（sprite 池）----
  const flashes = [];
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.visible = false;
    scene.add(s);
    flashes.push({ s, life: 0 });
  }
  // ---- 点光（枪口）----
  const mlight = new THREE.PointLight(0xffb050, 0, 9, 2);
  scene.add(mlight);
  let mlightLife = 0;

  // ---- 曳光弹（拉伸盒池）----
  const tracers = [];
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95 }));
    m.visible = false;
    scene.add(m);
    tracers.push({ m, life: 0, vel: new THREE.Vector3() });
  }

  // ---- 粒子（火花/血/烟/彩纸 共用池）----
  const parts = [];
  for (let i = 0; i < 160; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, transparent: true, depthWrite: false }));
    s.visible = false;
    scene.add(s);
    parts.push({ s, life: 0, ttl: 1, vel: new THREE.Vector3(), grav: 0, grow: 0 });
  }
  let partIdx = 0;

  function spawnPart(tex, pos, vel, ttl, size, grav = 0, additive = false, grow = 0) {
    const p = parts[partIdx]; partIdx = (partIdx + 1) % parts.length;
    p.s.material.map = tex;
    p.s.material.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    p.s.material.needsUpdate = true;
    p.s.position.copy(pos);
    p.s.scale.setScalar(size);
    p.s.material.opacity = 1;
    p.s.visible = true;
    p.vel.copy(vel);
    p.life = ttl; p.ttl = ttl; p.grav = grav; p.grow = grow;
  }

  const api = {
    muzzleFlash(pos, dir) {
      const f = flashes.find((f) => f.life <= 0) || flashes[0];
      f.s.position.copy(pos).addScaledVector(dir, 0.12);
      f.s.scale.setScalar(rand(0.35, 0.55));
      f.s.material.rotation = Math.random() * Math.PI;
      f.s.visible = true;
      f.life = 0.055;
      mlight.position.copy(pos);
      mlight.intensity = 3.2;
      mlightLife = 0.06;
    },
    tracer(from, to) {
      const t = tracers.find((t) => t.life <= 0) || tracers[0];
      const len = from.distanceTo(to);
      t.m.position.copy(from).lerp(to, 0.5);
      t.m.lookAt(to);
      t.m.scale.z = len;
      t.m.visible = true;
      t.life = 0.09;
    },
    impact(pos, normal) {
      for (let i = 0; i < 5; i++) {
        const v = normal.clone().multiplyScalar(rand(2, 5)).add(new THREE.Vector3(rand(-2, 2), rand(0.5, 3), rand(-2, 2)));
        spawnPart(sparkTex, pos, v, rand(0.18, 0.34), rand(0.05, 0.11), 12, true);
      }
      spawnPart(smokeTex, pos, new THREE.Vector3(rand(-0.3, 0.3), rand(0.4, 0.9), rand(-0.3, 0.3)), rand(0.4, 0.7), rand(0.16, 0.26), -1, false, 0.5);
    },
    blood(pos, dir) {
      for (let i = 0; i < 7; i++) {
        const v = dir.clone().multiplyScalar(rand(1.5, 4)).add(new THREE.Vector3(rand(-1.6, 1.6), rand(0.4, 2.6), rand(-1.6, 1.6)));
        spawnPart(bloodTex, pos, v, rand(0.25, 0.5), rand(0.07, 0.16), 10);
      }
    },
    shell(pos, right) {
      const v = right.clone().multiplyScalar(rand(1.4, 2.4)).add(new THREE.Vector3(0, rand(1.6, 2.6), 0));
      spawnPart(sparkTex, pos, v, rand(0.5, 0.8), rand(0.035, 0.055), 14);
    },
    confetti(pos) {
      for (let i = 0; i < 22; i++) {
        const tex = confettiTexs[i % confettiTexs.length];
        const v = new THREE.Vector3(rand(-3.5, 3.5), rand(3, 7), rand(-3.5, 3.5));
        spawnPart(tex, pos, v, rand(0.6, 1.1), rand(0.07, 0.13), 9);
      }
    },
    dust(pos) {
      spawnPart(smokeTex, pos, new THREE.Vector3(rand(-0.4, 0.4), rand(0.3, 0.8), rand(-0.4, 0.4)), rand(0.3, 0.5), rand(0.1, 0.2), -1, false, 0.4);
    },

    update(dt) {
      for (const f of flashes) {
        if (f.life > 0) {
          f.life -= dt;
          if (f.life <= 0) f.s.visible = false;
        }
      }
      if (mlightLife > 0) { mlightLife -= dt; mlight.intensity = Math.max(0, mlight.intensity - dt * 60); if (mlightLife <= 0) mlight.intensity = 0; }
      for (const t of tracers) {
        if (t.life > 0) {
          t.life -= dt;
          t.m.material.opacity = Math.max(0, t.life / 0.09);
          if (t.life <= 0) t.m.visible = false;
        }
      }
      for (const p of parts) {
        if (p.life > 0) {
          p.life -= dt;
          p.vel.y -= p.grav * dt;
          p.s.position.addScaledVector(p.vel, dt);
          if (p.grow) p.s.scale.addScalar(p.grow * dt);
          p.s.material.opacity = Math.max(0, p.life / p.ttl);
          if (p.life <= 0) p.s.visible = false;
        }
      }
    },
  };
  return api;
}
