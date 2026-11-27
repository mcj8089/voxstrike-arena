/* 战斗 HUD：准星/血条/弹药/计时/击杀播报/命中标记/受击闪红/死亡遮罩/计分板 */
import { formatTime, $, el } from '../core/utils.js';
import { i18n } from '../core/i18n.js';

export class HUD {
  constructor() {
    this.root = $('#hud');
    this.el = {
      hpBar: $('#hp-fill'), hpText: $('#hp-text'),
      ammoMag: $('#ammo-mag'), ammoName: $('#ammo-name'), ammoSlots: $('#ammo-slots'),
      timer: $('#hud-timer'), kills: $('#hud-kills'), goal: $('#hud-goal'),
      killFeed: $('#kill-feed'),
      cross: $('#crosshair'), hitmark: $('#hitmarker'),
      vignette: $('#dmg-vignette'), respawn: $('#respawn-overlay'),
      respawnNum: $('#respawn-num'), killedBy: $('#killed-by'),
      scoreboard: $('#scoreboard'), sbBody: $('#sb-body'),
      streak: $('#streak-banner'),
    };
    this._vignetteT = 0;
    this._crossKick = 0;
    this._feedItems = [];
  }

  showGameUI(v) {
    this.root.classList.toggle('hidden', !v);
    if (v) {
      this.el.respawn.classList.add('hidden');
      this.el.killFeed.innerHTML = '';
      this._feedItems = [];
    }
  }

  refreshAll(p, game) {
    this.refreshHp(p);
    this.refreshWeapon(p);
    this.refreshKills(p, game);
  }

  refreshHp(p) {
    const pct = Math.max(0, p.hp / 100);
    this.el.hpBar.style.width = (pct * 100) + '%';
    this.el.hpBar.style.background = pct > 0.5
      ? 'linear-gradient(180deg,#7cf29a,#2fbf5e)'
      : (pct > 0.25 ? 'linear-gradient(180deg,#ffd76e,#f0a028)' : 'linear-gradient(180deg,#ff8f8f,#e23b3b)');
    this.el.hpText.textContent = Math.ceil(p.hp);
  }

  refreshWeapon(p) {
    const w = p.weapon;
    const a = p.ammo[w.key];
    this.el.ammoMag.textContent = a ? a.mag : w.mag;
    this.el.ammoName.textContent = w.name;
    // 槽位
    this.el.ammoSlots.innerHTML = '';
    p.loadout.forEach((k, i) => {
      const s = el('div', 'ammo-slot' + (i === p.slot ? ' active' : ''), this.el.ammoSlots);
      s.textContent = (i + 1) + '·' + window.VOX_CONFIG.weaponShort[k];
    });
  }

  refreshKills(p, game) {
    this.el.kills.textContent = p.kills;
    this.el.goal.textContent = '/ ' + game.killTarget;
  }

  updateTimer(remain, game) {
    const t = formatTime(remain);
    if (this.el.timer.textContent !== t) this.el.timer.textContent = t;
    this.el.timer.classList.toggle('danger', remain < 30);
  }

  updateRespawn(sec) {
    this.el.respawnNum.textContent = Math.ceil(sec) + 's';
  }

  hitmarker(isHead, killed) {
    const h = this.el.hitmark;
    h.classList.remove('pop', 'head', 'kill');
    void h.offsetWidth;
    h.classList.add('pop');
    if (isHead) h.classList.add('head');
    if (killed) h.classList.add('kill');
  }

  kickCrosshair(power) {
    this._crossKick = Math.min(14, 4 + power * 5);
  }

  damageFlash(fromPos, eyePos, isHead) {
    this._vignetteT = 1;
    this.el.vignette.classList.add('on');
    this.el.vignette.style.setProperty('--dmg-op', isHead ? '0.85' : '0.55');
    // 方向指示：屏幕左右红边
    if (fromPos) {
      const dx = fromPos.x - eyePos.x, dz = fromPos.z - eyePos.z;
      const side = Math.sign(dx * Math.cos(-0) - dz * Math.sin(-0)) ;
      this.el.vignette.style.setProperty('--dmg-side', side >= 0 ? 'right' : 'left');
    }
  }

  addKillFeed(killer, victim, isHead) {
    const youName = i18n.t('killFeedYou');
    const kn = killer ? (killer.isPlayer ? youName : killer.name) : '?';
    const vn = victim.isPlayer ? youName : victim.name;
    const item = el('div', 'feed-item' + (killer && killer.isPlayer ? ' you' : '') + (victim.isPlayer ? ' dead' : ''));
    item.innerHTML = `<span class="fk">${kn}</span><span class="ficon">${isHead ? '&#128481;' : '&#128299;'}</span><span class="fv">${vn}</span>`;
    this.el.killFeed.appendChild(item);
    this._feedItems.push({ item, t: 0 });
    if (this._feedItems.length > 5) {
      const old = this._feedItems.shift();
      old.item.remove();
    }
  }

  showDeath(killerName, respawnSec) {
    this.el.respawn.classList.remove('hidden');
    this.el.killedBy.textContent = i18n.t('killedBy') + ' ' + killerName;
  }

  hideDeath() {
    this.el.respawn.classList.add('hidden');
  }

  showScoreboard(v, game) {
    this.el.scoreboard.classList.toggle('hidden', !v);
    if (!v || !game) return;
    const rows = [...game.allChars].sort((a, b) => (b.kills - a.kills) || (a.deaths - b.deaths));
    this.el.sbBody.innerHTML = '';
    const youName = i18n.t('killFeedYou');
    rows.forEach((c, i) => {
      const r = el('div', 'sb-row' + (c.isPlayer ? ' me' : ''), this.el.sbBody);
      r.innerHTML = `<span class="sb-rank">${i + 1}</span><span class="sb-name">${c.isPlayer ? youName : c.name}</span><span class="sb-k">${c.kills}</span><span class="sb-d">${c.deaths}</span>`;
    });
  }

  update(dt, p) {
    // 受击红晕衰减
    if (this._vignetteT > 0) {
      this._vignetteT -= dt * 1.6;
      if (this._vignetteT <= 0) this.el.vignette.classList.remove('on');
    }
    // 准星回弹
    if (this._crossKick > 0) {
      this._crossKick = Math.max(0, this._crossKick - dt * 40);
    }
    const gap = 6 + this._crossKick + (p ? p.moveAmt * 0.8 : 0);
    const c = this.el.cross;
    c.style.setProperty('--gap', gap + 'px');
    // 击杀播报淡出
    for (let i = this._feedItems.length - 1; i >= 0; i--) {
      const f = this._feedItems[i];
      f.t += dt;
      if (f.t > 3.6) {
        f.item.style.opacity = Math.max(0, 1 - (f.t - 3.6) * 2);
        if (f.t > 4.1) { f.item.remove(); this._feedItems.splice(i, 1); }
      }
    }
  }
}
