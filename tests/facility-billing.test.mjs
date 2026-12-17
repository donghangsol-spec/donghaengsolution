import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
for (const f of ['facility-records.js', 'facility-billing.js']) runInNewContext(readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'), ctx);
const B = ctx.DHFacilityBilling;
const plain = v => JSON.parse(JSON.stringify(v));
const S = { grade1: 93070, grade2: 86340, grade3_5: 81540, meal_per_meal: 3000, snack_per_day: 1500 };

assert.equal(B.floor10(509397), 509390);
assert.equal(B.rateFor('1등급', S), 93070);
assert.equal(B.rateFor('2등급', S), 86340);
assert.equal(B.rateFor('4등급', S), 81540);
assert.equal(B.rateFor('인지지원등급', S), 0);

const R = { id: 'r1', care_grade: '2등급', copay_rate: 20, admission_date: '2026-11-01' };
// 외박 12/10 10시 ~ 12/13 15시 → 11·12일 종일 (2일)
const ev = [{ recipient_id: 'r1', kind: '외박', status: '완료', start_at: '2026-12-10T10:00:00+09:00', end_at: '2026-12-13T15:00:00+09:00' },
  { recipient_id: 'r1', kind: '외출', status: '완료', start_at: '2026-12-05T10:00:00+09:00', end_at: '2026-12-05T15:00:00+09:00' },
  { recipient_id: 'r1', kind: '외박', status: '취소', start_at: '2026-12-20T10:00:00+09:00', end_at: '2026-12-25T15:00:00+09:00' }];
let sp = plain(B.splitDays(R, '2026-12', ev));
assert.deepEqual([sp.stay.length, sp.full.length, sp.half], [31, 29, ['2026-12-11', '2026-12-12']]);

// 중간 입소·퇴소
sp = plain(B.splitDays({ ...R, admission_date: '2026-12-15', discharge_date: '2026-12-20' }, '2026-12', []));
assert.equal(sp.stay.length, 6, '입소일·퇴소일 모두 포함');
assert.equal(plain(B.splitDays({ ...R, admission_date: '2027-01-02' }, '2026-12', [])).stay.length, 0);

// 1회 10일 한도: 11/25 입원 시작(복귀 미정) → 11/26부터 종일, 12월엔 이미 5일 사용 → 12/1~5만 50%, 나머지 초과
const hosp = [{ recipient_id: 'r1', kind: '입원', status: '진행중', start_at: '2026-11-25T09:00:00+09:00', end_at: null }];
sp = plain(B.splitDays(R, '2026-12', hosp));
assert.equal(sp.half.length, 5);
assert.equal(sp.excess.length, 26);
assert.equal(sp.full.length, 0);

// 월 15일 한도: 외박 두 번 각 9일 종일 → 18일 중 15일만
const two = [{ recipient_id: 'r1', kind: '외박', status: '완료', start_at: '2026-12-01T09:00:00+09:00', end_at: '2026-12-11T09:00:00+09:00' },
  { recipient_id: 'r1', kind: '외박', status: '완료', start_at: '2026-12-15T09:00:00+09:00', end_at: '2026-12-25T09:00:00+09:00' }];
sp = plain(B.splitDays(R, '2026-12', two));
assert.equal(sp.half.length + sp.excess.length, 18);
assert.equal(sp.half.length, 15);
assert.equal(sp.excess.length, 3);

// 식사 횟수 (금식 제외)
const recs = [{ recipient_id: 'r1', record_date: '2026-12-01', meal_breakfast: '밥/전량', meal_lunch: '금식', meal_dinner: '죽/1/2이상' },
  { recipient_id: 'r1', record_date: '2026-12-02', meal_breakfast: '밥/거부' }, { recipient_id: 'r2', record_date: '2026-12-02', meal_breakfast: '밥/전량' },
  { recipient_id: 'r1', record_date: '2026-11-30', meal_breakfast: '밥/전량' }];
assert.equal(B.mealCount(recs, 'r1', '2026-12'), 3);

// 명세서 계산
const c = plain(B.computeBill({ resident: R, ym: '2026-12', events: ev, records: recs, settings: S }));
assert.equal(c.row.daily_rate, 86340);
assert.equal(c.row.care_total, 86340 * 29 + 86340);           // 29일 + 50%×2일
assert.equal(c.row.copay_amount, B.floor10(c.row.care_total * 0.2));
assert.equal(c.row.copay_amount + c.row.nhis_amount, c.row.care_total);
assert.equal(c.row.meal_amount, 9000);
assert.equal(c.row.snack_amount, 29 * 1500);
assert.equal(c.row.total_due, c.row.copay_amount + 9000 + 29 * 1500);
assert.equal(c.warnings.length, 0);

const c2 = plain(B.computeBill({ resident: { ...R, copay_rate: 15, care_grade: null }, ym: '2026-12', events: [], records: [], settings: null }));
assert.ok(c2.warnings.some(w => w.includes('수가가 등록')));
assert.ok(c2.warnings.some(w => w.includes('15%')));
assert.equal(c2.row.total_due, 0);
const c3 = plain(B.computeBill({ resident: { ...R, copay_rate: 8 }, ym: '2026-12', events: hosp, records: [], settings: S, keep: { haircut_amount: 10000, other_note: '물품' } }));
assert.ok(c3.warnings.some(w => w.includes('산정 한도')));
assert.ok(c3.warnings.some(w => w.includes('식사 기록이 없어')));
assert.equal(c3.row.haircut_amount, 10000);
assert.equal(c3.row.total_due, c3.row.copay_amount + 10000);

// 고친 값 재계산
const e = plain(B.recompute({ ...c.row, full_days: 30, half_days: 1, room_amount: 50000 }));
assert.equal(e.care_total, 86340 * 30 + 43170);
assert.equal(e.total_due, e.copay_amount + e.meal_amount + e.snack_amount + 50000);

// 수납
const pays = [{ bill_id: 'b1', amount: 300000 }, { bill_id: 'b1', amount: 100000 }, { bill_id: 'b2', amount: 5 }];
const L = plain(B.ledger([{ id: 'b1', total_due: 400000 }, { id: 'b2', total_due: 10 }, { id: 'b3', total_due: 1 }, { id: 'b4', total_due: 0 }], [...pays, { bill_id: 'b4', amount: 10 }]));
assert.deepEqual(L.map(x => x.state), ['완납', '일부 납부', '미납', '초과 납부']);
assert.equal(L[1].unpaid, 5);

const html = B.buildStatements([{ bill: { ...c.row, ym: '2026-12', note: '<비고>' }, resident: { name: '가상', recognition_no: 'L000' }, paid: 100000, split: B.splitDays(R, '2026-12', ev), facilityName: '테스트요양원', issued: '2027. 1. 5.' }]);
assert.ok(html.includes('장기요양급여비용 명세서'));
assert.ok(html.includes('&lt;비고&gt;'));
assert.ok(html.includes('외박·입원일: 11, 12일'));
assert.ok(html.includes(B.won(c.row.total_due - 100000)));
const led = B.buildLedger({ ym: '2026-12', facilityName: 'x', rows: [{ name: '가상', bill: c.row, paid: 0, unpaid: c.row.total_due, state: '미납' }] });
assert.ok(led.includes('수납대장') && led.includes('미납'));
console.log('facility-billing tests passed');
