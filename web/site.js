/* 每日观察 · 站点行为
   主题切换 / 移动端导航 / 当前栏目 / 本地档案搜索。
   刻意不引入装饰性动画：滚动进场、光斑、状态时钟已移除。 */
(function () {
  'use strict';

  var root = document.documentElement;
  var base = root.dataset.assetBase || '';
  var header = document.querySelector('.site-header, header');
  var themeKey = 'daily-observations-theme';

  /* 主题：首屏脚本已设置 data-theme，这里只同步按钮状态。 */
  function syncThemeButton() {
    var button = document.querySelector('.theme-toggle');
    if (!button) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    var label = dark ? '切换到浅色主题' : '切换到深色主题';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.textContent = dark ? '☀' : '◐';
  }

  document.addEventListener('click', function (event) {
    var button = event.target.closest('.theme-toggle');
    if (!button) return;
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(themeKey, next); } catch (error) { /* 隐私模式忽略 */ }
    syncThemeButton();
  });

  /* 移动端导航。 */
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
      if (header.getAttribute('data-nav-open') === 'true') { closeNav(); return; }
      header.setAttribute('data-nav-open', 'true');
      navToggle.setAttribute('aria-expanded', 'true');
      navToggle.setAttribute('aria-label', '收起导航');
    });
    var nav = header.querySelector('nav');
    if (nav) nav.addEventListener('click', function (event) {
      if (event.target.closest('a')) closeNav();
    });
  }
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeNav();
  });

  /* 当前栏目。 */
  var page = location.pathname.split('/').pop() || 'index.html';
  var route = /^\d{4}-\d{2}-\d{2}\.html$/.test(page) ? 'daily.html' : page;
  document.querySelectorAll('.site-nav a[data-route]').forEach(function (link) {
    if (link.getAttribute('data-route') === route) link.setAttribute('aria-current', 'page');
  });

  /* 全站搜索：本地档案索引，键盘优先。 */
  var dialog = document.querySelector('.command-palette');
  var input = document.getElementById('palette-input');
  var resultList = document.getElementById('palette-results');
  var form = document.querySelector('.palette-form');
  var records = [];
  var loaded = false;
  var active = -1;
  var categoryNames = { rsi: 'RSI研究', technology: '科技与AI', finance: '金融与投资', notes: '专题笔记' };

  function loadIndex() {
    if (loaded) return;
    loaded = true;
    Promise.all([
      fetch(base + 'data/index.json').then(function (r) { return r.json(); }).catch(function () { return {}; }),
      fetch(base + 'data/articles.json').then(function (r) { return r.json(); }).catch(function () { return []; }),
      fetch(base + 'data/radar.json').then(function (r) { return r.json(); }).catch(function () { return []; })
    ]).then(function (data) {
      var reports = Array.isArray(data[0] && data[0].reports) ? data[0].reports : [];
      var articles = Array.isArray(data[1]) ? data[1] : [];
      var radars = Array.isArray(data[2]) ? data[2] : [];
      records = reports.map(function (r) {
        return {
          title: r.title,
          meta: r.date + ' · 完整日报',
          href: base + 'reports/' + r.date + '.html',
          search: [r.title, r.date].concat((r.sections || []).map(function (s) { return s.title; })).join(' ').toLowerCase()
        };
      }).concat(articles.map(function (a) {
        var kind = a.content_type === 'paper' ? '论文解读' : (categoryNames[a.category] || '专题研究');
        return {
          title: a.title,
          meta: a.date + ' · ' + kind,
          href: base + 'articles/' + a.slug + '.html',
          search: [a.title, a.date, a.summary || '', kind].join(' ').toLowerCase()
        };
      })).concat(radars.map(function (item) {
        var boardName = item.board === 'products' ? 'AI新应用' : '新方向';
        return {
          title: item.title,
          meta: item.date + ' · ' + boardName + ' · ' + item.score + '分',
          href: base + 'radar.html#card-' + item.slug,
          search: [
            item.title,
            item.short_label || '',
            item.summary || '',
            item.track || '',
            item.signals || '',
            item.date || '',
            boardName,
            item.board === 'products' ? 'AI新应用 AI 算法与新应用 新产品 新玩法 radar' : '新方向 新方向与未解机会 新难题 挑战 radar'
          ].concat(item.paper_tags || []).join(' ').toLowerCase()
        };
      }));
      renderResults(input.value.trim());
    }).catch(function () { /* 本地预览未构建时保持空结果 */ });
  }

  function renderResults(query) {
    if (!resultList) return;
    resultList.textContent = '';
    active = -1;
    var q = query.toLowerCase();
    var matches = records.filter(function (item) {
      return !q || item.search.indexOf(q) !== -1;
    }).slice(0, 8);

    if (!matches.length) {
      var empty = document.createElement('li');
      empty.className = 'palette-empty';
      empty.textContent = q ? '没有匹配的档案，换个关键词试试。' : (loaded && records.length ? '没有匹配的档案。' : '正在读取档案索引…');
      resultList.appendChild(empty);
      return;
    }

    matches.forEach(function (item) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = item.href;
      var title = document.createElement('span');
      title.className = 'palette-title';
      title.textContent = item.title;
      var meta = document.createElement('span');
      meta.className = 'palette-meta';
      meta.textContent = item.meta;
      a.appendChild(title);
      a.appendChild(meta);
      li.appendChild(a);
      resultList.appendChild(li);
    });
  }

  function setActive(next) {
    var items = resultList ? Array.prototype.slice.call(resultList.querySelectorAll('li')) : [];
    if (!items.length || items[0].classList.contains('palette-empty')) return;
    active = (next + items.length) % items.length;
    items.forEach(function (li, i) { li.classList.toggle('is-active', i === active); });
    items[active].scrollIntoView({ block: 'nearest' });
  }

  function openPalette() {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    loadIndex();
    if (input) { input.value = ''; renderResults(''); input.focus(); }
  }

  function closePalette() {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-search-open]')) openPalette();
    if (event.target.closest('[data-search-close]')) closePalette();
  });

  document.addEventListener('keydown', function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openPalette();
      return;
    }
    if (!dialog || !dialog.hasAttribute('open')) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(active + 1); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive(active - 1); }
    if (event.key === 'Enter' && active >= 0) {
      var link = resultList.querySelectorAll('li')[active].querySelector('a');
      if (link) { event.preventDefault(); location.href = link.href; }
    }
  });

  if (form) form.addEventListener('submit', function (event) { event.preventDefault(); });
  if (input) input.addEventListener('input', function () { renderResults(input.value.trim()); });
  if (dialog) dialog.addEventListener('click', function (event) {
    if (event.target === dialog) closePalette();
  });

  syncThemeButton();
})();
