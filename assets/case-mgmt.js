// 사례관리 회의(반기 1회 이상) + 30일 내 급여 반영 + 해결여부 평가 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const REFLECT = ['급여제공계획 변경', '급여제공기록지에 반영 내용 기록', '지역사회자원 연계'];
  const RESOLVED = ['해결', '일부 해결', '미해결'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  const halfOf = d => `${d.slice(0, 4)}-${Number(d.slice(5, 7)) <= 6 ? '상반기' : '하반기'}`;
  const reflectDue = m => addDays(m.date, 30);          // 회의 다음 날부터 30일
  const evalDue = t => (D(t.reflect_on) ? addDays(t.reflect_on, 30) : '');
  const jobOf = j => { j = String(j || ''); if (/간호/.test(j)) return '간호(조무)사'; if (/물리|작업/.test(j)) return '물리(작업)치료사'; if (/사회복지/.test(j)) return '사회복지사'; if (/요양보호/.test(j)) return '요양보호사'; if (/시설장|센터장|관리책임|원장/.test(j)) return '시설장·관리책임자'; return j || '기타'; };
  // 회의 저장 검사: 3인 이상, 기관 직종별 1인 이상, 대상자마다 선정사유·참석 직원별 의견·사례관리계획
  function validateMeeting(m, orgJobs) {
    if (!D(m.date)) return '회의 날짜를 넣어 주세요.';
    const at = m.attendees || [];
    if (at.length < 3) return '참석 직원이 3명 이상이어야 합니다.';
    const has = new Set(at.map(a => jobOf(a.job)));
    const miss = [...new Set((orgJobs || []).map(jobOf))].filter(j => j !== '기타' && !has.has(j));
    if (miss.length) return `직종별 1명 이상 참석해야 합니다. 빠진 직종: ${miss.join(', ')}`;
    if (!(m.targets || []).length) return '사례관리 대상 수급자를 한 명 이상 고르세요.';
    for (const t of m.targets) {
      if (!String(t.reason || '').trim()) return `${t.name || '대상자'}: 선정사유를 적어 주세요.`;
      const noOp = at.filter(a => !String(t.opinions?.[a.emp_id] || '').trim());
      if (noOp.length) return `${t.name || '대상자'}: 참석 직원별 의견이 필요합니다(빠진 사람: ${noOp.map(a => a.name).join(', ')}).`;
      if (!String(t.plan || '').trim()) return `${t.name || '대상자'}: 사례관리 계획(회의 결과)을 적어 주세요.`;
      if (t.reflect_on && (!D(t.reflect_on) || t.reflect_on < m.date)) return `${t.name || '대상자'}: 급여 반영일이 회의일보다 빠릅니다.`;
      if (t.reflect_on && !REFLECT.includes(t.reflect_how)) return `${t.name || '대상자'}: 어떻게 반영했는지 고르세요.`;
      if (t.eval_on && (!D(t.eval_on) || !t.reflect_on || t.eval_on < t.reflect_on)) return `${t.name || '대상자'}: 평가일은 급여 반영일 뒤여야 합니다.`;
      if (t.eval_on && !RESOLVED.includes(t.resolved)) return `${t.name || '대상자'}: 해결여부를 고르세요.`;
      if (t.eval_on && !t.eval_by) return `${t.name || '대상자'}: 평가 작성자를 고르세요.`;
      if (t.eval_on && t.resolved !== '해결' && !String(t.next_plan || '').trim()) return `${t.name || '대상자'}: 미해결이면 추가 조치계획을 적어 주세요.`;
    }
    return null;
  }
  function alerts(meetings, today) {
    const out = [], y = today.slice(0, 4), mm = Number(today.slice(5, 7));
    const halves = [[`${y}-상반기`, 5, 6], [`${y}-하반기`, 11, 12]];
    for (const [h, warnM, endM] of halves) {
      if (meetings.some(m => halfOf(m.date) === h)) continue;
      if (mm > endM) out.push({ level: 'red', text: `${h} 사례관리 회의 기록 없음` });
      else if (mm > warnM) out.push({ level: 'red', text: `${h} 사례관리 회의를 아직 안 했습니다 — 반기가 끝나기 전에 서둘러 여세요` });
      else if (mm === warnM) out.push({ level: 'amber', text: `${h} 사례관리 회의를 아직 안 했습니다 — 결과 반영 30일을 생각하면 ${warnM}월 안에 여세요` });
    }
    // 작년 하반기
    const py = String(Number(y) - 1);
    if (mm <= 2 && !meetings.some(m => halfOf(m.date) === `${py}-하반기`) && meetings.some(m => m.date.startsWith(py))) out.push({ level: 'red', text: `${py}-하반기 사례관리 회의 기록 없음` });
    for (const m of meetings) for (const t of m.targets || []) {
      const n = `${m.date} · ${t.name || '대상자'}`;
      if (!t.reflect_on) { const due = reflectDue(m); if (today > due) out.push({ level: 'red', text: `${n}: 30일 안 급여 반영 기록 없음(기한 ${due})` }); else if (today >= addDays(due, -7)) out.push({ level: 'amber', text: `${n}: 급여 반영 기한 ${due}` }); continue; }
      if (t.reflect_on > reflectDue(m)) out.push({ level: 'red', text: `${n}: 급여 반영이 회의 후 30일을 넘었습니다(${t.reflect_on})` });
      if (t.reflect_how === '지역사회자원 연계' && !String(t.reflect_note || '').trim()) out.push({ level: 'amber', text: `${n}: 지역사회자원 연계 결과·증빙(협약서·회의자료·사진 등)을 적어 두세요 — 의뢰만으로는 인정되지 않습니다` });
      if (!t.eval_on) { const due = evalDue(t); if (today > due) out.push({ level: 'red', text: `${n}: 해결여부 평가 기록 없음(기한 ${due})` }); else if (today >= addDays(due, -7)) out.push({ level: 'amber', text: `${n}: 해결여부 평가 기한 ${due}` }); }
      else if (t.eval_on > evalDue(t)) out.push({ level: 'amber', text: `${n}: 평가가 반영 후 30일을 넘었습니다(${t.eval_on})` });
    }
    return out;
  }
  function status(m, t, today) {
    if (t.eval_on) return t.resolved || '평가 완료';
    if (t.reflect_on) return today > evalDue(t) ? '평가 기한 지남' : '평가 대기';
    return today > reflectDue(m) ? '반영 기한 지남' : '반영 대기';
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  const STYLE = `@page{size:A4;margin:15mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10.5pt;color:#111;margin:0;line-height:1.55}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:17pt;margin:0 0 10px}table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #333;padding:6px;vertical-align:top}th{background:#eef2f7;width:17%;text-align:left}`;
  const doc = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
  function minutesPage(m, t, company) {
    return `<section class="pg"><h1>사례관리 회의록</h1><p style="text-align:right">${esc(company?.name || '')}</p><table>
<tr><th>회의 일자</th><td>${esc(m.date)} ${esc(m.time || '')}</td><th>장소</th><td>${esc(m.place || '')}</td></tr>
<tr><th>수급자명</th><td colspan="3">${esc(t.name || '')}</td></tr>
<tr><th>선정사유</th><td colspan="3">${nl(t.reason)}</td></tr>
<tr><th>회의 내용<br>(참석 직원별 의견)</th><td colspan="3">${(m.attendees || []).map(a => `<div style="margin-bottom:6px"><b>${esc(a.name)}(${esc(a.job || '')})</b>: ${nl(t.opinions?.[a.emp_id])}</div>`).join('')}${t.discussion ? `<div style="margin-top:6px"><b>종합 논의</b>: ${nl(t.discussion)}</div>` : ''}</td></tr>
<tr><th>사례관리 계획<br>(회의 결과)</th><td colspan="3" style="height:110px">${nl(t.plan)}</td></tr>
<tr><th>급여 반영 기한</th><td colspan="3">${esc(reflectDue(m))}까지 (회의 다음 날부터 30일)</td></tr></table>
<table><thead><tr><th style="width:8%">번호</th><th style="width:28%">직종</th><th>성명</th><th style="width:30%">서명</th></tr></thead><tbody>${(m.attendees || []).map((a, i) => `<tr><td>${i + 1}</td><td>${esc(a.job || '')}</td><td>${esc(a.name)}</td><td style="height:30px"></td></tr>`).join('')}</tbody></table></section>`;
  }
  function evalPage(m, t, evalName, company) {
    return `<section class="pg"><h1>사례관리 평가서</h1><p style="text-align:right">${esc(company?.name || '')}</p><table>
<tr><th>평가 일자</th><td>${esc(t.eval_on || '')}</td><th>작성자</th><td>${esc(evalName || '')}</td></tr>
<tr><th>수급자명</th><td>${esc(t.name || '')}</td><th>사례회의일</th><td>${esc(m.date)}</td></tr>
<tr><th>선정사유</th><td colspan="3">${nl(t.reason)}</td></tr>
<tr><th>사례관리 계획</th><td colspan="3">${nl(t.plan)}</td></tr>
<tr><th>급여 반영</th><td colspan="3">${esc(t.reflect_on || '')} · ${esc(t.reflect_how || '')}${t.reflect_note ? '<br>' + nl(t.reflect_note) : ''}</td></tr>
<tr><th>해결여부</th><td colspan="3"><b>${esc(t.resolved || '')}</b>${t.eval_note ? '<br>' + nl(t.eval_note) : ''}</td></tr>
<tr><th>미해결 시<br>추가 조치계획</th><td colspan="3" style="height:90px">${nl(t.next_plan)}</td></tr></table>
<p style="text-align:right;margin-top:30px">작성자 ${esc(evalName || '')} (서명)</p></section>`;
  }
  const buildMinutes = (m, company) => doc(`${m.date} 사례관리 회의록`, (m.targets || []).map(t => minutesPage(m, t, company)).join(''));
  const buildEval = (m, t, evalName, company) => doc(`사례관리 평가서`, evalPage(m, t, evalName, company));
  function buildLedger(meetings, year, company) {
    const rows = meetings.filter(m => m.date.startsWith(year)).sort((a, b) => a.date.localeCompare(b.date)).flatMap(m => (m.targets || []).map(t => `<tr><td>${esc(m.date)}</td><td>${esc(t.name || '')}</td><td>${esc(String(t.reason || '').slice(0, 60))}</td><td>${esc(t.reflect_on || '')}<br>${esc(t.reflect_how || '')}</td><td>${esc(t.eval_on || '')}</td><td>${esc(t.resolved || '')}</td></tr>`));
    return doc(`${year} 사례관리 현황`, `<section class="pg"><h1>${esc(year)}년 사례관리 현황</h1><p>${esc(company?.name || '')}</p><table><thead><tr><th style="width:12%">회의일</th><th style="width:12%">수급자</th><th>선정사유</th><th style="width:20%">급여 반영</th><th style="width:12%">평가일</th><th style="width:10%">해결여부</th></tr></thead><tbody>${rows.join('') || '<tr><td colspan="6">기록이 없습니다.</td></tr>'}</tbody></table></section>`);
  }
  root.DHCaseMgmt = { REFLECT, RESOLVED, addDays, halfOf, reflectDue, evalDue, jobOf, validateMeeting, alerts, status, buildMinutes, buildEval, buildLedger };
})(globalThis);
