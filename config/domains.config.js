/* ============================================================
 * VoxStrike Arena - 域名锁配置
 * 仅允许 localhost 与 pipygames.com 运行；
 * 其他域名加载完成后等待 3 秒跳转到 redirectUrl
 * ============================================================ */
window.VOX_DOMAINS = {
  // 允许正常运行的域名白名单（自动包含 localhost / 127.0.0.1 与 file 调试）
  whitelist: [
    'localhost',
    '127.0.0.1',
    'pipygames.com',
    'www.pipygames.com',
  ],
  redirectUrl: 'https://pipygames.com',
  redirectDelay: 3000,   // 毫秒
  // 跳转前提示文案（走 locales 的 domainMsg）
};
