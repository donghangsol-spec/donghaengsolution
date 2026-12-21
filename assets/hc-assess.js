// 재가 기초평가(낙상위험도·욕창위험도·인지기능) 반기 1회 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const KINDS = ['낙상위험도', '욕창위험도', '인지기능'];
  const FALL_LV = ['저위험', '중위험', '고위험'];
  const COG_TOOLS = ['기관 인지기능 평가도구', 'MMSE-DS', 'CIST(치매선별검사)', '기타'];
  const DOCS = ['처방전', '진단서', '소견서', '검사결과지', '기타'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const halfOf = d => { const y = d.slice(0, 4), h1 = Number(d.slice(5, 7)) <= 6; return { key: `${y}-${h1 ? 'H1' : 'H2'}`, label: `${y}년 ${h1 ? '상반기' : '하반기'}`, start: `${y}-${h1 ? '01-01' : '07-01'}`, end: `${y}-${h1 ? '06-30' : '12-31'}` }; };
  const prevHalf = h => halfOf(h.key.endsWith('H1') ? `${Number(h.key.slice(0, 4)) - 1}-12-01` : `${h.key.slice(0, 4)}-01-01`);
  function bradenLevel(score) { const s = Number(score); if (score === '' || score == null || !Number.isFinite(s)) return ''; if (s <= 9) return '매우 높음'; if (s <= 12) return '높음'; if (s <= 14) return '중간'; if (s <= 18) return '낮음(위험 있음)'; return '위험 없음'; }
  function validate(a, ctx) {
    if (!KINDS.includes(a.kind)) return '평가 종류가 없습니다.';
    if (!D(a.date)) return `${a.kind}: 평가일을 넣어 주세요.`;
    if (ctx?.today && a.date > ctx.today) return `${a.kind}: 평가일이 오늘보다 늦습니다.`;
    const outside = a.kind === '인지기능' && a.source === '공인기관';
    if (!outside && !a.assessor) return `${a.kind}: 평가한 직원을 고르세요.`;
    if (!outside && !a.face) return `${a.kind}: 해당 급여직원이 수급자를 직접 만나(대면) 평가해야 인정됩니다.`;
    if (outside && !String(a.org || '').trim()) return '인지기능: 검사한 공인기관(병원·보건소·치매안심센터 등) 이름을 적어 주세요.';
    if (a.kind === '욕창위험도' && (a.score === '' || a.score == null || Number(a.score) < 6 || Number(a.score) > 23)) return '욕창위험도: 점수(6~23점)를 넣어 주세요.';
    if (a.kind === '낙상위험도' && !FALL_LV.includes(a.level)) return '낙상위험도: 위험 수준을 고르세요.';
    if (a.kind === '인지기능' && !String(a.result || '').trim() && (a.score === '' || a.score == null)) return '인지기능: 점수나 결과를 적어 주세요.';
    if (a.doc_type && !D(a.doc_on)) return '인지기능: 객관적 자료의 발급(처방·진단)일을 넣어 주세요.';
    return null;
  }
  // 객관적 자료 유효성: 해당 반기(평가일이 속한 반기) 안 발급, 신규는 급여 시작 전 발급
  function docOk(a, rec) {
    if (!a.doc_type) return true;
    const h = halfOf(a.date);
    if (a.doc_on >= h.start && a.doc_on <= h.end) return true;
    return !!(rec?.contract_start && rec.contract_start >= h.start && a.doc_on <= rec.contract_start && a.doc_on >= halfOf(rec.contract_start).start.replace(/^\d{4}/, y => String(Number(y) - 1)));
  }
  // 수급자 한 명, 한 반기의 상태
  function status(rec, list, h, today) {
    const isNew = rec.contract_start && rec.contract_start >= h.start && rec.contract_start <= h.end;
    const due = isNew ? rec.contract_start : h.end;
    const out = {};
    KINDS.forEach(k => {
      const xs = list.filter(a => a.kind === k && a.date >= h.start && a.date <= h.end).sort((a, b) => b.date.localeCompare(a.date));
      const last = xs[0] || null, issues = [];
      if (!last) {
        if (today > due) issues.push({ level: 'red', text: `${k} 평가 없음(기한 ${due}${isNew ? ', 급여 시작일' : ''})` });
        else if (isNew || Math.round((Date.parse(due) - Date.parse(today)) / 864e5) <= 30) issues.push({ level: 'amber', text: `${k} 평가 필요(기한 ${due}${isNew ? ', 급여 시작 전' : ''})` });
      } else {
        if (isNew && last.date > due && !xs.some(a => a.date <= due)) issues.push({ level: 'amber', text: `${k}: 신규 수급자는 급여 시작일(${due})까지 평가해야 합니다` });
        if (!(k === '인지기능' && last.source === '공인기관') && !last.face) issues.push({ level: 'red', text: `${k}: 대면 평가 표시 없음 — 인정되지 않을 수 있습니다` });
        if (k === '인지기능' && last.doc_type && !docOk(last, rec)) issues.push({ level: 'amber', text: `인지기능: 객관적 자료(${last.doc_type} ${last.doc_on})가 이 반기 안 발급분이 아닙니다` });
        if (k === '욕창위험도' && Number(last.score) <= 18) issues.push({ level: 'brown', text: `욕창위험도 ${last.score}점(${bradenLevel(last.score)}) — 급여제공계획에 반영` });
        if (k === '낙상위험도' && last.level === '고위험') issues.push({ level: 'brown', text: '낙상 고위험 — 급여제공계획에 반영' });
      }
      out[k] = { last, issues };
    });
    return { due, isNew, kinds: out };
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cell = a => a ? `${esc(a.date)}<br>${esc(a.kind === '욕창위험도' ? `${a.score}점 ${bradenLevel(a.score)}` : a.kind === '낙상위험도' ? `${a.level}${a.score !== '' && a.score != null ? ` (${a.score}점)` : ''}` : `${a.score !== '' && a.score != null ? a.score + '점 ' : ''}${a.result || ''}`)}` : '<b>미실시</b>';
  function buildSheet(h, rows, empName, company) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(h.label)} 기초평가 현황</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;vertical-align:top}th{background:#eef2f7}</style></head><body><h1>${esc(h.label)} 수급자 기초평가 현황 (낙상·욕창·인지기능)</h1><p style="text-align:right;margin:0 0 4px">${esc(company?.name || '')} · 기간 ${esc(h.start)} ~ ${esc(h.end)}</p>
<table><thead><tr><th style="width:12%">수급자</th>${KINDS.map(k => `<th>${k}</th>`).join('')}<th style="width:16%">평가 직원</th></tr></thead><tbody>${rows.map(({ rec, s }) => `<tr><td>${esc(rec.name)}${s.isNew ? '<br><small>신규(급여 시작 ' + esc(rec.contract_start) + ')</small>' : ''}</td>${KINDS.map(k => `<td>${cell(s.kinds[k].last)}</td>`).join('')}<td>${[...new Set(KINDS.map(k => s.kinds[k].last).filter(Boolean).map(a => a.source === '공인기관' ? a.org : empName(a.assessor)))].map(esc).join(', ')}</td></tr>`).join('') || '<tr><td colspan="5">대상이 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt">※ 모든 수급자를 반기마다 1번 이상, 해당 급여직원이 대면으로 평가합니다. 인지기능은 공인기관(병원·보건소·치매안심센터) 검사 결과도 인정되며, 객관적 자료는 해당 반기 안(신규는 급여제공계획서 작성 전) 발급분이어야 합니다.</p></body></html>`;
  }
  root.DHHcAssess = { KINDS, FALL_LV, COG_TOOLS, DOCS, halfOf, prevHalf, bradenLevel, validate, docOk, status, buildSheet };
})(globalThis);
