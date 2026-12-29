// 사회복지사 업무수행(라운딩) 방문 일정 — 담당 지정, 급여시간 안인지 확인, 일지 작성 여부, 자동 추천. 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const toMin = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const hm = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  const HOME = /방문요양|방문목욕|방문간호/;
  // 그날 그 수급자의 급여(방문) 일정 시간대
  function careWindows(schedules, rid, date) {
    return schedules.filter(s => s.recipient_id === rid && s.service_date === date && HOME.test(s.service_type || '')).map(s => ({ start: String(s.start_time).slice(0, 5), end: String(s.end_time).slice(0, 5), type: s.service_type, caregiver_id: s.caregiver_id })).sort((a, b) => a.start.localeCompare(b.start));
  }
  // 한 건 점검: error는 저장 막음, warns는 알림
  function check(v, schedules, rounds) {
    if (!v.sw_id) return { error: '사회복지사를 고르세요.', warns: [] };
    if (!v.recipient_id) return { error: '수급자를 고르세요.', warns: [] };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) return { error: '방문일을 입력하세요.', warns: [] };
    const a = toMin(v.start), b = toMin(v.end);
    if (a == null || b == null) return { error: '방문 시작·끝 시간을 입력하세요.', warns: [] };
    if (b <= a) return { error: '끝 시간이 시작 시간보다 늦어야 합니다.', warns: [] };
    const warns = [], win = careWindows(schedules, v.recipient_id, v.date);
    if (!win.length) warns.push('이날 등록된 급여(방문) 일정이 없습니다. 업무수행 방문은 요양보호사가 급여를 제공하는 시간에 해야 인정됩니다.');
    else if (!win.some(w => toMin(w.start) <= a && b <= toMin(w.end))) warns.push(`방문시간이 급여시간(${win.map(w => w.start + '~' + w.end).join(', ')}) 밖으로 나갑니다.`);
    if (b - a < 20) warns.push(`방문시간이 ${b - a}분입니다. 20분 이상이어야 합니다.`);
    (rounds || []).filter(r => r.id !== v.id && r.date === v.date && r.sw_id === v.sw_id).forEach(r => { const c = toMin(r.start), d = toMin(r.end); if (a < d && c < b) warns.push(`같은 복지사의 ${r.start}~${r.end} 방문과 시간이 겹칩니다.`); });
    if ((rounds || []).some(r => r.id !== v.id && r.recipient_id === v.recipient_id && r.date.slice(0, 7) === v.date.slice(0, 7))) warns.push('이 수급자는 이번 달 라운딩이 이미 있습니다.');
    return { error: null, warns };
  }
  // 업무수행일지(hc_visit_log)가 같은 날 있으면 작성됨
  const written = (r, logs) => logs.some(l => l.recipient_id === r.recipient_id && l.record_date === r.date);
  // 수급자별 이번 달 상태
  function status(rec, rounds, logs, month, today) {
    const mine = rounds.filter(r => r.recipient_id === rec.id && r.date.startsWith(month)).sort((a, b) => a.date.localeCompare(b.date));
    const done = mine.filter(r => written(r, logs)).length, logOnly = logs.some(l => l.recipient_id === rec.id && String(l.record_date).startsWith(month));
    let state = 'none';
    if (done || logOnly) state = 'done'; else if (mine.some(r => r.date < today)) state = 'late'; else if (mine.length) state = 'plan';
    return { rounds: mine, count: mine.length, done, state };
  }
  const STATE = { done: ['일지 작성', '#16a34a'], plan: ['방문 예정', '#2563eb'], late: ['일지 미작성', '#dc2626'], none: ['일정 없음', '#d97706'] };
  // 이번 달 일정이 없는 수급자에게 추천: 담당 복지사, 급여일정 중 첫날(오늘 이후), 급여 시작 30분 뒤부터 30분, 복지사 시간 겹치지 않게
  function suggest(recs, assign, schedules, rounds, month, today, len) {
    len = len || 30; const out = [], taken = rounds.slice();
    recs.forEach(rec => {
      const sw = assign[rec.id]; if (!sw || rounds.some(r => r.recipient_id === rec.id && r.date.startsWith(month))) return;
      const days = [...new Set(schedules.filter(s => s.recipient_id === rec.id && String(s.service_date).startsWith(month) && s.service_date >= today && HOME.test(s.service_type || '')).map(s => s.service_date))].sort();
      for (const d of days) {
        let hit = null;
        for (const w of careWindows(schedules, rec.id, d)) {
          const ws = toMin(w.start), we = toMin(w.end);
          const slots = []; for (let a = ws; a + len <= we; a += 30) slots.push(a); slots.sort((x, y) => (x === ws + 30 ? -1 : 0) - (y === ws + 30 ? -1 : 0) || x - y);
          for (const a of slots) {
            if (!taken.some(r => r.date === d && r.sw_id === sw && toMin(r.start) < a + len && a < toMin(r.end))) { hit = { recipient_id: rec.id, sw_id: sw, date: d, start: hm(a), end: hm(a + len) }; break; }
          }
          if (hit) break;
        }
        if (hit) { out.push(hit); taken.push(hit); return; }
      }
    });
    return out;
  }
  root.DHRounding = { careWindows, check, written, status, STATE, suggest, toMin };
})(globalThis);
