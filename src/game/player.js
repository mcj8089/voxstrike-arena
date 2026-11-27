/* 玩家：FPS 移动物理（加速度/摩擦/跳跃/蹲伏/踩箱）+ 射击 + 武器切换 + 回血重生 */
import * as THREE from 'three';
import { clamp, damp, rand } from '../core/utils.js';
import { WEAPONS, damageAt } from './weapons.js';
import { Engine } from './engine.js';

const CFG = window.VOX_CONFIG;
const P = CFG.player;
const STEP_H = 0.55;

export class Player {
  constructor(ctx) {
    this.ctx = ctx;               // { camera, map, effects, audio, viewmodel, match, hud }
    this.isPlayer = true;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.grounded = false;
    this.crouch = 0;              // 0..1
    this.alive = true;
    this.hp = P.maxHp;
    this.lastHurt = -99;
    this.height = P.height;
    this.loadout = ['ar', 'pistol'];
    this.slot = 0;
    this.ammo = {};               // { ar: {mag: 30} }
    this.fireCd = 0;
    this.reloadT = 0;
    this.reloading = false;
    this.triggerHeld = false;
    this.moveAmt = 0;
    this.sprinting = false;
    this.respawnT = 0;
    this.deathTime = 0;
    this.kills = 0; this.deaths = 0;
    this.streak = 0; this.bestStreak = 0;
    this.shotsFired = 0; this.shotsHit = 0; this.headshots = 0;
    this.name = 'YOU';
    this.eyeSmooth = P.height;
  }

  get weapon() { return WEAPONS[this.loadout[this.slot]]; }
  get eyePos() { return new THREE.Vector3(this.pos.x, this.pos.y + this.eyeSmooth, this.pos.z); }
  get feetPos() { return this.pos.clone(); }
  get aimDir() {
    const d = new THREE.Vector3(0, 0, -1);
    d.applyQuaternion(this.ctx.camera.quaternion);
    return d.normalize();
  }

  setLoadout(keys) {
    this.loadout = keys.slice();
    this.slot = 0;
    this.ammo = {};
    keys.forEach((k) => { this.ammo[k] = { mag: WEAPONS[k].mag }; });
    this.ctx.viewmodel.setWeapon(keys[0]);
  }

  giveAmmo() { this.loadout.forEach((k) => { this.ammo[k] = { mag: WEAPONS[k].mag }; }); }

  spawn(pos, yaw) {
    this.pos.copy(pos);
    this.pos.y = 0.1;
    this.vel.set(0, 0, 0);
    this.yaw = yaw !== undefined ? yaw : rand(-Math.PI, Math.PI);
    this.pitch = 0;
    this.hp = P.maxHp;
    this.alive = true;
    this.grounded = false;
    this.crouch = 0;
    this.reloading = false;
    this.giveAmmo();
    this.streak = 0;
    this.ctx.camera.rotation.set(0, 0, 0);
  }

  switchSlot(i) {
    if (i < 0 || i >= this.loadout.length || i === this.slot) return;
    this.slot = i;
    this.reloading = false;
    this.ctx.viewmodel.setWeapon(this.loadout[i]);
    this.ctx.audio.play('switch_weapon');
    this.ctx.hud.refreshWeapon(this);
  }

  scrollSlot(dir) {
    const n = this.loadout.length;
    this.switchSlot((this.slot + dir + n) % n);
  }

  startReload() {
    const w = this.weapon;
    const a = this.ammo[w.key];
    if (this.reloading || a.mag >= w.mag || !this.alive) return;
    this.reloading = true;
    this.reloadT = 0;
    this.ctx.audio.play('reload');
    this.ctx.viewmodel.startReload(w.reload);
  }

  /* ---------- 输入 ---------- */
  handleInput(input, dt) {
    if (!this.alive) return;
    const w = this.weapon;
    // 蹲
    const wantCrouch = input.keys.has('ControlLeft') || input.keys.has('KeyC');
    this.crouch = damp(this.crouch, wantCrouch ? 1 : 0, 12, dt);
    this.height = P.crouchHeight + (P.height - P.crouchHeight) * (1 - this.crouch);
    this.sprinting = input.keys.has('ShiftLeft') && !wantCrouch && input.moveLen > 0.1 && this.grounded !== false;

    // 射击
    this.fireCd -= dt;
    if (this.reloading) {
      this.reloadT += dt;
      if (this.reloadT >= w.reload) {
        this.reloading = false;
        this.ammo[w.key].mag = w.mag;
        this.ctx.audio.play('reload_end');
        this.ctx.hud.refreshWeapon(this);
      }
    } else if (input.mouse0 && (w.auto || !this._firedThisPress)) {
      // 半自动：仅当本次按下确实消耗（开火/空仓点击）才锁住，冷却中不置位
      if (this.tryFire()) this._firedThisPress = true;
    }
    if (!input.mouse0) this._firedThisPress = false;
  }

