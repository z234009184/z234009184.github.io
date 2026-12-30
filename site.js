'use strict';

const LANZOU_RESOLVER_API = 'https://lanzou.opengl.top/index.php?url=';
const RELEASE_MANIFEST_URL = 'latest.json';

// 发版脚本每次发布都会原子替换 latest.json；读取失败时保留页面内置链接作为兜底。
async function loadRelease(timeoutMs = 8000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(RELEASE_MANIFEST_URL + '?t=' + Date.now(), {
      cache: 'no-store',
      signal: controller.signal
    });
    if (!response.ok) throw new Error('release_http_error');
    const release = await response.json();
    if (!release || release.schema !== 1 || typeof release.downloads !== 'object') throw new Error('invalid_release');
    return release;
  } finally {
    clearTimeout(timeout);
  }
}

function safeUrl(value, hostPattern) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hostPattern.test(url.hostname) ? url.href : null;
  } catch (_) {
    return null;
  }
}

function applyRelease(release) {
  document.querySelectorAll('[data-release]').forEach(link => {
    const key = link.dataset.release;
    let url = null;
    if (key === 'testflight') {
      // 只分发审核已通过的公测链接，随机分摊到各个包的名额
      const approved = (Array.isArray(release.testflight) ? release.testflight : [])
        .filter(item => item && item.review === 'APPROVED')
        .map(item => safeUrl(item.url, /^testflight\.apple\.com$/i))
        .filter(Boolean);
      if (approved.length) url = approved[Math.floor(Math.random() * approved.length)];
    } else {
      // 单一真源：一律取 latest.json 的 downloads.url（已含 ?v=build），不再使用写死 href
      const item = release.downloads[key];
      url = item && safeUrl(item.url, /(^|\.)((lanzou[a-z]*|senluopan)\.com|danboxingqiu\.cn)$/i);
    }
    if (!url) return;
    link.href = url;
    link.hidden = false;
  });
  const meta = document.querySelector('[data-release-meta]');
  if (meta && typeof release.version === 'string') {
    const date = typeof release.published_at === 'string' ? release.published_at.slice(0, 10) : '';
    meta.textContent = '最新版本 v' + release.version + (date ? ' · ' + date + ' 更新' : '');
    meta.hidden = false;
    meta.style.display = 'block';
  }
}

// 解析服务需回源抓取蓝奏多个页面，偶尔超过 10 秒；超时放宽并对非超时失败重试一次。
async function resolveLanzouDirectUrlWithRetry(lanzouUrl) {
  try {
    return await resolveLanzouDirectUrl(lanzouUrl);
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    return resolveLanzouDirectUrl(lanzouUrl);
  }
}

async function resolveLanzouDirectUrl(lanzouUrl, timeoutMs = 25000) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(LANZOU_RESOLVER_API + encodeURIComponent(lanzouUrl), {
      signal: controller.signal
    });
    if (!response.ok) throw new Error('resolver_http_error');
    const result = await response.json();
    if (!result || typeof result.downUrl !== 'string') throw new Error('invalid_resolver_response');
    const directUrl = new URL(result.downUrl);
    if (!['https:', 'http:'].includes(directUrl.protocol)) throw new Error('invalid_download_url');
    return directUrl.href;
  } finally {
    clearTimeout(timeout);
  }
}

