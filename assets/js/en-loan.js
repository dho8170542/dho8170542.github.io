/* English loan / mortgage payment calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;
  var COLORS = { principal: '#2563eb', interest: '#d97706' };

  function render(form) {
    var principal = Math.max(0, U.readNumber('el-principal', 0));
    var rate = Math.max(0, U.readNumber('el-rate', 0));
    var years = Math.max(0, U.readNumber('el-years', 0));
    var extra = Math.max(0, U.readNumber('el-extra', 0));

    var r = C.loanEN({ principal: principal, annualRatePct: rate, termYears: years, extraMonthly: extra });

    U.setText('el-payment', F.usd(r.monthlyWithExtra));
    U.setText('el-payment-sub', extra > 0
      ? 'Scheduled payment ' + F.usd(r.monthlyPayment) + ' + ' + F.usd(extra) + ' extra each month'
      : (r.months > 0 ? 'Principal & interest, ' + r.months + ' monthly payments' : 'Enter a loan amount and term'));
    U.setText('el-total-interest', F.usd(r.totalInterest));
    U.setText('el-total-paid', F.usd(r.totalPaid));
    U.setText('el-payoff', F.duration(r.payoffMonths));
    U.setText('el-interest-saved', extra > 0 ? F.usd(r.interestSaved) : F.usd(0));
    U.setText('el-payoff-sub', extra > 0
      ? 'Paid off ' + F.duration(r.monthsSaved) + ' early'
      : (r.months > 0 ? r.months + ' months' : '—'));
    U.setText('el-saved-note', extra > 0
      ? 'Adding ' + F.usd(extra) + ' a month saves ' + F.usd(r.interestSaved) + ' in interest and clears the loan ' + F.duration(r.monthsSaved) + ' earlier.'
      : 'Add an extra monthly payment to see how much interest and time you would save.');

    // Yearly amortization table
    var rows = r.yearlySummary.map(function (y) {
      return ['Year ' + y.year, F.usd(y.payments, 0), F.usd(y.principal, 0), F.usd(y.interest, 0), F.usd(y.endingBalance, 0)];
    });
    var tbody = $('el-yearly-tbody');
    if (tbody) {
      if (!rows.length) tbody.innerHTML = '<tr><td colspan="5" class="empty-row">Enter a loan amount and term to see the amortization schedule.</td></tr>';
      else U.htmlTable(tbody, rows);
    }
    var note = $('el-note');
    if (note) note.textContent = 'Amortization assumes a fixed rate, monthly payments and interest charged monthly on the remaining balance. It does not include property tax, insurance, HOA fees or PMI.';

    if (window.CalcChart && r.schedule.length > 0) {
      CalcChart.stackedBars($('el-chart'), {
        labels: r.yearlySummary.map(function (y) { return 'Yr ' + y.year; }),
        series: [
          { name: 'Principal', color: COLORS.principal, values: r.yearlySummary.map(function (y) { return y.principal; }) },
          { name: 'Interest', color: COLORS.interest, values: r.yearlySummary.map(function (y) { return y.interest; }) }
        ],
        yFormat: F.usdCompact,
        height: 280
      });
    }
  }

  U.bindChips(document.getElementById('eloan-form'));
  U.bindForm('eloan-form', render, 30);
})();
