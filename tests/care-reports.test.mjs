import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/care-reports.js', import.meta.url), 'utf8'), ctx);
const R = ctx.DHCareReports;
const plain = v => JSON.parse(JSON.stringify(v));
const res = [{ id: 'r1', name: '가' }, { id: 'r2', name: '나' }, { id: 'r3', name: '기록없음' }];
const d = (day, o) => ({ recipient_id: 'r1', record_date: `2026-12-${String(day).padStart(2, '0')}`, ...o });
const recs = [
  d(1, { meal_breakfast: '밥/전량', meal_lunch: '죽/1/2미만', meal_dinner: '금식', urine_count: 8, stool_count: 0, diaper: true, bath: true, reposition: true, bp_systolic: 165, bp_diastolic: 90, temperature: 37.8, program_name: '난타', function_training: true }),
  d(2, { meal_breakfast: '경관식/전량', urine_count: 6, stool_count: 0, temperature: 36.5 }),
  d(3, { meal_breakfast: '미음/거부', urine_count: 7, stool_count: 0, program_name: '난타, 회상' }),
  d(4, { stool_count: 1 }),
  d(12, { bath: true }),
  { recipient_id: 'r2', record_date: '2026-12-01', meal_lunch: '밥/전량' },
  { recipient_id: 'r1', record_date: '2026-11-30', meal_lunch: '밥/전량' }
];
const m = plain(R.meals(res, recs, '2026-12'));
assert.equal(m.length, 2, '기록 없는 분 제외');
assert.deepEqual([m[0].days, m[0].meals, m[0].types['밥'], m[0].types['죽'], m[0].types['경관식'], m[0].types['미음'], m[0].types['금식'], m[0].low], [5, 4, 1, 1, 1, 1, 1, 2]);
const e = plain(R.excretion(res, recs, '2026-12'));
assert.deepEqual([e[0].urineAvg, e[0].stoolAvg, e[0].noStoolRun, e[0].diaperDays], [7, 0.3, 3, 1]);
const gap = plain(R.excretion(res, [d(1, { stool_count: 0 }), d(2, { stool_count: 0 }), d(5, { stool_count: 0 })], '2026-12'));
assert.equal(gap[0].noStoolRun, 2, '빠진 날이 있으면 연속이 끊김');
const c = plain(R.careProvided(res, recs, '2026-12'));
assert.deepEqual([c[0].baths, c[0].bathGap, c[0].reposition], [['2026-12-01', '2026-12-12'], 11, 1]);
const v = plain(R.vitals(res, recs, '2026-12'));
assert.deepEqual([v[0].measured, v[0].sysMax, v[0].tempMax, v[0].feverDays, v[0].highBpDays], [2, 165, 37.8, ['2026-12-01'], 1]);
const p = plain(R.programs(res, recs, '2026-12'));
assert.deepEqual([p[0].programDays, p[0].fn, p[0].names], [2, 1, ['난타', '회상']]);
const t = plain(R.targets(res, recs, '2026-12'));
assert.deepEqual(t['기저귀 사용'], ['가 (1일)']);
assert.deepEqual(t['경관식'], ['가 (1끼)']);
assert.deepEqual(t['3일 이상 배변 없음'], ['가 (최대 3일)']);
assert.deepEqual(t['발열(37.5℃ 이상)'], ['가 (1일)']);
assert.deepEqual(t['식사 섭취 저조(1/2미만·거부 5끼 이상)'], []);
const b = plain(R.build('care', res, recs, '2026-12'));
assert.equal(b.rows[0].warn, true, '목욕 간격 7일 초과');
assert.ok(R.printHtml(R.build('targets', res, recs, '2026-12'), '<요양원>', '2026-12').includes('&lt;요양원&gt;'));
assert.ok(R.printHtml(R.build('meals', [], [], '2026-12'), 'x', '2026-12').includes('기록 없음'));
console.log('care-reports tests passed');
