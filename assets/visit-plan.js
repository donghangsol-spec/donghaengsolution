// 관리자(사회복지사) 월 방문일정 수립 — 수급자가 급여를 받는 날·시간에 맞춰 사회복지사별로 나눠 배치합니다. 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
  // schedByRid: { rid: [{date, from, to}] } — 그 달 수급자의 서비스 일정(방문상담은 급여제공 시간 중에)
  // swOf: rid → 사회복지사 id, perDay: 사회복지사 1명이 하루에 방문할 최대 가정 수(보통 3~4)
  function autoPlan(rids, schedByRid, swOf, existing = {}, perDay = 4) {
    const plan = {}, load = {};
    Object.entries(existing).forEach(([rid, it]) => { if (it?.date && it.sw) { plan[rid] = { ...it }; const k = it.sw + '|' + it.date; load[k] = (load[k] || 0) + 1; } });
    // 일정이 적은 수급자부터 (고를 날이 적으니 먼저)
    const todo = rids.filter(r => !plan[r] && swOf(r)).sort((a, b) => (schedByRid[a] || []).length - (schedByRid[b] || []).length);
    const unplaced = [];
    todo.forEach(rid => {
      const sw = swOf(rid), opts = (schedByRid[rid] || []).filter(s => dow(s.date) !== 0).slice().sort((a, b) => a.date.localeCompare(b.date) || a.from.localeCompare(b.from));
      // 하루 방문 수가 적은 날을 먼저, 같으면 이른 날
      const pick = opts.filter(s => (load[sw + '|' + s.date] || 0) < perDay).sort((a, b) => (load[sw + '|' + a.date] || 0) - (load[sw + '|' + b.date] || 0) || a.date.localeCompare(b.date))[0];
      if (!pick) { unplaced.push(rid); return; }
      plan[rid] = { sw, date: pick.date, time: pick.from, to: pick.to, auto: true };
      load[sw + '|' + pick.date] = (load[sw + '|' + pick.date] || 0) + 1;
    });
    return { plan, unplaced };
  }
  // 점검: 계획 없음, 급여제공 시간이 아닌 날, 사회복지사 하루 과다
  function check(rids, plan, schedByRid, perDay = 4) {
    const out = {}, load = {};
    Object.values(plan).forEach(it => { if (it?.sw && it.date) load[it.sw + '|' + it.date] = (load[it.sw + '|' + it.date] || 0) + 1; });
    rids.forEach(rid => {
      const it = plan[rid], a = [];
      if (!it?.date || !it.sw) a.push({ level: 'amber', text: '방문 계획 없음' });
      else {
        const s = (schedByRid[rid] || []).find(x => x.date === it.date);
        if (!s) a.push({ level: 'red', text: '그날 급여 일정이 없습니다(방문상담은 급여제공 시간 중에)' });
        else if (it.time && (it.time < s.from || it.time >= s.to)) a.push({ level: 'amber', text: `방문 시각이 급여제공 시간(${s.from}~${s.to}) 밖입니다` });
        if ((load[it.sw + '|' + it.date] || 0) > perDay) a.push({ level: 'brown', text: `그날 ${load[it.sw + '|' + it.date]}가정 — 너무 많습니다` });
      }
      out[rid] = a;
    });
    return out;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // 사회복지사별 월 방문계획표
  function buildPrint(o) {
    const { month, plan, recName, empName, done = {}, company = {} } = o, by = {};
    Object.entries(plan).forEach(([rid, it]) => { if (it?.sw && it.date) (by[it.sw] = by[it.sw] || []).push({ rid, ...it }); });
    const secs = Object.entries(by).sort((a, b) => empName(a[0]).localeCompare(empName(b[0]), 'ko')).map(([sw, list]) => `<h2>${esc(empName(sw))} (${list.length}가정)</h2><table><thead><tr><th>방문일</th><th>시간</th><th>수급자</th><th>준비(욕구사정·급여제공계획)</th><th>방문 결과</th></tr></thead><tbody>${list.sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time))).map(it => `<tr><td>${esc(it.date)} (${'일월화수목금토'[dow(it.date)]})</td><td>${esc(it.time || '')}${it.to ? '~' + esc(it.to) : ''}</td><td>${esc(recName(it.rid))}</td><td></td><td>${done[it.rid] ? '완료 ' + esc(done[it.rid]) : ''}</td></tr>`).join('')}</tbody></table>`).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>관리자 방문일정 ${esc(month)}</title><style>@page{size:A4;margin:14mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 4px}h2{font-size:12pt;margin:12px 0 4px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px}th{background:#eef2f7}tr{page-break-inside:avoid}</style></head><body><h1>관리자(사회복지사) 월 방문일정표 (${esc(month)})</h1><p style="text-align:right;margin:0">${esc(company.name || '')}</p>${secs || '<p>계획이 없습니다.</p>'}<p style="font-size:9pt;margin-top:8px">※ 모든 수급자 가정을 월 1회 이상 급여제공 시간 중에 방문해 20분 이상 상담하고 업무수행일지를 씁니다. 지역·이동시간·상담시간을 고려해 하루 3~4가정씩 나눠 계획합니다.</p></body></html>`;
  }
  root.DHVisitPlan = { autoPlan, check, buildPrint };
})(globalThis);
