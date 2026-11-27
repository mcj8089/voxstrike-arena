/* 音频管理器：加载 assets/audio 下原创音效，WebAudio 播放（音量/音调随机避免重复感） */
import { rand } from './utils.js';

const MANIFEST = {
  shoot_ar:       { vol: 0.9,  pool: 6 },
  shoot_smg:      { vol: 0.75, pool: 6 },
  shoot_shotgun:  { vol: 1.0,  pool: 5 },
  shoot_sniper:   { vol: 1.0,  pool: 4 },
  shoot_pistol:   { vol: 0.8,  pool: 5 },
  reload:         { vol: 0.8,  pool: 2 },
  reload_end:     { vol: 0.8,  pool: 2 },
  empty:          { vol: 0.6,  pool: 2 },
  hit:            { vol: 0.75, pool: 4 },
  headshot:       { vol: 0.9,  pool: 3 },
  hurt:           { vol: 0.85, pool: 3 },
  death:          { vol: 0.9,  pool: 2 },
  footstep:       { vol: 0.35, pool: 4 },
  jump:           { vol: 0.5,  pool: 2 },
  land:           { vol: 0.45, pool: 2 },
  switch_weapon:  { vol: 0.6,  pool: 2 },
  respawn:        { vol: 0.8,  pool: 2 },
  kill_streak:    { vol: 0.9,  pool: 2 },
  victory:        { vol: 1.0,  pool: 1 },
  defeat:         { vol: 1.0,  pool: 1 },
  ui_click:       { vol: 0.6,  pool: 3 },
  ui_hover:       { vol: 0.4,  pool: 2 },
  countdown:      { vol: 0.8,  pool: 1 },
  whizz:          { vol: 0.5,  pool: 4 },   // 子弹掠过
};

export const audio = {
  ctx: null,
  buffers: new Map(),
  enabled: true,
  bgmNode: null,
  _bgmSrc: null,

  async init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { return; }
    const jobs = [];
    for (const name in MANIFEST) jobs.push(this._load(name));
    await Promise.allSettled(jobs);
  },

  _url(name) {
    const base = document.baseURI;
    try { return new URL('assets/audio/' + name + '.mp3', base).href; }
    catch (e) { return 'assets/audio/' + name + '.mp3'; }
  },

  async _load(name) {
    try {
      // single.html 打包模式：内嵌 base64 数据
      const embedded = window.VOX_AUDIO_DATA && window.VOX_AUDIO_DATA[name];
      let buf;
      if (embedded) {
        buf = await fetch(embedded).then((r) => r.arrayBuffer());
      } else {
        const res = await fetch(this._url(name));
        if (!res.ok) return;
        buf = await res.arrayBuffer();
      }
      const decoded = await this.ctx.decodeAudioData(buf);
      this.buffers.set(name, decoded);
    } catch (e) { /* 缺文件则静默跳过 */ }
  },

  /** 恢复上下文（浏览器手势要求） */
  unlock() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  get readyCount() { return this.buffers.size; },

  play(name, { vol = 1, rate = 1, pan = 0, maxDist = 0, dist = 0 } = {}) {
    if (!this.ctx || !this.enabled) return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const m = MANIFEST[name] || { vol: 0.8 };
    // 距离衰减（3D 音感）
    let atten = 1;
    if (maxDist > 0) atten = Math.max(0, 1 - dist / maxDist);
    if (atten <= 0.01) return;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * rand(0.94, 1.06);
    const gain = this.ctx.createGain();
    gain.gain.value = m.vol * vol * atten * rand(0.92, 1.0);
    let node = src;
    if (pan !== 0 && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(p); node = p;
    }
    node.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
  },

  /** 简单 BGM：加载 bgm-menu / bgm-combat */
  async loadBgm() {
    for (const n of ['bgm_menu', 'bgm_combat']) {
      try {
        const embedded = window.VOX_AUDIO_DATA && window.VOX_AUDIO_DATA[n];
        let buf;
        if (embedded) buf = await fetch(embedded).then((r) => r.arrayBuffer());
        else {
          const res = await fetch(this._url(n));
          if (!res.ok) continue;
          buf = await res.arrayBuffer();
        }
        const decoded = await this.ctx.decodeAudioData(buf);
        this.buffers.set(n, decoded);
      } catch (e) { /* ignore */ }
    }
  },

  bgm(name) {
    if (!this.ctx) return;
    if (this._bgmName === name) return;
    this.stopBgm();
    const buf = this.buffers.get(name);
    if (!buf) { this._bgmName = name; return; }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(0.34, this.ctx.currentTime + 1.2);
    src.connect(gain);
    gain.connect(this.ctx.destination);
    src.start();
    this._bgmSrc = src;
    this._bgmGain = gain;
    this._bgmName = name;
  },

  stopBgm() {
    if (this._bgmSrc) {
      try {
        this._bgmGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.4);
        const s = this._bgmSrc;
        setTimeout(() => { try { s.stop(); } catch (e) {} }, 500);
      } catch (e) {}
    }
    this._bgmSrc = null; this._bgmName = null;
  },

  setSound(on) {
    this.enabled = on;
  },
};
