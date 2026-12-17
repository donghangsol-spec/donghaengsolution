// 요양원 6단계: 보고서·현황 — 급여기록지(facility_daily_records)를 월별로 모아 계산합니다.
(function (root) {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MEALS = ['meal_breakfast', 'meal_lunch', 'meal_dinner'];
  const TYPES = ['밥', '죽', '미음', '유동식', '경관식', '금식'];
  const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const avg = a => (a.length ? Math.round(a.reduce((t, x) => t + x, 0) / a.length * 10) / 10 : null);
  const mealType = v => String(v || '').split('/')[0];
  const mealAmt = v => { const s = String(v || ''), i = s.indexOf('/'); return i < 0 ? '' : s.slice(i + 1); };

  function byResident(residents, records, ym) {
    return residents.map(r => ({ resident: r, recs: records.filter(x => x.recipient_id === r.id && String(x.record_date).startsWith(ym)).sort((a, b) => String(a.record_date).localeCompare(String(b.record_date))) }))
      .filter(x => x.recs.length);
  }

  // 1) 식사 제공 현황
  function meals(residents, records, ym) {
    return byResident(residents, records, ym).map(({ resident, recs }) => {
      const all = recs.flatMap(r => MEALS.map(k => r[k]).filter(Boolean));
      const types = Object.fromEntries(TYPES.map(t => [t, all.filter(v => mealType(v) === t).length]));
      const low = all.filter(v => ['1/2미만', '거부'].includes(mealAmt(v))).length;
      return { resident, days: recs.length, meals: all.filter(v => mealType(v) !== '금식').length, types, low };
    });
  }

  // 2) 배설 현황 (+ 3일 이상 연속 배변 없음)
  function excretion(residents, records, ym) {
    return byResident(residents, records, ym).map(({ resident, recs }) => {
      const u = recs.map(r => r.urine_count).filter(v => v != null).map(Number), s = recs.map(r => r.stool_count).filter(v => v != null).map(Number);
      let run = 0, maxRun = 0, prev = null;
      recs.filter(r => r.stool_count != null).forEach(r => {
        const d = String(r.record_date);
        if (prev && addDay(prev, 1) !== d) run = 0;
        run = Number(r.stool_count) === 0 ? run + 1 : 0; maxRun = Math.max(maxRun, run); prev = d;
      });
      return { resident, days: recs.length, urineAvg: avg(u), stoolAvg: avg(s), noStoolRun: maxRun, diaperDays: recs.filter(r => r.diaper).length };
    });
  }

  // 3) 체위변경·목욕·이동 제공 현황 (+ 목욕 7일 넘게 없음)
  function careProvided(residents, records, ym) {
    return byResident(residents, records, ym).map(({ resident, recs }) => {
      const baths = recs.filter(r => r.bath).map(r => String(r.record_date));
      let gap = 0;
      const pts = [String(recs[0].record_date), ...baths, String(recs[recs.length - 1].record_date)];
      for (let i = 1; i < pts.length; i++) gap = Math.max(gap, (Date.parse(pts[i]) - Date.parse(pts[i - 1])) / 86400000);
      return { resident, days: recs.length, reposition: recs.filter(r => r.reposition).length, baths, bathGap: baths.length ? gap : recs.length, mobility: recs.filter(r => r.mobility).length, walk: recs.filter(r => r.walk).length, personal: recs.filter(r => r.personal_care).length };
    });
  }

  // 4) 활력징후
  function vitals(residents, records, ym) {
    return byResident(residents, records, ym).map(({ resident, recs }) => {
      const sys = recs.map(r => r.bp_systolic).filter(v => v != null).map(Number), dia = recs.map(r => r.bp_diastolic).filter(v => v != null).map(Number), tmp = recs.map(r => r.temperature).filter(v => v != null).map(Number);
      return { resident, measured: tmp.length, sysAvg: avg(sys), diaAvg: avg(dia), sysMax: sys.length ? Math.max(...sys) : null, tempMax: tmp.length ? Math.max(...tmp) : null,
        feverDays: recs.filter(r => r.temperature != null && Number(r.temperature) >= 37.5).map(r => String(r.record_date)), highBpDays: recs.filter(r => r.bp_systolic != null && Number(r.bp_systolic) >= 160).length };
    });
  }

  // 5) 프로그램·훈련 참여
  function programs(residents, records, ym) {
    return byResident(residents, records, ym).map(({ resident, recs }) => ({ resident, days: recs.length, programDays: recs.filter(r => r.program_name).length,
      fn: recs.filter(r => r.function_training).length, cog: recs.filter(r => r.cognitive_training).length, therapy: recs.filter(r => r.therapy).length, names: [...new Set(recs.flatMap(r => String(r.program_name || '').split(', ').filter(Boolean)))] }));
  }

  // 6) 대상자 명단
  function targets(residents, records, ym) {
    const groups = { '기저귀 사용': [], '경관식': [], '유동식·미음': [], '식사 섭취 저조(1/2미만·거부 5끼 이상)': [], '3일 이상 배변 없음': [], '발열(37.5℃ 이상)': [] };
    const ex = Object.fromEntries(excretion(residents, records, ym).map(x => [x.resident.id, x])), vi = Object.fromEntries(vitals(residents, records, ym).map(x => [x.resident.id, x]));
    meals(residents, records, ym).forEach(m => {
      const id = m.resident.id;
      if (ex[id]?.diaperDays) groups['기저귀 사용'].push(`${m.resident.name} (${ex[id].diaperDays}일)`);
      if (m.types['경관식']) groups['경관식'].push(`${m.resident.name} (${m.types['경관식']}끼)`);
      if (m.types['유동식'] + m.types['미음']) groups['유동식·미음'].push(`${m.resident.name} (${m.types['유동식'] + m.types['미음']}끼)`);
      if (m.low >= 5) groups['식사 섭취 저조(1/2미만·거부 5끼 이상)'].push(`${m.resident.name} (${m.low}끼)`);
      if (ex[id]?.noStoolRun >= 3) groups['3일 이상 배변 없음'].push(`${m.resident.name} (최대 ${ex[id].noStoolRun}일)`);
      if (vi[id]?.feverDays.length) groups['발열(37.5℃ 이상)'].push(`${m.resident.name} (${vi[id].feverDays.map(d => +d.slice(8)).join(',')}일)`);
    });
    return groups;
  }

  const REPORTS = [
    { key: 'meals', name: '식사 제공 현황', cols: ['입소자', '기록일', '식사(끼)', ...TYPES, '1/2미만·거부'], row: x => [x.resident.name, x.days, x.meals, ...TYPES.map(t => x.types[t]), x.low], warn: x => x.low >= 5 },
    { key: 'excretion', name: '배설 현황', cols: ['입소자', '기록일', '하루 배뇨(평균)', '하루 배변(평균)', '연속 무배변(최대일)', '기저귀 기록일'], row: x => [x.resident.name, x.days, x.urineAvg ?? '-', x.stoolAvg ?? '-', x.noStoolRun, x.diaperDays], warn: x => x.noStoolRun >= 3 },
    { key: 'care', name: '체위변경·목욕·이동 제공 현황', cols: ['입소자', '기록일', '세면·몸단장', '체위변경', '이동도움', '산책', '목욕 횟수', '목욕일', '목욕 최대 간격(일)'], row: x => [x.resident.name, x.days, x.personal, x.reposition, x.mobility, x.walk, x.baths.length, x.baths.map(d => +d.slice(8)).join(',') || '-', x.bathGap], warn: x => x.bathGap > 7 },
    { key: 'vitals', name: '활력징후 현황', cols: ['입소자', '측정일', '수축기 평균', '이완기 평균', '수축기 최고', '최고 체온', '발열일(37.5℃↑)', '수축기 160↑ 일수'], row: x => [x.resident.name, x.measured, x.sysAvg ?? '-', x.diaAvg ?? '-', x.sysMax ?? '-', x.tempMax ?? '-', x.feverDays.map(d => +d.slice(8)).join(',') || '-', x.highBpDays], warn: x => x.feverDays.length || x.highBpDays },
    { key: 'programs', name: '프로그램·훈련 참여 현황', cols: ['입소자', '기록일', '프로그램 참여일', '신체기능훈련', '인지기능훈련', '물리(작업)치료', '프로그램'], row: x => [x.resident.name, x.days, x.programDays, x.fn, x.cog, x.therapy, x.names.join(', ')], warn: () => false }
  ];
  const CALC = { meals, excretion, care: careProvided, vitals, programs };

  function build(key, residents, records, ym) {
    if (key === 'targets') return { name: '관찰 대상자 명단', groups: targets(residents, records, ym) };
    const rep = REPORTS.find(r => r.key === key), data = CALC[key](residents, records, ym);
    return { name: rep.name, cols: rep.cols, rows: data.map(x => ({ cells: rep.row(x), warn: !!rep.warn(x) })) };
  }

  const CSS = `@page{size:A4 landscape;margin:10mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;font-size:9.5pt}h1{text-align:center;font-size:16pt;margin:4px 0}.sub{text-align:center;font-size:9pt;margin-bottom:8px}
table{width:100%;border-collapse:collapse}td,th{border:1px solid #333;padding:4px;text-align:center}th{background:#f3f4f6}td.l{text-align:left}tr.w td{background:#fff7ed}.note{font-size:8.5pt;margin-top:6px}`;
  function printHtml(rep, facilityName, ym) {
    const body = rep.groups ? `<table>${Object.entries(rep.groups).map(([g, list]) => `<tr><th style="width:30%">${esc(g)}</th><td class="l">${esc(list.join(', ') || '없음')}</td></tr>`).join('')}</table>`
      : `<table><tr>${rep.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rep.rows.map(r => `<tr${r.warn ? ' class="w"' : ''}>${r.cells.map((c, i) => `<td${i === 0 || i === r.cells.length - 1 ? ' class="l"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${rep.cols.length}">기록 없음</td></tr>`}</table><div class="note">색칠된 줄은 확인이 필요한 분입니다. 급여기록지에 입력된 내용만 집계합니다.</div>`;
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>${esc(rep.name)} ${esc(ym)}</title><style>${CSS}</style></head><body><h1>${esc(rep.name)}</h1><div class="sub">${esc(facilityName || '')} · ${esc(ym)}</div>${body}</body></html>`;
  }

  root.DHCareReports = { REPORTS, build, printHtml, meals, excretion, careProvided, vitals, programs, targets };
})(typeof globalThis !== 'undefined' ? globalThis : this);
