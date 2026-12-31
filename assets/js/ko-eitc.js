/* Korean earned income tax credit simulator UI binding (조특법 §100조의3·§100조의5 — 2026년 / 2027년 소득분) */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;
  var MAN = 10000; // 만원 → 원

  var HOUSEHOLD_LABEL = { single: '단독가구', singleEarner: '홑벌이 가구', dual: '맞벌이 가구' };

  function compact(n) {
    if (n >= 100000000) return (Math.round(n / 10000000) / 10).toLocaleString('ko-KR') + '억 원';
    return Math.round(n / 10000).toLocaleString('ko-KR') + '만 원';
  }

  function phaseText(p) {
    switch (p.phase) {
      case 'over': return '총소득 ' + compact(p.threshold) + ' 이상 — 대상 아님';
      case 'rising': return '점증 구간 (' + compact(p.riseEnd) + ' 미만)';
      case 'flat': return '평탄 구간 (' + compact(p.riseEnd) + '~' + compact(p.flatEnd) + ') — 최대 지급액';
      case 'declining': return '점감 구간 (' + compact(p.flatEnd) + '~' + compact(p.threshold) + ')';
      default: return '총소득 0원 — 대상 아님';
    }
  }

  function formulaText(p) {
    switch (p.phase) {
      case 'rising': return '최대 ' + F.krw(p.max) + ' × 총소득 ÷ ' + F.krw(p.riseEnd);
      case 'flat': return '최대 ' + F.krw(p.max) + ' (평탄 구간)';
      case 'declining': return '최대 ' + F.krw(p.max) + ' − (총소득 − ' + F.krw(p.flatEnd) + ') × ' + F.krw(p.max) + ' ÷ ' + F.krw(p.threshold - p.flatEnd);
      case 'over': return '총소득 ' + F.krw(p.threshold) + ' 미만이어야 함';
      default: return '총소득이 있어야 함';
    }
  }

  function reductionText(rate, amount) {
    if (rate >= 1) return '감액 없음 (100%)';
    if (rate >= 0.5) return '50% 감액 (−' + F.krw(amount) + ')';
    return '지급 제외';
  }

  function render(form) {
    var income = Math.max(0, U.readNumber('eitc-income', 0)) * MAN;
    var assets = Math.max(0, U.readNumber('eitc-assets', 0)) * MAN;
    var household = U.radioValue(form, 'household', 'single');
    var year = parseInt(U.radioValue(form, 'year', '2027'), 10) === 2026 ? 2026 : 2027;

    var r = C.eitcKR({ totalIncome: income, household: household, assets: assets, year: year });
    var yearLabel = year === 2027 ? '2027년 소득분' : '2026년 소득분';
    var hhLabel = HOUSEHOLD_LABEL[r.household] || HOUSEHOLD_LABEL.single;

    U.setText('eitc-payout-label', '예상 근로장려금 (' + yearLabel + ')');
    U.setText('eitc-payout', F.krw(r.payout));
    U.setText('eitc-payout-sub', r.payout > 0
      ? (phaseText(r) + (r.reductionRate < 1 ? ' · 재산 감액 반영' : ' · 재산 감액 없음'))
      : phaseText(r));

    U.setText('eitc-household', hhLabel);
    U.setText('eitc-threshold', compact(r.threshold) + ' 미만');
    U.setText('eitc-max', F.krw(r.max));
    U.setText('eitc-raw', F.krw(r.raw));
    U.setText('eitc-reduction', reductionText(r.reductionRate, r.reductionAmount));

    // 2026년 vs 2027년 비교표
    var cmp = [
      [{ text: '가구 유형', className: 'rowhead' }, hhLabel, hhLabel],
      [{ text: '총소득 기준', className: 'rowhead' }, compact(r.y2026.threshold) + ' 미만', compact(r.y2027.threshold) + ' 미만'],
      [{ text: '최대 지급액', className: 'rowhead' }, F.krw(r.y2026.max), F.krw(r.y2027.max)],
      [{ text: '감액 전 산정액', className: 'rowhead' }, F.krw(r.y2026.raw), F.krw(r.y2027.raw)],
      [{ text: '재산 감액 후 지급액', className: 'rowhead' }, F.krw(r.y2026.payout), F.krw(r.y2027.payout)]
    ];
    U.htmlTable($('eitc-compare-tbody'), cmp);

    // 계산 과정
    var rows = [];
    function row(label, formula, amount) {
      rows.push([{ text: label, className: 'rowhead' }, formula, amount]);
    }
    row('① 연간 총소득', hhLabel + ' 입력값(총급여액 등)', F.krw(r.income));
    row('② 소득 기준', compact(r.threshold) + ' 미만', r.income > 0 && r.income < r.threshold ? '대상' : '대상 아님');
    row('③ 감액 전 산정액', formulaText(r), F.krw(r.raw));
    row('④ 재산 감액', reductionText(r.reductionRate, r.reductionAmount), r.reductionAmount > 0 ? '−' + F.krw(r.reductionAmount) : '0원');
    row('⑤ 예상 근로장려금', '③ − ④', F.krw(r.payout));
    U.htmlTable($('eitc-process-tbody'), rows);
    U.setText('eitc-total', F.krw(r.payout));

    // 안내 문구
    var box = $('eitc-notice');
    if (box) {
      var html = '';
      var kind = 'info';
      if (r.reductionRate === 0) {
        html = '<strong>재산 합계액 2억 4천만 원 이상:</strong> 근로장려금 지급 대상에서 제외됩니다. 재산 합계액이 1억 7천만 원 미만이면 100%, 1억 7천만~2억 4천만 원 미만이면 산정액의 50%를 지급합니다.';
        kind = 'warn';
      } else if (income <= 0) {
        html = '연간 총소득(총급여액 등)을 입력하면 예상 근로장려금이 계산됩니다.';
        kind = 'warn';
      } else if (r.phase === 'over') {
        html = '<strong>' + hhLabel + ' 총소득 기준(' + compact(r.threshold) + ' 미만) 초과:</strong> ' + yearLabel + ' 기준으로는 지급 대상이 아닙니다. 같은 소득이라면 ' +
          (year === 2027 ? '2026년 소득분(기준 ' + compact(r.y2026.threshold) + ' 미만) 기준 ' + F.krw(r.y2026.payout) + '입니다.' : '2027년 소득분(기준 ' + compact(r.y2027.threshold) + ' 미만) 기준 ' + F.krw(r.y2027.payout) + '으로 늘어납니다.');
        kind = 'warn';
      } else {
        html = hhLabel + ' ' + phaseText(r) + '입니다. 감액 전 산정액 ' + F.krw(r.raw) + ' → ' +
          (r.reductionRate >= 1 ? '재산 감액 없이 ' : (r.reductionRate === 0.5 ? '재산 50% 감액 후 ' : '')) + '<strong>' + F.krw(r.payout) + '</strong>입니다. 같은 소득·재산이면 2026년 소득분 ' +
          F.krw(r.y2026.payout) + ', 2027년 소득분 ' + F.krw(r.y2027.payout) + '으로 2027년 기준이 ' +
          (r.diff >= 0 ? F.krw(r.diff) + ' 많습니다.' : F.krw(-r.diff) + ' 적습니다.');
        if (r.reductionRate === 0.5) html += ' 재산 1억 7천만~2억 4천만 원 구간이라 산정액의 50%만 지급됩니다.';
        html += ' 실제 지급액은 국세청 홈택스 심사·산정표로 확정됩니다.';
      }
      box.className = 'notice notice--' + kind;
      box.innerHTML = html;
    }

    var note = $('eitc-source-note');
    if (note) {
      note.textContent = '기준일 2026-12-31 · 조세특례제한법 제100조의3·제100조의5(법률 제22152호, 2026.12.22. 공포, 2027.1.1. 시행). 2027년 소득분은 법률 계산식에 따른 근사치이며, 시행령 별표 산정표(총급여액 등 10만 원 구간)가 개정·공포되면 실제 지급액과 수천 원 차이가 날 수 있습니다.';
    }
  }

  U.bindChips(document.getElementById('eitc-form'));
  U.bindForm('eitc-form', render, 30);
})();
