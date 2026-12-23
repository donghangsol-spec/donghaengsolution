import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/waitlist.js', import.meta.url), 'utf8'), ctx);
const W = ctx.DHWaitlist, J = v => JSON.parse(JSON.stringify(v)), T = '2026-12-23';
assert.equal(W.age({ birth_date: '1938-12-24' }, T), 87); assert.equal(W.age({ age: '88' }, T), 88); assert.equal(W.age({}, T), null);
assert.equal(W.validate({ received_on: T, status: '대기' }, T).length, 1);
assert.equal(W.validate({ received_on: T, status: '대기', name: '김', next_contact: '2026-12-01', memo: '380101-1234567' }, T).length, 2);
assert.equal(W.validate({ received_on: T, status: '대기', applicant: '보호자', age: 200 }, T).length, 1);
const rows = [
  { id: 'a', record_date: '2026-05-01', created_at: '1', data: { status: '대기', name: '나중' } },
  { id: 'b', record_date: '2026-04-28', created_at: '2', data: { status: '상담중', name: '먼저', phone: '010-1' } },
  { id: 'c', record_date: '2026-03-01', data: { status: '이용확정', name: '확정' } },
  { id: 'd', record_date: '2026-06-01', data: { status: '대기', name: '연락', next_contact: '2026-12-20' } }];
const q = J(W.withQueue(rows));
assert.deepEqual(q.map(r => r.queue), [2, 1, null, 3]);
assert.deepEqual(J(W.filter(q, {})).map(r => r.id), ['b', 'a', 'd', 'c']);
assert.deepEqual(J(W.filter(q, { status: '대기', from: '2026-05-15' })).map(r => r.id), ['d']);
assert.deepEqual(J(W.filter(q, { q: '010-1' })).map(r => r.id), ['b']);
assert.deepEqual(J(W.followUps(q, T)).map(r => r.id), ['d']);
const r = J(W.toRecipient({ name: ' 김O현 ', gender: '남', grade: '신청 중', service: '주야간보호', applicant: '김O준', relation: '아들', phone: '010', memo: '치매 위험도 있음' }));
assert.equal(r.name, '김O현'); assert.equal(r.care_grade, null); assert.equal(r.status, '대기'); assert.equal(r.guardian_name, '김O준'); assert.match(r.note, /대기 접수/);
assert.equal(J(W.toRecipient({ name: 'x', service: '시설(요양원)' })).care_setting, '시설');
assert.ok(W.printList([{ ...q[0], age: 88, receiver: '김O호' }], '<기관>', '', T).includes('&lt;기관&gt;'));
console.log('waitlist ok');
