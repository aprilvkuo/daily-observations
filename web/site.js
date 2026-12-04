/* 站点行为：主题切换、移动端导航、当前栏目标记与阅读进度。 */
(function () {
  'use strict';

  var root = document.documentElement;
  var header = document.querySelector('.site-header, header');
  var themeKey = 'daily-observations-theme';

  // 首屏脚本已设置 data-theme；这里只同步按钮文案和图标。
  function syncThemeButton() {
    var button = document.querySelector('.theme-toggle');
    if (!button) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    button.setAttribute('aria-label', dark ? '切换到浅色主题' : '切换到深色主题');
    button.title = dark ? '切换到浅色主题' : '切换到深色主题';
    button.textContent = dark ? '☀' : '◐';
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('.theme-toggle');
    if (!button) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(themeKey, next); } catch (error) { /* 隐私模式下忽略 */ }
    syncThemeButton();
  });

  // 移动端导航：按钮 ↔ 菜单展开状态，点击链接或按 Esc 自动收起。
  var navToggle = document.querySelector('.nav-toggle');
  function closeNav() {
    if (!header) return;
    header.removeAttribute('data-nav-open');
    if (navToggle) {
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', '展开导航');
    }
  }
  if (navToggle && header) {
    navToggle.addEventListener('click', function () {
      var open = header.getAttribute('data-nav-open') === 'true';
      if (open) {
        closeNav();
      } else {
        header.setAttribute('data-nav-open', 'true');
        navToggle.setAttribute('aria-expanded', 'true');
        navToggle.setAttribute('aria-label', '收起导航');
      }
    });
    var nav = header.querySelector('nav');
    if (nav) nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeNav();
    });
  }
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeNav();
  });

  // 根据当前文件名标记主导航栏目，不修改链接本身。
  var page = location.pathname.split('/').pop() || 'index.html';
  var route = /^\d{4}-\d{2}-\d{2}\.html$/.test(page) ? 'daily.html' : page;
  document.querySelectorAll('.site-nav a[data-route]').forEach(function (link) {
    if (link.getAttribute('data-route') === route) link.setAttribute('aria-current', 'page');
  });

  // 长文页面顶部细进度条；首页和列表页不显示。
  var tracked = document.querySelector('main.article, main.reading');
  var bar = document.querySelector('.reading-progress span');
  if (tracked && bar) {
    document.body.classList.add('has-progress');
    var update = function () {
      var start = tracked.offsetTop;
      var distance = Math.max(tracked.offsetHeight - window.innerHeight, 1);
      var ratio = Math.min(Math.max((window.scrollY - start) / distance, 0), 1);
      bar.style.width = (ratio * 100).toFixed(2) + '%';
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  syncThemeButton();
})();
