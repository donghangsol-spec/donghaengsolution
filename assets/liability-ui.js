// 전문인 배상책임보험 가입·갱신 화면 (재가·시설 공통)
(function () {
  'use strict';
  const L = window.DHLiability, TK = 'liability_policy', TS = 'liability_setting';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const empName = id => employees.find(e => e.id === id)?.name || '(퇴사·삭제된 직원)';
  const LV = { red: 'bad', amber: 'warn', brown: 'warn', ok: 'ok' };
  const inp = 'padding:6px;border:1px solid #cbd5e1;border-radius:7px';
  const st = { seq: 0, company: null, ready: null, policies: [], setting: null, scheds: [], edit: null, draft: null };

  $('#lbRoot').innerHTML = `<style>#liability .stf{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:4px;max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px}#liability .stf label{display:flex;gap:6px;align-items:center}#liability .stf input{width:auto;margin:0}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">배상책임보험 (전문인)</div><div class="muted">급여를 제공하는 종사자(요양보호사·간호사 등)는 전문인 배상책임보험에 가입하고 1년마다 재가입(갱신)해야 합니다(노인장기요양보험법 제35조의5). 가입 여부는 보험증서의 유효기간(시간 포함)으로 날짜별로 판단합니다.</div></div><button id="lbNew" class="btn primary" type="button">새 증권 입력</button></div>
<div id="lbAlerts" style="margin-top:8px"></div><div class="notice lbNotice" hidden style="margin-top:8px"></div></div>
<div class="card" id="lbForm" hidden style="margin-top:13px"><div class="sectionTitle" id="lbFormTitle" style="font-size:16px"></div>
<div class="form" style="margin-top:8px"><label>보험회사<input id="lbIns" maxlength="40"></label><label>상품명<input id="lbProd" maxlength="60"></label><label>증권번호<input id="lbNo" maxlength="40"></label><label>보험료(원)<input id="lbPrem" type="number" min="0"></label>
<label>시작일<input id="lbStart" type="date"></label><label>시작 시각<input id="lbST" type="time"></label><label>끝나는 날<input id="lbEnd" type="date"></label><label>끝 시각<input id="lbET" type="time"></label>
<label>공단 가입내역 입력일<input id="lbNhis" type="date"></label><label style="grid-column:1/-1">메모<input id="lbMemo" maxlength="200" placeholder="예: 보장내용, 담당자 연락처"></label></div>
<label style="display:flex;gap:6px;align-items:center;margin-top:8px"><input id="lbPosted" type="checkbox" style="width:auto;margin:0"> 보험약관·증서를 보관하고 증서 사본을 기관 안에 게시함</label>
<div style="margin-top:10px"><b>가입한 직원</b> <span class="muted">증서에 적힌 사람만 고르세요.</span> <button id="lbAllField" class="btn secondary" type="button" style="padding:3px 8px">재직 중인 급여제공 직원 모두</button><div id="lbStaff" class="stf" style="margin-top:6px"></div></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start;flex-wrap:wrap"><button id="lbSave" class="btn primary" type="button">저장</button><button id="lbDel" class="btn secondary" type="button" style="color:var(--bad)">삭제</button><button id="lbClose" class="btn secondary" type="button">닫기</button><span id="lbMsg" class="muted"></span></div></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">증권 목록</div><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>보험회사</th><th>보험기간</th><th>가입 인원</th><th>게시</th><th>공단 입력</th><th></th></tr></thead><tbody id="lbPol"></tbody></table></div></div>
<div class="card" style="margin-top:13px"><div class="toolbar"><div><div class="sectionTitle" style="font-size:16px">직원별 가입 현황 (오늘 기준)</div><div class="muted">가족요양보호사(가족인 수급자에게만 급여 제공)는 가입 예외이니 표시해 두세요.</div></div><button id="lbFamSave" class="btn secondary" type="button">가족요양 표시 저장</button></div><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>직원</th><th>직종</th><th>입사일</th><th>보험</th><th>상태</th><th>가족요양</th></tr></thead><tbody id="lbRows"></tbody></table></div><span id="lbFamMsg" class="muted"></span></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">보험 없이 잡힌 일정 <span class="muted" style="font-size:13px">(지난 60일 ~ 앞으로 60일)</span></div><div id="lbGaps" style="margin-top:6px"></div></div>`;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, t = today();
    if (st.company !== cid) { st.edit = null; st.draft = null; }
    st.company = cid;
    const [p, s] = await Promise.all([
      sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', [TK, TS]).order('record_date', { ascending: false }).limit(2000),
      sb.from('care_schedules').select('caregiver_id,service_date,start_time').eq('company_id', cid).gte('service_date', L.addDays(t, -60)).lte('service_date', L.addDays(t, 60)).limit(20000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const n = document.querySelector('.lbNotice');
    if (p.error) { st.ready = false; n.hidden = false; n.innerHTML = missing(p.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + p.error.message); return render(); }
    n.hidden = true;
    st.policies = (p.data || []).filter(x => x.template_key === TK); st.setting = (p.data || []).find(x => x.template_key === TS) || null;
    st.scheds = s.error ? [] : (s.data || []); st.ready = true;
    render();
  }
  window.renderLiability = () => load(st.company !== companyId);
  const family = () => st.setting?.data?.family_ids || [];
  const chip = a => `<div><b style="color:var(--${LV[a.level]})">${esc(a.text)}</b></div>`;

  function render() {
    if (!st.ready) { ['#lbPol', '#lbRows'].forEach(id => { $(id).innerHTML = ''; }); $('#lbGaps').innerHTML = ''; $('#lbAlerts').innerHTML = ''; return; }
    const t = today(), rows = L.staffRows(employees, st.policies, t, family()), gaps = L.scheduleGaps(st.scheds, st.policies, family(), L.addDays(t, -60), L.addDays(t, 60));
    const al = [...L.policyAlerts(st.policies, t)], miss = rows.filter(r => r.level === 'red').length;
    if (miss) al.unshift({ level: 'red', text: `오늘 보험이 없는 급여제공 직원 ${miss}명` });
    if (gaps.length) al.unshift({ level: 'red', text: `보험 없는 날에 잡힌 일정: 직원 ${gaps.length}명` });
    if (!st.policies.length) al.unshift({ level: 'amber', text: '입력한 보험증권이 없습니다. [새 증권 입력]으로 지금 가입한 증권부터 넣어 주세요.' });
    $('#lbAlerts').innerHTML = al.map(chip).join('') || '<span class="chip ok">이상 없음</span>';
    const sorted = [...st.policies].sort((a, b) => b.data.start.localeCompare(a.data.start));
    $('#lbPol').innerHTML = sorted.length ? sorted.map(x => { const d = x.data, live = d.start <= t && t <= d.end; return `<tr><td><b>${esc(d.insurer)}</b>${d.product ? `<div class="muted">${esc(d.product)}</div>` : ''}${d.policy_no ? `<div class="muted">${esc(d.policy_no)}</div>` : ''}</td><td>${esc(d.start)} ${esc(d.start_time || '')} ~ ${esc(d.end)} ${esc(d.end_time || '')}${live ? ' <span class="chip ok">유효</span>' : d.end < t ? ' <span class="muted">끝남</span>' : ' <span class="muted">예정</span>'}</td><td>${(d.staff_ids || []).length}명</td><td>${d.posted ? '함' : '<b style="color:var(--warn)">안 함</b>'}</td><td>${d.nhis_on ? esc(d.nhis_on) : '<b style="color:var(--warn)">안 함</b>'}</td>
<td style="white-space:nowrap"><button type="button" class="btn secondary" data-open="${x.id}">열기</button> <button type="button" class="btn secondary" data-renew="${x.id}">갱신 입력</button></td></tr>`; }).join('') : '<tr><td colspan="6" class="muted">증권이 없습니다.</td></tr>';
    $('#lbPol').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const x = st.policies.find(p => p.id === b.dataset.open); openForm(x, x.data); });
    $('#lbPol').querySelectorAll('[data-renew]').forEach(b => b.onclick = () => openForm(null, L.renewFrom(st.policies.find(p => p.id === b.dataset.renew), employees), true));
    $('#lbRows').innerHTML = rows.length ? rows.map(r => `<tr><td><b>${esc(r.e.name)}</b></td><td>${esc(r.e.job_type || '')}</td><td>${esc(r.e.hire_date || '')}</td><td>${r.cur ? `${esc(r.cur.insurer)}<div class="muted">~ ${esc(r.cur.end)}</div>` : '-'}</td><td><b style="color:var(--${LV[r.level]})">${esc(r.text)}</b>${r.hireGap ? `<div class="muted">${esc(r.hireGap)}</div>` : ''}</td><td><input type="checkbox" data-fam="${r.e.id}"${family().includes(r.e.id) ? ' checked' : ''} style="width:auto;margin:0"></td></tr>`).join('') : '<tr><td colspan="6" class="muted">급여제공 직원이 없습니다. [직원] 메뉴에서 직종(요양보호사 등)을 입력해 주세요.</td></tr>';
    $('#lbGaps').innerHTML = gaps.length ? '<div class="tablewrap"><table><thead><tr><th>직원</th><th>보험 없는 근무일</th></tr></thead><tbody>' + gaps.map(g => `<tr><td><b>${esc(empName(g.id))}</b></td><td>${g.dates.slice(0, 8).map(esc).join(', ')}${g.dates.length > 8 ? ` 외 ${g.dates.length - 8}일` : ''}</td></tr>`).join('') + '</tbody></table></div><div class="muted" style="margin-top:4px">보험 시작 전이나 끝난 뒤의 근무는 배상 보장이 안 되고 평가·가산에서 문제가 됩니다. 보험을 먼저 가입하거나 일정을 바꾸세요.</div>' : '<span class="muted">없습니다.</span>';
  }

  function staffBoxes(sel) {
    const list = employees.filter(e => e.status !== '퇴사' || sel.includes(e.id));
    $('#lbStaff').innerHTML = list.map(e => `<label><input type="checkbox" value="${e.id}"${sel.includes(e.id) ? ' checked' : ''}> ${esc(e.name)} <span class="muted">${esc(e.job_type || '')}${e.status === '퇴사' ? ' · 퇴사' : ''}</span></label>`).join('') || '<span class="muted">직원이 없습니다.</span>';
  }
  function openForm(rec, d, renewing) {
    st.edit = rec;
    $('#lbFormTitle').textContent = rec ? `${d.insurer} 증권 (${d.start} ~ ${d.end})` : renewing ? '갱신(재가입) 증권 입력 — 새 증서 내용으로 확인하세요' : '새 보험증권';
    $('#lbIns').value = d.insurer || ''; $('#lbProd').value = d.product || ''; $('#lbNo').value = d.policy_no || ''; $('#lbPrem').value = d.premium || '';
    $('#lbStart').value = d.start || ''; $('#lbST').value = d.start_time || ''; $('#lbEnd').value = d.end || ''; $('#lbET').value = d.end_time || '';
    $('#lbNhis').value = d.nhis_on || ''; $('#lbMemo').value = d.memo || ''; $('#lbPosted').checked = !!d.posted;
    staffBoxes(d.staff_ids || []); $('#lbDel').hidden = !rec; $('#lbMsg').textContent = '';
    $('#lbForm').hidden = false; $('#lbForm').scrollIntoView({ block: 'start' });
  }
  function collect() {
    return { insurer: $('#lbIns').value.trim(), product: $('#lbProd').value.trim(), policy_no: $('#lbNo').value.trim(), premium: Number($('#lbPrem').value) || '', start: $('#lbStart').value, start_time: $('#lbST').value, end: $('#lbEnd').value, end_time: $('#lbET').value, nhis_on: $('#lbNhis').value, memo: $('#lbMemo').value.trim(), posted: $('#lbPosted').checked, staff_ids: [...$('#lbStaff').querySelectorAll('input:checked')].map(x => x.value) };
  }
  $('#lbNew').onclick = () => openForm(null, { start: today(), end: L.addYear(today()), staff_ids: employees.filter(e => e.status !== '퇴사' && L.isField(e)).map(e => e.id) });
  $('#lbAllField').onclick = () => { const ids = new Set(employees.filter(e => e.status !== '퇴사' && L.isField(e) && !family().includes(e.id)).map(e => e.id)); $('#lbStaff').querySelectorAll('input').forEach(x => { if (ids.has(x.value)) x.checked = true; }); };
  $('#lbClose').onclick = () => { $('#lbForm').hidden = true; st.edit = null; };
  $('#lbSave').onclick = async () => {
    const d = collect(), bad = L.validate(d);
    if (bad) return ($('#lbMsg').textContent = bad);
    const row = { record_date: d.start, data: d };
    const q = st.edit ? sb.from('resident_care_records').update(row).eq('id', st.edit.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, template_key: TK }).select('*');
    const { data, error } = await q;
    if (error || !data?.length) return ($('#lbMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.policies = [data[0], ...st.policies.filter(x => x.id !== data[0].id)]; st.edit = data[0];
    $('#lbDel').hidden = false; render(); $('#lbMsg').textContent = '저장했습니다.' + (d.nhis_on ? '' : ' 공단 사이트(가산·감액산정 종사자별 배상책임보험 가입내역)에도 입력하고 입력일을 적어 두세요.');
  };
  $('#lbDel').onclick = async () => {
    if (!st.edit || !confirm('이 보험증권 기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', st.edit.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#lbMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.policies = st.policies.filter(x => x.id !== st.edit.id); st.edit = null; $('#lbForm').hidden = true; render();
  };
  $('#lbFamSave').onclick = async () => {
    const ids = [...$('#lbRows').querySelectorAll('[data-fam]:checked')].map(x => x.dataset.fam), data = { family_ids: ids };
    const q = st.setting ? sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    const { data: out, error } = await q;
    if (error || !out?.length) return ($('#lbFamMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.setting = out[0]; render(); $('#lbFamMsg').textContent = '저장했습니다.';
  };
  load();
})();
