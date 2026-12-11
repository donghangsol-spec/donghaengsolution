import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/payslip.js', import.meta.url), 'utf8'), ctx);
const P = ctx.DHPayslip;
const plain = v => JSON.parse(JSON.stringify(v));

// 첨부 급여대장의 홍세희 10월분 숫자
const hong = { employee_id: 'e1', payroll_type: '월급제', work_hours: 209, base_salary: 2300000, taxable_allowance: 200000, non_taxable_allowance: 200000, national_pension: 118750, health_insurance: 89870, long_term_care: 11800, employment_insurance: 22500, income_tax: 5680, local_income_tax: 560, other_deduction: 0, gross_pay: 2700000, total_deduction: 249160, net_pay: 2450840 };
assert.deepEqual(plain(P.totals(hong)), { gross: 2700000, deduct: 249160, net: 2450840, mismatch: false });
assert.deepEqual(plain(P.warnings(hong, { name: '홍세희' })), []);

// DB 합계가 없으면 직접 계산
const noTotals = { ...hong, gross_pay: null, total_deduction: null, net_pay: null };
assert.deepEqual(plain(P.totals(noTotals)), { gross: 2700000, deduct: 249160, net: 2450840, mismatch: false });

// 경고: 공제 0원 (스크린샷 상태), 시간제 빈칸, 합계 불일치
const zero = { employee_id: 'e1', payroll_type: '월급제', base_salary: 2300000, taxable_allowance: 200000, non_taxable_allowance: 200000, gross_pay: 2700000, total_deduction: 0, net_pay: 2700000 };
assert.match(P.warnings(zero, { name: '홍세희' })[0], /공제 금액이 모두 0원/);
assert.match(P.warnings({ payroll_type: '시간제', base_salary: 100000 }, {}).join(), /시간제인데/);
assert.match(P.warnings({ ...hong, gross_pay: 2600000 }, {}).join(), /합계가 항목 금액과 맞지 않습니다/);
assert.match(P.warnings(hong, undefined).join(), /직원 정보를 찾을 수 없습니다/);

// 계산방법
assert.equal(P.calcMethod({ payroll_type: '시간제', work_hours: 80, hourly_rate: 12500, base_salary: 1000000 }), '근무시간 80시간 × 시급 12,500원');
assert.match(P.calcMethod({ payroll_type: '시간제', work_hours: 80, hourly_rate: 12500, base_salary: 900000 }), /급여대장 기본급 900,000원/);
assert.equal(P.calcMethod({ payroll_type: '월급제', work_hours: 209 }), '월 기본급 (소정근로시간 209시간)');

// 지급일 기본값
assert.equal(P.defaultPayDate('2026-12'), '2027-01-10');
assert.equal(P.defaultPayDate('2027-01', 31), '2027-02-28');

// 문서
const emps = [{ id: 'e1', name: '홍세희', employee_no: '2026-001', birth_date: '1998-12-12', job_type: '사회복지사' }, { id: 'e2', name: '<김>', employee_no: 'E2' }];
const one = P.build({ entries: [hong], employees: emps, company: { name: '동행솔루션', business_registration_number: '378-08-03638' }, periodMonth: '2026-10', payDate: '2026-11-10', status: '확정' });
assert.match(one.html, /임 금 명 세 서/);
assert.match(one.html, /2026년 10월분 · 지급일 2026년 11월 10일/);
assert.match(one.html, /2,450,840원/);
assert.match(one.html, /월 기본급/);
assert.match(one.html, /1998년 12월 12일/);
assert.ok(!one.html.includes('확정 전 · 참고용'));
assert.deepEqual(plain(one.problems), []);
const all = P.build({ entries: [{ ...zero, employee_id: 'e2' }, hong], employees: emps, company: { name: '동행' }, periodMonth: '2026-12', payDate: '', status: '초안' });
assert.equal((all.html.match(/<section class="slip">/g) || []).length, 2);
assert.ok(all.html.indexOf('&lt;김&gt;') > 0 && !all.html.includes('<김>'));
assert.match(all.html, /확정 전 · 참고용/);
assert.equal(all.problems.length, 1);
assert.equal(all.problems[0].name, '<김>');

console.log('payslip tests passed');
