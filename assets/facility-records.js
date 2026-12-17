// 요양원 2단계: 장기요양급여제공 기록지(시설급여, 별지 제16호서식) 계산·출력 모듈
// - 날짜별 입력 상태(입력완료/일부 빠짐/미입력/외박·입원)를 계산합니다.
// - 법정서식 모양(한 장에 3일 + 별지 특이사항 + 세부내용 안내)으로 인쇄용 HTML을 만듭니다.
(function (root) {
  'use strict';

  const MEAL_TYPES = ['밥', '죽', '미음', '유동식', '경관식', '금식'];
  const MEAL_AMOUNTS = ['전량', '1/2이상', '1/2미만', '거부'];
  const CONDITIONS = [
    ['와상', '준와상', '자립', '치매', '중풍', '고혈압', '당뇨', '관절염', '기타'],
    ['기관지절개관', '틀니(부분)', '틀니(전체)', '비위관(鼻胃管,L-tube)', '고정소변배출관(유치도뇨관)'],
    ['방광루', '요루(요도샛길)', '장루(창자샛길)', '기저귀']
  ];
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const NOTE_MAX = 18; // 이보다 길면 칸에는 "별지참조", 내용은 별지에

  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const valid = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || ''));

  function monthDays(ym) {
    const [y, m] = ym.split('-').map(Number), last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return Array.from({ length: last }, (_, i) => `${ym}-${pad(i + 1)}`);
  }
  const weekday = d => WEEK[new Date(d + 'T00:00:00Z').getUTCDay()];
  const kstStart = d => Date.parse(d + 'T00:00:00+09:00');
  const kstHM = iso => { const t = new Date(Date.parse(iso) + 9 * 3600000); return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`; };
  const kstDate = iso => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(0, 10);

  // 하루 종일 외박·입원으로 시설에 안 계셨는가
  function awayAllDay(events, recipientId, d) {
    const s = kstStart(d), e = s + 86400000;
    return events.some(ev => ev.recipient_id === recipientId && (ev.kind === '외박' || ev.kind === '입원') && ev.status !== '취소'
      && Date.parse(ev.start_at) < s && (ev.end_at ? Date.parse(ev.end_at) >= e : ev.status !== '완료'));
  }

  // 그날 외출·외박·입원·복귀 시간 문구 (법정서식 맨 아래 칸)
  function autoInout(events, recipientId, d) {
    const s = kstStart(d), e = s + 86400000, out = [];
    events.filter(ev => ev.recipient_id === recipientId && ev.kind !== '면회' && ev.status !== '취소')
      .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
      .forEach(ev => {
        const st = Date.parse(ev.start_at), en = ev.end_at ? Date.parse(ev.end_at) : null;
        if (st >= s && st < e && en !== null && en < e) out.push(`${ev.kind} ${kstHM(ev.start_at)}~${kstHM(ev.end_at)}`);
        else {
          if (st >= s && st < e) out.push(`${ev.kind} ${kstHM(ev.start_at)}`);
          if (en !== null && en >= s && en < e) out.push(`복귀 ${kstHM(ev.end_at)}`);
        }
      });
    return out.join(', ');
  }

  function missingParts(rec) {
    const why = [];
    if (!rec.meal_breakfast && !rec.meal_lunch && !rec.meal_dinner) why.push('식사');
    if (!(rec.physical_writers || []).length) why.push('신체활동 작성자');
    if (rec.bp_systolic == null || rec.temperature == null) why.push('혈압·체온');
    if (!rec.nurse_id) why.push('간호 작성자');
    return why;
  }

  // 그날의 상태: before(입소 전·퇴소 후) / future / away / done / partial / missing
  function dayStatus(resident, d, recMap, events, today) {
    if (!valid(resident.admission_date) || d < resident.admission_date) return { status: 'before' };
    if (valid(resident.discharge_date) && d > resident.discharge_date) return { status: 'before' };
    if (d > today) return { status: 'future' };
    const rec = recMap[resident.id + '|' + d];
    if (!rec) return awayAllDay(events, resident.id, d) ? { status: 'away' } : { status: 'missing' };
    const why = missingParts(rec);
    if (why.length && awayAllDay(events, resident.id, d)) return { status: 'away', rec };
    return why.length ? { status: 'partial', rec, why } : { status: 'done', rec };
  }

  const keyMap = records => Object.fromEntries(records.map(r => [r.recipient_id + '|' + String(r.record_date).slice(0, 10), r]));

  // 월간 미입력 현황 (입소자 × 날짜)
  function monthMatrix(residents, records, events, ym, today) {
    const days = monthDays(ym), map = keyMap(records);
    return residents.map(r => {
      const cells = days.map(d => ({ date: d, ...dayStatus(r, d, map, events, today) }));
      const count = s => cells.filter(c => c.status === s).length;
      return { resident: r, cells, missing: count('missing'), partial: count('partial'), done: count('done'), away: count('away') };
    }).filter(row => row.cells.some(c => c.status !== 'before'));
  }

  // 전날 기록에서 매일 비슷한 항목만 가져오기 (활력징후·횟수·특이사항·시간은 가져오지 않음)
  const COPY_KEYS = ['personal_care', 'meal_breakfast', 'meal_lunch', 'meal_dinner', 'reposition', 'diaper', 'mobility', 'walk', 'outing',
    'physical_writers', 'cognitive_support', 'communication', 'cognitive_writers', 'medication_given', 'medication_six_rights', 'nurse_id',
    'function_training', 'cognitive_training', 'therapy', 'function_writers'];
  function copyFrom(prev) {
    const out = {};
    if (!prev) return out;
    COPY_KEYS.forEach(k => { if (prev[k] !== undefined) out[k] = Array.isArray(prev[k]) ? [...prev[k]] : prev[k]; });
    return out;
  }

  const splitMeal = v => { const s = String(v || ''), i = s.indexOf('/'); return i < 0 ? { type: s, amount: '' } : { type: s.slice(0, i), amount: s.slice(i + 1) }; };
  const joinMeal = (t, a) => (t ? (a && t !== '금식' ? `${t}/${a}` : t) : null);

  const cellNote = (text, empty) => (!text ? (empty || '') : text.length > NOTE_MAX ? '별지참조' : text);

  // ───────── 인쇄 ─────────
  const box = on => `<span class="bx">${on ? '✔' : ''}</span>`;
  function names(ids, nameOf) { return (ids || []).map(nameOf).filter(Boolean).join('/'); }

  function header(o) {
    const r = o.resident, cond = new Set(o.conditions || []);
    const condRow = list => list.map(c => `${box(cond.has(c))} ${esc(c)}`).join('&nbsp;&nbsp; ');
    return `<table class="hd"><tr><th>수급자명</th><td>${esc(r.name)}</td><th>생년월일</th><td>${esc(o.birthText || '')}</td><th>장기요양등급</th><td>${esc(String(r.care_grade || '').replace('등급', ''))}</td><th>인정번호</th><td>${esc(r.recognition_no || '')}</td><th>침실</th><td>${esc(r.room || '')}</td></tr>
<tr><th colspan="2">장기요양기관명</th><td colspan="4">${esc(o.facilityName || '')}</td><th colspan="2">장기요양기관기호</th><td colspan="2">${esc(o.facilityCode || '')}</td></tr>
<tr><th colspan="2">수급자 상태</th><td colspan="8" class="cond">${CONDITIONS.map(condRow).join('<br>')}<br>욕창(부위: ${esc(o.bedsore || '')}) &nbsp; [욕창방지보조도구] ${box(cond.has('매트리스'))} 매트리스 ${box(cond.has('방석'))} 방석 ${box(cond.has('쿠션'))} 쿠션</td></tr></table>`;
  }

  function dayPage(o, days, map, pageNo, total) {
    const nameOf = o.nameOf, R = d => map[d] || {};
    const row = (label, f, cls) => `<tr${cls ? ` class="${cls}"` : ''}><td class="lb">${label}</td>${days.map(d => `<td>${map[d] ? f(R(d), d) : ''}</td>`).join('')}${'<td></td>'.repeat(3 - days.length)}</tr>`;
    const sec = (title, rows) => rows.map((r, i) => i === 0 ? r.replace('<tr', `<tr`).replace('<td class="lb">', `<td class="sec" rowspan="${rows.length}">${title}</td><td class="lb">`) : r).join('');
    const mealRow = (k, label) => `<tr><td class="lb sub">식사(종류/섭취량) · ${label}</td>${days.map(d => `<td>${map[d] ? esc(R(d)[k] || '') : ''}</td>`).join('')}${'<td></td>'.repeat(3 - days.length)}</tr>`;
    const physical = [
      row('세면,구강청결,머리감기,몸단장,옷갈아입기 도움 등', r => box(r.personal_care)),
      row('목욕', r => box(r.bath) + (r.bath_note ? ` ${esc(r.bath_note)}` : '')),
      mealRow('meal_breakfast', '아침'), mealRow('meal_lunch', '점심'), mealRow('meal_dinner', '저녁'),
      row('체위변경(2시간마다)', r => box(r.reposition)),
      row('화장실이용하기(기저귀 교환)', r => (r.urine_count != null || r.stool_count != null) ? `${r.diaper ? '기저귀 ' : ''}배뇨 : ${r.urine_count ?? 0}회 , 배변 : ${r.stool_count ?? 0}회` : ''),
      row('이동도움 및 신체기능유지·증진', r => box(r.mobility)),
      row('산책(외출) 동행', r => `${box(r.walk)} 산책 / ${box(r.outing)} 외출`),
      row('특이사항', r => esc(cellNote(r.physical_note, '특이사항없음'))),
      row('작성자 성명', r => `${esc(names(r.physical_writers, nameOf))}<div class="sign"></div>`, 'wr')
    ];
    const cognitive = [
      row('인지관리 지원', r => box(r.cognitive_support)),
      row('의사소통도움 등 말벗, 격려', r => box(r.communication)),
      row('특이사항', r => esc(cellNote(r.cognitive_note, '특이사항없음'))),
      row('작성자 성명', r => `${esc(names(r.cognitive_writers, nameOf))}<div class="sign"></div>`, 'wr')
    ];
    const health = [
      row('혈압/체온', r => r.bp_systolic != null ? `${r.bp_systolic}/${r.bp_diastolic ?? ''} / ${r.temperature ?? ''}` : (r.temperature != null ? ` / ${r.temperature}` : '')),
      row('건강관리' + (o.healthLabel || ''), r => r.health_minutes ? `${box(true)}(${r.health_minutes}분)${r.medication_given ? ' 투약' + (r.medication_six_rights ? '(6원칙 확인)' : '') : ''}` : (r.medication_given ? `${box(true)} 투약${r.medication_six_rights ? '(6원칙 확인)' : ''}` : box(false))),
      row('간호관리', r => r.nursing_minutes ? `${box(true)}(${r.nursing_minutes}분)` : box(false)),
      row('기타(응급서비스)', r => box(r.emergency)),
      row('특이사항', r => esc(cellNote(r.health_note, '특이사항없음'))),
      row('작성자 성명', r => `${esc(nameOf(r.nurse_id) || '')}<div class="sign"></div>`, 'wr')
    ];
    const func = [
      row('신체·인지기능향상 프로그램', r => esc(r.program_name || '')),
      row('신체기능,기본동작,일상생활동작훈련', r => box(r.function_training)),
      row('인지기능향상훈련', r => box(r.cognitive_training)),
      row('물리(작업)치료', r => box(r.therapy)),
      row('특이사항', r => esc(cellNote(r.function_note, '특이사항없음'))),
      row('작성자 성명', r => `${esc(names(r.function_writers, nameOf))}<div class="sign"></div>`, 'wr')
    ];
    const head = `<tr><td colspan="2" class="lb" style="text-align:right">년 월 / 일</td>${days.map(d => `<td class="dt">${d}(${weekday(d)})</td>`).join('')}${'<td></td>'.repeat(3 - days.length)}</tr>`;
    const inout = `<tr><td colspan="2" class="lb">수급자의 입·퇴소시간, 외박 및 복귀시간, 외출시간</td>${days.map(d => `<td>${esc(R(d).inout_note || '')}</td>`).join('')}${'<td></td>'.repeat(3 - days.length)}</tr>`;
    return `<section class="pg"><div class="law">■ 노인장기요양보험법 시행규칙 [별지 제16호서식] &lt;개정 2019.9.27.&gt;</div><h1>장기요양급여제공 기록지<br><small>(시설급여/단기보호)</small></h1>${header(o)}
<table class="bd"><colgroup><col style="width:5%"><col style="width:26%"><col><col><col></colgroup>${head}${sec('신체<br>활동<br>지원', physical)}${sec('인지<br>관리<br>및<br>의사<br>소통', cognitive)}${sec('건강<br>및<br>간호<br>관리', health)}${sec('기능<br>회복<br>훈련', func)}${inout}</table>
<div class="ft"><span>${esc(o.facilityName || '')}</span><span>${pageNo}/${total}</span></div></section>`;
  }

  function longNotes(records, nameOf) {
    const out = [];
    records.forEach(r => {
      [['physical_note', '신체활동지원', r.physical_writers], ['cognitive_note', '인지관리 및 의사소통', r.cognitive_writers], ['health_note', '건강 및 간호관리', r.nurse_id ? [r.nurse_id] : []], ['function_note', '기능회복훈련', r.function_writers]]
        .forEach(([k, label, w]) => { if (r[k] && r[k].length > NOTE_MAX) out.push({ label, date: String(r.record_date).slice(0, 10), text: r[k], writer: names(w, nameOf) }); });
    });
    const order = ['신체활동지원', '인지관리 및 의사소통', '건강 및 간호관리', '기능회복훈련'];
    return out.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label) || a.date.localeCompare(b.date));
  }

  const CSS = `@page{size:A4;margin:9mm}*{box-sizing:border-box}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;margin:0}
