import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/income-tax-table-2026.js', import.meta.url), 'utf8'), ctx);
runInNewContext(readFileSync(new URL('../assets/withholding.js', import.meta.url), 'utf8'), ctx);
const W = ctx.DHWithholding;
const plain = v => JSON.parse(JSON.stringify(v));

// 간이세액표: 국세청 공개 예시와 같은 값
assert.equal(W.tableTax(3510000, 1), 127220);
assert.equal(W.tableTax(3500000, 4), 49340);
assert.equal(W.tableTax(3519999, 6), 32380);
assert.equal(W.tableTax(2035000, 1), 20490);
assert.equal(W.tableTax(2500000, 1), 35600);
assert.equal(W.tableTax(1775000, 3), 2030);
assert.equal(W.tableTax(1775000, 4), 0, "'-'는 0원");
assert.equal(W.tableTax(769999, 1), 0, '표 시작(770천원) 미만');
assert.equal(W.tableTax(9990000, 2), 1428170);
assert.equal(W.tableTax(10000000, 1), 1507400);
// 1,000만원 초과: (1,000만원 세액) + 초과분×98%×35% + 25,000원
assert.equal(W.tableTax(12000000, 1), 1507400 + Math.floor((2000000 * 0.98 * 0.35 + 25000) / 10) * 10);
// 공제대상가족 11명 초과
assert.equal(W.tableTax(3510000, 12), 10640 - (14010 - 10640));

// 8~20세 자녀 공제 (국세청 사례: 3,500천원, 가족 4명, 자녀 2명 → 49,340 - 45,830 = 3,510)
assert.deepEqual(plain(W.incomeTax(3500000, { family: 4, children: 2 })), { income_tax: 3510, local_income_tax: 350 });
assert.equal(W.incomeTax(2035000, { family: 4, children: 3 }).income_tax, 0, '음수면 0원');
assert.equal(W.CHILD_CREDIT(3), 45830 + 33330);
// 원천징수 비율, 감면
assert.equal(W.incomeTax(2500000, { ratio: 80 }).income_tax, 28480);
assert.equal(W.incomeTax(2500000, { ratio: 120 }).income_tax, 42720);
assert.equal(W.incomeTax(2500000, { reduction: 90 }).income_tax, 3560);
assert.equal(W.incomeTax(2500000, {}).local_income_tax, 3560);

// 4대보험: 첨부하신 10월 급여대장과 같은 값 (2026년)
const ins = b => { const x = plain(W.insurance(b, '2026-10')); delete x.rates; return x; };
assert.deepEqual(ins(2500000), { national_pension: 118750, health_insurance: 89870, long_term_care: 11800, employment_insurance: 22500 });
assert.deepEqual(ins(800000), { national_pension: 38000, health_insurance: 28760, long_term_care: 3770, employment_insurance: 7200 });
assert.deepEqual(ins(2000000), { national_pension: 95000, health_insurance: 71900, long_term_care: 9440, employment_insurance: 18000 });
// 국민연금 상·하한과 천원 미만 버림
assert.equal(ins(300000).national_pension, Math.floor(410000 * 0.0475 / 10) * 10);
assert.equal(ins(9000000).national_pension, Math.floor(6590000 * 0.0475 / 10) * 10);
assert.equal(W.insurance(300000, '2026-05').national_pension, 19000, '2026년 6월까지 하한 40만원');
assert.equal(ins(2500999).national_pension, 118750);
// 2027년: 국민연금 5%, 장기요양 13.90%
const y27 = W.insurance(3000000, '2027-01');
assert.equal(y27.national_pension, 150000);
assert.equal(y27.health_insurance, 107850);
assert.equal(y27.long_term_care, Math.floor(107850 * (0.009994 / 0.0719) / 10) * 10);
assert.ok(Math.abs(0.009994 / 0.0719 - 0.139) < 0.0001);
assert.match(y27.rates.notes.join(), /고용보험/);
assert.match(W.ratesFor('2028-01').notes.join(), /2028년 요율이 아직 등록되지 않아 2027년/);
assert.match(W.ratesFor('2027-07').notes.join(), /상·하한/);

// 급여대장 한 줄 전체
const hong = { base_salary: 2300000, taxable_allowance: 200000, non_taxable_allowance: 200000 };
const d = plain(W.deductions(hong, { birth_date: '1998-12-12', monthly_remuneration: 2700000 }, '2026-12'));
assert.deepEqual(d.values, { national_pension: 118750, health_insurance: 89870, long_term_care: 11800, employment_insurance: 22500, income_tax: 35600, local_income_tax: 3560 });
assert.equal(d.taxable, 2500000);
const byRemun = plain(W.deductions(hong, { birth_date: '1998-12-12', monthly_remuneration: 2700000 }, '2026-12', { useRemuneration: true }));
assert.equal(byRemun.values.health_insurance, 97060);
assert.equal(byRemun.values.income_tax, 35600, '소득세는 항상 과세급여 기준');
const old = plain(W.deductions({ base_salary: 2000000 }, { birth_date: '1960-01-01' }, '2026-12'));
assert.equal(old.values.national_pension, 0);
assert.match(old.notes.join(), /60세 이상/);
assert.match(plain(W.deductions({ base_salary: 2000000 }, {}, '2026-12')).notes.join(), /생년월일이 없어/);

console.log('withholding tests passed');
