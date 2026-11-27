/* 入口：域名锁 → 开屏 → 菜单 → 任务 → 对局 → 结算 */
import { i18n } from './core/i18n.js';
import { audio } from './core/audio.js';
import { storage } from './core/storage.js';
import { ads } from './core/ads.js';
import { analytics } from './core/analytics.js';
import { $, el } from './core/utils.js';
import { Game } from './game/match.js';
import { HUD } from './game/hud.js';
import { Tutorial } from './game/tutorial.js';
import { UI } from './ui/ui.js';
import { sdk } from './sdk/sdk.js';

async function boot() {
  // 1. 域名锁（失败则 3 秒跳转，不再初始化）
  const ok = await sdk.boot();
  if (!ok) return;

  // 2. 基础系统
  i18n.apply(document);
  storage.load();
  audio.init();
  audio.loadBgm();

  // 3. UI + 引擎
  const ui = new UI();
  const hud = new HUD();
  const game = new Game({ canvas: $('#game-canvas'), hud });

  // 4. 开屏
  ui.show('splash');
  ui.runSplash(() => {
    ui.show('menu');
    audio.bgm('bgm_menu');
    analytics.pageView('menu');
    if (!storage.data.tutorialSeen) $('#menu-hint').classList.remove('hidden');
  });

  /* ---------- 菜单按钮 ---------- */
  $('#btn-play').onclick = () => { audio.play('ui_click'); ui.show('missions'); };
  $('#btn-howto').onclick = () => { audio.play('ui_click'); ui.show('howto'); };
  $('#btn-share').onclick = () => { audio.play('ui_click'); ui.openShare(null); };
  $('#howto-close').onclick = () => { audio.play('ui_click'); ui.show('menu'); };
  $('#missions-back').onclick = () => { audio.play('ui_click'); ui.show('menu'); };
  $('#menu-reset').onclick = () => {
    audio.play('ui_click');
    if (confirm(i18n.t('resetConfirm'))) { storage.reset(); ui.renderMissions(); }
  };
  ui.bindShare();

  /* ---------- 对局启动 ---------- */
  let currentLevel = null;
  let tutorial = null;

  function startMission(level) {
    currentLevel = level;
    ui.hideAll();
    const needsTut = game.loadLevel(level, { skipTutorial: storage.data.tutorialSeen });
    audio.bgm('bgm_combat');
    game.onEnd = onMatchEnd;
    game.onPause = (show) => {
      if (show) ui.show('pause');
      else ui.hideAll();
    };
    if (needsTut === 'tutorial') {
      // 引导期间不锁鼠标，玩家按引导操作
      tutorial = new Tutorial(game, () => {
        tutorial = null;
        storage.data.tutorialSeen = true;
        storage.save();
        $('#menu-hint').classList.add('hidden');
        game.requestLock();
      });
    } else {
      game.requestLock();
    }
  }

  function onMatchEnd(result) {
    // 广告节奏：结算插屏（按配置频率）
    ads.maybeInterstitialOnMatchEnd(() => {
      if (result.win) storage.completeLevel(currentLevel.id, result.score, result.stars);
      ui.showResult(result, currentLevel, currentLevel.id >= 50);
      ui._lastGameCanvas = $('#game-canvas');
    });
  }

  ui.onMissionSelect = startMission;
  ui.onToMenu = () => {
    ui.show('menu');
    audio.bgm('bgm_menu');
  };

  /* ---------- 暂停 ---------- */
  $('#btn-resume').onclick = () => { audio.play('ui_click'); game.resume(); };
  $('#btn-quit').onclick = () => { audio.play('ui_click'); game.quit(); ui.show('menu'); audio.bgm('bgm_menu'); };

  /* ---------- 点击画布恢复锁定 ---------- */
  $('#game-canvas').addEventListener('click', () => {
    // 引导期间不锁鼠标，保证"跳过引导"按钮始终可点
    if (game.state === 'playing' && !document.pointerLockElement && !tutorial) game.requestLock();
  });

  /* ---------- 调试句柄（QA 用） ---------- */
  window.__VS = { game, ui, hud, storage, audio, startMission, i18n };

  game.engine.start();
}

boot();
