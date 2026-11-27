/* 竞技场地图工厂：4 张主题地图（depot/canyon/foundry/oasis），
 * 生成网格 + 碰撞体 + 出生点 + 机器人寻路网格 + 天空光照 */
import * as THREE from 'three';
import { getTexture } from './textures.js';

const CELL = 2;
const HALF = 23;          // 半径(米) → 46x46 场地

export function buildMap(theme) {
  const group = new THREE.Group();
  const colliders = [];    // {min:{x,y,z}, max:{x,y,z}}
  const spawns = [];
  const decor = [];

  const addBox = (tex, x, z, w, h, d, y = 0, solid = true) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshLambertMaterial({ map: repeatTex(tex, w, h, d) });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (solid) {
      colliders.push({
        min: { x: x - w / 2, y, z: z - d / 2 },
        max: { x: x + w / 2, y: y + h, z: z + d / 2 },
      });
    }
    return mesh;
  };

  const addCyl = (x, z, r, h, color, solid = true) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.06, h, 12), new THREE.MeshLambertMaterial({ color }));
    mesh.position.set(x, h / 2, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    if (solid) colliders.push({ min: { x: x - r, y: 0, z: z - r }, max: { x: x + r, y: h, z: z + r } });
    return mesh;
  };

  // ---- 地面 ----
  const groundTexNames = { depot: 'asphalt', canyon: 'sand', foundry: 'metal_dark', oasis: 'grass' };
  const gt = getTexture(groundTexNames[theme] || 'asphalt');
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2), new THREE.MeshLambertMaterial({ map: gt }));
  gt.repeat.set(HALF / 2, HALF / 2);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // ---- 边界围墙 ----
  const wallTex = { depot: 'brick', canyon: 'brick', foundry: 'brick_gray', oasis: 'brick' }[theme];
  const wallH = 4.2;
  addBox(wallTex, 0, -HALF, HALF * 2, wallH, 1.2);
  addBox(wallTex, 0, HALF, HALF * 2, wallH, 1.2);
  addBox(wallTex, -HALF, 0, 1.2, wallH, HALF * 2);
  addBox(wallTex, HALF, 0, 1.2, wallH, HALF * 2);

  // ---- 主题布局（中心对称，保证双方公平）----
  const containerColors = {
    depot: ['container_blue', 'container_red', 'container_orange'],
    canyon: ['container_orange', 'container_red'],
    foundry: ['container_green', 'container_blue'],
    oasis: ['container_blue', 'container_green', 'container_red'],
  }[theme];
  const crateTex = theme === 'canyon' ? 'crate_light' : 'crate';
  const wallBoxTex = { depot: 'concrete', canyon: 'brick', foundry: 'metal', oasis: 'brick' }[theme];

  function container(x, z, rotZ90, ci) {
    const tex = containerColors[ci % containerColors.length];
    if (rotZ90) addBox(tex, x, z, 2.6, 2.6, 6.4);
    else addBox(tex, x, z, 6.4, 2.6, 2.6);
  }
  function crateStack(x, z) {
    addBox(crateTex, x, z, 1.5, 1.2, 1.5);
    addBox(crateTex, x + 0.1, z - 0.08, 1.4, 1.2, 1.4, 1.2);
  }
  function lowWall(x, z, w, d) { addBox(wallBoxTex, x, z, w, 1.35, d); }
  function tower(x, z) {
    // 瞭望塔：4 腿 + 平台（可从箱子跳上）
    const legM = { depot: 'metal', canyon: 'crate', foundry: 'metal_dark', oasis: 'crate' }[theme];
    [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].forEach(([ox, oz]) => addBox(legM, x + ox, z + oz, 0.3, 3.2, 0.3));
    addBox('metal', x, z, 4.2, 0.3, 4.2, 3.2);      // 平台
    addBox('metal', x - 2.05, z, 0.15, 0.9, 4.2, 3.5, false); // 护栏
    addBox('metal', x + 2.05, z, 0.15, 0.9, 4.2, 3.5, false);
    addBox('metal', x, z - 2.05, 4.2, 0.9, 0.15, 3.5, false);
    addBox(crateTex, x + 2.9, z, 1.5, 1.2, 1.5);    // 上塔台阶
    addBox(crateTex, x + 2.9, z + 1.6, 1.5, 2.4, 1.5);
  }
  function barrel(x, z) { addCyl(x, z, 0.42, 1.1, theme === 'canyon' ? 0x8a6a3a : 0x5f6a76); }

  // 中央高台（所有地图同构：中央掩体 + 对角塔 + 环形掩体）
  container(0, 0, false, 0);
  addBox(crateTex, -4.2, 0, 1.5, 1.2, 1.5);
  addBox(crateTex, -4.2, 1.7, 1.5, 2.4, 1.5);
  addBox(crateTex, 4.2, 0, 1.5, 1.2, 1.5);
  addBox(crateTex, 4.2, -1.7, 1.5, 2.4, 1.5);

  lowWall(-9, -9, 6, 1.2); lowWall(9, 9, 6, 1.2);
  lowWall(-9, 9, 1.2, 6); lowWall(9, -9, 1.2, 6);

  container(-14, -3, true, 1); container(14, 3, true, 1);
  container(-3, 14, false, 2); container(3, -14, false, 2);

  crateStack(-17, 10); crateStack(17, -10);
  crateStack(10, 17); crateStack(-10, -17);
  crateStack(-16, -12); crateStack(16, 12);

  tower(-11, 14); tower(11, -14);

  lowWall(0, -18, 8, 1.2); lowWall(0, 18, 8, 1.2);
  lowWall(-18, 0, 1.2, 8); lowWall(18, 0, 1.2, 8);

  barrel(-6.5, 5.5); barrel(6.5, -5.5); barrel(-5.5, -6.5); barrel(5.5, 6.5);
  barrel(-13, 5); barrel(13, -5);

  if (theme === 'oasis') {
    // 棕榈风格立柱装饰（非棕榈树，规避几何树）
    for (const [px, pz] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) addCyl(px, pz, 0.55, 3.4, 0x7a5c34);
  }
  if (theme === 'foundry') {
    // 工厂烟囱装饰柱
    for (const [px, pz] of [[-20, 20], [20, -20]]) addCyl(px, pz, 0.9, 5.5, 0x6a4a3a);
  }

  // ---- 出生点（四边+角落，远离中央）----
  const spawnList = [
    [-19, -19], [19, 19], [-19, 19], [19, -19],
    [0, -19.5], [0, 19.5], [-19.5, 0], [19.5, 0],
    [-10, -19], [10, 19], [-19, 10], [19, -10],
    [12, -6], [-12, 6], [6, 12], [-6, -12],
  ];
  spawnList.forEach(([x, z]) => spawns.push(new THREE.Vector3(x, 0, z)));

  // ---- 寻路网格（2m 格）----
  const N = Math.floor(HALF * 2 / CELL);           // 23
  const blocked = new Uint8Array(N * N);
  for (const c of colliders) {
    if (c.min.y > 1.4) continue;                    // 高台不阻挡地面行走
    const x0 = Math.floor((c.min.x + HALF) / CELL), x1 = Math.floor((c.max.x + HALF) / CELL);
    const z0 = Math.floor((c.min.z + HALF) / CELL), z1 = Math.floor((c.max.z + HALF) / CELL);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      if (ix >= 0 && ix < N && iz >= 0 && iz < N) blocked[iz * N + ix] = 1;
    }
  }
  const waypoints = [];
  for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) {
    if (!blocked[iz * N + ix]) waypoints.push({ x: -HALF + ix * CELL + CELL / 2, z: -HALF + iz * CELL + CELL / 2, ix, iz });
  }

  return { group, colliders, spawns, waypoints, blocked, N, half: HALF, cell: CELL };
}

