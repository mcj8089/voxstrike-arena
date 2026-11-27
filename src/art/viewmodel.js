/* 第一人称视图模型：手臂 + 枪械，呼吸浮动/移动摆动/开火后坐/换弹动画/开镜位移 */
import * as THREE from 'three';
import { makeWeaponMesh } from './weapons.js';
import { damp } from '../core/utils.js';

const SKIN_COLOR = 0xe8b98a;
const SLEEVE = 0x3d6fb4;

function armMesh(side) {
  const g = new THREE.Group();
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.3), new THREE.MeshLambertMaterial({ color: SLEEVE }));
  sleeve.position.z = 0.1;
  g.add(sleeve);
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.14), new THREE.MeshLambertMaterial({ color: SKIN_COLOR }));
  hand.position.z = -0.12;
  g.add(hand);
  g.position.x = side * 0.1;
  return g;
}

export function makeViewmodel(camera) {
  const root = new THREE.Group();
  camera.add(root);

  const gunHolder = new THREE.Group();
  root.add(gunHolder);

  const armR = armMesh(1);
  armR.position.set(0.16, -0.13, 0.05);
  armR.rotation.y = -0.1;
  gunHolder.add(armR);
  const armL = armMesh(-1);
  armL.position.set(-0.05, -0.15, -0.3);
  armL.rotation.y = 0.35;
  gunHolder.add(armL);

  let currentMesh = null;
  let currentType = null;
  const muzzle = new THREE.Object3D();

  function setWeapon(type) {
    if (currentType === type) return;
    if (currentMesh) gunHolder.remove(currentMesh);
    currentMesh = makeWeaponMesh(type);
    currentMesh.position.set(0.14, -0.12, -0.28);
    gunHolder.add(currentMesh);
    // 枪口位置（每种枪管长不同）
    const tip = { ar: -1.1, smg: -0.62, shotgun: -0.95, sniper: -1.4, pistol: -0.32 }[type] || -0.8;
    muzzle.position.set(0.14, -0.09, -0.28 + tip);
    currentType = type;
  }

  // 动画状态
  const st = {
    bobT: 0, recoil: 0, reloadT: 0, reloading: false,
    swayX: 0, swayY: 0, ads: 0, targetAds: 0, adsPos: false,
  };

  const HIP_POS = { x: 0, y: 0, z: 0 };
  const ADS_POS = { x: -0.14, y: 0.045, z: -0.1 };   // 枪贴向屏幕中心

  const api = {
    root, muzzle,
    setWeapon,
    get adsValue() { return st.ads; },

    triggerRecoil(power) { st.recoil = Math.min(1.6, st.recoil + power); },

    startReload(duration) { st.reloading = true; st.reloadT = 0; st.reloadDur = duration; },

    update(dt, opts) {
      const { moveAmt = 0, sprint = false, mouseDX = 0, mouseDY = 0, ads = false, scoped = false } = opts || {};

      // 开镜插值
      st.targetAds = (ads || scoped) ? 1 : 0;
      st.ads = damp(st.ads, st.targetAds, 14, dt);

      // 呼吸 + 走路摆动
      st.bobT += dt * (4 + moveAmt * 7 + (sprint ? 4 : 0));
      const bobA = (0.006 + moveAmt * 0.016) * (1 - st.ads * 0.8);
      const bobX = Math.cos(st.bobT) * bobA;
      const bobY = Math.abs(Math.sin(st.bobT)) * bobA * 1.2 + Math.sin(st.bobT * 0.5) * 0.002;

      // 甩枪惯性
      st.swayX = damp(st.swayX, -mouseDX * 0.0006, 12, dt);
      st.swayY = damp(st.swayY, mouseDY * 0.0006, 12, dt);

      // 后坐
      st.recoil = Math.max(0, st.recoil - dt * 6);
      const recKick = st.recoil * 0.05;
      const recRot = st.recoil * 0.12;

      // 换弹动画：下沉 + 翻转 + 回位
      let rlY = 0, rlRot = 0;
      if (st.reloading) {
        st.reloadT += dt;
        const p = Math.min(1, st.reloadT / st.reloadDur);
        const w = Math.sin(p * Math.PI);
        rlY = -w * 0.22;
        rlRot = w * 0.9;
        if (p >= 1) st.reloading = false;
      }

      // 位置合成
      const px = HIP_POS.x + (ADS_POS.x - HIP_POS.x) * st.ads + bobX + st.swayX;
      const py = HIP_POS.y + (ADS_POS.y - HIP_POS.y) * st.ads + bobY + st.swayY + rlY - recKick * 0.4;
      const pz = HIP_POS.z + (ADS_POS.z - HIP_POS.z) * st.ads + recKick;
      gunHolder.position.set(px, py, pz);
      gunHolder.rotation.set(recRot + rlRot + st.swayY * 2, st.swayX * 2.4 + (st.ads > 0.5 ? 0 : 0.06), st.swayX * 1.2);
      root.rotation.z = Math.cos(st.bobT) * bobA * 2 * (1 - st.ads);

      // 疾跑摆枪
      if (sprint && moveAmt > 0.5) {
        gunHolder.rotation.x += 0.28;
        gunHolder.rotation.y += 0.3;
        gunHolder.rotation.z += 0.12;
      }
    },

    muzzleWorldPos() {
      muzzle.updateWorldMatrix(true, false);
      return muzzle.getWorldPosition(new THREE.Vector3());
    },
  };

  return api;
}
