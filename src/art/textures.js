/* 程序化贴图工厂：所有场景材质均为手绘质感 Canvas 贴图（噪点、AO 边缘、铆钉、污渍细节） */
import * as THREE from 'three';

const cache = new Map();

function make(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

/** 基础噪点 */
function noise(ctx, w, h, alpha, dark = true, light = true) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * alpha * 255;
    if (n < 0 && !dark) continue;
    if (n > 0 && !light) continue;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

/** 边缘 AO（四边压暗 + 顶部微亮），体积感关键 */
function edgeAO(ctx, w, h, strength = 0.28, topLight = 0.16) {
  let g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, `rgba(255,255,255,${topLight})`);
  g.addColorStop(0.18, 'rgba(255,255,255,0)');
  g.addColorStop(0.8, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, `rgba(0,0,0,${strength * 0.7})`);
  g.addColorStop(0.12, 'rgba(0,0,0,0)');
  g.addColorStop(0.88, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${strength * 0.7})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function scratches(ctx, w, h, n, color = 'rgba(255,255,255,0.10)') {
  ctx.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    ctx.lineWidth = Math.random() * 1.2 + 0.3;
    ctx.beginPath();
    const x = Math.random() * w, y = Math.random() * h;
    const a = Math.random() * Math.PI * 2, l = 4 + Math.random() * 26;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
}

function stains(ctx, w, h, n, color) {
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 6 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

/* ============ 各类贴图 ============ */

function texConcrete(base = '#8d9299') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  stains(x, 256, 256, 10, 'rgba(60,62,70,0.16)');
  stains(x, 256, 256, 6, 'rgba(255,255,255,0.10)');
  // 分缝
  x.strokeStyle = 'rgba(40,42,48,0.5)'; x.lineWidth = 3;
  x.strokeRect(1, 1, 254, 254);
  x.beginPath(); x.moveTo(128, 0); x.lineTo(128, 256); x.moveTo(0, 128); x.lineTo(256, 128); x.stroke();
  scratches(x, 256, 256, 14);
  noise(x, 256, 256, 0.16);
  edgeAO(x, 256, 256, 0.22);
  return c;
}

function texBrick(base = '#a2543c', mortar = '#c9b9a4') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = mortar; x.fillRect(0, 0, 256, 256);
  const bw = 62, bh = 30, gap = 5;
  for (let row = 0; row < 8; row++) {
    const off = (row % 2) * (bw / 2 + gap / 2);
    for (let col = -1; col < 5; col++) {
      const bx = col * (bw + gap) + off, by = row * (bh + gap);
      const shade = 0.85 + Math.random() * 0.3;
      x.fillStyle = shadeColor(base, shade);
      roundRect(x, bx, by, bw, bh, 3); x.fill();
      // 砖块高光/底影
      x.fillStyle = 'rgba(255,255,255,0.13)'; x.fillRect(bx + 2, by + 2, bw - 4, 4);
      x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(bx + 2, by + bh - 6, bw - 4, 4);
    }
  }
  stains(x, 256, 256, 7, 'rgba(40,30,24,0.14)');
  noise(x, 256, 256, 0.13);
  edgeAO(x, 256, 256, 0.2);
  return c;
}

function texContainer(base = '#2e7ea8') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  // 瓦楞竖条
  for (let i = 0; i < 16; i++) {
    const bx = i * 16;
    const g = x.createLinearGradient(bx, 0, bx + 16, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.28)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    x.fillStyle = g; x.fillRect(bx, 0, 16, 256);
  }
  // 边框加强梁
  x.fillStyle = shadeColor(base, 0.72);
  x.fillRect(0, 0, 256, 20); x.fillRect(0, 236, 256, 20);
  x.fillStyle = 'rgba(0,0,0,0.25)';
  x.fillRect(0, 20, 256, 3); x.fillRect(0, 233, 256, 3);
  // 铆钉
  x.fillStyle = 'rgba(255,255,255,0.22)';
  for (let i = 0; i < 16; i++) { x.beginPath(); x.arc(8 + i * 16, 10, 2.2, 0, 7); x.fill(); x.beginPath(); x.arc(8 + i * 16, 246, 2.2, 0, 7); x.fill(); }
  stains(x, 256, 256, 8, 'rgba(30,25,18,0.20)');
  scratches(x, 256, 256, 18, 'rgba(0,0,0,0.14)');
  scratches(x, 256, 256, 8, 'rgba(255,255,255,0.10)');
  noise(x, 256, 256, 0.10);
  edgeAO(x, 256, 256, 0.24);
  return c;
}

