// 주야간보호 서비스 이용 계획(요일·시간·송영 차량·탑승/하차 장소) + 식사/간식 제공 계획 + 날짜별 송영·식수 명단
(function (root) {
  'use strict';
  const DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  const MEALS = [['breakfast', '식사', '아침'], ['lunch', '식사', '점심'], ['dinner', '식사', '저녁'], ['snack_am', '간식', '오전'], ['snack_pm', '간식', '오후']];
  const NO_CAR = '미이용';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dayOf = date => DAYS[(new Date(date + 'T00:00:00').getDay() + 6) % 7];
  const tm = s => /^\d{2}:\d{2}$/.test(s || '') ? s : '';
  function clean(plan) {
    const rows = (plan?.rows || []).map(r => ({ days: DAYS.filter(d => (r.days || []).includes(d)), start: tm(r.start), start_vehicle: String(r.start_vehicle || NO_CAR).slice(0, 30), pickup: r.start_vehicle && r.start_vehicle !== NO_CAR ? String(r.pickup || '').trim().slice(0, 60) : '', end: tm(r.end), end_vehicle: String(r.end_vehicle || NO_CAR).slice(0, 30), dropoff: r.end_vehicle && r.end_vehicle !== NO_CAR ? String(r.dropoff || '').trim().slice(0, 60) : '' })).filter(r => r.days.length || r.start || r.end);
    const meals = {}; MEALS.forEach(([k]) => { const v = DAYS.filter(d => (plan?.meals?.[k] || []).includes(d)); if (v.length) meals[k] = v; });
    return { rows, meals };
  }
  function validate(plan) {
    const e = [], used = {};
    plan.rows.forEach((r, i) => {
      const n = `${i + 1}번 줄`;
      if (!r.days.length) e.push(`${n}: 요일을 하나 이상 골라 주세요.`);
      if (!r.start || !r.end) e.push(`${n}: 시작·종료 시간을 입력해 주세요.`);
      else if (r.end <= r.start) e.push(`${n}: 종료 시간이 시작보다 빠릅니다.`);
      if (r.start_vehicle !== NO_CAR && !r.pickup) e.push(`${n}: 탑승 장소를 적어 주세요.`);
      if (r.end_vehicle !== NO_CAR && !r.dropoff) e.push(`${n}: 하차 장소를 적어 주세요.`);
      r.days.forEach(d => { if (used[d]) e.push(`${d}요일이 ${used[d]}번 줄과 ${i + 1}번 줄에 겹칩니다.`); else used[d] = i + 1; });
    });
    return e;
  }
  // 주간 이용 시간(분) — 급여제공계획서 작성 참고용
  function weeklyMinutes(plan) { return plan.rows.reduce((s, r) => s + (r.start && r.end && r.end > r.start ? (toM(r.end) - toM(r.start)) * r.days.length : 0), 0); }
  const toM = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  function forDay(plan, date) { const d = dayOf(date); return { row: (plan?.rows || []).find(r => r.days.includes(d)) || null, meals: MEALS.filter(([k]) => (plan?.meals?.[k] || []).includes(d)).map(([k]) => k) }; }
  // 날짜별 명단: 이용중 수급자만
  function roster(recipients, plans, date) {
    const pick = {}, drop = {}, meal = {}, attend = [];
    MEALS.forEach(([k]) => { meal[k] = []; });
    recipients.filter(r => r.status === '이용중').forEach(r => {
      const f = forDay(plans[r.id], date); if (!f.row) { f.meals.forEach(k => meal[k].push(r.name)); return; }
      attend.push({ name: r.name, start: f.row.start, end: f.row.end });
      (pick[f.row.start_vehicle] = pick[f.row.start_vehicle] || []).push({ name: r.name, time: f.row.start, place: f.row.pickup });
      (drop[f.row.end_vehicle] = drop[f.row.end_vehicle] || []).push({ name: r.name, time: f.row.end, place: f.row.dropoff });
      f.meals.forEach(k => meal[k].push(r.name));
    });
    const sortG = g => Object.keys(g).sort((a, b) => (a === NO_CAR) - (b === NO_CAR) || a.localeCompare(b)).map(v => ({ vehicle: v, list: g[v].sort((a, b) => a.time.localeCompare(b.time) || a.name.localeCompare(b.name)) }));
    return { date, day: dayOf(date), attend: attend.sort((a, b) => a.start.localeCompare(b.start)), pickup: sortG(pick), dropoff: sortG(drop), meals: MEALS.map(([k, g, l]) => ({ key: k, label: `${g}(${l})`, names: meal[k] })) };
  }
  function rosterHtml(r, org) {
    const grp = (title, gs, kind) => `<h3>${title}</h3>` + (gs.length ? gs.map(g => `<table><thead><tr><th colspan="3">${esc(g.vehicle === NO_CAR ? '차량 미이용(보호자 직접)' : g.vehicle)} · ${g.list.length}명</th></tr><tr><th>${kind}시간</th><th>성명</th><th>${kind}장소</th></tr></thead><tbody>${g.list.map(x => `<tr><td>${esc(x.time)}</td><td>${esc(x.name)}</td><td>${esc(x.place || '-')}</td></tr>`).join('')}</tbody></table>`).join('') : '<p>없음</p>');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>송영·식수 명단 ${esc(r.date)}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:24px;font-size:13px}h2{margin:0 0 4px}h3{margin:16px 0 6px;font-size:15px}table{width:100%;border-collapse:collapse;margin-bottom:8px}th,td{border:1px solid #333;padding:5px 7px;text-align:left}thead th{background:#eee}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>송영·식수 명단</h2><div>${esc(org || '')} · ${esc(r.date)} (${r.day}) · 이용 예정 ${r.attend.length}명</div>${grp('등원(탑승)', r.pickup, '탑승')}${grp('귀가(하차)', r.dropoff, '하차')}<h3>식사·간식 인원</h3><table><thead><tr><th>구분</th><th>인원</th><th>명단</th></tr></thead><tbody>${r.meals.map(m => `<tr><td>${m.label}</td><td>${m.names.length}명</td><td>${esc(m.names.join(', ') || '-')}</td></tr>`).join('')}</tbody></table><p style="font-size:11px;color:#555">서비스 이용 계획 기준 예정 명단입니다. 당일 결석·외박은 따로 확인하세요.</p></body></html>`;
  }
  root.DHUsePlan = { DAYS, MEALS, NO_CAR, dayOf, clean, validate, weeklyMinutes, forDay, roster, rosterHtml };
})(globalThis);
