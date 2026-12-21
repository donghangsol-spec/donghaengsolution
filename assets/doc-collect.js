// 재가 수급자 서류 월별 취합·회수 현황 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  // 손으로 확인하는 항목(사이트에 기록이 없는 종이 서류)
  const CHECKS = [
    ['rfid_check', 'RFID 전송내역 확인(시작·종료 시간)'],
    ['care_rec', '급여제공기록지 회수'],
    ['manual', '수기 작성분 회수(제공일·제공시간 확인)'],
    ['status_paper', '상태변화기록지 회수(서명·내용 확인)'],
    ['visit_paper', '업무수행일지 회수'],
    ['filed', '개인별 수급자 서류철에 보관']
  ];
  const lastDay = m => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, '0')}`; };
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  // 그 달에 서비스가 있었던 주(월요일 시작) 목록
  function serviceWeeks(dates) {
    const w = new Set(); dates.forEach(d => { const t = new Date(d + 'T00:00:00Z'), k = (t.getUTCDay() + 6) % 7; w.add(addDays(d, -k)); });
    return [...w].sort();
  }
  // 한 수급자의 한 달 현황. src: { visits, status, manuals, provides, plans, contracts, check } — 각 배열은 그 수급자 것만
  function rowFor(rec, month, src, svcDates) {
    const inM = d => String(d || '').startsWith(month), from = month + '-01', to = lastDay(month);
    const visit = (src.visits || []).filter(v => inM(v.record_date));
    const status = (src.status || []).filter(v => inM(v.record_date));
    const weeks = serviceWeeks((svcDates || []).filter(inM));
    const covered = weeks.filter(w => status.some(s => s.record_date >= w && s.record_date <= addDays(w, 6)));
    const manuals = (src.manuals || []).filter(v => inM(v.record_date));
    const provided = (src.provides || []).some(p => (p.data?.from || '') <= to && (p.data?.to || '') >= from);
    const plan = (src.plans || []).some(p => p.written_on <= to);
    const ck = src.check?.data || {};
    const noVisit = String(ck.no_visit_reason || '').trim();
    const miss = [];
    if (!visit.length && !noVisit) miss.push('업무수행일지(방문상담)');
    if (weeks.length && covered.length < weeks.length) miss.push(`상태변화기록 ${weeks.length - covered.length}주`);
    if ((svcDates || []).some(inM) && !provided) miss.push('기록지 제공대장');
    if (!plan) miss.push('급여제공계획서');
    const svc = (svcDates || []).some(inM);
    // 그 달에 해당 서류가 생길 일이 없으면 회수 체크도 요구하지 않음
    const need = { rfid_check: svc, manual: manuals.length > 0, care_rec: svc, status_paper: svc || status.length > 0, visit_paper: visit.length > 0, filed: true };
    CHECKS.forEach(([k, label]) => { if (need[k] && !ck[k]) miss.push(label); });
    return { visit: visit.length, noVisit, statusWeeks: weeks.length, statusCovered: covered.length, manuals: manuals.length, provided, plan, check: ck, miss };
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ox = b => b ? '○' : '<b>×</b>';
  function buildPrint(rows, month, company) {
    const body = rows.map(({ rec, r }) => `<tr><td>${esc(rec.name)}</td><td>${r.visit ? `○ ${r.visit}건` : r.noVisit ? `사유: ${esc(r.noVisit)}` : '<b>×</b>'}</td><td>${r.statusWeeks ? `${r.statusCovered}/${r.statusWeeks}주` : '-'}</td><td>${r.manuals ? `${r.manuals}건 ${r.check.manual ? '○' : '<b>미회수</b>'}` : '-'}</td><td>${ox(r.check.care_rec)}</td><td>${ox(r.check.status_paper)}</td><td>${ox(r.check.visit_paper)}</td><td>${ox(r.provided)}</td><td>${ox(r.plan)}</td><td>${ox(r.check.filed)}</td><td>${esc(r.check.memo || '')}</td></tr>`).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>수급자 서류 회수현황표 ${esc(month)}</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}.sub{text-align:right;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eef2f7}td:first-child,td:last-child{text-align:left}tr{page-break-inside:avoid}</style></head><body>
<h1>수급자 서류 회수현황표 (${esc(month)})</h1><p class="sub">${esc(company?.name || '')}</p>
<table><thead><tr><th>수급자</th><th>업무수행일지</th><th>상태변화기록</th><th>수기 작성분</th><th>급여제공기록지 회수</th><th>상태변화기록지 회수</th><th>업무수행일지 회수</th><th>기록지 제공대장</th><th>급여제공계획서</th><th>서류철 보관</th><th>메모</th></tr></thead><tbody>${body || '<tr><td colspan="11">수급자가 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt;margin-top:8px">※ 태그 미전송 급여제공기록지의 누락·오작성은 환수 대상입니다. 부득이한 사유(사망·입원 등)로 방문하지 못하면 업무수행일지에 사유를 적습니다.</p>
<table style="width:40%;margin-left:auto;margin-top:10px"><tr><th>확인자</th><td style="height:34px"></td><th>시설장</th><td></td></tr></table></body></html>`;
  }
  root.DHDocCollect = { CHECKS, lastDay, serviceWeeks, rowFor, buildPrint };
})(globalThis);
