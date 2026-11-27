/* 对局管理：构建关卡/机器人、命中判定、击杀反馈、计分、胜负结算、暂停 */
import * as THREE from 'three';
import { rand, pick, now, formatTime } from '../core/utils.js';
import { buildMap, buildSky } from '../art/map.js';
import { makeCharacter, SKINS } from '../art/characters.js';
import { makeWeaponMesh } from '../art/weapons.js';
import { makeEffects } from '../art/effects.js';
import { makeViewmodel } from '../art/viewmodel.js';
import { Engine } from './engine.js';
import { Player, playerHitboxes } from './player.js';
import { Bot, initPathfinder } from './bots.js';
import { damageAt } from './weapons.js';
import { audio } from '../core/audio.js';
import { analytics } from '../core/analytics.js';

export class Game {
  constructor({ canvas, hud }) {
    this.engine = new Engine(canvas);
    this.hud = hud;
    this.canvas = canvas;
    this.map = null;
    this.player = null;
    this.bots = [];
    this.effects = null;
    this.viewmodel = null;
    this.pathfinder = null;
    this.input = { keys: new Set(), mouse0: false, moveX: 0, moveZ: 0, moveLen: 0, jump: false, dx: 0, dy: 0, adsHeld: false };
    this.state = 'idle';     // idle | playing | paused | ended
    this.time = 0;
    this.level = null;
    this.killFeed = [];
    this._resultFired = false;
    this.onEnd = null;       // (result) => {}
    this.onPause = null;
    this.match = this;       // Player/Bot 统一通过 ctx.match 访问对局
    this.audio = audio;      // Player/Bot 通过 ctx.audio 播放音效

    this._setupInput();
    this.engine.onUpdate = (dt, t) => this.tick(dt, t);
  }

  /* ================= 关卡搭建 ================= */
  loadLevel(levelCfg, opts = {}) {
    this.disposeLevel();
    this.level = levelCfg;
    this._resultFired = false;

    // 清空场景（保留相机）
    const keep = this.engine.camera;
    for (const child of [...this.engine.scene.children]) {
      if (child !== keep) this.engine.scene.remove(child);
    }

    // 地图
    this.map = buildMap(levelCfg.map);
    this.engine.scene.add(this.map.group);
    buildSky(this.engine.scene, levelCfg.map);

    // 系统
    this.effects = makeEffects(this.engine.scene);
    this.pathfinder = initPathfinder(this.map);
    this.time = 0;
    this.killTarget = levelCfg.killTarget;
    this.timeLimit = levelCfg.timeLimit;

    // 视图模型（挂相机，需先于玩家创建 —— setLoadout 会调用 viewmodel.setWeapon）
    this.camera = this.engine.camera;
    this.viewmodel = makeViewmodel(this.camera);
    this.viewmodel.setWeapon(levelCfg.loadout[0]);

    // 玩家
    this.player = new Player(this);
    const pSpawn = pick(this.map.spawns);
    this.player.setLoadout(levelCfg.loadout);
    this.player.spawn(pSpawn, Math.atan2(pSpawn.x, pSpawn.z));

    // 机器人
    this.bots = [];
    const botCount = levelCfg.bots;
    const skinKeys = Object.keys(SKINS).filter((k) => k !== 'player');
    const weapons = levelCfg.loadout.filter((k) => k !== 'pistol');
    for (let i = 0; i < botCount; i++) {
      const spawn = this.map.spawns[(i + 1) % this.map.spawns.length].clone().add(new THREE.Vector3(rand(-2, 2), 0, rand(-2, 2)));
      const skill = Math.min(1, Math.max(0.05, levelCfg.botSkill + rand(-0.12, 0.12)));
      const wk = pick(weapons);
      const bot = new Bot(this, window.VOX_CONFIG.match.botNamePool[i % 16] + (i >= 16 ? String(i) : ''), skill, wk, spawn);
      bot.spawn();
      this.bots.push(bot);
    }

    this.allChars = [this.player, ...this.bots];
    this.state = 'playing';
    this.hud.showGameUI(true);
    this.hud.refreshAll(this.player, this);
    analytics.gameStart(levelCfg.id);

    // 首次进入教学
    if (!opts.skipTutorial && !this._tutorialShown) return 'tutorial';
    return null;
  }

