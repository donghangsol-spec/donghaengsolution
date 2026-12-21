// 급여제공직원 변경 상담일지 화면 (재가)
(function () {
  'use strict';
  const S = window.DHStaffChange, TK = 'hc_staff_change';
  const SERVICES = ['방문요양', '인지활동형 방문요양', '방문목욕', '방문간호', '주야간보호', '단기보호', '기타'];
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const LV = { red: 'bad', amber: 'warn', brown: 'warn', ok: 'ok' };
  const st = { seq: 0, company: null, ready: null, recs: [], rows: [], scheds: [], edit: null, rid: null, onlyOpen: false };

  $('#sfcRoot').innerHTML = `<style>#staffchg textarea{display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">급여제공직원 변경 상담 (재가)</div><div class="muted">요양보호사·간호(조무)사가 바뀌면 ① 업무 인계(건강상태, 가정·생활환경, 특이사항) ② 급여 시작 전까지 관리자가 동행해 새 직원 소개 ③ 새 직원 급여 시작일부터 <b>토·공휴일 포함 14일 안</b>에 수급자(보호자)와 방문·유선 상담하고 바뀐 직원의 급여에 대한 의견을 상담일지에 적습니다. 방문목욕처럼 2명 중 1명만 바뀌어도 소개해야 합니다.</div></div>
<div class="toolbar"><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="sfcOpen" type="checkbox" style="width:auto;margin:0"> 할 일 남은 것만</label><button id="sfcNew" class="btn primary" type="button">직원 변경 등록</button></div></div>
<div id="sfcSum" class="muted" style="margin-top:6px"></div><div class="notice sfcNotice" hidden style="margin-top:8px"></div></div>
<div class="card" id="sfcDetCard" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">일정에서 찾은 직원 변경 <span class="muted" style="font-size:13px">(최근 30일 동안 새로 2회 이상 맡은 직원 — 하루 대체 근무는 뺐습니다)</span></div><div id="sfcDet" style="margin-top:6px"></div></div>
<div class="card" id="sfcForm" hidden style="margin-top:13px"><div class="sectionTitle" id="sfcTitle" style="font-size:16px"></div>
<div class="form" style="margin-top:8px"><label>수급자<select id="sfcRec"></select></label><label>급여 종류<select id="sfcSvc"></select></label><label>이전 직원<select id="sfcOld"></select></label><label>새 직원<select id="sfcNewEmp"></select></label><label>새 직원 급여 시작일<input id="sfcStart" type="date"></label><label>상담 기한<input id="sfcDue" readonly></label></div>
<label style="display:block;margin-top:8px"><b>① 업무 인계</b> <span class="muted">건강상태, 가정·생활환경, 특이사항</span><textarea id="sfcHand" rows="3" maxlength="1000"></textarea></label>
<div class="form" style="margin-top:6px"><label>인계일<input id="sfcHandOn" type="date"></label><label>② 새 직원 소개일(동행)<input id="sfcIntro" type="date"></label><label>동행한 관리자<select id="sfcIntroBy"></select></label></div>
<div style="margin-top:10px"><b>③ 상담 (14일 안)</b></div>
<div class="form" style="margin-top:6px"><label>상담일<input id="sfcCon" type="date"></label><label>방법<select id="sfcMethod"></select></label><label>상담 대상<select id="sfcTarget"></select></label><label>관계(보호자일 때)<input id="sfcRel" maxlength="20"></label><label>상담자<select id="sfcBy"></select></label></div>
<label style="display:block;margin-top:6px">바뀐 직원이 제공한 급여에 대한 수급자(보호자) 의견<textarea id="sfcOpin" rows="3" maxlength="1000"></textarea></label>
<label style="display:block;margin-top:6px">조치 사항<textarea id="sfcAct" rows="2" maxlength="600"></textarea></label>
<label style="display:flex;gap:6px;align-items:center;margin-top:6px"><input id="sfcExc" type="checkbox" style="width:auto;margin:0"> 재교체 예외: 앞선 직원 변경 뒤 14일이 안 돼 원래 직원으로 돌아온 경우(예: A→B 14일 미만→A)</label>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start;flex-wrap:wrap"><button id="sfcSave" class="btn primary" type="button">저장</button><button id="sfcPrint" class="btn secondary" type="button">상담일지 출력</button><button id="sfcDel" class="btn secondary" type="button" style="color:var(--bad)">삭제</button><button id="sfcClose" class="btn secondary" type="button">닫기</button><span id="sfcMsg" class="muted"></span></div><div id="sfcWarns" class="muted" style="margin-top:6px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>새 직원 시작일</th><th>수급자</th><th>급여</th><th>이전 → 새 직원</th><th>인계·소개</th><th>상담</th><th></th></tr></thead><tbody id="sfcRows"></tbody></table></div></div>`;
  $('#sfcSvc').innerHTML = opts(SERVICES, ''); $('#sfcMethod').innerHTML = opts(S.METHODS, ''); $('#sfcTarget').innerHTML = opts(S.TARGETS, '');

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, t = today();
    if (st.company !== cid) st.edit = null;
    st.company = cid;
    const [r, x, s] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).eq('template_key', TK).order('record_date', { ascending: false }).limit(5000),
      sb.from('care_schedules').select('recipient_id,service_type,service_date,caregiver_id').eq('company_id', cid).gte('service_date', S.addDays(t, -75)).lte('service_date', S.addDays(t, 14)).limit(50000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || x.error, n = document.querySelector('.sfcNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(v => v.care_setting !== '시설'); st.rows = x.data || []; st.scheds = s.error ? [] : (s.data || []); st.ready = true;
    render();
  }
  window.renderStaffChange = () => load(st.company !== companyId);
  const recName = id => st.recs.find(r => r.id === id)?.name || '';

  function render() {
    $('#sfcOpen').checked = st.onlyOpen;
    if (!st.ready) { $('#sfcRows').innerHTML = ''; $('#sfcDet').innerHTML = ''; $('#sfcSum').textContent = ''; $('#sfcForm').hidden = true; return; }
    const t = today(), list = st.rows.map(c => ({ c, s: S.status(c, st.rows, t) })).filter(x => !st.onlyOpen || x.s.level !== 'ok');
    const red = st.rows.filter(c => S.status(c, st.rows, t).level === 'red').length, open = st.rows.filter(c => S.status(c, st.rows, t).level !== 'ok').length;
    const det = S.detect(st.scheds, st.rows, t).filter(d => recName(d.recipient_id));
    $('#sfcSum').innerHTML = `등록한 직원 변경 ${st.rows.length}건 · 할 일 남음 ${open}건${red ? ` · <b style="color:var(--bad)">기한 지남 ${red}건</b>` : ''}${det.length ? ` · <b style="color:var(--warn)">일정에서 찾은 변경 ${det.length}건 확인</b>` : ''}`;
    $('#sfcDet').innerHTML = det.length ? '<div class="tablewrap"><table><thead><tr><th>수급자</th><th>급여</th><th>이전 → 새 직원</th><th>새 직원 첫 일정</th><th></th></tr></thead><tbody>' + det.map((d, i) => `<tr><td><b>${esc(recName(d.recipient_id))}</b></td><td>${esc(d.service)}</td><td>${esc(empName(d.old_id))} → <b>${esc(empName(d.new_id))}</b></td><td>${esc(d.start)}</td><td><button type="button" class="btn primary" data-det="${i}">등록</button></td></tr>`).join('') + '</tbody></table></div>' : '<span class="muted">없습니다.</span>';
    $('#sfcDet').querySelectorAll('[data-det]').forEach(b => b.onclick = () => { const d = det[Number(b.dataset.det)]; openForm(null, { recipient_id: d.recipient_id, service: d.service, old_id: d.old_id, new_id: d.new_id, start: d.start }); });
    $('#sfcRows').innerHTML = list.length ? list.map(({ c, s }) => { const d = c.data || {}; return `<tr><td>${esc(c.record_date)}</td><td><b>${esc(recName(c.recipient_id))}</b></td><td>${esc(d.service || '')}</td><td>${esc(empName(d.old_id)) || '-'} → <b>${esc(empName(d.new_id))}</b></td><td>${d.handover ? '인계' : '<b style="color:var(--warn)">인계?</b>'} · ${d.intro_on ? (d.intro_on <= c.record_date ? '소개' : '<b style="color:var(--warn)">소개 늦음</b>') : '<b style="color:var(--warn)">소개?</b>'}</td><td><b style="color:var(--${LV[s.level]})">${esc(s.text)}</b></td><td><button type="button" class="btn ${s.level === 'ok' ? 'secondary' : 'primary'}" data-open="${c.id}">열기</button></td></tr>`; }).join('') : `<tr><td colspan="7" class="muted">${st.onlyOpen ? '할 일이 남은 변경이 없습니다.' : '등록한 직원 변경이 없습니다. 요양보호사가 바뀌면 [직원 변경 등록]을 누르세요.'}</td></tr>`;
    $('#sfcRows').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const c = st.rows.find(x => x.id === b.dataset.open); openForm(c, { ...c.data, recipient_id: c.recipient_id, start: c.record_date }); });
  }
  function openForm(rec, d) {
    st.edit = rec;
    $('#sfcTitle').textContent = rec ? `${recName(rec.recipient_id)} · 직원 변경 상담일지` : '직원 변경 등록';
    $('#sfcRec').innerHTML = '<option value="">-</option>' + st.recs.filter(r => r.status !== '종료' || r.id === d.recipient_id).map(r => `<option value="${r.id}"${r.id === d.recipient_id ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
    $('#sfcRec').disabled = !!rec;
    $('#sfcSvc').value = d.service || '방문요양'; $('#sfcOld').innerHTML = empOpts(d.old_id || ''); $('#sfcNewEmp').innerHTML = empOpts(d.new_id || '');
    $('#sfcStart').value = d.start || today(); $('#sfcHand').value = d.handover || ''; $('#sfcHandOn').value = d.handover_on || ''; $('#sfcIntro').value = d.intro_on || ''; $('#sfcIntroBy').innerHTML = empOpts(d.intro_by || '');
    $('#sfcCon').value = d.consult_on || ''; $('#sfcMethod').value = d.consult_method || ''; $('#sfcTarget').value = d.consult_target || ''; $('#sfcRel').value = d.consult_rel || ''; $('#sfcBy').innerHTML = empOpts(d.consult_by || '');
    $('#sfcOpin').value = d.opinion || ''; $('#sfcAct').value = d.action || ''; $('#sfcExc').checked = !!d.exception;
    $('#sfcDel').hidden = !rec; $('#sfcPrint').hidden = !rec; $('#sfcMsg').textContent = ''; $('#sfcWarns').innerHTML = ''; due();
    $('#sfcForm').hidden = false; $('#sfcForm').scrollIntoView({ block: 'start' });
  }
  const due = () => { $('#sfcDue').value = /^\d{4}-\d{2}-\d{2}$/.test($('#sfcStart').value) ? S.dueOf($('#sfcStart').value) + ' (14일째)' : ''; };
  $('#sfcStart').onchange = due;
  $('#sfcRec').onchange = () => { const r = st.recs.find(x => x.id === $('#sfcRec').value); if (r?.primary_caregiver_id && !$('#sfcOld').value) $('#sfcOld').value = r.primary_caregiver_id; };
  function collect() {
    return { start: $('#sfcStart').value, service: $('#sfcSvc').value, old_id: $('#sfcOld').value, new_id: $('#sfcNewEmp').value, handover: $('#sfcHand').value.trim(), handover_on: $('#sfcHandOn').value, intro_on: $('#sfcIntro').value, intro_by: $('#sfcIntroBy').value,
      consult_on: $('#sfcCon').value, consult_method: $('#sfcMethod').value, consult_target: $('#sfcTarget').value, consult_rel: $('#sfcRel').value.trim(), consult_by: $('#sfcBy').value, opinion: $('#sfcOpin').value.trim(), action: $('#sfcAct').value.trim(), exception: $('#sfcExc').checked };
  }
  $('#sfcNew').onclick = () => openForm(null, {});
  $('#sfcClose').onclick = () => { $('#sfcForm').hidden = true; st.edit = null; };
  $('#sfcOpen').onchange = () => { st.onlyOpen = $('#sfcOpen').checked; render(); };
  $('#sfcSave').onclick = async () => {
    const rid = st.edit?.recipient_id || $('#sfcRec').value;
    if (!rid) return ($('#sfcMsg').textContent = '수급자를 고르세요.');
    const d = collect(), chk = S.validate({ ...d, id: st.edit?.id }, st.rows, rid);
    if (chk.error) return ($('#sfcMsg').textContent = chk.error);
    const { start, ...data } = d, row = { record_date: start, writer_id: d.consult_by || null, data };
    const q = st.edit ? sb.from('resident_care_records').update(row).eq('id', st.edit.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: rid, template_key: TK }).select('*');
    const { data: out, error } = await q;
    if (error || !out?.length) return ($('#sfcMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.rows = [out[0], ...st.rows.filter(x => x.id !== out[0].id)].sort((a, b) => b.record_date.localeCompare(a.record_date));
    st.edit = out[0]; $('#sfcRec').disabled = true; $('#sfcDel').hidden = false; $('#sfcPrint').hidden = false; render();
    $('#sfcMsg').textContent = d.consult_on ? '저장했습니다.' : `저장했습니다. ${S.dueOf(start)}까지 수급자(보호자)와 상담하세요.`;
    $('#sfcWarns').innerHTML = chk.warns.length ? '<b style="color:var(--warn)">확인해 주세요</b><br>' + chk.warns.map(esc).join('<br>') : '';
  };
  $('#sfcDel').onclick = async () => {
    if (!st.edit || !confirm('이 직원 변경 기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', st.edit.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#sfcMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.rows = st.rows.filter(x => x.id !== st.edit.id); st.edit = null; $('#sfcForm').hidden = true; render();
  };
  $('#sfcPrint').onclick = () => {
    if (!st.edit) return;
    const w = window.open('', '_blank'); if (!w) return ($('#sfcMsg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    const rec = st.recs.find(r => r.id === st.edit.recipient_id) || {};
    w.document.open(); w.document.write(S.buildPrint(st.edit, { rec, empName, company: companies.find(c => c.id === companyId) || {} })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
