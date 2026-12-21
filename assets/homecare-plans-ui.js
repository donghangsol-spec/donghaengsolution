// 재가 급여제공계획서 화면 (방문요양·주야간보호 등)
(function () {
  'use strict';
  const H = window.DHHomecarePlans, DC = window.DHDaycareContract;
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const can = rs => rs.includes(role);
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const opts = (list, cur, blank = '-') => `<option value="">${blank}</option>` + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const fyKey = () => 'dh-fy-start-' + companyId;
  const fyStart = () => { try { return Number(localStorage.getItem(fyKey())) || 1; } catch { return 1; } };
  const st = { seq: 0, company: null, ready: null, recs: [], plans: [], flows: [], contracts: [], temps: [], flowOk: true, sel: null, plan: null, onlyWarn: false, q: '' };
  const COLOR = { red: 'bad', brown: 'warn', amber: 'warn' };

  $('#hpRoot').innerHTML = `<style>
#homeplans .hpGrid{display:grid;grid-template-columns:280px 1fr;gap:13px;align-items:start;margin-top:13px}#homeplans .hpGrid>*{min-width:0}
#homeplans .hpItems input,#homeplans .hpItems select,#homeplans .hpItems textarea{width:100%;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:13px}
#homeplans .hpItems td{vertical-align:top;padding:3px}#homeplans textarea{display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical}
#homeplans .chip.brown{background:#f5e6d3;color:#7c4a14}@media(max-width:980px){#homeplans .hpGrid{grid-template-columns:1fr}#hpList{max-height:280px;overflow:auto}}
</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">급여제공계획서 (재가)</div><div class="muted">방문요양·주야간보호 등 재가 수급자의 급여제공계획서를 쓰고, 동의·공단 통보를 기록합니다. 통보한 계획서는 고칠 수 없고 [재작성]으로 새로 씁니다.</div></div>
<div class="toolbar"><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="hpWarn" type="checkbox" style="width:auto;margin:0"> 경고 있는 분만</label><label class="muted">회계연도 시작 <select id="hpFy" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px"><option value="1">1월</option><option value="3">3월</option></select></label></div></div>
<div id="hpSum" class="muted" style="margin-top:6px"></div><div class="notice hpNotice" hidden style="margin-top:8px"></div></div>
<div class="hpGrid"><div class="card"><input id="hpQ" placeholder="이름 검색" style="width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:7px"><div id="hpList" class="scList"></div></div>
<div><div class="card" id="hpEmpty"><div class="muted">왼쪽에서 수급자를 고르세요. 빨간 표시는 꼭 처리할 일, 갈색은 검토할 일입니다.</div></div>
<div id="hpPanel" hidden><div class="card"><div class="toolbar"><div><div class="sectionTitle" id="hpTitle"></div><div id="hpAlerts" style="margin-top:4px"></div></div><button id="hpNew" class="btn primary" type="button">새 계획서</button></div>
<div class="toolbar" style="margin-top:8px;justify-content:flex-start;flex-wrap:wrap"><label class="muted">개인별장기요양이용계획서 최근 발급일 <input id="hpLti" type="date" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px"></label><button id="hpLtiSave" class="btn secondary" type="button">저장</button><span id="hpLtiMsg" class="muted"></span></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>작성일</th><th>급여종류</th><th>시작일</th><th>동의</th><th>공단 통보</th><th>재작성 사유</th><th></th></tr></thead><tbody id="hpHist"></tbody></table></div></div>
<div class="card" id="hpDcCard" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">주야간보호 이용계약서 (표준약관 제10068호)</div><div class="muted" id="hpDcSub"></div></div><div class="toolbar"><button id="hpDcSave" class="btn primary" type="button">저장</button><button id="hpDcPrint" class="btn secondary" type="button">계약서 출력</button></div></div><div id="hpDc" style="margin-top:8px"></div><span id="hpDcMsg" class="muted"></span></div>
<div class="card" id="hpTmpCard" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">일시적 변경 기록</div><div class="muted">계획서와 다르게 그날만 급여내용·시간·횟수를 바꿔 제공했으면 건마다 적습니다. 단순히 시간대만 바뀐 것(오전→오후)은 적지 않아도 됩니다. 변경이 오래 이어지거나 기능상태가 바뀌었으면 [재작성]으로 계획서를 다시 쓰고 공단에 통보하세요.</div></div></div>
<div class="form" style="margin-top:8px"><label>날짜<input id="hpTDate" type="date"></label><label>사유<select id="hpTReason"></select></label><label style="grid-column:1/-1">변경 내용<input id="hpTChange" maxlength="300" placeholder="예: 병원 동행으로 60분 → 120분"></label><label style="grid-column:1/-1">함께 적은 기록지<input id="hpTWhere" maxlength="100" placeholder="예: 급여제공기록지 특이사항"></label></div>
<div class="toolbar" style="margin-top:6px;justify-content:flex-start;flex-wrap:wrap"><label style="display:inline-flex;gap:5px;align-items:center"><input id="hpTExpl" type="checkbox" style="width:auto;margin:0"> 수급자(보호자)에게 미리 설명함</label><label style="display:inline-flex;gap:5px;align-items:center"><input id="hpTLast" type="checkbox" style="width:auto;margin:0"> 앞으로도 계속될 변경임</label><button id="hpTAdd" class="btn primary" type="button">기록 추가</button><span id="hpTMsg" class="muted"></span></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>날짜</th><th>사유</th><th>변경 내용</th><th>기록지</th><th>설명</th><th></th></tr></thead><tbody id="hpTList"></tbody></table></div></div>
<div id="hpLcHost"></div>
<div class="card" id="hpFlowCard" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">신규 계약 → 급여청구 업무 흐름</div><div class="muted" id="hpFlowSum"></div></div><button id="hpFlowSave" class="btn primary" type="button">체크 저장</button></div><div id="hpFlow" style="margin-top:8px"></div><span id="hpFlowMsg" class="muted"></span></div>
<div class="card" id="hpForm" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" id="hpFormTitle" style="font-size:16px"></div><span id="hpLock"></span></div>
<div class="form" style="margin-top:8px"><label>급여종류<select id="hpSvc"></select></label><label>작성일<input id="hpWritten" type="date"></label><label>급여제공 시작일<input id="hpStart" type="date"></label><label>적용기간 시작<input id="hpPs" type="date"></label><label>적용기간 끝<input id="hpPe" type="date"></label><label>반영한 이용계획서 발급일<input id="hpPlti" type="date"></label><label>작성자<select id="hpWriter"></select></label><label>총괄확인자<select id="hpConfirmer"></select></label></div>
<div style="margin-top:10px"><b>영역별 계획</b> <span class="muted">세부목표·필요내용은 개인별장기요양이용계획서와 같은 항목으로, 시간은 1회 평균 소요시간(분)</span>
<div class="tablewrap" style="margin-top:6px"><table class="hpItems"><thead><tr><th style="width:15%">영역</th><th>세부목표</th><th>필요내용</th><th>세부제공내용</th><th style="width:9%">주기</th><th style="width:7%">횟수</th><th style="width:8%">시간(분)</th><th style="width:5%"></th></tr></thead><tbody id="hpItems"></tbody></table></div>
<div class="toolbar" style="justify-content:flex-start;margin-top:6px"><button id="hpAdd" class="btn secondary" type="button">줄 추가</button><span id="hpTotal" class="muted"></span></div></div>
<div id="hpOpinion" class="form" style="margin-top:10px"></div>
<div class="form" style="margin-top:10px"><label>동의자<select id="hpCBy"></select></label><label>동의 방법<select id="hpCMethod"></select></label><label>동의일<input id="hpCOn" type="date"></label><label>동의 메모 (비대면은 유선안내 기록)<input id="hpCNote" maxlength="200" placeholder="비대면이면: 전문 발송일·방법, 유선 안내 기록"></label></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start;flex-wrap:wrap"><button id="hpSave" class="btn primary" type="button">저장</button><label class="muted" id="hpNotifyBox">통보일 <input id="hpNDate" type="date" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px"> <button id="hpNotify" class="btn secondary" type="button">공단 통보 처리</button></label>
<span id="hpRwBox"><select id="hpRwReason" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px"></select> <button id="hpRewrite" class="btn secondary" type="button">재작성</button></span><button id="hpPrint" class="btn secondary" type="button">출력</button><button id="hpDel" class="btn secondary" type="button" style="color:var(--bad)">삭제</button><button id="hpClose" class="btn secondary" type="button">닫기</button><span id="hpMsg" class="muted"></span></div></div></div></div></div>`;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq;
    if (st.company !== cid) { st.sel = null; st.plan = null; }
    st.company = cid;
    const ltcReady = window.DHLtcCard?.ensure(true);
    const [r, p, f] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('homecare_plans').select('*').eq('company_id', cid).order('written_on', { ascending: false }).limit(5000),
      sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', ['hc_contract_flow', 'hc_daycare_contract', 'hc_plan_tempchg', 'hc_needs_assess', 'hc_basic_assess', 'hc_case_meeting']).order('record_date', { ascending: false }).limit(5000)
    ]);
    st.flowOk = !f.error; st.flows = (f.data || []).filter(x => x.template_key === 'hc_contract_flow'); st.contracts = (f.data || []).filter(x => x.template_key === 'hc_daycare_contract'); st.temps = (f.data || []).filter(x => x.template_key === 'hc_plan_tempchg'); st.refs = (f.data || []).filter(x => ['hc_needs_assess', 'hc_basic_assess', 'hc_case_meeting'].includes(x.template_key));
    await ltcReady;
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || p.error, n = document.querySelector('.hpNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 관리자가 Supabase SQL Editor(프로젝트 rcyqwyrzpqbqhyurwhpy)에서 <b>재가_급여제공계획서_DB적용.sql</b>을 한 번 실행하면 쓸 수 있습니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(x => x.care_setting !== '시설' && x.status !== '종료'); st.plans = p.data || []; st.ready = true;
    render();
  }
  window.renderHomePlans = () => load(st.company !== companyId);
  document.querySelector('.nav[data-view="homeplans"]')?.addEventListener('click', () => load(true));
  $('#hpWarn').onchange = e => { st.onlyWarn = e.target.checked; renderList(); };
  $('#hpQ').oninput = e => { st.q = e.target.value.trim(); renderList(); };
  $('#hpFy').onchange = e => { try { localStorage.setItem(fyKey(), e.target.value); } catch { /* 저장 못 함 */ } render(); };

  const flowOf = rid => st.flows.find(x => x.recipient_id === rid);
  const contractOf = rid => st.contracts.find(x => x.recipient_id === rid);
  const notifiedOf = rid => st.plans.filter(p => p.recipient_id === rid && p.nhis_notified_on).map(p => p.nhis_notified_on).sort()[0] || null;
  const refsOf = rid => { const rs = st.refs || [], basic = {}; rs.filter(x => x.template_key === 'hc_basic_assess' && x.recipient_id === rid).forEach(x => { (basic[x.data?.kind] = basic[x.data?.kind] || []).push(x.record_date); });
    const uses = k => rs.some(x => x.template_key === k);
    return { needs: uses('hc_needs_assess') ? rs.filter(x => x.template_key === 'hc_needs_assess' && x.recipient_id === rid).map(x => x.record_date) : null, basic: uses('hc_basic_assess') ? basic : null,
      cases: rs.filter(x => x.template_key === 'hc_case_meeting').flatMap(x => (x.data?.targets || []).filter(t => t.rid === rid).map(t => ({ meeting: x.record_date, reflect_on: t.reflect_on, how: t.reflect_how }))) }; };
  const alertsOf = r => { const a = [...H.alerts(r, st.plans, today(), fyStart()), ...H.assessAlerts(H.latestOf(st.plans, r.id), refsOf(r.id))], f = flowOf(r.id); if (f) { const pr = H.flowProgress(f.data?.done, notifiedOf(r.id), contractOf(r.id)?.data?.contract_on || window.DHLtcCard?.contractOn(r.id)); if (pr.left.length) a.push({ level: 'amber', text: `계약 업무 ${pr.left.length}개 남음` }); } a.push(...H.tempAlerts(r, st.temps, st.plans, today())); return a; };
  const chip = a => `<span class="chip ${a.level === 'brown' ? 'brown' : COLOR[a.level]}" style="margin:2px 4px 2px 0">${esc(a.text)}</span>`;
  function render() { $('#hpFy').value = String(fyStart()); renderList(); renderPanel(); }
  function renderList() {
    if (st.ready !== true) { $('#hpList').innerHTML = `<div class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`; $('#hpSum').textContent = ''; return; }
    const all = st.recs.map(r => ({ r, a: alertsOf(r) }));
    $('#hpSum').textContent = `재가 수급자 ${all.length}명 · 꼭 처리 ${all.filter(x => x.a.some(a => a.level === 'red')).length}명 · 검토 ${all.filter(x => x.a.length && !x.a.some(a => a.level === 'red')).length}명`;
    const list = all.filter(x => (!st.onlyWarn || x.a.length) && (!st.q || x.r.name.includes(st.q)));
    $('#hpList').innerHTML = list.length ? list.map(({ r, a }) => `<button type="button" class="scItem${r.id === st.sel ? ' on' : ''}" data-id="${r.id}"><b>${esc(r.name)}</b> <span class="muted" style="display:inline">${esc(r.primary_service || '')} ${esc(r.care_grade || '')}</span><span class="muted">${a.length ? a.slice(0, 2).map(x => `<b style="color:var(--${x.level === 'red' ? 'bad' : 'warn'})">${esc(x.text)}</b>`).join(' · ') + (a.length > 2 ? ` 외 ${a.length - 2}` : '') : '이상 없음'}</span></button>`).join('') : '<div class="muted">해당하는 수급자가 없습니다. [수급자] 메뉴에서 재가 수급자를 등록해 주세요.</div>';
    $('#hpList').querySelectorAll('button[data-id]').forEach(b => b.onclick = () => { st.sel = b.dataset.id; st.plan = null; renderList(); renderPanel(); });
  }
  function renderPanel() {
    const r = st.ready === true && st.recs.find(x => x.id === st.sel);
    $('#hpEmpty').hidden = !!r; $('#hpPanel').hidden = !r;
    if (!r) return;
    $('#hpTitle').textContent = `${r.name} · ${r.care_grade || '등급 미입력'}`;
    $('#hpAlerts').innerHTML = alertsOf(r).map(chip).join('') || '<span class="chip ok">이상 없음</span>';
    $('#hpLti').value = r.lti_plan_issued_on || '';
    $('#hpLtiSave').disabled = !can(['owner', 'admin', 'reviewer']);
    const mine = st.plans.filter(p => p.recipient_id === r.id);
    $('#hpHist').innerHTML = mine.length ? mine.map(p => `<tr><td>${esc(p.written_on)}</td><td>${esc(p.service_type)}</td><td>${esc(p.start_on || '')}</td><td>${p.consent_on ? esc(p.consent_on) : '<span class="chip warn">없음</span>'}</td><td>${p.nhis_notified_on ? esc(p.nhis_notified_on) : '<span class="chip warn">미통보</span>'}</td><td>${esc(p.rewrite_reason || '')}</td><td><button class="btn secondary" type="button" data-id="${p.id}">열기</button></td></tr>`).join('') : '<tr><td colspan="7" class="muted">계획서가 없습니다. [새 계획서]를 눌러 작성하세요.</td></tr>';
    $('#hpHist').querySelectorAll('button[data-id]').forEach(b => b.onclick = () => openForm(st.plans.find(p => p.id === b.dataset.id)));
    if (!st.plan) $('#hpForm').hidden = true;
    renderFlow(r); renderContract(r); renderTemps(r);
  }
  function renderTemps(r) {
    $('#hpTmpCard').hidden = !st.flowOk; if (!st.flowOk) return;
    if (!$('#hpTReason').options.length) $('#hpTReason').innerHTML = opts(H.TEMP_REASONS, '');
    if (!$('#hpTDate').value) $('#hpTDate').value = today();
    const mine = st.temps.filter(t => t.recipient_id === r.id);
    $('#hpTList').innerHTML = mine.length ? mine.map(t => `<tr><td>${esc(t.record_date)}</td><td>${esc(t.data?.reason || '')}${t.data?.lasting ? ' <b style="color:var(--bad)">(지속)</b>' : ''}</td><td>${esc(t.data?.change || '')}</td><td>${esc(t.data?.where || '')}</td><td>${t.data?.explained ? '함' : '-'}</td><td><button type="button" class="btn secondary" data-tdel="${t.id}" style="padding:3px 8px">삭제</button></td></tr>`).join('') : '<tr><td colspan="6" class="muted">기록이 없습니다.</td></tr>';
    $('#hpTList').querySelectorAll('[data-tdel]').forEach(b => b.onclick = async () => {
      if (!confirm('이 기록을 삭제할까요?')) return;
      const { data, error } = await sb.from('resident_care_records').delete().eq('id', b.dataset.tdel).eq('company_id', companyId).select('id');
      if (error || !data?.length) return ($('#hpTMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
      st.temps = st.temps.filter(x => x.id !== b.dataset.tdel); renderList(); renderPanel();
    });
  }
  $('#hpTAdd').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), t = { date: $('#hpTDate').value, reason: $('#hpTReason').value, change: $('#hpTChange').value.trim(), where: $('#hpTWhere').value.trim(), explained: $('#hpTExpl').checked, lasting: $('#hpTLast').checked };
    const bad = H.validateTemp(t); if (bad) return ($('#hpTMsg').textContent = bad);
    const { date, ...data } = t;
    const { data: out, error } = await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: 'hc_plan_tempchg', record_date: date, data }).select('*');
    if (error || !out?.length) return ($('#hpTMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.temps = [out[0], ...st.temps].sort((a, b) => b.record_date.localeCompare(a.record_date));
    $('#hpTChange').value = ''; $('#hpTWhere').value = ''; $('#hpTExpl').checked = false; $('#hpTLast').checked = false;
    renderList(); renderPanel(); $('#hpTMsg').textContent = t.lasting ? '저장했습니다. 계속될 변경이므로 계획서를 [재작성]하고 동의·공단 통보를 하세요.' : '저장했습니다.';
  };
  function renderFlow(r) {
    if (!st.flowOk) { $('#hpFlow').innerHTML = '<div class="muted">요양원 5단계 DB(간호·재활·프로그램) 적용 후 사용할 수 있습니다.</div>'; $('#hpFlowSave').hidden = true; $('#hpFlowSum').textContent = ''; return; }
    const f = flowOf(r.id), auto = notifiedOf(r.id), cOn = contractOf(r.id)?.data?.contract_on || window.DHLtcCard?.contractOn(r.id), pr = H.flowProgress(f?.data?.done, auto, cOn);
    $('#hpFlowSum').textContent = `${pr.count}/${pr.total} 완료${f ? '' : ' · 신규 계약 수급자는 체크하며 진행하세요'}`;
    $('#hpFlow').innerHTML = H.FLOW.map(sg => `<div style="margin-top:6px"><b>${esc(sg.stage)}</b>${sg.items.map(([k, l]) => { const d = pr.done[k], isAuto = ((k === 'plan' && auto) || (k === 'contract' && cOn)) && !(f?.data?.done || {})[k]; return `<label style="display:flex;gap:8px;align-items:flex-start;padding:4px 0;border-bottom:1px dashed var(--line)"><input type="checkbox" data-k="${k}"${d ? ' checked' : ''}${isAuto ? ' disabled' : ''} style="width:auto;margin:3px 0 0"><span style="flex:1">${esc(l)}</span><span class="muted" style="white-space:nowrap">${d ? esc(d) + (isAuto ? (k === 'plan' ? ' (계획서 통보)' : ' (이용계약서)') : '') : ''}</span></label>`; }).join('')}</div>`).join('');
    $('#hpFlowSave').hidden = false; $('#hpFlowMsg').textContent = '';
  }
  const isDaycare = r => r.primary_service === '주야간보호' || st.plans.some(p => p.recipient_id === r.id && p.service_type === '주야간보호');
  function lastFacilityInfo() { const c = st.contracts[0]?.data || {}; return { ceo: c.ceo || '', facility_phone: c.facility_phone || '', facility_addr: c.facility_addr || '' }; }
  function renderContract(r) {
    const card = $('#hpDcCard');
    if (!st.flowOk || !DC) { card.hidden = true; return; }
    card.hidden = false;
    window.DHLtcCard?.render('#hpLcHost', r, ['방문요양', '방문목욕', '방문간호', '단기보호'], { flowNote: true, onSaved: () => { renderList(); renderFlow(r); } });
    if (!isDaycare(r)) { card.hidden = true; return; }
    $('#hpDcSave').hidden = $('#hpDcPrint').hidden = false;
    const saved = contractOf(r.id), c = { ...DC.defaults(r, null, today()), ...lastFacilityInfo(), ...(saved?.data || {}) };
    $('#hpDcSub').textContent = saved ? `저장된 계약 · 계약일 ${saved.data.contract_on}` : '아직 저장된 계약서가 없습니다. 내용을 확인하고 [저장]한 뒤 출력하세요.';
    const inp = (k, l, type = 'text', extra = '') => `<label>${l}<input data-c="${k}" type="${type}" value="${esc(c[k] ?? '')}"${extra}></label>`;
    $('#hpDc').innerHTML = `<div class="form">${inp('contract_on', '계약일', 'date')}${inp('period_start', '계약기간 시작', 'date')}${inp('period_end', '계약기간 끝', 'date')}<label>감경 구분<select data-c="copay_type">${opts(DC.COPAY_TYPES, c.copay_type)}</select></label>
<label style="grid-column:1/-1">이용요일 <span>${DC.DAYS.map(d => `<label style="display:inline-flex;gap:3px;margin-right:10px"><input type="checkbox" data-day="${d}"${(c.days || []).includes(d) ? ' checked' : ''} style="width:auto;margin:0"> ${d}</label>`).join('')}</span></label>
${inp('use_from', '이용 시작(송영 도착)', 'time')}${inp('use_to', '이용 끝(귀가)', 'time')}${inp('open_weekday', '기관 제공시간: 월~금')}${inp('open_sat', '기관 제공시간: 토')}${inp('open_holiday', '기관 제공시간: 공휴일')}
${inp('recipient_addr', '이용자 주소')}${inp('guardian_birth', '보호자 생년월일', 'date')}${inp('guardian_addr', '보호자 주소')}${inp('ceo', '시설장 성명')}${inp('facility_phone', '기관 연락처')}${inp('facility_addr', '기관 주소')}
${inp('settle_day', '정산일(매월)', 'number', ' min="1" max="28"')}${inp('statement_day', '세부내역서 제공일', 'number', ' min="1" max="28"')}${inp('pay_day', '납부일(매월)', 'number', ' min="1" max="31"')}<label>납부 방법<select data-c="pay_method">${opts(['계좌이체', 'CMS 자동이체', '카드', '현금'], c.pay_method)}</select></label>
${inp('meal_b', '식사재료비 아침(원)', 'number')}${inp('meal_l', '식사재료비 점심(원)', 'number')}${inp('meal_d', '식사재료비 저녁(원)', 'number')}${inp('snack_am', '간식비 오전(원)', 'number')}${inp('snack_pm', '간식비 오후(원)', 'number')}${inp('haircut', '이·미용비(월, 원)', 'number')}</div>
<div style="margin-top:8px">${[['agree1', '중요 사항(계약내용·기간·비용·배상·개인정보·이용방법) 충분히 설명'], ['agree2', '미이용일 비용(평일 월 5일, 급여비용 50%) 안내'], ['agree3', '이동서비스 안전수칙 제공']].map(([k, l]) => `<label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-c="${k}"${c[k] ? ' checked' : ''} style="width:auto;margin:0"> ${l}</label>`).join('')}</div>
<div class="muted" style="margin-top:6px">이용자 이름·등급·인정번호·연락처와 보호자 이름·관계·연락처는 [수급자] 정보에서 가져옵니다. 별표 1 급여비용은 2026.01.01 기준표입니다.</div>`;
    $('#hpDcMsg').textContent = '';
  }
  function readContract(r) {
    const c = { ...DC.defaults(r, null, today()) };
    $('#hpDc').querySelectorAll('[data-c]').forEach(el => { const k = el.dataset.c; c[k] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? '' : Number(el.value)) : el.value.trim(); });
    c.days = [...$('#hpDc').querySelectorAll('[data-day]:checked')].map(el => el.dataset.day);
    return c;
  }
  $('#hpDcSave').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), c = readContract(r), bad = DC.validate(c);
    if (bad) return ($('#hpDcMsg').textContent = bad);
    const saved = contractOf(r.id), row = { data: c, record_date: c.contract_on };
    const q = saved ? sb.from('resident_care_records').update(row).eq('id', saved.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: r.id, template_key: 'hc_daycare_contract' }).select('*');
    const { data, error } = await q;
    if (error || !data?.length) return ($('#hpDcMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.contracts = [data[0], ...st.contracts.filter(x => x.id !== data[0].id)];
    renderList(); renderPanel(); $('#hpDcMsg').textContent = '저장했습니다. 업무 흐름의 계약서 항목이 자동으로 체크됩니다.';
  };
  $('#hpDcPrint').onclick = () => {
    const r = st.recs.find(x => x.id === st.sel), c = readContract(r), bad = DC.validate(c);
    if (bad) return ($('#hpDcMsg').textContent = bad);
    const co = companies.find(x => x.id === companyId) || {}, w = window.open('', '_blank');
    if (!w) return ($('#hpDcMsg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(DC.build({ contract: c, recipient: r, company: co })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  $('#hpFlowSave').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), f = flowOf(r.id), prev = f?.data?.done || {}, done = {};
    $('#hpFlow').querySelectorAll('input[data-k]:not([disabled])').forEach(el => { if (el.checked) done[el.dataset.k] = prev[el.dataset.k] || today(); });
    const row = { data: { done }, record_date: f?.record_date || today() };
    const q = f ? sb.from('resident_care_records').update(row).eq('id', f.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: r.id, template_key: 'hc_contract_flow' }).select('*');
    const { data, error } = await q;
    if (error || !data?.length) return ($('#hpFlowMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.flows = st.flows.filter(x => x.id !== data[0].id).concat(data);
    renderList(); renderPanel(); $('#hpFlowMsg').textContent = '저장했습니다.';
  };

  function itemRow(i, svc, locked) {
    const areas = H.AREAS[svc] || H.AREAS['기타'], dis = locked ? ' disabled' : '';
    return `<tr><td><select data-k="area"${dis}>${opts([...new Set([...areas, ...(i.area ? [i.area] : [])])], i.area)}</select></td><td><textarea data-k="goal" rows="2" maxlength="300"${dis}>${esc(i.goal || '')}</textarea></td><td><textarea data-k="need" rows="2" maxlength="300"${dis}>${esc(i.need || '')}</textarea></td><td><textarea data-k="detail" rows="2" maxlength="500"${dis}>${esc(i.detail || '')}</textarea></td><td><select data-k="cycle"${dis}>${opts(H.CYCLES, i.cycle)}</select></td><td><input data-k="count" type="number" min="0" max="99" value="${esc(i.count ?? '')}"${dis}></td><td><input data-k="minutes" type="number" min="0" max="1440" value="${esc(i.minutes ?? '')}"${dis}></td><td>${locked ? '' : '<button type="button" class="btn secondary" data-del>✕</button>'}</td></tr>`;
  }
  function readItems() { return [...$('#hpItems').querySelectorAll('tr')].map(tr => { const o = {}; tr.querySelectorAll('[data-k]').forEach(el => { const v = el.value.trim(); o[el.dataset.k] = el.type === 'number' ? (v === '' ? '' : Number(v)) : v; }); return o; }).filter(i => i.area || i.goal || i.need || i.detail); }
  function showTotal() { const t = H.totals(readItems()); $('#hpTotal').textContent = `주기별 시간 합계: 일 ${t.일}분 · 주 ${t.주}분 · 월 ${t.월}분`; }
  function bindItems() { $('#hpItems').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { b.closest('tr').remove(); showTotal(); }); $('#hpItems').oninput = showTotal; $('#hpItems').onchange = showTotal; }

  function openForm(p) {
    const r = st.recs.find(x => x.id === st.sel);
    const svcDefault = ['방문요양', '주야간보호', '방문목욕', '방문간호', '단기보호'].includes(r.primary_service) ? r.primary_service : '방문요양';
    st.plan = p || { id: null, service_type: svcDefault, written_on: today(), items: [], opinion: {}, lti_plan_issued_on: r.lti_plan_issued_on || null };
    const q = st.plan, locked = !!q.nhis_notified_on;
    $('#hpForm').hidden = false;
    $('#hpFormTitle').textContent = q.id ? `${q.written_on} 계획서` : (q.replaces_id ? '재작성 계획서 (새로 저장)' : '새 계획서');
    $('#hpLock').innerHTML = locked ? `<span class="chip ok">공단 통보 완료 ${esc(q.nhis_notified_on)} · 수정 불가</span>` : '<span class="chip warn">작성 중</span>';
    $('#hpSvc').innerHTML = opts(H.SERVICES, q.service_type); $('#hpSvc').value = q.service_type;
    [['#hpWritten', 'written_on'], ['#hpStart', 'start_on'], ['#hpPs', 'period_start'], ['#hpPe', 'period_end'], ['#hpPlti', 'lti_plan_issued_on'], ['#hpCOn', 'consent_on'], ['#hpCNote', 'consent_note']].forEach(([id, k]) => { $(id).value = q[k] || ''; });
    $('#hpWriter').innerHTML = empOpts(q.writer_id); $('#hpConfirmer').innerHTML = empOpts(q.confirmer_id);
    $('#hpCBy').innerHTML = opts(['수급자', '보호자'], q.consent_by); $('#hpCMethod').innerHTML = opts(H.CONSENT, q.consent_method);
    const items = q.items && q.items.length ? q.items : [{}, {}, {}];
    $('#hpItems').innerHTML = items.map(i => itemRow(i, q.service_type, locked)).join(''); bindItems(); showTotal();
    $('#hpOpinion').innerHTML = H.OPINION.map(([k, l]) => `<label style="grid-column:1/-1">${esc(l)}<textarea data-o="${k}" rows="2" maxlength="1000"${locked ? ' disabled' : ''}${k === 'lti_diff' ? ' placeholder="이용계획서와 같으면 비워 두세요"' : ''}>${esc(q.opinion?.[k] || '')}</textarea></label>`).join('');
    $('#hpForm').querySelectorAll('.form input,.form select,#hpCNote').forEach(el => { el.disabled = locked; });
    $('#hpAdd').hidden = locked; $('#hpSave').hidden = locked; $('#hpNotifyBox').hidden = locked || !q.id; $('#hpNDate').value = today();
    $('#hpRwBox').hidden = !q.id || !locked; $('#hpRwReason').innerHTML = opts(H.REWRITE, '', '재작성 사유 선택');
    $('#hpDel').hidden = !q.id || locked || !can(['owner', 'admin']); $('#hpPrint').disabled = !q.id && !q.replaces_id;
    $('#hpMsg').textContent = '';
    $('#hpForm').scrollIntoView({ block: 'start' });
  }
  $('#hpNew').onclick = () => openForm(null);
  $('#hpClose').onclick = () => { st.plan = null; $('#hpForm').hidden = true; };
  $('#hpAdd').onclick = () => { $('#hpItems').insertAdjacentHTML('beforeend', itemRow({}, $('#hpSvc').value, false)); bindItems(); };
  $('#hpSvc').onchange = () => { const cur = readItems(); $('#hpItems').innerHTML = (cur.length ? cur : [{}, {}, {}]).map(i => itemRow(i, $('#hpSvc').value, false)).join(''); bindItems(); showTotal(); };

  function collect() {
    const v = id => $(id).value || null, op = {};
    $('#hpOpinion').querySelectorAll('[data-o]').forEach(el => { const t = el.value.trim(); if (t) op[el.dataset.o] = t; });
    return { service_type: $('#hpSvc').value, written_on: v('#hpWritten'), start_on: v('#hpStart'), period_start: v('#hpPs'), period_end: v('#hpPe'), lti_plan_issued_on: v('#hpPlti'),
      items: readItems(), opinion: op, consent_by: v('#hpCBy'), consent_method: v('#hpCMethod'), consent_on: v('#hpCOn'), consent_note: $('#hpCNote').value.trim() || null,
      writer_id: v('#hpWriter'), confirmer_id: v('#hpConfirmer'), rewrite_reason: st.plan.rewrite_reason || null, replaces_id: st.plan.replaces_id || null };
  }
  async function save(extra) {
    const row = { ...collect(), ...(extra || {}) }, bad = H.validate(row, !!row.nhis_notified_on);
    if (bad) { $('#hpMsg').textContent = bad; return null; }
    const q = st.plan.id ? sb.from('homecare_plans').update(row).eq('id', st.plan.id).eq('company_id', companyId).select('*') : sb.from('homecare_plans').insert({ ...row, company_id: companyId, recipient_id: st.sel }).select('*');
    const { data, error } = await q;
    if (error) { $('#hpMsg').textContent = '저장하지 못했습니다: ' + error.message; return null; }
    if (!data?.length) { $('#hpMsg').textContent = '저장 권한이 없습니다.'; return null; }
    st.plans = st.plans.filter(p => p.id !== data[0].id).concat(data).sort((a, b) => String(b.written_on).localeCompare(String(a.written_on)));
    return data[0];
  }
  $('#hpSave').onclick = async () => { const p = await save(); if (p) { renderList(); renderPanel(); openForm(p); $('#hpMsg').textContent = '저장했습니다.'; } };
  $('#hpNotify').onclick = async () => {
    const d = $('#hpNDate').value;
    if (!d) return ($('#hpMsg').textContent = '통보일을 넣어 주세요.');
    const bad = H.validate({ ...collect(), nhis_notified_on: d }, true);
    if (bad) return ($('#hpMsg').textContent = bad);
    if (!confirm(`${d}에 공단 통보한 것으로 기록할까요? 통보 후에는 이 계획서를 고칠 수 없고, 바꿀 일이 생기면 재작성해야 합니다.`)) return;
    const p = await save({ nhis_notified_on: d });
    if (p) { renderList(); renderPanel(); openForm(p); $('#hpMsg').textContent = '공단 통보를 기록했습니다.'; }
  };
  $('#hpRewrite').onclick = () => {
    const reason = $('#hpRwReason').value;
    if (!reason) return ($('#hpMsg').textContent = '재작성 사유를 골라 주세요.');
    st.plan = H.rewrite(st.plan, reason, today()); st.plan.id = null;
    openForm(st.plan);
    $('#hpMsg').textContent = '이전 계획서 내용을 불러왔습니다. 고친 뒤 [저장]하고, 동의를 받아 다시 공단에 통보해 주세요.';
  };
  $('#hpDel').onclick = async () => {
    if (!st.plan?.id || !confirm('작성 중인 이 계획서를 삭제할까요?')) return;
    const { data, error } = await sb.from('homecare_plans').delete().eq('id', st.plan.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#hpMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제 권한이 없습니다.');
    st.plans = st.plans.filter(p => p.id !== st.plan.id); st.plan = null; renderList(); renderPanel();
  };
  $('#hpLtiSave').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), v = $('#hpLti').value || null;
    const { data, error } = await sb.from('recipients').update({ lti_plan_issued_on: v }).eq('id', r.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#hpLtiMsg').textContent = error ? (missing(error) ? 'DB 적용 후 사용할 수 있습니다.' : '저장하지 못했습니다: ' + error.message) : '수급자 정보 수정은 검토자 이상만 할 수 있습니다.');
    r.lti_plan_issued_on = v; $('#hpLtiMsg').textContent = '저장했습니다.'; renderList(); renderPanel();
  };
  $('#hpPrint').onclick = () => {
    const r = st.recs.find(x => x.id === st.sel), co = companies.find(c => c.id === companyId) || {}, plan = st.plan.id && st.plan.nhis_notified_on ? st.plan : { ...st.plan, ...collect() };
    const w = window.open('', '_blank');
    if (!w) return ($('#hpMsg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(H.buildPrint({ plan, recipient: r, nameOf: empName, facilityName: co.name || '' })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
