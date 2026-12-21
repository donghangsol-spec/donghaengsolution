// 원천세(근로소득 소득세·지방소득세) 신고·납부 관리 화면
(function () {
  'use strict';
  const W = window.DHTaxFiling, TS = 'wh_setting', TF = 'wh_filing';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const won = v => Math.round(Number(v) || 0).toLocaleString('ko-KR');
  const empName = id => employees.find(e => e.id === id)?.name || '(삭제된 직원)';
  const st = { seq: 0, company: null, ready: null, periods: [], entries: [], setting: null, filings: [], sel: null };

  $('#txRoot').innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">원천세 신고 (근로소득)</div><div class="muted">직원 급여에서 떼어 둔 소득세·지방소득세는 <b>지급한 달의 다음 달 10일</b>까지 신고·납부합니다(홈택스: 소득세, 위택스: 지방소득세). 상시 근로자 20명 이하로 반기납부 승인을 받았으면 1~6월분은 7월 10일, 7~12월분은 다음 해 1월 10일까지입니다. 확정된 급여대장의 금액을 모아 신고서에 옮길 값을 보여드립니다.</div></div></div>
<div class="form" style="margin-top:8px"><label>급여 지급 시기<select data-tx="lag"><option value="0">그 달 급여를 그 달에 지급</option><option value="1">그 달 급여를 다음 달에 지급</option></select></label><label>반기납부<select data-tx="semi"><option value="0">매월 신고·납부</option><option value="1">반기납부 승인 받음</option></select></label></div>
<button class="btn secondary" type="button" data-tx="setsave" style="margin-top:6px">설정 저장</button> <span class="muted" data-tx="setmsg"></span>
<div class="notice txNotice" hidden style="margin-top:8px"></div><div data-tx="sum" class="muted" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>신고 대상</th><th>인원</th><th>총지급액</th><th>소득세</th><th>지방소득세</th><th>기한</th><th>홈택스·위택스·납부</th><th>확인할 일</th><th></th></tr></thead><tbody data-tx="rows"></tbody></table></div><div class="muted" style="margin-top:6px">기한이 공휴일이면 그 다음 날입니다(토·일은 자동으로 월요일로 계산). 급여대장이 확정되어야 금액이 정확합니다.</div></div>
<div class="card" data-tx="panel" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" style="font-size:16px" data-tx="title"></div><button class="btn secondary" type="button" data-tx="sheet">신고 자료 출력</button></div>
<div data-tx="info" style="margin-top:6px"></div>
<div class="form" style="margin-top:8px"><label>홈택스 신고일<input type="date" data-tx="ht"></label><label>위택스 신고일<input type="date" data-tx="wt"></label><label>납부일<input type="date" data-tx="paid"></label><label>납부한 금액(원)<input type="number" min="0" data-tx="amt"></label><label style="grid-column:1/-1">메모<input data-tx="memo" maxlength="200" placeholder="예: 접수번호, 수정신고 여부"></label></div>
<div class="toolbar" style="margin-top:6px;justify-content:flex-start"><button class="btn primary" type="button" data-tx="save">저장</button><button class="btn secondary" type="button" data-tx="close">닫기</button><span class="muted" data-tx="msg"></span></div></div>`;
  const q = s => $('#txRoot').querySelector(`[data-tx="${s}"]`);

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq; st.company = cid;
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 18);
    const from = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
    const [p, x] = await Promise.all([
      sb.from('payroll_periods').select('id,period_month,status').eq('company_id', cid).gte('period_month', from).order('period_month', { ascending: false }),
      sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', [TS, TF]).limit(500)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const n = $('#txRoot .txNotice');
    if (p.error || x.error) { st.ready = false; n.hidden = false; n.innerHTML = missing(x.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + (p.error || x.error).message); return render(); }
    st.periods = p.data || []; st.setting = (x.data || []).find(v => v.template_key === TS) || null; st.filings = (x.data || []).filter(v => v.template_key === TF);
    const ids = st.periods.map(v => v.id); st.entries = [];
    if (ids.length) {
      const e = await sb.from('payroll_entries').select('payroll_period_id,employee_id,base_salary,taxable_allowance,non_taxable_allowance,gross_pay,income_tax,local_income_tax').eq('company_id', cid).in('payroll_period_id', ids).limit(20000);
      if (my !== st.seq) return;
      if (e.error) { st.ready = false; n.hidden = false; n.textContent = '급여대장을 불러오지 못했습니다: ' + e.error.message; return render(); }
      st.entries = e.data || [];
    }
    n.hidden = true; st.ready = true; render();
  }
  window.renderTaxFiling = () => load(st.company !== companyId);
  window.DHTaxData = () => ({ ready: st.ready, company: st.company, periods: st.periods, entries: st.entries, ...set() });
  const set = () => ({ lag: Number(st.setting?.data?.lag || 0), semi: !!st.setting?.data?.semi });
  function groups() {
    const s = set(), rows = st.periods.map(p => {
      const period = String(p.period_month).slice(0, 7), payMonth = W.payMonthOf(period, s.lag), ents = st.entries.filter(e => e.payroll_period_id === p.id).map(e => ({ ...e, _month: period }));
      return { period, payMonth, periodStatus: p.status, entries: ents, due: W.dueOf(payMonth, s.semi).due, semiannual: s.semi };
    }).filter(r => r.entries.length);
    return W.groupForFiling(rows, s.semi).map(g => { const entries = g.rows.flatMap(r => r.entries), filing = st.filings.find(f => f.data?.key === g.key)?.data || {}, row = { due: g.due, sum: W.summarize(entries), filing, periodStatus: g.rows.find(r => r.periodStatus !== '확정' && r.periodStatus !== '신고반영')?.periodStatus || '확정', semiannual: s.semi }; return { ...g, entries, filing, row, a: W.alerts(row, today()) }; });
  }
  function render() {
    const s = set(); q('lag').value = String(s.lag); q('semi').value = s.semi ? '1' : '0';
    if (!st.ready) { q('rows').innerHTML = ''; q('sum').textContent = ''; return; }
    const gs = groups(), red = gs.filter(g => g.a.some(a => a.level === 'red')).length;
    q('sum').innerHTML = gs.length ? `${red ? `<b style="color:var(--bad)">기한 지난 신고 ${red}건</b> · ` : ''}최근 급여대장 ${st.periods.length}개월` : '급여대장(급여 메뉴)에 자료가 있어야 합니다. 급여대장을 만들고 확정하면 여기 나타납니다.';
    const ck = v => v ? `<span style="color:var(--ok)">${esc(String(v).slice(5))}</span>` : '<b style="color:var(--warn)">-</b>';
    q('rows').innerHTML = gs.length ? gs.map(g => `<tr><td><b>${esc(g.label)}</b><div class="muted">귀속 ${g.rows.map(r => esc(r.period)).join(', ')}</div></td><td>${g.row.sum.persons}명</td><td class="r">${won(g.row.sum.gross)}</td><td class="r">${won(g.row.sum.incomeTax)}</td><td class="r">${won(g.row.sum.localTax)}</td><td>${esc(g.due)}</td>
<td>홈택스 ${ck(g.filing.hometax_on)} · 위택스 ${ck(g.filing.wetax_on)} · 납부 ${ck(g.filing.paid_on)}</td><td>${g.a.length ? g.a.map(x => `<b style="color:var(--${LV[x.level]})">${esc(x.text)}</b>`).join('<br>') : '<span class="muted">-</span>'}</td><td><button type="button" class="btn ${g.a.some(a => a.level !== 'brown') ? 'primary' : 'secondary'}" data-key="${esc(g.key)}">열기</button></td></tr>`).join('') : '<tr><td colspan="9" class="muted">자료가 없습니다.</td></tr>';
    $('#txRoot').querySelectorAll('[data-key]').forEach(b => b.onclick = () => open(b.dataset.key));
    if (st.sel) panel();
    window.renderSimpleStmt?.();
  }
  function panel() {
    const g = groups().find(x => x.key === st.sel); if (!g) { q('panel').hidden = true; return; }
    q('title').textContent = `${g.label} 원천세 신고·납부`;
    const s = g.row.sum;
    q('info').innerHTML = `<div class="tablewrap"><table><tr><th>신고서에 옮길 값(근로소득 간이세액 A01)</th><td>인원 <b>${s.persons}명</b> · 총지급액 <b>${won(s.gross)}원</b>(비과세 ${won(s.nontax)}원 포함) · 소득세 <b>${won(s.incomeTax)}원</b></td></tr><tr><th>지방소득세 특별징수(위택스)</th><td>과세표준 ${won(s.incomeTax)}원 · 지방소득세 <b>${won(s.localTax)}원</b></td></tr><tr><th>납부할 합계</th><td><b>${won(s.incomeTax + s.localTax)}원</b> · 기한 ${esc(g.due)}</td></tr></table></div>`;
    q('ht').value = g.filing.hometax_on || ''; q('wt').value = g.filing.wetax_on || ''; q('paid').value = g.filing.paid_on || ''; q('amt').value = g.filing.paid_amount ?? ''; q('memo').value = g.filing.memo || '';
  }
  function open(key) { st.sel = key; q('msg').textContent = ''; q('panel').hidden = false; panel(); q('panel').scrollIntoView({ block: 'start' }); }
  async function upsert(tk, match, data, date) {
    const cur = st.filings.concat(st.setting ? [st.setting] : []).find(match);
    const x = cur ? await sb.from('resident_care_records').update({ data }).eq('id', cur.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: tk, record_date: date, data }).select('*');
    if (x.error || !x.data?.length) return x.error ? x.error.message : '저장 권한이 없습니다.';
    if (tk === TS) st.setting = x.data[0]; else st.filings = [x.data[0], ...st.filings.filter(v => v.id !== x.data[0].id)];
    return null;
  }
  q('setsave').onclick = async () => { const err = await upsert(TS, v => v.template_key === TS, { lag: Number(q('lag').value), semi: q('semi').value === '1' }, '2026-01-01'); q('setmsg').textContent = err ? '저장하지 못했습니다: ' + err : '저장했습니다.'; render(); };
  q('save').onclick = async () => {
    const g = groups().find(x => x.key === st.sel); if (!g) return;
    const data = { key: g.key, hometax_on: q('ht').value, wetax_on: q('wt').value, paid_on: q('paid').value, paid_amount: q('amt').value === '' ? '' : Number(q('amt').value), memo: q('memo').value.trim() };
    if (data.paid_amount !== '' && data.paid_amount !== g.row.sum.incomeTax + g.row.sum.localTax && !confirm(`납부한 금액(${won(data.paid_amount)}원)이 계산한 합계(${won(g.row.sum.incomeTax + g.row.sum.localTax)}원)와 다릅니다. 그대로 저장할까요?`)) return;
    const first = g.rows.map(r => r.payMonth).sort()[0] + '-01';
    const err = await upsert(TF, v => v.template_key === TF && v.data?.key === g.key, data, first);
    q('msg').textContent = err ? '저장하지 못했습니다: ' + err : '저장했습니다.'; render();
  };
  q('close').onclick = () => { st.sel = null; q('panel').hidden = true; };
  q('sheet').onclick = () => {
    const g = groups().find(x => x.key === st.sel); if (!g) return;
    const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(W.buildSheet({ label: g.label, rows: g.rows, entries: g.entries, empName, company: companies.find(c => c.id === companyId) || {}, due: g.due })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
