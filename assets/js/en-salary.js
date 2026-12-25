/* English salary ↔ hourly calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;

  var PERIOD_LABELS = {
    hourly: 'Per hour', daily: 'Per day', weekly: 'Per week', biweekly: 'Every 2 weeks',
    semimonthly: 'Twice a month', monthly: 'Per month', annual: 'Per year'
  };
  var PERIOD_SUBS = {
    hourly: '× hours per week × weeks per year', daily: '× days per week × weeks per year',
    weekly: '× weeks per year', biweekly: '× 26 (or weeks ÷ 2)', semimonthly: '× 24 pay periods',
    monthly: '× 12 months', annual: 'gross annual pay'
  };

  function money(v, rate) {
    if (!isFinite(v)) return '—';
    if (rate) return F.usd(v, 2);
    // whole dollars read cleaner (e.g. $60,000); show cents when the value is not a round amount
    var isWhole = Math.abs(v - Math.round(v)) < 1e-6;
    return F.usd(v, isWhole ? 0 : 2);
  }

  function render(form) {
    var amount = Math.max(0, U.readNumber('s-amount', 0));
    var period = U.selectValue('s-period', 'annual');
    var hours = U.readNumber('s-hours', 40);
    var weeks = U.readNumber('s-weeks', 52);
    var days = U.readNumber('s-days', 5);

    var r = C.salaryEN({ amount: amount, period: period, hoursPerWeek: hours, weeksPerYear: weeks, daysPerWeek: days });

    U.setText('s-hourly', r.valid ? F.usd(r.hourly) : '—');
    U.setText('s-hourly-sub', r.valid
      ? 'equivalent hourly rate · ' + F.num(r.totalHoursPerYear) + ' working hours a year at ' + hours + ' h/week × ' + weeks + ' weeks'
      : 'Enter hours per week above zero to convert.');
    U.setText('s-annual', money(r.annual, false));
    U.setText('s-monthly', money(r.monthly, false));
    U.setText('s-biweekly', money(r.biweekly, false));
    U.setText('s-weekly', money(r.weekly, false));
    U.setText('s-daily', money(r.daily, true));
    U.setText('s-overtime', F.usd(r.overtimeHourly));
    U.setText('s-doubletime', F.usd(r.doubleTimeHourly));
    U.setText('s-hours', F.num(r.totalHoursPerYear) + ' h');
    U.setText('s-hours-per-day', 'Daily: ' + F.num(r.hoursPerDay) + ' h (' + days + ' days/week)');

    var order = ['hourly', 'daily', 'weekly', 'biweekly', 'semimonthly', 'monthly', 'annual'];
    var values = { hourly: r.hourly, daily: r.daily, weekly: r.weekly, biweekly: r.biweekly, semimonthly: r.semimonthly, monthly: r.monthly, annual: r.annual };
    var rows = order.map(function (p) {
      var isRate = p === 'hourly' || p === 'daily';
      return {
        className: p === period ? 'is-active' : '',
        cells: [
          { text: PERIOD_LABELS[p], className: 'rowhead' },
          money(values[p], isRate),
          PERIOD_SUBS[p]
        ]
      };
    });
    U.htmlTable($('s-period-tbody'), rows);

    var box = $('s-notice');
    if (box) {
      if (hours <= 0) { box.hidden = false; box.className = 'notice notice--warn'; box.textContent = 'Hours per week must be greater than 0 to convert between an annual salary and an hourly rate.'; }
      else if (weeks < 52) { box.hidden = false; box.className = 'notice notice--info'; box.textContent = 'Using ' + weeks + ' working weeks a year. Each unpaid week off raises your effective hourly rate — 52 weeks is the standard full-time basis.'; }
      else { box.hidden = true; box.textContent = ''; }
    }

    var note = $('s-note');
    if (note) note.textContent = 'Gross pay only — before income tax, Social Security, Medicare, retirement contributions and health insurance. Overtime is shown at 1.5× and assumes a non-exempt (hourly) employee under US FLSA rules.';
  }

  U.bindChips(document.getElementById('salary-form'));
  U.bindForm('salary-form', render, 30);
})();