.pg{page-break-after:always;font-size:9.5pt}.pg:last-child{page-break-after:auto}.law{font-size:8pt}h1{font-size:17pt;text-align:center;margin:4px 0 6px;line-height:1.2}h1 small{font-size:12pt}
table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #333;padding:2px 4px;vertical-align:middle;word-break:keep-all;overflow-wrap:anywhere}th{background:#f3f4f6;font-weight:600}
.hd{margin-bottom:4px;font-size:8.5pt}.hd td,.hd th{text-align:center}.hd .cond{text-align:left;line-height:1.6}.bd td{text-align:center;height:19px}.bd td.lb{text-align:left;font-size:8.5pt}.bd td.sub{padding-left:10px}.bd td.sec{text-align:center;font-weight:700;width:5%}.bd td.dt{font-weight:700}
.bd tr.wr td{height:auto}.sign{height:18px}.bx{display:inline-block;width:11px;height:11px;border:1px solid #333;line-height:10px;font-size:9px;text-align:center;vertical-align:-1px}
.ft{display:flex;justify-content:space-between;margin-top:5px;font-size:8.5pt;font-weight:700}.notes td{text-align:left;vertical-align:top}.notes th{text-align:center}
.guide td{font-size:7.5pt;vertical-align:top;text-align:left}.guide th{font-size:8pt}`;

  function guidePage(o, pageNo, total) {
    return `<section class="pg"><h1 style="font-size:13pt">유의사항</h1><table class="guide"><tr><td>
1. 수급자의 현재 상태를 확인하고 해당 사항에 √표를 합니다.<br>2. 목욕은 제공 전ㆍ후 상태를 확인하고 그 결과를 기록합니다. 예) 이상무, 얼굴창백함, 오한있음 등<br>3. 식사는 식사종류 및 섭취량 해당 사항에 √표를 합니다.<br>4. 체위변경은 2시간마다 제공한 경우 √표를 합니다.<br>5. 화장실 이용하기는 소변ㆍ대변 총 횟수를 기록합니다(기저귀를 사용하는 경우 기저귀 교환 횟수를 기록합니다).<br>6. 산책, 외출동행을 제공한 경우 해당사항에 √표를 합니다.<br>7. 신체ㆍ인지기능 향상 프로그램은 제공한 프로그램명을 기록합니다.<br>8. 특이사항은 수급자의 상태변화 등이 있을 경우 조치사항 등을 기록합니다(여백 부족시 별지 사용 가능합니다).<br>9. 각 항목별 서비스를 제공한 종사자가 작성자 란에 서명을 합니다.</td></tr></table>
<div class="ft"><span>${esc(o.facilityName || '')}</span><span>${pageNo}/${total}</span></div></section>`;
  }

  function buildPrint(o) {
    const days = monthDays(o.ym).filter(d => o.records.some(r => String(r.record_date).slice(0, 10) === d));
    const map = Object.fromEntries(o.records.map(r => [String(r.record_date).slice(0, 10), r]));
    const chunks = [];
    for (let i = 0; i < days.length; i += 3) chunks.push(days.slice(i, i + 3));
    const notes = longNotes(o.records, o.nameOf), NOTES_PER = 22, notePages = [];
    for (let i = 0; i < notes.length; i += NOTES_PER) notePages.push(notes.slice(i, i + NOTES_PER));
    const total = chunks.length + notePages.length + 1;
    let n = 0;
    const pages = chunks.map(c => dayPage(o, c, map, ++n, total));
    notePages.forEach(list => pages.push(`<section class="pg"><h1 style="font-size:14pt">특이사항 (별지)</h1>${header(o)}<table class="notes"><colgroup><col style="width:17%"><col style="width:12%"><col><col style="width:17%"><col style="width:10%"></colgroup><tr><th>구분</th><th>날짜</th><th>내용</th><th>작성자</th><th>서명</th></tr>${list.map(x => `<tr><td>${esc(x.label)}</td><td>${esc(x.date)}</td><td>${esc(x.text)}</td><td>${esc(x.writer)}</td><td></td></tr>`).join('')}</table><div class="ft"><span>${esc(o.facilityName || '')}</span><span>${++n}/${total}</span></div></section>`));
    pages.push(guidePage(o, ++n, total));
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>장기요양급여제공기록지 ${esc(o.resident.name)} ${esc(o.ym)}</title><style>${CSS}</style></head><body>${pages.join('')}</body></html>`;
  }

  root.DHFacilityRecords = { MEAL_TYPES, MEAL_AMOUNTS, CONDITIONS, NOTE_MAX, monthDays, weekday, awayAllDay, autoInout, missingParts, dayStatus, keyMap, monthMatrix, copyFrom, splitMeal, joinMeal, cellNote, longNotes, buildPrint, kstDate };
})(typeof globalThis !== 'undefined' ? globalThis : this);
