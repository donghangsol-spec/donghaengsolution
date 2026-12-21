import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const ctx = {};
runInNewContext(readFileSync(new URL('../assets/homecare-plans.js', import.meta.url), 'utf8'), ctx);
const H = ctx.DHHomecarePlans;
const plain = v => JSON.parse(JSON.stringify(v));
const texts = a => plain(a).map(x => x.text);
const R = { id: 'r1', name: '가상' };
assert.deepEqual(texts(H.alerts(R, [], '2026-12-18')), ['급여제공계획서 없음']);
const ok = { recipient_id: 'r1', written_on: '2026-09-01', start_on: '2026-09-05', consent_on: '2026-09-03', nhis_notified_on: '2026-09-04', period_end: '2027-08-31' };
assert.deepEqual(texts(H.alerts(R, [ok], '2026-12-18')), []);
assert.deepEqual(texts(H.alerts(R, [ok], '2027-02-01')), ['올해(2027 회계연도) 계획서 없음', '작성일로부터 5개월 지남(재평가·변경 검토)']);
assert.deepEqual(texts(H.alerts(R, [ok], '2026-12-18', 3)), [], '3월 회계연도');
assert.ok(texts(H.alerts(R, [ok], '2027-08-02', 3)).includes('작성일로부터 11개월 지남(연 1회 재작성 확인)'));
assert.ok(texts(H.alerts({ ...R, lti_plan_issued_on: '2026-10-01' }, [ok], '2026-12-18')).includes('통보 후 개인별장기요양이용계획서 재발급 → 재작성 필요'));
assert.deepEqual(texts(H.alerts(R, [{ ...ok, nhis_notified_on: null, consent_on: null }], '2026-12-18')), ['공단 통보 전에 급여 시작됨', '수급자(보호자) 동의 없음']);
assert.deepEqual(texts(H.alerts(R, [{ ...ok, nhis_notified_on: null, start_on: '2027-01-01' }], '2026-12-18')), ['공단 미통보']);
assert.ok(texts(H.alerts({ ...R, recognition_end: '2026-12-01' }, [ok], '2026-12-18')).includes('장기요양 인정유효기간 지남'));
assert.equal(H.latestOf([ok, { ...ok, written_on: '2026-11-01', id: 'x' }], 'r1').id, 'x');
assert.deepEqual(plain(H.totals([{ cycle: '일', count: 1, minutes: 180 }, { cycle: '주', count: 2, minutes: 30 }, { cycle: '일', count: 2, minutes: 10 }, { cycle: '필요시' }])), { 일: 200, 주: 60, 월: 0, 필요시: 0 });
const item = { area: '신체활동지원', detail: '식사도움', cycle: '일', count: 1, minutes: 30 };
assert.match(H.validate({ written_on: '2026-12-18', items: [] }), /한 줄/);
assert.match(H.validate({ written_on: '2026-12-18', items: [{ ...item, cycle: '' }] }), /주기/);
assert.match(H.validate({ written_on: '2026-12-18', items: [{ ...item, minutes: 0 }] }), /횟수와 시간/);
assert.equal(H.validate({ written_on: '2026-12-18', items: [{ ...item, cycle: '필요시', count: '', minutes: '' }] }), null);
assert.match(H.validate({ written_on: '2026-12-18', items: [item], opinion: { x: '400101-2345678' } }), /주민등록번호/);
assert.match(H.validate({ written_on: '2026-12-18', items: [item] }, true), /동의자/);
assert.match(H.validate({ written_on: '2026-12-18', items: [item], consent_by: '보호자', consent_method: '대면 확인서명', consent_on: '2026-12-18' }, true), /총괄확인자/);
assert.match(H.validate({ written_on: '2026-12-18', start_on: '2026-12-10', items: [item], consent_by: '보호자', consent_method: '대면 확인서명', consent_on: '2026-12-18', confirmer_id: 'e1' }, true), /시작일/);
const rw = plain(H.rewrite({ id: 'p1', recipient_id: 'r1', service_type: '주야간보호', items: [item], opinion: { function: 'a' }, nhis_notified_on: '2026-01-01', consent_on: '2026-01-01', confirmer_id: 'e1' }, '서비스 내용 변화', '2026-12-18'));
assert.deepEqual([rw.replaces_id, rw.nhis_notified_on, rw.consent_on, rw.written_on, rw.items.length, rw.rewrite_reason, rw.confirmer_id], ['p1', null, null, '2026-12-18', 1, '서비스 내용 변화', 'e1']);
const html = H.buildPrint({ plan: { service_type: '방문요양', written_on: '2026-12-18', items: [item], opinion: { lti_diff: '<사유>' }, consent_by: '보호자' }, recipient: { name: '가상', guardian_name: '보호' }, nameOf: () => '', facilityName: 'x' });
assert.ok(html.includes('&lt;사유&gt;') && html.includes('일 30분') && html.includes('미통보') && html.includes('보호'));
console.log('homecare-plans tests passed');

