import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/certificates.js', import.meta.url), 'utf8'), ctx);
const C = ctx.DHCertificates;
const plain = v => JSON.parse(JSON.stringify(v));

// 날짜 계산 (말일 보정)
assert.equal(C.addMonths('2026-01-31', 1), '2026-02-28');
assert.equal(C.addYears('2024-02-29', 1), '2025-02-28');
assert.equal(C.addDays('2026-12-31', 1), '2027-01-01');

// 근속기간 (시작일·종료일 포함)
assert.equal(C.serviceLength('2026-09-02', '2026-09-02').text, '1일');
assert.equal(C.serviceLength('2026-01-01', '2026-12-31').text, '1년');
assert.equal(C.serviceLength('2026-09-02', '2026-12-08').text, '3개월 7일');
assert.equal(C.serviceLength('2020-03-19', '2026-12-08').text, '6년 8개월 20일');
assert.equal(C.serviceLength('2026-09-02', '2026-12-08').totalDays, 98);
assert.equal(C.serviceLength('2026-12-09', '2026-12-08'), null);

// 연차 발생 (근로기준법 제60조)
const leave = (h, r) => plain(C.annualLeave(h, r));
assert.deepEqual([leave('2026-09-02', '2026-09-30').days, leave('2026-09-02', '2026-10-02').days, leave('2026-09-02', '2026-12-08').days], [0, 1, 3]);
assert.equal(leave('2025-01-01', '2025-12-31').days, 11, '1년 미만 최대 11일');
const y1 = leave('2025-09-02', '2026-12-08');
assert.deepEqual([y1.days, y1.start, y1.end], [15, '2026-09-02', '2027-09-01']);
assert.equal(leave('2023-01-01', '2026-01-01').days, 16, '3년차부터 가산');
assert.equal(leave('2021-01-01', '2026-01-01').days, 17);
assert.equal(leave('1990-01-01', '2026-01-01').days, 25, '최대 25일');
assert.equal(C.annualLeave('2027-01-01', '2026-12-08'), null);

// 연차 사용 내역 입력
const used = plain(C.parseLeaveLines('2026-10-02\n2026-11-03 0.5 병원\n\n2026-10-20~2026-10-21 가족행사\n2025-01-01\n엉터리', { start: '2026-09-02', end: '2027-09-01' }));
assert.equal(used.total, 4.5);
assert.deepEqual(used.items.map(x => x.from), ['2025-01-01', '2026-10-02', '2026-10-20', '2026-11-03']);
assert.equal(used.items[2].note, '가족행사');
assert.equal(used.errors.length, 2);
assert.match(used.errors.join(), /기준기간 밖/);
assert.match(used.errors.join(), /엉터리/);

// 원천징수부 월별 합계 (첨부 급여대장의 홍세희 10월분 숫자)
const L = plain(C.withholdingLedger([
  { period_month: '2026-10-01', status: '확정', gross_pay: 2700000, non_taxable_allowance: 200000, national_pension: 118750, health_insurance: 89870, long_term_care: 11800, employment_insurance: 22500, income_tax: 5680, local_income_tax: 560 },
  { period_month: '2026-11-01', status: '초안', gross_pay: 2700000, non_taxable_allowance: 200000, income_tax: 5680, local_income_tax: 560 }
]));
assert.deepEqual(L.lines.map(l => l.month), [10, 11]);
assert.equal(L.lines[0].taxable, 2500000);
assert.equal(L.lines[0].health, 101670);
assert.equal(L.total.gross_pay, 5400000);
assert.equal(L.total.income_tax, 11360);
assert.deepEqual(L.unconfirmed, [11]);

