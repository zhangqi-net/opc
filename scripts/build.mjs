#!/usr/bin/env node
// 构建脚本：把 src/pages 下的内容片段装配成静态站点（输出到仓库根目录，方便 GitHub Pages 直接部署）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, SECTIONS } from '../src/site.config.mjs';
import { PARTNERS, PROMO_DISCLOSURE } from '../src/partners.config.mjs';
import { renderChapter, renderWide, renderSimple, renderHome, render404, esc } from '../src/layout.mjs';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const PAGES_DIR = path.join(ROOT, 'src', 'pages');
const MANIFEST = path.join(ROOT, '.build-manifest.json');
const SITE_SECTION = { id: 'site', no: '00', name: '首页', en: 'HOME' };

const stripTags = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const countMinutes = (html) => {
  const text = stripTags(html);
  const cjk = (text.match(/[\u3400-\u9fff]/g) || []).length;
  const words = (text.replace(/[\u3400-\u9fff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  return Math.max(1, Math.round(cjk / 360 + words / 200));
};

// 兼容「``` 单独一行、下一行写 lang title」的写法：先归一化成 ```lang title
const KNOWN_LANGS = new Set(['bash', 'sh', 'nginx', 'html', 'yaml', 'json', 'sql', 'text', 'ini', 'caddy']);
const normalizeFences = (html) =>
  html.replace(/^```[ \t]*\r?\n([a-z][\w+#-]*)(?:[ \t]+([^\n]*))?\r?\n/gm, (m, lang, title) => {
    if (!KNOWN_LANGS.has(lang)) return m;
    const t = (title || '').trim();
    return '```' + lang + (t ? ' ' + t : '') + '\n';
  });

// 把 ```lang title 代码围栏转成带复制按钮的代码块，无需手工转义 HTML
const expandCode = (raw) =>
  normalizeFences(raw).replace(/^```([\w+#-]*)(?:[ \t]+([^\n]+))?\r?\n([\s\S]*?)^```[ \t]*$/gm, (_, lang, title, code) => {
    const l = (lang || 'text').toLowerCase();
    const t = title ? `<span class="code-title">${esc(title.trim())}</span>` : '';
    return `<div class="code" data-lang="${esc(l)}">${t}<pre><code>${esc(code.replace(/\n$/, ''))}</code></pre><button class="code-copy" type="button" data-copy aria-label="复制代码">复制</button></div>`;
  });

// 把页面里的 {{partner:id}} / {{promo-disclosure}} 替换为 src/partners.config.mjs 中的链接与声明
// 推广声明按页面内实际出现的 promo 链接判断：本页没有返佣链接就不显示声明
const applyPartners = (html) => {
  const ids = [];
  const out = html.replace(/\{\{partner:([a-z0-9-]+)\}\}/g, (m, id) => {
    const p = PARTNERS[id];
    if (!p) throw new Error(`partners.config.mjs 中缺少 id：${id}`);
    ids.push(id);
    return p.url;
  });
  const pagePromo = ids.some((id) => PARTNERS[id].promo);
  return out.replace(/\{\{promo-disclosure\}\}/g, () =>
    pagePromo ? `<span class="promo-note">${PROMO_DISCLOSURE}</span>` : ''
  );
};

// 为 h2/h3 补齐锚点并提取本页目录
function buildToc(html) {
  const toc = [];
  let n = 0;
  const out = html.replace(/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/g, (m, level, attrs, inner) => {
    let idMatch = attrs.match(/\bid="([^"]+)"/);
    let id = idMatch ? idMatch[1] : null;
    if (!id) {
      id = `sec-${++n}`;
      attrs += ` id="${id}"`;
    }
    toc.push({ level: Number(level), id, text: stripTags(inner) });
    return `<h${level}${attrs}>${inner}</h${level}>`;
  });
  return { html: out, toc };
}

function routeFor(section, slug) {
  if (section === 'site') return slug === 'index' ? '' : `${slug}/`;
  return slug === 'index' ? `${section}/` : `${section}/${slug}/`;
}

function readPages() {
  const pages = [];
  const walk = (dir) => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name.endsWith('.html')) {
        const rel = path.relative(PAGES_DIR, full).replace(/\\/g, '/');
        const [section, ...rest] = rel.split('/');
        const slug = rest.join('/').replace(/\.html$/, '');
        const raw = fs.readFileSync(full, 'utf8');
        const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
        if (!m) throw new Error(`缺少 front matter（--- JSON ---）：${rel}`);
        let meta;
        try {
          meta = JSON.parse(m[1]);
        } catch (e) {
          throw new Error(`front matter 不是合法 JSON：${rel}\n${e.message}`);
        }
        pages.push({ section, slug, meta, rawBody: raw.slice(m[0].length) });
      }
    }
  };
  walk(PAGES_DIR);
  return pages;
}

