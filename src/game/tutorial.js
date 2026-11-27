/* 新手引导：5 步交互动画教学（移动→射击→跳跃→换枪→击杀），玩家实际操作驱动推进 */
import { i18n } from '../core/i18n.js';
import { el, $ } from '../core/utils.js';
import { audio } from '../core/audio.js';

const STEPS = [
  { id: 'tut1', keys: ['W', 'A', 'S', 'D'], need: 'move' },
  { id: 'tut2', keys: ['LMB'], need: 'fire' },
  { id: 'tut3', keys: ['SPACE'], need: 'jump' },
  { id: 'tut4', keys: ['1', '2', 'R'], need: 'switch' },
  { id: 'tut5', keys: ['LMB'], need: 'kill' },
];

export class Tutorial {
  constructor(game, onDone) {
    this.game = game;
    this.onDone = onDone;
    this.step = -1;
    this.progress = 0;
    this.done = false;
    this._moveT = 0;

    this.root = el('div', 'tutorial', document.body);
    this.card = el('div', 'tut-card', this.root);
    this.dots = el('div', 'tut-dots', this.root);
    STEPS.forEach(() => el('span', 'tut-dot', this.dots));

    this.skip = el('button', 'btn btn-ghost tut-skip', this.root);
    this.skip.dataset.i18n = 'skipTutorial';
    this.skip.textContent = i18n.t('skipTutorial');
    this.skip.onclick = () => { audio.play('ui_click'); this.finish(); };

    // 标记引导进行中：Escape 不触发暂停，而是快速跳过引导
    this.game._tutorialActive = true;

    // 游戏事件挂钩
    this._onKey = (e) => {
      if (this.done) return;
      // Escape 快速跳过引导
      if (e.code === 'Escape') { this.finish(); return; }
      const need = STEPS[this.step] && STEPS[this.step].need;
      if (need === 'jump' && e.code === 'Space') this.next();
      if (need === 'switch' && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'KeyR')) this.next();
    };
    this._onMouse = (e) => {
      if (this.done || e.button !== 0) return;
      const need = STEPS[this.step] && STEPS[this.step].need;
      if (need === 'fire' || need === 'kill') {
        if (need === 'fire') this.next();
        // kill 由 onKill 回调驱动
      }
    };
    this._origOnKill = game.onKill;
    game.onKill = (k, v, h) => {
      this._origOnKill.call(game, k, v, h);
      if (!this.done && STEPS[this.step] && STEPS[this.step].need === 'kill' && k && k.isPlayer) this.next();
    };
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('mousedown', this._onMouse);

    this.next();
  }

  next() {
    this.step++;
    audio.play('ui_hover');
    if (this.step >= STEPS.length) { this.finish(); return; }
    const s = STEPS[this.step];
    // 高亮圆点
    [...this.dots.children].forEach((d, i) => d.classList.toggle('on', i <= this.step));
    // 卡片内容（带按键动画）
    this.card.className = 'tut-card pop';
    this.card.innerHTML =
      `<div class="tut-title">${i18n.t(s.id + 'Title')}</div>` +
      `<div class="tut-desc">${i18n.t(s.id + 'Desc')}</div>` +
      `<div class="tut-keys">${s.keys.map((k, i) => `<span class="tut-key k${i}" style="animation-delay:${i * 0.12}s">${k}</span>`).join('')}</div>`;
  }

  /** 每帧驱动：检测移动进度 */
  update(dt) {
    if (this.done || this.step < 0) return;
    const need = STEPS[this.step].need;
    if (need === 'move' && this.game.player && this.game.player.moveAmt > 2) {
      this._moveT += dt;
      if (this._moveT > 0.8) this.next();
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.game._tutorialActive = false;
    this.game.onKill = this._origOnKill;
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('mousedown', this._onMouse);
    this.root.classList.add('out');
    setTimeout(() => this.root.remove(), 420);
    this.game._tutorialShown = true;
    this.onDone && this.onDone();
  }
}
