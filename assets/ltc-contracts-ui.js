// 표준약관 이용계약서(방문요양·방문목욕·방문간호·단기보호·시설급여)와 별지 서식(1·2·5호) 카드
// 급여제공계획(재가) 화면과 입소자 관리카드에서 같이 씁니다. 같은 화면 id가 겹치지 않도록 id 없이 data-* 로만 찾습니다.
(function () {
  'use strict';
  const L = window.DHLtcContracts, TK = 'hc_ltc_contract', TF = 'ltc_fee_setting';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nextMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const st = { company: null, loading: null, rows: [], fee: null, ok: true, err: '' };
  const HOME = ['방문요양', '방문간호'], ALL = L.TYPES;
  const F = [
    ['contract_on', '계약일', 'date', ALL], ['period_start', '계약기간 시작', 'date', ALL], ['period_end', '계약기간 끝', 'date', ALL], ['copay_type', '본인부담 구분', 'copay', ALL],
    ['slot1_days', '이용시간(1) 요일', 'days', HOME], ['slot1_from', '이용시간(1) 시작', 'time', HOME], ['slot1_to', '이용시간(1) 끝', 'time', HOME],
    ['slot2_days', '이용시간(2) 요일(1일 2회일 때)', 'days', HOME], ['slot2_from', '이용시간(2) 시작', 'time', HOME], ['slot2_to', '이용시간(2) 끝', 'time', HOME],
    ['bath_days', '목욕 요일', 'days', ['방문목욕']], ['bath_from', '목욕 시작', 'time', ['방문목욕']], ['bath_to', '목욕 끝', 'time', ['방문목욕']], ['bath_cycle', '이용방법', 'cycle', ['방문목욕']],
    ['plan_day', '다음 달 이용계획서 작성일(당월 ○일)', 'number', ['방문요양', '방문간호', '방문목욕']],
    ['settle_day', '정산일(매월)', 'number', ['방문요양', '방문간호', '방문목욕', '단기보호']], ['statement_day', '세부내역서 통보일', 'number', ['방문요양', '방문간호', '방문목욕', '단기보호']],
    ['first_pay_on', '입소 당월 이용료 납부일', 'date', ['시설급여']], ['pay_day', '매월 납부일', 'number', ALL], ['pay_method', '납부 방법', 'text', ALL],
    ['visit_from', '면회 시작', 'time', ['시설급여']], ['visit_to', '면회 끝', 'time', ['시설급여']],
    ['room_fee', '상급침실 이용료(1일, 원)', 'number', ['시설급여']], ['meal_fee', '식재료비(1식, 원)', 'number', ['단기보호', '시설급여']], ['snack_fee', '간식비(1회, 원)', 'number', ['단기보호', '시설급여']], ['beauty_fee', '이·미용료(1회, 원)', 'number', ['단기보호', '시설급여']],
    ['recipient_addr', '이용자 주소', 'text', ALL], ['guardian_birth', '보호자 생년월일', 'date', ALL], ['guardian_addr', '보호자 주소', 'text', ALL],
    ['ceo', '시설장 성명', 'text', ALL], ['facility_phone', '기관 연락처', 'text', ALL], ['facility_addr', '기관 주소', 'text', ALL]
  ];
  async function ensure(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && !st.loading) return;
    if (st.loading && st.company === companyId) return st.loading;
    st.company = companyId; const cid = companyId;
    st.loading = (async () => {
      const x = await sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', [TK, TF]).order('record_date', { ascending: false }).limit(5000);
      if (cid !== companyId) return;
      st.ok = !x.error; st.err = x.error?.message || ''; st.rows = (x.data || []).filter(v => v.template_key === TK); st.fee = (x.data || []).find(v => v.template_key === TF) || null;
    })();
    await st.loading; st.loading = null;
  }
  const contractOf = (rid, type) => st.rows.find(v => v.recipient_id === rid && v.data?.type === type);
  const lastInfo = () => { const c = st.rows[0]?.data || {}; return { ceo: c.ceo || '', facility_phone: c.facility_phone || '', facility_addr: c.facility_addr || '' }; };
  const feesOf = type => st.fee?.data?.[type]?.rows || L.blankFees(type);
  const feeYearOf = type => st.fee?.data?.[type]?.year || today().slice(0, 4);

  function input(k, label, kind, v) {
    if (kind === 'days') return `<label style="grid-column:1/-1">${label} <span>${L.DAYS.map(d => `<label style="display:inline-flex;gap:3px;margin-right:10px"><input type="checkbox" data-day="${k}" value="${d}"${(v || []).includes(d) ? ' checked' : ''} style="width:auto;margin:0"> ${d}</label>`).join('')}</span></label>`;
    if (kind === 'copay') return `<label>${label}<select data-c="${k}"><option value="">-</option>${L.COPAY_TYPES.map(t => `<option${t === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    if (kind === 'cycle') return `<label>${label}<select data-c="${k}">${['매주', '격주', '매월'].map(t => `<option${t === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>`;
    return `<label>${label}<input data-c="${k}" type="${kind}" value="${esc(v ?? '')}"${kind === 'number' ? ' min="0"' : ''}></label>`;
  }
  function render(host, r, types, opts = {}) {
    const box = typeof host === 'string' ? document.querySelector(host) : host;
    if (!box || !r) return;
    if (st.company !== companyId || (!st.rows && !st.loading)) { box.innerHTML = '<div class="card muted">불러오는 중…</div>'; ensure(true).then(() => render(box, r, types, opts)); return; }
    if (!st.ok) { box.innerHTML = `<div class="card"><div class="notice">${/does not exist|schema cache|PGRST205|42P01/.test(st.err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + st.err)}</div></div>`; return; }
    const pick = box.dataset.type && types.includes(box.dataset.type) ? box.dataset.type : (types.find(t => (r.primary_service || '').includes(t)) || types.find(t => contractOf(r.id, t)) || types[0]);
    box.dataset.type = pick; box.dataset.rid = r.id;
    const saved = contractOf(r.id, pick), c = { ...L.defaults(pick, r, today()), ...lastInfo(), ...(saved?.data || {}), type: pick };
    const tpl = L.FEE_TEMPLATES[pick], fees = feesOf(pick);
    const q = s => box.querySelector(s), qa = s => [...box.querySelectorAll(s)];
    box.innerHTML = `<div class="card" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">이용계약서 (표준약관 제10068호)</div><div class="muted" data-f="sub"></div></div>
<div class="toolbar">${types.length > 1 ? `<label class="muted">급여 종류 <select data-f="type">${types.map(t => `<option${t === pick ? ' selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<button class="btn primary" type="button" data-f="save">저장</button><button class="btn secondary" type="button" data-f="print">계약서 출력</button></div></div>
<div class="form" style="margin-top:8px">${F.filter(f => f[3].includes(pick)).map(([k, label, kind]) => input(k, label, kind, c[k])).join('')}</div>
<details style="margin-top:10px"><summary style="cursor:pointer"><b>별표 1 금액</b> <span class="muted">(${esc(tpl.unit)} 급여비용 — 기관 공통, 그 해 「장기요양급여비용 등에 관한 고시」를 보고 넣어 주세요)</span></summary>
<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>구분</th>${tpl.cols.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${fees.map((rw, i) => `<tr><td>${esc(rw[0])}</td>${rw.slice(1).map((v, j) => `<td><input type="number" min="0" data-fee="${i}:${j + 1}" value="${esc(v)}" style="width:100%;min-width:80px"></td>`).join('')}</tr>`).join('')}</tbody></table></div>
<label class="muted">기준 연도 <input data-f="feeyear" value="${esc(feeYearOf(pick))}" maxlength="4" style="width:70px"></label> <button class="btn secondary" type="button" data-f="feesave">금액 저장</button>${pick !== '시설급여' ? ' <span class="muted">재가급여 월 한도액은 2026년 고시 금액이 자동으로 들어갑니다.</span>' : ''}</details>
<span class="muted" data-f="msg"></span></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">별지 서식</div><div class="muted">표준약관에 딸린 서식입니다. 제3호(이용료 세부내역서)·제4호(납부확인서)는 본인부담금 화면의 명세서·납부확인서를 쓰세요.</div>
<div style="margin-top:8px"><b>제1호 장기요양급여 이용(제공) 계획서</b></div>
<div class="form" style="margin-top:4px"><label>월<input type="month" data-f="pmonth" value="${nextMonth()}"></label><label>급여 종류<select data-f="psvc">${['방문요양', '방문목욕', '방문간호', '주야간보호', '단기보호'].map(t => `<option${(r.primary_service || pick).includes(t) ? ' selected' : ''}>${t}</option>`).join('')}</select></label><label style="grid-column:1/-1">이용하는 날(쉼표로) <input data-f="pdays" placeholder="예: 2, 4, 6"></label><label style="grid-column:1/-1">기타<input data-f="pnote" maxlength="120"></label></div>
<div class="toolbar" style="justify-content:flex-start;flex-wrap:wrap;margin-top:4px"><button class="btn secondary" type="button" data-f="pfill">일정에서 이용일 가져오기</button><button class="btn secondary" type="button" data-f="pprint">계획서 출력</button></div>
<div style="margin-top:10px"><b>제2호 장기요양급여 종결(신청·안내)서</b></div>
<div class="form" style="margin-top:4px"><label>구분<select data-f="ekind"><option>신청</option><option>안내</option></select></label><label>종결 사유<select data-f="ereason">${L.END_REASONS.map(x => `<option>${x}</option>`).join('')}</select></label><label>기타 사유<input data-f="eetc" maxlength="40"></label><label>종결일<input type="date" data-f="eon" value="${today()}"></label><label>이용기간<input data-f="euse" maxlength="40" placeholder="예: 2025-03-02 ~ 2026-12-31"></label></div>
<button class="btn secondary" type="button" data-f="eprint" style="margin-top:4px">종결서 출력</button>
<div style="margin-top:10px"><b>제5호 개인정보 제공 및 활용 동의서</b> <button class="btn secondary" type="button" data-f="vprint">동의서 출력</button></div><span class="muted" data-f="fmsg"></span></div>`;
    const msg = t => { q('[data-f="msg"]').textContent = t; }, fmsg = t => { q('[data-f="fmsg"]').textContent = t; };
    q('[data-f="sub"]').textContent = saved ? `저장된 ${pick} 계약 · 계약일 ${saved.data.contract_on}` : `${pick} 계약서가 아직 없습니다. 내용을 확인하고 [저장]한 뒤 출력하세요.`;
    if (q('[data-f="type"]')) q('[data-f="type"]').onchange = e => { box.dataset.type = e.target.value; render(box, r, types, opts); };
    const read = () => { const o = { ...c }; qa('[data-c]').forEach(el => { o[el.dataset.c] = el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim(); }); F.filter(f => f[2] === 'days').forEach(([k]) => { if (q(`[data-day="${k}"]`)) o[k] = qa(`[data-day="${k}"]:checked`).map(x => x.value); }); o.type = pick; return o; };
    const pop = html => { const w = window.open('', '_blank'); if (!w) return false; w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400); return true; };
    const co = () => companies.find(x => x.id === companyId) || {};
    q('[data-f="save"]').onclick = async () => {
      const o = read(), bad = L.validate(o); if (bad) return msg(bad);
      const cur = contractOf(r.id, pick), row = { record_date: o.contract_on, data: o };
      const x = cur ? await sb.from('resident_care_records').update(row).eq('id', cur.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: r.id, template_key: TK }).select('*');
      if (x.error || !x.data?.length) return msg(x.error ? '저장하지 못했습니다: ' + x.error.message : '저장 권한이 없습니다.');
      st.rows = [x.data[0], ...st.rows.filter(v => v.id !== x.data[0].id)]; render(box, r, types, opts); opts.onSaved?.();
      q('[data-f="msg"]').textContent = '저장했습니다.' + (opts.flowNote ? ' 업무 흐름의 계약서 항목이 자동으로 체크됩니다.' : '');
    };
    q('[data-f="print"]').onclick = () => { const o = read(), bad = L.validate(o); if (bad) return msg(bad); if (!pop(L.build({ contract: o, recipient: r, company: co(), fees: feesOf(pick), feeYear: feeYearOf(pick) }))) msg('팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.'); };
    q('[data-f="feesave"]').onclick = async () => {
      const rows = fees.map(rw => [...rw]); qa('[data-fee]').forEach(el => { const [i, j] = el.dataset.fee.split(':').map(Number); rows[i][j] = el.value === '' ? '' : Number(el.value); });
      const data = { ...(st.fee?.data || {}), [pick]: { year: q('[data-f="feeyear"]').value.trim() || today().slice(0, 4), rows } };
      const x = st.fee ? await sb.from('resident_care_records').update({ data }).eq('id', st.fee.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TF, record_date: '2026-01-01', data }).select('*');
      if (x.error || !x.data?.length) return msg(x.error ? '저장하지 못했습니다: ' + x.error.message : '저장 권한이 없습니다.');
      st.fee = x.data[0]; msg('별표 1 금액을 저장했습니다. 다른 수급자 계약서에도 같이 쓰입니다.');
    };
    q('[data-f="pfill"]').onclick = async () => {
      const m = q('[data-f="pmonth"]').value; if (!/^\d{4}-\d{2}$/.test(m)) return fmsg('월을 고르세요.');
      const [y, mo] = m.split('-').map(Number), end = `${m}-${pad(new Date(Date.UTC(y, mo, 0)).getUTCDate())}`, svc = q('[data-f="psvc"]').value;
      const x = await sb.from('care_schedules').select('service_date,service_type').eq('company_id', companyId).eq('recipient_id', r.id).gte('service_date', m + '-01').lte('service_date', end).limit(500);
      if (x.error) return fmsg('일정을 불러오지 못했습니다: ' + x.error.message);
      const ds = [...new Set((x.data || []).filter(s => !s.service_type || String(s.service_type).replace('·', '').includes(svc.replace('·', ''))).map(s => Number(s.service_date.slice(8))))].sort((a, b) => a - b);
      q('[data-f="pdays"]').value = ds.join(', '); fmsg(ds.length ? `${m} 일정에서 ${ds.length}일을 가져왔습니다.` : `${m}에 ${svc} 일정이 없습니다. 직접 적어 주세요.`);
    };
    q('[data-f="pprint"]').onclick = () => {
      const m = q('[data-f="pmonth"]').value; if (!/^\d{4}-\d{2}$/.test(m)) return fmsg('월을 고르세요.');
      const days = q('[data-f="pdays"]').value.split(/[,\s]+/).map(Number).filter(n => n >= 1 && n <= 31);
      if (!pop(L.buildPlanForm({ recipient: r, month: m, service: q('[data-f="psvc"]').value, days, note: q('[data-f="pnote"]').value.trim(), company: co(), on: today(), address: c.recipient_addr }))) fmsg('팝업이 막혀 있습니다.');
    };
    q('[data-f="eprint"]').onclick = () => {
      const svc = pick === '시설급여' ? '' : (r.primary_service || pick);
      if (!pop(L.buildEndForm({ recipient: r, kind: q('[data-f="ekind"]').value, service: svc, reason: q('[data-f="ereason"]').value, reasonEtc: q('[data-f="eetc"]').value.trim(), endOn: q('[data-f="eon"]').value, period: `${c.period_start || ''} ~ ${c.period_end || ''}`, usePeriod: q('[data-f="euse"]').value.trim(), on: today(), company: co(), address: c.recipient_addr }))) fmsg('팝업이 막혀 있습니다.');
    };
    q('[data-f="vprint"]').onclick = () => { if (!pop(L.buildPrivacyForm({ recipient: r, on: today(), address: c.recipient_addr }))) fmsg('팝업이 막혀 있습니다.'); };
  }
  // 업무 흐름 자동 체크용: 그 수급자의 표준약관 계약 중 가장 최근 계약일
  const contractOn = rid => st.rows.filter(v => v.recipient_id === rid).map(v => v.data?.contract_on).filter(Boolean).sort().pop() || null;
  window.DHLtcCard = { render, ensure, contractOn };
})();