function build() {
  const started = Date.now();
  const pages = readPages();
  const outputs = new Map(); // 相对路径 -> 内容

  // 组装页面对象
  for (const p of pages) {
    const route = routeFor(p.section, p.slug);
    const depth = route.split('/').filter(Boolean).length;
    const prefix = '../'.repeat(depth) || './';
    let body = expandCode(applyPartners(p.rawBody.trim()));
    const { html, toc } = buildToc(body);
    body = html;
    // 正文里的站内绝对路径（href="/xxx"）按页面深度改写成相对路径，兼容 GitHub Pages 子路径部署
    body = body
      .replace(/(href|src)="\/(?!\/)/g, `$1="${prefix}`)
      .replace(/href="\/"/g, `href="${prefix}"`);
    p.route = route;
    p.prefix = prefix;
    p.url = '/' + route;
    p.file = route + 'index.html';
    p.body = body;
    p.toc = toc;
    p.title = p.meta.title;
    p.navTitle = p.meta.navTitle || p.title;
    p.summary = p.meta.summary || '';
    p.order = p.meta.order ?? 0;
    p.tags = p.meta.tags || [];
    p.updated = p.meta.updated || SITE.updated;
    p.minutes = p.meta.minutes || countMinutes(body);
    p.layout = p.meta.layout || (p.section === 'site' ? 'home' : 'chapter');
  }

  const bySection = {};
  for (const s of SECTIONS) {
    bySection[s.id] = pages
      .filter((p) => p.section === s.id)
      .sort((a, b) => a.order - b.order);
  }

  const searchIndex = [];
  for (const p of pages) {
    const section = SECTIONS.find((s) => s.id === p.section) || SITE_SECTION;
    let out;
    if (p.layout === 'home') {
      out = renderHome({ page: p, content: p.body });
    } else if (p.layout === 'wide') {
      const list = bySection[p.section] || [];
      const i = list.findIndex((x) => x.slug === p.slug);
      out = renderWide({ page: p, section, prev: list[i - 1], next: list[i + 1], content: p.body });
    } else if (p.layout === 'page') {
      out = renderSimple({ page: p, section: section === SITE_SECTION ? null : section, content: p.body });
    } else {
      const list = bySection[p.section] || [];
      const i = list.findIndex((x) => x.slug === p.slug);
      out = renderChapter({
        page: p,
        section,
        chapterList: list,
        prev: list[i - 1],
        next: list[i + 1],
        content: p.body,
        toc: p.toc,
      });
    }
    outputs.set(p.file, out);
    if (p.slug !== 'index' || p.section !== 'site') {
      searchIndex.push({
        title: p.title,
        section: section.name,
        sectionId: section.id,
        url: p.route,
        summary: p.summary,
        tags: p.tags,
        text: stripTags(p.body).slice(0, 1500),
      });
    }
  }

  // 404 页可能出现在任意路径下，必须使用绝对前缀（自定义域名时为 /，默认项目站点为 /opc/）
  const basePath = new URL(SITE.url).pathname.replace(/\/?$/, '/');
  outputs.set('404.html', render404({ prefix: basePath }));

  outputs.set(
    'assets/search-index.json',
    JSON.stringify(searchIndex, null, 0)
  );

  const urls = pages
    .map((p) => `  <url><loc>${SITE.url}/${p.route}</loc><lastmod>${p.updated}</lastmod></url>`)
    .join('\n');
  outputs.set(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  );
  outputs.set('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE.url}/sitemap.xml\n`);
  outputs.set('.nojekyll', '');

  // PWA / 主屏幕图标清单（路径相对站点根，子路径部署亦可）
  outputs.set(
    'site.webmanifest',
    JSON.stringify(
      {
        name: SITE.name,
        short_name: 'OPC 指引',
        description: SITE.description,
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f2eee4',
        theme_color: '#15140f',
        icons: [
          { src: 'assets/img/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'assets/img/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'assets/img/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      null,
      2
    ) + '\n'
  );

  // GitHub Pages 自定义域名：绑定非 github.io 域名时写入 CNAME（随构建一起维护）
  const siteHost = new URL(SITE.url).host;
  if (!siteHost.endsWith('.github.io')) {
    outputs.set('CNAME', `${siteHost}\n`);
  }

  // 清理上次构建残留
  let old = [];
  try {
    old = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).files || [];
  } catch {}
  for (const f of old) {
    if (!outputs.has(f)) {
      const abs = path.join(ROOT, f);
      if (fs.existsSync(abs)) fs.rmSync(abs);
    }
  }

  for (const [rel, content] of outputs) {
    const abs = path.join(ROOT, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  fs.writeFileSync(MANIFEST, JSON.stringify({ files: [...outputs.keys()].sort() }, null, 2) + '\n');

  // 清理空目录（仅限生成过的章节目录）
  const prune = (dir) => {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return;
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) prune(full);
    }
    if (dir !== ROOT && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
  };
  for (const s of [...SECTIONS.map((x) => x.id), 'about']) prune(path.join(ROOT, s));

  console.log(`✓ 构建完成：${pages.length} 个页面，${outputs.size} 个输出文件，用时 ${Date.now() - started}ms`);
  for (const s of SECTIONS) {
    console.log(`  ${s.no} ${s.name}：${(bySection[s.id] || []).length} 页`);
  }
}

build();
