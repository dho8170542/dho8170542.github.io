/*!
 * CalcHub site.js — theme toggle, mobile nav, formatting + form helpers (CalcUI).
 */
(function (root, doc) {
  'use strict';

  /* ---------- Theme ---------- */
  var THEME_KEY = 'calchub-theme';

  function currentTheme() {
    return doc.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function setTheme(theme, persist) {
    doc.documentElement.setAttribute('data-theme', theme);
    var btns = doc.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      btns[i].setAttribute('aria-label', theme === 'dark' ? (btns[i].getAttribute('data-label-light') || 'Switch to light mode') : (btns[i].getAttribute('data-label-dark') || 'Switch to dark mode'));
    }
    if (persist) { try { localStorage.setItem(THEME_KEY, theme); } catch (e) {} }
  }

  function ready(fn) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  ready(function () {
    setTheme(currentTheme(), false);
    var toggles = doc.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < toggles.length; i++) {
      toggles[i].addEventListener('click', function () {
        setTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
      });
    }
    var navToggle = doc.getElementById('nav-toggle');
    var siteHeader = doc.querySelector('.site-header');
    if (navToggle && siteHeader) {
      navToggle.addEventListener('click', function () {
        var open = siteHeader.classList.toggle('nav-open');
        navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
    // Close mobile nav when a link is clicked
    var links = doc.querySelectorAll('.site-nav a');
    for (var j = 0; j < links.length; j++) {
      links[j].addEventListener('click', function () {
        if (siteHeader) siteHeader.classList.remove('nav-open');
        if (navToggle) navToggle.setAttribute('aria-expanded', 'false');
      });
    }
  });

  /* ---------- Formatting + form helpers ---------- */
  function $(id) { return doc.getElementById(id); }

  function readNumber(id, fallback) {
    var el = typeof id === 'string' ? $(id) : id;
    if (!el) return fallback || 0;
    var raw = String(el.value == null ? '' : el.value).replace(/,/g, '').trim();
    if (raw === '') return fallback === undefined ? 0 : fallback;
    var n = parseFloat(raw);
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function setText(id, text) {
    var el = typeof id === 'string' ? $(id) : id;
    if (el) el.textContent = text;
  }

  function radioValue(form, name, fallback) {
    if (!form) return fallback;
    var checked = form.querySelector('input[name="' + name + '"]:checked');
    return checked ? checked.value : fallback;
  }

  function selectValue(id, fallback) {
    var el = $(id);
    return el && el.value ? el.value : fallback;
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  var fmt = {
    /* 1,234,567원 */
    krw: function (n) {
      if (!isFinite(n)) n = 0;
      return Math.round(n).toLocaleString('ko-KR') + '원';
    },
    /* 1,234,567 (no unit) */
    num: function (n, digits) {
      if (!isFinite(n)) n = 0;
      var d = digits || 0;
      return n.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
    },
    /* compact Korean: 2,236,300 → 223.6만 원 */
    krwCompact: function (n) {
      var abs = Math.abs(n);
      if (abs >= 100000000) return (n / 100000000).toFixed(abs >= 1000000000 ? 0 : 1).replace(/\.0$/, '') + '억 원';
      if (abs >= 10000) return (n / 10000).toFixed(abs >= 1000000 ? 0 : 1).replace(/\.0$/, '') + '만 원';
      return Math.round(n).toLocaleString('ko-KR') + '원';
    },
    /* 12.3% */
    pct: function (n, digits) {
      if (!isFinite(n)) n = 0;
      var d = digits === undefined ? 1 : digits;
      return n.toFixed(d) + '%';
    },
    /* $1,234.56 */
    usd: function (n, digits) {
      if (!isFinite(n)) n = 0;
      var d = digits === undefined ? 2 : digits;
      return '$' + n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    },
    /* $1.2K / $1.2M compact for chart axes */
    usdCompact: function (n) {
      var abs = Math.abs(n);
      if (abs >= 1e9) return '$' + (n / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
      if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
      if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
      return '$' + Math.round(n);
    },
    /* 12 yr 5 mo from months */
    duration: function (months) {
      var m = Math.max(0, Math.round(months));
      var y = Math.floor(m / 12), r = m % 12;
      if (y === 0) return r + ' mo';
      if (r === 0) return y + ' yr';
      return y + ' yr ' + r + ' mo';
    }
  };

  /* Attach an auto-recalculating handler to a form. Returns a manual `run` function. */
  function bindForm(formId, handler, debounceMs) {
    var form = typeof formId === 'string' ? $(formId) : formId;
    if (!form) return function () {};
    var timer = null;
    function run() {
      try { handler(form); } catch (e) { if (root.console && console.error) console.error(e); }
    }
    function schedule() {
      if (debounceMs) { clearTimeout(timer); timer = setTimeout(run, debounceMs); } else { run(); }
    }
    form.addEventListener('input', schedule);
    form.addEventListener('change', schedule);
    form.addEventListener('submit', function (ev) { ev.preventDefault(); run(); });
    ready(run);
    // Make sure late-loaded fonts/layout do not leave stale numbers
    root.addEventListener('load', run);
    return run;
  }

  /* Wire up preset chips: data-field="inputId" data-value="123"
     or data-set-<inputId>="value" style attributes on buttons. */
  function bindChips(container, onPick) {
    var scope = typeof container === 'string' ? $(container) : container || doc;
    if (!scope) return;
    scope.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-set]') : null;
      if (!btn) return;
      ev.preventDefault();
      var pair = btn.getAttribute('data-set').split(':');
      var target = $(pair[0]);
      if (!target) return;
      if (target.type === 'radio' || target.type === 'checkbox') target.checked = true;
      else target.value = pair.slice(1).join(':');
      target.dispatchEvent(new Event('input', { bubbles: true }));
      if (onPick) onPick(pair[0], pair.slice(1).join(':'));
    });
  }

  function htmlTable(tbody, rows) {
    if (!tbody) return;
    tbody.innerHTML = '';
    rows.forEach(function (cells, idx) {
      var tr = doc.createElement('tr');
      if (cells && cells.className) tr.className = cells.className;
      (cells.cells || cells).forEach(function (cell) {
        var td = doc.createElement(idx === 0 && cells.header ? 'th' : 'td');
        if (idx === 0 && cells.header) td.setAttribute('scope', 'row');
        if (typeof cell === 'object' && cell !== null) {
          td.textContent = cell.text == null ? '' : cell.text;
          if (cell.className) td.className = cell.className;
        } else {
          td.textContent = cell == null ? '' : String(cell);
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  root.CalcUI = {
    $: $,
    fmt: fmt,
    readNumber: readNumber,
    setText: setText,
    radioValue: radioValue,
    selectValue: selectValue,
    bindForm: bindForm,
    bindChips: bindChips,
    htmlTable: htmlTable,
    pad: pad
  };
})(window, document);
