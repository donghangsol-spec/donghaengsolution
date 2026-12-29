// 재가급여 수가·월 한도액으로 예상 급여비용·본인부담금 계산 (참고용 추정) — 화면 없이 테스트 가능
// 출처: 보건복지부 2026년(2025.11.4 의결)·2027년(2026.10.30 의결) 장기요양 수가 보도자료
(function (root) {
  'use strict';
  const FEES = {
    2026: { visit: [[30, 17450], [60, 25320], [90, 34120], [120, 43430], [150, 50640], [180, 57020], [210, 63530], [240, 70080]],
      bath: { '차량 내 목욕': 88990, '차량 가정 내 목욕': 80230, '차량 미이용': 50100 }, nurse: [[15, 42880], [30, 53770], [60, 64690]],
      limit: { '1등급': 2512900, '2등급': 2331200, '3등급': 1528200, '4등급': 1409700, '5등급': 1208900, '인지지원등급': 676320 } },
    2027: { visit: [[30, 18110], [60, 26280], [90, 35420], [120, 45080], [150, 52560], [180, 59190], [210, 65940], [240, 72740]],
      limit: { '1등급': 2891400, '2등급': 2682300 } } };
  // 일요일 외 공휴일(대체공휴일은 빠짐)
  const HOLI = new Set(['01-01', '03-01', '05-05', '06-06', '08-15', '10-03', '10-09', '12-25', '2026-02-16', '2026-02-17', '2026-02-18', '2026-05-24', '2026-09-24', '2026-09-25', '2026-09-26', '2027-02-06', '2027-02-07', '2027-02-08', '2027-05-13', '2027-09-14', '2027-09-15', '2027-09-16']);
  const isHoliday = d => new Date(d + 'T00:00:00').getDay() === 0 || HOLI.has(d) || HOLI.has(d.slice(5));
  const toMin = t => Number(String(t).slice(0, 2)) * 60 + Number(String(t).slice(3, 5));
  const yearOf = (d, key) => { const y = Number(d.slice(0, 4)); return (FEES[y] && FEES[y][key]) ? y : (FEES[y - 1] && FEES[y - 1][key] ? y - 1 : 2026); };
  function base(service, minutes, date) {
    if (/방문요양/.test(service)) { const y = yearOf(date, 'visit'), t = FEES[y].visit; let hit = null; t.forEach(([m, v]) => { if (minutes >= m) hit = [m, v]; }); return hit ? { fee: hit[1], recog: hit[0], year: y, est: y !== Number(date.slice(0, 4)) } : { fee: 0, recog: 0, year: y, note: '30분 미만은 청구되지 않습니다' }; }
    if (/방문간호/.test(service)) { const y = yearOf(date, 'nurse'), t = FEES[y].nurse; let hit = null; t.forEach(([m, v]) => { if (minutes >= m) hit = [m, v]; }); return hit ? { fee: hit[1], recog: hit[0], year: y, est: y !== Number(date.slice(0, 4)) } : { fee: 0, recog: 0, year: y }; }
    if (/방문목욕/.test(service)) { const y = yearOf(date, 'bath'); return minutes >= 40 ? { fee: FEES[y].bath['차량 가정 내 목욕'], recog: minutes, year: y, est: true, note: '목욕 방식은 차량 가정 내 목욕으로 가정' } : { fee: 0, recog: 0, year: y, note: '40분 미만' }; }
    return { fee: 0, recog: 0, year: 2026, note: '이 화면에서는 계산하지 않는 서비스' };
  }
  // 야간 18~22시 20%, 심야 22~06시 30%, 일요일·공휴일 30% (겹치면 높은 쪽) — 기본 급여비용 × 가산율 × 가산시간 ÷ 제공시간
  function visitCost(s) {
    const date = s.service_date, st = toMin(s.start_time), en0 = toMin(s.end_time), en = en0 > st ? en0 : en0 + 1440, mins = en - st, b = base(s.service_type, mins, date);
    if (!b.fee) return { ...b, minutes: mins, normal: 0, night: 0, deep: 0, holi: 0, total: 0 };
    const add = { night: 0, deep: 0, holi: 0 }, hol = isHoliday(date);
    if (/방문요양|방문간호/.test(s.service_type)) for (let m = st; m < en; m++) { const h = Math.floor((m % 1440) / 60); const r = (h >= 22 || h < 6) ? ['deep', 0.3] : (h >= 18) ? ['night', 0.2] : null; const rate = Math.max(r ? r[1] : 0, hol ? 0.3 : 0); if (!rate) continue; const k = hol && rate === 0.3 && (!r || r[0] !== 'deep') ? 'holi' : r[0]; add[k] += rate; }
    const part = k => Math.floor(b.fee * add[k] / mins / 10) * 10;
    const night = part('night'), deep = part('deep'), holi = part('holi'), total = b.fee + night + deep + holi;
    return { ...b, minutes: mins, normal: b.fee, night, deep, holi, total };
  }
  function limitOf(grade, ym) { const y = Number(ym.slice(0, 4)); const v = FEES[y]?.limit?.[grade]; return v != null ? { value: v, year: y } : { value: FEES[2026].limit[grade] ?? null, year: 2026, est: y !== 2026 }; }
  // 월 예상: 한도 안은 본인부담률, 한도를 넘는 금액은 전액 본인부담
  function month(rec, schedules, ym) {
    const rate = rec.copay_rate == null || rec.copay_rate === '' ? 15 : Number(rec.copay_rate), lim = limitOf(rec.care_grade, ym);
    let used = 0;
    const days = schedules.filter(s => String(s.service_date).startsWith(ym)).sort((a, b) => (a.service_date + a.start_time).localeCompare(b.service_date + b.start_time)).map(s => {
      const c = visitCost(s), inLim = lim.value == null ? c.total : Math.max(0, Math.min(c.total, lim.value - used)); used += c.total;
      const over = c.total - inLim, copay = Math.floor(inLim * rate / 100 / 10) * 10 + over;
      return { ...c, date: s.service_date, type: s.service_type, time: `${String(s.start_time).slice(0, 5)}~${String(s.end_time).slice(0, 5)}`, caregiver_id: s.caregiver_id, copay, over };
    });
    const total = days.reduce((t, d) => t + d.total, 0), over = days.reduce((t, d) => t + d.over, 0), copay = days.reduce((t, d) => t + d.copay, 0);
    const by = {}; days.forEach(d => { const k = /방문요양/.test(d.type) ? '요양' : /목욕/.test(d.type) ? '목욕' : /간호/.test(d.type) ? '간호' : '기타'; by[k] = by[k] || { count: 0, total: 0 }; by[k].count++; by[k].total += d.total; });
    return { days, total, limit: lim.value, limitEst: !!lim.est, left: lim.value == null ? null : lim.value - total, over, copay, rate, by, estimate: days.some(d => d.est) };
  }

  // 공단 [일정계획] / [청구내역상세] 엑셀 → 행 정리 (주민번호·인정번호는 저장하지 않음)
  const NH = [['date', ['급여제공일자', '제공일자', '급여제공일', '서비스일자', '일자', '계획일자', '날짜']], ['name', ['수급자명', '수급자성명', '수급자', '성명']],
    ['type', ['급여종류', '서비스종류', '급여유형']], ['start', ['시작시간', '제공시작', '시작']], ['end', ['종료시간', '제공종료', '종료']],
    ['kind', ['급여구분', '수가구분', '구분', '제공시간구분']], ['amount', ['급여비용', '청구금액', '총액', '금액', '수가']]];
  const cl = x => String(x ?? '').replace(/[\s()·_\-]/g, '');
  function nhisDetect(rows) {
    let best = { row: -1, map: {}, score: 0 };
    for (let r = 0; r < Math.min(rows.length, 20); r++) { const cells = (rows[r] || []).map(cl), map = {}, used = new Set();
      NH.forEach(([k, keys]) => { for (const key of keys) { const i = cells.findIndex((c, j) => !used.has(j) && c && c.includes(key)); if (i >= 0) { map[k] = i; used.add(i); break; } } });
      const sc = Object.keys(map).length; if (sc > best.score) best = { row: r, map, score: sc }; }
    return best.map.date != null && best.map.name != null && best.score >= 3 ? best : null;
  }
  function nhisRows(rows, det, P) {
    const out = [], g = (r, k) => det.map[k] != null ? r[det.map[k]] : '';
    for (let i = det.row + 1; i < rows.length; i++) { const r = rows[i] || [], st = g(r, 'start'); let date = P.parseDate(g(r, 'date')); if (!date && st) date = P.parseDate(st);
      const name = String(g(r, 'name') ?? '').trim(); if (!date || !name) continue;
      out.push({ date, name, type: String(g(r, 'type') ?? '').trim(), start: P.parseTime(st), end: P.parseTime(g(r, 'end')), kind: String(g(r, 'kind') ?? '').trim(), amount: Number(String(g(r, 'amount') ?? '').replace(/[^\d.-]/g, '')) || 0 }); }
    return out;
  }
  // 날짜별: 우리 일정 vs 공단 일정 vs 공단 청구. same=시작·종료가 10분 안으로 같음
  function compareNhis(ours, plan, bill, ym, tol) {
    tol = tol || 10; const tm = t => t ? toMin(t) : null, near = (a, b) => a != null && b != null && Math.abs(a - b) <= tol;
    const dates = [...new Set([...ours.map(s => s.service_date), ...plan.map(x => x.date), ...bill.map(x => x.date)])].filter(d => d.startsWith(ym)).sort();
    return dates.map(d => {
      const o = ours.filter(s => s.service_date === d).map(s => ({ start: String(s.start_time).slice(0, 5), end: String(s.end_time).slice(0, 5), id: s.id, cost: visitCost(s).total })),
        p = plan.filter(x => x.date === d), b = bill.filter(x => x.date === d);
      const match = (a, list) => list.some(x => near(tm(a.start), tm(x.start)) && near(tm(a.end), tm(x.end)));
      let state = 'ok';
      if (b.length && o.length && o.every(x => match(x, b))) state = 'billed';
      else if (!o.length) state = 'nhisOnly';
      else if (plan.length && !p.length) state = 'noPlan';
      else if (p.length && !o.every(x => match(x, p))) state = 'diff';
      else if (!plan.length) state = 'none';
      return { date: d, ours: o, plan: p, bill: b, state };
    });
  }
  const STATE = { ok: ['공단일치', '#16a34a'], billed: ['청구완료', '#2563eb'], diff: ['시간 다름', '#dc2626'], noPlan: ['공단 일정 없음', '#d97706'], nhisOnly: ['우리 일정 없음', '#7c3aed'], none: ['', ''] };
  const won = n => Number(n || 0).toLocaleString('ko-KR');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function sheet(rec, m, ym, org, empName) {
    const wd = d => '일월화수목금토'[new Date(d + 'T00:00:00').getDay()];
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>방문 일정 ${esc(rec?.name)} ${ym}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:20px;font-size:12px}h2{text-align:center;margin:0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #333;padding:4px;text-align:center}th{background:#eee}.r{text-align:right}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>수급자 방문 일정 · 급여비용 (${esc(ym)})</h2><div style="text-align:center">${esc(org || '')} · ${esc(rec?.name)} · ${esc(rec?.care_grade || '')} · 본인부담 ${m.rate}%</div>
<table><tr><th>월 한도액</th><td class="r">${m.limit == null ? '-' : won(m.limit) + '원'}</td><th>예상 급여비용</th><td class="r">${won(m.total)}원</td><th>예상 잔액</th><td class="r">${m.left == null ? '-' : won(m.left) + '원'}</td><th>예상 본인부담금</th><td class="r"><b>${won(m.copay)}원</b></td></tr></table>
<table><thead><tr><th>날짜</th><th>종류</th><th>제공시간</th><th>급여인정</th><th>일반</th><th>야간</th><th>심야</th><th>휴일</th><th>급여비용</th><th>본인부담금</th><th>요양보호사</th></tr></thead><tbody>${m.days.map(d => `<tr><td>${esc(d.date)}(${wd(d.date)})</td><td>${esc(d.type)}</td><td>${esc(d.time)}(${d.minutes}분)</td><td>${d.recog ? d.recog + '분' : '-'}</td><td class="r">${won(d.normal)}</td><td class="r">${won(d.night)}</td><td class="r">${won(d.deep)}</td><td class="r">${won(d.holi)}</td><td class="r">${won(d.total)}</td><td class="r">${won(d.copay)}${d.over ? ' (한도초과 ' + won(d.over) + ')' : ''}</td><td>${esc(empName ? empName(d.caregiver_id) : '')}</td></tr>`).join('')}</tbody></table>
<p style="font-size:11px;color:#555">2026·2027년 보건복지부 발표 수가로 계산한 예상 금액입니다. 원거리 교통비, 중증·인지활동형 가산, 대체공휴일 등은 빠져 있어 공단 청구 금액과 다를 수 있습니다.</p></body></html>`;
  }
  root.DHLtcFee = { NH, nhisDetect, nhisRows, compareNhis, STATE, FEES, isHoliday, base, visitCost, limitOf, month, sheet, won };
})(globalThis);
