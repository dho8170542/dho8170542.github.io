/* Korean loan repayment calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;

  var LABELS = { equalPayment: '원리금균등', equalPrincipal: '원금균등', bullet: '만기일시' };
  var COLORS = { equalPayment: '#0f766e', equalPrincipal: '#2563eb', bullet: '#d97706' };

  function yearlySummary(schedule) {
    var out = [];
    for (var y = 0; y < Math.ceil(schedule.length / 12); y++) {
      var rows = schedule.slice(y * 12, y * 12 + 12);
      var pay = 0, pr = 0, inr = 0;
      for (var k = 0; k < rows.length; k++) { pay += rows[k].payment; pr += rows[k].principal; inr += rows[k].interest; }
      out.push({ year: y + 1, payments: pay, principal: pr, interest: inr, endingBalance: rows[rows.length - 1].balance });
    }
    return out;
  }

  function render(form) {
    var principal = Math.max(0, U.readNumber('loan-principal', 0));
    var rate = Math.max(0, U.readNumber('loan-rate', 0));
    var term = Math.max(0, U.readNumber('loan-term', 0));
    var unit = U.selectValue('loan-term-unit', 'months');
    var months = Math.round(unit === 'years' ? term * 12 : term);
    var method = U.radioValue(form, 'method', 'equalPayment');

    var r = C.loanKR({ principal: principal, annualRatePct: rate, months: months, method: method });

    var heroLabel, heroValue, heroSub;
    if (method === 'equalPayment') {
      heroLabel = '월 납입금 (원리금균등)';
      heroValue = F.krw(r.monthlyFirst);
      heroSub = r.months > 0 ? '총 ' + r.months + '개월 · 매달 같은 금액' : '대출 기간을 입력해 주세요';
    } else if (method === 'equalPrincipal') {
      heroLabel = '첫 달 납입금 (원금균등)';
      heroValue = F.krw(r.monthlyFirst);
      heroSub = r.months > 0 ? '매달 줄어들어 마지막 달은 ' + F.krw(r.monthlyLast) : '대출 기간을 입력해 주세요';
    } else {
      heroLabel = '매달 이자 (만기일시)';
      heroValue = F.krw(r.monthlyFirst);
      heroSub = r.months > 0 ? '만기(' + r.months + '개월째)에 원금 ' + F.krw(r.principal) + '을 함께 갚습니다' : '대출 기간을 입력해 주세요';
    }
    U.setText('loan-payment-label', heroLabel);
    U.setText('loan-payment', heroValue);
    U.setText('loan-payment-sub', heroSub);

    U.setText('loan-total-interest', F.krw(r.totalInterest));
    U.setText('loan-total-paid', F.krw(r.totalPaid));
    U.setText('loan-monthly-avg', F.krw(r.monthlyAvg));
    var share = r.totalPaid > 0 ? (r.totalInterest / r.totalPaid) * 100 : 0;
    U.setText('loan-interest-share', F.pct(share, 1));

    // Comparison table
    var order = ['equalPayment', 'equalPrincipal', 'bullet'];
    var rows = order.map(function (m) {
      var c = r.comparison[m];
      var monthlyTxt;
      if (r.months === 0) monthlyTxt = '—';
      else if (m === 'equalPayment') monthlyTxt = F.krw(c.monthlyFirst);
      else if (m === 'equalPrincipal') monthlyTxt = F.krw(c.monthlyFirst) + ' → ' + F.krw(c.monthlyLast);
      else monthlyTxt = '이자 ' + F.krw(c.monthlyFirst) + ' / 만기 ' + F.krw(c.monthlyLast);
      return {
        className: m === method ? 'is-active' : '',
        cells: [
          { text: LABELS[m], className: 'rowhead' },
          monthlyTxt,
          F.krw(c.totalInterest),
          F.krw(c.totalPaid)
        ]
      };
    });
    U.htmlTable($('loan-compare-tbody'), rows);

    // Yearly schedule of the active method
    var ys = yearlySummary(r.schedule);
    var tbody = $('loan-yearly-tbody');
    if (tbody) {
      if (!ys.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-row">기간과 원금을 입력하면 연차별 상환 내역이 표시됩니다.</td></tr>';
      } else {
        U.htmlTable(tbody, ys.map(function (y) {
          return [y.year + '년차', F.krw(y.payments), F.krw(y.principal), F.krw(y.interest), F.krw(y.endingBalance)];
        }));
      }
    }
    var note = $('loan-note');
    if (note) {
      note.textContent = r.months > 0
        ? LABELS[method] + ' 방식 기준, 금리는 매월 복리(원금 잔액 × 연이율 ÷ 12)로 단순 계산한 예시입니다. 실제 금융기관 상환액은 원리금 균등·원금 균등 외 중도상환·거치기간·우대금리에 따라 달라질 수 있습니다.'
        : '';
    }

    // Chart: remaining balance by method
    if (window.CalcChart && r.months > 0) {
      var step = Math.max(1, Math.ceil(r.months / 48));
      var idx = [];
      for (var m = 0; m <= r.months; m += step) idx.push(m);
      if (idx[idx.length - 1] !== r.months) idx.push(r.months);
      var labels = idx.map(function (m) { return m === 0 ? '0' : String(m) + '개월'; });
      function balSeries(name) {
        var sc = r.schedules[name];
        return idx.map(function (m) { return m === 0 ? principal : sc[m - 1].balance; });
      }
      CalcChart.line($('loan-chart'), {
        labels: labels,
        series: [
          { name: '원리금균등', color: COLORS.equalPayment, values: balSeries('equalPayment') },
          { name: '원금균등', color: COLORS.equalPrincipal, values: balSeries('equalPrincipal') },
          { name: '만기일시', color: COLORS.bullet, values: balSeries('bullet') }
        ],
        yFormat: F.krwCompact,
        area: true,
        height: 280
      });
    }
  }

  U.bindChips(document.getElementById('loan-form'));
  U.bindForm('loan-form', render, 30);
})();
