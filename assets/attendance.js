// 상근직 출퇴근부와 요양보호사 근무현황표 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const pad = x => String(x).padStart(2, '0');
  const T = s => /^\d{2}:\d{2}$/.test(String(s || '').slice(0, 5));
  const toMin = t => { const [h, m] = String(t).slice(0, 5).split(':').map(Number); return h * 60 + m; };
  const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
  const wd = (ym, d) => new Date(`${ym}-${pad(d)}T00:00:00Z`).getUTCDay();
  // 하루 근무시간(분): 퇴근-출근-휴게. 자정 넘김은 다음날로 계산
  function dayMinutes(r) {
    if (!r || !T(r.in) || !T(r.out)) return 0;
    let m = toMin(r.out) - toMin(r.in); if (m < 0) m += 1440;
    return Math.max(0, m - (Number(r.brk) || 0));
  }
  function validateDay(r) {
    if (!r || (!r.in && !r.out)) return null;
    if (!T(r.in) || !T(r.out)) return '출근·퇴근 시간을 모두 넣어 주세요.';
    if ((Number(r.brk) || 0) < 0) return '휴게시간을 확인해 주세요.';
    return null;
  }
  function summary(days, ym) {
    let n = 0, min = 0, miss = 0; const last = lastDay(ym);
    for (let d = 1; d <= last; d++) { const r = days?.[pad(d)]; const m = dayMinutes(r); if (m) { n++; min += m; } else if (r && (r.in || r.out)) miss++; }
    return { days: n, minutes: min, hours: Math.round(min / 6) / 10, incomplete: miss };
  }
  // 평일(월~금) 빈 날을 같은 시간으로 채우기(공휴일·연차는 나중에 지우거나 비고에 적기)
  function fillWeekdays(days, ym, tpl, only = [1, 2, 3, 4, 5]) {
    const out = { ...(days || {}) }, last = lastDay(ym);
    for (let d = 1; d <= last; d++) { const k = pad(d); if (only.includes(wd(ym, d)) && !(out[k]?.in || out[k]?.out || out[k]?.note)) out[k] = { in: tpl.in, out: tpl.out, brk: tpl.brk }; }
    return out;
  }
  // 업무수행일지 방문시간이 출퇴근부 근무시간 밖이거나 그날 출근 기록이 없으면 경고 (모니터링 때 비교하는 항목)
  function visitConflicts(days, visits) {
    const out = [];
    visits.forEach(v => {
      const k = v.date.slice(8), r = days?.[k];
      if (!dayMinutes(r)) out.push({ date: v.date, text: `${v.date.slice(5)} 방문상담(${v.start || ''}~${v.end || ''}) 날 출근 기록 없음` });
      else if (T(v.start) && T(v.end) && (toMin(v.start) < toMin(r.in) || toMin(v.end) > toMin(r.out))) out.push({ date: v.date, text: `${v.date.slice(5)} 방문상담 ${v.start}~${v.end}이 근무시간 ${r.in}~${r.out} 밖` });
    });
    return out;
  }
  function targetAlert(sum, target) {
    if (!target) return null;
    return sum.hours < target ? { level: 'amber', text: `월 기준근무시간 ${target}시간에 ${Math.round((target - sum.hours) * 10) / 10}시간 모자람` } : null;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const hm = m => `${Math.floor(m / 60)}:${pad(m % 60)}`;
  const STYLE = `@page{size:A4;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:9.5pt;color:#111;margin:0}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:15pt;margin:0 0 6px}.meta{display:flex;flex-wrap:wrap;gap:16px;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:3px 4px;text-align:center}th{background:#eef2f7}.sun{color:#c0392b}.sat{color:#1d4ed8}.sm{font-size:8.5pt}`;
  function sheet(emp, ym, days, company) {
    const [y, m] = ym.split('-').map(Number), last = lastDay(ym), s = summary(days, ym);
    let rows = '';
    for (let d = 1; d <= last; d++) { const k = pad(d), r = days?.[k] || {}, w = wd(ym, d), mn = dayMinutes(r); rows += `<tr><td class="${w === 0 ? 'sun' : w === 6 ? 'sat' : ''}">${d} (${WEEK[w]})</td><td>${esc(r.in || '')}</td><td>${esc(r.out || '')}</td><td>${r.brk ? esc(r.brk) + '분' : ''}</td><td>${mn ? hm(mn) : ''}</td><td style="text-align:left">${esc(r.note || '')}</td><td style="width:15%"></td></tr>`; }
    return `<section class="pg"><h1>${y}년 ${m}월 출퇴근부</h1><div class="meta"><span><b>기관</b> ${esc(company?.name || '')}</span><span><b>성명</b> ${esc(emp.name)}</span><span><b>직종</b> ${esc(emp.job_type || '')}</span><span><b>근무</b> ${s.days}일 · ${hm(s.minutes)}</span></div>
<table><thead><tr><th style="width:11%">일</th><th style="width:10%">출근</th><th style="width:10%">퇴근</th><th style="width:9%">휴게</th><th style="width:10%">근무시간</th><th>비고(연차·출장·교육 등)</th><th>본인 서명</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><th colspan="4">합계</th><th>${hm(s.minutes)}</th><th colspan="2">근무일 ${s.days}일</th></tr></tfoot></table>
<p class="sm">위 내용이 사실과 같음을 확인합니다. &nbsp; 본인 ____________ (서명) &nbsp; 확인자(시설장) ____________ (인)</p></section>`;
  }
  const doc = (title, secs) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${secs.join('') || '<p>출력할 내용이 없습니다.</p>'}</body></html>`;
  // 요양보호사 근무현황표(일정 기준): 요양보호사별 근무일수·횟수·시간·수급자 수
  function caregiverStatus(ym, schedules, empName) {
    const by = {};
    schedules.forEach(s => { if (!s.caregiver_id) return; const b = (by[s.caregiver_id] = by[s.caregiver_id] || { id: s.caregiver_id, days: new Set(), visits: 0, minutes: 0, recs: new Set() }); b.days.add(s.service_date); b.visits++; b.minutes += Math.max(0, toMin(s.end_time) - toMin(s.start_time)); b.recs.add(s.recipient_id); });
    return Object.values(by).map(b => ({ id: b.id, name: empName(b.id), days: b.days.size, visits: b.visits, minutes: b.minutes, recs: b.recs.size })).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }
  function caregiverStatusDoc(ym, list, company) {
    const [y, m] = ym.split('-').map(Number);
    return doc(`${ym} 요양보호사 근무현황표`, [`<section class="pg"><h1>${y}년 ${m}월 요양보호사 근무현황표</h1><div class="meta"><span><b>기관</b> ${esc(company?.name || '')}</span><span>일정(공단 급여계약·급여일정) 기준</span></div><table><thead><tr><th>요양보호사</th><th>근무일수</th><th>방문 횟수</th><th>근무시간</th><th>담당 수급자</th><th>본인 확인</th></tr></thead><tbody>${list.map(c => `<tr><td>${esc(c.name)}</td><td>${c.days}일</td><td>${c.visits}회</td><td>${hm(c.minutes)}</td><td>${c.recs}명</td><td style="width:18%"></td></tr>`).join('') || '<tr><td colspan="6">일정이 없습니다.</td></tr>'}</tbody></table><p class="sm">※ 실제 근무는 RFID 전송 내역과 공단 근무현황 내역으로 확인합니다.</p></section>`]);
  }
  root.DHAttendance = { WEEK, lastDay, dayMinutes, validateDay, summary, fillWeekdays, visitConflicts, targetAlert, sheet, doc, caregiverStatus, caregiverStatusDoc };
})(globalThis);
