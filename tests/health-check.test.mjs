import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/health-check.js', import.meta.url), 'utf8'), ctx);
const H = ctx.DHHealthCheck, J = v => JSON.parse(JSON.stringify(v));
const all = { body: 1, urine: 1, blood: 1, image: 1, judge: 1 };
assert.match(H.validate({ emp_id: 'e', exam_on: '2026-05-22' }), /발행일이나/);
assert.equal(H.validate({ emp_id: 'e', exam_on: '2026-05-22', received_on: '2026-08-10' }, '2026-12-22'), null);
// 가이드 예시: 근무 시작 '26.8.12, 검진 '26.5.22, 발행일 없음, SMS 수신 8.10 → 인정 / 8.15 → 불인정
assert.equal(H.preHireOk({ exam_on: '2026-05-22', received_on: '2026-08-10' }, '2026-08-12'), true);
assert.equal(H.preHireOk({ exam_on: '2026-05-22', received_on: '2026-08-15' }, '2026-08-12'), false);
assert.equal(H.preHireOk({ exam_on: '2025-07-01', issued_on: '2025-07-10' }, '2026-08-12'), false);
const emp = { id: 'e', hire_date: '2020-01-01' };
let s = J(H.status(emp, [], 2026, '2026-12-22')); assert.equal(s.issues[0].level, 'amber');
s = J(H.status(emp, [], 2026, '2026-05-01')); assert.equal(s.issues[0].level, 'info');
s = J(H.status(emp, [], 2025, '2026-12-22')); assert.equal(s.issues[0].level, 'red');
s = J(H.status(emp, [{ emp_id: 'e', exam_on: '2026-03-01', areas: all, filed: true }], 2026, '2026-12-22')); assert.equal(s.done, true); assert.equal(s.issues.length, 0);
s = J(H.status(emp, [{ emp_id: 'e', exam_on: '2026-03-01', areas: { image: 1 }, filed: true }], 2026, '2026-12-22')); assert.match(s.issues[0].text, /5개 영역/);
s = J(H.status(emp, [{ emp_id: 'e', exam_on: '2025-03-01', areas: all, filed: true }], 2026, '2026-12-22', true)); assert.equal(s.done, true, '사무직 2년');
// 신규: 입사 전년도 결과 제출 → 입사연도 검진 따로 필요
const ne = { id: 'n', hire_date: '2026-02-01' };
s = J(H.status(ne, [{ emp_id: 'n', exam_on: '2025-09-01', issued_on: '2025-09-10', areas: all, filed: true }], 2026, '2026-12-22'));
assert.equal(s.isNew, true); assert.equal(s.done, false); assert.ok(s.issues.some(x => /미검진/.test(x.text)) && !s.issues.some(x => /신규 직원/.test(x.text)));
const h = H.buildChecklist('2026', [{ emp: { name: '<김>' }, s: H.status(emp, [], 2026, '2026-12-22'), office: false }], {}, '2026-01-05');
assert.ok(h.includes('&lt;김&gt;') && h.includes('2026-01-05'));
console.log('health-check ok');
