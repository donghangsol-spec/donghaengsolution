// 근로소득 간이지급명세서 제출 관리(원천세 신고 화면 아래 카드)
(function () {
  'use strict';
  const S = window.DHSimpleStmt, TK = 'wh_simple', LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const won = v => Math.round(Number(v) || 0).toLocaleString('ko-KR');
  const empName = id => employees.find(e => e.id === id)?.name || '(삭제된 직원)';
  const host = document.createElement('div'); host.className = 'card'; host.style.marginTop = '13px'; $('#txRoot').appendChild(host);
  host.innerHTML = `<div class="sectionTitle" style="font-size:17px">근로소득 간이지급명세서</div><div class="muted" style="margin-top:4px">원천세 신고와 별도로, 직원에게 준 근로소득을 직원별·지급월별로 국세청(홈택스)에 제출합니다(소득세법 제164조의3). <b>2026년 지급분까지는 반기</b>(1~6월분 7월 말일, 7~12월분 다음 해 1월 말일), <b>2027년 1월 지급분부터는 매월</b>(지급한 달의 다음 달 말일) 제출합니다. 단, 2027년 지급분은 반기 기한까지 내면 가산세를 물지 않습니다(반기납부 사업장은 2028년 지급분까지).</div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>제출 대상</th><th>인원</th><th>과세 근로소득</th><th>제출 기한</th><th>제출일</th><th>확인할 일</th><th></th></tr></thead><tbody data-ss="rows"></tbody></table></div><span class="muted" data-ss="msg"></span>
<div class="muted" style="margin-top:6px">기한이 토·일·양력 공휴일이면 다음 날로 계산했습니다(설·추석·대체공휴일은 직접 확인). 제출 뒤 홈택스 접수증은 따로 보관하세요. 외부 강사료 등 사업소득은 사업소득 간이지급명세서를 매월 따로 냅니다.</div>`;
  const q = s => host.querySelector(`[data-ss="${s}"]`);
  const st = { company: null, recs: [], seq: 0 };
  async function loadRecs() {
    if (st.company === companyId) return; const cid = companyId, my = ++st.seq; st.company = cid;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', cid).eq('template_key', TK).limit(500);
    if (my !== st.seq) return; st.recs = x.error ? [] : (x.data || []); render();
  }
  function units() {
    const d = window.DHTaxData?.(); if (!d || !d.ready) return null;
    const rows = d.periods.map(p => { const period = String(p.period_month).slice(0, 7), ym = period.split('-').map(Number), t = ym[0] * 12 + ym[1] - 1 + (d.lag || 0); return { period, payMonth: `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`, entries: d.entries.filter(e => e.payroll_period_id === p.id) }; }).filter(r => r.entries.length);
    return S.group(rows, d.semi);
  }
  function render() {
    if (typeof sb === 'undefined' || !companyId) return;
    if (st.company !== companyId) { loadRecs(); }
    const us = units(); if (!us) { q('rows').innerHTML = ''; return; }
    const t = today();
    q('rows').innerHTML = us.length ? us.map(u => { const f = st.recs.find(r => r.data?.key === u.key)?.data || {}, a = S.alerts(u, f.filed_on || '', t);
      return `<tr><td><b>${esc(u.label)}</b><div class="muted">${esc(u.mode)} 제출 · 지급월 ${u.rows.map(r => esc(r.payMonth.slice(5))).join(', ')}</div></td><td>${u.persons}명</td><td class="r">${won(u.taxable)}</td><td>${esc(u.due)}${u.grace ? `<div class="muted">면제 ${esc(u.grace)}</div>` : ''}</td><td><input type="date" data-ssd="${esc(u.key)}" value="${esc(f.filed_on || '')}"></td><td>${a.map(x => `<b style="color:var(--${LV[x.level]})">${esc(x.text)}</b>`).join('<br>') || (f.filed_on ? '<span style="color:var(--ok)">제출 완료</span>' : '<span class="muted">-</span>')}</td><td><button class="btn secondary" type="button" data-ssp="${esc(u.key)}">제출 자료 출력</button></td></tr>`; }).join('') : '<tr><td colspan="7" class="muted">급여대장 자료가 없습니다.</td></tr>';
    host.querySelectorAll('[data-ssd]').forEach(el => el.onchange = () => save(el.dataset.ssd, el.value));
    host.querySelectorAll('[data-ssp]').forEach(b => b.onclick = () => print(b.dataset.ssp));
  }
  window.renderSimpleStmt = render;
  async function save(key, filed_on) {
    if (filed_on && filed_on > today()) return (q('msg').textContent = '제출일은 오늘 이후일 수 없습니다.');
    const cur = st.recs.find(r => r.data?.key === key), data = { key, filed_on };
    const x = cur ? await sb.from('resident_care_records').update({ data }).eq('id', cur.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: filed_on || today(), data }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.recs = [x.data[0], ...st.recs.filter(r => r.id !== x.data[0].id)]; q('msg').textContent = '제출일을 저장했습니다.'; render();
  }
  function print(key) {
    const u = (units() || []).find(x => x.key === key); if (!u) return;
    const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(S.buildSheet(u, empName, companies.find(c => c.id === companyId) || {})); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  }
  render();
})();
