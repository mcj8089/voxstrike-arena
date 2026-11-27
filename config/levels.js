/* ============================================================
 * VoxStrike Arena - 关卡配置（50 关生涯战役）
 * 每关 = 一场机器人死斗，核心玩法与手感完全一致
 * 递进规则：难度(aim/react)、机器人数量、击杀目标、地图、可用武器
 * ============================================================ */
(function () {
  // 地图主题池（场景美术按主题区分）
  var MAPS = ['depot', 'canyon', 'foundry', 'oasis'];
  // 允许的武器组合（索引见 src/game/weapons.js）
  var LOADOUTS = {
    rifle:   ['ar', 'pistol'],
    smg:     ['smg', 'pistol'],
    shotgun: ['shotgun', 'pistol'],
    sniper:  ['sniper', 'pistol'],
    all:     ['ar', 'smg', 'shotgun', 'sniper', 'pistol'],
  };

  function make(n) {
    // n: 1..50
    var t = (n - 1) / 49;                       // 0..1 进度
    var map = MAPS[Math.floor((n - 1) / 13) % MAPS.length];
    var loadoutKey = 'rifle';
    if (n >= 6 && n < 14) loadoutKey = 'smg';
    else if (n >= 14 && n < 22) loadoutKey = 'shotgun';
    else if (n >= 22 && n < 30) loadoutKey = 'sniper';
    else if (n >= 30) loadoutKey = 'all';

    var bots = 3 + Math.floor(t * 5);           // 3 → 8
    var killTarget = 10 + Math.floor(t * 20);   // 10 → 30
    var timeLimit = 240 + Math.floor(t * 120);  // 240 → 360
    // 机器人强度：0~1
    var botSkill = Math.min(1, 0.18 + t * 0.82);
    var boss = (n % 10 === 0);                  // 每10关一场"精英战"

    return {
      id: n,
      map: map,
      name: 'M-' + (n < 10 ? '0' + n : n),
      loadout: LOADOUTS[loadoutKey],
      bots: boss ? bots + 1 : bots,
      botSkill: botSkill,
      killTarget: killTarget,
      timeLimit: timeLimit,
      boss: boss,
      // 通关奖励星级：按剩余时间与KD给1~3星
      starRules: { two: 0.55, three: 0.3 },     // 剩余时间比例
    };
  }

  var levels = [];
  for (var i = 1; i <= 50; i++) levels.push(make(i));

  window.VOX_LEVELS = levels;
  window.VOX_MAPS = MAPS;
})();
