/* 多语言：语言由 config/game.config.js 控制，页面内不提供切换 */
const CFG = window.VOX_CONFIG;

export const i18n = {
  lang: 'en',

  init() {
    this.lang = (CFG.language === 'zh') ? 'zh' : 'en';
    document.documentElement.lang = this.lang === 'zh' ? 'zh-CN' : 'en';
  },

  t(key) {
    const table = window.VOX_LOCALES[this.lang] || window.VOX_LOCALES.en;
    return table[key] || window.VOX_LOCALES.en[key] || key;
  },

  /** 扫描带 data-i18n 属性的元素并填充文案 */
  apply(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((n) => {
      n.textContent = this.t(n.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-ph]').forEach((n) => {
      n.setAttribute('placeholder', this.t(n.getAttribute('data-i18n-ph')));
    });
  },
};
