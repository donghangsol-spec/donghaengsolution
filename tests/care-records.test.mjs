import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/care-records.js', import.meta.url), 'utf8'), ctx);
const C = ctx.DHCareRecords;
const plain = v => JSON.parse(JSON.stringify(v));
const keys = C.TEMPLATES.map(t => t.key);
assert.equal(new Set(keys).size, keys.length);
for (const t of C.TEMPLATES) { assert.match(t.key, /^[a-z0-9_]{2,40}$/); assert.ok(C.CATS.includes(t.cat)); assert.ok(C.SCOPE[t.scope]); assert.ok(C.FREQ[t.freq]); assert.ok((t.items || []).length || (t.fields || []).length); }

const nd = C.byKey.nursing_daily;
let s = plain(C.dueStatus(nd, [{ template_key: 'nursing_daily', record_date: '2026-12-01' }, { template_key: 'nursing_daily', record_date: '2026-12-02' }], '2026-12-03'));
assert.deepEqual([s.status, s.missing], ['soon', ['2026-12-03']]);
s = plain(C.dueStatus(nd, [{ template_key: 'nursing_daily', record_date: '2026-12-02' }], '2026-12-03'));
assert.equal(s.status, 'missing');
assert.equal(C.dueStatus(C.byKey.program_plan, [{ template_key: 'program_plan', record_date: '2026-12-01' }], '2026-12-17').status, 'done');
assert.equal(C.dueStatus(C.byKey.consult, [{ template_key: 'consult', record_date: '2026-12-01' }, { template_key: 'consult', record_date: '2026-11-01' }], '2026-12-17').label, '이번 달 1건');
const due = plain(C.residentsDue(C.byKey.fall_check, [{ template_key: 'fall_check', record_date: '2026-12-05', recipient_id: 'r1' }], [{ id: 'r1' }, { id: 'r2' }], '2026-12-17'));
assert.deepEqual(due.map(r => r.id), ['r2']);

assert.match(C.validate(C.byKey.consult, { record_date: '2026-12-01', data: { fields: { content: 'x' } } }), /입소자를/);
assert.match(C.validate(C.byKey.program_log, { record_date: '2026-12-01', participants: [], data: { fields: { name: 'x' } } }), /참여한/);
assert.match(C.validate(C.byKey.consult, { record_date: '2026-12-01', recipient_id: 'r1', data: { fields: { content: '400101-2345678' } } }), /주민등록번호/);
assert.match(C.validate(C.byKey.emergency, { record_date: '2026-12-01', record_time: '9시', recipient_id: 'r1', data: { fields: { detail: 'x' } } }), /시각/);
assert.match(C.validate(C.byKey.consult, { record_date: '2026-12-01', recipient_id: 'r1', data: {} }), /내용/);
assert.equal(C.validate(C.byKey.med_check, { record_date: '2026-12-01', recipient_id: 'r1', data: { items: { morning: 'O' } } }), null);

const pl = C.byKey.program_log;
assert.deepEqual(plain(C.dailyPatch(pl, { data: { fields: { name: '난타', area: '신체' } } }, null)), { program_name: '난타', function_training: true });
assert.deepEqual(plain(C.dailyPatch(pl, { data: { fields: { name: '회상', area: '인지' } } }, { program_name: '난타' })), { program_name: '난타, 회상', cognitive_training: true });
assert.deepEqual(plain(C.dailyPatch(pl, { data: { fields: { name: '난타' } } }, { program_name: '난타' })), { program_name: '난타' });
assert.deepEqual(plain(C.dailyPatch(C.byKey.function_training, { data: { fields: {} } }, null)), { function_training: true });
assert.equal(C.dailyPatch(C.byKey.consult, { data: {} }, null), null);

const html = C.buildPrint({ template: pl, records: [{ record_date: '2026-12-02', participants: ['r1', 'r2'], data: { fields: { name: '<난타>' } }, writer_id: 'e1' }], nameOf: () => '김선생', residentName: id => ({ r1: '가', r2: '나' }[id]), period: '2026-12' });
assert.ok(html.includes('참여자 (2명)') && html.includes('가, 나') && html.includes('&lt;난타&gt;') && html.includes('김선생'));
console.log('care-records tests passed');
