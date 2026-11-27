/* 体素风格角色工厂：Kour 风格大头小人，带布料/面部手绘贴图、走路/瞄准/死亡动画、名牌与血条 */
import * as THREE from 'three';
import { getClothTexture, getFaceTexture, getTexture, roundRect } from './textures.js';

function partMats(texKey) {
  const m = new THREE.MeshLambertMaterial({ map: getClothTexture(texKey) });
  return m;
}

function box(w, h, d, mat) {
  const g = new THREE.BoxGeometry(w, h, d);
  return new THREE.Mesh(g, mat);
}

/**
 * 构建角色
 * skin: { shirt, pants, skinTone, hair, accent, look:'mean'|'hero', helmet }
 */
export function makeCharacter(skin) {
  const group = new THREE.Group();

  // ---- 尺寸（米）----
  const HEAD = 0.52, TORSO_W = 0.6, TORSO_H = 0.62, TORSO_D = 0.34;
  const ARM_W = 0.18, LEG_W = 0.2, LEG_H = 0.55;
  const hipY = LEG_H;                      // 0.55
  const torsoY = hipY + TORSO_H / 2;       // 0.86
  const headY = hipY + TORSO_H + HEAD / 2; // 1.45

  const skinMat = new THREE.MeshLambertMaterial({ color: skin.skinTone });
  const shirtMat = partMats(skin.shirt);
  const pantsMat = partMats(skin.pants);
  const hairMat = new THREE.MeshLambertMaterial({ color: skin.hair });
  const accentMat = new THREE.MeshLambertMaterial({ color: skin.accent });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x2a2d34 });
  const bootMat = new THREE.MeshLambertMaterial({ color: 0x33363d });

  // ---- 躯干 ----
  const torso = new THREE.Group();
  torso.position.y = torsoY;
  const torsoMesh = box(TORSO_W, TORSO_H, TORSO_D, shirtMat);
  torso.add(torsoMesh);
  // 战术背心
  const vest = box(TORSO_W + 0.06, TORSO_H * 0.62, TORSO_D + 0.07, accentMat);
  vest.position.y = 0.03;
  torso.add(vest);
  // 背心口袋细节（模型正面 = -Z）
  const pouch = box(0.16, 0.14, 0.05, darkMat);
  pouch.position.set(-0.14, -0.05, -(TORSO_D / 2 + 0.06));
  torso.add(pouch);
  const pouch2 = pouch.clone();
  pouch2.position.x = 0.14;
  torso.add(pouch2);
  // 腰带
  const belt = box(TORSO_W + 0.04, 0.09, TORSO_D + 0.04, darkMat);
  belt.position.y = -TORSO_H / 2 + 0.06;
  torso.add(belt);
  group.add(torso);

  // ---- 头 ----
  const head = new THREE.Group();
  head.position.y = headY;
  const faceMat = new THREE.MeshLambertMaterial({ map: getFaceTexture(skin.skinTone, skin.look || 'mean') });
  const hairTop = new THREE.MeshLambertMaterial({ map: getClothTexture(skin.hair) });
  const headMats = [hairMat, hairMat, hairTop, skinMat, hairMat, faceMat]; // +x,-x,+y,-y,+z,-z(face)
  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(HEAD, HEAD, HEAD), headMats);
  head.add(headMesh);
  // 头盔 / 帽子
  if (skin.helmet === 'helmet') {
    const helm = box(HEAD + 0.1, HEAD * 0.5, HEAD + 0.1, accentMat);
    helm.position.y = HEAD * 0.32;
    head.add(helm);
    const brim = box(HEAD + 0.14, 0.06, HEAD * 0.4, accentMat);
    brim.position.set(0, HEAD * 0.14, -HEAD * 0.38);
    head.add(brim);
  } else if (skin.helmet === 'cap') {
    const cap = box(HEAD + 0.08, HEAD * 0.3, HEAD + 0.08, accentMat);
    cap.position.y = HEAD * 0.42;
    head.add(cap);
    const brim = box(HEAD * 0.9, 0.05, HEAD * 0.35, accentMat);
    brim.position.set(0, HEAD * 0.3, -HEAD * 0.55);
    head.add(brim);
  } else if (skin.helmet === 'headset') {
    // 头带 + 耳机
    const band = box(HEAD + 0.08, 0.09, HEAD + 0.08, darkMat);
    band.position.y = HEAD * 0.3;
    head.add(band);
    const ear = box(0.06, 0.2, 0.2, darkMat);
    ear.position.set(HEAD / 2 + 0.04, 0, 0);
    head.add(ear);
    const ear2 = ear.clone(); ear2.position.x = -(HEAD / 2 + 0.04);
    head.add(ear2);
  }
  // 墨镜（原作标志性配件 → 全新造型：战术护目镜）
  if (skin.shades) {
    const goggle = box(HEAD * 0.94, HEAD * 0.24, 0.06, darkMat);
    goggle.position.set(0, 0.03, -(HEAD / 2 + 0.04));
    head.add(goggle);
    const lens = box(HEAD * 0.8, HEAD * 0.14, 0.02, new THREE.MeshLambertMaterial({ color: 0x7fd4ff, emissive: 0x2a5f80 }));
    lens.position.set(0, 0.03, -(HEAD / 2 + 0.075));
    head.add(lens);
  }
  group.add(head);

  // ---- 手臂（肩部 pivot）----
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (TORSO_W / 2 + ARM_W / 2), torsoY + TORSO_H / 2 - 0.06, 0);
    const upper = box(ARM_W, 0.34, ARM_W, shirtMat);
    upper.position.y = -0.17;
    pivot.add(upper);
    const lower = box(ARM_W * 0.9, 0.3, ARM_W * 0.9, skinMat);
    lower.position.y = -0.48;
    pivot.add(lower);
    const hand = box(ARM_W * 0.95, 0.12, ARM_W * 0.95, skinMat);
    hand.position.y = -0.66;
    pivot.add(hand);
    return pivot;
  }
  const armR = makeArm(1);
  const armL = makeArm(-1);
  group.add(armR); group.add(armL);

  // ---- 腿（髋部 pivot）----
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (LEG_W / 2 + 0.03), hipY, 0);
    const upper = box(LEG_W, 0.3, LEG_W, pantsMat);
    upper.position.y = -0.15;
    pivot.add(upper);
    const lower = box(LEG_W * 0.9, 0.25, LEG_W * 0.9, pantsMat);
    lower.position.y = -0.42;
    pivot.add(lower);
    const boot = box(LEG_W * 1.05, 0.12, LEG_W * 1.4, bootMat);
    boot.position.set(0, -0.58, -0.05);
    pivot.add(boot);
    return pivot;
  }
  const legR = makeLeg(1);
  const legL = makeLeg(-1);
  group.add(legR); group.add(legL);

  // ---- 武器挂点（右手前方，模型正面 = -Z）----
  const gunMount = new THREE.Group();
  gunMount.position.set(0.24, torsoY + 0.08, -0.3);
  group.add(gunMount);

  // ---- 名牌 + 血条 ----
  const tag = makeTag('');
  tag.position.y = headY + HEAD / 2 + 0.32;
  tag.visible = false;
  group.add(tag);

  const api = {
    group, head, torso, armL, armR, legL, legR, gunMount, tag,
    hipY, headY, torsoY,
    _skin: skin,

    setName(name, color = '#ffffff') { setTagText(tag, name, color); },
    showTag(v) { tag.visible = v; },
    setTagHp(p) { setTagHp(tag, p); },

    /** 走路动画：phase 连续累加，move=移动量0~1 */
    walk(phase, move, sprint = false) {
      const s = Math.sin(phase) * (sprint ? 1.05 : 0.8) * move;
      const c = Math.cos(phase) * 0.4 * move;
      legR.rotation.x = s;
      legL.rotation.x = -s;
      armR.rotation.x = s * 0.6 + 1.15;     // 端枪姿态（手臂指向 -Z）叠加摆动
      armL.rotation.x = s * 0.35 + 1.15;
      armR.rotation.z = 0.18;
      armL.rotation.z = -0.35;
      torso.position.y = torsoY + Math.abs(c) * 0.04;
      torso.rotation.y = c * 0.06;
      head.rotation.y = -c * 0.04;
    },

    idle(t) {
      const b = Math.sin(t * 2.2) * 0.02;
      legR.rotation.x = legL.rotation.x = 0;
      armR.rotation.x = 1.15 - b; armL.rotation.x = 1.15 + b;
      armR.rotation.z = 0.18; armL.rotation.z = -0.35;
      torso.position.y = torsoY + b * 0.5;
      torso.rotation.y = 0;
      head.rotation.y = Math.sin(t * 0.7) * 0.12;
    },

    /** 瞄准俯仰（弧度） */
    aimPitch(p) {
      armR.rotation.x = 1.15 + p * 0.5;
      armL.rotation.x = 1.15 + p * 0.5;
      head.rotation.x = p * 0.4;
      gunMount.rotation.x = p * 0.5;
    },

    crouchPose(v) {
      torso.position.y = torsoY - v * 0.18;
      group.scale.y = 1 - v * 0.12;
    },

    /** 死亡：整体前倾倒地（由调用者用 updateDeath 驱动） */
    deathPose(t) {
      const k = Math.min(1, t / 0.5);
      const e = 1 - Math.pow(1 - k, 3);
      group.rotation.x = -e * Math.PI / 2 * 0.92;
      group.position.y = Math.sin(Math.min(1, t * 2) * Math.PI) * 0.12;
      armL.rotation.x = -2.6 * e; armR.rotation.x = 0.2;
      armL.rotation.z = -0.9 * e;
    },

    reset() {
      group.rotation.x = 0;
      group.scale.y = 1;
      group.position.y = 0;
      this.walk(0, 0);
    },
  };
  return api;
}

