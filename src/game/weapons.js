/* 武器数值表：伤害/射速/散布/后坐/弹匣/换弹/衰减（对齐快节奏街机射击手感） */
export const WEAPONS = {
  ar: {
    key: 'ar', name: 'VECTOR-7 AR', auto: true,
    damage: 24, headMult: 2.0, pellets: 1,
    rpm: 600, spread: 0.011, moveSpread: 0.022, recoil: 0.42,
    mag: 30, reload: 1.9,
    fallStart: 20, fallEnd: 48, minDamage: 11,
    moveMult: 1.0, ads: true, scoped: false,
  },
  smg: {
    key: 'smg', name: 'HORNET SMG', auto: true,
    damage: 16, headMult: 1.8, pellets: 1,
    rpm: 880, spread: 0.02, moveSpread: 0.026, recoil: 0.3,
    mag: 35, reload: 1.6,
    fallStart: 13, fallEnd: 32, minDamage: 7,
    moveMult: 1.06, ads: true, scoped: false,
  },
  shotgun: {
    key: 'shotgun', name: 'MAUL SHOTGUN', auto: false,
    damage: 12, headMult: 1.5, pellets: 8,
    rpm: 78, spread: 0.052, moveSpread: 0.06, recoil: 1.5,
    mag: 6, reload: 2.4,
    fallStart: 9, fallEnd: 24, minDamage: 3,
    moveMult: 1.02, ads: false, scoped: false,
  },
  sniper: {
    key: 'sniper', name: 'LONGSHOT SR', auto: false,
    damage: 95, headMult: 2.0, pellets: 1,
    rpm: 46, spread: 0.055, moveSpread: 0.09, scopedSpread: 0.0012, recoil: 2.1,
    mag: 5, reload: 2.6,
    fallStart: 70, fallEnd: 120, minDamage: 60,
    moveMult: 0.88, ads: false, scoped: true,
  },
  pistol: {
    key: 'pistol', name: 'SIDEARM P9', auto: false,
    damage: 20, headMult: 2.0, pellets: 1,
    rpm: 390, spread: 0.013, moveSpread: 0.02, recoil: 0.4,
    mag: 12, reload: 1.3,
    fallStart: 16, fallEnd: 36, minDamage: 9,
    moveMult: 1.08, ads: true, scoped: false,
  },
};

export function damageAt(w, dist) {
  if (dist <= w.fallStart) return w.damage;
  if (dist >= w.fallEnd) return w.minDamage;
  const t = (dist - w.fallStart) / (w.fallEnd - w.fallStart);
  return Math.round(w.damage + (w.minDamage - w.damage) * t);
}
