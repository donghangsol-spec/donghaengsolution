// 요양보호사 보수교육(2년마다 8시간, 출생연도 홀·짝 기준) 이수 관리·급여비용 청구 — 화면 없이 테스트 가능
(function (root) {
  'use strict';
  const AREAS = [['ga', '가. 요양보호사 인권'], ['na', '나. 노화와 건강증진'], ['da', '다. 요양보호와 생활지원'], ['ra', '라. 상황별 요양보호기술']];
  const METHODS = ['대면 8시간', '온라인 4시간 + 대면 4시간'];
  const FEE = { '대면 8시간': 36000, '온라인 4시간 + 대면 4시간': 30000 };
  const CLAIM = { '대면 8시간': 95000, '온라인 4시간 + 대면 4시간': 47500 };
  const D = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const isCare = e => /요양보호/.test(e?.job_type || '');
  // 대상 연도인가: 출생연도와 홀짝이 같은 해, 단 자격시험 합격 후 2년 동안 면제(합격 연도 포함)
  function target(year, birthYear, passYear) {
    const y = Number(year), b = Number(birthYear);
    if (!b) return { known: false };
    if (passYear && y - Number(passYear) >= 0 && y - Number(passYear) <= 2) return { known: true, target: false, exempt: true, next: nextTarget(Number(passYear) + 3, b) };
    return { known: true, target: y % 2 === b % 2, exempt: false, next: nextTarget(y, b) };
  }
  const nextTarget = (from, b) => (from % 2 === b % 2 ? from : from + 1);
  // 이수 판정
  function judge(r) {
    const out = [];
    if (!METHODS.includes(r.method)) return { ok: false, issues: ['교육 방법을 고르세요'] };
    const miss = AREAS.filter(([k]) => !r.areas?.[k]).map(a => a[1].slice(0, 2));
    if (miss.length) out.push(`4개 필수영역 모두 이수해야 인정(빠짐: ${miss.join(' ')})`);
    if (r.method === '대면 8시간') {
      const h = (Number(r.face_hours1) || 0) + (Number(r.face_hours2) || 0);
      if (h < 8) out.push(`대면 ${h}시간 — 8시간 필요(1일 8시간 또는 같은 기관에서 2회 분할)`);
    } else {
      if (!D(r.online_on)) out.push('온라인 4시간 수료일 없음');
      if (!(Number(r.face_hours1) >= 4)) out.push('대면 4시간 미이수 — 온라인만으로는 불인정');
      if (D(r.online_on) && D(r.face_on) && r.online_on > r.face_on) out.push('온라인 교육을 먼저 들은 뒤 대면교육을 받아야 합니다');
      if (D(r.online_on) && D(r.face_on) && r.online_on.slice(0, 4) !== r.face_on.slice(0, 4)) out.push('온라인·대면 모두 같은 해에 마쳐야 이수로 인정');
      if (!r.online_cert) out.push("대면교육기관에 '온라인 수강 확인증' 제시 확인");
    }
    if (!r.cert) out.push('이수증 받아 기관 제출 확인');
    return { ok: !out.length, issues: out };
  }
  function validate(r, today) {
    if (!r.emp_id) return '요양보호사를 고르세요.';
    if (!D(r.face_on)) return '대면교육 이수일(마친 날)을 넣어 주세요.';
    if (today && r.face_on > today) return '이수일이 오늘보다 늦습니다.';
    if (!METHODS.includes(r.method)) return '교육 방법을 고르세요.';
    if (r.claim_amount && Number(r.claim_amount) > CLAIM[r.method]) return `청구 금액은 ${CLAIM[r.method].toLocaleString('ko-KR')}원을 넘을 수 없습니다.`;
    return null;
  }
  // 직원 한 명의 연도 상태
  function status(emp, recs, year, today, conf) {
    const by = Number(conf?.birth_year) || (D(emp.birth_date) ? Number(emp.birth_date.slice(0, 4)) : 0);
    const t = target(year, by, conf?.pass_year), mine = recs.filter(r => r.emp_id === emp.id), issues = [];
    const done = mine.filter(r => r.face_on.startsWith(String(year))).map(r => ({ r, j: judge(r) }));
    const ok = done.find(x => x.j.ok);
    if (!t.known) issues.push({ level: 'brown', text: '출생연도가 없어 대상 연도를 알 수 없습니다' });
    else if (conf?.equiv) issues.push({ level: 'info', text: `상응 교육 인정: ${conf.equiv}` });
    else if (t.exempt) issues.push({ level: 'info', text: `자격 취득 2년 이내 면제 — ${t.next}년 대상` });
    else if (t.target && !ok) {
      if (done.length) issues.push({ level: 'red', text: `이수 요건 미충족: ${done[0].j.issues.join(' / ')}` });
      else issues.push({ level: today > `${year}-12-31` ? 'red' : today >= `${year}-09-01` ? 'amber' : 'info', text: `${year}년 보수교육 대상 — 아직 이수 기록 없음` });
    } else if (!t.target) issues.push({ level: 'info', text: `${year}년 대상 아님 — 다음 대상 ${t.next}년` });
    // 급여비용 청구(대면교육만, 2년에 1회 최대 95,000원)
    const claimed2y = mine.filter(r => r.claim_on && r.claim_on >= `${Number(year) - 1}-01-01`).reduce((s, r) => s + (Number(r.claim_amount) || 0), 0);
    if (ok && !ok.r.claim_on) issues.push({ level: 'brown', text: `급여비용 청구 가능(${CLAIM[ok.r.method].toLocaleString('ko-KR')}원) — 장기요양정보시스템 > 급여비용청구 > 요양보호사 보수교육 비용청구` });
    if (claimed2y > 95000) issues.push({ level: 'red', text: `2년 동안 청구액 ${claimed2y.toLocaleString('ko-KR')}원 — 최대 95,000원` });
    return { birthYear: by, t, ok: ok?.r || null, issues };
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const won = v => (Number(v) || 0).toLocaleString('ko-KR');
  function buildLedger(year, rows, company) {
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(year)} 요양보호사 보수교육 이력</title><style>@page{size:A4 landscape;margin:12mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;font-size:9.5pt;margin:0}h1{text-align:center;font-size:16pt;margin:0 0 6px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:4px;text-align:center}th{background:#eef2f7}td.l{text-align:left}</style></head><body>
<h1>${esc(year)}년 요양보호사 보수교육 이력 관리대장</h1><p style="margin:0 0 4px">${esc(company?.name || '')} · 2년마다 8시간(4개 필수영역 각 2시간), 출생연도 홀수는 홀수 해·짝수는 짝수 해</p>
<table><thead><tr><th>번호</th><th>성명</th><th>출생연도</th><th>대상</th><th>교육 방법</th><th>온라인 수료일</th><th>대면 이수일</th><th>교육기관</th><th>4개 영역</th><th>이수증</th><th>청구일</th><th>청구액</th><th>지급일</th><th class="l">비고</th></tr></thead><tbody>${rows.map(({ emp, s }, i) => { const r = s.ok; return `<tr><td>${i + 1}</td><td>${esc(emp.name)}</td><td>${esc(s.birthYear || '')}</td><td>${!s.t.known ? '?' : s.t.exempt ? '면제' : s.t.target ? '대상' : '-'}</td><td>${r ? esc(r.method) : ''}</td><td>${r ? esc(r.online_on || '') : ''}</td><td>${r ? esc(r.face_on) : ''}</td><td>${r ? esc(r.org || '') : ''}</td><td>${r ? 'O' : ''}</td><td>${r?.cert ? 'O' : ''}</td><td>${r ? esc(r.claim_on || '') : ''}</td><td>${r?.claim_amount ? won(r.claim_amount) : ''}</td><td>${r ? esc(r.paid_on || '') : ''}</td><td class="l">${esc(s.issues.filter(x => x.level !== 'info' && x.level !== 'brown').map(x => x.text).join(' / '))}</td></tr>`; }).join('') || '<tr><td colspan="14">요양보호사가 없습니다.</td></tr>'}</tbody></table>
<p style="font-size:9pt">※ 교육비는 요양보호사 본인이 전액 부담합니다(면제·할인 없음). 급여비용은 대면교육을 받은 경우에만 2년에 1회 최대 95,000원(대면 8시간 95,000원, 대면 4시간 47,500원) 청구하며, 실제 지급까지 이수한 달부터 3개월 정도 걸립니다.</p></body></html>`;
  }
  root.DHRefreshEdu = { AREAS, METHODS, FEE, CLAIM, isCare, target, judge, validate, status, buildLedger };
})(globalThis);