/** 天空 + 光照 */
export function buildSky(scene, theme) {
  const palettes = {
    depot:   { top: '#3f78c2', bot: '#cfe3ee', sun: 0xfff2d8, hemi: [0xbfd8ff, 0x6b6355], fog: 0xbfd9e8 },
    canyon:  { top: '#3a76c9', bot: '#f2ddb0', sun: 0xffe8c0, hemi: [0xcfe4ff, 0x8a6b45], fog: 0xe8d5ae },
    foundry: { top: '#43506b', bot: '#c7a68a', sun: 0xffd9a0, hemi: [0x9aa8c8, 0x5a5048], fog: 0xb3a493 },
    oasis:   { top: '#2f86d4', bot: '#d8efc8', sun: 0xfff6dd, hemi: [0xc8e8ff, 0x54703e], fog: 0xc9e2d2 },
  };
  const p = palettes[theme] || palettes.depot;

  // 渐变天幕
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 256;
  const x = cv.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, p.top);
  g.addColorStop(0.62, mix(p.top, p.bot, 0.75));
  g.addColorStop(1, p.bot);
  x.fillStyle = g; x.fillRect(0, 0, 16, 256);
  const skyTex = new THREE.CanvasTexture(cv);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 16, 12), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);

  // 云朵（多层椭圆手绘 sprite）
  const cloudCv = document.createElement('canvas');
  cloudCv.width = 256; cloudCv.height = 128;
  const cx = cloudCv.getContext('2d');
  for (let i = 0; i < 10; i++) {
    const ex = 40 + Math.random() * 176, ey = 40 + Math.random() * 48, r = 18 + Math.random() * 26;
    const cg = cx.createRadialGradient(ex, ey, 2, ex, ey, r);
    cg.addColorStop(0, 'rgba(255,255,255,0.92)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = cg;
    cx.beginPath(); cx.ellipse(ex, ey, r * 1.5, r, 0, 0, 7); cx.fill();
  }
  const cloudTex = new THREE.CanvasTexture(cloudCv);
  for (let i = 0; i < 7; i++) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: 0.85, fog: false, depthWrite: false }));
    spr.position.set(-250 + Math.random() * 500, 70 + Math.random() * 60, -250 + Math.random() * 500);
    spr.scale.set(90 + Math.random() * 70, 40 + Math.random() * 20, 1);
    scene.add(spr);
  }

  // 太阳光晕
  const sunCv = document.createElement('canvas');
  sunCv.width = sunCv.height = 128;
  const sx = sunCv.getContext('2d');
  const sg = sx.createRadialGradient(64, 64, 4, 64, 64, 62);
  sg.addColorStop(0, 'rgba(255,250,230,1)');
  sg.addColorStop(0.25, 'rgba(255,240,200,0.85)');
  sg.addColorStop(1, 'rgba(255,240,200,0)');
  sx.fillStyle = sg; sx.fillRect(0, 0, 128, 128);
  const sunSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(sunCv), transparent: true, fog: false, depthWrite: false }));
  sunSpr.position.set(140, 180, -220);
  sunSpr.scale.set(120, 120, 1);
  scene.add(sunSpr);

  // 光照
  const hemi = new THREE.HemisphereLight(p.hemi[0], p.hemi[1], 0.95);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(p.sun, 1.6);
  sun.position.set(60, 90, -40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -60; sun.shadow.camera.right = 60;
  sun.shadow.camera.top = 60; sun.shadow.camera.bottom = -60;
  sun.shadow.camera.far = 260;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.fog = new THREE.Fog(p.fog, 70, 240);

  return { sun, hemi };
}

function repeatTex(name, w, h, d) {
  const t = getTexture(name).clone();
  t.needsUpdate = true;
  const s = Math.max(1, Math.round(Math.max(w, d) / 2));
  t.repeat.set(Math.max(1, Math.round(w / 2.4)), Math.max(1, Math.round(h / 2.4) * (d > w ? 1 : 1)));
  return t;
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round((((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t));
  const g = Math.round((((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t));
  const bl = Math.round(((pa & 255) * (1 - t) + (pb & 255) * t));
  return `rgb(${r},${g},${bl})`;
}