// 문서 만들기: 특수문자 처리, 주민등록번호 없음
const base = { issueDate: '2026-12-08', purpose: '은행 제출', company: { name: '동행솔루션', bizNo: '378-08-03638', representative: '대표', address: '대전' }, employee: { id: 'abc', name: '<b>홍세희</b>', employee_no: '2026-001', birth_date: '1998-12-12', hire_date: '2026-09-02', employment_type: '정규직' }, dept: '회계팀', position: '회계실장', duty: '회계' };
const emp = C.build('employment', base);
assert.match(emp, /재 직 증 명 서/);
assert.match(emp, /2026년 9월 2일 ~ 현재 \(3개월 7일\)/);
assert.match(emp, /발급번호: EMP-20261208-2026-001/);
assert.ok(!emp.includes('<b>홍세희</b>') && emp.includes('&lt;b&gt;홍세희'));
assert.ok(!/주민/.test(emp));
const career = C.build('career', { ...base, employee: { ...base.employee, termination_date: '2026-11-30' } });
assert.match(career, /2026년 9월 2일 ~ 2026년 11월 30일 \(2개월 29일\)/);
assert.match(career, /근무하였음을/);
const wht = C.build('withholding', { ...base, year: 2026, ledger: L });
assert.match(wht, /5,400,000/);
assert.match(wht, /확정 전 급여대장이 포함/);
assert.match(wht, /원천징수영수증」\(연말정산 결과\)과 다릅니다/);
const lv = C.build('leave', { ...base, leave: C.annualLeave('2026-09-02', '2026-12-08'), used: C.parseLeaveLines('2026-10-02', { start: '2026-09-02', end: '2027-09-01' }) });
assert.match(lv, /발생일수<\/th><td>3일/);
assert.match(lv, /잔여일수<\/th><td colspan="3">2일/);

// 근로계약서
assert.equal(C.contractKind('계약직'), 'fixed');
assert.equal(C.contractKind('단시간근로자'), 'part');
assert.equal(C.contractKind('정규직'), 'regular');
const W = c => plain(C.contractWarnings(c));
assert.deepEqual(W({ kind: 'regular', start: '2026-09-02', payType: '월급제', wage: 2156880, weeklyHours: 40 }), []);
assert.match(W({ kind: 'regular', start: '2026-09-02', payType: '월급제', wage: 2000000, weeklyHours: 40 })[0], /2,156,880/);
assert.match(W({ kind: 'part', start: '2026-09-02', payType: '시간제', wage: 10000 })[0], /10,320/);
assert.deepEqual(W({ kind: 'part', start: '2026-09-02', payType: '시간제', wage: 13000 }), []);
assert.match(W({ kind: 'fixed', start: '2026-09-02' })[0], /종료일/);
assert.match(W({ kind: 'part', start: '2027-01-01', payType: '시간제', wage: 10500 })[0], /2027년 최저임금\(10,700원\)/);
assert.match(W({ kind: 'regular', start: '2027-03-01', payType: '월급제', wage: 2200000, weeklyHours: 40 })[0], /2,236,300/);
assert.deepEqual(W({ kind: 'regular', start: '2027-03-01', payType: '월급제', wage: 2236300, weeklyHours: 40 }), []);
assert.deepEqual(W({ kind: 'regular', start: '2028-01-01', payType: '시간제', wage: 5000 }), [], '고시 전 연도는 비교하지 않음');
const con = C.build('contract', { ...base, contract: { kind: 'fixed', start: '2026-09-02', end: '2027-09-01', place: '본사', duty: '회계', workStart: '09:00', workEnd: '18:00', breakStart: '12:00', breakEnd: '13:00', workDays: '5', weeklyHoliday: '일', payType: '월급제', wage: 2500000, payDay: '10', insurance: { employment: true, accident: true, pension: true, health: true }, signDate: '2026-09-02' } });
assert.match(con, /표준근로계약서\(기간제\)/);
assert.match(con, /2026년 9월 2일<\/b>부터 <b>2027년 9월 1일<\/b>까지/);
assert.match(con, /2,500,000/);
assert.match(con, /☑ 고용보험 ☑ 산재보험 ☑ 국민연금 ☑ 건강보험/);
assert.ok(!/발급번호/.test(con));
const blank = C.build('contract', { company: { name: '동행솔루션' }, employee: null, contract: { kind: 'regular', insurance: {} } });
assert.match(blank, /표준근로계약서<\/h1>/);
assert.match(blank, /class="blank"/);
assert.match(blank, /☐ 고용보험/);
assert.match(blank, /상여금: 있음 \(/);
assert.match(con, /상여금: 없음/);

console.log('certificates tests passed');
