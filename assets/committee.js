// 운영위원회(구성·정기/수시회의·필수 심의사항·연간 요약보고) — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const ROLES = ['시설의 장', '수급자 대표', '수급자 보호자 대표', '종사자 대표', '관할 시·군·구 사회복지 담당 공무원', '후원자 대표 또는 지역주민', '공익단체 추천인', '사회복지 전문가'];
  const REQUIRED = ['시설의 회계 및 예산·결산(추가경정예산안·전출금 집행 포함)', '후원금 조성 및 집행', '그 밖에 시설운영과 관련된 사건·사고'];
  const GENERAL = ['운영계획 수립·평가', '사회복지 프로그램 개발·평가', '종사자 근무환경 개선', '수급자 생활환경 개선 및 고충 처리', '종사자와 수급자의 인권보호 및 권익증진', '시설과 지역사회의 협력', '그 밖에 시설의 장이 부치는 사항'];
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const quarterOf = d => `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`;
  function validateMembers(list) {
    const active = list.filter(m => String(m.name || '').trim());
    if (active.some(m => !ROLES.includes(m.role))) return '위원마다 구분을 고르세요.';
    return null;
  }
  function memberAlerts(list, today) {
    const act = list.filter(m => String(m.name || '').trim() && (!m.term_to || m.term_to >= today)), out = [];
    if (act.length < 5 || act.length > 15) out.push({ level: 'red', text: `현재 위원 ${act.length}명 — 5명 이상 15명 이하로 구성해야 합니다` });
    if (!act.some(m => m.role === '시설의 장')) out.push({ level: 'amber', text: '시설의 장이 위원에 없습니다' });
    if (!act.some(m => m.role === '수급자 대표' || m.role === '수급자 보호자 대표')) out.push({ level: 'amber', text: '수급자 또는 보호자 대표가 없습니다' });
    if (!act.some(m => m.role === '종사자 대표')) out.push({ level: 'amber', text: '종사자 대표가 없습니다' });
    const soon = list.filter(m => m.term_to && m.term_to >= today && m.term_to <= addDays(today, 30));
    if (soon.length) out.push({ level: 'brown', text: `임기 끝나는 위원 ${soon.length}명(30일 안) — 재위촉·교체` });
    return out;
  }
  function addDays(d, n) { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); }
  function validateMeeting(m, members) {
    if (!D(m.date)) return '회의 날짜를 넣어 주세요.';
    if (!['정기회의', '수시회의'].includes(m.type)) return '정기회의·수시회의를 고르세요.';
    if (m.type === '수시회의' && !m.reason) return '수시회의 소집 근거(위원장 소집 또는 재적위원 1/3 이상 요구)를 고르세요.';
    if (!(m.agenda || []).length && !String(m.agenda_etc || '').trim()) return '안건을 하나 이상 고르거나 적어 주세요.';
    const n = (m.present || []).length, total = members.filter(x => String(x.name || '').trim() && (!x.term_to || x.term_to >= m.date) && (!x.term_from || x.term_from <= m.date)).length;
    return { ok: true, warn: total && n * 2 <= total ? `참석 ${n}명 / 재적 ${total}명 — 과반 참석인지 운영규정을 확인하세요` : '' };
  }
  // 연도 점검: 분기별 정기회의, 필수 심의사항, 통보, 연 1회 결과 요약보고
  function yearCheck(meetings, year, today, reportOn) {
    const ys = meetings.filter(m => String(m.date).startsWith(year)), out = [];
    const curQ = Number(quarterOf(today).slice(-1)), lastQ = String(year) < today.slice(0, 4) ? 4 : curQ;
    for (let q = 1; q <= lastQ; q++) {
      const has = ys.some(m => m.type === '정기회의' && quarterOf(m.date) === `${year}-Q${q}`);
      if (!has) out.push({ level: q < lastQ || String(year) < today.slice(0, 4) ? 'red' : 'amber', text: `${q}분기 정기회의 기록 없음` });
    }
    REQUIRED.forEach(r => { if (!ys.some(m => (m.agenda || []).includes(r))) out.push({ level: String(year) < today.slice(0, 4) || curQ === 4 ? 'red' : 'brown', text: `필수 심의사항 미심의: ${r}` }); });
    ys.filter(m => m.type === '정기회의' && !m.notice_on).forEach(m => out.push({ level: 'brown', text: `${m.date.slice(5)} 정기회의 개최 통보 기록 없음` }));
    if (!reportOn && (String(year) < today.slice(0, 4) || curQ === 4)) out.push({ level: String(year) < today.slice(0, 4) ? 'red' : 'amber', text: '연 1회 회의 결과 요약보고 기록 없음' });
    return out;
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nl = s => esc(s).replace(/\n/g, '<br>');
  const STYLE = `@page{size:A4;margin:16mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:10.5pt;color:#111;margin:0;line-height:1.6}.pg{page-break-after:always}.pg:last-child{page-break-after:auto}h1{text-align:center;font-size:17pt;margin:0 0 10px}table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #333;padding:6px}th{background:#eef2f7;width:18%}`;
  const doc = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;
  const agendaList = m => [...(m.agenda || []), ...(m.agenda_etc ? [m.agenda_etc] : [])];
  function buildNotice(m, members, company) {
    return doc('운영위원회 개최 통보', `<section class="pg"><h1>운영위원회 ${esc(m.type)} 개최 통보</h1><p>${esc(company?.name || '')} 운영위원회 ${esc(m.type)}를 아래와 같이 개최하오니 참석하여 주시기 바랍니다.</p>
<table><tr><th>일시</th><td>${esc(m.date)} ${esc(m.time || '')}</td></tr><tr><th>장소</th><td>${esc(m.place || '')}</td></tr><tr><th>안건</th><td>${agendaList(m).map((a, i) => `${i + 1}. ${esc(a)}`).join('<br>')}</td></tr></table>
<p>수신: ${members.filter(x => String(x.name || '').trim()).map(x => esc(x.name)).join(', ')} 위원</p><p style="text-align:right;margin-top:24px">${esc(m.notice_on || '')}<br>${esc(company?.name || '')} 운영위원회 위원장</p></section>`);
  }
  function buildMinutes(m, members, company) {
    const pres = members.filter(x => (m.present || []).includes(x.id));
    return doc('운영위원회 회의록', `<section class="pg"><h1>운영위원회 회의록</h1><table><tr><th>회의 구분</th><td>${esc(m.type)}${m.type === '수시회의' ? ` (${esc(m.reason || '')})` : ''}</td><th>일시</th><td>${esc(m.date)} ${esc(m.time || '')}</td></tr><tr><th>장소</th><td>${esc(m.place || '')}</td><th>참석</th><td>${pres.length}명 / 재적 ${members.filter(x => String(x.name || '').trim()).length}명</td></tr>
<tr><th>안건</th><td colspan="3">${agendaList(m).map((a, i) => `${i + 1}. ${esc(a)}${REQUIRED.includes(a) ? ' <b>(필수)</b>' : ''}`).join('<br>')}</td></tr><tr><th>회의 내용</th><td colspan="3" style="height:220px;vertical-align:top">${nl(m.content)}</td></tr><tr><th>의결·결과</th><td colspan="3" style="height:90px;vertical-align:top">${nl(m.result)}</td></tr></table></section>
<section class="pg"><h1>운영위원회 참석자 서명부</h1><p>${esc(m.date)} ${esc(m.type)} · ${esc(company?.name || '')}</p><table><thead><tr><th style="width:8%">번호</th><th style="width:24%">구분</th><th>성명</th><th>소속</th><th style="width:22%">서명</th></tr></thead><tbody>${pres.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.role)}</td><td>${esc(x.name)}</td><td>${esc(x.org || '')}</td><td style="height:34px"></td></tr>`).join('') || '<tr><td colspan="5">참석자를 체크해 주세요.</td></tr>'}</tbody></table></section>`);
  }
  function buildReport(year, meetings, members, company) {
    const ys = meetings.filter(m => String(m.date).startsWith(year)).sort((a, b) => a.date.localeCompare(b.date));
    return doc(`${year} 운영위원회 결과 요약보고`, `<section class="pg"><h1>${esc(year)}년 운영위원회 회의 결과 요약보고</h1><p>${esc(company?.name || '')} · 위원 ${members.filter(x => String(x.name || '').trim()).length}명 · 회의 ${ys.length}회(정기 ${ys.filter(m => m.type === '정기회의').length}, 수시 ${ys.filter(m => m.type === '수시회의').length})</p>
<table><thead><tr><th style="width:14%">일자</th><th style="width:12%">구분</th><th>주요 안건</th><th style="width:30%">결과</th></tr></thead><tbody>${ys.map(m => `<tr><td>${esc(m.date)}</td><td>${esc(m.type)}</td><td>${agendaList(m).map(esc).join('<br>')}</td><td>${nl(m.result)}</td></tr>`).join('') || '<tr><td colspan="4">회의 기록이 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt">※ 필수 심의사항: ${REQUIRED.map(esc).join(' / ')}</p></section>`);
  }
  root.DHCommittee = { ROLES, REQUIRED, GENERAL, quarterOf, validateMembers, memberAlerts, validateMeeting, yearCheck, buildNotice, buildMinutes, buildReport };
})(globalThis);
