/* Korean monthly-rent tax credit calculator UI binding (조특법 §95의2 — 2026년 귀속 / 2027년 지급분) */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;

  function rateNote(band, youth, year) {
    if (band === 'le5500') return '총급여 5,500만 원 이하';
    if (band === 'le8000') {
      if (year === 2027 && youth) return '청년 우대 (총급여 8,000만 원 이하)';
      return youth ? '총급여 5,500만~8,000만 원 (청년 우대는 2027년 지급분부터)' : '총급여 5,500만~8,000만 원';
    }
    return '공제 대상 아님';
  }

  function render(form) {
    var unit = U.selectValue('rent-unit', 'man') === 'won' ? 1 : 10000;
    var monthlyRent = Math.max(0, U.readNumber('rent-monthly', 0)) * unit;
    var months = Math.max(0, Math.min(12, U.readNumber('rent-months', 12)));
    var band = U.selectValue('rent-band', 'le8000');
    var youth = U.radioValue(form, 'youth', 'no') === 'yes';
    var year = parseInt(U.radioValue(form, 'year', '2027'), 10) === 2026 ? 2026 : 2027;

    var r = C.rentCreditKR({ monthlyRent: monthlyRent, months: months, salaryBand: band, youth: youth, year: year });
    var yearLabel = year === 2027 ? '2027년 지급분' : '2026년 귀속';
    var other = year === 2027 ? r.y2026 : r.y2027;
    var otherLabel = year === 2027 ? '2026년 귀속' : '2027년 지급분';

    U.setText('rent-credit-label', '예상 세액공제액 (' + yearLabel + ')');
    U.setText('rent-credit', F.krw(r.credit));
    U.setText('rent-credit-sub', r.eligible && r.credit > 0
      ? '연 ' + F.krw(r.credit) + ' · 월 환산 약 ' + F.krw(r.monthlyCredit)
      : (r.eligible ? '월세를 입력하면 공제액이 계산됩니다' : '공제 대상이 아닙니다'));

    U.setText('rent-recognized', F.krw(r.recognized));
    U.setText('rent-cap', (year === 2027 ? '한도 1,400만 원' : '한도 1,000만 원') + ' · ' + yearLabel);
    U.setText('rent-rate', r.eligible ? Math.round(r.rate * 100) + '%' : '—');
    U.setText('rent-rate-note', rateNote(band, youth, year));
    U.setText('rent-annual', F.krw(r.annualRent));
    U.setText('rent-monthly-credit', F.krw(r.monthlyCredit));

    // 2026년 귀속 vs 2027년 지급분 비교표
    var cmp = [
      [{ text: '공제 대상 월세 한도', className: 'rowhead' }, '연 ' + F.krw(r.y2026.cap), '연 ' + F.krw(r.y2027.cap)],
      [{ text: '적용 공제율', className: 'rowhead' }, r.y2026.eligible ? Math.round(r.y2026.rate * 100) + '%' : '—', r.y2027.eligible ? Math.round(r.y2027.rate * 100) + '%' : '—'],
      [{ text: '인정 월세액', className: 'rowhead' }, F.krw(r.y2026.recognized), F.krw(r.y2027.recognized)],
      [{ text: '예상 세액공제액', className: 'rowhead' }, F.krw(r.y2026.credit), F.krw(r.y2027.credit)]
    ];
    U.htmlTable($('rent-compare-tbody'), cmp);

    // 계산 과정
    var rows = [];
    function row(label, formula, amount) {
      rows.push([{ text: label, className: 'rowhead' }, formula, typeof amount === 'string' ? amount : F.krw(amount)]);
    }
    var unitTxt = unit === 1 ? '원' : '만 원';
    row('① 연간 월세 지급액', F.num(monthlyRent / unit) + unitTxt + ' × ' + months + '개월', r.annualRent);
    row('② 공제 대상 월세 한도', yearLabel + ' 연 ' + F.krw(r.cap), r.cap);
    row('③ 인정 월세액', 'min(①, ②)', r.recognized);
    row('④ 적용 공제율', rateNote(band, youth, year).replace(' (총급여 8,000만 원 이하)', ''), r.eligible ? Math.round(r.rate * 100) + '%' : '—');
    row('⑤ 예상 세액공제액', '③ × ' + Math.round(r.rate * 100) + '%', r.credit);
    U.htmlTable($('rent-process-tbody'), rows);
    U.setText('rent-total', F.krw(r.credit));

    // 안내 문구
    var box = $('rent-notice');
    if (box) {
      var html = '';
      var kind = 'info';
      if (!r.eligible) {
        html = '<strong>총급여 8,000만 원 초과:</strong> 월세 세액공제 대상이 아닙니다. 총급여 8,000만 원 이하(종합소득금액 7,000만 원 이하) 무주택 세대주 근로자 등이 대상입니다.';
        kind = 'warn';
      } else if (monthlyRent <= 0 || months <= 0) {
        html = '월세 금액과 지급 개월 수를 입력하면 예상 세액공제액이 계산됩니다.';
        kind = 'warn';
      } else {
        html = yearLabel + ' 기준 예상 세액공제액은 <strong>' + F.krw(r.credit) + '</strong>입니다. 같은 조건에서 ' +
          otherLabel + ' 공제액은 ' + F.krw(other.credit) + '으로, 2027년 지급분이 ' + (r.diff >= 0 ? F.krw(r.diff) + ' 더 많습니다.' : F.krw(-r.diff) + ' 적습니다.');
        if (r.capped) html += ' 연간 월세 ' + F.krw(r.annualRent) + ' 중 한도(' + F.krw(r.cap) + ')를 넘는 ' + F.krw(r.annualRent - r.cap) + '은 인정되지 않습니다.';
        if (year === 2027 && band === 'le8000' && youth) html += ' 청년 우대로 공제율이 15%에서 17%로 올랐습니다.';
        if (year === 2026 && band === 'le8000' && youth) html += ' 청년 우대 17%는 2027년 지급분부터라 2026년 귀속은 15%가 적용됩니다.';
        if (r.credit > 0) html += ' 결정세액이 공제액보다 적으면 남는 금액은 환급되지 않습니다.';
      }
      box.className = 'notice notice--' + kind;
      box.innerHTML = html;
    }

    var note = $('rent-source-note');
    if (note) {
      note.textContent = '기준일 2026-12-31 · 조세특례제한법 제95의2(법률 제22152호, 2026.12.22. 공포, 2027.1.1. 시행). 2027년 1월 1일 이후 지급분부터 한도 연 1,400만 원·청년 17%(2027~2029년 지급분). 무주택 세대주·종합소득금액(4,500만/7,000만 원) 등 세부 요건은 단순화한 추정입니다.';
    }
  }

  // 금액 칩을 누르면 단위를 '만 원'으로 되돌린다
  var chips = document.querySelectorAll('#rent-form [data-set^="rent-monthly:"]');
  for (var i = 0; i < chips.length; i++) {
    chips[i].addEventListener('click', function () {
      var sel = $('rent-unit');
      if (sel) sel.value = 'man';
    });
  }

  U.bindChips(document.getElementById('rent-form'));
  U.bindForm('rent-form', render, 30);
})();
