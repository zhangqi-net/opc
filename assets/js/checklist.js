/* OPC 基建指引 · 上线合规与安全检查清单
 * 纯前端、零依赖；进度保存 localStorage，可导出 / 导入 JSON。
 */
(function () {
  'use strict';

  var wrap = document.getElementById('ck');
  if (!wrap) return;

  var STORE_KEY = 'opc-checklist-v1';
  var boxes = Array.prototype.slice.call(wrap.querySelectorAll('.ck-item input[type="checkbox"]'));
  if (!boxes.length) return;

  var groups = Array.prototype.slice.call(wrap.querySelectorAll('.ck-group'));
  var elPct = document.getElementById('ck-pct');
  var elBar = document.getElementById('ck-bar');
  var elDone = document.getElementById('ck-done');
  var elReqLeft = document.getElementById('ck-req-left');
  var elTotal = document.getElementById('ck-total');
  var elGroupDone = document.getElementById('ck-group-done');
  var elMsg = document.getElementById('ck-msg');
  var fileInput = document.getElementById('ck-import');

  var msgTimer = null;

  function msg(text, ok) {
    if (!elMsg) return;
    elMsg.textContent = text;
    elMsg.style.color = ok ? 'var(--accent)' : 'var(--accent-2)';
    clearTimeout(msgTimer);
    msgTimer = setTimeout(function () { elMsg.textContent = ''; }, 3200);
  }

  function state() {
    var o = {};
    boxes.forEach(function (b) { if (b.checked) o[b.getAttribute('data-id')] = 1; });
    return o;
  }

  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, savedAt: new Date().toISOString(), items: state() }));
    } catch (e) { /* ignore */ }
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      var items = data && data.items ? data.items : (data && data.checked ? data.checked : null);
      if (!items) return;
      boxes.forEach(function (b) {
        b.checked = !!items[b.getAttribute('data-id')];
      });
    } catch (e) { /* ignore */ }
  }

  function refresh() {
    var done = 0, reqLeft = 0;
    boxes.forEach(function (b) {
      if (b.checked) done++;
      if (b.getAttribute('data-req') === '1' && !b.checked) reqLeft++;
    });
    var total = boxes.length;
    var pct = total ? Math.round((done / total) * 100) : 0;

    if (elDone) elDone.textContent = String(done);
    if (elReqLeft) elReqLeft.textContent = String(reqLeft);
    if (elTotal) elTotal.textContent = String(total);
    if (elPct) elPct.innerHTML = pct + '%<small>完成度</small>';
    if (elBar) elBar.style.width = pct + '%';

    var fullGroups = 0;
    groups.forEach(function (g) {
      var bs = Array.prototype.slice.call(g.querySelectorAll('.ck-item input[type="checkbox"]'));
      var d = bs.filter(function (b) { return b.checked; }).length;
      var tag = g.querySelector('[data-gc]');
      if (tag) tag.textContent = d + ' / ' + bs.length + (bs.length && d === bs.length ? ' ✓' : '');
      if (bs.length && d === bs.length) fullGroups++;
    });
    if (elGroupDone) elGroupDone.textContent = fullGroups + '/' + groups.length;
  }

  wrap.addEventListener('change', function (e) {
    if (e.target && e.target.matches && e.target.matches('.ck-item input[type="checkbox"]')) {
      save();
      refresh();
    }
  });

  els('ck-export').addEventListener('click', exportJson);
  els('ck-import-btn').addEventListener('click', function () {
    if (fileInput) { fileInput.value = ''; fileInput.click(); }
  });
  if (fileInput) {
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result));
          var items = data && data.items ? data.items : (data && data.checked ? data.checked : data);
          if (!items || typeof items !== 'object') throw new Error('bad');
          var known = 0, hit = 0, applied = 0;
          boxes.forEach(function (b) {
            var id = b.getAttribute('data-id');
            known++;
            if (Object.prototype.hasOwnProperty.call(items, id)) {
              hit++;
              if (items[id]) applied++;
              b.checked = !!items[id];
            }
          });
          if (!hit) throw new Error('bad');
          save();
          refresh();
          msg('已导入：恢复 ' + applied + ' 项完成记录（共 ' + known + ' 项）', true);
        } catch (err) {
          msg('导入失败：不是有效的清单 JSON 文件', false);
        }
      };
      reader.readAsText(f);
    });
  }
  els('ck-print').addEventListener('click', function () { window.print(); });
  els('ck-clear').addEventListener('click', function () {
    if (!window.confirm('确定清空全部 ' + boxes.length + ' 项的勾选进度吗？此操作不可撤销。')) return;
    boxes.forEach(function (b) { b.checked = false; });
    save();
    refresh();
    msg('已清空勾选进度', true);
  });

  function els(id) { return document.getElementById(id) || { addEventListener: function () {}, click: function () {}, style: {} }; }

  function exportJson() {
    var data = {
      tool: 'opc-checklist',
      version: 1,
      exportedAt: new Date().toISOString(),
      total: boxes.length,
      done: boxes.filter(function (b) { return b.checked; }).length,
      items: state()
    };
    var str = JSON.stringify(data, null, 2);
    var blob = new Blob([str], { type: 'application/json;charset=utf-8' });
    var a = document.createElement('a');
    var d = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : '' + n; };
    a.download = 'opc-checklist-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '.json';
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      document.body.removeChild(a);
    }, 1200);
    msg('已导出进度文件', true);
  }

  // 支持从 URL hash 快速定位到某一项：如 #ck-e4 会展开/滚动到对应项
  load();
  refresh();
  if (location.hash) {
    var target = wrap.querySelector('input[data-id="' + location.hash.replace(/^#ck-?/, '') + '"]');
    if (target) {
      var row = target.closest ? target.closest('.ck-item') : null;
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'center' });
    }
  }
})();
