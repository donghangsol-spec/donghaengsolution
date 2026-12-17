import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/facility.js', import.meta.url), 'utf8'), ctx);
const F = ctx.DHFacility;
const plain = v => JSON.parse(JSON.stringify(v));
const today = '2026-12-17';
const R = { id: 'r1', care_setting: '시설', status: '이용중', admission_date: '2026-06-01', recognition_end: '2027-02-28' };

// 날짜
assert.equal(F.addMonths('2026-08-31', 6), '2027-02-28');
assert.equal(F.addDays('2026-12-01', 180), '2027-05-30');
assert.equal(F.status('2026-12-16', today), 'overdue');
assert.equal(F.status('2026-12-31', today), 'soon');
assert.equal(F.status('2027-01-01', today), 'ok');

// 입소 여부
assert.equal(F.isResident(R, today), true);
assert.equal(F.isResident({ ...R, care_setting: '재가' }, today), false);
assert.equal(F.isResident({ ...R, discharge_date: '2026-12-01' }, today), false);
assert.equal(F.isResident({ ...R, discharge_date: '2026-12-17' }, today), true, '퇴소 당일까지는 입소 중');
assert.equal(F.isResident({ ...R, admission_date: '2026-12-20' }, today), false);

// 평가: 기록 없음 → 입소일까지 초기 평가(이미 지남)
let n = plain(F.nextAssessment(R, '욕구사정', [], today));
assert.deepEqual([n.due, n.status, n.reason], ['2026-06-01', 'overdue', '초기 평가(입소일까지)']);
// 반기 정기
n = plain(F.nextAssessment(R, '욕구사정', [{ recipient_id: 'r1', kind: '욕구사정', assessed_on: '2026-06-01' }, { recipient_id: 'r1', kind: '욕구사정', assessed_on: '2026-11-20' }], today));
assert.deepEqual([n.due, n.months, n.lateInitial], ['2027-05-20', 6, false]);
// 초기 평가를 입소 후에 함
n = plain(F.nextAssessment(R, '낙상위험도', [{ recipient_id: 'r1', kind: '낙상위험도', assessed_on: '2026-06-05' }], today));
assert.equal(n.lateInitial, true);
assert.equal(n.due, '2026-12-05');
// 욕창 18점 이하 → 분기, 19점 → 반기
n = plain(F.nextAssessment(R, '욕창위험도', [{ recipient_id: 'r1', kind: '욕창위험도', assessed_on: '2026-10-01', score: 18 }], today));
assert.deepEqual([n.due, n.months], ['2027-01-01', 3]);
assert.match(n.reason, /18점 이하/);
n = plain(F.nextAssessment(R, '욕창위험도', [{ recipient_id: 'r1', kind: '욕창위험도', assessed_on: '2026-10-01', score: 19 }], today));
assert.deepEqual([n.due, n.months], ['2027-04-01', 6]);
// 다른 사람 기록은 무시
n = plain(F.nextAssessment(R, '욕구사정', [{ recipient_id: 'r2', kind: '욕구사정', assessed_on: '2026-12-01' }], today));
assert.equal(n.last, null);

// 급여제공계획
let p = plain(F.planStatus(R, [], today));
assert.deepEqual([p.due, p.status], ['2026-06-01', 'overdue']);
p = plain(F.planStatus(R, [{ recipient_id: 'r1', plan_date: '2026-06-01', guardian_explained_on: '2026-06-02', guardian_signed: true, nhis_notified_on: '2026-06-03' }, { recipient_id: 'r1', plan_date: '2026-12-01', guardian_signed: false }], today));
assert.equal(p.due, '2027-06-01');
assert.deepEqual(p.missing, ['보호자 설명', '보호자 서명', '공단 통보']);
assert.deepEqual(p.evals.map(e => e.date), ['2027-05-30', '2027-11-26']);

// 등급 만료
assert.equal(F.gradeStatus(R, today).left, 73);
assert.equal(F.gradeStatus({ ...R, recognition_end: '2027-06-30' }, today), null);
assert.equal(F.gradeStatus({ ...R, recognition_end: '2026-12-01' }, today).status, 'overdue');

// 외출·외박·입원 / 면회
const ev = [
  { kind: '외박', status: '예정', start_at: '2026-12-16T10:00:00+09:00', end_at: '2026-12-18T17:00:00+09:00' },
  { kind: '입원', status: '진행중', start_at: '2026-12-01T10:00:00+09:00', end_at: null },
  { kind: '외출', status: '완료', start_at: '2026-12-17T09:00:00+09:00', end_at: '2026-12-17T12:00:00+09:00' },
  { kind: '외출', status: '취소', start_at: '2026-12-17T09:00:00+09:00' },
  { kind: '면회', status: '예정', start_at: '2026-12-19T14:00:00+09:00' },
  { kind: '면회', status: '예정', start_at: '2026-12-30T14:00:00+09:00' },
  { kind: '면회', status: '취소', start_at: '2026-12-18T14:00:00+09:00' }
];
const now = '2026-12-17T10:00:00+09:00';
assert.deepEqual(plain(F.currentAway(ev, now)).map(e => e.kind), ['외박', '입원']);
assert.deepEqual(plain(F.upcomingVisits(ev, now)).map(e => e.start_at.slice(0, 10)), ['2026-12-19']);

// 할 일 목록: 기한 지난 것 먼저
const items = plain(F.todo([R, { ...R, id: 'r9', care_setting: '재가' }], [], [], today));
assert.ok(items.every(i => i.recipient.id === 'r1'));
assert.deepEqual(items.slice(0, 5).map(i => i.status), ['overdue', 'overdue', 'overdue', 'overdue', 'overdue']);
assert.ok(items.some(i => i.type === 'grade'));
assert.equal(items.filter(i => i.type === 'assessment').length, 4, '필수 4종');
const ag = plain(F.monthAgenda(items, '2026-06'));
assert.equal(ag['2026-06-01'].length, 5);

// 기타
assert.equal(F.stayDays(R, today), 200);
assert.equal(F.stayDays({ ...R, discharge_date: '2026-06-10' }, today), 10);
assert.match(F.dischargeCheck(R, '', '사망'), /입력/);
assert.match(F.dischargeCheck(R, '2026-05-01', '사망'), /앞섭니다/);
assert.equal(F.dischargeCheck(R, '2026-12-17', '사망'), null);

console.log('facility tests passed');
