// 전문인 배상책임보험 가입·갱신 점검 모듈 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const FIELD = /요양보호|간호|사회복지|목욕|물리|작업치료|팀장/;
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function addYear(d) { const [y, m, dd] = d.split('-').map(Number), last = new Date(Date.UTC(y + 1, m, 0)).getUTCDate(); return `${y + 1}-${String(m).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`; }
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const P = p => p.data || p;

  function validate(p) {
    if (!String(p.insurer || '').trim()) return '보험회사를 입력하세요.';
    if (!D(p.start) || !D(p.end)) return '보험 시작일과 끝나는 날을 입력하세요.';
    if (p.end <= p.start) return '끝나는 날이 시작일보다 늦어야 합니다.';
    if (days(p.start, p.end) > 400) return '보험기간이 1년을 넘습니다. 날짜를 확인하세요(1년 단위로 재가입).';
    if (!(p.staff_ids || []).length) return '가입한 직원을 한 명 이상 고르세요.';
    return null;
  }
  // 그 날짜(·시각)에 그 직원을 보장하는 증권. 시작일에는 시작 시각 이후, 끝나는 날에는 끝 시각 이전만 인정.
  function coverOf(policies, empId, date, time) {
    return policies.find(x => {
      const p = P(x);
      if (!(p.staff_ids || []).includes(empId) || date < p.start || date > p.end) return false;
      if (time && date === p.start && p.start_time && time < p.start_time) return false;
      if (time && date === p.end && p.end_time && time >= p.end_time) return false;
      return true;
    }) || null;
  }
  const isField = e => FIELD.test(e.job_type || '');
  // 증권 경고
  function policyAlerts(policies, today) {
    const out = [], list = policies.map(P);
    list.forEach(p => {
      if (p.start > today) return;
      const left = days(today, p.end), renewed = list.some(q => q !== p && q.start <= addDays(p.end, 1) && q.end > p.end);
      if (left < 0 && !renewed && left >= -60) out.push({ level: 'red', text: `${p.insurer} 보험이 ${p.end}에 끝났고 갱신 기록이 없습니다` });
      else if (left >= 0 && left <= 30 && !renewed) out.push({ level: 'amber', text: `${p.insurer} 보험 만료 ${left}일 전 (${p.end}) — 갱신 준비` });
      if (left >= 0) {
        if (!p.posted) out.push({ level: 'brown', text: `${p.insurer} 보험증서 사본을 기관 안에 게시했는지 확인` });
        if (!p.nhis_on) out.push({ level: 'brown', text: `${p.insurer} 가입내역을 공단(가산·감액산정 종사자별 배상책임보험)에 입력` });
      }
    });
    return out;
  }
  // 직원별 상태. family: 가족요양보호사로 표시한 직원 id 목록(가입 예외)
  function staffRows(employees, policies, today, family = []) {
    // 입사일 경고는 기록이 있는 기간(가장 이른 증권 시작일 이후)에 입사한 사람만
    const first = policies.map(x => P(x).start).sort()[0] || '9999-12-31';
    return employees.filter(e => e.status !== '퇴사' && (isField(e) || policies.some(x => (P(x).staff_ids || []).includes(e.id)))).map(e => {
      const cur = coverOf(policies, e.id, today), fam = family.includes(e.id);
      const next = policies.map(P).filter(p => (p.staff_ids || []).includes(e.id) && p.start > today).sort((a, b) => a.start.localeCompare(b.start))[0];
      let level = 'ok', text = '가입';
      if (fam) { level = 'ok'; text = '가족요양보호사(가입 예외)'; }
      else if (!cur) { level = 'red'; text = next ? `${next.start}부터 가입 — 그 전에는 근무 불가` : '배상책임보험 미가입'; }
      else if (days(today, P(cur).end) <= 30 && !policies.some(x => x !== cur && (P(x).staff_ids || []).includes(e.id) && P(x).start <= addDays(P(cur).end, 1) && P(x).end > P(cur).end)) { level = 'amber'; text = `${P(cur).end} 만료 예정`; }
      const hireGap = !fam && e.hire_date && cur && e.hire_date >= first && e.hire_date < P(cur).start && P(cur).start <= today && !coverOf(policies, e.id, e.hire_date);
      return { e, cur: cur && P(cur), level, text, hireGap: hireGap ? `입사일 ${e.hire_date}이 보험 시작일 ${P(cur).start}보다 빠릅니다(그 사이 근무 여부 확인)` : '' };
    });
  }
  // 일정에 배정됐는데 그 날 보험이 없는 경우
  function scheduleGaps(schedules, policies, family = [], from, to) {
    const out = new Map();
    schedules.forEach(s => {
      if (!s.caregiver_id || family.includes(s.caregiver_id) || s.service_date < from || s.service_date > to) return;
      if (coverOf(policies, s.caregiver_id, s.service_date, String(s.start_time || '').slice(0, 5))) return;
      const g = out.get(s.caregiver_id) || { id: s.caregiver_id, dates: new Set() };
      g.dates.add(s.service_date); out.set(s.caregiver_id, g);
    });
    return [...out.values()].map(g => ({ id: g.id, dates: [...g.dates].sort() }));
  }
  // 갱신: 이전 증권 끝나는 날부터 1년, 지금 재직 중인 사람만
  function renewFrom(p, employees) {
    const active = new Set(employees.filter(e => e.status !== '퇴사').map(e => e.id)), d = P(p);
    return { insurer: d.insurer, product: d.product, policy_no: '', start: d.end, start_time: d.end_time || d.start_time || '', end: addYear(d.end), end_time: d.end_time || '', staff_ids: (d.staff_ids || []).filter(id => active.has(id)), premium: '', posted: false, nhis_on: '', memo: '' };
  }
  root.DHLiability = { FIELD, validate, coverOf, isField, policyAlerts, staffRows, scheduleGaps, renewFrom, addDays, addYear };
})(globalThis);
