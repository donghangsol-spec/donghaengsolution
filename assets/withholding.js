// 4대보험(근로자 부담분)과 근로소득세·지방소득세 자동 계산 모듈
// - 소득세: 소득세법 시행령 [별표 2] 근로소득 간이세액표(2026. 3. 1. 이후 적용, assets/income-tax-table-2026.js)
// - 4대보험: 연도별 고시 요율. 금액은 10원 미만 버림(공단 고지 방식과 같음)
(function (root) {
  'use strict';

  // 연도별 근로자 부담 요율. 새 요율이 확정되면 이 표만 고치면 됩니다.
  const RATES = {
    2026: { pension: 0.0475, health: 0.03595, ltcOfHealth: 0.009448 / 0.0719, employment: 0.009, note: '' },
    // 2027: 국민연금 10%(근로자 5%), 건강보험 7.19% 동결, 장기요양 소득 대비 0.9994%(건강보험료의 13.90%).
    // 고용보험 근로자 1.0% 인상은 정부안(2026.9.1) 단계라 확정 전까지 0.9%로 둡니다.
    2027: { pension: 0.05, health: 0.03595, ltcOfHealth: 0.009994 / 0.0719, employment: 0.009, note: '고용보험 근로자 요율 1.0% 인상안은 아직 확정되지 않아 0.9%로 계산했습니다.' }
  };
  // 국민연금 기준소득월액 상·하한 (매년 7월 ~ 다음 해 6월)
  const PENSION_LIMITS = [
    { from: '2025-07', min: 400000, max: 6370000 },
    { from: '2026-07', min: 410000, max: 6590000 }
  ];
  const CHILD_CREDIT = n => n <= 0 ? 0 : n === 1 ? 20830 : n === 2 ? 45830 : 45830 + (n - 2) * 33330;

  // 부동소수 오차를 없앤 뒤 10원 미만 버림
  const floor10 = v => Math.floor(Math.round(Number(v || 0) * 1000) / 1000 / 10) * 10;
  const ageOn = (birth, ymd) => {
    const b = String(birth || '').match(/^(\d{4})-(\d{2})-(\d{2})/), t = String(ymd).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!b || !t) return null;
    return +t[1] - +b[1] - ((+t[2] * 100 + +t[3]) < (+b[2] * 100 + +b[3]) ? 1 : 0);
  };

  function ratesFor(periodMonth) {
    const y = +String(periodMonth).slice(0, 4), years = Object.keys(RATES).map(Number).sort();
    const use = RATES[y] ? y : (y > years[years.length - 1] ? years[years.length - 1] : years[0]);
    const notes = [];
    if (use !== y) notes.push(`${y}년 요율이 아직 등록되지 않아 ${use}년 요율로 계산했습니다.`);
    if (RATES[use].note) notes.push(RATES[use].note);
    const ym = String(periodMonth).slice(0, 7), lim = [...PENSION_LIMITS].reverse().find(l => ym >= l.from) || PENSION_LIMITS[0];
    const lastLim = PENSION_LIMITS[PENSION_LIMITS.length - 1];
    if (ym >= String(+lastLim.from.slice(0, 4) + 1) + '-07') notes.push('국민연금 기준소득월액 상·하한이 새로 고시되었는지 확인해 주세요.');
    return { year: use, ...RATES[use], pensionMin: lim.min, pensionMax: lim.max, notes };
  }

  function insurance(base, periodMonth, opts = {}) {
    const r = ratesFor(periodMonth), b = Math.max(0, Number(base || 0));
    const pensionBase = Math.min(r.pensionMax, Math.max(r.pensionMin, Math.floor(b / 1000) * 1000));
    const health = floor10(b * r.health);
    return {
      national_pension: opts.noPension || !b ? 0 : floor10(pensionBase * r.pension),
      health_insurance: health,
      long_term_care: floor10(health * r.ltcOfHealth),
      employment_insurance: opts.noEmployment ? 0 : floor10(b * r.employment),
      rates: r
    };
  }

  // 간이세액표 세액 (월급여액: 비과세·학자금 제외, 원 단위)
  function tableTax(monthly, family, table = root.DHTaxTable2026) {
    const k = Number(monthly || 0) / 1000, fam = Math.max(1, Math.floor(Number(family || 1)));
    const pick = vals => {
      if (fam <= 11) return vals[fam - 1];
      return Math.max(0, vals[10] - (vals[9] - vals[10]) * (fam - 11));
    };
    if (k < table.rows[0][0]) return 0;
    if (k < 10000) {
      const row = table.rows.find(r => k >= r[0] && k < r[1]);
      return row ? pick(row.slice(2)) : 0;
    }
    const base = pick(table.at10000), won = Number(monthly);
    let extra;
    if (won <= 10000000) extra = 0;
    else if (won <= 14000000) extra = (won - 10000000) * 0.98 * 0.35 + 25000;
    else if (won <= 28000000) extra = 1397000 + (won - 14000000) * 0.98 * 0.38;
    else if (won <= 30000000) extra = 6610600 + (won - 28000000) * 0.98 * 0.40;
    else if (won <= 45000000) extra = 7394600 + (won - 30000000) * 0.40;
    else if (won <= 87000000) extra = 13394600 + (won - 45000000) * 0.42;
    else extra = 31034600 + (won - 87000000) * 0.45;
    return floor10(base + extra);
  }

  // 근로소득세: 간이세액표 → 8~20세 자녀 공제 → 원천징수 비율(80/100/120%) → 중소기업 취업자 감면율
  function incomeTax(monthly, s = {}) {
    let tax = tableTax(monthly, s.family || 1);
    tax = Math.max(0, tax - CHILD_CREDIT(Math.max(0, Math.floor(Number(s.children || 0)))));
    tax = floor10(tax * (Number(s.ratio || 100) / 100));
    if (s.reduction) tax = floor10(tax * (1 - Number(s.reduction) / 100));
    return { income_tax: tax, local_income_tax: floor10(tax * 0.1) };
  }

  // 급여대장 한 줄의 공제액 계산
  function deductions(entry, employee = {}, periodMonth, opts = {}) {
    const notes = [], gross = ['base_salary', 'taxable_allowance', 'non_taxable_allowance'].reduce((s, k) => s + Number(entry[k] || 0), 0);
    const taxable = gross - Number(entry.non_taxable_allowance || 0);
    const useRemun = opts.useRemuneration && Number(employee.monthly_remuneration) > 0;
    const base = useRemun ? Number(employee.monthly_remuneration) : taxable;
    if (opts.useRemuneration && !useRemun) notes.push('보험 보수월액이 없어 이번 달 과세급여로 계산했습니다.');
    const age = ageOn(employee.birth_date, String(periodMonth).slice(0, 7) + '-01');
    const noPension = age !== null && age >= 60;
    if (noPension) notes.push('만 60세 이상이라 국민연금을 0원으로 계산했습니다(임의계속가입이면 직접 입력).');
    if (age !== null && age >= 65) notes.push('만 65세 이상 고용보험 적용 여부를 확인해 주세요.');
    if (age === null) notes.push('생년월일이 없어 국민연금 연령 조건을 확인하지 못했습니다.');
    const ins = insurance(base, periodMonth, { noPension });
    const tax = incomeTax(taxable, { family: employee.tax_family_count, children: employee.tax_child_count, ratio: employee.tax_withholding_ratio, reduction: employee.tax_reduction_rate });
    if (String(periodMonth).slice(0, 7) < '2026-03') notes.push('2026년 3월 이전 귀속분은 이전 간이세액표 대상이니 소득세를 확인해 주세요.');
    return {
      values: { national_pension: ins.national_pension, health_insurance: ins.health_insurance, long_term_care: ins.long_term_care, employment_insurance: ins.employment_insurance, income_tax: tax.income_tax, local_income_tax: tax.local_income_tax },
      base, taxable, notes, rateNotes: ins.rates.notes
    };
  }

  root.DHWithholding = { RATES, PENSION_LIMITS, CHILD_CREDIT, floor10, ratesFor, insurance, tableTax, incomeTax, deductions };
})(typeof globalThis !== 'undefined' ? globalThis : this);