function texCrate(base = '#8a5a2b') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  // 木板
  for (let i = 0; i < 6; i++) {
    const by = i * 43;
    x.fillStyle = shadeColor(base, 0.85 + Math.random() * 0.3);
    x.fillRect(0, by + 2, 256, 39);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, by + 39, 256, 4);
    x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(0, by + 2, 256, 3);
    // 木纹
    x.strokeStyle = 'rgba(60,35,12,0.25)'; x.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      x.beginPath();
      x.moveTo(0, by + 8 + Math.random() * 28);
      x.bezierCurveTo(80, by + Math.random() * 40, 170, by + Math.random() * 40, 256, by + 8 + Math.random() * 28);
      x.stroke();
    }
  }
  // 边框 + 角铁
  x.strokeStyle = 'rgba(50,30,12,0.75)'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 248);
  x.fillStyle = '#5c6470';
  x.fillRect(0, 0, 26, 26); x.fillRect(230, 0, 26, 26);
  x.fillRect(0, 230, 26, 26); x.fillRect(230, 230, 26, 26);
  x.fillStyle = 'rgba(255,255,255,0.18)';
  x.fillRect(2, 2, 22, 5); x.fillRect(232, 2, 22, 5);
  x.fillRect(2, 232, 22, 5); x.fillRect(232, 232, 22, 5);
  noise(x, 256, 256, 0.12);
  edgeAO(x, 256, 256, 0.24);
  return c;
}

function texMetalPlate(base = '#5a6572') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(255,255,255,0.14)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  g.addColorStop(1, 'rgba(0,0,0,0.18)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  // 钢板拼缝与螺栓
  x.strokeStyle = 'rgba(25,28,34,0.6)'; x.lineWidth = 4;
  x.strokeRect(3, 3, 250, 250);
  x.fillStyle = '#3b424c';
  const bolts = [[14, 14], [242, 14], [14, 242], [242, 242], [128, 14], [128, 242], [14, 128], [242, 128]];
  bolts.forEach(([bx, by]) => {
    x.beginPath(); x.arc(bx, by, 5, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,0.3)';
    x.beginPath(); x.arc(bx - 1.4, by - 1.4, 2, 0, 7); x.fill();
    x.fillStyle = '#3b424c';
  });
  scratches(x, 256, 256, 20, 'rgba(255,255,255,0.08)');
  stains(x, 256, 256, 5, 'rgba(120,70,30,0.10)');   // 锈迹
  noise(x, 256, 256, 0.09);
  edgeAO(x, 256, 256, 0.2);
  return c;
}

function texSand(base = '#c9a25e') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  stains(x, 256, 256, 14, 'rgba(140,100,50,0.13)');
  stains(x, 256, 256, 8, 'rgba(255,240,200,0.14)');
  noise(x, 256, 256, 0.18);
  return c;
}