// 계약 업무 흐름
const fp = plain(H.flowProgress({ docs: '2026-12-01', contract: '2026-12-01' }, '2026-12-03'));
assert.equal(fp.total, H.FLOW_KEYS.length);
assert.equal(fp.count, 3, '통보된 계획서는 자동 완료');
assert.equal(plain(H.flowProgress({}, null, '2026-12-01')).done.contract, '2026-12-01');
assert.equal(fp.done.plan, '2026-12-03');
assert.ok(fp.left.includes('nhis_contract') && !fp.left.includes('plan'));
assert.equal(new Set(H.FLOW_KEYS).size, H.FLOW_KEYS.length);
console.log('flow ok');

assert.equal(H.validateTemp({ date: '2026-12-01', reason: '기타', change: '' }).includes('적어'), true);
assert.match(H.validateTemp({ date: '2026-12-01', reason: '요양보호사 요청', change: '시간 변경' }), /미리 설명/);
assert.equal(H.validateTemp({ date: '2026-12-01', reason: '외출(병원) 동행 종료시간 초과', change: '60→120분' }), null);
const tp = [{ recipient_id: 'r1', written_on: '2026-09-01' }];
const tc = (d, data = {}) => ({ recipient_id: 'r1', record_date: d, data });
assert.deepEqual(H.tempAlerts(R, [tc('2026-11-01'), tc('2026-12-01')], tp, '2026-12-18').length, 0);
assert.match(H.tempAlerts(R, [tc('2026-11-01'), tc('2026-11-20'), tc('2026-12-01')], tp, '2026-12-18')[0].text, /3회/);
assert.equal(H.tempAlerts(R, [tc('2026-12-01', { lasting: true })], tp, '2026-12-18')[0].level, 'red');
assert.equal(H.tempAlerts(R, [tc('2026-12-01', { lasting: true })], [{ recipient_id: 'r1', written_on: '2026-12-05' }], '2026-12-18').length, 0, '재작성 후 해소');

// 평가 결과 반영·통보 요건(2026 가이드)
{
  const P = { written_on: '2026-06-10' };
  const all = { needs: ['2026-06-01'], basic: { 낙상위험도: ['2026-06-01'], 욕창위험도: ['2026-06-10'], 인지기능: ['2026-05-01'] } };
  assert.equal(H.assessAlerts(P, all).length, 0, '같은 날 평가도 인정');
  assert.match(H.assessAlerts(P, { ...all, needs: [] })[0].text, /욕구사정 기록 없음/);
  assert.match(H.assessAlerts(P, { ...all, basic: { ...all.basic, 인지기능: ['2025-11-01'] } })[0].text, /인지기능/);
  assert.match(H.assessAlerts(P, { ...all, needs: ['2026-06-01', '2026-09-01'] })[0].text, /작성 뒤 새 평가\(욕구사정 2026-09-01\)/);
  assert.match(H.assessAlerts(P, { ...all, cases: [{ meeting: '2026-07-01', how: '급여제공계획 변경' }] })[0].text, /사례관리/);
  assert.equal(H.assessAlerts(P, { ...all, cases: [{ meeting: '2026-07-01', how: '지역사회자원 연계' }] }).length, 0);
  const base = { written_on: '2026-06-10', start_on: '2026-06-15', items: [{ area: '신체활동지원', detail: 'x', cycle: '주', count: 3, minutes: 60 }], consent_by: '보호자', consent_method: '비대면(SNS·문자)', consent_on: '2026-06-12', confirmer_id: 'e' };
  assert.match(H.validate(base, true), /유선 안내/);
  assert.equal(H.validate({ ...base, consent_note: '6/11 문자로 전문 발송, 6/12 전화 안내' }, true), null);
  const cog = { ...base, consent_method: '대면 확인서명', service_type: '인지활동형 방문요양' };
  assert.match(H.validate(cog, true), /인지활동지원/);
  assert.match(H.validate({ ...cog, items: [{ area: '인지활동지원(인지자극활동)', detail: 'x', cycle: '주', count: 3, minutes: 60 }] }, true), /함께하는 활동/);
  assert.equal(H.validate({ ...cog, items: [{ area: '인지활동지원(인지자극활동)', detail: 'x', cycle: '주', count: 3, minutes: 60 }], opinion: { direction: '수급자와 함께하는 활동으로 제공' } }, true), null);
}
console.log('homecare-plans 평가반영 ok');
assert.equal(H.assessAlerts({ written_on: '2026-06-10' }, { needs: null, basic: null }).length, 0, '기록 기능을 안 쓰면 누락 경고 생략');
console.log('homecare-plans null refs ok');
