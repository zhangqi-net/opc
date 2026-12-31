// 页面模板：不依赖任何框架，全部输出静态 HTML。
import { SITE, SECTIONS } from './site.config.mjs';

export const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const pad2 = (n) => String(n).padStart(2, '0');

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  sun: '<svg class="ico-sun" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/></svg>',
  moon: '<svg class="ico-moon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z"/></svg>',
  github:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 .5A11.5 11.5 0 0 0 .5 12.3c0 5.2 3.3 9.6 7.9 11.2.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.4-3.9-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11 11 0 0 1 6 0C17.6 4.2 18.6 4.5 18.6 4.5c.6 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.7 5.6-5.3 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6a11.6 11.6 0 0 0 7.9-11.2A11.5 11.5 0 0 0 12 .5Z"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  arrowLeft:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  ext: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>',
};

const THEME_INIT = `(function(){try{var t=localStorage.getItem('opc-theme');if(!t&&window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches)t='dark';if(t)document.documentElement.dataset.theme=t;}catch(e){}})();`;

function head({ title, description, prefix, canonical }) {
  const fullTitle = title === SITE.name ? title : `${title} · ${SITE.name}`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<meta name="author" content="OPC 基建指引">
<meta name="theme-color" content="#15140F" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#F2EEE4" media="(prefers-color-scheme: light)">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<link rel="icon" href="${prefix}assets/img/favicon.svg" type="image/svg+xml">
<link rel="alternate icon" href="${prefix}assets/img/icon-192.png" type="image/png">
<link rel="apple-touch-icon" sizes="180x180" href="${prefix}assets/img/apple-touch-icon.png">
<link rel="manifest" href="${prefix}site.webmanifest">
<script>${THEME_INIT}</script>
<link rel="stylesheet" href="${prefix}assets/css/style.css">
</head>`;
}

function header({ prefix, active }) {
  const nav = SECTIONS.map(
    (s) =>
      `<a href="${prefix}${s.id}/"${active === s.id ? ' class="is-active" aria-current="true"' : ''}>${s.name}</a>`
  ).join('');
  return `<a class="skip" href="#main">跳到正文</a>
<header class="topbar" id="topbar">
  <div class="topbar-in">
    <a class="brand" href="${prefix}" aria-label="${esc(SITE.name)} 首页">
      <span class="brand-mark" aria-hidden="true"><span>OPC</span></span>
      <span class="brand-text"><strong>基建指引</strong><small>INFRA HANDBOOK</small></span>
    </a>
    <nav class="topnav" aria-label="主导航">
      ${nav}
      <a href="${prefix}about/"${active === 'about' ? ' class="is-active" aria-current="true"' : ''}>关于</a>
    </nav>
    <div class="topbar-act">
      <button class="icon-btn search-btn" type="button" data-search-open aria-label="站内搜索" title="搜索（⌘K / Ctrl+K）">
        ${ICONS.search}<span class="search-hint">搜索</span><kbd>⌘K</kbd>
      </button>
      <button class="icon-btn" type="button" data-theme-toggle aria-label="切换明暗主题" title="切换主题">
        ${ICONS.sun}${ICONS.moon}
      </button>
      <a class="icon-btn" href="${SITE.repo}" target="_blank" rel="noopener" aria-label="GitHub 仓库" title="GitHub 仓库">${ICONS.github}</a>
    </div>
  </div>
</header>
<div class="readbar" aria-hidden="true"></div>`;
}

function searchModal(prefix) {
  return `<div class="search-overlay" id="search-overlay" hidden>
  <div class="search-panel" role="dialog" aria-modal="true" aria-label="站内搜索">
    <div class="search-row">
      ${ICONS.search}
      <input id="search-input" type="search" placeholder="搜索：备案、云主机、等保、Docker、商标…" autocomplete="off" spellcheck="false">
      <kbd>ESC</kbd>
    </div>
    <div class="search-body" id="search-results">
      <p class="search-empty">输入关键词开始搜索。支持标题、摘要、标签与正文。</p>
    </div>
    <div class="search-tip">回车打开第一条 · ↑↓ 选择 · <span>共 <b id="search-count">0</b> 篇内容</span></div>
  </div>
</div>`;
}

function footer(prefix) {
  const cols = SECTIONS.map((s) => {
    return `<div class="foot-col"><h4>${s.name}</h4><a href="${prefix}${s.id}/">${s.tagline.replace(/。$/, '')}</a></div>`;
  }).join('');
  return `<footer class="footer">
  <div class="footer-in">
    <div class="foot-brand">
      <span class="brand-mark" aria-hidden="true"><span>OPC</span></span>
      <p class="foot-title">${esc(SITE.name)}</p>
      <p class="foot-desc">${esc(SITE.tagline)}。写给一个人的全栈基建：从域名备案到托管物理机，从合规底线到 AI 运维。</p>
      <p class="foot-meta"><a href="${SITE.repo}" target="_blank" rel="noopener">GitHub · zhangqi-net/opc ${ICONS.ext}</a></p>
    </div>
    ${cols}
    <div class="foot-col"><h4>关于</h4>
      <a href="${prefix}about/">关于本站与免责声明</a>
      <a href="${prefix}tools/cost-calculator/">云资源成本计算器</a>
      <a href="${prefix}tools/checklist/">上线合规检查清单</a>
      <a href="${SITE.repo}/tree/main/skills" target="_blank" rel="noopener">AI 运维 Skill 包 ${ICONS.ext}</a>
    </div>
  </div>
  <div class="footer-bottom">
    <span>© 2026 ${esc(SITE.name)} · 内容 CC BY-NC-SA 4.0 · 代码 MIT · 更新于 ${SITE.updated}</span>
    <span>仅供信息参考，不构成法律意见；法规与价格以主管部门和厂商最新公布为准。</span>
  </div>
</footer>`;
}

function scripts(prefix) {
  return `<script src="${prefix}assets/js/app.js" defer></script>`;
}

function chapterToc(toc) {
  if (!toc.length) return '';
  const items = toc
    .map((t) => `<li class="toc-lv${t.level}"><a href="#${esc(t.id)}">${esc(t.text)}</a></li>`)
    .join('');
  return items;
}

function sidebar({ section, chapterList, currentSlug, prefix }) {
  const items = chapterList
    .map((p) => {
      const no = p.order === 0 ? '00' : pad2(p.order);
      const active = p.slug === currentSlug;
      return `<a class="side-link${active ? ' is-active' : ''}" href="${prefix}${p.route}"${active ? ' aria-current="page"' : ''}><span class="side-no">${no}</span><span class="side-t">${esc(p.order === 0 ? '导读' : p.navTitle || p.title)}</span></a>`;
    })
    .join('');
  return `<aside class="side" aria-label="本章导航">
  <div class="side-head">
    <span class="side-badge">${section.no}</span>
    <div><strong>${esc(section.name)}</strong><small>${esc(section.en)}</small></div>
  </div>
  <nav class="side-nav">${items}</nav>
  <div class="side-foot">
    <a href="${prefix}tools/cost-calculator/">成本计算器 ${ICONS.arrow}</a>
    <a href="${prefix}tools/checklist/">上线检查清单 ${ICONS.arrow}</a>
  </div>
</aside>`;
}

function pager({ prev, next, prefix }) {
  if (!prev && !next) return '';
  const p = prev
    ? `<a class="pager-link is-prev" href="${prefix}${prev.route}"><span class="pager-k">← 上一篇</span><strong>${esc(prev.navTitle || prev.title)}</strong></a>`
    : '<span></span>';
  const n = next
    ? `<a class="pager-link is-next" href="${prefix}${next.route}"><span class="pager-k">下一篇 →</span><strong>${esc(next.navTitle || next.title)}</strong></a>`
    : '<span></span>';
  return `<nav class="pager" aria-label="章节翻页">${p}${n}</nav>`;
}

function articleHead({ page, section }) {
  const tags = (page.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
  const kicker =
    page.order === 0
      ? `SECTION ${section.no} · ${section.en}`
      : `CHAPTER ${pad2(page.order)} · ${section.en}`;
  return `<header class="article-head">
  <p class="kicker">${esc(kicker)}</p>
  <h1>${esc(page.title)}</h1>
  ${page.summary ? `<p class="lede">${esc(page.summary)}</p>` : ''}
  <div class="meta"><span>约 ${page.minutes} 分钟</span><span>更新 ${esc(page.updated || SITE.updated)}</span>${tags}</div>
</header>`;
}

export function renderChapter({ page, section, chapterList, prev, next, content, toc }) {
  const { prefix } = page;
  const crumbs = `<nav class="crumbs" aria-label="面包屑"><a href="${prefix}">首页</a><span>/</span><a href="${prefix}${section.id}/">${esc(section.name)}</a><span>/</span><span>${page.order === 0 ? '导读' : '第 ' + pad2(page.order) + ' 章'}</span></nav>`;
  const tocHtml = chapterToc(toc);
  const mobToc = toc.length
    ? `<details class="mob-toc"><summary>本页目录 · ${toc.filter((t) => t.level === 2).length} 节</summary><ul>${tocHtml}</ul></details>`
    : '';
  const rightToc = toc.length
    ? `<aside class="toc" aria-label="本页目录"><p class="toc-title">ON THIS PAGE</p><ul>${tocHtml}</ul></aside>`
    : '';
  const edit = `<div class="article-foot"><a href="${SITE.repo}/edit/main/src/pages/${section.id}/${page.slug}.html" target="_blank" rel="noopener">发现错误或过时内容？在 GitHub 编辑本页 ${ICONS.ext}</a></div>`;
  const main = `<main id="main">
  <div class="chapter-layout">
    ${sidebar({ section, chapterList, currentSlug: page.slug, prefix })}
    <article class="article">
      ${crumbs}
      ${articleHead({ page, section })}
      ${mobToc}
      <div class="prose">
${content}
      </div>
      ${edit}
      ${pager({ prev, next, prefix })}
    </article>
    ${rightToc}
  </div>
</main>`;
  return wrap({ page, main, active: section.id, bodyClass: 'page-chapter' });
}

export function renderWide({ page, section, prev, next, content }) {
  const { prefix } = page;
  const crumbs = `<nav class="crumbs" aria-label="面包屑"><a href="${prefix}">首页</a><span>/</span><a href="${prefix}${section.id}/">${esc(section.name)}</a><span>/</span><span>${page.order === 0 ? '总览' : esc(page.title)}</span></nav>`;
  const main = `<main id="main" class="wrap wrap-wide">
  ${crumbs}
  ${articleHead({ page, section })}
  <div class="tool-body">
${content}
  </div>
  ${pager({ prev, next, prefix })}
</main>`;
  return wrap({ page, main, active: section.id, bodyClass: 'page-wide' });
}

export function renderSimple({ page, section, content }) {
  const { prefix } = page;
  const crumbs = `<nav class="crumbs" aria-label="面包屑"><a href="${prefix}">首页</a><span>/</span><span>${esc(page.title)}</span></nav>`;
  const main = `<main id="main" class="wrap wrap-narrow">
  ${crumbs}
  ${articleHead({ page, section: section || { no: '00', en: 'ABOUT', name: '关于' } })}
  <div class="prose">
${content}
  </div>
</main>`;
  return wrap({ page, main, active: 'about', bodyClass: 'page-simple' });
}

export function renderHome({ page, content }) {
  const main = `<main id="main">
${content}
</main>`;
  return wrap({ page, main, active: 'home', bodyClass: 'page-home' });
}

export function render404({ prefix }) {
  const page = { prefix, title: '页面未找到', description: '页面不存在' };
  const main = `<main id="main" class="wrap wrap-narrow notfound">
  <p class="kicker">ERROR 404</p>
  <h1>这页还没搭好。</h1>
  <p class="lede">链接可能已失效，或者内容已经搬家。回到首页，从路线图重新出发。</p>
  <p><a class="btn btn-primary" href="${prefix}">返回首页 ${ICONS.arrow}</a></p>
</main>`;
  return wrap({
    page,
    main,
    active: '',
    bodyClass: 'page-simple',
    title: '页面未找到',
    description: '页面不存在',
  });
}

function wrap({ page, main, active, bodyClass, title, description }) {
  const { prefix } = page;
  return `${head({
    title: title || page.title,
    description: description || page.summary || SITE.description,
    prefix,
    canonical: SITE.url + '/' + (page.route || ''),
  })}
<body class="${bodyClass}" data-root="${prefix}" data-section="${esc(page.section || '')}" data-slug="${esc(page.slug || '')}" data-pagefind-meta="url:${esc(page.route || '')}">
${header({ prefix, active })}
${main}
${footer(prefix)}
${searchModal(prefix)}
${scripts(prefix)}
</body>
</html>
`;
}

export { ICONS, pad2 };
