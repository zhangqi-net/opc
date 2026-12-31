/* OPC 基建指引 · 云资源成本计算器
 * 纯前端、零依赖；状态保存在 localStorage。
 */
(function () {
  'use strict';

  var root = document.getElementById('cost-calc');
  if (!root) return;

  var STORE_KEY = 'opc-calc-v1';
  var CLOUD_KEYS = ['compute', 'db', 'cache', 'storage', 'network', 'cdn', 'security', 'other'];
  var METAL_KEYS = ['capex', 'years', 'colo', 'bandwidth', 'power', 'backup', 'ops_h', 'rate', 'repair'];

  var PRESETS = [
    {
      id: 'blog',
      name: '个人官网 / 博客',
      cloud: { compute: 68, db: 0, cache: 0, storage: 12, network: 0, cdn: 0, security: 0, other: 0 },
      metal: { capex: 3000, years: 5, colo: 300, bandwidth: 100, power: 20, backup: 20, ops_h: 1, rate: 150, repair: 100 }
    },
    {
      id: 'saas',
      name: 'SaaS 小应用',
      cloud: { compute: 240, db: 280, cache: 100, storage: 100, network: 200, cdn: 60, security: 0, other: 40 },
      metal: { capex: 9000, years: 4, colo: 600, bandwidth: 400, power: 60, backup: 40, ops_h: 2, rate: 150, repair: 360 }
    },
    {
      id: 'ai',
      name: 'AI 推理单卡',
      cloud: { compute: 3500, db: 0, cache: 0, storage: 200, network: 150, cdn: 0, security: 0, other: 50 },
      metal: { capex: 18000, years: 3, colo: 700, bandwidth: 500, power: 150, backup: 100, ops_h: 3, rate: 150, repair: 600 }
    },
    {
      id: 'memory',
      name: '大内存 4×64G',
      cloud: { compute: 8000, db: 500, cache: 300, storage: 500, network: 500, cdn: 0, security: 100, other: 100 },
      metal: { capex: 60000, years: 4, colo: 600, bandwidth: 300, power: 200, backup: 150, ops_h: 4, rate: 150, repair: 1200 }
    }
  ];

  var inputs = {};
  var els = {};
  var activePreset = null;
  var defaults = {};

  CLOUD_KEYS.concat(METAL_KEYS).forEach(function (k) {
    var el = root.querySelector('[data-key="' + k + '"]');
    if (el) {
      inputs[k] = el;
      defaults[k] = el.value;
      el.addEventListener('input', function () {
        activePreset = null;
        syncChips();
        save();
        render();
      });
    }
  });

  ['out-dep', 'calc-presets', 'calc-verdict-k', 'calc-verdict-title', 'calc-verdict-body',
    'out-cloud', 'out-cloud-y', 'out-metal', 'out-metal-y',
    'bar-cloud', 'bar-cloud-v', 'bar-metal', 'bar-metal-v',
    'calc-chart', 'calc-table', 'calc-copy', 'calc-reset'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });

  function readNum(k) {
    var el = inputs[k];
    if (!el) return 0;
    var v = parseFloat(el.value);
    if (!isFinite(v) || v < 0) v = 0;
    return v;
  }

  function money(n) {
    var neg = n < 0;
    var r = Math.round(Math.abs(n));
    var s = r >= 10000 ? (r / 10000).toFixed(r >= 100000 ? 1 : 2).replace(/\.?0+$/, '') + ' 万' : r.toLocaleString('en-US');
    return (neg ? '-¥' : '¥') + s;
  }

  function yuan(n) {
    return (n < 0 ? '-¥' : '¥') + Math.round(Math.abs(n)).toLocaleString('en-US');
  }

  function compute() {
    var cloud = 0;
    CLOUD_KEYS.forEach(function (k) { cloud += readNum(k); });

    var capex = readNum('capex');
    var years = Math.min(10, Math.max(1, Math.round(readNum('years')) || 1));
    var dep = capex / years / 12;
    var opex = readNum('colo') + readNum('bandwidth') + readNum('power') + readNum('backup') +
      readNum('ops_h') * readNum('rate') + readNum('repair') / 12;
    var cash = opex; // 不含硬件折旧的每月现金支出
    var metal = dep + opex;
    var payback = null;
    if (cloud > cash && capex > 0) payback = capex / (cloud - cash);
    else if (capex === 0 && cloud > cash) payback = 0;

    return { cloud: cloud, capex: capex, years: years, dep: dep, cash: cash, metal: metal, payback: payback };
  }

  function verdict(m) {
    var k, title, body;
    if (m.cloud <= 0 && m.metal <= 0) {
      k = '等待输入';
      title = '先填数字';
      body = '至少填写云上月费或自托管成本，结果会实时更新。';
      return { k: k, title: title, body: body };
    }
    if (m.cloud <= 0) {
      k = '结论 · 只看自托管';
      title = '没有云上对照';
      body = '当前云上月费为 0，无法比较。填上你正在用的云账单再来判断。';
      return { k: k, title: title, body: body };
    }
    if (m.metal >= m.cloud) {
      k = '结论 · 继续用云';
      title = '云上更便宜';
      body = '自托管月成本 <b>' + yuan(m.metal) + '</b>（含折旧与人力）高于云上 <b>' + yuan(m.cloud) + '</b>，每月贵 ' +
        yuan(m.metal - m.cloud) + '。除非有数据主权、特殊硬件或合规隔离需求，否则没有理由自建。';
    } else if (m.payback === null) {
      k = '结论 · 自托管不回本';
      title = '自托管每月现金支出已高于云上';
      body = '硬件折旧之外，自托管每月还要支付 <b>' + yuan(m.cash) + '</b>，已经不低于云上 <b>' + yuan(m.cloud) + '</b>，投入的硬件钱永远收不回来。';
    } else if (m.payback <= m.years * 12) {
      var months = m.payback;
      var mb = months < 1 ? '不到 1 个月' : '约 ' + (months < 10 ? months.toFixed(1) : Math.round(months)) + ' 个月';
      var save36 = (m.cloud - m.metal) * 36;
      k = '结论 · 周期内自托管更省';
      title = mb + '回本';
      body = '硬件投入 <b>' + yuan(m.capex) + '</b>，每月比云上省 <b>' + yuan(m.cloud - m.metal) +
        '</b>（含折旧与人力口径）。回本期短于 ' + m.years + ' 年折旧年限，36 个月累计约省 <b>' + yuan(save36) +
        '</b>——前提是负载稳定、不追求弹性扩容。';
    } else {
      k = '结论 · 谨慎自托管';
      title = '回本期超过折旧年限';
      body = '按当前数字约 <b>' + Math.round(m.payback) + ' 个月</b> 才回本，长于硬件 ' + m.years +
        ' 年折旧年限。账面省钱依赖「机器老了还能用」的乐观假设，同时故障率会上升；建议先降云账单或缩小硬件规格。';
    }
    return { k: k, title: title, body: body };
  }

  function chartSvg(m) {
    var W = 520, H = 236, L = 46, R = 14, T = 26, B = 26;
    var iw = W - L - R, ih = H - T - B;
    var maxV = Math.max(m.cloud * 36, m.capex + m.cash * 36, 1);
    // 取整刻度
    var step = Math.pow(10, Math.floor(Math.log10(maxV)));
    var nice = Math.ceil(maxV / step) * step;
    if (nice / maxV > 1.6) nice = Math.ceil(maxV / (step / 2)) * (step / 2);
    maxV = nice;

    function x(t) { return L + (t / 36) * iw; }
    function y(v) { return T + ih - (v / maxV) * ih; }

    var out = [];
    out.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="36 个月累计成本曲线">');
    // 网格与 Y 轴
    for (var g = 0; g <= 4; g++) {
      var v = (maxV / 4) * g;
      var gy = y(v);
      out.push('<line class="ch-grid" x1="' + L + '" y1="' + gy.toFixed(1) + '" x2="' + (W - R) + '" y2="' + gy.toFixed(1) + '"/>');
      out.push('<text class="ch-axis" x="' + (L - 6) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end">' + money(v) + '</text>');
    }
    // X 轴刻度
    [0, 12, 24, 36].forEach(function (t) {
      out.push('<text class="ch-axis" x="' + x(t).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (t === 0 ? 'start' : t === 36 ? 'end' : 'middle') + '">' + (t === 0 ? '0' : t + ' 月') + '</text>');
    });
    // 线：云上
    var cEnd = m.cloud * 36;
    out.push('<line class="ch-cloud" x1="' + x(0).toFixed(1) + '" y1="' + y(0).toFixed(1) + '" x2="' + x(36).toFixed(1) + '" y2="' + y(cEnd).toFixed(1) + '"/>');
    // 线：自托管 0→36（起点是 capex）
    out.push('<line class="ch-metal" x1="' + x(0).toFixed(1) + '" y1="' + y(m.capex).toFixed(1) + '" x2="' + x(36).toFixed(1) + '" y2="' + y(m.capex + m.cash * 36).toFixed(1) + '"/>');

    // 回本点
    if (m.payback !== null && m.payback > 0 && m.payback <= 36) {
      var bx = x(m.payback), by = y(m.cloud * m.payback);
      out.push('<line class="ch-mark" x1="' + bx.toFixed(1) + '" y1="' + by.toFixed(1) + '" x2="' + bx.toFixed(1) + '" y2="' + y(0).toFixed(1) + '"/>');
      out.push('<circle class="ch-dot-mark" cx="' + bx.toFixed(1) + '" cy="' + by.toFixed(1) + '" r="4"/>');
      var anchor = bx > W - 90 ? 'end' : 'start';
      var tx = bx > W - 90 ? bx - 7 : bx + 7;
      out.push('<text class="ch-note" x="' + tx.toFixed(1) + '" y="' + (by - 7).toFixed(1) + '" text-anchor="' + anchor + '">回本 ' + (m.payback < 1 ? '<1' : Math.round(m.payback)) + ' 个月</text>');
    }
    // 图例
    out.push('<line class="ch-cloud" x1="' + (L + 2) + '" y1="14" x2="' + (L + 20) + '" y2="14"/>');
    out.push('<text class="ch-legend-t" x="' + (L + 25) + '" y="17.5">云上累计</text>');
    out.push('<line class="ch-metal" x1="' + (L + 96) + '" y1="14" x2="' + (L + 114) + '" y2="14"/>');
    out.push('<text class="ch-legend-t" x="' + (L + 119) + '" y="17.5">自托管累计（含硬件）</text>');
    // 末端数值
    out.push('<circle class="ch-dot-cloud" cx="' + x(36).toFixed(1) + '" cy="' + y(cEnd).toFixed(1) + '" r="3.2"/>');
    out.push('<circle class="ch-dot-metal" cx="' + x(36).toFixed(1) + '" cy="' + y(m.capex + m.cash * 36).toFixed(1) + '" r="3.2"/>');
    out.push('</svg>');
    return out.join('');
  }

  function render() {
    var m = compute();
    var v = verdict(m);

    els['out-dep'].textContent = yuan(m.dep);
    els['calc-verdict-k'].textContent = v.k;
    els['calc-verdict-title'].textContent = v.title;
    els['calc-verdict-body'].innerHTML = v.body;

    els['out-cloud'].textContent = yuan(m.cloud);
    els['out-cloud-y'].textContent = '年付约 ' + yuan(m.cloud * 12);
    els['out-metal'].textContent = yuan(m.metal);
    els['out-metal-y'].textContent = '含折旧 ' + yuan(m.dep) + ' · 现金支出 ' + yuan(m.cash);

    var top = Math.max(m.cloud, m.metal, 1);
    els['bar-cloud'].style.width = Math.round((m.cloud / top) * 100) + '%';
    els['bar-metal'].style.width = Math.round((m.metal / top) * 100) + '%';
    els['bar-cloud-v'].textContent = yuan(m.cloud) + ' / 月';
    els['bar-metal-v'].textContent = yuan(m.metal) + ' / 月';

    els['calc-chart'].innerHTML = chartSvg(m);
    els['calc-chart'].setAttribute('data-m', JSON.stringify(m));

    [12, 24, 36].forEach(function (n) {
      var c = m.cloud * n;
      var s = m.capex + m.cash * n;
      var d = s - c;
      var tc = els['calc-table'].querySelector('[data-c="' + n + '"]');
      var tm = els['calc-table'].querySelector('[data-m="' + n + '"]');
      var td = els['calc-table'].querySelector('[data-d="' + n + '"]');
      if (tc) tc.textContent = yuan(c);
      if (tm) tm.textContent = yuan(s);
      if (td) td.textContent = (d > 0 ? '+' : '') + yuan(d);
    });
    return m;
  }

  function chips() {
    els['calc-presets'].innerHTML = PRESETS.map(function (p) {
      return '<button type="button" class="chip' + (p.id === activePreset ? ' is-active' : '') + '" data-preset="' + p.id + '" aria-pressed="' + (p.id === activePreset) + '">' + p.name + '</button>';
    }).join('');
  }

  function syncChips() {
    Array.prototype.forEach.call(els['calc-presets'].querySelectorAll('[data-preset]'), function (b) {
      var on = b.getAttribute('data-preset') === activePreset;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function applyPreset(id) {
    var p = PRESETS.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    activePreset = id;
    CLOUD_KEYS.forEach(function (k) { if (inputs[k]) inputs[k].value = p.cloud[k]; });
    METAL_KEYS.forEach(function (k) { if (inputs[k]) inputs[k].value = p.metal[k]; });
    syncChips();
    save();
    render();
  }

  function save() {
    try {
      var data = { preset: activePreset, values: {} };
      CLOUD_KEYS.concat(METAL_KEYS).forEach(function (k) {
        if (inputs[k]) data.values[k] = inputs[k].value;
      });
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* 隐私模式等场景忽略 */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return false;
      var data = JSON.parse(raw);
      if (!data || !data.values) return false;
      CLOUD_KEYS.concat(METAL_KEYS).forEach(function (k) {
        if (inputs[k] && data.values[k] !== undefined && data.values[k] !== null && data.values[k] !== '') {
          inputs[k].value = data.values[k];
        }
      });
      activePreset = data.preset || null;
      return true;
    } catch (e) { return false; }
  }

  function copyText() {
    var m = compute();
    var v = verdict(m);
    var lines = [
      '【OPC 基建指引 · 成本测算】',
      (activePreset ? '场景：' + (PRESETS.filter(function (p) { return p.id === activePreset; })[0] || {}).name : '场景：自定义'),
      '云上：' + yuan(m.cloud) + '/月（12 个月 ' + yuan(m.cloud * 12) + '，36 个月 ' + yuan(m.cloud * 36) + '）',
      '自托管：' + yuan(m.metal) + '/月（其中硬件折旧 ' + yuan(m.dep) + '，月现金支出 ' + yuan(m.cash) + '）；硬件 ' + yuan(m.capex) + ' 按 ' + m.years + ' 年折旧',
      '36 个月累计：云上 ' + yuan(m.cloud * 36) + ' vs 自托管 ' + yuan(m.capex + m.cash * 36) + '（差额 ' + (m.capex + m.cash * 36 - m.cloud * 36 > 0 ? '+' : '') + yuan(m.capex + m.cash * 36 - m.cloud * 36) + '）',
      '结论：' + v.title,
      String(v.body).replace(/<[^>]+>/g, ''),
      '—— 默认价格为市场量级估算，以实际报价为准；来源：' + location.origin + location.pathname
    ];
    var text = lines.join('\n');
    var done = function () {
      var btn = els['calc-copy'];
      var old = btn.textContent;
      btn.textContent = '已复制 ✓';
      setTimeout(function () { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  function reset() {
    activePreset = null;
    CLOUD_KEYS.concat(METAL_KEYS).forEach(function (k) {
      if (inputs[k]) inputs[k].value = defaults[k];
    });
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    syncChips();
    render();
  }

  els['calc-presets'].addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-preset]') : null;
    if (btn) applyPreset(btn.getAttribute('data-preset'));
  });
  els['calc-copy'].addEventListener('click', copyText);
  els['calc-reset'].addEventListener('click', reset);

  chips();
  load();
  syncChips();
  render();
})();
