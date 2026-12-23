// 전체 기초평가 현황(수급자 × 연도) + 급여제공 결과평가 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const COLS = [
    { key: 'fall1', label: '낙상 상반기', group: '낙상위험도(반기 1회)', kind: '낙상위험도', half: 1, view: 'hcassess' },
    { key: 'fall2', label: '낙상 하반기', group: '낙상위험도(반기 1회)', kind: '낙상위험도', half: 2, view: 'hcassess' },
    { key: 'sore1', label: '욕창 상반기', group: '욕창위험도(반기 1회)', kind: '욕창위험도', half: 1, view: 'hcassess' },
    { key: 'sore2', label: '욕창 하반기', group: '욕창위험도(반기 1회)', kind: '욕창위험도', half: 2, view: 'hcassess' },
    { key: 'cog1', label: '인지 상반기', group: '인지기능(반기 1회)', kind: '인지기능', half: 1, view: 'hcassess' },
    { key: 'cog2', label: '인지 하반기', group: '인지기능(반기 1회)', kind: '인지기능', half: 2, view: 'hcassess' },
    { key: 'needs', label: '욕구사정', group: '욕구사정(연 1회)', yearly: true, view: 'hcneeds' },
    { key: 'plan', label: '급여제공계획서', group: '급여제공계획서(연 1회)', yearly: true, view: 'homeplans' },
    { key: 'change', label: '변경·반영', group: '급여 변경·반영(필요시)', optional: true },
    { key: 'eval1', label: '결과평가 상반기', group: '급여제공 결과평가(반기 1회)', half: 1, eval: true },
    { key: 'eval2', label: '결과평가 하반기', group: '급여제공 결과평가(반기 1회)', half: 2, eval: true }];
  const GOAL = ['달성', '일부 달성', '미달성'], SAT = ['만족', '보통', '불만족'];
  const range = (y, h) => h === 1 ? [`${y}-01-01`, `${y}-06-30`] : h === 2 ? [`${y}-07-01`, `${y}-12-31`] : [`${y}-01-01`, `${y}-12-31`];
  // 그 기간에 이용한 수급자인지(시작일·퇴소일 기준)
  function activeIn(rec, start, from, to) {
    if (start && start > to) return false;
    if (rec.status === '종료' && rec.discharge_date && rec.discharge_date < from) return false;
    return true;
  }
  const latest = xs => xs.sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  function build(recs, src, year, today, startOf) {
    const counts = Object.fromEntries(COLS.map(c => [c.key, 0]));
    const rows = recs.map(r => {
      const start = startOf ? startOf(r) : r.contract_start, cells = {};
      COLS.forEach(c => {
        const [from, to] = range(year, c.half || 0), due = from <= today && activeIn(r, start, from, to);
        const inR = d => d && d >= from && d <= to;
        let hit = null;
        if (c.kind) hit = latest((src.assess || []).filter(a => a.recipient_id === r.id && a.kind === c.kind && inR(a.date)));
        else if (c.key === 'needs') hit = latest((src.needs || []).filter(a => a.recipient_id === r.id && inR(a.date)));
        else if (c.key === 'plan') hit = latest((src.plans || []).filter(a => a.recipient_id === r.id && inR(a.date)));
        else if (c.key === 'change') hit = latest((src.changes || []).filter(a => a.recipient_id === r.id && inR(a.date)));
        else if (c.eval) hit = latest((src.evals || []).filter(a => a.recipient_id === r.id && inR(a.date)));
        // 연 1회 항목은 작년 하반기 이후 1년 안에 했으면 인정(적용기간이 이어지는 계획서)
        if (!hit && c.key === 'plan') { const cur = (src.plans || []).find(a => a.recipient_id === r.id && a.period_start && a.period_start <= to && (!a.period_end || a.period_end >= from)); if (cur) hit = { ...cur, carried: true }; }
        const missing = !hit && due && !c.optional;
        if (missing) counts[c.key]++;
        cells[c.key] = { hit, missing, due };
      });
      return { rec: r, start, cells };
    });
    return { rows, counts };
  }
  function cellText(c, hit) {
    if (!hit) return '';
    if (c.kind === '낙상위험도') return `${hit.reason || ''} ${hit.score ?? ''}${hit.score !== '' && hit.score != null ? '점' : ''} ${hit.level || ''}`.trim();
    if (c.kind) return `${hit.reason || ''} ${hit.score ?? ''}${hit.score !== '' && hit.score != null ? '점' : ''} ${hit.result || ''}`.trim();
    if (c.key === 'plan') return hit.period_start ? `적용 ${hit.period_start}~${hit.period_end || ''}${hit.carried ? ' (이어짐)' : ''}` : '작성';
    if (c.key === 'change') return hit.reason ? String(hit.reason).slice(0, 20) : '변경';
    if (c.eval) return `목표 ${hit.goal || '-'} · ${hit.sat || '-'}${hit.replan ? ' · 계획 재작성 필요' : ''}`;
    return '실시';
  }
  function validateEval(f) { const e = []; if (!f.date) e.push('평가일을 넣어 주세요.'); if (!GOAL.includes(f.goal)) e.push('목표 달성 정도를 골라 주세요.'); if (!SAT.includes(f.sat)) e.push('만족도를 골라 주세요.'); if (!String(f.content || '').trim()) e.push('평가 내용을 적어 주세요.'); if (/\d{6}\s*-?\s*[1-8]\d{6}/.test(Object.values(f).join(' '))) e.push('주민등록번호로 보이는 값이 있습니다.'); return e; }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  function evalSheet(e, rec, org, writer) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>급여제공 결과평가</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:26px;font-size:13px}h2{text-align:center}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:7px;vertical-align:top}th{background:#f2f2f2;width:130px}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2>급여제공 결과평가</h2><div style="text-align:right">${esc(org || '')}</div>
<table><tr><th>수급자</th><td>${esc(rec?.name)}</td><th>등급</th><td>${esc(rec?.care_grade || '')}</td></tr><tr><th>평가일</th><td>${esc(e.date)}</td><th>평가자</th><td>${esc(writer || '')}</td></tr><tr><th>평가 기간</th><td colspan="3">${esc(e.period || '')}</td></tr><tr><th>목표 달성</th><td>${GOAL.map(g => (e.goal === g ? '■ ' : '□ ') + g).join('  ')}</td><th>만족도</th><td>${SAT.map(g => (e.sat === g ? '■ ' : '□ ') + g).join('  ')}</td></tr><tr><th>평가 내용</th><td colspan="3" style="height:110px">${esc(e.content).replace(/\n/g, '<br>')}</td></tr><tr><th>수급자·보호자 의견</th><td colspan="3" style="height:50px">${esc(e.opinion || '')}</td></tr><tr><th>향후 계획</th><td colspan="3" style="height:60px">${esc(e.next || '')}</td></tr><tr><th>급여제공계획</th><td colspan="3">${e.replan ? '■ 다시 작성 필요  □ 유지' : '□ 다시 작성 필요  ■ 유지'}</td></tr></table></body></html>`;
  }
  root.DHAssessBoard = { COLS, GOAL, SAT, range, activeIn, build, cellText, validateEval, evalSheet };
})(globalThis);
