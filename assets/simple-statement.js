// 근로소득 간이지급명세서 제출 기한·자료 — 화면 없이 테스트 가능
// 2026년 지급분까지: 반기 제출(1~6월분 7월 말일, 7~12월분 다음 해 1월 말일)
// 2027년 지급분부터: 매월 제출(지급한 달의 다음 달 말일). 2027년 지급분(반기납부자는 2028년 지급분까지)은 반기 기한까지 내면 미제출 가산세 면제.
(function (root) {
  'use strict';
  const pad = x => String(x).padStart(2, '0');
  const n = v => Math.round(Number(v) || 0);
  const ymAdd = (ym, k) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; };
  const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
  const FIXED = ['01-01', '03-01', '05-05', '06-06', '08-15', '10-03', '10-09', '12-25'];
  // 토·일·양력 공휴일이면 다음 날(설·추석·대체공휴일은 직접 확인)
  function nextBizDay(d) { const t = new Date(d + 'T00:00:00Z'); for (;;) { const w = t.getUTCDay(), md = t.toISOString().slice(5, 10); if (w === 0 || w === 6 || FIXED.includes(md)) t.setUTCDate(t.getUTCDate() + 1); else return t.toISOString().slice(0, 10); } }
  const halfKey = pm => `${pm.slice(0, 4)}-${Number(pm.slice(5, 7)) <= 6 ? 'H1' : 'H2'}`;
  const halfDue = pm => { const [y, m] = pm.split('-').map(Number); return nextBizDay(lastDay(m <= 6 ? `${y}-07` : `${y + 1}-01`)); };
  const halfLabel = k => `${k.slice(0, 4)}년 ${k.endsWith('H1') ? '상반기(1~6월)' : '하반기(7~12월)'} 지급분`;
  // 지급월 → 제출 단위
  function unitOf(payMonth, semiWithholding) {
    if (payMonth < '2027-01') { const k = halfKey(payMonth); return { key: 'S-' + k, label: halfLabel(k), mode: '반기', due: halfDue(payMonth), grace: '' }; }
    const y = Number(payMonth.slice(0, 4)), graceOk = y === 2027 || (semiWithholding && y === 2028);
    return { key: 'M-' + payMonth, label: `${payMonth} 지급분`, mode: '매월', due: nextBizDay(lastDay(ymAdd(payMonth, 1))), grace: graceOk ? halfDue(payMonth) : '' };
  }
  // rows: [{payMonth, period, entries:[{employee_id, base_salary, taxable_allowance, non_taxable_allowance, gross_pay}]}]
  function group(rows, semiWithholding) {
    const g = {};
    rows.forEach(r => { const u = unitOf(r.payMonth, semiWithholding); (g[u.key] = g[u.key] || { ...u, rows: [] }).rows.push(r); });
    return Object.values(g).map(u => ({ ...u, rows: u.rows.sort((a, b) => a.payMonth.localeCompare(b.payMonth)), persons: new Set(u.rows.flatMap(r => r.entries.map(e => e.employee_id))).size, taxable: u.rows.reduce((s, r) => s + r.entries.reduce((a, e) => a + n(e.base_salary) + n(e.taxable_allowance), 0), 0) })).sort((a, b) => b.key.slice(2).localeCompare(a.key.slice(2)));
  }
  function alerts(u, filedOn, today) {
    if (filedOn) return filedOn > (u.grace || u.due) ? [{ level: 'brown', text: `기한(${u.grace || u.due}) 뒤에 제출 — 가산세 고지 여부 확인` }] : [];
    const left = Math.round((Date.parse(u.due + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
    if (left < 0) {
      if (u.grace && today <= u.grace) return [{ level: 'amber', text: `매월 기한(${u.due}) 지남 — ${u.grace}까지 내면 가산세 면제` }];
      return [{ level: 'red', text: `제출 기한(${u.grace || u.due}) 지남 — 미제출 가산세(지급액의 0.25%) 대상` }];
    }
    if (left <= 14) return [{ level: 'amber', text: `제출 기한 ${left}일 남음 (${u.due})` }];
    return [];
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const won = v => n(v).toLocaleString('ko-KR');
  // 직원 × 지급월 과세 근로소득 표(홈택스 입력용)
  function buildSheet(u, empName, company) {
    const months = u.rows.map(r => r.payMonth), ids = [...new Set(u.rows.flatMap(r => r.entries.map(e => e.employee_id)))].sort((a, b) => empName(a).localeCompare(empName(b), 'ko'));
    const cell = (id, r) => r.entries.filter(e => e.employee_id === id).reduce((s, e) => ({ t: s.t + n(e.base_salary) + n(e.taxable_allowance), x: s.x + n(e.non_taxable_allowance) }), { t: 0, x: 0 });
    const body = ids.map(id => { const cs = u.rows.map(r => cell(id, r)), tot = cs.reduce((s, c) => s + c.t, 0), nt = cs.reduce((s, c) => s + c.x, 0); return `<tr><td>${esc(empName(id))}</td>${cs.map(c => `<td class="r">${c.t ? won(c.t) : ''}</td>`).join('')}<td class="r"><b>${won(tot)}</b></td><td class="r">${won(nt)}</td></tr>`; }).join('');
    const colTot = u.rows.map(r => r.entries.reduce((s, e) => s + n(e.base_salary) + n(e.taxable_allowance), 0));
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>간이지급명세서 자료 ${esc(u.label)}</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}h3{margin:12px 0 4px;font-size:11pt}table{width:100%;border-collapse:collapse;margin:4px 0}th,td{border:1px solid #333;padding:5px}th{background:#eef2f7}.r{text-align:right}</style></head><body>
<h1>근로소득 간이지급명세서 제출 자료</h1><p style="text-align:right;margin:0">${esc(company?.name || '')} · ${esc(u.label)}(${esc(u.mode)} 제출) · 제출 기한 ${esc(u.due)}${u.grace ? ` (가산세 면제 ${esc(u.grace)}까지)` : ''}</p>
<h3>1. 직원별 지급월별 과세 근로소득(원)</h3><table><thead><tr><th>직원</th>${months.map(m => `<th>${esc(m)} 지급</th>`).join('')}<th>합계</th><th>비과세(참고)</th></tr></thead><tbody>${body || `<tr><td colspan="${months.length + 3}">자료가 없습니다.</td></tr>`}</tbody>
<tfoot><tr><th>합계</th>${colTot.map(v => `<th class="r">${won(v)}</th>`).join('')}<th class="r">${won(u.taxable)}</th><th></th></tr></tfoot></table>
<p style="font-size:9pt;margin:2px 0">※ 금액은 급여대장의 기본급+과세수당입니다. 월별 구분은 근무한 달이 아니라 <b>급여를 지급한 달</b> 기준입니다. 주민등록번호와 근무기간은 이 사이트에 저장하지 않으니 홈택스 화면에서 직원별로 확인·입력하세요.</p>
<h3>2. 홈택스 제출 순서</h3><ol style="margin:0;padding-left:18px;line-height:1.7"><li>홈택스 로그인 → 지급명세·자료제출·공익법인 → 간이지급명세서 → 간이지급명세서(근로소득)</li><li>제출 방식에서 [직접작성제출방식(정기제출)] 선택</li><li>기본정보 입력(원천징수의무자 기본사항, 제출구분)</li><li>상세내역 입력: 소득자 인적사항과 위 표의 ${u.mode === '반기' ? '6개월 근로소득을 지급월별로 구분해' : '그 달 근로소득을'} 입력</li><li>제출내용 확인·수정 후 제출 → 접수증 보관</li></ol>
<p style="font-size:9pt">주의: 기한까지 내지 않거나 불분명·허위로 내면 각각 제출 대상 소득금액의 0.25%가 가산세로 붙습니다. 외부 강사료 등 사업소득을 지급했다면 사업소득 간이지급명세서는 매월(다음 달 말일) 따로 제출합니다.</p></body></html>`;
  }
  root.DHSimpleStmt = { unitOf, group, alerts, buildSheet, nextBizDay, halfDue };
})(globalThis);
