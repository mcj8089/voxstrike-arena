/* 全部 UI 流程：开屏动画 → 主菜单(3D角色预览) → 任务选择 → 对局中弹窗 → 结算 → 分享 */
import * as THREE from 'three';
import { $, el, clamp, formatTime } from '../core/utils.js';
import { i18n } from '../core/i18n.js';
import { audio } from '../core/audio.js';
import { storage } from '../core/storage.js';
import { sdk, PLATFORMS } from '../sdk/sdk.js';
import { makeCharacter, SKINS } from '../art/characters.js';
import { makeWeaponMesh } from '../art/weapons.js';
import { analytics } from '../core/analytics.js';

export class UI {
  constructor() {
    this.screens = ['splash', 'menu', 'missions', 'howto', 'share', 'pause', 'result'];
    this._menuScene = null;
    this._nick = '';
    this._lastGameCanvas = null;
    this._pendingSharePlatform = null;
  }

  show(name) {
    this.screens.forEach((s) => {
      const n = $('#' + s);
      if (n) n.classList.toggle('hidden', s !== name);
    });
    if (name === 'menu') {
      this.startMenuPreview();
      const ms2 = $('#menu-stars');
      if (ms2) ms2.textContent = '★ ' + storage.totalStars();
    }
    else this.stopMenuPreview();
    if (name === 'missions') this.renderMissions();
  }

  hideAll() { this.show('__none__'); }

  /* ================= 开屏 ================= */

  /** 开屏：体素方块聚合 LOGO 动画 + 进度环（禁止纯静态进度条） */
  runSplash(onDone) {
    const cv = $('#splash-canvas');
    const ctx = cv.getContext('2d');
    const W = cv.width = 560, H = cv.height = 300;
    const cubes = [];
    // 目标图案："V S" 两字母网格
    const VS = [
      'X...X',
      'X...X',
      'X...X',
      '.X.X.',
      '..X..',
    ];
    const SS = [
      '.XXXX',
      'X....',
      '.XXX.',
      '....X',
      'XXXX.',
    ];
    const targets = [];
    VS.forEach((row, r) => row.split('').forEach((c, i) => { if (c === 'X') targets.push([20 + i * 26 - 76, r * 26 - 64]); }));
    SS.forEach((row, r) => row.split('').forEach((c, i) => { if (c === 'X') targets.push([300 + i * 26 - 76, r * 26 - 64]); }));
    targets.forEach(([tx, ty]) => cubes.push({
      tx, ty,
      x: tx + (Math.random() * 600 - 300),
      y: ty + (Math.random() * 500 - 250),
      s: 0, d: Math.random() * 0.7,
      c: Math.random() < 0.4 ? '#ffb020' : (Math.random() < 0.5 ? '#ff5e3a' : '#7fc4ff'),
    }));

    let progress = 0;
    let targetProgress = 0;
    const t0 = performance.now();
    let raf;

    const draw = () => {
      const t = (performance.now() - t0) / 1000;
      targetProgress = clamp(audio.readyCount / 23, 0, 1) * 0.6 + clamp(t / 2.6, 0, 1) * 0.4;
      progress += (targetProgress - progress) * 0.08;

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(W / 2, H / 2);

      // 背景光晕
      const g = ctx.createRadialGradient(0, 0, 30, 0, 0, 220);
      g.addColorStop(0, 'rgba(255,140,50,0.16)');
      g.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-280, -160, 560, 320);

      // 方块聚合
      for (const c of cubes) {
        const p = clamp((t - c.d) / 1.1, 0, 1);
        const e = 1 - Math.pow(1 - p, 3);
        const x = c.x + (c.tx - c.x) * e;
        const y = c.y + (c.ty - c.y) * e - Math.sin(p * Math.PI) * 24;
        const s = 20 * (0.4 + 0.6 * e);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((1 - e) * 1.2);
        ctx.fillStyle = c.c;
        ctx.globalAlpha = 0.35 + 0.65 * e;
        ctx.fillRect(-s / 2, -s / 2, s, s);
        ctx.globalAlpha = (0.35 + 0.65 * e) * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-s / 2, -s / 2, s, s * 0.22);
        ctx.restore();
      }
      // 扫光
      if (t > 1.6 && t < 2.4) {
        const sx = -280 + ((t - 1.6) / 0.8) * 560;
        const lg = ctx.createLinearGradient(sx - 60, 0, sx + 60, 0);
        lg.addColorStop(0, 'rgba(255,255,255,0)');
        lg.addColorStop(0.5, 'rgba(255,230,180,0.55)');
        lg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(sx - 60, -150, 120, 300);
      }
      ctx.restore();

