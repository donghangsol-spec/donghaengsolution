import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/resident-import.js', import.meta.url), 'utf8'), ctx);
const I = ctx.DHResidentImport;
const plain = v => JSON.parse(JSON.stringify(v));
assert.equal(I.toDate(46027), '2026-01-05');
assert.equal(I.toDate('2026.1.5'), '2026-01-05');
assert.equal(I.toDate('20260105'), '2026-01-05');
assert.equal(I.toDate('2026-02-30'), null);
assert.equal(I.toGrade('4'), '4등급');
assert.equal(I.toGrade('인지지원'), '인지지원등급');
assert.equal(I.toGrade('9'), null);
assert.equal(I.toCopay(0.2), 20);
assert.equal(I.toCopay('감경(40%)'), 12);
assert.equal(I.toCopay('의료급여'), 8);
assert.equal(I.toCopay('기초수급'), 0);
assert.equal(I.toCopay('8%'), 8);
assert.equal(I.toCopay('abc'), null);
assert.equal(I.isRrn('400101-2345678'), true);
assert.equal(I.isRrn(4001012345678), true);
assert.equal(I.isRrn('010-1234-5678'), false);

const aoa = [
  ['입소자 명단 (2026.12)'],
  ['No', '수급자명', '주민등록번호', '성별', '인정등급', '인정번호', '본인부담', '인정유효기간', '입소일', '퇴소일', '생활실', '보호자', '관계', '연락처'],
  [1, '김가상', '400101-2345678', '여', 4, 'L1111111111', '일반', '2025.01.01~2026.12.31', '2026.01.05', '', '201호', '김딸', '딸', 1012345678],
  [2, '박가상', '', '남', '2등급', 'L2222222222', 0.12, '', 46027, '2026.11.30', '202호', '', '', ''],
  [3, '', '', '', '', '', '', '', '2026.01.05', '', '', '', '', ''],
  [4, '최가상', '', '', '3', '', '', '', '', '', '', '', '', ''],
  [5, '정가상', '', '', '1', '', '', '', '2026-03-01', '', '메모 500101-1234567', '', '', ''],
  [6, '이미있음', '', '', '1', 'L9999999999', '', '', '2026-03-01', '', '', '', '', ''],
  [7, '김가상', '', '여', 4, 'L1111111111', '', '', '2026.01.05', '', '', '', '', ''],
  [8, '한가상', '', '', '5', '', '15%', '', '2026-04-01', '', '', '', '', '']
];
const r = plain(I.parseSheet(aoa, { existing: [{ name: '이미있음', admission_date: '2026-03-01', recognition_no: 'L9999999999' }], today: '2026-12-17' }));
assert.equal(r.headerFound, true);
const st = r.rows.map(x => x.status);
assert.deepEqual(st, ['ok', 'ok', 'error', 'error', 'blocked', 'dup', 'dup', 'ok']);
const a = r.rows[0].value;
assert.deepEqual([a.name, a.gender, a.care_grade, a.recognition_no, a.copay_rate, a.recognition_start, a.recognition_end, a.admission_date, a.room, a.guardian_name, a.status], ['김가상', '여', '4등급', 'L1111111111', 20, '2025-01-01', '2026-12-31', '2026-01-05', '201호', '김딸', '이용중']);
assert.ok(!JSON.stringify(r.rows[0].value).includes('400101'), '주민번호 열은 읽지 않음');
const b = r.rows[1].value;
assert.deepEqual([b.copay_rate, b.admission_date, b.discharge_date, b.status, b.discharge_reason], [12, '2026-01-05', '2026-11-30', '종료', '퇴소']);
assert.ok(r.rows[7].notes.some(n => n.includes('재가 기준')));
assert.equal(plain(I.toInsert(r.rows[0], 'c1')).care_setting, '시설');
assert.equal(I.parseSheet([['a', 'b']]).headerFound, false);
console.log('resident-import tests passed');
