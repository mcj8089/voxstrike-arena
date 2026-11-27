/* 机器人 AI：FSM（巡逻/追捕/交战/死亡）+ 网格 A* 寻路 + 技能分级瞄准（后坐压枪/反应延迟/走位） */
import * as THREE from 'three';
import { rand, randInt, pick, dampAngle, now } from '../core/utils.js';
import { WEAPONS, damageAt } from './weapons.js';
import { Engine } from './engine.js';
import { SKINS } from '../art/characters.js';

const EYE_H = 1.5;

/* ---------------- A* 网格寻路 ---------------- */
class Pathfinder {
  constructor(map) { this.map = map; }

  cellOf(x, z) {
    const { half, cell, N } = this.map;
    const ix = Math.floor((x + half) / cell);
    const iz = Math.floor((z + half) / cell);
    if (ix < 0 || ix >= N || iz < 0 || iz >= N) return null;
    return iz * N + ix;
  }

  worldOf(ci) {
    const { half, cell, N } = this.map;
    const ix = ci % N, iz = Math.floor(ci / N);
    return { x: -half + ix * cell + cell / 2, z: -half + iz * cell + cell / 2 };
  }

  isFree(ci) { return !this.map.blocked[ci]; }

  /** 八方向 A*，返回世界坐标点列表 */
  find(fromX, fromZ, toX, toZ) {
    const { N } = this.map;
    let start = this.cellOf(fromX, fromZ);
    let goal = this.cellOf(toX, toZ);
    if (start === null || goal === null) return null;
    if (!this.isFree(start)) start = this.nearestFree(start);
    if (!this.isFree(goal)) goal = this.nearestFree(goal);
    if (start === null || goal === null) return null;
    if (start === goal) return [this.worldOf(goal)];

    const open = new MinHeap();
    const g = new Float32Array(N * N).fill(Infinity);
    const came = new Int32Array(N * N).fill(-1);
    const closed = new Uint8Array(N * N);
    g[start] = 0;
    open.push(start, this.h(start, goal));
    const gx = goal % N, gz = Math.floor(goal / N);

    let found = false;
    let guard = 0;
    while (open.size && guard++ < 3000) {
      const cur = open.pop();
      if (cur === goal) { found = true; break; }
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % N, cz = Math.floor(cur / N);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
        const ni = nz * N + nx;
        if (this.map.blocked[ni] || closed[ni]) continue;
        if (dx && dz && (this.map.blocked[cz * N + nx] || this.map.blocked[nz * N + cx])) continue; // 防斜穿角
        const cost = g[cur] + (dx && dz ? 1.414 : 1);
        if (cost < g[ni]) {
          g[ni] = cost;
          came[ni] = cur;
          open.push(ni, cost + this.h(ni, goal));
        }
      }
    }
    if (!found) return null;
    const path = [];
    let c = goal;
    while (c !== -1 && c !== start) { path.push(this.worldOf(c)); c = came[c]; }
    path.reverse();
    return path;
  }

  nearestFree(ci) {
    const { N } = this.map;
    const cx = ci % N, cz = Math.floor(ci / N);
    for (let r = 1; r < 6; r++) {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const nx = cx + dx, nz = cz + dz;
        if (nx < 0 || nx >= N || nz < 0 || nz >= N) continue;
        const ni = nz * N + nx;
        if (!this.map.blocked[ni]) return ni;
      }
    }
    return null;
  }

  h(a, b) {
    const { N } = this.map;
    const dx = Math.abs((a % N) - (b % N)), dz = Math.abs(Math.floor(a / N) - Math.floor(b / N));
    return (dx + dz) + (1.414 - 2) * Math.min(dx, dz);   // octile，可采纳
  }
}

