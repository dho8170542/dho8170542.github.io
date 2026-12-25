/* Korean wage calculator UI binding */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;

  var COLORS = { net: '#0f766e', ins: '#d97706', tax: '#7c3aed' };

  function notice(html, kind) {
    var box = $('wage-notice');
    if (!box) return;
    if (!html) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.className = 'notice' + (kind ? ' notice--' + kind : '');
    box.innerHTML = html;
  }

  function render(form) {
    var hoursInput = $('wage-hours'), range = $('wage-hours-range');
    var hourly = Math.max(0, U.readNumber('wage-hourly', 0));
    var hours = Math.max(0, U.readNumber('wage-hours', 40));
    if (range) {
      if (document.activeElement === range) {
        hours = parseFloat(range.value) || 0;
        if (hoursInput) hoursInput.value = hours;
      } else {
        range.value = Math.min(60, Math.max(1, hours));
      }
    }
    var mode = U.radioValue(form, 'mode', 'employee');
    var dependents = U.readNumber('wage-dependents', 1) || 1;
    var eiRate = parseFloat(U.selectValue('wage-ei', '0.009')) || 0.009;

    var r = C.wageKR({
      hourlyWage: hourly,
      weeklyHours: hours,
      mode: mode,
      dependents: dependents,
      eiRate: eiRate
    });

    U.setText('wage-net', F.krw(r.netMonthly));
    U.setText('wage-net-sub', '연 실수령액 약 ' + F.krw(r.netAnnual) + ' · 월 환산 ' + F.num(r.monthlyHours) + '시간 기준');

    U.setText('wage-gross', F.krw(r.monthlyGross));
    U.setText('wage-weekly-holiday', F.krw(r.weeklyHolidayPay));
    U.setText('wage-monthly-hours', F.num(r.monthlyHours) + '시간');
    U.setText('wage-effective-hourly', F.krw(r.effectiveHourly));
    U.setText('wage-annual', F.krw(r.annualGross));
    U.setText('wage-annual-net', F.krw(r.netAnnual));
    U.setText('wage-weekly-gross', F.krw(r.weeklyGross));
    U.setText('wage-holiday-hours', F.num(r.holidayHours, r.holidayHours % 1 ? 1 : 0) + '시간');

    var d = r.deductions;
    var rows;
    if (mode === 'employee') {
      rows = [
        ['국민연금', '5.0% (2027년, 근로자분)', F.krw(d.pension)],
        ['건강보험', '3.595% (7.19%의 절반)', F.krw(d.health)],
        ['장기요양보험', '건강보험료 × 13.90%', F.krw(d.ltc)],
        ['고용보험', F.pct(r.eiRate * 100, 1) + (r.eiRate > 0.0095 ? ' (2027 개정안)' : ' (현행)'), F.krw(d.ei)],
        ['근로소득세', '간이세액 추정', F.krw(d.incomeTax)],
        ['지방소득세', '근로소득세 × 10%', F.krw(d.localTax)]
      ];
    } else if (mode === 'freelance') {
      rows = [['사업소득 원천징수', '3.3% (소득세 3% + 지방 0.3%)', F.krw(d.withholding)]];
    } else {
      rows = [['공제 없음', '—', F.krw(0)]];
    }
    U.htmlTable($('wage-tbody'), rows);
    U.setText('wage-deduct-total', F.krw(d.total));
    U.setText('wage-net-foot', F.krw(r.netMonthly));

    // Notices
    var msgs = [];
    if (hours > 0 && hours < 15) {
      msgs.push('<strong>주휴수당 없음:</strong> 주 소정근로시간이 15시간 미만이면 주휴수당이 발생하지 않습니다.');
      if (mode === 'employee') msgs.push('주 15시간 미만(월 60시간 미만) 초단시간 근로자는 국민연금·건강보험 등 4대보험 사업장 적용 대상에서 제외될 수 있습니다. 실제 공제는 사업장·급여 형태에 따라 다릅니다.');
    }
    if (r.belowMinimumWage) {
      msgs.push('<strong>최저임금 미달:</strong> 입력한 시급 ' + F.krw(hourly) + '은 2027년 최저임금 ' + F.krw(r.minimumWage) + '보다 ' + F.krw(r.minimumWageGap) + ' 낮습니다. (1년 이상 계약 수습 3개월 이내 10% 감액 등 예외 있음)');
    }
    if (mode === 'freelance') msgs.push('3.3% 사업소득 원천징수 기준입니다. 5월 종합소득세 신고 때 비용·경비를 반영해 환급(또는 추가 납부)받을 수 있습니다.');
    if (mode === 'employee' && r.monthlyGross > 0) msgs.push('근로소득세는 국민연금 소득공제와 기본공제만 반영한 <strong>간이 추정치</strong>입니다. 실제 급여명세서는 회사 간이세액표·비과세 수당(식대 등)·부양가족에 따라 달라집니다.');
    if (hours > 40) msgs.push('주 40시간을 넘는 근로는 연장근로에 해당하며, 가산수당(통상 1.5배)은 이 계산에 포함되지 않았습니다.');
    notice(msgs.length ? '<ul>' + msgs.map(function (m) { return '<li>' + m + '</li>'; }).join('') + '</ul>' : '', r.belowMinimumWage || hours < 15 ? 'warn' : 'info');

    // Chart: monthly gross split
    if (window.CalcChart) {
      var insurance = d.pension + d.health + d.ltc + d.ei;
      var tax = d.incomeTax + d.localTax + d.withholding;
      CalcChart.stackedBars($('wage-chart'), {
        labels: ['월 급여 구성'],
        series: [
          { name: '실수령액', color: COLORS.net, values: [r.netMonthly] },
          { name: '4대보험', color: COLORS.ins, values: [insurance] },
          { name: '세금', color: COLORS.tax, values: [tax] }
        ],
        yFormat: F.krwCompact,
        height: 220
      });
    }
  }

  U.bindChips(document.getElementById('wage-form'));
  U.bindForm('wage-form', render, 30);
})();
