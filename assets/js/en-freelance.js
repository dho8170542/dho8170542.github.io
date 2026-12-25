/* English freelance rate & margin calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;
  var COLORS = { takeHome: '#0f766e', tax: '#7c3aed', expenses: '#d97706', profit: '#2563eb' };

  function render(form) {
    var target = Math.max(0, U.readNumber('f-target', 0));
    var expenses = Math.max(0, U.readNumber('f-expenses', 0));
    var tax = U.readNumber('f-tax', 30);
    var margin = U.readNumber('f-margin', 15);
    var hours = U.readNumber('f-hours', 25);
    var weeks = U.readNumber('f-weeks', 48);
    var dayHours = U.readNumber('f-day', 8);
    var projectHours = U.readNumber('f-project', 40);

    var r = C.freelanceEN({
      targetNetIncome: target, annualExpenses: expenses, taxBufferPct: tax, profitMarginPct: margin,
      billableHoursPerWeek: hours, workWeeksPerYear: weeks, hoursPerDay: dayHours, projectHours: projectHours
    });

    var box = $('f-notice');
    if (!r.valid) {
      U.setText('f-hourly', '—');
      U.setText('f-hourly-sub', 'Choose a lower tax + margin combination');
      ['f-dayrate', 'f-weekrate', 'f-monthrate', 'f-projectrate', 'f-revenue', 'f-billable'].forEach(function (id) { U.setText(id, '—'); });
      if (box) { box.hidden = false; box.className = 'notice notice--warn'; box.textContent = 'Tax buffer + profit margin must stay below 100% of revenue. Lower one of them and try again.'; }
      var tb0 = $('f-tbody'); if (tb0) tb0.innerHTML = '';
      return;
    }
    if (box) { box.hidden = true; box.textContent = ''; }

    U.setText('f-hourly', F.usd(r.hourlyRate));
    U.setText('f-hourly-sub', 'Recommended hourly rate · ' + F.num(r.billableHours) + ' billable hours a year (' + r.billableHoursPerWeek + ' h/week × ' + r.workWeeksPerYear + ' weeks)');
    U.setText('f-dayrate', F.usd(r.dayRate));
    U.setText('f-dayrate-sub', r.hoursPerDay + '-hour billing day');
    U.setText('f-weekrate', F.usd(r.weekRate));
    U.setText('f-monthrate', F.usd(r.monthRate));
    U.setText('f-projectrate', F.usd(r.projectRate));
    U.setText('f-project-sub', r.projectHours + '-hour project');
    U.setText('f-revenue', F.usd(r.revenueNeeded));
    U.setText('f-billable', F.num(r.billableHours) + ' h');

    U.htmlTable($('f-tbody'), [
      [{ text: 'Revenue you must invoice', className: 'rowhead' }, F.usd(r.revenueNeeded), '100%'],
      ['− Tax buffer (' + F.pct(r.taxPct, 0) + ')', F.usd(r.taxes), F.pct(r.taxPct, 1)],
      ['− Business expenses', F.usd(r.annualExpenses), F.pct(r.revenueNeeded > 0 ? (r.annualExpenses / r.revenueNeeded) * 100 : 0, 1)],
      ['− Profit margin (' + F.pct(r.marginPct, 0) + ')', F.usd(r.profit), F.pct(r.marginPct, 1)],
      [{ text: '= Take-home pay (your target)', className: 'rowhead' }, F.usd(r.netIncome), F.pct(r.revenueNeeded > 0 ? (r.netIncome / r.revenueNeeded) * 100 : 0, 1)]
    ]);

    var note = $('f-note');
    if (note) note.textContent = 'Break-even rate before profit margin: ' + F.usd(r.billableHours > 0 ? (r.netIncome + r.annualExpenses) / ((1 - r.taxPct / 100) * r.billableHours) : 0) + ' per billable hour. Your rate is set so that revenue − tax buffer − expenses − profit margin = your target take-home pay.';

    if (window.CalcChart) {
      CalcChart.stackedBars($('f-chart'), {
        labels: ['Monthly revenue mix (per $100)'],
        series: [
          { name: 'Take-home', color: COLORS.takeHome, values: [r.revenueNeeded > 0 ? (r.netIncome / r.revenueNeeded) * 100 : 0] },
          { name: 'Tax buffer', color: COLORS.tax, values: [r.revenueNeeded > 0 ? (r.taxes / r.revenueNeeded) * 100 : 0] },
          { name: 'Expenses', color: COLORS.expenses, values: [r.revenueNeeded > 0 ? (r.annualExpenses / r.revenueNeeded) * 100 : 0] },
          { name: 'Profit margin', color: COLORS.profit, values: [r.revenueNeeded > 0 ? (r.profit / r.revenueNeeded) * 100 : 0] }
        ],
        yFormat: function (v) { return Math.round(v) + '%'; },
        height: 220
      });
    }
  }

  U.bindChips(document.getElementById('freelance-form'));
  U.bindForm('freelance-form', render, 30);
})();