  makeBotVisual(bot) {
    const skinKeys = Object.keys(SKINS).filter((k) => k !== 'player');
    const skin = SKINS[skinKeys[Math.abs(hashStr(bot.name)) % skinKeys.length]];
    const char = makeCharacter(skin);
    char.showTag(true);
    char.group.position.copy(bot.pos);
    const gun = makeWeaponMesh(bot.weapon.key);
    gun.scale.setScalar(0.9);
    gun.position.set(0, 0, -0.2);
    char.gunMount.add(gun);
    this.engine.scene.add(char.group);
    this._botVisuals.push(char);
    return char;
  }

  disposeLevel() {
    // 移除旧视图模型（挂相机，不清理会叠枪）
    if (this.viewmodel && this.viewmodel.root && this.viewmodel.root.parent) {
      this.viewmodel.root.parent.remove(this.viewmodel.root);
    }
    this.viewmodel = null;
    if (this._botVisuals) {
      for (const c of this._botVisuals) this.engine.scene.remove(c.group);
    }
    this._botVisuals = [];
    // 释放旧地图 GPU 资源
    if (this.map && this.map.group) {
      this.map.group.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
      });
    }
  }

  /* ================= 输入 ================= */
  _setupInput() {
    const I = this.input;
    const keyMap = { KeyW: 'f', KeyS: 'b', KeyA: 'l', KeyD: 'r' };
    this._keyDown = (e) => {
      if (e.repeat) return;
      if (keyMap[e.code]) I.keys.add(keyMap[e.code]);
      else I.keys.add(e.code);
      if (this.state !== 'playing') return;
      if (e.code === 'Space') { I.jump = true; e.preventDefault(); }
      if (e.code === 'KeyR') this.player && this.player.startReload();
      if (e.code === 'Digit1') this.player && this.player.switchSlot(0);
      if (e.code === 'Digit2') this.player && this.player.switchSlot(1);
      if (e.code === 'Digit3') this.player && this.player.switchSlot(2);
      if (e.code === 'Tab') { this.hud.showScoreboard(true, this); e.preventDefault(); }
      // 引导期间 Escape 交给引导（快速跳过），不暂停
      if (e.code === 'Escape' && !this._tutorialActive) this.pause();
    };
    this._keyUp = (e) => {
      if (keyMap[e.code]) I.keys.delete(keyMap[e.code]);
      else I.keys.delete(e.code);
      if (e.code === 'Space') I.jump = false;
      if (e.code === 'Tab') this.hud.showScoreboard(false, this);
    };
    this._mouseDown = (e) => {
      if (this.state !== 'playing') return;
      if (e.button === 0) I.mouse0 = true;
      if (e.button === 2) I.adsHeld = true;
    };
    this._mouseUp = (e) => {
      if (e.button === 0) I.mouse0 = false;
      if (e.button === 2) I.adsHeld = false;
    };
    this._mouseMove = (e) => {
      if (this.state !== 'playing' || !document.pointerLockElement) return;
      const sens = window.VOX_CONFIG.input.sensitivity * (this._settingsSens || 1);
      const zoomScale = (this.input.adsHeld && this.player && (this.player.weapon.ads || this.player.weapon.scoped)) ? window.VOX_CONFIG.input.zoomSensScale : 1;
      this.player.yaw -= e.movementX * sens * zoomScale;
      this.player.pitch -= e.movementY * sens * zoomScale * (window.VOX_CONFIG.input.invertY ? -1 : 1);
      this.player.pitch = Math.max(-1.45, Math.min(1.45, this.player.pitch));
      I.dx = e.movementX; I.dy = e.movementY;
    };
    this._wheel = (e) => {
      if (this.state !== 'playing' || !this.player) return;
      this.player.scrollSlot(e.deltaY > 0 ? 1 : -1);
    };
    this._context = (e) => e.preventDefault();
    this._lockChange = () => {
      if (!document.pointerLockElement && this.state === 'playing') this.pause();
    };

    window.addEventListener('keydown', this._keyDown);
    window.addEventListener('keyup', this._keyUp);
    window.addEventListener('mousedown', this._mouseDown);
    window.addEventListener('mouseup', this._mouseUp);
    window.addEventListener('mousemove', this._mouseMove);
    window.addEventListener('wheel', this._wheel, { passive: true });
    window.addEventListener('contextmenu', this._context);
    document.addEventListener('pointerlockchange', this._lockChange);
  }

  requestLock() {
    if (this.canvas.requestPointerLock) this.canvas.requestPointerLock();
    audio.unlock();
  }

  setSensitivity(s) { this._settingsSens = s; }

  /* ================= 帧循环 ================= */
  tick(dt, t) {
    this.effects && this.effects.update(dt);
    this.hud.update(dt, this.player);
    if (this.state !== 'playing') { this.input.dx = this.input.dy = 0; return; }
    this.time += dt;

    // 输入合成
    const K = this.input.keys;
    const I = this.input;
    I.moveZ = (K.has('f') ? -1 : 0) + (K.has('b') ? 1 : 0);
    I.moveX = (K.has('r') ? 1 : 0) + (K.has('l') ? -1 : 0);
    I.moveLen = Math.hypot(I.moveX, I.moveZ);

    this.player.handleInput(I, dt);
    this.player.update(dt, I);
    for (const b of this.bots) b.update(dt, this.allChars);

    // 计时
    const remain = this.timeLimit - this.time;
    this.hud.updateTimer(remain, this);
    if (remain <= 0) { this.end(false, 'timeup'); return; }

    // 胜负
    if (this.player.kills >= this.killTarget) { this.end(true, 'goal'); return; }
    for (const b of this.bots) {
      if (b.kills >= this.killTarget) { this.end(false, 'botgoal'); return; }
    }

    this.input.dx = this.input.dy = 0;
  }

  /* ================= 命中判定 ================= */
  fireHitscan(shooter, origin, dir, weapon, tracerOrigin) {
    const maxDist = 200;
    // 1) 打墙
    const wallHit = Engine.rayAABBs(origin, dir, this.map.colliders, maxDist);
    let wallT = wallHit ? wallHit.t : maxDist;

    // 2) 打人（含玩家/机器人）
    let hitChar = null, hitT = wallT, isHead = false;
    const test = (c) => {
      const boxes = c.isPlayer ? playerHitboxes(c) : c.hitboxes();
      const hd = Engine.rayBox(origin, dir, boxes.head, hitT);
      const bd = Engine.rayBox(origin, dir, boxes.body, hitT);
      const best = hd && bd ? (hd.t < bd.t ? { h: hd, head: true } : { h: bd, head: false }) : (hd ? { h: hd, head: true } : (bd ? { h: bd, head: false } : null));
      if (best && best.h.t < hitT && c !== shooter) {
        hitT = best.h.t; hitChar = c; isHead = best.head;
      }
    };
    for (const c of this.allChars) if (c !== shooter && c.alive) test(c);

    const endPoint = origin.clone().addScaledVector(dir, Math.min(hitT, maxDist));
    if (window.VOX_CONFIG.fx.tracers) this.effects.tracer(tracerOrigin, endPoint);

    if (hitChar) {
      const dmg = Math.round(damageAt(weapon, hitT) * (isHead ? weapon.headMult : 1));
      const killed = hitChar.takeDamage(dmg, shooter, isHead);
      this.effects.blood(endPoint, dir);
      if (shooter.isPlayer) {
        this.player.shotsHit++;
        if (isHead) this.player.headshots++;
        this.hud.hitmarker(isHead, killed);
        audio.play(isHead ? 'headshot' : 'hit', { vol: 0.9 });
        this.hud.refreshHp(this.player);
      }
      if (killed) this.onKill(shooter, hitChar, isHead);
    } else if (wallHit) {
      this.effects.impact(endPoint, wallHit.normal);
      // 擦弹音
      if (shooter !== this.player && this.player.alive) {
        const d = endPoint.distanceTo(this.player.eyePos);
        if (d < 3.2) audio.play('whizz', { vol: 0.7 });
      }
    }
  }

  /* ================= 击杀/死亡 ================= */
  onDeath(victim, killer) {
    // 由 takeDamage 内 onKill 统一处理，这里仅玩家额外表现
    if (victim.isPlayer) {
      this.hud.showDeath(killer ? killer.name : '', window.VOX_CONFIG.player.respawnTime);
    }
  }

  onKill(killer, victim, isHead) {
    if (killer && killer.isPlayer) killer.kills++, killer.streak++, killer.bestStreak = Math.max(killer.bestStreak, killer.streak);
    else if (killer) killer.kills++;
    if (victim.isPlayer) { /* 玩家死亡在 die() 已计 */ }

    // 击杀反馈
    if (killer && killer.isPlayer) {
      this.effects.confetti(victim.eyePos);
      if (killer.streak >= 3) audio.play('kill_streak');
      this.hud.refreshKills(this.player, this);
    }
    this.hud.addKillFeed(killer, victim, isHead);

    // 死亡尸体表现由 Bot.update/deathPose 驱动；玩家由 hud 死亡遮罩
  }

  respawn(char) {
    // 选离所有敌人最远的出生点
    let best = null, bestScore = -1;
    for (const s of this.map.spawns) {
      let minD = 1e9;
      for (const c of this.allChars) {
        if (!c.alive || c === char) continue;
        minD = Math.min(minD, s.distanceTo(c.feetPos));
      }
      if (minD > bestScore) { bestScore = minD; best = s; }
    }
    if (char.isPlayer) {
      char.spawn(best.clone(), Math.atan2(best.x, best.z));
      this.hud.hideDeath();
      this.hud.refreshAll(this.player, this);
      audio.play('respawn');
    } else {
      char.spawn(best.clone());
    }
  }

  /* ================= 结算 ================= */
  end(win, reason) {
    if (this._resultFired || this.state === 'ended') return;
    this._resultFired = true;
    this.state = 'ended';
    document.exitPointerLock && document.exitPointerLock();
    const p = this.player;
    const remainRatio = Math.max(0, remain01(this.timeLimit - this.time, this.timeLimit));
    let stars = 1;
    if (win) {
      if (remainRatio >= this.level.starRules.two && p.deaths <= 3) stars = 2;
      if (remainRatio >= this.level.starRules.three && p.deaths <= 1) stars = 3;
    } else stars = 0;
    const score = p.kills * 100 - p.deaths * 25 + p.headshots * 30 + (win ? 500 : 0) + Math.round(remainRatio * 200);
    analytics.gameEnd(this.level.id, win, score, p.kills);
    audio.bgm(null);
    audio.stopBgm();
    audio.play(win ? 'victory' : 'defeat');
    this.hud.showGameUI(false);
    const result = {
      win, reason, score, stars,
      kills: p.kills, deaths: p.deaths, headshots: p.headshots,
      accuracy: p.shotsFired ? Math.round(p.shotsHit / p.shotsFired * 100) : 0,
      bestStreak: p.bestStreak,
      time: this.time,
    };
    this.onEnd && this.onEnd(result);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    document.exitPointerLock && document.exitPointerLock();
    this.onPause && this.onPause(true);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.onPause && this.onPause(false);
    this.requestLock();
  }

  quit() {
    this.state = 'ended';
    this._resultFired = true;
    document.exitPointerLock && document.exitPointerLock();
    audio.stopBgm();
    this.hud.showGameUI(false);
  }

  destroy() {
    window.removeEventListener('keydown', this._keyDown);
    window.removeEventListener('keyup', this._keyUp);
    window.removeEventListener('mousedown', this._mouseDown);
    window.removeEventListener('mouseup', this._mouseUp);
    window.removeEventListener('mousemove', this._mouseMove);
    window.removeEventListener('wheel', this._wheel);
    window.removeEventListener('contextmenu', this._context);
    document.removeEventListener('pointerlockchange', this._lockChange);
    this.engine.stop();
  }
}

function remain01(v, total) { return Math.max(0, Math.min(1, v / total)); }
function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
