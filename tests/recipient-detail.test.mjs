import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/recipient-detail.js', import.meta.url), 'utf8'), ctx);
const D = ctx.DHRecipientDetail, J = v => JSON.parse(JSON.stringify(v)), T = '2026-12-23';
assert.equal(D.copayLabel(6), '6% (감경 60%)'); assert.equal(D.copayLabel(null), '-');
assert.equal(D.expiry('2026-12-01', T).level, 'red'); assert.equal(D.expiry('2027-02-28', T).level, 'amber'); assert.equal(D.expiry('2028-01-01', T).level, '');
assert.equal(D.age('1961-01-01', T), 65); assert.equal(D.age('1961-12-24', T), 64);
let h = J(D.history({ contract_start: '2024-05-01' }, {}, [{ id: 'a', record_date: '2026-07-13', data: { kind: '보류', reason: '병원 입원' } }, { id: 'b', record_date: '2026-07-23', data: { kind: '재개' } }]));
assert.deepEqual(h.map(x => x.kind), ['재개', '보류', '급여개시']); assert.equal(h[2].auto, true);
h = J(D.history({}, { service_start_date: '2024-05-01' }, [{ id: 'c', record_date: '2024-05-01', data: { kind: '급여개시' } }]));
assert.equal(h.length, 1);
assert.equal(D.validateAction('퇴소', { date: T }, { status: '이용중' }, T).length, 1);
assert.equal(D.validateAction('퇴소', { date: T, reason: '사망' }, { status: '종료' }, T).length, 1);
assert.equal(D.validateAction('재개', { date: T }, { status: '중지' }, T).length, 0);
assert.equal(D.validateAction('보류', { date: '2027-06-01', reason: '기타' }, {}, T).length, 1);
assert.equal(D.NEXT_STATUS['퇴소'], '종료');
assert.ok(D.dischargeTodo({ reason: '다른 기관으로 옮김' })[0].includes('연계기록지'));
assert.equal(D.dischargeTodo({ reason: '사망', settled: true }).length, 2);
const csv = D.buildCsv([{ id: 'r', name: '김,"가"', status: '이용중', copay_rate: 15, birth_date: '1940-01-01' }], { r: { care_group: 'A' } }, T, () => '홍');
assert.ok(csv.startsWith('\uFEFF번호')); assert.ok(csv.includes('"김,""가"""')); assert.ok(csv.includes('15%') && csv.includes(',A,'));
assert.deepEqual(J(D.cleanProfile({ care_group: ' A ', family_care: false, bill_receive: '', livelihood_support: true })), { care_group: 'A', livelihood_support: true });
assert.ok(D.hasRrn({ x: '400101-1234567' })); assert.ok(!D.hasRrn({ x: '010-1234-5678' }));
console.log('recipient-detail ok');
h = J(D.history({}, {}, [{ id: 'x', record_date: '2026-12-23', created_at: '2026-12-23T01:00', data: { kind: '보류' } }, { id: 'y', record_date: '2026-12-23', created_at: '2026-12-23T02:00', data: { kind: '퇴소' } }]));
assert.deepEqual(h.map(x => x.kind), ['퇴소', '보류']);
console.log('same-day order ok');
{
  let ds = J(D.docStatus({ privacy: { date: '2026-01-01' }, staff_rights: { date: '2025-01-01' }, life_care: { date: '2026-02-01' } }, false, T));
  assert.equal(ds.length, 4); assert.equal(ds.find(d => d.key === 'privacy').text, '서명 받기 필요'); assert.match(ds.find(d => d.key === 'staff_rights').text, /1년/); assert.equal(ds.find(d => d.key === 'life_care').level, '');
  assert.equal(J(D.docStatus({}, true, T)).length, 6);
  const g = J(D.assessGrid([{ kind: '낙상위험도', date: '2026-10-06', level: '저위험', score: 2, replan: true }, { kind: '욕창위험도', date: '2026-09-16', score: 15 }], [{ date: '2026-10-26' }], [{ written_on: '2026-08-01', period_start: '2026-08-01', period_end: '2027-07-31' }], T, '2024-05-01'));
  assert.equal(g.length, 3); assert.equal(g[0].label, '2026년 하반기'); assert.equal(g[0].cells['낙상위험도'].text, '저위험 2점');
  assert.equal(g[0].cells['인지기능'].missing, true); assert.match(g[0].cells['급여제공계획'].warn, /다시 작성/);
  assert.equal(g[1].cells['욕구사정'].note, '연 1회 (같은 해 실시)');
  assert.equal(J(D.assessGrid([], [], [], T, '2027-01-01'))[0].cells['낙상위험도'].missing, false);
  assert.equal(D.validateChange({ date: T, before: 'a', after: '', reason: '' }).length, 2);
  assert.ok(D.changeSheet({ date: T, before: '<a>', after: 'b', reason: 'c\nd' }, { name: '강' }, 'X').includes('&lt;a&gt;'));
  console.log('docs/grid/change ok');
}
{
  assert.equal(D.certKind({ care_setting: '시설' }), '입소사실확인서'); assert.equal(D.certKind({ primary_service: '주야간보호' }), '이용사실확인서');
  assert.equal(D.certPeriod({ status: '이용중', contract_start: '2024-05-01' }, { service_start_date: '2026-07-23' }).text, '2026-07-23 ~ 이용 중');
  assert.equal(D.certPeriod({ status: '종료', care_setting: '시설', admission_date: '2025-01-01', discharge_date: '2026-03-01' }, {}).text, '2025-01-01 ~ 2026-03-01');
  assert.equal(D.nextCertNo([{ no: '2026-002' }, { no: '2025-009' }], '2026'), '2026-003'); assert.equal(D.nextCertNo([], '2027'), '2027-001');
  assert.equal(D.validateCert({ date: T, purpose: '' }, { start: '' }).length, 2);
  const c = D.certSheet({ name: '<강>', birth_date: '1961-01-01' }, { text: '2026-07-23 ~ 이용 중' }, { date: '2026-12-23', purpose: '연말정산', no: '2026-001' }, { name: '기관', address: '주소' });
  assert.ok(c.includes('&lt;강&gt;') && c.includes('이용사실확인서') && c.includes('2026년 12월 23일') && c.includes('연말정산'));
  const sm = D.copaySummary([{ record_date: '2026-10-01', a: 1 }, { record_date: '2026-11-01', a: 2 }], b => ({ total: 100 * b.a, paid: b.a === 1 ? 100 : 0, unpaid: b.a === 1 ? 0 : 200, status: '' }), T);
  assert.equal(sm.rows[0].month, '2026-11'); assert.equal(sm.unpaid, 200); assert.equal(sm.total, 300);
  console.log('cert/copay ok');
}
{
  const ss = J(D.submitStatus({ ltc_cert: { date: '2024-04-20' }, use_plan: { date: '2026-08-01' }, health_cert: { na: true } }, { recognition_start: '2026-06-01' }));
  assert.match(ss.find(d => d.key === 'ltc_cert').text, /새 서류/); assert.equal(ss.find(d => d.key === 'use_plan').level, '');
  assert.equal(ss.find(d => d.key === 'health_cert').text, '해당 없음'); assert.equal(ss.find(d => d.key === 'resident_reg').level, 'amber'); assert.equal(ss.find(d => d.key === 'vaccine').text, '해당 시');
  assert.equal(J(D.submitStatus({}, {})).find(d => d.key === 'ltc_cert').level, 'red');
  const is = D.infoSheet({ name: '<강>', copay_rate: 6 }, { care_group: 'A' }, { org: 'O', planRows: [{ days: ['월'], start: '08:00', start_vehicle: '1호', pickup: 'p', end: '18:00', end_vehicle: '1호', dropoff: 'd' }] });
  assert.ok(is.includes('&lt;강&gt;') && is.includes('감경 60%') && is.includes('서비스 이용 계획'));
  console.log('submit/info ok');
}
