/*!
 * CalcHub core — pure calculation engine (no DOM, no dependencies).
 * Works in the browser (window.CalcHub) and in Node (module.exports).
 *
 * All monetary results are in the currency of the tool that produced them
 * (KRW for the Korean calculators, USD-neutral numbers for the English ones).
 * Every public function is defensive: non-numeric input becomes 0, negative
 * amounts are clamped to 0, and zero-length terms return zero-filled results
 * instead of NaN or Infinity.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CalcHub = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.1.0';

  /* ------------------------------------------------------------------ */
  /* Shared helpers                                                      */
  /* ------------------------------------------------------------------ */

  function num(value, fallback) {
    var n;
    if (typeof value === 'number') {
      n = value;
    } else if (typeof value === 'string') {
      n = parseFloat(value.replace(/[,\s₩$%]/g, ''));
    } else {
      n = NaN;
    }
    return isFinite(n) ? n : (fallback === undefined ? 0 : fallback);
  }

  function clamp(x, lo, hi) {
    return Math.min(Math.max(x, lo), hi);
  }

  function roundTo(x, unit) {
    var u = unit || 1;
    return Math.round((x + Number.EPSILON * Math.sign(x)) / u) * u;
  }

  function floorTo(x, unit) {
    var u = unit || 1;
    return Math.floor((x + 1e-9) / u) * u;
  }

  function sum(arr, key) {
    var t = 0;
    for (var k = 0; k < arr.length; k++) t += key ? arr[k][key] : arr[k];
    return t;
  }

  var WEEKS_PER_MONTH = 365 / 7 / 12; // 4.345238...

  /* ------------------------------------------------------------------ */
  /* Korean statutory constants (2026–2027)                              */
  /* ------------------------------------------------------------------ */

  var MIN_WAGE = { 2026: 10320, 2027: 10700 };

  // 2027년 1월분부터 적용되는 직장가입자 본인 부담 요율
  var RATES_2027 = {
    pensionRate: 0.05,        // 국민연금 10.0% 중 근로자 5.0% (법정 일정, 확정)
    healthRate: 0.03595,      // 건강보험 7.19% 중 근로자 3.595% (동결 확정)
    ltcOnHealth: 0.1390,      // 장기요양 = 건강보험료 × 13.90% (국무회의 의결, 2027.1.1 시행)
    eiRate: 0.009,            // 고용보험(실업급여) 1.8% 중 근로자 0.9% (현행)
    eiRateProposed: 0.010,    // 2027 개정안 1.0% (시행령 공포 전)
    pensionBaseMin: 410000,   // 국민연금 기준소득월액 하한 (2026.7~2027.6)
    pensionBaseMax: 6590000,  // 국민연금 기준소득월액 상한 (2026.7~2027.6)
    localIncomeTaxRate: 0.10, // 지방소득세 = 소득세의 10%
    withholdingRate: 0.033    // 사업소득 원천징수 3.3% (소득세 3% + 지방 0.3%)
  };

  // 근로소득공제 구간 (소득세법 제47조)
  function earnedIncomeDeduction(grossAnnual) {
    var g = Math.max(0, grossAnnual);
    if (g <= 5000000) return g * 0.70;
    if (g <= 15000000) return 3500000 + (g - 5000000) * 0.40;
    if (g <= 45000000) return 7500000 + (g - 15000000) * 0.15;
    if (g <= 100000000) return 12000000 + (g - 45000000) * 0.05;
    return 14750000 + (g - 100000000) * 0.02;
  }

  // 종합소득세 누진세율 (소득세법 제55조)
  var TAX_BRACKETS = [
    { upTo: 14000000, rate: 0.06, deduction: 0 },
    { upTo: 50000000, rate: 0.15, deduction: 1260000 },
    { upTo: 88000000, rate: 0.24, deduction: 5760000 },
    { upTo: 150000000, rate: 0.35, deduction: 15440000 },
    { upTo: 300000000, rate: 0.38, deduction: 19940000 },
    { upTo: 500000000, rate: 0.40, deduction: 25940000 },
    { upTo: 1000000000, rate: 0.42, deduction: 35940000 },
    { upTo: Infinity, rate: 0.45, deduction: 65940000 }
  ];

  function progressiveTax(taxBase) {
    var b = TAX_BRACKETS[0];
    for (var k = 0; k < TAX_BRACKETS.length; k++) {
      b = TAX_BRACKETS[k];
      if (taxBase <= b.upTo) break;
    }
    return Math.max(0, taxBase * b.rate - b.deduction);
  }

  // 근로소득세액공제 (소득세법 제59조) — 산출세액에 따른 공제율과 총급여별 한도
  function earnedIncomeTaxCredit(computedTax, grossAnnual) {
    if (computedTax <= 0) return 0;
    var credit = computedTax <= 1300000
      ? computedTax * 0.55
      : 715000 + (computedTax - 1300000) * 0.30;
    var cap;
    if (grossAnnual <= 33000000) cap = 740000;
    else if (grossAnnual <= 70000000) cap = 660000;
    else if (grossAnnual <= 120000000) cap = 500000;
    else cap = 200000;
    return Math.min(credit, cap, computedTax);
  }

  /**
   * 연간 근로소득세 추정 (간이세액표를 단순화한 근사치)
   * @param {number} grossAnnual 총급여
   * @param {number} dependents 본인 포함 공제대상 인원
   * @param {number} pensionAnnual 근로자 국민연금 연간 납부액(소득공제)
   * @param {boolean} standardCredit 표준세액공제 13만원 적용 여부
   */
  function incomeTaxKR(grossAnnual, dependents, pensionAnnual, standardCredit) {
    var g = Math.max(0, grossAnnual);
    var deps = clamp(Math.round(dependents || 1), 1, 10);
    var pensionDed = Math.max(0, pensionAnnual || 0);
    var earnedDed = earnedIncomeDeduction(g);
    var earnedIncome = Math.max(0, g - earnedDed);
    var basicDed = 1500000 * deps;
    var taxBase = Math.max(0, earnedIncome - basicDed - pensionDed);
    taxBase = floorTo(taxBase, 1000) * 1; // 과세표준 1,000원 미만 절사(관례)
    var computed = progressiveTax(taxBase);
    var credit = earnedIncomeTaxCredit(computed, g);
    var standard = standardCredit === false ? 0 : 130000;
    var incomeTax = Math.max(0, Math.round(computed - credit - standard));
    var localTax = Math.round(incomeTax * RATES_2027.localIncomeTaxRate);
    return {
      taxBase: taxBase,
      computedTax: computed,
      earnedCredit: credit,
      standardCredit: standard,
      incomeTax: incomeTax,
      localTax: localTax,
      total: incomeTax + localTax
    };
  }

  /* ------------------------------------------------------------------ */
  /* 1. KR wage / weekly holiday allowance / net pay                     */
  /* ------------------------------------------------------------------ */

  function wageKR(input) {
    var inp = input || {};
    var hourlyWage = Math.max(0, num(inp.hourlyWage, 0));
    var weeklyHours = clamp(num(inp.weeklyHours, 40), 0, 168);
    var dependents = clamp(Math.round(num(inp.dependents, 1)), 1, 10);
    var mode = inp.mode === 'freelance' || inp.mode === 'none' ? inp.mode : 'employee';
    var eiRate = num(inp.eiRate, RATES_2027.eiRate);
    if (eiRate > 0.1) eiRate = eiRate / 100; // allow 0.9 (percent) input
    eiRate = clamp(eiRate, 0, 0.05);
    var usePensionCap = inp.pensionCap !== false;
    var standardCredit = inp.standardCredit !== false;
    var minWage = num(inp.minimumWage, MIN_WAGE[2027]);

    var holidayEligible = weeklyHours >= 15;
    // 주휴시간 = (1주 소정근로시간 ÷ 40) × 8, 주 40시간 초과분은 가산하지 않음(최대 8시간)
    var holidayHours = holidayEligible ? (Math.min(weeklyHours, 40) / 40) * 8 : 0;
    var weeklyBase = weeklyHours * hourlyWage;
    var weeklyHolidayPay = holidayHours * hourlyWage;
    var weeklyGross = weeklyBase + weeklyHolidayPay;
    var monthlyHours = Math.round((weeklyHours + holidayHours) * WEEKS_PER_MONTH);
    var monthlyGross = Math.round(monthlyHours * hourlyWage);
    var annualGross = monthlyGross * 12;

    var effectiveHourly = weeklyHours > 0 ? hourlyWage * ((weeklyHours + holidayHours) / weeklyHours) : hourlyWage;
    var belowMinimumWage = hourlyWage > 0 && hourlyWage < minWage;

    var deductions = { pension: 0, health: 0, ltc: 0, ei: 0, incomeTax: 0, localTax: 0, withholding: 0, total: 0 };

    if (mode === 'employee' && monthlyGross > 0) {
      var pensionBase = monthlyGross;
      if (usePensionCap) pensionBase = clamp(pensionBase, RATES_2027.pensionBaseMin, RATES_2027.pensionBaseMax);
      deductions.pension = floorTo(pensionBase * RATES_2027.pensionRate, 10);
      deductions.health = floorTo(monthlyGross * RATES_2027.healthRate, 1);
      deductions.ltc = floorTo(deductions.health * RATES_2027.ltcOnHealth, 1);
      deductions.ei = floorTo(monthlyGross * eiRate, 10);
      // 소득세: 국민연금 소득공제만 반영한 단순 추정 (연간 기준 → 월 환산)
      var tax = incomeTaxKR(annualGross, dependents, deductions.pension * 12, standardCredit);
      deductions.incomeTax = Math.round(tax.incomeTax / 12);
      deductions.localTax = Math.round(tax.localTax / 12);
      deductions.total = deductions.pension + deductions.health + deductions.ltc + deductions.ei + deductions.incomeTax + deductions.localTax;
    } else if (mode === 'freelance' && monthlyGross > 0) {
      deductions.withholding = Math.round(monthlyGross * RATES_2027.withholdingRate);
      deductions.total = deductions.withholding;
    }

    var netMonthly = Math.max(0, monthlyGross - deductions.total);
    var netAnnual = netMonthly * 12;

    return {
      hourlyWage: hourlyWage,
      weeklyHours: weeklyHours,
      dependents: dependents,
      mode: mode,
      eiRate: eiRate,
      minimumWage: minWage,
      belowMinimumWage: belowMinimumWage,
      minimumWageGap: belowMinimumWage ? minWage - hourlyWage : 0,
      holidayEligible: holidayEligible,
      holidayHours: holidayHours,
      weeklyBase: weeklyBase,
      weeklyHolidayPay: weeklyHolidayPay,
      weeklyGross: weeklyGross,
      monthlyHours: monthlyHours,
      monthlyGross: monthlyGross,
      annualGross: annualGross,
      effectiveHourly: effectiveHourly,
      deductions: deductions,
      netMonthly: netMonthly,
      netAnnual: netAnnual,
      netHourlyEquivalent: monthlyHours > 0 ? netMonthly / monthlyHours : 0
    };
  }

  /* ------------------------------------------------------------------ */
  /* 2. KR loan repayment (원리금균등 / 원금균등 / 만기일시)                */
  /* ------------------------------------------------------------------ */

  function buildLoanSchedule(principal, monthlyRate, months, method) {
    var schedule = [];
    var P = principal, n = months, i = monthlyRate;
    if (P <= 0 || n <= 0) {
      return { schedule: schedule, monthlyFirst: 0, monthlyLast: 0, monthlyAvg: 0, totalInterest: 0, totalPaid: 0 };
    }
    var k, interest, principalPart, payment, balance = P;

    if (method === 'equalPayment') {
      var factor = Math.pow(1 + i, n);
      var fixed = i === 0 ? P / n : P * i * factor / (factor - 1);
      for (k = 1; k <= n; k++) {
        interest = balance * i;
        principalPart = fixed - interest;
        if (k === n || principalPart >= balance) principalPart = balance;
        payment = principalPart + interest;
        balance = Math.max(0, balance - principalPart);
        schedule.push({ month: k, payment: payment, principal: principalPart, interest: interest, balance: balance });
      }
      return summarize(schedule, P);
    }

    if (method === 'equalPrincipal') {
      var per = P / n;
      for (k = 1; k <= n; k++) {
        interest = balance * i;
        principalPart = k === n ? balance : per;
        payment = principalPart + interest;
        balance = Math.max(0, balance - principalPart);
        schedule.push({ month: k, payment: payment, principal: principalPart, interest: interest, balance: balance });
      }
      return summarize(schedule, P);
    }

    // bullet (만기일시상환): 매월 이자만, 마지막 달에 원금 전액
    for (k = 1; k <= n; k++) {
      interest = P * i;
      principalPart = k === n ? P : 0;
      payment = interest + principalPart;
      balance = k === n ? 0 : P;
      schedule.push({ month: k, payment: payment, principal: principalPart, interest: interest, balance: balance });
    }
    return summarize(schedule, P);
  }

  function summarize(schedule, principal) {
    var totalInterest = sum(schedule, 'interest');
    var totalPaid = principal + totalInterest;
    var n = schedule.length;
    return {
      schedule: schedule,
      monthlyFirst: schedule[0].payment,
      monthlyLast: schedule[n - 1].payment,
      monthlyAvg: totalPaid / n,
      totalInterest: totalInterest,
      totalPaid: totalPaid
    };
  }

  function loanKR(input) {
    var inp = input || {};
    var principal = Math.max(0, num(inp.principal, 0));
    var annualRatePct = clamp(num(inp.annualRatePct, 0), 0, 100);
    var months = Math.round(clamp(num(inp.months, 0), 0, 1200));
    var method = inp.method === 'equalPrincipal' || inp.method === 'bullet' ? inp.method : 'equalPayment';
    var i = annualRatePct / 100 / 12;

    var eq = buildLoanSchedule(principal, i, months, 'equalPayment');
    var ep = buildLoanSchedule(principal, i, months, 'equalPrincipal');
    var bl = buildLoanSchedule(principal, i, months, 'bullet');
    var active = method === 'equalPrincipal' ? ep : method === 'bullet' ? bl : eq;

    function pick(s) {
      return {
        monthlyFirst: s.monthlyFirst,
        monthlyLast: s.monthlyLast,
        monthlyAvg: s.monthlyAvg,
        totalInterest: s.totalInterest,
        totalPaid: s.totalPaid
      };
    }

    return {
      principal: principal,
      annualRatePct: annualRatePct,
      months: months,
      monthlyRate: i,
      method: method,
      monthlyFirst: active.monthlyFirst,
      monthlyLast: active.monthlyLast,
      monthlyAvg: active.monthlyAvg,
      totalInterest: active.totalInterest,
      totalPaid: active.totalPaid,
      schedule: active.schedule,
      comparison: {
        equalPayment: pick(eq),
        equalPrincipal: pick(ep),
        bullet: pick(bl)
      },
      schedules: { equalPayment: eq.schedule, equalPrincipal: ep.schedule, bullet: bl.schedule }
    };
  }

  /* ------------------------------------------------------------------ */
  /* 3. KR savings / compound deposit                                    */
  /* ------------------------------------------------------------------ */

  var TAX_TYPES = {
    general: 0.154,    // 소득세 14% + 지방소득세 1.4%
    preferred: 0.095,  // 세금우대 9.5% (소득세 9% + 지방 0.9%)
    exempt: 0           // 비과세
  };

  function savingsBalance(lumpSum, monthly, annualRatePct, months, method) {
    var r = annualRatePct / 100;
    var i = r / 12;
    var principal = lumpSum + monthly * months;
    var balance;
    if (method === 'simple') {
      // 단리(은행 정기적금식): 목돈은 연 단리, 월 납입금은 첫 회차부터 만기까지 월수만큼 단리
      balance = principal + lumpSum * r * (months / 12) + monthly * i * (months * (months + 1) / 2);
    } else {
      var f = Math.pow(1 + i, months);
      balance = lumpSum * f + (i > 0 ? monthly * (f - 1) / i : monthly * months);
    }
    return { principal: principal, balance: balance };
  }

  function savingsKR(input) {
    var inp = input || {};
    var lumpSum = Math.max(0, num(inp.lumpSum, 0));
    var monthly = Math.max(0, num(inp.monthly, 0));
    var annualRatePct = clamp(num(inp.annualRatePct, 0), 0, 50);
    var years = clamp(num(inp.years, 0), 0, 60);
    var months = Math.round(years * 12);
    var method = inp.method === 'simple' ? 'simple' : 'compound';
    var taxType = TAX_TYPES.hasOwnProperty(inp.taxType) ? inp.taxType : 'general';
    var taxRate = TAX_TYPES[taxType];

    var res = savingsBalance(lumpSum, monthly, annualRatePct, months, method);
    var interest = Math.max(0, res.balance - res.principal);
    var tax = interest * taxRate;
    var interestAfterTax = interest - tax;

    var points = [];
    var totalYears = Math.ceil(months / 12);
    for (var y = 1; y <= totalYears; y++) {
      var m = Math.min(y * 12, months);
      var b = savingsBalance(lumpSum, monthly, annualRatePct, m, method);
      points.push({ year: y, contributions: b.principal, balance: b.balance, interest: Math.max(0, b.balance - b.principal) });
    }

    return {
      lumpSum: lumpSum,
      monthly: monthly,
      annualRatePct: annualRatePct,
      years: years,
      months: months,
      method: method,
      taxType: taxType,
      taxRate: taxRate,
      principal: res.principal,
      balanceBeforeTax: res.balance,
      interestBeforeTax: interest,
      tax: tax,
      interestAfterTax: interestAfterTax,
      finalAfterTax: res.principal + interestAfterTax,
      yearlySeries: points
    };
  }

  /* ------------------------------------------------------------------ */
  /* 4. KR credit-card income deduction (2026년 귀속 기준)                 */
  /* ------------------------------------------------------------------ */

  function cardTaxKR(input) {
    var inp = input || {};
    var gross = Math.max(0, num(inp.grossSalary, 0));
    var credit = Math.max(0, num(inp.credit, 0));
    var debit = Math.max(0, num(inp.debit, 0));
    var traditional = Math.max(0, num(inp.traditional, 0));
    var transit = Math.max(0, num(inp.transit, 0));
    var culture = Math.max(0, num(inp.culture, 0));
    var children = clamp(Math.round(num(inp.children, 0)), 0, 10);

    var lowSalary = gross <= 70000000;
    var cultureEligible = lowSalary; // 문화체육 30% 우대는 총급여 7천만 원 이하만
    var culturePool = cultureEligible ? culture : 0;
    var creditPool = credit + (cultureEligible ? 0 : culture); // 7천만 원 초과 시 문화체육은 결제수단 공제로 합산(신용 가정)

    var threshold = gross * 0.25;
    var totalSpending = credit + debit + traditional + transit + culture;
    var eligibleSpending = Math.max(0, totalSpending - threshold);

    var childrenBonus;
    if (lowSalary) childrenBonus = children >= 2 ? 1000000 : children === 1 ? 500000 : 0;
    else childrenBonus = children >= 2 ? 500000 : children === 1 ? 250000 : 0;

    var baseLimit = (lowSalary ? 3000000 : 2500000) + childrenBonus;
    var extraLimit = lowSalary ? 3000000 : 2000000;

    var raw = {
      credit: creditPool * 0.15,
      debit: debit * 0.30,
      culture: culturePool * 0.30,
      traditional: traditional * 0.40,
      transit: transit * 0.40
    };
    var baseDeductionRaw = raw.credit + raw.debit + raw.culture + raw.traditional + raw.transit;

    // ⑥ 최저사용금액(총급여 25%)에 해당하는 부분은 공제에서 제외
    var excluded = 0;
    if (gross > 0 && totalSpending > threshold) {
      var step30Pool = creditPool + debit + culturePool;
      if (creditPool >= threshold) {
        excluded = threshold * 0.15;
      } else if (step30Pool >= threshold) {
        excluded = creditPool * 0.15 + (threshold - creditPool) * 0.30;
      } else {
        excluded = creditPool * 0.15 + debit * 0.30 + culturePool * 0.30 + (threshold - creditPool - debit - culturePool) * 0.40;
      }
    }

    var netBase = gross > 0 ? Math.max(0, baseDeductionRaw - excluded) : 0;
    var extraTarget = traditional * 0.40 + transit * 0.40 + culturePool * 0.30;

    var extraUsed = 0;
    var deduction = 0;
    var thresholdMet = gross > 0 && totalSpending > threshold;
    if (thresholdMet) {
      if (netBase <= baseLimit) {
        deduction = netBase;
        extraUsed = 0;
      } else {
        extraUsed = Math.min(netBase - baseLimit, extraTarget, extraLimit);
        deduction = baseLimit + extraUsed;
      }
    }

    return {
      grossSalary: gross,
      totalSpending: totalSpending,
      threshold: threshold,
      thresholdMet: thresholdMet,
      eligibleSpending: eligibleSpending,
      cultureEligible: cultureEligible,
      raw: raw,
      baseDeductionRaw: baseDeductionRaw,
      excluded: excluded,
      netBase: netBase,
      baseLimit: baseLimit,
      childrenBonus: childrenBonus,
      extraLimit: extraLimit,
      extraTarget: extraTarget,
      extraUsed: extraUsed,
      extraRemaining: thresholdMet ? Math.max(0, extraLimit - extraUsed) : 0,
      deduction: deduction,
      deductionRate: totalSpending > 0 ? deduction / totalSpending : 0,
      maxPossible: baseLimit + extraLimit
    };
  }

  /* ------------------------------------------------------------------ */
  /* 4b. KR monthly-rent tax credit (월세 세액공제, 조특법 §95의2)        */
  /* ------------------------------------------------------------------ */

  var RENT_CREDIT = {
    2026: { cap: 10000000, lowRate: 0.17, baseRate: 0.15, youthRate: false },
    2027: { cap: 14000000, lowRate: 0.17, baseRate: 0.15, youthRate: true }
  };

  function rentCreditYear(monthlyRent, months, band, youth, year) {
    var spec = RENT_CREDIT[year] || RENT_CREDIT[2027];
    var annualRent = monthlyRent * months;
    var eligible = band === 'le5500' || band === 'le8000';
    var rate = 0;
    var youthBoost = false;
    if (band === 'le5500') {
      rate = spec.lowRate; // 총급여 5,500만 원 이하: 17%
    } else if (band === 'le8000') {
      if (spec.youthRate && youth) { rate = spec.lowRate; youthBoost = true; } // 2027~2029 지급분 청년 17%
      else rate = spec.baseRate;
    }
    var recognized = eligible ? Math.min(annualRent, spec.cap) : 0;
    var credit = eligible ? Math.round(recognized * rate) : 0;
    return {
      year: year,
      cap: spec.cap,
      annualRent: annualRent,
      recognized: recognized,
      rate: rate,
      youthBoost: youthBoost,
      eligible: eligible,
      credit: credit
    };
  }

  function rentCreditKR(input) {
    var inp = input || {};
    var monthlyRent = Math.max(0, num(inp.monthlyRent, 0));
    var months = clamp(num(inp.months, 12), 0, 12);
    var band = inp.salaryBand === 'le8000' || inp.salaryBand === 'over8000' ? inp.salaryBand : 'le5500';
    var youth = !!inp.youth;
    var year = num(inp.year, 2027) === 2026 ? 2026 : 2027;

    var y2026 = rentCreditYear(monthlyRent, months, band, youth, 2026);
    var y2027 = rentCreditYear(monthlyRent, months, band, youth, 2027);
    var cur = year === 2026 ? y2026 : y2027;
    var monthCount = months > 0 ? months : 0;

    return {
      year: year,
      monthlyRent: monthlyRent,
      months: monthCount,
      salaryBand: band,
      youth: youth,
      eligible: cur.eligible,
      cap: cur.cap,
      annualRent: cur.annualRent,
      recognized: cur.recognized,
      rate: cur.rate,
      youthBoost: cur.youthBoost,
      credit: cur.credit,
      monthlyCredit: cur.credit / 12,
      capped: cur.eligible && cur.annualRent > cur.cap,
      y2026: y2026,
      y2027: y2027,
      diff: y2027.credit - y2026.credit,
      maxCredit2026: Math.round(RENT_CREDIT[2026].cap * RENT_CREDIT[2026].lowRate), // 1,700,000
      maxCredit2027: Math.round(RENT_CREDIT[2027].cap * RENT_CREDIT[2027].lowRate)  // 2,380,000
    };
  }

  /* ------------------------------------------------------------------ */
  /* 4c. KR earned income tax credit (근로장려금, 조특법 §100조의3·의5)   */
  /* ------------------------------------------------------------------ */

  var EITC = {
    2026: {
      single:       { threshold: 22000000, max: 1650000, riseEnd: 4000000, flatEnd: 9000000 },
      singleEarner: { threshold: 32000000, max: 2850000, riseEnd: 7000000, flatEnd: 14000000 },
      dual:         { threshold: 44000000, max: 3300000, riseEnd: 8000000, flatEnd: 17000000 }
    },
    2027: {
      single:       { threshold: 26000000, max: 1800000, riseEnd: 4000000, flatEnd: 9000000 },
      singleEarner: { threshold: 37000000, max: 3100000, riseEnd: 7000000, flatEnd: 14000000 },
      dual:         { threshold: 52000000, max: 3600000, riseEnd: 8000000, flatEnd: 18000000 }
    }
  };
  var EITC_ASSET_CUTOFF = 240000000;   // 2억 4천만 원 이상: 지급 제외
  var EITC_ASSET_HALF = 170000000;     // 1억 7천만~2억 4천만 미만: 50% 감액

  function eitcYear(income, household, assets, year) {
    var table = EITC[year] || EITC[2027];
    var key = household === 'singleEarner' || household === 'dual' ? household : 'single';
    var spec = table[key];
    var phase = 'none';
    var raw = 0;
    if (income <= 0) {
      phase = 'zero'; raw = 0;
    } else if (income >= spec.threshold) {
      phase = 'over'; raw = 0;
    } else if (income < spec.riseEnd) {
      phase = 'rising'; raw = spec.max * income / spec.riseEnd;
    } else if (income < spec.flatEnd) {
      phase = 'flat'; raw = spec.max;
    } else {
      phase = 'declining'; raw = spec.max * (spec.threshold - income) / (spec.threshold - spec.flatEnd);
    }
    var reductionRate = assets >= EITC_ASSET_CUTOFF ? 0 : (assets >= EITC_ASSET_HALF ? 0.5 : 1);
    var payout = Math.round(raw * reductionRate);
    return {
      year: year,
      household: key,
      income: income,
      assets: assets,
      threshold: spec.threshold,
      max: spec.max,
      riseEnd: spec.riseEnd,
      flatEnd: spec.flatEnd,
      phase: phase,
      raw: raw,
      reductionRate: reductionRate,
      reductionAmount: Math.round(raw - payout),
      payout: payout
    };
  }

  function eitcKR(input) {
    var inp = input || {};
    var income = Math.max(0, num(inp.totalIncome, 0));
    var assets = Math.max(0, num(inp.assets, 0));
    var household = inp.household === 'singleEarner' || inp.household === 'dual' ? inp.household : 'single';
    var year = num(inp.year, 2027) === 2026 ? 2026 : 2027;

    var y2026 = eitcYear(income, household, assets, 2026);
    var y2027 = eitcYear(income, household, assets, 2027);
    var cur = year === 2026 ? y2026 : y2027;

    return {
      year: year,
      household: household,
      income: income,
      assets: assets,
      threshold: cur.threshold,
      max: cur.max,
      riseEnd: cur.riseEnd,
      flatEnd: cur.flatEnd,
      phase: cur.phase,
      raw: cur.raw,
      reductionRate: cur.reductionRate,
      reductionAmount: cur.reductionAmount,
      payout: cur.payout,
      y2026: y2026,
      y2027: y2027,
      diff: y2027.payout - y2026.payout
    };
  }

  /* ------------------------------------------------------------------ */
  /* 5. EN compound interest                                             */
  /* ------------------------------------------------------------------ */

  function compoundEN(input) {
    var inp = input || {};
    var principal = Math.max(0, num(inp.principal, 0));
    var monthly = Math.max(0, num(inp.monthlyContribution, 0));
    var annualRatePct = clamp(num(inp.annualRatePct, 0), 0, 100);
    var years = clamp(num(inp.years, 0), 0, 80);
    var allowed = [1, 2, 4, 12, 365];
    var m = num(inp.compoundingPerYear, 12);
    if (allowed.indexOf(m) === -1) m = 12;
    var timing = inp.contributionTiming === 'begin' ? 'begin' : 'end';
    var months = Math.round(years * 12);
    var r = annualRatePct / 100;

    var ear = r === 0 ? 0 : Math.pow(1 + r / m, m) - 1;
    var monthlyRate = r === 0 ? 0 : Math.pow(1 + r / m, m / 12) - 1;

    function balanceAt(n) {
      var f = Math.pow(1 + monthlyRate, n);
      var lump = principal * f;
      var contrib = monthlyRate > 0 ? monthly * (f - 1) / monthlyRate : monthly * n;
      if (timing === 'begin' && n > 0 && monthlyRate > 0) contrib *= (1 + monthlyRate);
      return lump + contrib;
    }

    var finalBalance = months > 0 ? balanceAt(months) : principal;
    var totalContributions = principal + (timing === 'begin' && months === 0 ? 0 : monthly * months);
    var totalInterest = Math.max(0, finalBalance - totalContributions);

    var series = [];
    var totalYears = Math.ceil(months / 12);
    for (var y = 1; y <= totalYears; y++) {
      var n = Math.min(y * 12, months);
      var bal = balanceAt(n);
      var contrib = principal + monthly * n;
      series.push({ year: y, balance: bal, contributions: contrib, interest: Math.max(0, bal - contrib) });
    }

    return {
      principal: principal,
      monthlyContribution: monthly,
      annualRatePct: annualRatePct,
      years: years,
      months: months,
      compoundingPerYear: m,
      contributionTiming: timing,
      effectiveAnnualRatePct: ear * 100,
      monthlyRate: monthlyRate,
      finalBalance: finalBalance,
      totalContributions: totalContributions,
      totalInterest: totalInterest,
      growthPct: totalContributions > 0 ? (finalBalance / totalContributions - 1) * 100 : 0,
      yearlySeries: series
    };
  }

  /* ------------------------------------------------------------------ */
  /* 6. EN loan / mortgage payment                                       */
  /* ------------------------------------------------------------------ */

  function loanEN(input) {
    var inp = input || {};
    var principal = Math.max(0, num(inp.principal, 0));
    var annualRatePct = clamp(num(inp.annualRatePct, 0), 0, 100);
    var termYears = clamp(num(inp.termYears, 0), 0, 60);
    var extraMonthly = Math.max(0, num(inp.extraMonthly, 0));
    var months = Math.round(termYears * 12);
    var i = annualRatePct / 100 / 12;

    if (principal <= 0 || months <= 0) {
      return {
        principal: principal, annualRatePct: annualRatePct, termYears: termYears, months: 0,
        monthlyPayment: 0, monthlyWithExtra: 0, totalPaid: 0, totalInterest: 0,
        baselineTotalInterest: 0, interestSaved: 0, monthsSaved: 0, payoffMonths: 0,
        extraMonthly: extraMonthly, schedule: [], yearlySummary: []
      };
    }

    var factor = Math.pow(1 + i, months);
    var payment = i === 0 ? principal / months : principal * i * factor / (factor - 1);
    var baselineTotalInterest = payment * months - principal;

    var schedule = [];
    var balance = principal, month = 0;
    var guard = Math.max(months + 12, 1);
    while (balance > 0.005 && month < guard && month < 1200) {
      month++;
      var interest = balance * i;
      var pay = payment + extraMonthly;
      var principalPart = pay - interest;
      if (principalPart <= 0) { principalPart = 0; pay = interest; } // rate too high vs payment — never for amortizing loan
      if (principalPart >= balance) { principalPart = balance; pay = principalPart + interest; }
      balance = Math.max(0, balance - principalPart);
      schedule.push({ month: month, payment: pay, principal: principalPart, interest: interest, balance: balance });
    }

    var totalInterest = sum(schedule, 'interest');
    var totalPaid = principal + totalInterest;
    var totalPayments = sum(schedule, 'payment');

    // Yearly amortization summary
    var yearly = [];
    for (var y = 1; y <= Math.ceil(schedule.length / 12); y++) {
      var rows = schedule.slice((y - 1) * 12, y * 12);
      yearly.push({
        year: y,
        payments: sum(rows, 'payment'),
        principal: sum(rows, 'principal'),
        interest: sum(rows, 'interest'),
        endingBalance: rows[rows.length - 1].balance
      });
    }

    return {
      principal: principal,
      annualRatePct: annualRatePct,
      termYears: termYears,
      months: months,
      monthlyPayment: payment,
      monthlyWithExtra: schedule.length ? schedule[0].payment : payment,
      totalPaid: totalPayments,
      totalInterest: totalInterest,
      baselineTotalInterest: baselineTotalInterest,
      interestSaved: extraMonthly > 0 ? Math.max(0, baselineTotalInterest - totalInterest) : 0,
      monthsSaved: Math.max(0, months - schedule.length),
      payoffMonths: schedule.length,
      extraMonthly: extraMonthly,
      schedule: schedule,
      yearlySummary: yearly
    };
  }

  /* ------------------------------------------------------------------ */
  /* 7. EN salary ↔ hourly                                               */
  /* ------------------------------------------------------------------ */

  var PAY_PERIODS = ['hourly', 'daily', 'weekly', 'biweekly', 'semimonthly', 'monthly', 'annual'];

  function salaryEN(input) {
    var inp = input || {};
    var amount = Math.max(0, num(inp.amount, 0));
    var period = PAY_PERIODS.indexOf(inp.period) !== -1 ? inp.period : 'annual';
    var hoursPerWeek = clamp(num(inp.hoursPerWeek, 40), 0, 168);
    var weeksPerYear = clamp(num(inp.weeksPerYear, 52), 1, 52);
    var daysPerWeek = clamp(num(inp.daysPerWeek, 5), 1, 7);

    var annual;
    switch (period) {
      case 'hourly': annual = amount * hoursPerWeek * weeksPerYear; break;
      case 'daily': annual = amount * daysPerWeek * weeksPerYear; break;
      case 'weekly': annual = amount * weeksPerYear; break;
      case 'biweekly': annual = amount * (weeksPerYear / 2); break;
      case 'semimonthly': annual = amount * 24; break;
      case 'monthly': annual = amount * 12; break;
      default: annual = amount;
    }

    var totalHours = hoursPerWeek * weeksPerYear;
    var hourly = totalHours > 0 ? annual / totalHours : 0;
    var hoursPerDay = hoursPerWeek / daysPerWeek;
    var valid = totalHours > 0;

    return {
      period: period,
      amount: amount,
      hoursPerWeek: hoursPerWeek,
      weeksPerYear: weeksPerYear,
      daysPerWeek: daysPerWeek,
      hoursPerDay: hoursPerDay,
      totalHoursPerYear: totalHours,
      valid: valid,
      hourly: hourly,
      daily: hourly * hoursPerDay,
      weekly: hourly * hoursPerWeek,
      biweekly: annual / (weeksPerYear / 2),
      semimonthly: annual / 24,
      monthly: annual / 12,
      annual: annual,
      overtimeHourly: hourly * 1.5,
      doubleTimeHourly: hourly * 2
    };
  }

  /* ------------------------------------------------------------------ */
  /* 8. EN freelance rate & margin                                       */
  /* ------------------------------------------------------------------ */

  function freelanceEN(input) {
    var inp = input || {};
    var targetNetIncome = Math.max(0, num(inp.targetNetIncome, 0));
    var annualExpenses = Math.max(0, num(inp.annualExpenses, 0));
    var taxPct = clamp(num(inp.taxBufferPct, 30), 0, 95);
    var marginPct = clamp(num(inp.profitMarginPct, 15), 0, 95);
    var billableHoursPerWeek = clamp(num(inp.billableHoursPerWeek, 25), 0, 80);
    var workWeeksPerYear = clamp(num(inp.workWeeksPerYear, 48), 1, 52);
    var hoursPerDay = clamp(num(inp.hoursPerDay, 8), 1, 24);
    var projectHours = clamp(num(inp.projectHours, 40), 1, 5000);

    var billableHours = billableHoursPerWeek * workWeeksPerYear;
    var keep = 1 - (taxPct + marginPct) / 100;

    if (keep <= 0.05) {
      return { valid: false, error: 'tax_plus_margin_too_high', billableHours: billableHours };
    }

    var revenue = (targetNetIncome + annualExpenses) / keep;
    var taxes = revenue * taxPct / 100;
    var profit = revenue * marginPct / 100;
    var hourlyRate = billableHours > 0 ? revenue / billableHours : 0;

    return {
      valid: true,
      targetNetIncome: targetNetIncome,
      annualExpenses: annualExpenses,
      taxPct: taxPct,
      marginPct: marginPct,
      billableHoursPerWeek: billableHoursPerWeek,
      workWeeksPerYear: workWeeksPerYear,
      billableHours: billableHours,
      hoursPerDay: hoursPerDay,
      projectHours: projectHours,
      revenueNeeded: revenue,
      taxes: taxes,
      profit: profit,
      netIncome: targetNetIncome,
      hourlyRate: hourlyRate,
      dayRate: hourlyRate * hoursPerDay,
      weekRate: hourlyRate * billableHoursPerWeek,
      monthRate: hourlyRate * billableHours / 12,
      projectRate: hourlyRate * projectHours,
      requiredRevenuePerDay: workWeeksPerYear > 0 ? revenue / (workWeeksPerYear * 5) : 0,
      effectiveHourlyAcrossAllWeeks: workWeeksPerYear > 0 ? revenue / (workWeeksPerYear * 40) : 0
    };
  }

  return {
    VERSION: VERSION,
    MIN_WAGE: MIN_WAGE,
    RATES_2027: RATES_2027,
    TAX_TYPES: TAX_TYPES,
    PAY_PERIODS: PAY_PERIODS,
    WEEKS_PER_MONTH: WEEKS_PER_MONTH,
    num: num,
    clamp: clamp,
    roundTo: roundTo,
    floorTo: floorTo,
    earnedIncomeDeduction: earnedIncomeDeduction,
    progressiveTax: progressiveTax,
    incomeTaxKR: incomeTaxKR,
    wageKR: wageKR,
    loanKR: loanKR,
    savingsKR: savingsKR,
    cardTaxKR: cardTaxKR,
    rentCreditKR: rentCreditKR,
    eitcKR: eitcKR,
    RENT_CREDIT: RENT_CREDIT,
    EITC: EITC,
    compoundEN: compoundEN,
    loanEN: loanEN,
    salaryEN: salaryEN,
    freelanceEN: freelanceEN
  };
});
