import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const ctx = {};
runInNewContext(readFileSync(new URL('../assets/org-records.js', import.meta.url), 'utf8'), ctx);
const O = ctx.DHOrgRecords;
const plain = v => JSON.parse(JSON.stringify(v));

// 양식 목록 무결성
const keys = O.TEMPLATES.map(t => t.key);
assert.equal(new Set(keys).size, keys.length, 'unique keys');
for (const t of O.TEMPLATES) {
  assert.match(t.key, /^[a-z0-9_]{2,40}$/);
  assert.ok(O.CATS.includes(t.cat), t.key);
  assert.ok(O.FREQ[t.freq], t.key);
  assert.ok(t.kind === 'check' ? t.items.length > 0 : t.fields.length > 0, t.key);
  if (t.items) assert.equal(new Set(t.items.map(i => i[0])).size, t.items.length, t.key + ' item keys');
}
assert.ok(O.TEMPLATES.length >= 40);

assert.equal(O.periodOf('2026-12-17', 'monthly'), '2026-12');
assert.equal(O.periodOf('2026-12-17', 'quarterly'), '2026-Q4');
assert.equal(O.periodOf('2026-06-30', 'half'), '2026-H1');
assert.equal(O.periodOf('2026-12-17', 'weekly'), 'W2026-12-14');
assert.equal(O.periodOf('2026-12-20', 'weekly'), 'W2026-12-14', '일요일은 그 주 월요일');
assert.equal(O.periodOf('2026-12-17', 'event'), null);

const fire = O.byKey.fire_check, night = O.byKey.night_round;
assert.equal(O.dueStatus(fire, [], '2026-12-17').status, 'missing');
assert.equal(O.dueStatus(fire, [{ template_key: 'fire_check', record_date: '2026-12-01' }], '2026-12-17').status, 'done');
assert.equal(O.dueStatus(fire, [{ template_key: 'fire_check', record_date: '2026-11-30' }], '2026-12-17').status, 'missing');
const nights = Array.from({ length: 3 }, (_, i) => ({ template_key: 'night_round', record_date: `2026-12-0${i + 1}` }));
let s = plain(O.dueStatus(night, nights, '2026-12-03'));
assert.equal(s.status, 'done');
s = plain(O.dueStatus(night, nights, '2026-12-04'));
assert.equal(s.status, 'soon');
s = plain(O.dueStatus(night, nights.slice(1), '2026-12-03'));
assert.equal(s.status, 'missing');
assert.deepEqual(s.missing, ['2026-12-01']);
assert.equal(O.dueStatus(O.byKey.complaint, [{ template_key: 'complaint', record_date: '2026-01-01' }], '2026-12-17').label, '총 1건');
assert.equal(O.summary([], '2026-12-17').length, O.TEMPLATES.length);

// 검증
assert.match(O.validate(fire, { record_date: '2026-12-01', data: { items: {} } }), /체크/);
assert.equal(O.validate(fire, { record_date: '2026-12-01', data: { items: { ext: 'O' } } }), null);
assert.match(O.validate(O.byKey.staff_meeting, { record_date: '2026-12-01', data: { fields: { agenda: '안건' } }, attendees: [] }), /참석자/);
assert.match(O.validate(O.byKey.complaint, { record_date: '2026-12-01', data: { fields: { content: '900101-1234567' } } }), /주민등록번호/);
assert.match(O.validate(O.byKey.complaint, { record_date: '', data: { fields: { content: 'x' } } }), /날짜/);

// 인쇄
const names = { e1: '김점검', e2: '박참석' }, nameOf = id => names[id] || '';
let html = O.buildPrint({ template: fire, records: [{ record_date: '2026-12-01', data: { items: { ext: 'O', exit: 'X', sign: 'NA' }, notes: { exit: '물건 치움' } }, writer_id: 'e1' }], nameOf, facilityName: '<요양원>', period: '2026-12' });
assert.ok(html.includes('&lt;요양원&gt;') && html.includes('○') && html.includes('✕') && html.includes('2번: 물건 치움') && html.includes('김점검'));
html = O.buildPrint({ template: O.byKey.staff_meeting, records: [{ record_date: '2026-12-05', data: { fields: { agenda: '연말 행사' } }, attendees: ['e1', 'e2'], writer_id: 'e1' }], nameOf, period: '2026-12' });
assert.ok(html.includes('참석자 (2명)') && html.includes('박참석') && html.includes('연말 행사'));
console.log('org-records tests passed');