  /** 返回 true = 本次扣动扳机已消耗（成功开火或空仓点击） */
  tryFire() {
    const w = this.weapon;
    const a = this.ammo[w.key];
    if (this.fireCd > 0) return false;
    if (a.mag <= 0) {
      this.ctx.audio.play('empty');
      this.fireCd = 0.25;
      this.startReload();
      return true;
    }
    a.mag--;
    this.fireCd = 60 / w.rpm;
    this.shotsFired++;

    const ctx = this.ctx;
    const origin = this.eyePos;
    const spread = this.currentSpread(w);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(ctx.camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(ctx.camera.quaternion);

    // 枪口世界坐标（特效起点）
    const muzzlePos = ctx.viewmodel.muzzleWorldPos();

    for (let pel = 0; pel < w.pellets; pel++) {
      const dir = this.aimDir.clone();
      if (spread > 0) {
        dir.addScaledVector(right, rand(-spread, spread));
        dir.addScaledVector(up, rand(-spread, spread));
        dir.normalize();
      }
      ctx.match.fireHitscan(this, origin, dir, w, muzzlePos);
    }

    // 后坐 + 特效 + 音效
    this.pitch += w.recoil * 0.0075 * (this.crouch > 0.5 ? 0.7 : 1);
    this.yaw += rand(-1, 1) * w.recoil * 0.0022;
    ctx.viewmodel.triggerRecoil(w.recoil * 0.9);
    ctx.effects.muzzleFlash(muzzlePos, this.aimDir);
    ctx.effects.shell(muzzlePos.clone().addScaledVector(right, 0.12), right);
    ctx.audio.play('shoot_' + w.key);
    ctx.hud.refreshWeapon(this);
    ctx.hud.kickCrosshair(w.recoil);
    return true;
  }

  currentSpread(w) {
    let s = w.spread;
    if (w.scoped && this.ctx.input.adsHeld) s = w.scopedSpread;
    else if (this.ctx.input.adsHeld && w.ads) s = w.spread * 0.45;
    s += (this.moveAmt / P.walkSpeed) * w.moveSpread * 0.6;
    if (!this.grounded) s += w.moveSpread * 1.4;
    if (this.crouch > 0.5) s *= 0.65;
    return s;
  }

  /* ---------- 伤害 ---------- */
  takeDamage(dmg, from, isHead) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.lastHurt = this.ctx.match.time;
    this.ctx.hud.damageFlash(from ? from.feetPos : null, this.eyePos, isHead);
    this.ctx.audio.play('hurt');
    if (this.hp <= 0) {
      this.hp = 0;
      this.die(from);
      return true;
    }
    return false;
  }

  die(killer) {
    this.alive = false;
    this.deaths++;
    this.streak = 0;
    this.respawnT = P.respawnTime;
    this.deathTime = this.ctx.match.time;
    this.ctx.audio.play('death');
    this.ctx.match.onDeath(this, killer);
  }

  /* ---------- 帧更新 ---------- */
  update(dt, input) {
    const ctx = this.ctx;
    if (!this.alive) {
      // 重生倒计时
      this.respawnT -= dt;
      ctx.hud.updateRespawn(Math.max(0, this.respawnT));
      if (this.respawnT <= 0) ctx.match.respawn(this);
      // 视角下沉
      this.eyeSmooth = damp(this.eyeSmooth, 0.4, 6, dt);
      this.applyCamera(dt);
      return;
    }

    // 回血
    if (ctx.match.time - this.lastHurt > P.regenDelay && this.hp < P.maxHp) {
      this.hp = Math.min(P.maxHp, this.hp + P.regenRate * dt);
      ctx.hud.refreshHp(this);
    }

    // ---- 移动 ----
    const wish = new THREE.Vector3(input.moveX, 0, input.moveZ);
    if (wish.lengthSq() > 0) wish.normalize();
    wish.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);

    const crouching = this.crouch > 0.5;
    let speed = P.walkSpeed;
    if (this.sprinting && !crouching) speed = P.sprintSpeed;
    if (crouching) speed = P.crouchSpeed;
    speed *= this.weapon.moveMult;

    const accel = this.grounded ? 60 : 60 * P.airControl;
    const target = wish.multiplyScalar(speed);
    this.vel.x = damp(this.vel.x, target.x, accel / 8, dt);
    this.vel.z = damp(this.vel.z, target.z, accel / 8, dt);

    if (input.jump && this.grounded) {
      this.vel.y = P.jumpVelocity;
      this.grounded = false;
      ctx.audio.play('jump');
    }
    this.vel.y -= P.gravity * dt;

    this.moveWithCollisions(dt);

    this.moveAmt = Math.hypot(this.vel.x, this.vel.z);
    this.input = { moveX: input.moveX, moveZ: input.moveZ };

