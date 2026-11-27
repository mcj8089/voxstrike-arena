/* ============================================================
 * VoxStrike Arena - 广告配置
 * SDK：https://pipygames.com/sdk/pipysdk.min.js（本地 lib/pipysdk.min.js 兜底）
 * 所有广告参数集中在此，接入账号后仅需修改此文件
 * ============================================================ */
window.VOX_ADS = {
  enabled: true,

  // pipysdk 初始化参数
  sdk: {
    src: 'https://pipygames.com/sdk/pipysdk.min.js',
    localSrc: 'lib/pipysdk.min.js',   // 线上不可用时的本地兜底
    gameId: 'voxstrike-arena',
  },

  // 广告位：仅在自然节奏触发（对局结束/重生间隙），不破坏手感
  slots: {
    // 对局结束后展示（可跳过）
    interstitialOnMatchEnd: true,
    interstitialEveryMatches: 2,   // 每 N 场结算插一次，1=每场
    // 长时间重生时展示（可选）
    rewardedOnDefeat: false,
  },

  // 埋点事件开关
  analytics: {
    enabled: true,
    debug: false,
  },
};
