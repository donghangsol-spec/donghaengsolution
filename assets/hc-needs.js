// 재가 정기 욕구사정(회계연도 기준 연 1회 이상, 대면, 세부 8개 항목 + 종합소견) — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const ITEMS = [
    ['body', '신체상태', '일상생활동작(식사·이동·목욕·배설·옷 입기 등) 수행능력'],
    ['disease', '질병상태', '현재 증상, 복약·통증, 관리가 필요한 점(진단명은 적지 않음)'],
    ['rehab', '재활상태', '관절 움직임, 근력, 보행·운동 능력'],
    ['nursing', '간호처치상태', '욕창·상처, 배뇨·배변 관리 등 간호 처치 필요'],
    ['cognition', '인지상태', '기억력, 지남력, 판단력, 문제행동'],
    ['communication', '의사소통', '청력·시력, 말하기·이해하기'],
    ['family', '가족 및 환경상태', '동거·수발 가족, 주거환경, 경제상태'],
    ['resource', '자원이용 욕구', '필요한 서비스·지역사회자원, 수급자·보호자가 원하는 것']
  ];
  const MIN_SUMMARY = 30;
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function validate(a, today) {
    if (!a.recipient_id) return '수급자를 고르세요.';
    if (!D(a.date)) return '욕구사정 일자를 넣어 주세요.';
    if (today && a.date > today) return '욕구사정 일자가 오늘보다 늦습니다.';
    if (!a.writer) return '작성자(욕구사정을 한 직원)를 고르세요.';
    if (!a.face) return '수급자 가정을 방문해 대면으로 실시해야 인정됩니다.';
    const miss = ITEMS.filter(([k]) => !String(a.items?.[k] || '').trim()).map(x => x[1]);
    if (miss.length) return `세부 8개 항목을 모두 적어 주세요(빠진 항목: ${miss.join(', ')}).`;
    if (String(a.summary || '').trim().length < MIN_SUMMARY) return `종합소견(총평)을 서술형으로 충실하게 적어 주세요(${MIN_SUMMARY}자 이상).`;
    return null;
  }
  // 회계연도(1~12월) 기준 상태. 신규 수급자는 급여 시작일(계약 시작일)까지
  function status(rec, list, year, today) {
    const start = `${year}-01-01`, end = `${year}-12-31`;
    const isNew = !!(rec.contract_start && rec.contract_start >= start && rec.contract_start <= end);
    const due = isNew ? rec.contract_start : end;
    const xs = list.filter(a => a.date >= (isNew ? addDays(rec.contract_start, -60) : start) && a.date <= end).sort((a, b) => b.date.localeCompare(a.date));
    const last = xs[0] || null, issues = [];
    if (!last) {
      const left = Math.round((Date.parse(due) - Date.parse(today)) / 864e5);
      if (left < 0) issues.push({ level: 'red', text: `${year}년 욕구사정 없음(기한 ${due}${isNew ? ', 급여 시작일' : ''})` });
      else if (isNew || left <= 92) issues.push({ level: 'amber', text: `욕구사정 필요 — 기한 ${due}${isNew ? '(급여 시작 전)' : ` (${left}일 남음)`}` });
    } else if (isNew && !xs.some(a => a.date <= due)) issues.push({ level: 'amber', text: `신규 수급자는 급여 시작일(${due}) 전에 욕구사정을 해야 합니다` });
    return { due, isNew, last, issues };
  }
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  const STYLE = `@page{size:A4;margin:14mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0;line-height:1.55}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:16pt;margin:0 0 8px}table{width:100%;border-collapse:collapse;margin:4px 0}th,td{border:1px solid #333;padding:6px;vertical-align:top}th{background:#eef2f7;text-align:left;width:18%}`;
  function page(a, recName, writerName, company) {
    return `<section class="pg"><h1>욕구사정 기록지</h1><p style="text-align:right;margin:0">${esc(company?.name || '')}</p><table>
<tr><th>수급자명</th><td>${esc(recName)}</td><th>욕구사정 일자</th><td>${esc(a.date)}</td></tr>
<tr><th>작성자</th><td>${esc(writerName)}</td><th>방법</th><td>${a.face ? '가정 방문 대면' : ''}${a.explained ? ' · 방문목적·평가내용 설명함' : ''}</td></tr></table>
<table>${ITEMS.map(([k, l]) => `<tr><th>${esc(l)}</th><td style="min-height:40px">${nl(a.items?.[k])}</td></tr>`).join('')}
${a.change ? `<tr><th>이전 대비 변화</th><td>${nl(a.change)}</td></tr>` : ''}<tr><th>종합소견(총평)</th><td style="height:110px">${nl(a.summary)}</td></tr></table>
<p style="text-align:right;margin-top:16px">작성자 ${esc(writerName)} (서명)</p></section>`;
  }
  const doc = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
  const buildRecord = (a, recName, writerName, company) => doc(`${recName} 욕구사정 기록지`, page(a, recName, writerName, company));
  function buildYear(year, rows, empName, company) {
    return doc(`${year} 정기 욕구사정 현황`, `<section class="pg"><h1>${esc(year)}년 정기 욕구사정 현황</h1><p style="text-align:right;margin:0">${esc(company?.name || '')} · 회계연도 ${esc(year)}-01-01 ~ ${esc(year)}-12-31</p><table><thead><tr><th style="width:18%">수급자</th><th style="width:16%">욕구사정 일자</th><th style="width:14%">작성자</th><th>종합소견(요약)</th></tr></thead><tbody>${rows.map(({ rec, s }) => `<tr><td>${esc(rec.name)}${s.isNew ? '<br><small>신규</small>' : ''}</td><td>${s.last ? esc(s.last.date) : '<b>미실시</b>'}</td><td>${s.last ? esc(empName(s.last.writer)) : ''}</td><td>${s.last ? esc(String(s.last.summary || '').slice(0, 80)) : ''}</td></tr>`).join('') || '<tr><td colspan="4">대상이 없습니다.</td></tr>'}</tbody></table></section>`);
  }
  root.DHHcNeeds = { ITEMS, MIN_SUMMARY, validate, status, buildRecord, buildYear };
})(globalThis);
