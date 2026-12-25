/* Korean credit-card income deduction calculator UI binding (2026년 귀속 기준) */
(function () {
  'use strict';
  var C = window.CalcHub, U = window.CalcUI, F = U.fmt, $ = U.$;
  var MAN = 10000; // 만원 → 원

  function render(form) {
    var gross = Math.max(0, U.readNumber('card-salary', 0)) * MAN;
    var credit = Math.max(0, U.readNumber('card-credit', 0)) * MAN;
    var debit = Math.max(0, U.readNumber('card-debit', 0)) * MAN;
    var traditional = Math.max(0, U.readNumber('card-traditional', 0)) * MAN;
    var transit = Math.max(0, U.readNumber('card-transit', 0)) * MAN;
    var culture = Math.max(0, U.readNumber('card-culture', 0)) * MAN;
    var children = parseInt(U.selectValue('card-children', '0'), 10) || 0;

    var r = C.cardTaxKR({
      grossSalary: gross, credit: credit, debit: debit, traditional: traditional,
      transit: transit, culture: culture, children: children
    });

    U.setText('card-deduction', F.krw(r.deduction));
    U.setText('card-deduction-sub', r.totalSpending > 0
      ? '총 사용액 ' + F.krw(r.totalSpending) + '의 ' + F.pct(r.deductionRate * 100, 1)
      : '사용액을 입력하면 예상 소득공제액이 계산됩니다');

    U.setText('card-threshold', F.krw(r.threshold));
    U.setText('card-eligible', F.krw(r.eligibleSpending));
    U.setText('card-base-limit', F.krw(r.baseLimit));
    U.setText('card-extra-used', F.krw(r.extraUsed));
    U.setText('card-extra-limit', F.krw(r.extraLimit));
    U.setText('card-max', F.krw(r.maxPossible));

    // Process table
    var rows = [];
    function row(label, formula, amount) {
      rows.push([{ text: label, className: 'rowhead' }, formula, F.krw(amount)]);
    }
    if (r.cultureEligible) {
      row('① 신용카드', '사용액 × 15%', r.raw.credit);
      row('② 체크카드·현금영수증', '사용액 × 30%', r.raw.debit);
      row('③ 전통시장', '사용액 × 40%', r.raw.traditional);
      row('④ 대중교통', '사용액 × 40%', r.raw.transit);
      row('⑤ 도서·공연·영화·체육 등', '사용액 × 30%', r.raw.culture);
    } else {
      row('① 신용카드 (문화체육 합산)', '사용액 × 15%', r.raw.credit);
      row('② 체크카드·현금영수증', '사용액 × 30%', r.raw.debit);
      row('③ 전통시장', '사용액 × 40%', r.raw.traditional);
      row('④ 대중교통', '사용액 × 40%', r.raw.transit);
    }
    row('⑥ 최저사용금액 제외', '총급여 25%(' + F.krw(r.threshold) + ') 해당분', -r.excluded);
    row('공제 대상 금액', '①+②+③+④+⑤−⑥', r.netBase);
    row('기본공제 한도 적용', '한도 ' + F.krw(r.baseLimit) + (r.childrenBonus > 0 ? ' (자녀 가산 ' + F.krw(r.childrenBonus) + ' 포함)' : ''), Math.min(r.netBase, r.baseLimit));
    row('⑦ 추가공제', '전통시장·대중교통·문화체육 공제액 중 한도 초과분 (한도 ' + F.krw(r.extraLimit) + ')', r.extraUsed);
    U.htmlTable($('card-process-tbody'), rows);
    U.setText('card-total', F.krw(r.deduction));

    // Meters
    var thFill = $('card-meter-threshold-fill');
    if (thFill) thFill.style.width = (r.threshold > 0 ? Math.min(100, (r.totalSpending / r.threshold) * 100) : 0) + '%';
    var limitFill = $('card-meter-limit-fill');
    if (limitFill) limitFill.style.width = (r.maxPossible > 0 ? Math.min(100, (r.deduction / r.maxPossible) * 100) : 0) + '%';

    // Status / notices
    var box = $('card-status');
    if (box) {
      var html = '';
      var kind = 'info';
      if (gross <= 0) {
        html = '총급여를 입력하면 25% 문턱과 공제 한도가 계산됩니다.';
        kind = 'warn';
      } else if (!r.thresholdMet) {
        var gap = r.eligibleSpending > 0 ? 0 : Math.max(0, r.threshold - r.totalSpending);
        html = '<strong>아직 25% 문턱 미달:</strong> 총 사용액 ' + F.krw(r.totalSpending) + '이 최저사용금액(총급여 25% = ' + F.krw(r.threshold) + ')보다 ' +
          F.krw(gap) + ' 적어 소득공제액이 0원입니다. ' + F.krw(gap) + '을 더 쓰면 공제가 시작됩니다(신용카드 15% 기준 약 ' + F.krw(gap * 0.15) + ').';
        kind = 'warn';
      } else {
        html = '공제 대상 금액 ' + F.krw(r.netBase) + '에서 기본한도 ' + F.krw(r.baseLimit) + '와 추가공제 ' + F.krw(r.extraUsed) + '를 적용해 <strong>' + F.krw(r.deduction) + '</strong>이 소득공제됩니다.';
        if (r.extraUsed >= r.extraLimit && r.extraTarget > r.extraLimit) html += ' 추가공제 한도(' + F.krw(r.extraLimit) + ')를 모두 채웠습니다.';
        if (r.deduction >= r.maxPossible) html += ' 기본·추가 한도를 모두 채운 최대 금액입니다.';
      }
      if (!r.cultureEligible && culture > 0) {
        html += '<br><strong>총급여 7천만 원 초과:</strong> 도서·공연·영화·체육 등 문화체육 사용액은 30% 우대가 적용되지 않아, 결제수단 공제(신용카드 15%)로 합산했습니다. 체크카드로 결제했다면 체크카드란에 합산해 주세요.';
      }
      box.className = 'notice notice--' + kind;
      box.innerHTML = html;
    }

    var note = $('card-note');
    if (note) {
      note.textContent = '기준: 2026년 귀속 조세특례제한법 제126조의2(2026.1.1. 이후 사용분, 자녀 수 한도 확대 반영). 소득공제 종합한도 연 2,500만 원 등 다른 공제와의 합산 한도는 반영하지 않았습니다.';
    }
  }

  U.bindChips(document.getElementById('card-form'));
  U.bindForm('card-form', render, 30);
})();
