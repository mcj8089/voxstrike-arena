/* 武器模型工厂：5 种枪械全部手绘贴图 + 多部件造型（枪管/护木/弹匣/枪托/瞄具） */
import * as THREE from 'three';
import { getTexture } from './textures.js';

function m(tex, opts) { return new THREE.MeshLambertMaterial({ map: getTexture(tex), ...opts }); }
function part(w, h, d, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  return mesh;
}
function cyl(r, len, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mat);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

const GUN = () => m('gunmetal');
const GUN_DARK = () => new THREE.MeshLambertMaterial({ color: 0x25282e });
const GRIP = () => new THREE.MeshLambertMaterial({ color: 0x33373d });
const WOOD = () => m('wood');
const ACCENT_ORANGE = () => new THREE.MeshLambertMaterial({ color: 0xd9822b });
const ACCENT_BLUE = () => new THREE.MeshLambertMaterial({ color: 0x3f6fa8 });
const LENS = () => new THREE.MeshLambertMaterial({ color: 0x86d9ff, emissive: 0x1f4d66 });

/** 每把枪沿 -Z 指向目标（与相机 -Z 一致），原点在握把处 */
export function makeWeaponMesh(type) {
  const g = new THREE.Group();
  switch (type) {
    case 'ar': {   // 突击步枪
      g.add(part(0.07, 0.09, 0.62, GUN(), 0, 0.02, -0.18));            // 机匣
      g.add(part(0.055, 0.055, 0.5, GUN_DARK(), 0, 0.03, -0.72));      // 枪管
      g.add(cyl(0.03, 0.1, GUN_DARK(), 0, 0.03, -1.0));                // 消焰器
      g.add(part(0.075, 0.11, 0.26, GRIP(), 0, -0.01, -0.42));         // 护木
      g.add(part(0.05, 0.2, 0.09, GUN_DARK(), 0, -0.13, -0.3, 0.24));  // 弹匣
      g.add(part(0.06, 0.16, 0.08, GRIP(), 0, -0.12, 0.02, -0.3));     // 握把
      g.add(part(0.06, 0.1, 0.24, GRIP(), 0, 0.0, 0.18));              // 枪托
      g.add(part(0.07, 0.03, 0.3, GUN_DARK(), 0, 0.08, -0.2));         // 上导轨
      g.add(part(0.04, 0.06, 0.06, GUN_DARK(), 0, 0.12, -0.1));        // 准星
      g.add(part(0.05, 0.05, 0.05, LENS(), 0, 0.11, -0.3));            // 红点
      break;
    }
    case 'smg': {  // 冲锋枪
      g.add(part(0.08, 0.09, 0.4, GUN(), 0, 0.01, -0.1));
      g.add(part(0.05, 0.05, 0.22, GUN_DARK(), 0, 0.02, -0.4));
      g.add(part(0.05, 0.26, 0.08, GUN_DARK(), 0, -0.16, -0.12, 0.12)); // 长弹匣
      g.add(part(0.06, 0.15, 0.07, GRIP(), 0, -0.11, 0.06, -0.28));
      g.add(part(0.055, 0.05, 0.2, GUN_DARK(), 0, 0.08, -0.1));        // 折叠托杆
      g.add(part(0.07, 0.09, 0.05, GRIP(), 0, 0.02, 0.18));            // 托板
      g.add(part(0.07, 0.03, 0.16, ACCENT_ORANGE(), 0, 0.07, -0.28));  // 识别条
      break;
    }
    case 'shotgun': { // 霰弹枪
      g.add(part(0.075, 0.09, 0.5, GUN(), 0, 0.02, -0.12));
      g.add(part(0.06, 0.06, 0.6, GUN_DARK(), 0, 0.04, -0.62));        // 主管
      g.add(part(0.05, 0.05, 0.5, GUN_DARK(), 0, -0.03, -0.55));       // 弹仓管
      g.add(part(0.09, 0.07, 0.2, WOOD(), 0, -0.03, -0.42));           // 泵动护木
      g.add(part(0.06, 0.16, 0.09, WOOD(), 0, -0.11, 0.04, -0.32));    // 握把
      g.add(part(0.07, 0.12, 0.3, WOOD(), 0, -0.01, 0.2));             // 枪托
      g.add(part(0.03, 0.04, 0.04, ACCENT_ORANGE(), 0, 0.08, -0.9));   // 珠状准星
      break;
    }
    case 'sniper': { // 狙击枪
      g.add(part(0.07, 0.09, 0.66, GUN(), 0, 0.02, -0.2));
      g.add(part(0.05, 0.05, 0.75, GUN_DARK(), 0, 0.03, -0.88));
      g.add(cyl(0.035, 0.12, GUN_DARK(), 0, 0.03, -1.28));             // 制退器
      g.add(part(0.06, 0.2, 0.08, GUN_DARK(), 0, -0.12, -0.12, 0.15)); // 弹匣
      g.add(part(0.06, 0.16, 0.08, GRIP(), 0, -0.11, 0.06, -0.3));
      g.add(part(0.065, 0.13, 0.34, GRIP(), 0, -0.01, 0.26));          // 托
      g.add(part(0.065, 0.16, 0.06, GUN_DARK(), 0, -0.06, 0.42));      // 托底垫
      // 瞄准镜
      g.add(cyl(0.045, 0.3, GUN_DARK(), 0, 0.13, -0.24));
      g.add(part(0.04, 0.05, 0.04, GUN_DARK(), 0, 0.09, -0.14));
      g.add(part(0.04, 0.05, 0.04, GUN_DARK(), 0, 0.09, -0.34));
      const lens = part(0.06, 0.06, 0.015, LENS(), 0, 0.13, -0.395);
      g.add(lens);
      break;
    }
    default: {      // 手枪
      g.add(part(0.055, 0.07, 0.26, GUN(), 0, 0.02, -0.08));
      g.add(part(0.045, 0.045, 0.1, GUN_DARK(), 0, 0.025, -0.24));
      g.add(part(0.05, 0.13, 0.06, GUN_DARK(), 0, -0.07, 0.0, -0.22)); // 握把
      g.add(part(0.04, 0.1, 0.05, GUN_DARK(), 0, -0.05, -0.02, 0.1));  // 弹匣底
      g.add(part(0.03, 0.03, 0.03, GUN_DARK(), 0, 0.065, -0.18));      // 准星
      g.add(part(0.035, 0.02, 0.08, ACCENT_BLUE(), 0, -0.045, -0.1));  // 扳手护弓
      break;
    }
  }
  g.traverse((n) => { if (n.isMesh) n.castShadow = false; });
  return g;
}
