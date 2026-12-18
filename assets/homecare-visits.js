// 재가 업무수행일지(사회복지사·관리자 월 방문상담) 계산 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const TARGETS = ['수급자 본인', '보호자', '수급자·보호자'];
  const pad = n => String(n).padStart(2, '0');
  const toMin = t => { const m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  function minutes(start, end) { const a = toMin(start), b = toMin(end); return a == null || b == null ? null : b - a; }
  const ym = d => String(d || '').slice(0, 7);
  function addMonthsYm(y, n) { const [a, b] = y.split('-').map(Number), t = a * 12 + (b - 1) + n; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; }
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  // 저장 전 확인: error는 저장을 막고, warns는 알려만 줍니다.
  function validate(v, rec) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) return { error: '상담일을 입력하세요.', warns: [] };
    if (!v.staff_id) return { error: '상담한 직원(사회복지사·관리자)을 고르세요.', warns: [] };
    const m = minutes(v.start, v.end);
    if (m == null) return { error: '상담 시작·끝 시간을 입력하세요.', warns: [] };
    if (m <= 0) return { error: '끝 시간이 시작 시간보다 늦어야 합니다.', warns: [] };
    if (!v.target) return { error: '상담 대상자를 고르세요.', warns: [] };
    if (!String(v.content || '').trim()) return { error: '상담 내용을 입력하세요.', warns: [] };
    const warns = [];
    if (m < 20) warns.push(`상담 시간이 ${m}분입니다. 급여제공 시간 중 20분 이상이어야 가산 인정 기준에 맞습니다.`);
    if (v.target !== '수급자 본인' && !String(v.target_rel || '').trim()) warns.push('보호자와 상담했다면 관계(예: 딸)를 적어 두세요.');
    if (!String(v.assess || '').trim() || !String(v.plan || '').trim()) warns.push('기초 내용(욕구사정 요약·급여제공계획 요약)이 비어 있습니다.');
    if (rec?.care_grade === '5등급' && !String(v.cog_plan || '').trim()) warns.push('5등급 수급자는 인지활동 프로그램 제공 계획을 꼭 써야 합니다.');
    if (!v.signed) warns.push('상담 후 서명을 받았는지 확인하세요.');
    if (!v.tag_ok) warns.push('업무수행일지 시간과 사회복지사 태그 전송 시간이 맞는지 확인하세요.');
    return { error: null, warns };
  }

  // 수급자 한 명의 경고. visits는 그 수급자의 기록(data 포함), month는 'YYYY-MM'.
  function alerts(rec, visits, month, today) {
    const out = [], mine = visits.filter(v => v.recipient_id === rec.id).sort((a, b) => b.record_date.localeCompare(a.record_date));
    const thisMonth = mine.filter(v => ym(v.record_date) === month);
    const last = mine.find(v => ym(v.record_date) <= month);
    const started = ym(rec.contract_start || rec.created_at || '') || '0000-00';
    if (!thisMonth.length && started <= month) {
      const since = last ? ym(last.record_date) : null;
      if (since && since <= addMonthsYm(month, -3)) out.push({ level: 'red', text: `${since} 이후 3개월 넘게 방문상담 없음` });
      else out.push({ level: 'amber', text: '이번 달 방문상담 없음' });
    }
    thisMonth.filter(v => { const m = minutes(v.data?.start, v.data?.end); return m != null && m < 20; }).forEach(v => out.push({ level: 'amber', text: `${v.record_date.slice(5)} 상담 20분 미만` }));
    mine.filter(v => v.data?.reflect && !v.data?.reflected_on).forEach(v => {
      const due = addDays(v.record_date, 30), left = daysBetween(today, due);
      out.push(left < 0 ? { level: 'red', text: `${v.record_date.slice(5)} 상담 욕구 계획 반영 기한 지남` } : { level: 'brown', text: `상담 욕구 계획 반영 D-${left}` });
    });
    if (rec.care_grade === '5등급' && thisMonth.length && !thisMonth.some(v => String(v.data?.cog_plan || '').trim())) out.push({ level: 'amber', text: '5등급 인지활동 계획 미작성' });
    return out;
  }

  // 이번 달 요약
  function summary(recs, visits, month) {
    const active = recs.filter(r => (ym(r.contract_start || r.created_at || '') || '0000-00') <= month);
    const done = new Set(visits.filter(v => ym(v.record_date) === month).map(v => v.recipient_id));
    return { total: active.length, visited: active.filter(r => done.has(r.id)).length, count: visits.filter(v => ym(v.record_date) === month).length };
  }

  // 최근 급여제공계획서에서 기초 내용 요약 만들기
  function fromPlan(plan) {
    if (!plan) return { assess: '', plan: '' };
    const items = Array.isArray(plan.items) ? plan.items : [];
    const uniq = a => [...new Set(a.filter(Boolean))];
    return {
      assess: uniq(items.map(i => [i.area, i.need].filter(Boolean).join(': '))).join(' / ').slice(0, 600),
      plan: uniq(items.map(i => [i.detail, i.cycle && i.count ? `${i.cycle} ${i.count}회` : ''].filter(Boolean).join(' '))).join(' / ').slice(0, 600)
    };
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  // 출력: 한 건에 한 쪽
  function buildPrint(list, ctx) {
    const { recById = {}, empName = () => '', company = {}, title = '업무수행일지' } = ctx || {};
    const pages = list.map(v => {
      const d = v.data || {}, r = recById[v.recipient_id] || {}, m = minutes(d.start, d.end);
      return `<section class="pg"><h1>업무수행일지 (방문상담)</h1><p class="org">${esc(company.name || '')}</p>
<table><tr><th>수급자</th><td>${esc(r.name || '')}</td><th>등급</th><td>${esc(r.care_grade || '')}</td></tr>
<tr><th>상담일시</th><td colspan="3">${esc(v.record_date)} ${esc(d.start || '')} ~ ${esc(d.end || '')}${m != null ? ` (${m}분)` : ''}</td></tr>
<tr><th>상담직원</th><td>${esc(empName(d.staff_id))}</td><th>상담대상자(관계)</th><td>${esc(d.target || '')}${d.target_rel ? ` (${esc(d.target_rel)})` : ''}</td></tr>
<tr><th>욕구사정 요약</th><td colspan="3" class="tx">${nl(d.assess)}</td></tr>
<tr><th>급여제공계획 요약</th><td colspan="3" class="tx">${nl(d.plan)}</td></tr>
<tr><th>인지활동 프로그램<br>제공 계획</th><td colspan="3" class="tx">${nl(d.cog_plan)}</td></tr>
<tr><th>수급자 상태</th><td colspan="3" class="tx">${nl(d.state)}</td></tr>
<tr><th>상담 내용<br>(급여제공 확인)</th><td colspan="3" class="tx big">${nl(d.content)}</td></tr>
<tr><th>욕구·요구사항</th><td colspan="3" class="tx">${nl(d.needs)}${d.reflect ? `<br><b>급여제공계획 반영${d.reflected_on ? ': ' + esc(d.reflected_on) : ' 필요 (상담일로부터 30일 이내)'}</b>` : ''}</td></tr>
<tr><th>시설장 보고·조치</th><td colspan="3" class="tx">${nl(d.report)}</td></tr></table>
<table class="sign"><tr><th>상담직원</th><td>${esc(empName(d.staff_id))} (서명)</td><th>상담대상자</th><td>(서명)</td><th>시설장</th><td>(인)</td></tr></table></section>`;
    }).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:A4;margin:14mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:11pt;color:#111;margin:0}
.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:18pt;margin:0 0 4px}.org{text-align:right;margin:0 0 8px}
table{width:100%;border-collapse:collapse;margin-bottom:8px}th,td{border:1px solid #333;padding:6px;vertical-align:top}th{background:#eef2f7;width:18%;font-weight:600;text-align:center}
.tx{min-height:40px;height:44px}.big{height:150px}.sign th{width:12%}</style></head><body>${pages || '<p>출력할 기록이 없습니다.</p>'}</body></html>`;
  }

  root.DHHomecareVisits = { TARGETS, minutes, validate, alerts, summary, fromPlan, buildPrint, addMonthsYm, addDays };
})(globalThis);