function texGrass(base = '#5d8c3a') {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${30 + Math.random() * 60},${90 + Math.random() * 70},${25 + Math.random() * 40},0.35)`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 1.5);
  }
  stains(x, 256, 256, 8, 'rgba(40,60,20,0.15)');
  noise(x, 256, 256, 0.12);
  return c;
}

function texAsphalt() {
  const c = make(256, 256), x = c.getContext('2d');
  x.fillStyle = '#4c5157'; x.fillRect(0, 0, 256, 256);
  noise(x, 256, 256, 0.2);
  stains(x, 256, 256, 8, 'rgba(20,20,24,0.18)');
  // 中线漆带（局部）
  x.fillStyle = 'rgba(230,200,80,0.55)';
  x.fillRect(0, 118, 256, 10);
  x.fillStyle = 'rgba(0,0,0,0.2)';
  for (let i = 0; i < 5; i++) x.fillRect(i * 56 + 8, 118, 26, 10);
  return c;
}

/* ============ 武器贴图 ============ */

function texGunMetal(base = '#3d434c') {
  const c = make(128, 128), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  const g = x.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
  g.addColorStop(1, 'rgba(0,0,0,0.2)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  scratches(x, 128, 128, 10, 'rgba(255,255,255,0.09)');
  noise(x, 128, 128, 0.08);
  return c;
}

function texWood(base = '#6b4a26') {
  const c = make(128, 128), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = 'rgba(40,24,8,0.4)';
  for (let i = 0; i < 8; i++) {
    x.lineWidth = 1 + Math.random();
    x.beginPath(); x.moveTo(0, i * 16 + Math.random() * 8);
    x.bezierCurveTo(40, i * 16 + 10, 90, i * 16 - 6, 128, i * 16 + Math.random() * 8);
    x.stroke();
  }
  noise(x, 128, 128, 0.1);
  return c;
}

/* ============ 角色贴图 ============ */

/** 服装布料：底色+织物纹理+阴影皱褶 */
function texCloth(base, fold = true) {
  const c = make(128, 128), x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  // 织物细纹
  x.fillStyle = 'rgba(0,0,0,0.05)';
  for (let i = 0; i < 128; i += 3) x.fillRect(0, i, 128, 1);
  if (fold) {
    x.strokeStyle = 'rgba(0,0,0,0.14)'; x.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      x.beginPath();
      const sy = 20 + Math.random() * 90;
      x.moveTo(10, sy); x.quadraticCurveTo(64, sy + (Math.random() * 20 - 10), 118, sy);
      x.stroke();
    }
    x.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 4; i++) {
      x.beginPath();
      const sy = 24 + Math.random() * 84;
      x.moveTo(10, sy); x.quadraticCurveTo(64, sy + 6, 118, sy);
      x.stroke();
    }
  }
  noise(x, 128, 128, 0.07);
  return c;
}

/** 面部：眼睛+嘴+眉，情绪卡通 */
function texFace(skin, look = 'mean') {
  const c = make(128, 128), x = c.getContext('2d');
  x.fillStyle = skin; x.fillRect(0, 0, 128, 128);
  // 腮部微暗
  const g = x.createRadialGradient(64, 58, 20, 64, 64, 80);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.12)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  // 眼
  const eye = (ex) => {
    x.fillStyle = '#fff';
    x.beginPath(); x.ellipse(ex, 52, 11, 12, 0, 0, 7); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.35)'; x.lineWidth = 2; x.stroke();
    x.fillStyle = '#22262e';
    if (look === 'mean') {
      x.beginPath(); x.arc(ex, 56, 5.5, 0, 7); x.fill();
      // 斜眉
      x.strokeStyle = '#1d2026'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(ex - 12, 36); x.lineTo(ex + 8, 44); x.stroke();
    } else {
      x.beginPath(); x.arc(ex, 52, 5.5, 0, 7); x.fill();
      x.strokeStyle = '#1d2026'; x.lineWidth = 5;
      x.beginPath(); x.moveTo(ex - 9, 34); x.lineTo(ex + 9, 37); x.stroke();
    }
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.beginPath(); x.arc(ex + 2, 53, 1.8, 0, 7); x.fill();
  };
  eye(42); eye(86);
  // 嘴
  x.strokeStyle = '#5b3d33'; x.lineWidth = 4; x.lineCap = 'round';
  x.beginPath();
  if (look === 'mean') { x.moveTo(50, 88); x.lineTo(78, 88); }
  else { x.arc(64, 84, 12, 0.15 * Math.PI, 0.85 * Math.PI); }
  x.stroke();
  noise(x, 128, 128, 0.05);
  return c;
}

export function roundRect(x, a, b, w, h, r) {
  x.beginPath();
  x.moveTo(a + r, b);
  x.arcTo(a + w, b, a + w, b + h, r);
  x.arcTo(a + w, b + h, a, b + h, r);
  x.arcTo(a, b + h, a, b, r);
  x.arcTo(a, b, a + w, b, r);
  x.closePath();
}

function shadeColor(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = Math.min(255, Math.max(0, Math.round(r * k)));
  g = Math.min(255, Math.max(0, Math.round(g * k)));
  b = Math.min(255, Math.max(0, Math.round(b * k)));
  return `rgb(${r},${g},${b})`;
}

/* ============ 对外接口 ============ */

const builders = {
  concrete: () => texConcrete('#8d9299'),
  concrete_dark: () => texConcrete('#6a6f78'),
  brick: () => texBrick('#a2543c'),
  brick_gray: () => texBrick('#7d7f86', '#a9a49a'),
  container_blue: () => texContainer('#2e7ea8'),
  container_red: () => texContainer('#b8452f'),
  container_green: () => texContainer('#3f7d4a'),
  container_orange: () => texContainer('#c8742a'),
  crate: () => texCrate('#8a5a2b'),
  crate_light: () => texCrate('#a87c46'),
  metal: () => texMetalPlate('#5a6572'),
  metal_dark: () => texMetalPlate('#454c56'),
  sand: () => texSand(),
  grass: () => texGrass(),
  asphalt: () => texAsphalt(),
  gunmetal: () => texGunMetal(),
  wood: () => texWood(),
};

export function getTexture(name) {
  if (!cache.has(name)) {
    const src = builders[name] ? builders[name]() : texConcrete();
    const t = new THREE.CanvasTexture(src);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;         // 像素游戏硬边
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    cache.set(name, t);
  }
  return cache.get(name);
}

export function getClothTexture(base) {
  const key = 'cloth_' + base;
  if (!cache.has(key)) {
    const t = new THREE.CanvasTexture(texCloth(base));
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    cache.set(key, t);
  }
  return cache.get(key);
}

export function getFaceTexture(skin, look) {
  const key = 'face_' + skin + '_' + look;
  if (!cache.has(key)) {
    const t = new THREE.CanvasTexture(texFace(skin, look));
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    cache.set(key, t);
  }
  return cache.get(key);
}

/** 材质便捷工厂 */
export function mat(texName, opts = {}) {
  const m = new THREE.MeshLambertMaterial({ map: getTexture(texName), ...opts });
  return m;
}
