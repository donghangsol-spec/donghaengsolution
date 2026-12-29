import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/ltc-fee.js', import.meta.url), 'utf8'), ctx);
const F = ctx.DHLtcFee, J = v => JSON.parse(JSON.stringify(v));
assert.equal(F.base('방문요양', 180, '2026-12-01').fee, 57020); assert.equal(F.base('방문요양', 179, '2026-12-01').fee, 50640);
assert.equal(F.base('방문요양', 180, '2027-01-04').fee, 59190); assert.equal(F.base('방문요양', 300, '2026-12-01').fee, 70080); assert.equal(F.base('방문요양', 20, '2026-12-01').fee, 0);
assert.equal(F.base('방문간호', 45, '2027-03-02').est, true);
assert.ok(F.isHoliday('2026-12-27')); assert.ok(F.isHoliday('2026-12-25')); assert.ok(!F.isHoliday('2026-12-24'));
// 평일 09~12시: 가산 없음
let c = J(F.visitCost({ service_date: '2026-12-01', start_time: '09:00', end_time: '12:00', service_type: '방문요양' })); assert.equal(c.total, 57020);
// 18:30~21:20(170분, 150분 수가) 야간 170분 → 50640×0.2 = 10128 → 10120
c = J(F.visitCost({ service_date: '2026-12-01', start_time: '18:30', end_time: '21:20', service_type: '방문요양' })); assert.equal(c.recog, 150); assert.equal(c.night, 10120); assert.equal(c.total, 60760);
// 21:00~23:00 (120분): 야간 60분 20%, 심야 60분 30%
c = J(F.visitCost({ service_date: '2026-12-01', start_time: '21:00', end_time: '23:00', service_type: '방문요양' })); assert.equal(c.night, 4340); assert.equal(c.deep, 6510);
// 일요일 09~12: 휴일 30%
c = J(F.visitCost({ service_date: '2026-12-27', start_time: '09:00', end_time: '12:00', service_type: '방문요양' })); assert.equal(c.holi, 17100);
const sch = Array.from({ length: 30 }, (_, i) => ({ service_date: `2026-12-${String(i + 1).padStart(2, '0')}`, start_time: '09:00', end_time: '12:00', service_type: '방문요양' })).filter(s => new Date(s.service_date).getDay() % 6);
const m = J(F.month({ care_grade: '5등급', copay_rate: 15 }, sch, '2026-12'));
assert.equal(m.days.length, sch.length); assert.equal(m.limit, 1208900); assert.ok(m.over > 0); assert.ok(m.left < 0);
assert.ok(Math.abs(m.copay - (Math.floor(1208900 * 0.15) + m.over)) <= m.days.length * 10, String(m.copay));
const m0 = J(F.month({ care_grade: '1등급', copay_rate: 0 }, sch.slice(0, 3), '2026-12')); assert.equal(m0.copay, 0); assert.equal(m0.by['요양'].count, 3);
assert.equal(J(F.limitOf('3등급', '2027-01')).est, true); assert.equal(J(F.limitOf('1등급', '2027-01')).value, 2891400);
assert.ok(F.sheet({ name: '<강>' }, m0, '2026-12', '', () => '').includes('&lt;강&gt;'));
console.log('ltc-fee ok');
const ctx2 = {};
runInNewContext(readFileSync(new URL('../assets/rfid-check.js', import.meta.url), 'utf8'), ctx2);
const rows = [['공단 일정계획'], ['수급자명', '급여종류', '급여제공일자', '시작시간', '종료시간', '급여비용'], ['홍길동', '방문요양', '2026-12-01', '09:00', '12:00', 57020], ['홍길동', '방문요양', '2026-12-02', '09:30', '12:00', 50640], ['홍길동', '방문요양', '2026-12-04', '09:00', '12:00', 57020], ['', '', '', '', '', '']];
const det = F.nhisDetect(rows); assert.equal(det.row, 1);
const plan = J(F.nhisRows(rows, det, ctx2.DHRfid)); assert.equal(plan.length, 3); assert.equal(plan[1].start, '09:30'); assert.equal(plan[0].amount, 57020);
assert.equal(F.nhisDetect([['아무거나'], ['a', 'b']]), null);
const ours = ['01', '02', '03'].map(d => ({ id: d, service_date: '2026-12-' + d, start_time: '09:00', end_time: '12:00', service_type: '방문요양' }));
const cmp = J(F.compareNhis(ours, plan, [{ date: '2026-12-01', start: '09:05', end: '12:00', amount: 57020 }], '2026-12'));
assert.deepEqual(cmp.map(x => x.state), ['billed', 'diff', 'noPlan', 'nhisOnly']);
console.log('ltc-fee nhis ok');
