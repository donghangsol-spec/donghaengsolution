// 범죄경력 조회 회신서 갱신(연 1회 이상, 운영자·종사자·취업예정자) — 화면 없이 테스트 가능
// 조회 결과(범죄경력 내용)는 저장하지 않고, 조회·회신·보관 여부만 기록합니다.
(function (root) {
  'use strict';
  const METHODS = ['직접 방문(경찰서 민원실)', '인터넷(범죄경력회보서 발급시스템)', '본인 발급 회보서 제출(취업예정자)'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function validate(r, today) {
    if (!r.person_id) return '대상자를 고르세요.';
    if (!METHODS.includes(r.method)) return '조회 방법을 고르세요.';
    if (!D(r.reply_on)) return '회신(발급)일을 넣어 주세요.';
    if (today && r.reply_on > today) return '회신일이 오늘보다 늦습니다.';
    if (r.requested_on && (!D(r.requested_on) || r.requested_on > r.reply_on)) return '신청일은 회신일과 같거나 빨라야 합니다.';
    return null;
  }
  // p: { id, name, kind:'운영자'|'종사자'|'취업예정자', hire_date }
  function status(p, recs, year, today) {
    const y = String(year), mine = recs.filter(r => r.person_id === p.id).sort((a, b) => b.reply_on.localeCompare(a.reply_on));
    const inYear = mine.find(r => r.reply_on.startsWith(y)), issues = [];
    const isNew = D(p.hire_date) && (p.hire_date.startsWith(y) || p.kind === '취업예정자');
    if (isNew && !(mine.some(r => r.reply_on <= p.hire_date))) {
      const late = today >= p.hire_date;
      issues.push({ level: late ? 'red' : 'amber', text: `${p.kind === '취업예정자' ? '취업예정자' : '신규 직원'}: 근무 시작일(${p.hire_date}) 전에 범죄경력 조회 회신서 필요` });
    }
    if (!inYear) {
      if (today > `${y}-12-31`) issues.push({ level: 'red', text: `${y}년 범죄경력 조회 없음` });
      else if (today >= `${y}-10-01`) issues.push({ level: 'amber', text: `${y}년 범죄경력 조회 아직 안 함 — 12월 31일 전에 조회` });
      else issues.push({ level: 'info', text: `${y}년 조회 전` });
    } else if (!inYear.filed) issues.push({ level: 'brown', text: '회신서 기관 보관 체크 안 됨' });
    return { done: !!inYear, last: inYear || mine[0] || null, issues };
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function buildLedger(year, rows, company) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(year)} 범죄경력 조회 관리대장</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eef2f7}td.l{text-align:left}</style></head><body>
<h1>${esc(year)}년 범죄경력 조회 관리대장</h1><p style="margin:0 0 4px">${esc(company?.name || '')} · 노인복지법 제39조의17(노인관련기관의 취업제한 등)에 따라 운영자·종사자·취업예정자를 연 1회 이상 조회</p>
<table><thead><tr><th>번호</th><th>구분</th><th>성명</th><th>입사(예정)일</th><th>조회 방법</th><th>신청일</th><th>회신일</th><th>회신서 보관</th><th class="l">비고</th></tr></thead><tbody>${rows.map(({ p, s }, i) => { const r = s.done ? s.last : null; return `<tr><td>${i + 1}</td><td>${esc(p.kind)}</td><td>${esc(p.name)}</td><td>${esc(p.hire_date || '')}</td><td>${r ? esc(r.method) : ''}</td><td>${r ? esc(r.requested_on || '') : ''}</td><td>${r ? esc(r.reply_on) : ''}</td><td>${r?.filed ? 'O' : ''}</td><td class="l">${esc(s.issues.filter(x => x.level !== 'info').map(x => x.text).join(' / '))}</td></tr>`; }).join('') || '<tr><td colspan="9">대상자가 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt">※ 조회 결과(범죄경력 내용)는 이 대장에 적지 않고 회신서 원본으로만 보관합니다.</p></body></html>`;
  }
  root.DHCrimeCheck = { METHODS, validate, status, buildLedger };
})(globalThis);