function triggerDownload(url) {
  const link = document.createElement('a');
  link.href = url;
  link.hidden = true;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

document.addEventListener('DOMContentLoaded', () => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = window.matchMedia('(max-width: 767px)');
  root.classList.add('enhanced');
  loadRelease().then(applyRelease).catch(() => {
    const err = document.querySelector('[data-download-error]');
    if (err) {
      err.hidden = false;
      err.textContent = '获取下载信息失败，请稍后重试，或直接访问 ';
      const link = document.createElement('a');
      link.href = 'https://danboxingqiu.cn/latest.json';
      link.textContent = 'latest.json';
      err.appendChild(link);
      err.appendChild(document.createTextNode('。'));
    }
  });

  // Apply the saved theme before paint; keep all controls in sync here.
  const themeButton = document.querySelector('.theme-toggle');
  function updateTheme(theme) {
    root.dataset.theme = theme;
    themeButton.setAttribute('aria-label', theme === 'dark' ? '切换至浅色模式' : '切换至深色模式');
    themeButton.setAttribute('aria-pressed', String(theme === 'light'));
    document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f7f6fa' : '#0b0b10';
  }
  updateTheme(root.dataset.theme);
  themeButton.hidden = false;
  themeButton.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    updateTheme(theme);
    try { localStorage.setItem('danbo-theme', theme); } catch (_) { /* Theme still works without storage. */ }
  });

  const menuButton = document.querySelector('.menu-toggle');
  const menu = document.getElementById('nav-links');
  const menuLinks = [...menu.querySelectorAll('a')];
  menuButton.hidden = false;
  function setMenu(open, restoreFocus = false) {
    menu.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? '关闭导航菜单' : '打开导航菜单');
    if (open) menuLinks[0].focus({ preventScroll: true });
    else if (restoreFocus) menuButton.focus({ preventScroll: true });
  }
  menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
  menuLinks.forEach(link => link.addEventListener('click', () => setMenu(false, mobile.matches)));
  document.addEventListener('click', event => {
    if (!event.target.closest('.site-header') && menu.classList.contains('is-open')) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (!mobile.matches || !menu.classList.contains('is-open')) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setMenu(false, true);
    }
    if (event.key === 'Tab') {
      const focusable = [...menuLinks, themeButton, menuButton];
      const index = focusable.indexOf(document.activeElement);
      if (event.shiftKey && index === 0) {
        event.preventDefault(); menuButton.focus();
      } else if (!event.shiftKey && index === focusable.length - 1) {
        event.preventDefault(); menuLinks[0].focus();
      }
    }
  });
  mobile.addEventListener('change', () => setMenu(false));

  // Progressive enhancement: all installation steps are readable without JavaScript.
  const tabList = document.querySelector('.tutorial-tabs');
  const tabs = [...tabList.querySelectorAll('.tutorial-tab')];
  const panels = [...document.querySelectorAll('.tutorial-panel')];
  function selectPlatform(platform, focus = false) {
    tabs.forEach(tab => {
      const selected = tab.dataset.platform === platform;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });
    panels.forEach(panel => { panel.hidden = panel.id !== 'panel-' + platform; });
  }
  tabList.hidden = false;
  selectPlatform('ios');
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectPlatform(tab.dataset.platform));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next !== undefined) {
        event.preventDefault();
        selectPlatform(tabs[next].dataset.platform, true);
      }
    });
  });
  document.querySelectorAll('[data-guide]').forEach(link => {
    link.addEventListener('click', () => selectPlatform(link.dataset.guide));
  });

  // FAQ uses native details elements; only one answer stays expanded.
  const faqs = [...document.querySelectorAll('.faq-item')];
  faqs.forEach(faq => faq.addEventListener('toggle', () => {
    if (faq.open) faqs.forEach(other => { if (other !== faq) other.open = false; });
  }));

  // No autoplay: the reader controls the post-credits sequence.
  const quotes = [...document.querySelectorAll('.movie-quote')];
  const quoteCount = document.getElementById('quote-current');
  let quoteIndex = 0;
  function showQuote(index) {
    quoteIndex = (index + quotes.length) % quotes.length;
    quotes.forEach((quote, i) => { quote.hidden = i !== quoteIndex; });
    quoteCount.textContent = String(quoteIndex + 1).padStart(2, '0');
  }
  showQuote(0);
  document.querySelector('.quote-controls').hidden = false;
  document.querySelector('.quote-prev').addEventListener('click', () => showQuote(quoteIndex - 1));
  document.querySelector('.quote-next').addEventListener('click', () => showQuote(quoteIndex + 1));

  // Keep each original download URL accessible when the resolver is unavailable.
  document.querySelectorAll('.download-link').forEach(link => {
    link.addEventListener('click', async event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const url = new URL(link.href);
      if (link.dataset.skipResolve === 'true' || !/(^|\.)lanzou[a-z]*\.com$/i.test(url.hostname)) return;
      event.preventDefault();
      if (link.getAttribute('aria-busy') === 'true') return;
      const card = link.closest('.download-card');
      const label = link.querySelector('span');
      const originalLabel = label.textContent;
      const feedback = card.querySelector('.download-feedback');
      const fallback = card.querySelector('.download-fallback');
      link.setAttribute('aria-busy', 'true');
      link.setAttribute('aria-disabled', 'true');
      label.textContent = '正在准备…';
      feedback.textContent = '正在获取下载链接，请稍候。';
      fallback.hidden = true;
      try {
        const directUrl = await resolveLanzouDirectUrlWithRetry(link.href);
        triggerDownload(directUrl);
        feedback.textContent = '下载已准备好。如未开始，可打开原始下载页面。';
      } catch (error) {
        feedback.textContent = error.name === 'AbortError'
          ? '获取链接超时。点击下载按钮重试，或打开原始页面。'
          : '暂时无法获取链接。点击下载按钮重试，或打开原始页面。';
      } finally {
        fallback.href = link.href;
        fallback.hidden = false;
        label.textContent = originalLabel;
        link.removeAttribute('aria-busy');
        link.removeAttribute('aria-disabled');
      }
    });
  });

  const dialog = document.querySelector('.screenshot-dialog');
  const previewImage = document.getElementById('preview-image');
  const previewTitle = document.getElementById('preview-title');
  let previewTrigger;
  if (typeof dialog.showModal === 'function') {
    document.querySelectorAll('[data-preview]').forEach(button => {
      button.hidden = false;
      button.addEventListener('click', () => {
        previewTrigger = button;
        previewImage.src = mobile.matches ? button.dataset.mobilePreview : button.dataset.preview;
        previewImage.alt = button.dataset.previewTitle;
        previewTitle.textContent = button.dataset.previewTitle;
        dialog.showModal();
      });
    });
  }
  document.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => { if (previewTrigger) previewTrigger.focus({ preventScroll: true }); });

  // Only animate after the observer exists; a blocked script never hides content.
  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        entry.target.classList.remove('will-reveal');
        revealObserver.unobserve(entry.target);
      });
    }, { threshold: .08, rootMargin: '0px 0px -20px 0px' });
    document.querySelectorAll('.reveal').forEach(element => {
      if (!reduceMotion.matches && element.getBoundingClientRect().top > window.innerHeight) element.classList.add('will-reveal');
      revealObserver.observe(element);
    });
    reduceMotion.addEventListener('change', () => {
      if (reduceMotion.matches) document.querySelectorAll('.will-reveal').forEach(element => element.classList.remove('will-reveal'));
    });

    const sectionObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const activeHref = '#' + entry.target.id;
        menuLinks.forEach(link => {
          if (link.getAttribute('href') === activeHref) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-20% 0px -65% 0px', threshold: 0 });
    document.querySelectorAll('#hero, #overview, #download, #tutorial, #quotes').forEach(section => sectionObserver.observe(section));
  }
});

