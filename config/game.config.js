/* ============================================================
 * VoxStrike Arena - 游戏主配置（全局脚本，非模块）
 * 所有可调参数集中在此，方便运营修改
 * ============================================================ */
window.VOX_CONFIG = {
  // ---- 基础信息 ----
  gameId: 'voxstrike-arena',
  gameName: 'VoxStrike Arena',
  version: '1.0.0',
  homeUrl: 'https://pipygames.com',
  shareUrl: 'https://pipygames.com/game/voxstrike-arena',

  // ---- 渲染 ----
  render: {
    fov: 78,                 // 默认视场角
    adsFov: 42,              // 狙击开镜视场角
    maxPixelRatio: 1.75,     // 像素比上限（性能保护）
    shadows: true,
    fogColor: 0xbfd9e8,
    fogNear: 60,
    fogFar: 190,
  },

  // ---- 玩家参数（对齐原作手感）----
  player: {
    height: 1.72,            // 站立视高
    crouchHeight: 1.05,      // 蹲近视高
    radius: 0.42,            // 碰撞半径
    walkSpeed: 6.1,
    sprintSpeed: 8.6,
    crouchSpeed: 3.1,
    airControl: 0.32,        // 空中操控系数
    gravity: 22.0,
    jumpVelocity: 7.6,
    maxHp: 100,
    regenDelay: 4.6,         // 受击后回血延迟(秒)
    regenRate: 14,           // 每秒回血
    respawnTime: 2.6,        // 重生倒计时(秒)
    fallDamageMinVel: 16,    // 超过该落地速度开始摔伤
  },

  // ---- 鼠标 / 手感 ----
  input: {
    sensitivity: 0.0023,     // 基础鼠标灵敏度
    zoomSensScale: 0.55,     // 开镜灵敏度系数
    invertY: false,
  },

  // ---- 武器槽位简称 ----
  weaponShort: { ar: 'AR', smg: 'SMG', shotgun: 'SG', sniper: 'SR', pistol: 'P9' },

  // ---- 对局（死亡竞赛）----
  match: {
    defaultKillTarget: 20,   // 默认击杀目标
    defaultTimeLimit: 300,   // 默认时限(秒)
    botNamePool: ['Rusty', 'Kubo', 'Piston', 'Miko', 'Blitz', 'Tank', 'Zero', 'Comet', 'Rex', 'Juno', 'Sarge', 'Nitro', 'Pixel', 'Duke', 'Wasp', 'Bruno'],
  },

  // ---- 特效开关 ----
  fx: {
    tracers: true,
    bloodParticles: true,
    shellCasings: true,
    screenShake: 1.0,        // 屏幕震动强度 0~1
  },

  // ---- 存档 ----
  save: {
    key: 'voxstrike_save_v1',
  },

  // ---- 语言（默认英文，由配置控制，游戏内无切换按钮）----
  language: 'en',            // 'en' | 'zh'
};
