/* OPC 基建指引 — 交互脚本（无依赖） */
(() => {
  'use strict';
  const root = document.body.dataset.root || './';
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

  /* ---------- 主题切换 ---------- */
  const themeBtn = $('[data-theme-toggle]');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try {
        localStorage.setItem('opc-theme', next);
      } catch (e) {}
    });
  }

  /* ---------- 代码复制 ---------- */
  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.closest('.code')?.querySelector('pre code');
      if (!code) return;
      const text = code.textContent;
      let ok = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          ok = true;
        }
      } catch (e) {}
      if (!ok) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.appendChild(ta);
        ta.select();
        try {
          ok = document.execCommand('copy');
        } catch (e) {}
        ta.remove();
      }
      if (ok) {
        const old = btn.textContent;
        btn.textContent = '已复制';
        btn.classList.add('is-done');
        setTimeout(() => {
          btn.textContent = old;
          btn.classList.remove('is-done');
        }, 1600);
      }
    });
  });

  /* ---------- 阅读进度条 ---------- */
  const readbar = $('.readbar');
  const article = $('.prose');
  if (readbar && article) {
    let ticking = false;
    const update = () => {
      const rect = article.getBoundingClientRect();
      const total = rect.height - window.innerHeight * 0.6;
      const passed = Math.min(Math.max(-rect.top + 140, 0), Math.max(total, 1));
      readbar.style.width = `${Math.min(100, (passed / Math.max(total, 1)) * 100)}%`;
      ticking = false;
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    update();
  }

  /* ---------- 本页目录高亮 ---------- */
  const tocLinks = $$('.toc a');
  if (tocLinks.length) {
    const map = new Map();
    tocLinks.forEach((a) => {
      const id = decodeURIComponent(a.getAttribute('href').slice(1));
      const el = document.getElementById(id);
      if (el) map.set(el, a);
    });
    const setActive = (el) => {
      tocLinks.forEach((a) => a.classList.remove('is-active'));
      const a = map.get(el);
      if (a) a.classList.add('is-active');
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length) {
          visible.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          setActive(visible[0].target);
        }
      },
      { rootMargin: '-90px 0px -68% 0px', threshold: [0, 1] }
    );
    map.forEach((_, el) => observer.observe(el));
  }

  /* ---------- 移动端目录：点击后收起 ---------- */
  const mobToc = $('.mob-toc');
  if (mobToc) {
    mobToc.addEventListener('click', (e) => {
      if (e.target.closest('a')) mobToc.open = false;
    });
  }

  /* ---------- 站内搜索 ---------- */
  const overlay = $('#search-overlay');
  if (!overlay) return;
  const input = $('#search-input');
  const results = $('#search-results');
  const count = $('#search-count');
  let index = null;
  let loading = null;
  let active = -1;
  let current = [];

  const escHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mark = (text, q) => {
    const safe = escHtml(text);
    if (!q) return safe;
    const terms = q
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => escHtml(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!terms.length) return safe;
    try {
      return safe.replace(new RegExp(`(${terms.join('|')})`, 'gi'), '<mark>$1</mark>');
    } catch (e) {
      return safe;
    }
  };

  const loadIndex = () => {
    if (index) return Promise.resolve(index);
    if (!loading) {
      loading = fetch(`${root}assets/search-index.json`)
        .then((r) => r.json())
        .then((data) => {
          index = data;
          count.textContent = String(data.length);
          return data;
        })
        .catch(() => {
          index = [];
          return index;
        });
    }
    return loading;
  };

  const render = (items, q) => {
    current = items;
    active = -1;
    if (!q) {
      results.innerHTML = '<p class="search-empty">输入关键词开始搜索。支持标题、摘要、标签与正文。</p>';
      return;
    }
    if (!items.length) {
      results.innerHTML = `<p class="search-empty">没有找到与「${escHtml(q)}」相关的内容，换个关键词试试。</p>`;
      return;
    }
    results.innerHTML = items
      .map(
        (it, i) =>
          `<a class="search-item" href="${root}${it.url}" data-i="${i}"><span class="si-t"><span>${mark(it.title, q)}</span><span class="si-sec">${escHtml(it.section)}</span></span><span class="si-s">${mark(it.summary || it.text.slice(0, 80), q)}</span></a>`
      )
      .join('');
  };

  const search = (raw) => {
    const q = raw.trim();
    if (!q) {
      render([], '');
      return;
    }
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = [];
    for (const it of index || []) {
      const title = it.title.toLowerCase();
      const tags = (it.tags || []).join(' ').toLowerCase();
      const summary = (it.summary || '').toLowerCase();
      const text = (it.text || '').toLowerCase();
      let score = 0;
      let all = true;
      for (const t of terms) {
        let hit = 0;
        if (title.includes(t)) hit += 12;
        if (tags.includes(t)) hit += 6;
        if (summary.includes(t)) hit += 4;
        if (text.includes(t)) hit += 1;
        if (!hit) all = false;
        score += hit;
      }
      if (all && score > 0) scored.push({ it, score });
    }
    scored.sort((a, b) => b.score - a.score);
    render(
      scored.slice(0, 8).map((x) => x.it),
      q
    );
  };

  const setActive = (i) => {
    const items = $$('.search-item', results);
    if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach((el, n) => el.classList.toggle('is-sel', n === active));
    items[active].scrollIntoView({ block: 'nearest' });
  };

  const open = async () => {
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
    input.value = '';
    input.focus();
    render([], '');
    await loadIndex();
    if (input.value.trim()) search(input.value);
  };
  const close = () => {
    overlay.hidden = true;
    document.body.style.overflow = '';
  };

  $$('[data-search-open]').forEach((b) =>
    b.addEventListener('click', (e) => {
      e.preventDefault();
      open();
    })
  );
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  input.addEventListener('input', () => search(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(active + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(active - 1);
    } else if (e.key === 'Enter') {
      const sel = $('.search-item.is-sel', results) || $('.search-item', results);
      if (sel) {
        e.preventDefault();
        window.location.href = sel.getAttribute('href');
      }
    }
  });
  results.addEventListener('mousemove', (e) => {
    const item = e.target.closest('.search-item');
    if (!item) return;
    const i = Number(item.dataset.i);
    if (i !== active) {
      active = i;
      $$('.search-item', results).forEach((el, n) => el.classList.toggle('is-sel', n === active));
    }
  });

  document.addEventListener('keydown', (e) => {
    const isOpen = !overlay.hidden;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      isOpen ? close() : open();
      return;
    }
    if (e.key === 'Escape' && isOpen) {
      close();
      return;
    }
    if ((e.key === '/' || (e.key === 'k' && !e.metaKey && !e.ctrlKey)) && !isOpen) {
      const t = e.target;
      const typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
      if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        open();
      }
    }
  });
})();
