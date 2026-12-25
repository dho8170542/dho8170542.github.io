/*!
 * CalcHub chart — dependency-free SVG charts (stacked bars, lines).
 * Usage: CalcChart.stackedBars(el, { labels, series:[{name,color,values}], yFormat })
 */
(function (root) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';

  function svgEl(name, attrs, text) {
    var el = document.createElementNS(NS, name);
    if (attrs) for (var k in attrs) if (attrs.hasOwnProperty(k)) el.setAttribute(k, attrs[k]);
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function niceMax(v) {
    if (!(v > 0)) return 1;
    var exp = Math.floor(Math.log(v) / Math.LN10);
    var base = Math.pow(10, exp);
    var f = v / base;
    var nice = f <= 1 ? 1 : f <= 1.2 ? 1.2 : f <= 1.5 ? 1.5 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 3 ? 3 : f <= 4 ? 4 : f <= 5 ? 5 : f <= 6 ? 6 : f <= 8 ? 8 : 10;
    return nice * base;
  }

  function defaultFormat(v) {
    if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (Math.abs(v) >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.round(v));
  }

  function legend(container, series) {
    var wrap = document.createElement('div');
    wrap.className = 'chart-legend';
    series.forEach(function (s) {
      var item = document.createElement('span');
      item.className = 'chart-legend__item';
      var dot = document.createElement('i');
      dot.style.background = s.color;
      item.appendChild(dot);
      item.appendChild(document.createTextNode(s.name));
      wrap.appendChild(item);
    });
    container.appendChild(wrap);
  }

  function baseSvg(height) {
    return svgEl('svg', {
      viewBox: '0 0 680 ' + height,
      role: 'img',
      'aria-hidden': 'false',
      class: 'chart-svg',
      preserveAspectRatio: 'xMidYMid meet'
    });
  }

  function axes(svg, opts, max, left, right, top, bottom, W, H, labels) {
    var plotW = W - left - right;
    var plotH = H - top - bottom;
    var ticks = 4;
    for (var t = 0; t <= ticks; t++) {
      var val = max * t / ticks;
      var y = top + plotH - (plotH * t / ticks);
      svg.appendChild(svgEl('line', { x1: left, x2: W - right, y1: y, y2: y, class: t === 0 ? 'chart-axis' : 'chart-grid' }));
      svg.appendChild(svgEl('text', { x: left - 8, y: y + 4, 'text-anchor': 'end', class: 'chart-label' }, opts.yFormat(val)));
    }
    var n = labels.length;
    var every = Math.max(1, Math.ceil(n / (plotW < 420 ? 6 : 12)));
    for (var i = 0; i < n; i++) {
      if (i % every !== 0 && i !== n - 1) continue;
      var cx = left + plotW * (i + 0.5) / n;
      svg.appendChild(svgEl('text', { x: cx, y: H - bottom + 18, 'text-anchor': 'middle', class: 'chart-label' }, labels[i]));
    }
  }

  function emptyState(container, message) {
    var p = document.createElement('p');
    p.className = 'chart-empty';
    p.textContent = message || '';
    container.appendChild(p);
  }

  /**
   * Stacked vertical bars.
   * opts: { labels, series:[{name,color,values}], yFormat, height, emptyText }
   */
  function stackedBars(container, opts) {
    container.innerHTML = '';
    var labels = opts.labels || [];
    var series = opts.series || [];
    if (!labels.length || !series.length) { emptyState(container, opts.emptyText); return; }
    var yFormat = opts.yFormat || defaultFormat;
    var H = opts.height || 300, W = 680;
    var left = 62, right = 14, top = 14, bottom = 34;
    var totals = labels.map(function (_, i) {
      return series.reduce(function (s, ser) { return s + Math.max(0, ser.values[i] || 0); }, 0);
    });
    var max = niceMax(Math.max.apply(null, totals));
    var plotW = W - left - right, plotH = H - top - bottom;
    var band = plotW / labels.length;

    var svg = baseSvg(H);
    axes(svg, { yFormat: yFormat }, max, left, right, top, bottom, W, H, labels);

    for (var i = 0; i < labels.length; i++) {
      var x = left + band * i + band * 0.16;
      var w = Math.max(1, band * 0.68);
      var acc = 0;
      for (var s = 0; s < series.length; s++) {
        var v = Math.max(0, series[s].values[i] || 0);
        var h = (v / max) * plotH;
        if (h <= 0) continue;
        var y = top + plotH - ((acc + v) / max) * plotH;
        var rect = svgEl('rect', { x: x, y: y, width: w, height: Math.max(0.5, h), rx: Math.min(3, w / 4), fill: series[s].color, class: 'chart-bar' });
        rect.appendChild(svgEl('title', null, labels[i] + ' · ' + series[s].name + ': ' + yFormat(v)));
        svg.appendChild(rect);
        acc += v;
      }
    }
    legend(container, series);
    container.appendChild(svg);
  }

  /**
   * Multi-series line chart (e.g. remaining balance over time).
   * opts: { labels, series:[{name,color,values}], yFormat, height, area:boolean, emptyText }
   */
  function line(container, opts) {
    container.innerHTML = '';
    var labels = opts.labels || [];
    var series = opts.series || [];
    if (labels.length < 2 || !series.length) { emptyState(container, opts.emptyText); return; }
    var yFormat = opts.yFormat || defaultFormat;
    var H = opts.height || 300, W = 680;
    var left = 62, right = 14, top = 14, bottom = 34;
    var maxVal = 0;
    series.forEach(function (ser) { ser.values.forEach(function (v) { if (v > maxVal) maxVal = v; }); });
    var max = niceMax(maxVal);
    var plotW = W - left - right, plotH = H - top - bottom;
    var n = labels.length;

    var svg = baseSvg(H);
    axes(svg, { yFormat: yFormat }, max, left, right, top, bottom, W, H, labels);

    series.forEach(function (ser) {
      var pts = [];
      for (var i = 0; i < n; i++) {
        var x = left + plotW * (n === 1 ? 0.5 : i / (n - 1));
        var y = top + plotH - Math.max(0, ser.values[i] || 0) / max * plotH;
        pts.push(x.toFixed(2) + ',' + y.toFixed(2));
      }
      if (opts.area) {
        var area = 'M' + left + ',' + (top + plotH) + ' L' + pts.join(' L') + ' L' + (left + plotW) + ',' + (top + plotH) + ' Z';
        svg.appendChild(svgEl('path', { d: area, fill: ser.color, 'fill-opacity': 0.10, stroke: 'none' }));
      }
      svg.appendChild(svgEl('path', { d: 'M' + pts.join(' L'), fill: 'none', stroke: ser.color, 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: 'chart-line' }));
    });
    legend(container, series);
    container.appendChild(svg);
  }

  root.CalcChart = { stackedBars: stackedBars, line: line, defaultFormat: defaultFormat };
})(typeof self !== 'undefined' ? self : this);
