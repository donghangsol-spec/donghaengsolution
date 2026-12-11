// 급여명세서(임금명세서) 모듈: 급여대장 한 줄을 근로기준법 제48조 제2항의 임금명세서로 만듭니다.
// 필수 기재사항: 성명·생년월일(또는 사원번호 등 특정 정보), 지급일, 임금 총액, 항목별 금액,
// 항목별 계산방법(출근일수·시간 등에 따라 달라지는 항목), 공제 항목별 금액과 총액.
(function (root) {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => Number(v || 0);
  const money = v => Math.round(num(v)).toLocaleString('ko-KR');
  const korDate = ymd => { const m = String(ymd || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[1]}년 ${+m[2]}월 ${+m[3]}일` : '-'; };

  const PAY_ITEMS = [['base_salary', '기본급'], ['taxable_allowance', '과세수당'], ['non_taxable_allowance', '비과세(식대 등)']];
  const DEDUCT_ITEMS = [['national_pension', '국민연금'], ['health_insurance', '건강보험'], ['long_term_care', '장기요양보험'], ['employment_insurance', '고용보험'], ['income_tax', '소득세'], ['local_income_tax', '지방소득세'], ['other_deduction', '기타공제']];

  // 급여대장 한 줄의 합계. DB가 계산해 둔 값이 있으면 그 값을 쓰고, 화면에서 직접 계산한 값과 다르면 알려줍니다.
  function totals(e) {
    const gross = PAY_ITEMS.reduce((s, [k]) => s + num(e[k]), 0);
    const deduct = DEDUCT_ITEMS.reduce((s, [k]) => s + num(e[k]), 0);
    const g = e.gross_pay ?? gross, d = e.total_deduction ?? deduct, n = e.net_pay ?? (g - d);
    return { gross: num(g), deduct: num(d), net: num(n), mismatch: num(g) !== gross || num(d) !== deduct || num(n) !== num(g) - num(d) };
  }

  function warnings(e, emp) {
    const out = [], t = totals(e);
    if (!emp) out.push('직원 정보를 찾을 수 없습니다.');
    if (t.gross > 0 && t.deduct === 0) out.push('공제 금액이 모두 0원입니다. 4대보험·소득세를 확인해 주세요.');
    if (e.payroll_type === '시간제' && (!num(e.work_hours) || !num(e.hourly_rate))) out.push('시간제인데 근무시간이나 시급이 비어 있습니다.');
    if (t.mismatch) out.push('합계가 항목 금액과 맞지 않습니다. 급여대장을 저장한 뒤 다시 출력해 주세요.');
    return out;
  }

  function calcMethod(e) {
    if (e.payroll_type === '시간제') {
      const h = num(e.work_hours), r = num(e.hourly_rate);
      return h && r ? `근무시간 ${h.toLocaleString('ko-KR')}시간 × 시급 ${money(r)}원` + (h * r !== num(e.base_salary) ? ` (급여대장 기본급 ${money(e.base_salary)}원)` : '') : '시간제';
    }
    return '월 기본급' + (num(e.work_hours) ? ` (소정근로시간 ${num(e.work_hours)}시간)` : '');
  }

  const STYLE = `@page{size:A4;margin:16mm 14mm}*{box-sizing:border-box}body{margin:0;font-family:"Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#111;font-size:12.5px;background:#fff}
.slip{max-width:182mm;margin:0 auto;position:relative}.slip+.slip{break-before:page;page-break-before:always}
h1{text-align:center;font-size:22px;margin:4px 0 4px;letter-spacing:1px}.sub{text-align:center;color:#444;margin-bottom:14px}
table{width:100%;border-collapse:collapse;margin-bottom:10px}th,td{border:1px solid #333;padding:7px 8px}th{background:#f2f2f2;text-align:left;font-weight:700;white-space:nowrap}td.n{text-align:right;font-variant-numeric:tabular-nums}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}.two table{margin:0}.cap{font-weight:800;margin:12px 0 5px}.tot th,.tot td{background:#fafafa;font-weight:800}
.net{border:2px solid #111;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;font-size:16px;font-weight:900;margin:12px 0}
.foot{margin-top:16px;display:flex;justify-content:space-between;align-items:flex-end;gap:10px}.foot .co{line-height:1.8}.note{font-size:10.5px;color:#444;margin-top:12px;line-height:1.6}
.info{table-layout:fixed}.info th{width:16%}.draft{position:absolute;top:0;right:0;border:2px solid #b91c1c;color:#b91c1c;font-weight:900;padding:3px 8px;transform:rotate(4deg);font-size:12px}`;

  function slip({ entry: e, employee: emp = {}, company = {}, periodMonth, payDate, status }) {
    const t = totals(e), [y, m] = String(periodMonth || '').split('-').map(Number);
    const confirmed = ['확정', '신고반영'].includes(status);
    const payRows = PAY_ITEMS.map(([k, label]) => `<tr><th>${label}</th><td class="n">${money(e[k])}</td><td>${k === 'base_salary' ? esc(calcMethod(e)) : ''}</td></tr>`).join('');
    const dedRows = DEDUCT_ITEMS.map(([k, label]) => `<tr><th>${label}</th><td class="n">${money(e[k])}</td></tr>`).join('');
    return `<section class="slip">${confirmed ? '' : '<div class="draft">확정 전 · 참고용</div>'}
<h1>임 금 명 세 서</h1><div class="sub">${y}년 ${m}월분 · 지급일 ${payDate ? korDate(payDate) : '-'}</div>
<table class="info"><tr><th>성 명</th><td>${esc(emp.name || '-')}</td><th>사 번</th><td>${esc(emp.employee_no || '-')}</td></tr>
<tr><th>생년월일</th><td>${korDate(emp.birth_date)}</td><th>직 종</th><td>${esc(emp.job_type || emp.employment_type || '-')}</td></tr>
<tr><th>급여구분</th><td>${esc(e.payroll_type || '-')}</td><th>근무시간</th><td>${num(e.work_hours) ? num(e.work_hours).toLocaleString('ko-KR') + '시간' : '-'}</td></tr></table>
<div class="two"><div><div class="cap">지급 내역</div><table><tr><th>항목</th><th style="text-align:right">금액(원)</th><th>계산방법</th></tr>${payRows}<tr class="tot"><th>지급총액</th><td class="n">${money(t.gross)}</td><td></td></tr></table></div>
<div><div class="cap">공제 내역</div><table><tr><th>항목</th><th style="text-align:right">금액(원)</th></tr>${dedRows}<tr class="tot"><th>공제총액</th><td class="n">${money(t.deduct)}</td></tr></table></div></div>
<div class="net"><span>실 지급액</span><span>${money(t.net)}원</span></div>
<div class="foot"><div class="co"><b>${esc(company.name || '')}</b>${company.business_registration_number ? `<br>사업자등록번호 ${esc(company.business_registration_number)}` : ''}</div><div>귀하의 노고에 감사드립니다.</div></div>
<div class="note">※ 근로기준법 제48조 제2항에 따른 임금명세서입니다. 4대보험·소득세 공제액은 급여대장에 입력된 금액입니다. 문의 사항은 담당자에게 연락해 주세요.</div></section>`;
  }

  function document_(slips, title) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${slips.join('')}</body></html>`;
  }

  function build({ entries, employees, company, periodMonth, payDate, status }) {
    const em = Object.fromEntries((employees || []).map(x => [x.id, x]));
    const list = [...entries].sort((a, b) => String(em[a.employee_id]?.name || '').localeCompare(String(em[b.employee_id]?.name || ''), 'ko'));
    const html = document_(list.map(e => slip({ entry: e, employee: em[e.employee_id], company, periodMonth, payDate, status })),
      `${periodMonth} 임금명세서${list.length === 1 ? ' - ' + (em[list[0].employee_id]?.name || '') : ''}`);
    const problems = list.map(e => ({ name: em[e.employee_id]?.name || '-', list: warnings(e, em[e.employee_id]) })).filter(x => x.list.length);
    return { html, problems };
  }

  // 지급일 기본값: 귀속월 다음 달의 지정일(말일 넘으면 말일)
  function defaultPayDate(periodMonth, day = 10) {
    const [y, m] = String(periodMonth).split('-').map(Number), ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`;
  }

  root.DHPayslip = { totals, warnings, calcMethod, build, defaultPayDate };
})(typeof globalThis !== 'undefined' ? globalThis : this);
