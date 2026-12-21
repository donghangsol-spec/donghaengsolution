// 일정표 제공(요양보호사용·수급자용) — 요양보호사별 일정표, 일괄 출력, 제공 기록 점검. 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const t5 = t => String(t || '').slice(0, 5);
  const mins = (a, b) => { const [h1, m1] = t5(a).split(':').map(Number), [h2, m2] = t5(b).split(':').map(Number); return (h2 * 60 + m2) - (h1 * 60 + m1); };
  const hm = m => `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
  const wd = d => WEEK[new Date(d + 'T00:00:00Z').getUTCDay()];
  const REC_METHODS = ['방문 전달', '우편', '이메일', '문자·카카오톡'];
  const CG_METHODS = ['기관 내방 시 전달', '직원회의 때 전달', '문자·카카오톡', '이메일'];
  // 요양보호사용 일정표(그 달 맡은 수급자 일정 전체)
  function caregiverDoc({ caregiver, ym, schedules, recName, company }) {
    const [y, m] = ym.split('-').map(Number), list = schedules.filter(s => s.caregiver_id === caregiver.id).sort((a, b) => (a.service_date + a.start_time).localeCompare(b.service_date + b.start_time));
    const total = list.reduce((t, s) => t + Math.max(0, mins(s.start_time, s.end_time)), 0), recs = new Set(list.map(s => s.recipient_id));
    const rows = list.map((s, i) => `<tr><td>${i + 1}</td><td>${s.service_date.slice(5).replace('-', '/')} (${wd(s.service_date)})</td><td>${t5(s.start_time)} ~ ${t5(s.end_time)}</td><td>${mins(s.start_time, s.end_time)}</td><td>${esc(recName(s.recipient_id))}</td><td>${esc(s.service_type || '')}</td><td>${esc(s.note || '')}</td></tr>`).join('');
    return `<section class="pg"><h1>${y}년 ${m}월 요양보호사 근무 일정표</h1><div class="meta"><span><b>기관</b> ${esc(company?.name || '')}</span><span><b>요양보호사</b> ${esc(caregiver.name)}</span><span><b>담당 수급자</b> ${recs.size}명</span><span><b>합계</b> ${list.length}회 · ${hm(total)}</span></div>
<table><thead><tr><th style="width:5%">번호</th><th style="width:13%">일자</th><th style="width:14%">시간</th><th style="width:8%">분</th><th style="width:16%">수급자</th><th style="width:16%">서비스</th><th>메모</th></tr></thead><tbody>${rows || '<tr><td colspan="7">이 달 일정이 없습니다.</td></tr>'}</tbody></table>
<p class="sm">※ 일정이 바뀌면 사전에 기관에 알리고, 태그(RFID)는 서비스 시작·종료 시 반드시 전송합니다.</p><div class="sign"><span>받은 날: ________</span><span>요양보호사: ____________ (서명)</span></div></section>`;
  }
  const STYLE = `@page{size:A4;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10pt;color:#111;margin:0}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:16pt;margin:0 0 6px}.meta{display:flex;flex-wrap:wrap;gap:14px;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:4px 5px;text-align:center}th{background:#eef2f7}tr{page-break-inside:avoid}.sm{font-size:9pt}.sign{display:flex;justify-content:space-between;margin-top:14px}`;
  const wrap = (title, sections) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${sections.join('') || '<p>출력할 일정이 없습니다.</p>'}</body></html>`;
  // 여러 장의 완성된 문서(수급자 일정표)를 한 번에 출력할 수 있게 body만 모아 쪽 나누기
  function mergeDocs(docs, title) {
    if (!docs.length) return wrap(title, []);
    const style = (docs[0].match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
    const bodies = docs.map(d => (d.match(/<body>([\s\S]*?)<\/body>/) || [])[1] || '');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${style}.pgbrk{page-break-after:always}</style></head><body>${bodies.map((b, i) => `<div class="${i < bodies.length - 1 ? 'pgbrk' : ''}">${b}</div>`).join('')}</body></html>`;
  }
  // 제공 기록 점검: 일정이 있는 수급자·요양보호사 중 아직 제공 기록이 없는 사람. 그 달이 시작됐으면 빨강, 전이면 노랑
  function status(ym, schedules, items, today) {
    const recIds = [...new Set(schedules.map(s => s.recipient_id))], cgIds = [...new Set(schedules.map(s => s.caregiver_id).filter(Boolean))];
    const started = today >= ym + '-01';
    const missRec = recIds.filter(id => !items?.rec?.[id]?.on), missCg = cgIds.filter(id => !items?.cg?.[id]?.on);
    return { recIds, cgIds, missRec, missCg, level: (missRec.length || missCg.length) ? (started ? 'red' : 'amber') : 'ok' };
  }
  function validate(it, who) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(it.on || '')) return '전달한 날짜를 입력하세요.';
    if (!(who === 'cg' ? CG_METHODS : REC_METHODS).includes(it.method)) return '전달 방법을 고르세요.';
    return null;
  }
  root.DHSchedProvide = { REC_METHODS, CG_METHODS, caregiverDoc, wrap, mergeDocs, status, validate };
})(globalThis);
