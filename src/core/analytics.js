/* 埋点：包装 pipysdk 的 analytics 能力，独立模块便于统一替换 */
const CFG = window.VOX_ADS || {};

export const analytics = {
  enabled: !!(CFG.analytics && CFG.analytics.enabled),

  event(name, params) {
    if (!this.enabled) return;
    try {
      // 线上真实 SDK（PipyGames）优先，本地兜底桩（PipySDK）次之
      if (window.PipyGames && window.PipyGames.track) window.PipyGames.track(name, params || {});
      else if (window.PipySDK && window.PipySDK.track) window.PipySDK.track(name, params || {});
      else if (window.PipySDK && window.PipySDK.analytics && window.PipySDK.analytics.event) window.PipySDK.analytics.event(name, params || {});
    } catch (e) { /* 埋点失败不影响游戏 */ }
    if (CFG.analytics && CFG.analytics.debug) console.log('[track]', name, params || '');
  },

  // ---- 标准埋点 ----
  pageView(page) { this.event('page_view', { page }); },
  gameStart(level) { this.event('game_start', { level }); },
  gameEnd(level, win, score, kills) { this.event('game_end', { level, win, score, kills }); },
  levelSelect(level) { this.event('level_select', { level }); },
  share(channel) { this.event('share', { channel }); },
  adShown(slot) { this.event('ad_shown', { slot }); },
};
