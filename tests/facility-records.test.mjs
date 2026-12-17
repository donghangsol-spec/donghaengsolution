import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/facility-records.js', import.meta.url), 'utf8'), ctx);
const D = ctx.DHFacilityRecords;
const plain = v => JSON.parse(JSON.stringify(v));

assert.equal(D.monthDays('2026-02').length, 28);
assert.equal(D.monthDays('2028-02').length, 29);
assert.equal(D.weekday('2026-01-01'), '목');

const R = { id: 'r1', name: '가상', admission_date: '2026-12-03', care_grade: '4등급', room: '202' };
const full = { recipient_id: 'r1', record_date: '2026-12-05', meal_lunch: '밥/전량', physical_writers: ['e1'], bp_systolic: 120, bp_diastolic: 70, temperature: 36.5, nurse_id: 'n1' };
const part = { recipient_id: 'r1', record_date: '2026-12-06', physical_writers: [] };
const events = [
  { recipient_id: 'r1', kind: '외박', status: '완료', start_at: '2026-12-07T10:00:00+09:00', end_at: '2026-12-09T15:00:00+09:00' },
  { recipient_id: 'r1', kind: '외출', status: '완료', start_at: '2026-12-10T14:00:00+09:00', end_at: '2026-12-10T15:50:00+09:00' },
  { recipient_id: 'r1', kind: '외박', status: '취소', start_at: '2026-12-11T10:00:00+09:00', end_at: '2026-12-13T10:00:00+09:00' },
  { recipient_id: 'r1', kind: '입원', status: '진행중', start_at: '2026-12-14T09:00:00+09:00', end_at: null }
];
const map = D.keyMap([full, part]);
const st = d => D.dayStatus(R, d, map, events, '2026-12-17').status;
assert.equal(st('2026-12-02'), 'before');
assert.equal(st('2026-12-03'), 'missing');
assert.equal(st('2026-12-05'), 'done');
assert.equal(st('2026-12-06'), 'partial');
assert.deepEqual(plain(D.dayStatus(R, '2026-12-06', map, events, '2026-12-17').why), ['식사', '신체활동 작성자', '혈압·체온', '간호 작성자']);
assert.equal(st('2026-12-07'), 'missing', '외박 나간 날은 시설에 계셨던 시간이 있음');
assert.equal(st('2026-12-08'), 'away');
assert.equal(st('2026-12-09'), 'missing', '복귀한 날');
assert.equal(st('2026-12-12'), 'missing', '취소된 외박은 무시');
assert.equal(st('2026-12-15'), 'away', '복귀일 미정 입원');
assert.equal(st('2026-12-18'), 'future');
assert.equal(D.dayStatus({ ...R, discharge_date: '2026-12-10' }, '2026-12-11', map, events, '2026-12-17').status, 'before');

assert.equal(D.autoInout(events, 'r1', '2026-12-10'), '외출 14:00~15:50');
assert.equal(D.autoInout(events, 'r1', '2026-12-07'), '외박 10:00');
assert.equal(D.autoInout(events, 'r1', '2026-12-09'), '복귀 15:00');
assert.equal(D.autoInout(events, 'r1', '2026-12-08'), '');

const m = plain(D.monthMatrix([R, { id: 'r2', name: '나중', admission_date: '2027-01-05' }], [full, part], events, '2026-12', '2026-12-17'));
assert.equal(m.length, 1, '이번 달에 입소 기간이 없는 분은 빠짐');
assert.equal(m[0].done, 1);
assert.equal(m[0].partial, 1);
assert.equal(m[0].away, 4, '8일 + 15~17일');
assert.equal(m[0].missing, 15 - 1 - 1 - 4);

const c = plain(D.copyFrom({ ...full, urine_count: 8, physical_note: '메모', bp_systolic: 120, walk: true }));
assert.equal(c.meal_lunch, '밥/전량');
assert.equal(c.walk, true);
assert.equal(c.bp_systolic, undefined);
assert.equal(c.urine_count, undefined);
assert.equal(c.physical_note, undefined);

assert.deepEqual(plain(D.splitMeal('죽/1/2이상')), { type: '죽', amount: '1/2이상' });
assert.deepEqual(plain(D.splitMeal('금식')), { type: '금식', amount: '' });
assert.equal(D.joinMeal('밥', '전량'), '밥/전량');
assert.equal(D.joinMeal('금식', '전량'), '금식');
assert.equal(D.joinMeal('', '전량'), null);

assert.equal(D.cellNote('', '특이사항없음'), '특이사항없음');
assert.equal(D.cellNote('짧은메모'), '짧은메모');
assert.equal(D.cellNote('이 메모는 아주 길어서 칸에 다 들어가지 않습니다'), '별지참조');

const recs = D.monthDays('2026-01').map((d, i) => ({ recipient_id: 'r1', record_date: d, personal_care: true, meal_breakfast: '밥/전량', urine_count: 8, stool_count: i % 3, physical_writers: ['e1', 'e2'], nurse_id: 'n1', bp_systolic: 120, bp_diastolic: 70, temperature: 36.5, health_minutes: 13, nursing_minutes: 10, walk: true, physical_note: i === 0 ? '아침에 식사후 동료 어르신과 옛날 이야기를 하시며 지내십니다.' : null, program_name: i === 1 ? '신체기능프로그램(난타)' : null }));
const names = { e1: '김요양', e2: '박요양', n1: '이간호' };
const html = D.buildPrint({ ym: '2026-01', resident: { ...R, name: '<가상>' }, records: recs, nameOf: id => names[id] || '', facilityName: '테스트요양원', facilityCode: '1-00000-00000', conditions: ['준와상', '틀니(부분)'] });
assert.equal((html.match(/class="pg"/g) || []).length, 11 + 1 + 1, '31일=11장 + 별지 1 + 유의사항 1');
assert.ok(html.includes('&lt;가상&gt;') && !html.includes('<가상>'), 'escaped');
assert.ok(html.includes('2026-01-01(목)'));
assert.ok(html.includes('김요양/박요양'));
assert.ok(html.includes('배뇨 : 8회 , 배변 : 0회'));
assert.ok(html.includes('별지참조') && html.includes('옛날 이야기'));
assert.ok(html.includes('(13분)'));
assert.ok(html.includes('1/13') && html.includes('13/13'));
assert.ok(html.includes('별지 제16호서식'));

console.log('facility-records tests passed');
