/* 本地存档：关卡进度、星级、设置（经 SDK 包装，支持云端兜底） */
const CFG = window.VOX_CONFIG;

function defaults() {
  return {
    progress: 1,          // 已解锁到的关卡（1 起）
    stars: {},            // { levelId: 1..3 }
    best: {},             // { levelId: score }
    settings: { sens: 1.0, sound: true },
    tutorialSeen: false,
  };
}

export const storage = {
  data: null,

  load() {
    let raw = null;
    try { raw = localStorage.getItem(CFG.save.key); } catch (e) { /* 隐私模式 */ }
    // SDK 云存档兜底
    if (!raw && window.PipySDK && window.PipySDK.data && window.PipySDK.data.get) {
      try { raw = window.PipySDK.data.get(CFG.save.key); } catch (e) { /* ignore */ }
    }
    this.data = Object.assign(defaults(), raw ? safeParse(raw) : {});
    return this.data;
  },

  save() {
    const raw = JSON.stringify(this.data);
    try { localStorage.setItem(CFG.save.key, raw); } catch (e) { /* ignore */ }
    if (window.PipySDK && window.PipySDK.data && window.PipySDK.data.set) {
      try { window.PipySDK.data.set(CFG.save.key, raw); } catch (e) { /* ignore */ }
    }
  },

  /** 通关结算：返回是否刷新纪录 */
  completeLevel(levelId, score, stars) {
    const d = this.data;
    let newRecord = false;
    if (levelId >= d.progress && levelId < 50) d.progress = levelId + 1;
    if (!d.best[levelId] || score > d.best[levelId]) { d.best[levelId] = score; newRecord = true; }
    if (!d.stars[levelId] || stars > d.stars[levelId]) d.stars[levelId] = stars;
    this.save();
    return newRecord;
  },

  totalStars() {
    let s = 0;
    for (const k in this.data.stars) s += this.data.stars[k];
    return s;
  },

  reset() {
    this.data = defaults();
    this.save();
  },
};

function safeParse(raw) {
  try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return null; }
}
