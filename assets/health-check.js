// 직원 건강검진(결핵검진 포함, 회계연도 연 1회·사무직 2년 1회) 결과통보서 수신·취합 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const AREAS = [['body', '신체계측'], ['urine', '요검사'], ['blood', '혈액검사'], ['image', '영상검사(흉부X선·결핵)'], ['judge', '결과판정']];
  const RECEIVE = ['직접 제출(종이)', '이메일', '문자(SMS)·사진', '검진기관 조회', '기타'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const addYears = (d, n) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;
  const complete = r => AREAS.every(([k]) => r.areas?.[k]);
  function validate(r, today) {
    if (!r.emp_id) return '직원을 고르세요.';
    if (!D(r.exam_on)) return '검진일을 넣어 주세요.';
    if (today && r.exam_on > today) return '검진일이 오늘보다 늦습니다.';
    if (r.issued_on && (!D(r.issued_on) || r.issued_on < r.exam_on)) return '발행일은 검진일 이후여야 합니다.';
    if (r.received_on && (!D(r.received_on) || r.received_on < r.exam_on)) return '수령일은 검진일 이후여야 합니다.';
    if (!r.issued_on && !r.received_on) return '결과통보서 발행일이나 기관이 받은 날(문자·이메일 수신일 등) 중 하나는 꼭 적어 주세요.';
    return null;
  }
  // 신규 직원: 근무 시작일까지 검진일·발행일(없으면 수령일)이 근무 시작일 기준 1년 이내인 결과통보서
  function preHireOk(r, start) {
    if (!r || !D(start)) return false;
    const from = addYears(start, -1);
    if (!(r.exam_on >= from && r.exam_on <= start)) return false;
    if (r.issued_on) return r.issued_on >= from && r.issued_on <= start;
    return !!r.received_on && r.received_on <= start;
  }
  // 한 직원의 연도 상태
  function status(emp, list, year, today, office) {
    const y = String(year), mine = list.filter(r => r.emp_id === emp.id).sort((a, b) => b.exam_on.localeCompare(a.exam_on));
    const inYear = mine.filter(r => r.exam_on.startsWith(y)), issues = [];
    const okYear = inYear.find(complete) || (office ? mine.find(r => r.exam_on.startsWith(String(Number(y) - 1)) && complete(r)) : null);
    const isNew = D(emp.hire_date) && emp.hire_date.startsWith(y);
    if (isNew) {
      const pre = mine.find(r => preHireOk(r, emp.hire_date));
      if (!pre) issues.push({ level: today >= emp.hire_date ? 'red' : 'amber', text: `신규 직원: 근무 시작일(${emp.hire_date})까지 1년 이내 건강검진 결과통보서(검진일·발행일 또는 수령일) 필요` });
      else if (!complete(pre)) issues.push({ level: 'red', text: '신규 제출 결과통보서에 5개 영역이 모두 확인되지 않습니다' });
    }
    if (inYear.length && !inYear.some(complete) && !okYear) issues.push({ level: 'red', text: '5개 영역(신체계측·요·혈액·영상·판정)이 모두 확인되지 않습니다 — 결핵 등 일부 검사만은 불인정' });
    if (!okYear) {
      const ended = today > `${y}-12-31`, q4 = today >= `${y}-10-01`;
      if (ended) issues.push({ level: 'red', text: `${y}년 건강검진 결과 없음` });
      else if (q4 && !inYear.length) issues.push({ level: 'amber', text: `${y}년 미검진 — 12월 31일 전에 검진 독려` });
      else if (!inYear.length) issues.push({ level: 'info', text: `${y}년 검진 전` });
    }
    const filed = inYear.length ? inYear.every(r => r.filed) : true;
    if (okYear && !filed) issues.push({ level: 'brown', text: '결과통보서 원본(사본) 보관 체크 안 됨' });
    return { done: !!okYear, last: okYear || mine[0] || null, isNew, issues };
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function buildChecklist(year, rows, company, noticeOn) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(year)} 직원 건강검진 체크리스트</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eef2f7}td.l{text-align:left}</style></head><body>
<h1>${esc(year)}년 직원 건강검진 여부 체크리스트</h1><p style="margin:0 0 4px">${esc(company?.name || '')} · 대상 기간 ${esc(year)}-01-01 ~ ${esc(year)}-12-31${noticeOn ? ` · 검진 안내일 ${esc(noticeOn)}` : ''}</p>
<table><thead><tr><th>번호</th><th>성명</th><th>직종</th><th>입사일</th><th>구분</th><th>검진일</th><th>발행일(수령일)</th><th>5개 영역</th><th>결과서 제출·보관</th><th>독려일</th><th class="l">비고</th></tr></thead><tbody>${rows.map(({ emp, s, office, nudged }, i) => { const r = s.last; return `<tr><td>${i + 1}</td><td>${esc(emp.name)}</td><td>${esc(emp.job_type || '')}</td><td>${esc(emp.hire_date || '')}</td><td>${office ? '사무직(2년)' : '매년'}${s.isNew ? '·신규' : ''}</td><td>${s.done ? esc(r.exam_on) : ''}</td><td>${s.done ? esc(r.issued_on || (r.received_on ? r.received_on + '(수령)' : '')) : ''}</td><td>${s.done ? 'O' : ''}</td><td>${s.done && r.filed ? 'O' : ''}</td><td>${esc(nudged || '')}</td><td class="l">${esc(s.issues.filter(x => x.level !== 'info').map(x => x.text).join(' / '))}</td></tr>`; }).join('') || '<tr><td colspan="11">직원이 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt">※ 노인복지법 시행규칙에 따라 대표자 겸 시설장, 고용된 시설장, 가족요양보호사를 포함한 모든 직원이 결핵검진을 포함한 건강진단을 회계연도마다 1번 이상 받습니다(사무직은 2년마다). 5개 영역(신체계측·요검사·혈액검사·영상검사·결과판정)이 확인되어야 하며, 보건소 등의 일부 전염성 질병 검사만으로는 인정되지 않습니다. 검진 결과(질병명 등)는 이 표에 적지 않습니다.</p></body></html>`;
  }
  root.DHHealthCheck = { AREAS, RECEIVE, validate, preHireOk, complete, status, buildChecklist };
})(globalThis);
