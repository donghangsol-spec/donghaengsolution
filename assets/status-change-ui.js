// 재가 상태변화기록지(요양보호사 주 1회) 화면
(function () {
  'use strict';
  const S = window.DHStatusChange, TK = 'hc_status_change';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
  const LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const inp = 'padding:6px;border:1px solid #cbd5e1;border-radius:7px';
  const st = { seq: 0, company: null, ready: null, recs: [], rows: [], plans: [], sched: {}, since: null, sel: null, edit: null, onlyWarn: false, month: today().slice(0, 7) };

  $('#stcRoot').innerHTML = `<style>#statuschg textarea{display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical}#statuschg .obs{display:grid;grid-template-columns:110px 120px 1fr;gap:6px;align-items:center;margin-top:4px}#statuschg .obs select,#statuschg .obs input{padding:6px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;width:100%}@media(max-width:680px){#statuschg .obs{grid-template-columns:1fr 1fr}#statuschg .obs input{grid-column:1/-1}}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">상태변화기록 (재가 · 요양보호사)</div><div class="muted">요양보호사가 수급자의 상태변화와 특이사항을 <b>주 1회 이상, 7일을 넘기지 않게</b> 쓰고 서명합니다. 급여제공계획서 내용을 바탕으로 <b>수급자 상태 → 제공한 서비스 → 반응·결과</b> 순서로 구체적으로 적습니다.</div></div>
<label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="stcWarn" type="checkbox" style="width:auto;margin:0"> 경고 있는 분만</label></div>
<div id="stcSum" class="muted" style="margin-top:6px"></div><div class="notice stcNotice" hidden style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>담당 요양보호사</th><th>최근 기록</th><th>확인할 일</th><th></th></tr></thead><tbody id="stcRows"></tbody></table></div></div>
<div id="stcPanel" hidden style="margin-top:13px"><div class="card"><div class="toolbar"><div class="sectionTitle" id="stcTitle" style="font-size:16px"></div><div class="toolbar"><label class="muted">월 <input id="stcMonth" type="month" style="${inp}"></label><button id="stcPrint" class="btn secondary" type="button">이 달 기록 출력</button><button id="stcNew" class="btn primary" type="button">새 기록</button></div></div>
<div id="stcPlan" class="muted" style="margin-top:6px"></div>
<div id="stcForm" style="margin-top:10px"><div class="form"><label>작성일<input id="stcDate" type="date"></label><label>요양보호사<select id="stcCg"></select></label></div>
<div style="margin-top:8px"><b>① 수급자 상태</b> <span class="muted">신체·인지·정서·식사·배설·피부 등을 관찰해 적습니다. 바뀐 영역은 무엇이 어떻게 바뀌었는지 구체적으로.</span><div id="stcObs"></div></div>
<label style="display:block;margin-top:8px"><b>② 상태에 따라 제공한 서비스</b><textarea id="stcSvc" rows="2" maxlength="800" placeholder="예: 당뇨로 하지 근력이 약해 낙상위험이 높음 → 하지근력 유지를 위한 운동 도움, 낙상예방 환경 정리"></textarea></label>
<label style="display:block;margin-top:8px"><b>③ 반응과 결과</b><textarea id="stcRes" rows="2" maxlength="800"></textarea></label>
<div style="margin-top:8px"><b>특이사항</b> <span id="stcNotes"></span><textarea id="stcNoteText" rows="2" maxlength="800" placeholder="예: 병원동행 — 진료 후 귀가, 이전 기록과 비교한 경과"></textarea></div>
<div style="margin-top:8px;display:grid;gap:4px"><label style="display:flex;gap:6px;align-items:center"><input id="stcReport" type="checkbox" style="width:auto;margin:0"> 관리자(사회복지사)에게 알림 — 방문 때 확인·조치 필요</label>
<label id="stcActBox" style="display:block">관리자 조치 내용<textarea id="stcAction" rows="2" maxlength="600"></textarea></label>
<label style="display:flex;gap:6px;align-items:center"><input id="stcSigned" type="checkbox" style="width:auto;margin:0"> 요양보호사 서명 받음</label></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start;flex-wrap:wrap"><button id="stcSave" class="btn primary" type="button">저장</button><button id="stcFromLast" class="btn secondary" type="button">지난 기록 불러오기</button><button id="stcDel" class="btn secondary" type="button" style="color:var(--bad)">삭제</button><button id="stcClose" class="btn secondary" type="button">닫기</button><span id="stcMsg" class="muted"></span></div><div id="stcWarns" class="muted" style="margin-top:6px"></div></div>
<div style="margin-top:14px"><b>지난 기록</b><div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>작성일</th><th>상태</th><th>서비스 → 결과</th><th>요양보호사</th><th></th></tr></thead><tbody id="stcHist"></tbody></table></div></div></div></div>`;
  $('#stcNotes').innerHTML = S.NOTES.map(n => `<label style="display:inline-flex;gap:4px;align-items:center;margin-right:10px"><input type="checkbox" data-note="${esc(n)}" style="width:auto;margin:0"> ${esc(n)}</label>`).join('');

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq;
    if (st.company !== cid) { st.sel = null; st.edit = null; }
    st.company = cid;
    const [r, x, p, s] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).eq('template_key', TK).order('record_date', { ascending: false }).limit(20000),
      sb.from('homecare_plans').select('recipient_id,written_on,items').eq('company_id', cid).order('written_on', { ascending: false }).limit(5000),
      sb.from('care_schedules').select('recipient_id,service_date').eq('company_id', cid).gte('service_date', S.addDays(today(), -45)).lte('service_date', today()).limit(50000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || x.error, n = document.querySelector('.stcNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(v => v.care_setting !== '시설' && v.status !== '종료');
    st.rows = x.data || []; st.plans = p.error ? [] : (p.data || []);
    st.sched = {}; (s.error ? [] : (s.data || [])).forEach(v => { (st.sched[v.recipient_id] = st.sched[v.recipient_id] || []).push(v.service_date); });
    st.since = st.rows.map(v => v.record_date).sort()[0] || null; st.ready = true;
    render();
  }
  window.renderStatusChange = () => load(st.company !== companyId);

  function render() {
    $('#stcWarn').checked = st.onlyWarn;
    if (!st.ready) { $('#stcRows').innerHTML = ''; $('#stcSum').textContent = ''; $('#stcPanel').hidden = true; return; }
    const t = today();
    const rows = st.recs.map(r => { const a = S.alerts(r.id, st.rows, st.sched[r.id] || [], t, st.since), tr = S.trend(r.id, st.rows); if (tr.length) a.unshift({ level: 'red', text: `${tr.join('·')} 2번 연속 나빠짐 — 관리자 확인` }); return { r, a, last: st.rows.find(v => v.recipient_id === r.id) }; }).filter(x => !st.onlyWarn || x.a.length);
    const late = rows.filter(x => x.a.some(a => a.level === 'red')).length;
    $('#stcSum').innerHTML = `수급자 ${st.recs.length}명${late ? ` · <b style="color:var(--bad)">확인 필요 ${late}명</b>` : ''}${st.since ? '' : ' · 처음 쓰시면 이번 주 기록부터 입력하세요(7일 점검은 첫 기록을 쓴 날부터 합니다).'}`;
    $('#stcRows').innerHTML = rows.length ? rows.map(({ r, a, last }) => `<tr><td><b>${esc(r.name)}</b><div class="muted">${esc(r.care_grade || '')}</div></td><td>${esc(empName(r.primary_caregiver_id))}</td><td>${last ? `${esc(last.record_date)}<div class="muted">${esc(empName(last.data?.caregiver_id))}</div>` : '-'}</td><td>${a.length ? a.map(x => `<b style="color:var(--${LV[x.level]})">${esc(x.text)}</b>`).join('<br>') : '<span class="muted">이상 없음</span>'}</td><td><button type="button" class="btn ${a.length ? 'primary' : 'secondary'}" data-rid="${r.id}">열기</button></td></tr>`).join('') : '<tr><td colspan="5" class="muted">해당하는 수급자가 없습니다.</td></tr>';
    $('#stcRows').querySelectorAll('[data-rid]').forEach(b => b.onclick = () => open(b.dataset.rid));
    if (st.sel) renderHist();
  }
  function obsRows(obs) {
    const by = Object.fromEntries((obs || []).map(o => [o.area, o]));
    $('#stcObs').innerHTML = S.AREAS.map(a => `<div class="obs"><b>${esc(a)}</b><select data-lv="${esc(a)}"><option value="">-</option>${S.LEVELS.map(l => `<option${by[a]?.level === l ? ' selected' : ''}>${l}</option>`).join('')}</select><input data-tx="${esc(a)}" maxlength="300" value="${esc(by[a]?.text || '')}" placeholder="관찰 내용"></div>`).join('');
  }
  function fill(d) {
    $('#stcDate').value = d.date || today(); $('#stcCg').innerHTML = empOpts(d.caregiver_id || '');
    obsRows(d.obs); $('#stcSvc').value = d.service || ''; $('#stcRes').value = d.result || ''; $('#stcNoteText').value = d.note_text || ''; $('#stcAction').value = d.action || '';
    $('#stcNotes').querySelectorAll('[data-note]').forEach(x => { x.checked = (d.notes || []).includes(x.dataset.note); });
    $('#stcReport').checked = !!d.report; $('#stcSigned').checked = !!d.signed; $('#stcActBox').hidden = !d.report;
    $('#stcDel').hidden = !st.edit; $('#stcMsg').textContent = ''; $('#stcWarns').innerHTML = '';
  }
  function collect() {
    return { date: $('#stcDate').value, caregiver_id: $('#stcCg').value,
      obs: S.AREAS.map(a => ({ area: a, level: $(`#stcObs [data-lv="${a}"]`).value, text: $(`#stcObs [data-tx="${a}"]`).value.trim() })).filter(o => o.level || o.text),
      service: $('#stcSvc').value.trim(), result: $('#stcRes').value.trim(), notes: [...$('#stcNotes').querySelectorAll('[data-note]:checked')].map(x => x.dataset.note), note_text: $('#stcNoteText').value.trim(),
      report: $('#stcReport').checked, action: $('#stcAction').value.trim(), signed: $('#stcSigned').checked };
  }
  function renderHist() {
    const mine = st.rows.filter(v => v.recipient_id === st.sel).slice(0, 12);
    $('#stcHist').innerHTML = mine.length ? mine.map(v => { const d = v.data || {}; return `<tr><td>${esc(v.record_date)}</td><td>${(d.obs || []).map(o => `${esc(o.area)}${o.level ? ' ' + esc(o.level) : ''}`).join(', ')}</td><td>${esc((d.service || '').slice(0, 40))} → ${esc((d.result || '').slice(0, 30))}</td><td>${esc(empName(d.caregiver_id))}</td><td><button type="button" class="btn secondary" data-open="${v.id}" style="padding:3px 8px">열기</button></td></tr>`; }).join('') : '<tr><td colspan="5" class="muted">기록이 없습니다.</td></tr>';
    $('#stcHist').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const v = st.rows.find(x => x.id === b.dataset.open); st.edit = v; fill({ ...v.data, date: v.record_date }); $('#stcForm').scrollIntoView({ block: 'start' }); });
  }
  function open(rid) {
    const r = st.recs.find(x => x.id === rid); st.sel = rid; st.edit = null;
    $('#stcTitle').textContent = `${r.name} · 상태변화기록`; $('#stcMonth').value = st.month;
    const plan = st.plans.find(p => p.recipient_id === rid), items = Array.isArray(plan?.items) ? plan.items : [];
    $('#stcPlan').innerHTML = plan ? `<b>급여제공계획서(${esc(plan.written_on)}) 내용:</b> ${esc([...new Set(items.map(i => [i.area, i.detail || i.need].filter(Boolean).join(' ')))].join(' / ').slice(0, 400))}` : '급여제공계획서가 아직 없습니다. 계획서 내용을 바탕으로 쓰면 좋습니다.';
    fill({ caregiver_id: r.primary_caregiver_id || '' });
    $('#stcPanel').hidden = false; renderHist(); $('#stcPanel').scrollIntoView({ block: 'start' });
  }
  $('#stcReport').onchange = () => { $('#stcActBox').hidden = !$('#stcReport').checked; };
  $('#stcNew').onclick = () => { st.edit = null; fill({ caregiver_id: st.recs.find(x => x.id === st.sel)?.primary_caregiver_id || '' }); };
  $('#stcFromLast').onclick = () => {
    const last = st.rows.find(v => v.recipient_id === st.sel && v.id !== st.edit?.id);
    if (!last) return ($('#stcMsg').textContent = '불러올 지난 기록이 없습니다.');
    obsRows(last.data?.obs); $('#stcSvc').value = last.data?.service || '';
    $('#stcMsg').textContent = `${last.record_date} 기록의 상태·서비스를 불러왔습니다. 이번 주 관찰한 대로 고쳐 쓰세요.`;
  };
  $('#stcClose').onclick = () => { st.sel = null; $('#stcPanel').hidden = true; };
  $('#stcWarn').onchange = () => { st.onlyWarn = $('#stcWarn').checked; render(); };
  $('#stcSave').onclick = async () => {
    const d = collect(), chk = S.validate(d);
    if (chk.error) return ($('#stcMsg').textContent = chk.error);
    const { date, ...data } = d, row = { record_date: date, writer_id: d.caregiver_id, data };
    const q = st.edit ? sb.from('resident_care_records').update(row).eq('id', st.edit.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: st.sel, template_key: TK }).select('*');
    $('#stcSave').disabled = true; const { data: out, error } = await q; $('#stcSave').disabled = false;
    if (error || !out?.length) return ($('#stcMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.rows = [out[0], ...st.rows.filter(x => x.id !== out[0].id)].sort((a, b) => b.record_date.localeCompare(a.record_date));
    if (!st.since || out[0].record_date < st.since) st.since = out[0].record_date;
    st.edit = out[0]; $('#stcDel').hidden = false; render();
    $('#stcMsg').textContent = '저장했습니다.'; $('#stcWarns').innerHTML = chk.warns.length ? '<b style="color:var(--warn)">확인해 주세요</b><br>' + chk.warns.map(esc).join('<br>') : '';
  };
  $('#stcDel').onclick = async () => {
    if (!st.edit || !confirm('이 상태변화기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', st.edit.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#stcMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.rows = st.rows.filter(x => x.id !== st.edit.id); st.edit = null; fill({}); render();
  };
  $('#stcPrint').onclick = () => {
    const m = $('#stcMonth').value || st.month, r = st.recs.find(x => x.id === st.sel), list = st.rows.filter(v => v.recipient_id === st.sel && v.record_date.startsWith(m));
    const w = window.open('', '_blank'); if (!w) return ($('#stcMsg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(S.buildPrint(list, { rec: r, empName, company: companies.find(c => c.id === companyId) || {}, period: m })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