/* ---------- 名牌贴图 ---------- */
function makeTag() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 72;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true }));
  spr.scale.set(1.5, 0.42, 1);
  spr.userData = { cv, tex };
  return spr;
}

function setTagText(spr, name, color) {
  const { cv, tex } = spr.userData;
  const x = cv.getContext('2d');
  x.clearRect(0, 0, 256, 72);
  // 血条底
  x.fillStyle = 'rgba(10,14,20,0.72)';
  roundRect(x, 28, 38, 200, 18, 8); x.fill();
  x.fillStyle = '#39e75f';
  roundRect(x, 31, 41, 194, 12, 5); x.fill();
  // 名字
  x.font = 'bold 26px Arial';
  x.textAlign = 'center';
  x.strokeStyle = 'rgba(0,0,0,0.85)'; x.lineWidth = 5;
  x.strokeText(name, 128, 30);
  x.fillStyle = color;
  x.fillText(name, 128, 30);
  spr.userData.hpW = 194;
  tex.needsUpdate = true;
}

function setTagHp(spr, p) {
  const { cv, tex } = spr.userData;
  const x = cv.getContext('2d');
  x.save();
  x.beginPath(); x.rect(31, 41, 194 * Math.max(0, p), 12); x.clip();
  x.clearRect(31, 41, 194, 12);
  x.fillStyle = p > 0.5 ? '#39e75f' : (p > 0.25 ? '#ffb020' : '#ff4d4d');
  x.fillRect(31, 41, 194, 12);
  x.restore();
  tex.needsUpdate = true;
}