// 首屏手动切换，滚动时仅移动背景海报。
document.addEventListener('DOMContentLoaded', () => {
  const stage = document.querySelector('.stage');
  const slides = [...stage.querySelectorAll('.phone img')];
  const controls = [...stage.querySelectorAll('.pager button')];
  let current = 0;
  function show(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.hidden = i !== current;
      controls[i].setAttribute('aria-pressed', String(i === current));
    });
  }
  controls.forEach((button, i) => button.addEventListener('click', () => show(i)));
  let start;
  stage.addEventListener('touchstart', event => { start = event.touches[0]; }, { passive: true });
  stage.addEventListener('touchend', event => {
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(40, Math.abs(end.clientY - start.clientY))) show(current + (dx < 0 ? 1 : -1));
  });

  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const header = document.querySelector('.site-header');
  const actions = document.querySelector('.hero-actions');
  const download = document.querySelector('#download');
  const dock = document.querySelector('.dock');
  const wall = stage.querySelector('.wall');
  function update() {
    const bounds = download.getBoundingClientRect();
    const pastHero = actions.getBoundingClientRect().bottom < header.offsetHeight;
    const drift = motion.matches ? 0 : Math.min(92, Math.max(0, scrollY * .14));
    header.classList.toggle('scrolled', scrollY > 16);
    dock.classList.toggle('visible', pastHero && (bounds.top > innerHeight || bounds.bottom < 0));
    wall.style.setProperty('--drift', drift + 'px');
  }
  update();
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  motion.addEventListener('change', update);
});
