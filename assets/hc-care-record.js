// 재가 급여제공기록(방문요양) 입력 — 일정 한 건마다 영역별 제공 시간(분)·기능 상태·실수 횟수 (화면 없이 테스트 가능)
(function (root) {
  'use strict';
  const AREAS = [['body', '신체활동'], ['cog', '인지자극 활동'], ['daily', '일상생활 함께하기'], ['behav', '인지행동 변화관리'], ['emo', '정서지원'], ['house', '가사 및 일상생활']];
  const FUNCS = [['f_body', '신체 기능'], ['f_meal', '식사 기능'], ['f_cog', '인지 기능']];
  const LEVELS = ['호전', '유지', '악화'];
  const SEND = ['RFID', '수기'];
  const toMin = t => t ? Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5)) : null;
  const span = (s, e) => { const a = toMin(s), b = toMin(e); return a == null || b == null ? null : (b >= a ? b - a : b + 1440 - a); };
  const sum = m => AREAS.reduce((t, [k]) => t + (Number(m?.[k]) || 0), 0);
  // 일정 + 저장된 기록 + RFID 태그 → 한 줄
  function rows(schedules, records, tags, rec) {
    const byS = new Map(records.map(r => [r.data?.schedule_id, r]));
    return schedules.slice().sort((a, b) => (a.service_date + a.start_time).localeCompare(b.service_date + b.start_time)).map(s => {
      const r = byS.get(s.id), d = r?.data || {};
      const tag = (tags || []).find(t => t.date === s.service_date && t.name === rec?.name);
      const start = d.start || tag?.start || '', end = d.end || tag?.end || '';
      return { schedule: s, record: r || null, date: s.service_date, plan: `${String(s.start_time).slice(0, 5)}~${String(s.end_time).slice(0, 5)}`, planMin: span(s.start_time, s.end_time), type: s.service_type,
        start, end, fromTag: !d.start && !!tag?.start, send: d.send || (tag ? (/수기|미전송/.test(tag.status) ? '수기' : 'RFID') : ''), mins: d.mins || {}, f_body: d.f_body || '', f_meal: d.f_meal || '', f_cog: d.f_cog || '', stool: d.stool ?? '', urine: d.urine ?? '' };
    });
  }
  function check(r) {
    const w = [], given = span(r.start, r.end), total = sum(r.mins);
    if (!r.start || !r.end) w.push({ level: 'amber', text: '제공 시간(RFID)이 없습니다' });
    else if (r.planMin != null && Math.abs(given - r.planMin) > 10) w.push({ level: 'red', text: `일정(${r.planMin}분)과 제공시간(${given}분)이 다릅니다` });
    if (given != null && total > given) w.push({ level: 'red', text: `영역별 합계(${total}분)가 제공시간(${given}분)보다 깁니다` });
    if (given && !total) w.push({ level: 'amber', text: '영역별 제공 시간을 적어 주세요' });
    if (/인지활동형/.test(r.type) && !(Number(r.mins.cog) > 0)) w.push({ level: 'amber', text: '인지활동형인데 인지자극 활동 시간이 없습니다' });
    return w;
  }
  function validate(v) {
    const e = [];
    AREAS.forEach(([k, l]) => { const n = v.mins?.[k]; if (n !== '' && n != null && !(Number(n) >= 0 && Number(n) <= 600 && Number.isInteger(Number(n)))) e.push(`${l} 시간은 0~600 사이 정수(분)로 적어 주세요.`); });
    ['stool', 'urine'].forEach(k => { const n = v[k]; if (n !== '' && n != null && !(Number(n) >= 0 && Number(n) <= 30)) e.push('실수 횟수는 0~30 사이로 적어 주세요.'); });
    if (v.start && v.end && span(v.start, v.end) > 720) e.push('제공 시간이 12시간을 넘습니다. 시작·종료를 확인해 주세요.');
    return e;
  }
  function data(r, v) { const o = { schedule_id: r.schedule.id, start: v.start || '', end: v.end || '', send: v.send || '', mins: {} }; AREAS.forEach(([k]) => { if (v.mins[k] !== '' && v.mins[k] != null) o.mins[k] = Number(v.mins[k]); }); FUNCS.forEach(([k]) => { if (v[k]) o[k] = v[k]; }); ['stool', 'urine'].forEach(k => { if (v[k] !== '' && v[k] != null) o[k] = Number(v[k]); }); return o; }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function monthSheet(list, rec, ym, org, empName) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>급여제공기록 ${esc(rec?.name)} ${ym}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:18px;font-size:11px}h2{text-align:center;margin:0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #333;padding:3px;text-align:center}th{background:#eee}@page{size:A4 landscape}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>장기요양급여 제공기록 (방문요양) · ${esc(ym)}</h2><div style="text-align:center">${esc(org || '')} · 수급자 ${esc(rec?.name)} · 등급 ${esc(rec?.care_grade || '')} · 인정번호 ${esc(rec?.recognition_no || '')}</div>
<table><thead><tr><th>일자</th><th>제공시간</th><th>요양보호사</th><th>전송</th>${AREAS.map(([, l]) => `<th>${l}(분)</th>`).join('')}${FUNCS.map(([, l]) => `<th>${l}</th>`).join('')}<th>대변실수</th><th>소변실수</th></tr></thead><tbody>${list.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.start || '')}~${esc(r.end || '')}</td><td>${esc(empName ? empName(r.schedule.caregiver_id) : '')}</td><td>${esc(r.send)}</td>${AREAS.map(([k]) => `<td>${r.mins[k] ?? ''}</td>`).join('')}${FUNCS.map(([k]) => `<td>${esc(r[k])}</td>`).join('')}<td>${r.stool}</td><td>${r.urine}</td></tr>`).join('')}</tbody></table></body></html>`;
  }
  root.DHHcCareRecord = { AREAS, FUNCS, LEVELS, SEND, span, sum, rows, check, validate, data, monthSheet };
})(globalThis);