    // 脚步声
    this._stepT = (this._stepT || 0) + dt * this.moveAmt;
    if (this.grounded && this._stepT > 2.6) {
      this._stepT = 0;
      ctx.audio.play('footstep', { vol: this.sprinting ? 1 : 0.7 });
    }
    // 落地
    if (this.grounded && !this._wasGrounded) {
      ctx.audio.play('land');
      if (this._fallVel > P.fallDamageMinVel) {
        const dmg = Math.round((this._fallVel - P.fallDamageMinVel) * 3.2);
        this.takeDamage(dmg, null, false);
      }
    }
    this._wasGrounded = this.grounded;
    if (!this.grounded) this._fallVel = -this.vel.y;

    // 视高平滑
    this.eyeSmooth = damp(this.eyeSmooth, this.height * 0.97, 16, dt);

    // 相机
    this.applyCamera(dt);

    // 视图模型
    const scoped = this.weapon.scoped && ctx.input.adsHeld;
    ctx.viewmodel.update(dt, {
      moveAmt: clamp(this.moveAmt / P.walkSpeed, 0, 1.2),
      sprint: this.sprinting && this.moveAmt > P.walkSpeed,
      mouseDX: input.dx, mouseDY: input.dy,
      ads: ctx.input.adsHeld && this.weapon.ads,
      scoped,
    });

    // FOV
    const targetFov = scoped ? CFG.render.adsFov : (ctx.input.adsHeld && this.weapon.ads ? CFG.render.fov - 8 : CFG.render.fov);
    if (Math.abs(ctx.engine.camera.fov - targetFov) > 0.1) ctx.engine.setFov(damp(ctx.engine.camera.fov, targetFov, 14, dt));
  }

  applyCamera(dt) {
    const cam = this.ctx.camera;
    cam.position.set(this.pos.x, this.pos.y + this.eyeSmooth, this.pos.z);
    cam.rotation.order = 'YXZ';
    cam.rotation.y = this.yaw;
    cam.rotation.x = this.pitch;
    // 受击摆动
    cam.rotation.z = damp(cam.rotation.z, 0, 8, dt);
  }

  /* ---------- 碰撞（X/Z 分轴 + 站立/踩顶） ---------- */
  moveWithCollisions(dt) {
    const r = P.radius;
    const boxes = this.ctx.map.colliders;

    const tryAxis = (axis, delta) => {
      if (delta === 0) return;
      this.pos[axis] += delta;
      const h = this.height;
      for (const b of boxes) {
        if (this.pos.x + r <= b.min.x || this.pos.x - r >= b.max.x) continue;
        if (this.pos.z + r <= b.min.z || this.pos.z - r >= b.max.z) continue;
        if (this.pos.y + h <= b.min.y || this.pos.y >= b.max.y) continue;
        // 可踩上：顶面略高于脚
        if (b.max.y - this.pos.y <= STEP_H && this.vel.y <= 0.1) {
          this.pos.y = b.max.y;
          this.vel.y = 0;
          this.grounded = true;
          continue;
        }
        // 推出
        if (axis === 'x') {
          this.pos.x = delta > 0 ? b.min.x - r : b.max.x + r;
        } else {
          this.pos.z = delta > 0 ? b.min.z - r : b.max.z + r;
        }
      }
    };

    tryAxis('x', this.vel.x * dt);
    tryAxis('z', this.vel.z * dt);

    // 垂直
    this.pos.y += this.vel.y * dt;
    let onGround = false;
    if (this.pos.y <= 0) { this.pos.y = 0; this.vel.y = 0; onGround = true; }
    for (const b of boxes) {
      if (this.pos.x + r <= b.min.x || this.pos.x - r >= b.max.x) continue;
      if (this.pos.z + r <= b.min.z || this.pos.z - r >= b.max.z) continue;
      // 从上方落到盒顶
      if (this.vel.y <= 0 && this.pos.y >= b.max.y - 0.35 && this.pos.y <= b.max.y + 0.05 && b.max.y - this.pos.y < 0.35) {
        this.pos.y = b.max.y;
        this.vel.y = 0;
        onGround = true;
      }
      // 从下方撞到盒底
      else if (this.vel.y > 0 && this.pos.y + this.height > b.min.y && this.pos.y < b.min.y) {
        this.vel.y = 0;
        this.pos.y = b.min.y - this.height - 0.01;
      }
    }
    this.grounded = onGround || (this.vel.y === 0 && this.pos.y <= 0.001);

    // 场地边界
    const lim = this.ctx.map.half - 1.6;
    this.pos.x = clamp(this.pos.x, -lim, lim);
    this.pos.z = clamp(this.pos.z, -lim, lim);
  }
}

/* 玩家受击 AABB（供机器人射线命中） */
export function playerHitboxes(p) {
  const headR = 0.28;
  const headY = p.pos.y + p.eyeSmooth + 0.05;
  return {
    head: { min: { x: p.pos.x - headR, y: headY - headR, z: p.pos.z - headR }, max: { x: p.pos.x + headR, y: headY + headR, z: p.pos.z + headR } },
    body: { min: { x: p.pos.x - 0.36, y: p.pos.y, z: p.pos.z - 0.36 }, max: { x: p.pos.x + 0.36, y: p.pos.y + p.eyeSmooth - 0.1, z: p.pos.z + 0.36 } },
  };
}