/** 皮肤库：玩家 + 敌方机器人（造型全新设计，不临摹原作） */
export const SKINS = {
  player: { shirt: '#3d6fb4', pants: '#39424e', skinTone: '#e8b98a', hair: '#4a3320', accent: '#e88f2a', look: 'hero', helmet: 'cap', shades: false },
  bot_riot:   { shirt: '#8a3d3d', pants: '#3a3f47', skinTone: '#d9a06e', hair: '#26292e', accent: '#5c2323', look: 'mean', helmet: 'helmet', shades: false },
  bot_punk:   { shirt: '#7a4fa0', pants: '#2f3340', skinTone: '#f0c9a0', hair: '#e35bd8', accent: '#463263', look: 'mean', helmet: 'headset', shades: false },
  bot_desert: { shirt: '#b08d4f', pants: '#6e5b39', skinTone: '#c98f5f', hair: '#3a2f1e', accent: '#7d6538', look: 'mean', helmet: 'cap', shades: true },
  bot_arctic: { shirt: '#5e8ba6', pants: '#41556b', skinTone: '#efc9a6', hair: '#d8dce0', accent: '#3c5a70', look: 'mean', helmet: 'helmet', shades: false },
  bot_toxic:  { shirt: '#5f9c3f', pants: '#37402c', skinTone: '#d9a06e', hair: '#1f2916', accent: '#3f6b2a', look: 'mean', helmet: 'headset', shades: true },
  bot_ember:  { shirt: '#c2622e', pants: '#46352a', skinTone: '#b97f52', hair: '#2c1e14', accent: '#8f3f1a', look: 'mean', helmet: 'helmet', shades: true },
  bot_navy:   { shirt: '#3f5d80', pants: '#2b3646', skinTone: '#e0b48c', hair: '#20242a', accent: '#2c4460', look: 'mean', helmet: 'cap', shades: false },
};
