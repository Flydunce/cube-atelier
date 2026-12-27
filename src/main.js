import { Game } from './game/Game.js';

function boot() {
  if (window.__cubeGame) return;
  try {
    const game = new Game();
    window.__cubeGame = game;
    document.documentElement.classList.add('game-ready');
  } catch (err) {
    console.error('[Cube Atelier] 初始化失败', err);
    const stage = document.getElementById('stage');
    if (stage) {
      const note = document.createElement('div');
      note.style.cssText =
        'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;text-align:center;color:#ffd0d0;z-index:9;font-size:14px;line-height:1.7;';
      note.textContent =
        '三维舞台初始化失败：请确认当前浏览器支持 WebGL，并关闭“阻止脚本 / 硬件加速禁用”等限制后刷新页面。';
      stage.appendChild(note);
    }
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