class MinHeap {
  constructor() { this.a = []; this.p = []; }
  get size() { return this.a.length; }
  push(v, pri) {
    this.a.push(v); this.p.push(pri);
    let i = this.a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.p[parent] <= this.p[i]) break;
      this._swap(i, parent); i = parent;
    }
  }
  pop() {
    const top = this.a[0];
    const last = this.a.length - 1;
    this._swap(0, last);
    this.a.pop(); this.p.pop();
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let m = i;
      if (l < this.a.length && this.p[l] < this.p[m]) m = l;
      if (r < this.a.length && this.p[r] < this.p[m]) m = r;
      if (m === i) break;
      this._swap(i, m); i = m;
    }
    return top;
  }
  _swap(i, j) {
    [this.a[i], this.a[j]] = [this.a[j], this.a[i]];
    [this.p[i], this.p[j]] = [this.p[j], this.p[i]];
  }
}

/* ---------------- 机器人 ---------------- */
export class Bot {
  constructor(ctx, name, skill, weaponKey, spawnPos) {
    this.ctx = ctx;
    this.isPlayer = false;
    this.name = name;
    this.skill = skill;                        // 0~1
    this.weapon = WEAPONS[weaponKey] || WEAPONS.ar;
    this.pos = spawnPos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = rand(-Math.PI, Math.PI);
    this.hp = 100;
    this.alive = true;
    this.kills = 0; this.deaths = 0;
    this.state = 'patrol';
    this.target = null;
    this.lastSeen = null;                      // { pos, time }
    this.path = null; this.pathIdx = 0;
    this.repathT = 0;
    this.losT = 0;
    this.hasLOS = false;
    this.reactT = 0;
    this.fireCd = 0;
    this.burstLeft = 0;
    this.burstCd = 0;
    this.strafeDir = 1;
    this.strafeT = 0;
    this.walkPhase = 0;
    this.stateT = 0;
    this.deathT = 0;
    this.respawnT = 0;
    this.aimError = 0;
    this.spawnPos = spawnPos.clone();

    // 视觉
    this.char = ctx.makeBotVisual(this);
    this.char.setName(name, '#ffd080');
  }

  get eyePos() { return new THREE.Vector3(this.pos.x, this.pos.y + EYE_H, this.pos.z); }
  get feetPos() { return this.pos.clone(); }

  spawn(pos) {
    this.pos.copy(pos || this.spawnPos);
    this.hp = 100;
    this.alive = true;
    this.state = 'patrol';
    this.target = null;
    this.path = null;
    this.lastSeen = null;
    this.char.reset();
    this.char.showTag(true);
    this.char.setTagHp(1);
  }

  /* ============ FSM ============ */
  update(dt, allChars) {
    if (!this.alive) {
      this.deathT += dt;
      this.char.deathPose(this.deathT);
      this.respawnT -= dt;
      if (this.respawnT <= 0) this.ctx.match.respawn(this);
      return;
    }
    this.stateT += dt;

    // 目标感知（节流）
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.22 + Math.random() * 0.1;
      this.sense(allChars);
    }

    switch (this.state) {
      case 'patrol': this.doPatrol(dt); break;
      case 'hunt': this.doHunt(dt); break;
      case 'combat': this.doCombat(dt); break;
    }

