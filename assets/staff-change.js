// 급여제공직원 변경 → 인계·소개·14일 이내 상담일지 점검 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const METHODS = ['방문', '유선(전화)'];
  const TARGETS = ['수급자 본인', '보호자', '수급자·보호자'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  // 새 직원 급여개시일을 1일째로 세어 14일째(토·공휴일 포함)까지
  const dueOf = start => addDays(start, 13);

  // 예외: 바로 앞 변경(A→B)이 14일이 안 돼서 원래 직원 A로 다시 바뀐 경우(B→A)는 A 재교체 상담을 안 해도 됨
  function exceptionOk(chg, all) {
    const d = chg.data || chg, start = chg.record_date || d.start;
    const prev = all.filter(x => x.recipient_id === chg.recipient_id && x.id !== chg.id && (x.data?.service || '') === (d.service || '') && x.record_date < start).sort((a, b) => b.record_date.localeCompare(a.record_date))[0];
    return !!(prev && prev.data?.old_id && prev.data.old_id === d.new_id && prev.data.new_id === d.old_id && days(prev.record_date, start) < 14);
  }
  function validate(c, all, recId) {
    if (!D(c.start)) return { error: '새 직원의 급여 시작일을 입력하세요.', warns: [] };
    if (!c.new_id) return { error: '새로 맡은 직원을 고르세요.', warns: [] };
    if (c.old_id && c.old_id === c.new_id) return { error: '이전 직원과 새 직원이 같습니다.', warns: [] };
    if (c.consult_on && c.consult_on < c.start) return { error: '상담일은 새 직원 급여 시작일 이후여야 합니다(바뀐 뒤 받은 급여에 대한 의견).', warns: [] };
    if (c.consult_on && (!c.consult_method || !String(c.opinion || '').trim())) return { error: '상담했으면 방법(방문·유선)과 수급자(보호자) 의견을 적으세요.', warns: [] };
    const warns = [];
    if (!String(c.handover || '').trim()) warns.push('업무 인계 내용(건강상태, 가정·생활환경, 특이사항)을 적으세요.');
    if (!c.intro_on) warns.push('관리자가 동행해 새 직원을 급여 시작 전까지 소개했는지 적으세요.');
    else if (c.intro_on > c.start) warns.push('새 직원 소개는 급여를 시작하기 전까지 해야 합니다.');
    if (c.consult_on && c.consult_on > dueOf(c.start) && !c.exception) warns.push(`상담일이 기한(${dueOf(c.start)})을 넘었습니다.`);
    if (c.exception && !exceptionOk({ recipient_id: recId, record_date: c.start, data: c, id: c.id }, all || [])) warns.push('재교체 예외는 바로 앞 변경이 14일이 안 돼 원래 직원으로 돌아온 경우만 해당합니다. 확인하세요.');
    return { error: null, warns };
  }
  function status(chg, all, today) {
    const d = chg.data || {}, due = dueOf(chg.record_date);
    if (d.exception && exceptionOk(chg, all)) return { level: 'ok', text: '재교체 예외(상담 생략 가능)' };
    if (d.consult_on) return d.consult_on <= due ? { level: 'ok', text: `상담 완료 ${d.consult_on}` } : { level: 'brown', text: `상담 늦음 ${d.consult_on} (기한 ${due})` };
    const left = days(today, due);
    if (chg.record_date > today) return { level: 'amber', text: `${chg.record_date.slice(5)} 급여 시작 예정 — ${d.intro_on ? '소개 완료' : '시작 전 관리자 동행 소개'}` };
    return left < 0 ? { level: 'red', text: `직원 변경 상담 기한(${due.slice(5)}) 지남` } : { level: 'amber', text: `직원 변경 상담 ${left}일 남음 (${due.slice(5)}까지)` };
  }
  // 일정에서 직원이 바뀐 것으로 보이는 경우 찾기: 수급자·서비스별로 최근 새로 나타난 직원(이미 등록한 변경은 제외)
  function detect(schedules, changes, today, lookback = 30) {
    const out = [], by = {};
    schedules.filter(s => s.caregiver_id && s.service_date <= addDays(today, 14)).forEach(s => { const k = s.recipient_id + '|' + (s.service_type || ''); (by[k] = by[k] || []).push(s); });
    Object.entries(by).forEach(([k, list]) => {
      list.sort((a, b) => a.service_date.localeCompare(b.service_date));
      const first = {}; list.forEach(s => { if (!first[s.caregiver_id]) first[s.caregiver_id] = s.service_date; });
      const [rid, service] = k.split('|');
      Object.entries(first).forEach(([cg, d]) => {
        if (d < addDays(today, -lookback)) return;
        const before = list.filter(s => s.service_date < d && s.caregiver_id !== cg);
        if (!before.length) return;
        const after = list.filter(s => s.caregiver_id === cg).length;
        if (after < 2) return; // 하루 대체 근무는 제외
        if (changes.some(c => c.recipient_id === rid && c.data?.new_id === cg && Math.abs(days(c.record_date, d)) <= 14)) return;
        // 하루 대체 근무자 말고 그 전에 가장 많이 맡던 직원을 이전 직원으로
        const cnt = {}; before.filter(s => s.service_date >= addDays(d, -30)).forEach(s => { cnt[s.caregiver_id] = (cnt[s.caregiver_id] || 0) + 1; });
        const old = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || before[before.length - 1].caregiver_id;
        out.push({ recipient_id: rid, service, start: d, new_id: cg, old_id: old });
      });
    });
    return out.sort((a, b) => a.start.localeCompare(b.start));
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  function buildPrint(chg, ctx) {
    const { rec = {}, empName = () => '', company = {} } = ctx || {}, d = chg.data || {};
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>상담일지(직원 변경) ${esc(rec.name || '')}</title><style>@page{size:A4;margin:15mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:11pt;color:#111;margin:0}h1{text-align:center;font-size:18pt;margin:0 0 4px}.org{text-align:right;margin:0 0 8px}table{width:100%;border-collapse:collapse;margin-bottom:8px}th,td{border:1px solid #333;padding:6px;vertical-align:top}th{background:#eef2f7;width:20%}.tx{height:70px}.big{height:150px}</style></head><body>
<h1>상담일지 (급여제공직원 변경)</h1><p class="org">${esc(company.name || '')}</p>
<table><tr><th>수급자</th><td>${esc(rec.name || '')} ${esc(rec.care_grade || '')}</td><th>급여 종류</th><td>${esc(d.service || '')}</td></tr>
<tr><th>이전 직원</th><td>${esc(empName(d.old_id))}</td><th>새 직원</th><td>${esc(empName(d.new_id))}</td></tr>
<tr><th>새 직원 급여 시작일</th><td>${esc(chg.record_date)}</td><th>상담 기한</th><td>${esc(dueOf(chg.record_date))}</td></tr>
<tr><th>업무 인계</th><td colspan="3" class="tx">${nl(d.handover)}${d.handover_on ? `<br><small>인계일 ${esc(d.handover_on)}</small>` : ''}</td></tr>
<tr><th>새 직원 소개</th><td colspan="3">${esc(d.intro_on || '')} ${d.intro_by ? `(동행: ${esc(empName(d.intro_by))})` : ''}</td></tr>
<tr><th>상담일시·방법</th><td>${esc(d.consult_on || '')} ${esc(d.consult_method || '')}</td><th>상담 대상</th><td>${esc(d.consult_target || '')}${d.consult_rel ? ` (${esc(d.consult_rel)})` : ''}</td></tr>
<tr><th>바뀐 직원의 급여에 대한 수급자(보호자) 의견</th><td colspan="3" class="big">${nl(d.opinion)}</td></tr>
<tr><th>조치 사항</th><td colspan="3" class="tx">${nl(d.action)}</td></tr></table>
<table><tr><th>상담자</th><td>${esc(empName(d.consult_by))} (서명)</td><th>시설장</th><td>(인)</td></tr></table></body></html>`;
  }
  root.DHStaffChange = { METHODS, TARGETS, dueOf, exceptionOk, validate, status, detect, buildPrint, addDays };
})(globalThis);