      // 进度环
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(W / 2, H - 34, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffb020';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(W / 2, H - 34, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.fillStyle = 'rgba(234,242,248,0.85)';
      ctx.font = 'bold 13px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(progress * 100) + '%', W / 2, H - 29);

      if (t < 3.0 || progress < 0.99) {
        raf = requestAnimationFrame(draw);
      } else {
        onDone && onDone();
      }
    };
    draw();
    this._splashStop = () => cancelAnimationFrame(raf);
  }

  /* ================= 主菜单 3D 预览 ================= */

  startMenuPreview() {
    if (!this._menuScene) {
      const cv = $('#menu-preview');
      const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
      camera.position.set(0, 1.35, 3.1);
      camera.lookAt(0, 0.95, 0);

      scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x443c30, 1.1));
      const key = new THREE.DirectionalLight(0xfff2d8, 1.8);
      key.position.set(2.5, 4, 3);
      key.castShadow = true;
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xff8844, 1.1);
      rim.position.set(-3, 2, -3);
      scene.add(rim);

      // 展示台
      const podium = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.2, 0.22, 24),
        new THREE.MeshLambertMaterial({ color: 0x2c3848 }));
      podium.position.y = -0.11;
      podium.receiveShadow = true;
      scene.add(podium);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.035, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0xffb020 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.01;
      scene.add(ring);

      // 角色
      const char = makeCharacter(SKINS.player);
      char.setName('');
      char.showTag(false);
      char.walk(0, 0);
      const gun = makeWeaponMesh('ar');
      gun.scale.setScalar(0.95);
      gun.position.set(0, 0, -0.22);
      char.gunMount.add(gun);
      scene.add(char.group);
      char.armR.rotation.x = 1.2; char.armL.rotation.x = 1.2;

      this._menuScene = { renderer, scene, camera, char, cv };
    }
    const ms = this._menuScene;
    const resize = () => {
      const r = ms.cv.getBoundingClientRect();
      if (r.width > 0) {
        ms.renderer.setSize(r.width, r.height, false);
        ms.camera.aspect = r.width / r.height;
        ms.camera.updateProjectionMatrix();
      }
    };
    resize();
    this._menuResize = resize;
    window.addEventListener('resize', resize);

    let t = 0;
    let last = performance.now();
    const loop = () => {
      this._menuRaf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      ms.char.group.rotation.y = Math.sin(t * 0.5) * 0.55 + Math.PI;   // 模型正面 -Z → 转向镜头
      ms.char.idle(t);
      ms.char.group.position.y = Math.sin(t * 1.4) * 0.02;
      ms.renderer.render(ms.scene, ms.camera);
    };
    loop();
  }

  stopMenuPreview() {
    if (this._menuRaf) cancelAnimationFrame(this._menuRaf);
    if (this._menuResize) window.removeEventListener('resize', this._menuResize);
    this._menuRaf = null;
  }

  /* ================= 任务选择 ================= */

  renderMissions() {
    const grid = $('#missions-grid');
    grid.innerHTML = '';
    const prog = storage.data.progress;
    window.VOX_LEVELS.forEach((lv) => {
      const unlocked = lv.id <= prog;
      const stars = storage.data.stars[lv.id] || 0;
      const b = el('button', 'mission' + (unlocked ? '' : ' locked') + (stars ? ' cleared' : ''), grid);
      b.innerHTML =
        `<span class="m-num">${lv.id}</span>` +
        `<span class="m-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>` +
        (unlocked ? '' : '<span class="m-lock">&#128274;</span>') +
        (lv.boss ? '<span class="m-boss">!</span>' : '');
      if (unlocked) {
        b.onclick = () => {
          audio.play('ui_click');
          analytics.levelSelect(lv.id);
          this.onMissionSelect && this.onMissionSelect(lv);
        };
      }
    });
    $('#missions-stars').textContent = '★ ' + storage.totalStars();
  }

  /* ================= 结算 ================= */

  showResult(result, level, isLast) {
    const m = $('#result');
    m.classList.remove('hidden');
    $('#result-title').textContent = result.win ? i18n.t('victory') : i18n.t('defeat');
    $('#result-title').className = 'result-title ' + (result.win ? 'win' : 'lose');
    $('#result-sub').textContent = result.win ? i18n.t('victorySub') : (result.reason === 'timeup' ? i18n.t('timeUp') + ' · ' + i18n.t('defeatSub') : i18n.t('defeatSub'));
    // 星星
    const starsEl = $('#result-stars');
    starsEl.innerHTML = '';
    for (let i = 1; i <= 3; i++) {
      el('span', 'r-star' + (i <= result.stars ? ' on' : ''), starsEl).textContent = '★';
    }
    // 数据
    $('#r-kills').textContent = result.kills;
    $('#r-deaths').textContent = result.deaths;
    $('#r-acc').textContent = result.accuracy + '%';
    $('#r-hs').textContent = result.headshots;
    $('#r-streak').textContent = result.bestStreak;
    $('#r-score').textContent = result.score;
    // 按钮（偶数一排2个，奇数最后一个占满整行）
    const btns = $('#result-btns');
    btns.innerHTML = '';
    const mkBtn = (label, cls, cb, wide) => {
      const b = el('button', 'btn ' + cls + (wide ? ' wide' : ''), btns);
      b.textContent = label;
      b.onclick = () => { audio.play('ui_click'); cb(); };
      return b;
    };
    if (result.win && !isLast) {
      mkBtn(i18n.t('nextMission'), 'btn-primary', () => this.onMissionSelect && this.onMissionSelect(window.VOX_LEVELS[level.id]));   // 下一关 = id+1
      mkBtn(i18n.t('retry'), 'btn-secondary', () => this.onMissionSelect && this.onMissionSelect(level));
      mkBtn(i18n.t('toMenu'), 'btn-ghost', () => this.onToMenu && this.onToMenu(), true);
    } else if (result.win && isLast) {
      mkBtn(i18n.t('toMenu'), 'btn-primary', () => this.onToMenu && this.onToMenu(), true);
    } else {
      mkBtn(i18n.t('retry'), 'btn-primary', () => this.onMissionSelect && this.onMissionSelect(level));
      mkBtn(i18n.t('toMenu'), 'btn-secondary', () => this.onToMenu && this.onToMenu());
    }
  }

  /* ================= 分享 ================= */

  openShare(lastGameCanvas) {
    this._lastGameCanvas = lastGameCanvas || null;
    $('#share-nick').value = storage.data.nickname || i18n.t('shareDefaultNick');
    this.show('share');
  }

  bindShare() {
    const input = $('#share-nick');
    $('#share-go').onclick = () => {
      audio.play('ui_click');
      const nick = (input.value.trim() || i18n.t('shareDefaultNick')).slice(0, 16);
      storage.data.nickname = nick;
      storage.save();
      this._nick = nick;
      // 进入第二步：平台选择
      $('#share-step1').classList.add('hidden');
      $('#share-step2').classList.remove('hidden');
    };
    const grid = $('#share-platforms');
    if (!grid.childElementCount) {
      PLATFORMS.forEach((p) => {
        const b = el('button', 'share-btn', grid);
        b.style.setProperty('--pc', p.color);
        b.innerHTML = `<span class="p-icon">${p.icon}</span><span class="p-name">${p.name}</span>`;
        b.onclick = () => this.doShare(p);
      });
    }
    $('#share-back').onclick = () => { audio.play('ui_click'); this.show('menu'); };
    $('#share-copy').onclick = async () => {
      audio.play('ui_click');
      await sdk.copyLink(window.VOX_CONFIG.shareUrl);
      const tip = $('#share-tip');
      tip.textContent = i18n.t('shareCopy');
      tip.classList.add('on');
      setTimeout(() => tip.classList.remove('on'), 1600);
    };
  }

  async doShare(platform) {
    audio.play('ui_click');
    const res = await sdk.share(platform, this._nick || i18n.t('shareDefaultNick'), this._lastGameCanvas);
    const tip = $('#share-tip');
    if (res.card) {
      tip.textContent = i18n.t('shareCardSaved') + ' ' + platform.name;
    } else if (!res.ok) {
      tip.textContent = i18n.t('platformFail');
    } else {
      tip.textContent = '→ ' + platform.name;
    }
    tip.classList.add('on');
    setTimeout(() => tip.classList.remove('on'), 2200);
  }
}
