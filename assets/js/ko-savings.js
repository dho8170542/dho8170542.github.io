/* Korean savings / compound deposit calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;

  var TAX_LABELS = { general: '일반과세 (15.4%)', preferred: '세금우대 (9.5%)', exempt: '비과세 (0%)' };
  var COLORS = { principal: '#64748b', interest: '#0f766e' };

  function render(form) {
    var lump = Math.max(0, U.readNumber('savings-lump', 0));
    var monthly = Math.max(0, U.readNumber('savings-monthly', 0));
    var rate = Math.max(0, U.readNumber('savings-rate', 0));
    var years = Math.max(0, U.readNumber('savings-years', 0));
    var method = U.radioValue(form, 'method', 'compound');
    var taxType = U.selectValue('savings-tax', 'general');

    var args = { lumpSum: lump, monthly: monthly, annualRatePct: rate, years: years, method: method, taxType: taxType };
    var r = C.savingsKR(args);

    U.setText('savings-final', F.krw(r.finalAfterTax));
    U.setText('savings-final-sub', '세전 ' + F.krw(r.balanceBeforeTax) + ' − 세금 ' + F.krw(r.tax) + ' · ' + r.months + '개월 기준');
    U.setText('savings-principal', F.krw(r.principal));
    U.setText('savings-interest', F.krw(r.interestBeforeTax));
    U.setText('savings-tax-amount', F.krw(r.tax));
    U.setText('savings-after-tax-interest', F.krw(r.interestAfterTax));
    U.setText('savings-total-interest-label', method === 'simple' ? '단리 이자' : '월 복리 이자');
    U.setText('savings-tax-rate-label', F.pct(r.taxRate * 100, 1));

    // Tax comparison table (same result, three tax treatments)
    var rows = ['exempt', 'preferred', 'general'].map(function (tt) {
      var c = C.savingsKR({ lumpSum: lump, monthly: monthly, annualRatePct: rate, years: years, method: method, taxType: tt });
      return {
        className: tt === taxType ? 'is-active' : '',
        cells: [
          { text: TAX_LABELS[tt], className: 'rowhead' },
          tt === 'exempt' ? '—' : F.krw(c.tax),
          F.krw(c.interestAfterTax),
          F.krw(c.finalAfterTax)
        ]
      };
    });
    U.htmlTable($('savings-compare-tbody'), rows);
    U.setText('savings-compare-note', '위 계산은 입력하신 ' + (method === 'simple' ? '단리(적금식)' : '월 복리') + ' 방식 · 연 ' + F.pct(rate, 2) + ' · ' + r.months + '개월 기준입니다.');

    var note = $('savings-note');
    if (note) {
      var msgs = [];
      if (monthly <= 0 && lump <= 0) msgs.push('납입액을 입력하면 만기 수령액이 표시됩니다.');
      if (method === 'simple') msgs.push('단리(정기적금식)는 매월 초에 납입한다고 가정해, 첫 회차는 ' + r.months + '개월, 마지막 회차는 1개월분 이자가 붙습니다.');
      else msgs.push('월 복리는 매월 말 납입·매월 이자 재투자를 가정합니다. 은행 정기적금 실제 이자는 단리로 계산되는 경우가 많아, 같은 조건이면 "단리 적금식"을 함께 비교해 보세요.');
      if (taxType === 'general') msgs.push('일반과세 15.4% = 이자소득세 14% + 지방소득세 1.4%. 금융소득이 연 2,000만 원을 넘으면 종합과세 대상이 됩니다.');
      if (taxType === 'preferred') msgs.push('세금우대 9.5%는 세금우대종합저축 등 일부 상품에만 적용됩니다. 가입 가능 상품인지 먼저 확인하세요.');
      note.innerHTML = msgs.map(function (m) { return '<p>' + m + '</p>'; }).join('');
    }

    if (window.CalcChart) {
      var labels = r.yearlySeries.map(function (p) { return p.year + '년차'; });
      CalcChart.stackedBars($('savings-chart'), {
        labels: labels,
        series: [
          { name: '납입 원금', color: COLORS.principal, values: r.yearlySeries.map(function (p) { return p.contributions; }) },
          { name: '세전 이자', color: COLORS.interest, values: r.yearlySeries.map(function (p) { return p.interest; }) }
        ],
        yFormat: F.krwCompact,
        height: 280
      });
    }
  }

  U.bindChips(document.getElementById('savings-form'));
  U.bindForm('savings-form', render, 30);
})();
