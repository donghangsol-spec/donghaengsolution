import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/notices.js', import.meta.url), 'utf8'), ctx);
const N = ctx.DHNotices;
const h = N.renderBody('안녕하세요<b>\n■ 2027년 변경\n| 구분 | 2026 | 2027 |\n|---|---|---|\n| 최저시급 | 10,320 | 10,700 |\n※ 고시에 따라 바뀔 수 있음\n> 계약기간 확인');
assert.ok(h.includes('&lt;b&gt;')); assert.ok(h.includes('<h4 class="ntHead">■ 2027년 변경</h4>'));
assert.ok(h.includes('<th>2027</th>') && h.includes('<td>10,700</td>') && !h.includes('---'));
assert.ok(h.includes('ntWarn') && h.includes('ntBox">계약기간 확인'));
const today = '2026-12-23', now = Date.parse('2026-12-23T15:00:00');
const list = [
  { id: 'a', is_popup: true, is_published: true, starts_on: '2026-12-20', ends_on: null },
  { id: 'b', is_popup: true, is_published: true, starts_on: '2026-12-24' },
  { id: 'c', is_popup: false, is_published: true, starts_on: '2026-12-01' },
  { id: 'd', is_popup: true, is_published: true, starts_on: '2026-12-01', ends_on: '2026-12-22' },
  { id: 'e', is_popup: true, is_published: true, starts_on: '2026-12-21', is_pinned: true },
  { id: 'f', is_popup: true, is_published: false, starts_on: '2026-12-01' }];
let store = {};
assert.deepEqual(N.popupsToShow(list, today, k => store[k], now).map(x => x.id), ['e', 'a']);
store[N.hiddenUntilKey('e')] = String(N.hideUntil('day', now));
assert.deepEqual(N.popupsToShow(list, today, k => store[k], now).map(x => x.id), ['a']);
assert.deepEqual(N.popupsToShow(list, today, k => store[k], N.hideUntil('day', now) + 1).map(x => x.id), ['e', 'a']);
assert.equal(N.hideUntil('week', now) - N.hideUntil('day', now), 6 * 86400000);
assert.equal(N.safeUrl('javascript:alert(1)'), ''); assert.equal(N.safeUrl('https://x.kr/a.pdf'), 'https://x.kr/a.pdf');
assert.equal(N.validate({ title: '', category: '공지', starts_on: '2026-12-23' }).length, 1);
assert.equal(N.validate({ title: 't', category: '공지', starts_on: '2026-12-23', ends_on: '2026-12-01', link_url: 'ftp://x' }).length, 2);
assert.ok(N.isNew({ starts_on: '2026-12-20' }, today)); assert.ok(!N.isNew({ starts_on: '2026-12-01' }, today));
console.log('notices ok');
assert.deepEqual(N.popupsToShow([{ id: 'p', is_popup: true, starts_on: '2026-12-01', is_pinned: true }, { id: 'q', is_popup: true, starts_on: '2026-12-20' }], today, () => null, now).map(x => x.id), ['p', 'q']);
console.log('pinned order ok');
