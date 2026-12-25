/* English compound interest calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;
  var COLORS = { contributions: '#64748b', interest: '#0f766e' };

  function render(form) {
    var principal = Math.max(0, U.readNumber('c-principal', 0));
    var monthly = Math.max(0, U.readNumber('c-monthly', 0));
    var rate = Math.max(0, U.readNumber('c-rate', 0));
    var years = Math.max(0, U.readNumber('c-years', 0));
    var freq = parseInt(U.selectValue('c-freq', '12'), 10) || 12;
    var timing = U.radioValue(form, 'timing', 'end');

    var r = C.compoundEN({
      principal: principal, monthlyContribution: monthly, annualRatePct: rate,
      years: years, compoundingPerYear: freq, contributionTiming: timing
    });

    var label = $('c-final-label');
    if (label) label.textContent = 'Final balance after ' + r.years + ' year' + (r.years === 1 ? '' : 's');
    U.setText('c-final', F.usd(r.finalBalance));
    U.setText('c-final-sub', 'After ' + F.usd(r.totalContributions) + ' contributed over ' + r.years + ' years · effective annual yield ' + F.pct(r.effectiveAnnualRatePct, 2));
    U.setText('c-contributions', F.usd(r.totalContributions));
    U.setText('c-interest', F.usd(r.totalInterest));
    U.setText('c-ear', F.pct(r.effectiveAnnualRatePct, 2));
    U.setText('c-growth', F.pct(r.growthPct, 1));
    U.setText('c-interest-share', F.pct(r.finalBalance > 0 ? (r.totalInterest / r.finalBalance) * 100 : 0, 1));

    // Yearly table (cap at 40 rows)
    var rows = r.yearlySeries.slice(0, 40).map(function (p) {
      return ['Year ' + p.year, F.usd(p.contributions, 0), F.usd(p.interest, 0), F.usd(p.balance, 0)];
    });
    var tbody = $('c-yearly-tbody');
    if (tbody) {
      if (!rows.length) tbody.innerHTML = '<tr><td colspan="4" class="empty-row">Enter a time horizon to see the year-by-year schedule.</td></tr>';
      else U.htmlTable(tbody, rows);
    }
    var note = $('c-note');
    if (note) {
      note.textContent = r.yearlySeries.length > 40
        ? 'Showing the first 40 years; the chart on the left covers the full ' + r.years + '-year period.'
        : (timing === 'begin'
          ? 'Contributions are deposited at the beginning of each month; interest is credited at the selected compounding frequency.'
          : 'Contributions are deposited at the end of each month; interest is credited at the selected compounding frequency.');
    }

    if (window.CalcChart) {
      CalcChart.stackedBars($('c-chart'), {
        labels: r.yearlySeries.map(function (p) { return 'Yr ' + p.year; }),
        series: [
          { name: 'Contributions', color: COLORS.contributions, values: r.yearlySeries.map(function (p) { return p.contributions; }) },
          { name: 'Interest earned', color: COLORS.interest, values: r.yearlySeries.map(function (p) { return p.interest; }) }
        ],
        yFormat: F.usdCompact,
        height: 280
      });
    }
  }

  U.bindChips(document.getElementById('compound-form'));
  U.bindForm('compound-form', render, 30);
})();
