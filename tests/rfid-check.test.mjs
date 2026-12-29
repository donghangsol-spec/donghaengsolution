import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/rfid-check.js', import.meta.url), 'utf8'), ctx);
const R = ctx.DHRfid, J = v => JSON.parse(JSON.stringify(v));
const sheet = [['RFID 전송내역'], [], ['서비스일자', '수급자명', '인정번호', '요양보호사', '급여종류', '시작시간', '종료시간', '총 제공시간', '전송상태', '비고(사유)'],
  ['2026-12-28', '홍길동', 'L1234567890', '김영희', '방문요양', '09:00:12', '12:02:05', '181분', '정상전송', '-'],
  [46385, '홍길동', 'L1234567890', '김영희', '방문요양', 0.375694, 0.500694, '', '정상전송', ''],
  ['2026.12.30', '이순신', 'L0987654321', '박철수', '방문목욕', '14:00', '14:40', '40', '미전송(수기)', '단말기 오류'],
  ['2026-12-30', '모르는분', '', '', '방문요양', '10:00', '11:00', '60', '정상전송', '']];
const det = J(R.detect(sheet)); assert.equal(det.row, 2); assert.equal(det.map.recno, 2); assert.equal(det.map.minutes, 7); assert.equal(det.map.note, 9);
assert.equal(R.parseDate(46385), '2026-12-29'); assert.equal(R.parseDate('2026년 1월 5일'), '2026-01-05'); assert.equal(R.parseTime(0.375), '09:00'); assert.equal(R.parseTime('오후 2:05'), '14:05'); assert.equal(R.parseTime('2026-12-28 09:01:00'), '09:01');
const tags = J(R.normalize(sheet, det)); assert.equal(tags.length, 4); assert.equal(tags[0].minutes, 181); assert.equal(tags[1].start, '09:01'); assert.equal(tags[1].minutes, 180);
const recs = [{ id: 'a', name: '홍길동', recognition_no: 'L1234567890' }, { id: 'b', name: '이순신', recognition_no: 'L0987654321' }];
const emps = [{ id: 'e1', name: '김영희' }, { id: 'e2', name: '최미정' }];
const sch = [{ recipient_id: 'a', caregiver_id: 'e1', service_date: '2026-12-28', start_time: '09:00:00', end_time: '12:00:00', service_type: '방문요양' },
  { recipient_id: 'a', caregiver_id: 'e1', service_date: '2026-12-29', start_time: '09:00', end_time: '12:00', service_type: '방문요양' },
  { recipient_id: 'b', caregiver_id: 'e2', service_date: '2026-12-30', start_time: '14:00', end_time: '15:00', service_type: '방문목욕' },
  { recipient_id: 'b', caregiver_id: 'e2', service_date: '2026-12-31', start_time: '14:00', end_time: '15:00', service_type: '방문목욕' }];
const res = J(R.compare(tags, sch, recs, emps, { tol: 10 }));
const by = (d, n) => res.rows.find(r => r.date === d && r.name === n);
assert.deepEqual(by('2026-12-28', '홍길동').issues, []); assert.deepEqual(by('2026-12-29', '홍길동').issues, []);
assert.deepEqual(by('2026-12-30', '이순신').issues.sort(), ['diff', 'manual', 'short', 'worker']);
assert.deepEqual(by('2026-12-31', '이순신').issues, ['notag']); assert.deepEqual(by('2026-12-30', '모르는분').issues, ['norec']);
assert.equal(res.summary.ok, 2); assert.equal(res.summary.notag, 1);
assert.ok(R.csv(res.rows).includes('일정은 있는데 태그 없음'));
assert.equal(J(R.detect([['a', 'b'], ['c']])).row, -1);
console.log('rfid-check ok');
