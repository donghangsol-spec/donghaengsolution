import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
for (const f of ['recipient-detail', 'waitlist', 'assess-board', 'consult-log', 'homecare-copay', 'today-brief']) runInNewContext(readFileSync(new URL(`../assets/${f}.js`, import.meta.url), 'utf8'), ctx);
const T = '2026-12-23', mods = { D: ctx.DHRecipientDetail, W: ctx.DHWaitlist, B: ctx.DHAssessBoard, C: ctx.DHConsult, P: ctx.DHHomecareCopay };
const recs = [{ id: 'a', name: '강', status: '이용중', contract_start: '2024-01-01', recognition_end: '2027-02-01' }, { id: 'b', name: '김', status: '이용중', contract_start: '2024-01-01', recognition_end: '2026-12-01' }, { id: 'c', name: '요양원', status: '이용중', care_setting: '시설' }];
const records = [
  { template_key: 'rc_waitlist', id: 'w', record_date: '2026-11-01', data: { status: '대기', name: '대기자', next_contact: '2026-12-20' } },
  { template_key: 'hc_consult', recipient_id: 'a', record_date: '2026-11-28', data: { reflect: '급여계획 재작성' } },
  { template_key: 'hc_copay', recipient_id: 'a', record_date: '2026-11-01', data: { copay: 1000, payments: [] } }];
const it = JSON.parse(JSON.stringify(ctx.DHTodayBrief.build({ recs, profiles: {}, records, plans: [] }, T, mods)));
const find = t => it.find(x => x.title.includes(t));
assert.equal(find('끝난 수급자').detail, '김'); assert.equal(find('90일').n, 1);
assert.equal(find('대기자').n, 1);
assert.equal(find('4분기 상담').detail, '김'); assert.equal(find('4분기 상담').level, 'red');
assert.equal(find('반영일').detail, '강(5일 남음)');
assert.equal(find('하반기').n, 2);
assert.match(find('미납').detail, /1명 · 합계 1,000원/);
assert.equal(find('필수 서류').n, 2);
assert.equal(it[0].level, 'red');
assert.ok(!JSON.stringify(it).includes('요양원'));
assert.equal(ctx.DHTodayBrief.quarter('2026-07-01'), 3);
console.log('today-brief ok');
