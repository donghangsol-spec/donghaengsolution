import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/care.js', import.meta.url), 'utf8'), ctx);
const C = ctx.DHCare;
const plain = v => JSON.parse(JSON.stringify(v));

// 달력
assert.deepEqual(plain(C.monthRange('2026-12')), { from: '2026-12-01', to: '2026-12-31' });
assert.equal(C.monthDays('2027-02').length, 28);
assert.equal(C.monthDays('2028-02').length, 29);
assert.equal(C.shiftMonth('2026-12', 1), '2027-01');
assert.equal(C.shiftMonth('2027-01', -1), '2026-12');
const weeks = plain(C.calendarWeeks('2026-12'));
assert.equal(weeks[0][2].date, '2026-12-01', '2026-12-01은 화요일');
assert.equal(weeks[0][0], null);
assert.ok(weeks.every(w => w.length === 7));

// 시간
assert.equal(C.minutes('09:30'), 570);
assert.equal(C.minutes('24:00'), 1440);
assert.equal(C.minutes('25:00'), null);
assert.equal(C.duration('09:00', '12:00'), 180);
assert.equal(C.duration('22:00', '24:00'), 120);
assert.equal(C.duration('12:00', '09:00'), null);
assert.equal(C.hm(210), '3시간 30분');
assert.equal(C.hm(180), '3시간');

// 요일 일괄 배정: 2026년 12월 월·수·금
const mwf = plain(C.datesForWeekdays('2026-12', [1, 3, 5]));
assert.equal(mwf.length, 13);
assert.equal(mwf[0], '2026-12-02');
assert.deepEqual(plain(C.datesForWeekdays('2026-12', [1], { from: '2026-12-15' })), ['2026-12-21', '2026-12-28']);

// 겹침 검사
const saved = [
  { id: 's1', recipient_id: 'r2', caregiver_id: 'cg1', service_date: '2026-12-14', start_time: '09:00:00', end_time: '12:00:00' },
  { id: 's2', recipient_id: 'r1', caregiver_id: 'cg2', service_date: '2026-12-15', start_time: '14:00:00', end_time: '16:00:00' }
];
const items = [
  { recipient_id: 'r1', caregiver_id: 'cg1', service_date: '2026-12-14', start_time: '11:00', end_time: '13:00' },
  { recipient_id: 'r1', caregiver_id: 'cg1', service_date: '2026-12-14', start_time: '12:00', end_time: '14:00' },
  { recipient_id: 'r1', caregiver_id: 'cg3', service_date: '2026-12-15', start_time: '15:00', end_time: '17:00' },
  { recipient_id: 'r1', caregiver_id: 'cg3', service_date: '2026-12-16', start_time: '09:00', end_time: '10:00' }
];
const hits = plain(C.findConflicts(items, saved));
assert.equal(hits[0][0].kind, 'caregiver', '요양보호사 이중 배정');
assert.equal(hits[0][0].with.id, 's1');
assert.equal(hits[0].length, 2, '저장된 일정 + 같은 배정 묶음 안의 겹침');
assert.equal(hits[1].length, 1, '12:00 끝과 12:00 시작은 겹치지 않음');
assert.equal(hits[2][0].kind, 'recipient', '같은 수급자 시간 중복');
assert.deepEqual(hits[3], []);
assert.deepEqual(plain(C.findConflicts([{ ...saved[0] }], saved)), [[]], '자기 자신은 제외');

// 월 요약
const sum = plain(C.summarize([
  { service_type: '방문요양', caregiver_id: 'cg1', service_date: '2026-12-14', start_time: '09:00', end_time: '12:00', status: '확정' },
  { service_type: '방문요양', caregiver_id: 'cg1', service_date: '2026-12-14', start_time: '14:00', end_time: '15:30', status: '예정' },
  { service_type: '방문목욕', caregiver_id: 'cg2', service_date: '2026-12-16', start_time: '10:00', end_time: '11:00', status: '확정' }
]));
assert.equal(sum.count, 3);
assert.equal(sum.minutes, 330);
assert.equal(sum.dayCount, 2);
assert.equal(sum.byService['방문요양'].minutes, 270);
assert.equal(sum.byCaregiver.cg1.count, 2);
assert.equal(sum.allConfirmed, false);

// 나이, 인정기간
assert.equal(C.age('1940-12-11', '2026-12-10'), 85);
assert.equal(C.age('1940-12-10', '2026-12-10'), 86);
assert.equal(C.daysLeft('2026-12-31', '2026-12-10'), 21);
assert.equal(C.daysLeft('2026-12-01', '2026-12-10'), -9);
assert.equal(C.daysLeft('', '2026-12-10'), null);

// 직종별 업무 문구
assert.match(C.JOB_DUTIES['요양보호사'], /신체활동/);

// 일정표 출력: 특수문자 처리, 합계
const doc = C.printDoc({ recipient: { name: '<가상>', care_grade: '3등급', copay_rate: 15 }, ym: '2026-12', company: { name: '동행' },
  schedules: [{ service_date: '2026-12-14', start_time: '09:00:00', end_time: '12:00:00', service_type: '방문요양', caregiver_id: 'cg1', note: '병원 동행' }],
  caregiverName: id => ({ cg1: '김요양' }[id]) });
assert.match(doc, /2026년 12월 급여제공 일정표/);
assert.match(doc, /09:00~12:00 방문요양<br>김요양 · 병원 동행/);
assert.match(doc, /합계: 1회 · 1일 · 3시간/);
assert.ok(doc.includes('&lt;가상&gt;') && !doc.includes('<가상>'));
const list = C.printDoc({ recipient: { name: '가' }, ym: '2026-12', schedules: [], layout: 'list' });
assert.match(list, /배정된 일정이 없습니다/);
assert.match(list, /A4 portrait/);

console.log('care tests passed');
