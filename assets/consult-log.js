// 재가 상담일지(분기 1회) · 상담결과 급여 반영(연 1회, 30일 이내) · 월 소식 제공 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const METHODS = ['방문', '내방', '전화', '화상'];
  const TARGETS = ['본인', '보호자'];
  const TOPICS = ['급여계획·욕구', '식사·영양', '보행·낙상', '피부상태', '건강상태 변화', '송영·이용시간 변경', '추가 이용·비용', '인지·정서', '물품·소지품', '불만·건의', '기타'];
  const REFLECT = ['급여계획 재작성', '상태변화기록지 반영', '급여제공기록지 반영', '기타'];
  const NEWS = ['월간 프로그램 계획표', '식단표', '기관 소식'];
  const NEWS_WAYS = ['노인장기요양보험 홈페이지', '기관 홈페이지·카페·블로그', '문자·SNS·이메일', '소식지·우편', '직접 전달'];
  // 구분별 예시 틀 — 기관 상황에 맞게 고쳐 쓰는 뼈대(직접 작성한 문구)
  const SAMPLES = {
    '급여계획·욕구': ['최근 건강·생활(식사, 잠, 걷기, 기분) 변화와 보호자 바라는 점을 여쭘.\n보호자: \n직원: ', '확인한 욕구를 급여제공계획에 반영하기로 함.'],
    '식사·영양': ['가정과 기관의 식사량·식사 속도·간식·물 섭취를 서로 확인함.\n보호자: \n직원: ', '식사 관찰 내용을 급여제공기록지에 남기고, 계속 조정이 필요하면 계획에 반영하기로 함.'],
    '보행·낙상': ['이동 중 휘청거림·어지럼 여부와 보행 보조도구 사용을 확인함.\n보호자: \n직원: ', '이동·화장실·귀가 준비 때 곁에서 살피기로 하고 상태변화기록지에 남김.'],
    '피부상태': ['피부 붉어짐·가려움·상처를 확인하고 가정에서의 모습을 여쭘.\n보호자: \n직원: ', '피부 상태를 계속 살피고 나빠지면 바로 알리기로 함. 상태변화기록지에 남김.'],
    '건강상태 변화': ['평소와 다른 모습(말·힘·열·기운)이 있어 가정 상황을 확인함.\n보호자: \n직원: ', '진료를 권하고 결과를 공유받기로 함. 상태변화기록지에 남김.'],
    '송영·이용시간 변경': ['차량 시간·탑승 장소·이용 요일 변경 요청을 들음.\n보호자: \n직원: ', '바뀐 시간·장소를 서비스 이용 계획에 반영하고 급여 변경 사유서를 남기기로 함.'],
    '추가 이용·비용': ['다음 달 이용 일정에 따라 한도 초과·추가 비용이 생길 수 있음을 미리 안내함.\n보호자: \n직원: ', '예상 비용을 다시 안내하고 협의해 이용 계획을 조정하기로 함.'],
    '인지·정서': ['기관 이용을 꺼리거나 기분 변화가 있어 가정과 기관의 모습을 나눔.\n보호자: \n직원: ', '짧게 다시 권하는 방법을 함께 쓰고 변화를 계속 공유하기로 함.'],
    '물품·소지품': ['착용·소지 물품(장신구, 보조기구 등)을 확인함.\n보호자: \n직원: ', '분실·안전 문제가 없도록 직원들과 공유하기로 함.'],
    '불만·건의': ['이용 중 불편했던 점과 바라는 점을 들음.\n보호자: \n직원: ', '고충처리 절차에 따라 처리하고 결과를 알려드리기로 함.'],
    '기타': ['\n보호자: \n직원: ', '']
  };
  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  const DAY = 86400000;
  const quarterOf = d => Math.floor((Number(String(d).slice(5, 7)) - 1) / 3) + 1;
  const qRange = (y, q) => [`${y}-${String(q * 3 - 2).padStart(2, '0')}-01`, `${y}-${String(q * 3).padStart(2, '0')}-${q === 1 || q === 4 ? 31 : 30}`];
  function validate(f) {
    const e = [];
    if (!f.date) e.push('상담일을 넣어 주세요.');
    if (!f.staff_id) e.push('상담직원을 골라 주세요.');
    if (!METHODS.includes(f.method)) e.push('상담 방법을 골라 주세요. (문자·SNS로 한쪽만 알린 것은 상담으로 인정되지 않습니다)');
    if (!TARGETS.includes(f.target)) e.push('상담 대상(본인·보호자)을 골라 주세요.');
    if (!String(f.target_name || '').trim()) e.push('상담 대상자 이름을 적어 주세요.');
    if (f.target === '보호자' && !String(f.relation || '').trim()) e.push('보호자와 수급자의 관계를 적어 주세요.');
    if (!String(f.content || '').trim()) e.push('상담 내용을 적어 주세요.');
    if (f.start && f.end && f.end <= f.start) e.push('끝난 시간이 시작보다 빠릅니다.');
    if (f.reflect && f.reflect !== '기타' && f.reflected_on && f.date && f.reflected_on < f.date) e.push('반영일이 상담일보다 빠릅니다.');
    if (RRN.test(Object.values(f).join(' '))) e.push('주민등록번호로 보이는 값이 있습니다.');
    return e;
  }
  // 상담결과 급여 반영: 급여 관련 반영을 고르고 상담일부터 30일 안에 반영일이 있으면 인정
  function reflectOk(c) { return !!(c.reflect && c.reflect !== '기타' && c.reflected_on && c.date && (Date.parse(c.reflected_on) - Date.parse(c.date)) / DAY <= 30 && c.reflected_on >= c.date); }
  function reflectDue(c, today) { if (!c.reflect || c.reflect === '기타' || c.reflected_on) return null; const left = 30 - Math.round((Date.parse(today) - Date.parse(c.date)) / DAY); return left; }
  function grid(recs, consults, year, today, startOf) {
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, reflect: 0 };
    const rows = recs.map(r => {
      const start = startOf ? startOf(r) : r.contract_start, mine = consults.filter(c => c.recipient_id === r.id && String(c.date).startsWith(year));
      const qs = {};
      [1, 2, 3, 4].forEach(q => {
        const [from, to] = qRange(year, q), list = mine.filter(c => quarterOf(c.date) === q).sort((a, b) => a.date.localeCompare(b.date));
        const active = from <= today && (!start || start <= to) && !(r.status === '종료' && r.discharge_date && r.discharge_date < from);
        qs[q] = { list, missing: !list.length && active, active };
        if (qs[q].missing) counts[q]++;
      });
      const anyActive = Object.values(qs).some(x => x.active), reflected = mine.some(reflectOk);
      const pending = mine.map(c => ({ c, left: reflectDue(c, today) })).filter(x => x.left !== null);
      if (anyActive && !reflected) counts.reflect++;
      return { rec: r, qs, reflected, pending, active: anyActive };
    });
    return { rows, counts };
  }
  function newsStatus(rows, ym) { const r = rows.find(x => x.ym === ym) || {}; return NEWS.map(n => ({ name: n, ...(r.items?.[n] || {}), done: !!r.items?.[n]?.date })); }

  // 급여제공 특이사항(상태변화기록지) → 상담 내용에 붙일 후보
  function specials(rows, from, to) {
    const out = [];
    (rows || []).filter(r => r.date >= from && r.date <= to).sort((a, b) => b.date.localeCompare(a.date)).forEach(r => {
      if ((r.notes || []).length || String(r.note_text || '').trim()) out.push({ id: r.id + ':n', date: r.date, kind: (r.notes || []).join(', ') || '특이사항', text: String(r.note_text || '').trim() });
      (r.obs || []).filter(o => o.level && o.level !== '변화 없음' && String(o.text || '').trim()).forEach((o, i) => out.push({ id: `${r.id}:o${i}`, date: r.date, kind: `${o.area} ${o.level}`, text: String(o.text).trim() }));
    });
    return out;
  }
  const insertText = items => items.map(x => `[${x.date} ${x.kind}] ${x.text}`).join('\n');
  // 업무수행일지(관리자 방문 상담)도 분기 상담으로 셈
  function fromVisits(rows) { return (rows || []).map(v => ({ id: v.id, recipient_id: v.recipient_id, date: v.date, method: '방문', target: v.target || '', staff_id: v.staff_id, source: 'visit' })); }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])).replace(/\n/g, '<br>');
  function sheet(c, rec, org, staff) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>상담일지</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:26px;font-size:13px}h2{text-align:center;letter-spacing:6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:7px;vertical-align:top}th{background:#f2f2f2;width:120px}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>상담일지</h2><div style="text-align:right">${esc(org || '')}</div>
<table><tr><th>수급자</th><td>${esc(rec?.name)}</td><th>등급</th><td>${esc(rec?.care_grade || '')}</td></tr><tr><th>상담일시</th><td>${esc(c.date)} ${esc(c.start || '')}${c.end ? ' ~ ' + esc(c.end) : ''}</td><th>상담직원</th><td>${esc(staff || '')}</td></tr><tr><th>상담 방법</th><td>${esc(c.method)}</td><th>상담 대상</th><td>${esc(c.target)} · ${esc(c.target_name)}${c.relation ? ` (${esc(c.relation)})` : ''}</td></tr><tr><th>구분</th><td colspan="3">${esc(c.topic || '')}</td></tr><tr><th>상담 내용</th><td colspan="3" style="height:200px">${esc(c.content)}</td></tr><tr><th>조치 내용</th><td colspan="3" style="height:90px">${esc(c.action || '')}</td></tr><tr><th>반영</th><td colspan="3">${REFLECT.map(x => (c.reflect === x ? '■ ' : '□ ') + x).join('  ')}${c.reflected_on ? ` · 반영일 ${esc(c.reflected_on)}` : ''}</td></tr></table></body></html>`;
  }
  function ledger(rows, year, org, empName) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>상담 대장 ${year}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:20px;font-size:12px}h2{text-align:center}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eee}@page{size:A4 landscape}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>${year}년 상담 대장</h2><div style="text-align:center">${esc(org || '')}</div><table><thead><tr><th>번호</th><th>수급자</th>${[1, 2, 3, 4].map(q => `<th>${q}분기</th>`).join('')}<th>급여 반영(연 1회)</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.rec.name)}</td>${[1, 2, 3, 4].map(q => `<td>${r.qs[q].list.map(c => `${esc(c.date)} ${esc(c.target)}·${esc(empName ? empName(c.staff_id) : '')}`).join('<br>') || (r.qs[q].missing ? '미작성' : '-')}</td>`).join('')}<td>${r.reflected ? '반영함' : r.active ? '미반영' : '-'}</td></tr>`).join('')}</tbody></table></body></html>`;
  }
  root.DHConsult = { specials, insertText, fromVisits, METHODS, TARGETS, TOPICS, REFLECT, NEWS, NEWS_WAYS, SAMPLES, quarterOf, qRange, validate, reflectOk, reflectDue, grid, newsStatus, sheet, ledger };
})(globalThis);
