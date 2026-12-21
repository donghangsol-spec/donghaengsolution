// 임금명세서 교부(근로기준법 제48조) 기록·점검 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const METHODS = ['서면 직접 전달', '이메일', '문자(SMS·MMS)', '카카오톡 등 모바일 메신저', '사내 전산망 게시'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  // 임금을 줄 때 명세서도 같이 줘야 하므로 지급일이 지났는데 교부 기록이 없으면 경고
  function status(empIds, items, payDate, today) {
    const out = { issued: 0, missing: [], bounced: [] };
    empIds.forEach(id => {
      const it = items?.[id];
      if (it?.on && !it.bounced) out.issued++;
      else if (it?.bounced) out.bounced.push(id);
      else if (D(payDate) && today >= payDate) out.missing.push(id);
    });
    return out;
  }
  function validate(it) {
    if (!D(it.on)) return '교부한 날짜를 입력하세요.';
    if (!METHODS.includes(it.method)) return '교부 방법을 고르세요.';
    return null;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function buildLedger(o) {
    const { month, payDate, employees, items, company } = o;
    const rows = employees.map(e => { const it = items?.[e.id] || {}; return `<tr><td>${esc(e.name)}</td><td>${esc(it.on || '')}</td><td>${esc(it.method || '')}</td><td>${it.bounced ? '<b>반송·미수신</b>' : it.on ? '교부' : '<b>미교부</b>'}</td><td>${esc(it.memo || '')}</td><td style="width:18%">${it.method === '서면 직접 전달' ? '' : it.on ? '해당 없음' : ''}</td></tr>`; }).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>임금명세서 교부대장 ${esc(month)}</title><style>@page{size:A4;margin:14mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:6px}th{background:#eef2f7}</style></head><body>
<h1>임금명세서 교부대장 (${esc(month)}분)</h1><p style="text-align:right;margin:0 0 6px">${esc(company?.name || '')} · 임금 지급일 ${esc(payDate || '')}</p>
<table><thead><tr><th>직원</th><th>교부일</th><th>방법</th><th>상태</th><th>메모</th><th>수령 서명(서면)</th></tr></thead><tbody>${rows || '<tr><td colspan="6">직원이 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt;margin-top:8px">※ 임금명세서는 임금을 지급할 때 서면 또는 전자문서(이메일·문자·모바일 메신저 등)로 교부합니다(근로기준법 제48조). 이메일은 발송한 때 교부한 것으로 보나, 반송되면 다시 보내야 합니다. 교부 의무를 어기면 500만원 이하 과태료(제116조) 대상입니다.</p></body></html>`;
  }
  root.DHPayslipIssue = { METHODS, status, validate, buildLedger };
})(globalThis);
