// 근로소득 원천세(소득세·지방소득세) 신고·납부 기한과 신고서 작성용 합계 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const pad = x => String(x).padStart(2, '0');
  const n = v => Math.round(Number(v) || 0);
  const ymAdd = (ym, k) => { const [y, m] = ym.split('-').map(Number), t = y * 12 + (m - 1) + k; return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; };
  // 토·일이면 다음 월요일로(공휴일은 화면에서 안내)
  function nextBizDay(d) { const t = new Date(d + 'T00:00:00Z'), w = t.getUTCDay(); if (w === 6) t.setUTCDate(t.getUTCDate() + 2); if (w === 0) t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10); }
  // 귀속월 → 지급월(당월 지급 0, 다음 달 지급 1)
  const payMonthOf = (period, lag) => ymAdd(period, Number(lag) || 0);
  // 지급월 기준 신고·납부 기한: 매월은 다음 달 10일, 반기납부는 1~6월분 7월 10일·7~12월분 다음 해 1월 10일
  function dueOf(payMonth, semiannual) {
    const [y, m] = payMonth.split('-').map(Number);
    const ym = semiannual ? (m <= 6 ? `${y}-07` : `${y + 1}-01`) : ymAdd(payMonth, 1);
    return { raw: `${ym}-10`, due: nextBizDay(`${ym}-10`) };
  }
  // 신고서(원천징수이행상황신고서) 근로소득 간이세액(A01) 칸에 옮길 합계
  function summarize(entries) {
    const s = { persons: 0, taxable: 0, nontax: 0, gross: 0, incomeTax: 0, localTax: 0, localExpected: 0 };
    const seen = new Set();
    entries.forEach(e => {
      seen.add(e.employee_id);
      s.taxable += n(e.base_salary) + n(e.taxable_allowance); s.nontax += n(e.non_taxable_allowance); s.gross += n(e.gross_pay);
      s.incomeTax += n(e.income_tax); s.localTax += n(e.local_income_tax); s.localExpected += Math.floor(n(e.income_tax) * 0.1 / 10) * 10;
    });
    s.persons = seen.size;
    return s;
  }
  function alerts(row, today) {
    const f = row.filing || {}, out = [], left = Math.round((Date.parse(row.due + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
    const done = f.hometax_on && f.wetax_on && f.paid_on;
    if (!done && left < 0) out.push({ level: 'red', text: `신고·납부 기한(${row.due}) 지남 — 가산세가 붙을 수 있습니다` });
    else if (!done && left <= 7) out.push({ level: 'amber', text: `기한 ${left}일 남음 (${row.due})` });
    if (!done && left >= 0 && row.semiannual && row.sum.persons) { /* 반기납부: 기한 전까지는 정상 */ }
    if (row.sum.localTax !== row.sum.localExpected && Math.abs(row.sum.localTax - row.sum.localExpected) > row.sum.persons * 10) out.push({ level: 'brown', text: `지방소득세가 소득세의 10%와 다릅니다(급여대장 ${row.sum.localTax.toLocaleString('ko-KR')}원, 계산 ${row.sum.localExpected.toLocaleString('ko-KR')}원)` });
    if (row.periodStatus && row.periodStatus !== '확정' && row.periodStatus !== '신고반영') out.push({ level: 'amber', text: `급여대장이 아직 확정 전(${row.periodStatus})입니다` });
    return out;
  }
  // 반기납부면 반기(6개월)를 묶어서 한 번에 신고
  function groupForFiling(rows, semiannual) {
    if (!semiannual) return rows.map(r => ({ key: r.payMonth, label: `${r.payMonth} 지급분`, rows: [r], due: r.due }));
    const g = {};
    rows.forEach(r => { const [y, m] = r.payMonth.split('-').map(Number), k = `${y}-${m <= 6 ? 'H1' : 'H2'}`; (g[k] = g[k] || { key: k, label: `${y}년 ${m <= 6 ? '상반기(1~6월)' : '하반기(7~12월)'} 지급분`, rows: [], due: r.due }).rows.push(r); });
    return Object.values(g).sort((a, b) => b.key.localeCompare(a.key));
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const won = v => n(v).toLocaleString('ko-KR');
  function buildSheet(o) {
    const { label, rows, entries, empName, company, due } = o, s = summarize(entries);
    const lines = entries.slice().sort((a, b) => empName(a.employee_id).localeCompare(empName(b.employee_id), 'ko')).map(e => `<tr><td>${esc(e._month || '')}</td><td>${esc(empName(e.employee_id))}</td><td class="r">${won(n(e.base_salary) + n(e.taxable_allowance))}</td><td class="r">${won(e.non_taxable_allowance)}</td><td class="r">${won(e.gross_pay)}</td><td class="r">${won(e.income_tax)}</td><td class="r">${won(e.local_income_tax)}</td></tr>`).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>원천세 신고 자료 ${esc(label)}</title><style>@page{size:A4;margin:14mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}h3{margin:12px 0 4px;font-size:11pt}table{width:100%;border-collapse:collapse;margin:4px 0}th,td{border:1px solid #333;padding:5px}th{background:#eef2f7}.r{text-align:right}.big td{font-size:12pt}</style></head><body>
<h1>원천세(근로소득) 신고 자료</h1><p style="text-align:right;margin:0">${esc(company?.name || '')} · ${esc(label)} · 신고·납부 기한 ${esc(due)}</p>
<h3>1. 원천징수이행상황신고서(홈택스)에 옮길 값 — 근로소득 간이세액(A01)</h3>
<table class="big"><tr><th>인원</th><th>총지급액</th><th>소득세 등</th></tr><tr><td class="r">${s.persons}명</td><td class="r">${won(s.gross)}원</td><td class="r">${won(s.incomeTax)}원</td></tr></table>
<p style="font-size:9pt;margin:2px 0">※ 총지급액은 급여대장의 지급액 합계(비과세 ${won(s.nontax)}원 포함)입니다. 신고서의 총지급액에는 신고 대상이 아닌 비과세(식대 등)는 빼고, 제출 대상 비과세는 포함하는 등 항목 기준이 있으니 홈택스 안내에 따라 확인하세요.</p>
<h3>2. 지방소득세 특별징수(위택스)</h3><table class="big"><tr><th>인원</th><th>과세표준(원천징수 소득세)</th><th>지방소득세</th></tr><tr><td class="r">${s.persons}명</td><td class="r">${won(s.incomeTax)}원</td><td class="r">${won(s.localTax)}원</td></tr></table>
<h3>3. 직원별 내역</h3><table><thead><tr><th>귀속월</th><th>직원</th><th>과세 급여</th><th>비과세</th><th>지급액</th><th>소득세</th><th>지방소득세</th></tr></thead><tbody>${lines || '<tr><td colspan="7">자료가 없습니다.</td></tr>'}</tbody>
<tfoot><tr><th colspan="2">합계</th><th class="r">${won(s.taxable)}</th><th class="r">${won(s.nontax)}</th><th class="r">${won(s.gross)}</th><th class="r">${won(s.incomeTax)}</th><th class="r">${won(s.localTax)}</th></tr></tfoot></table>
<h3>4. 신고·납부 순서</h3><ol style="margin:0;padding-left:18px;line-height:1.7"><li>홈택스 로그인 → 신고/납부 → 세금신고 → 원천세 → 원천징수이행상황신고서 작성 → 저장·제출 → 최종 신고서 제출</li><li>위택스 로그인 → 신고하기 → 지방소득세 → 특별징수 → 단건 납부메뉴 → 내용 입력·제출</li><li>납부: 홈택스(국세납부 → 납부할 세액 조회 → 납부), 위택스(납부하기 → 전자번호 조회/납부 → 지방세)</li></ol>
<p style="font-size:9pt">대상 급여대장: ${rows.map(r => `${esc(r.period)}(${esc(r.periodStatus || '')})`).join(', ')}</p></body></html>`;
  }
  root.DHTaxFiling = { payMonthOf, dueOf, nextBizDay, summarize, alerts, groupForFiling, buildSheet, ymAdd };
})(globalThis);