    // 移动 + 动画 + 分离
    this.separate(allChars);
    this.moveCollide(dt);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.walkPhase += dt * (2 + speed * 1.6);
    this.char.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.char.group.rotation.y = this.yaw + Math.PI;   // 模型面向 -Z 时 +PI 修正
    this.char.walk(this.walkPhase, Math.min(1, speed / 4), speed > 6);
    this.char.aimPitch(this._aimPitch || 0);
  }

  sense(allChars) {
    // FFA：选最近可见敌人（含玩家与其他机器人）
    let best = null, bestD = 1e9;
    const eye = this.eyePos;
    for (const c of allChars) {
      if (c === this || !c.alive) continue;
      const d = eye.distanceTo(c.eyePos || c.eyePos);
      if (d > 55) continue;
      if (!this.canSee(c, eye)) continue;
      if (d < bestD) { bestD = d; best = c; }
    }
    if (best) {
      const newTarget = best !== this.target;
      this.target = best;
      this.lastSeen = { pos: best.feetPos.clone(), time: now() };
      this.hasLOS = true;
      if (this.state !== 'combat') {
        this.state = 'combat';
        this.stateT = 0;
        // 反应延迟：技能越高越快
        this.reactT = Math.max(0.08, 0.55 - this.skill * 0.45) + (newTarget ? 0.12 : 0);
        this.burstLeft = 0;
      }
    } else {
      this.hasLOS = false;
      if (this.state === 'combat') {
        this.state = 'hunt';
        this.stateT = 0;
        this.path = null;
      }
    }
  }

  canSee(c, eye) {
    const to = (c.eyePos || c.eyePos);
    const dir = to.clone().sub(eye);
    const dist = dir.length();
    dir.normalize();
    // 视野角（战斗中放宽）；模型正面 = -Z，mesh rotation.y = yaw+π → 朝向 = (sin yaw, cos yaw)
    const facing = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const dot = facing.dot(new THREE.Vector3(dir.x, 0, dir.z).normalize());
    const fov = this.state === 'combat' ? -0.5 : 0.1;
    if (dot < fov && dist > 4) return false;
    const hit = Engine.rayAABBs(eye, dir, this.ctx.map.colliders, dist - 0.4);
    return !hit;
  }

  /* --- 巡逻：随机路点游走 --- */
  doPatrol(dt) {
    this._aimPitch = 0;
    if (!this.path || this.pathIdx >= this.path.length) {
      const wp = pick(this.ctx.map.waypoints);
      this.path = this.ctx.pathfinder.find(this.pos.x, this.pos.z, wp.x, wp.z);
      this.pathIdx = 0;
      if (!this.path) { this.vel.x = this.vel.z = 0; return; }
    }
    this.followPath(dt, 3.2 + this.skill * 1.4);
  }

  /* --- 追捕：前往最后目击点 --- */
  doHunt(dt) {
    this._aimPitch = 0;
    const forgetAfter = 6;
    if (!this.lastSeen || now() - this.lastSeen.time > forgetAfter) {
      this.state = 'patrol'; this.path = null; return;
    }
    this.repathT -= dt;
    if ((!this.path || this.pathIdx >= this.path.length) && this.repathT <= 0) {
      this.repathT = 1.2;
      this.path = this.ctx.pathfinder.find(this.pos.x, this.pos.z, this.lastSeen.pos.x, this.lastSeen.pos.z);
      this.pathIdx = 0;
    }
    if (this.path && this.pathIdx < this.path.length) {
      this.followPath(dt, 4.6 + this.skill * 1.8);
    } else {
      this.vel.x = this.vel.z = 0;
      // 到达仍未见 → 回巡逻
      if (this.stateT > 1.5) { this.state = 'patrol'; this.path = null; }
    }
  }

  /* --- 交战：走位 + 瞄准 + 点射 --- */
  doCombat(dt) {
    const t = this.target;
    if (!t || !t.alive) { this.state = 'patrol'; this.target = null; return; }

    // 反应延迟
    if (this.reactT > 0) { this.reactT -= dt; this.vel.x = this.vel.z = 0; return; }

    const w = this.weapon;
    const eye = this.eyePos;
    const tEye = t.eyePos || t.eyePos;
    const dist = eye.distanceTo(tEye);

    // 理想交战距离
    const prefer = w.key === 'shotgun' ? 6 : w.key === 'sniper' ? 26 : 13;
    const toT = tEye.clone().sub(eye); toT.y = 0;
    const flatDist = toT.length() || 0.001;
    toT.divideScalar(flatDist);

    // 走位：侧向横移 + 距离保持
    this.strafeT -= dt;
    if (this.strafeT <= 0) { this.strafeT = rand(0.7, 1.6); this.strafeDir = Math.random() < 0.5 ? -1 : 1; }
    const side = new THREE.Vector3(-toT.z, 0, toT.x).multiplyScalar(this.strafeDir);
    const fwd = toT.clone().multiplyScalar(flatDist > prefer + 4 ? 1 : (flatDist < prefer - 4 ? -1 : 0));
    const mv = side.add(fwd).normalize().multiplyScalar(3.4 + this.skill * 1.6);
    this.vel.x = dampTo(this.vel.x, mv.x, dt);
    this.vel.z = dampTo(this.vel.z, mv.z, dt);
    // 失去视线时绕墙接近
    if (!this.hasLOS) {
      this.repathT -= dt;
      if (this.repathT <= 0 || !this.path) {
        this.repathT = 1.0;
        this.path = this.ctx.pathfinder.find(this.pos.x, this.pos.z, this.lastSeen ? this.lastSeen.pos.x : t.feetPos.x, this.lastSeen ? this.lastSeen.pos.z : t.feetPos.z);
        this.pathIdx = 0;
      }
      if (this.path && this.pathIdx < this.path.length) {
        const wp = this.path[this.pathIdx];
        const d2 = Math.hypot(wp.x - this.pos.x, wp.z - this.pos.z);
        if (d2 < 0.9) this.pathIdx++;
        else {
          const dir = new THREE.Vector3(wp.x - this.pos.x, 0, wp.z - this.pos.z).normalize();
          this.vel.x = dampTo(this.vel.x, dir.x * 4.5, dt);
          this.vel.z = dampTo(this.vel.z, dir.z * 4.5, dt);
        }
      }
    }

    // 瞄准：朝向 + 俯仰（带误差）
    const desiredYaw = Math.atan2(-toT.x, -toT.z) + Math.PI;
    this.yaw = dampAngle(this.yaw, desiredYaw, 8 + this.skill * 6, dt);
    const dy = tEye.y - eye.y;
    this._aimPitch = Math.atan2(dy, flatDist);

    // 射击
    this.fireCd -= dt;
    if (this.reactT <= 0 && this.hasLOS && Math.abs(angDiff(this.yaw, desiredYaw)) < 0.14) {
      if (this.burstLeft <= 0) {
        this.burstCd -= dt;
        if (this.burstCd <= 0) {
          this.burstLeft = w.auto ? randInt(3, 6) : 1;
          this.burstCd = w.auto ? rand(0.35, 0.8) * (1.4 - this.skill * 0.7) : (w.key === 'sniper' ? rand(1.2, 2.2) : rand(0.5, 1.0));
        }
      } else if (this.fireCd <= 0) {
        this.burstLeft--;
        this.botFire(t, eye, tEye, dist);
        this.fireCd = 60 / w.rpm;
      }
    }
  }

  botFire(target, eye, tEye, dist) {
    const w = this.weapon;
    const ctx = this.ctx;
    // 技能误差：0.02(菜) → 0.004(大神)，移动/距离加成
    const baseErr = 0.028 - this.skill * 0.024;
    const err = baseErr + Math.min(0.02, dist * 0.0004) + (Math.hypot(this.vel.x, this.vel.z) > 4 ? 0.006 : 0);
    const dir = tEye.clone().sub(eye).normalize();
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();
    dir.addScaledVector(right, rand(-err, err)).addScaledVector(up, rand(-err, err)).normalize();

    ctx.match.fireHitscan(this, eye, dir, w, eye.clone().addScaledVector(dir, 0.5));
    ctx.audio.play('shoot_' + w.key, { dist, maxDist: 46, pan: panFor(ctx, this.pos) });
    ctx.effects.muzzleFlash(eye.clone().addScaledVector(dir, 0.55), dir);
  }

  followPath(dt, speed) {
    if (!this.path || this.pathIdx >= this.path.length) { this.vel.x = this.vel.z = 0; return; }
    const wp = this.path[this.pathIdx];
    const dx = wp.x - this.pos.x, dz = wp.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.8) { this.pathIdx++; return; }
    const dirX = dx / d, dirZ = dz / d;
    this.vel.x = dampTo(this.vel.x, dirX * speed, dt);
    this.vel.z = dampTo(this.vel.z, dirZ * speed, dt);
    const desiredYaw = Math.atan2(-dirX, -dirZ) + Math.PI;
    this.yaw = dampAngle(this.yaw, desiredYaw, 10, dt);
  }

  separate(allChars) {
    for (const c of allChars) {
      if (c === this || !c.alive) continue;
      const dx = this.pos.x - c.pos.x, dz = this.pos.z - c.pos.z;
      const d2 = dx * dx + dz * dz;
      const minD = 1.0;
      if (d2 < minD * minD && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (minD - d) * 0.5;
        this.pos.x += (dx / d) * push;
        this.pos.z += (dz / d) * push;
      }
    }
  }

  moveCollide(dt) {
    const r = 0.4;
    this.pos.x += this.vel.x * dt;
    for (const b of this.ctx.map.colliders) {
      if (b.min.y > 1.2) continue;
      if (this.pos.x + r <= b.min.x || this.pos.x - r >= b.max.x) continue;
      if (this.pos.z + r <= b.min.z || this.pos.z - r >= b.max.z) continue;
      this.pos.x = this.vel.x > 0 ? b.min.x - r : b.max.x + r;
    }
    this.pos.z += this.vel.z * dt;
    for (const b of this.ctx.map.colliders) {
      if (b.min.y > 1.2) continue;
      if (this.pos.x + r <= b.min.x || this.pos.x - r >= b.max.x) continue;
      if (this.pos.z + r <= b.min.z || this.pos.z - r >= b.max.z) continue;
      this.pos.z = this.vel.z > 0 ? b.min.z - r : b.max.z + r;
    }
    const lim = this.ctx.map.half - 1.6;
    this.pos.x = Math.max(-lim, Math.min(lim, this.pos.x));
    this.pos.z = Math.max(-lim, Math.min(lim, this.pos.z));
  }

  takeDamage(dmg, from, isHead) {
    if (!this.alive) return false;
    this.hp -= dmg;
    this.char.setTagHp(this.hp / 100);
    // 被打时立即警觉
    if (from && from !== this && from.alive) {
      this.lastSeen = { pos: from.feetPos.clone(), time: now() };
      if (this.state !== 'combat' && this.canSee(from, this.eyePos)) {
        this.state = 'combat';
        this.target = from;
        this.reactT = Math.max(0.06, 0.4 - this.skill * 0.34);
      } else if (this.state === 'patrol') {
        this.state = 'hunt';
        this.path = null;
      }
    }
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.deaths++;
      this.deathT = 0;
      this.respawnT = 3.2 + Math.random() * 1.6;
      this.char.showTag(false);
      this.ctx.audio.play('death', { dist: this.ctx.player ? this.ctx.player.pos.distanceTo(this.pos) : 0, maxDist: 40, pan: panFor(this.ctx, this.pos) });
      this.ctx.match.onDeath(this, from);
      return true;
    }
    return false;
  }

  hitboxes() {
    const p = this.pos;
    return {
      head: { min: { x: p.x - 0.27, y: p.y + 1.2, z: p.z - 0.27 }, max: { x: p.x + 0.27, y: p.y + 1.72, z: p.z + 0.27 } },
      body: { min: { x: p.x - 0.36, y: p.y, z: p.z - 0.36 }, max: { x: p.x + 0.36, y: p.y + 1.2, z: p.z + 0.36 } },
    };
  }
}

/* ---------------- 工具 ---------------- */
function dampTo(cur, target, dt) {
  return cur + (target - cur) * Math.min(1, dt * 10);
}
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function panFor(ctx, pos) {
  if (!ctx.player) return 0;
  const cam = ctx.camera;
  const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const rel = pos.clone().sub(cam.position);
  const d = rel.length();
  if (d < 0.5) return 0;
  return Math.max(-1, Math.min(1, rel.normalize().dot(right) * 0.8));
}

export function initPathfinder(map) { return new Pathfinder(map); }
