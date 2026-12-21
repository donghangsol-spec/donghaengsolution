// 급여제공기록지 수기 작성분·제공대장 화면 (재가)
(function () {
  'use strict';
  const R = window.DHRecordProvide, TM = 'hc_manual_record', TP = 'hc_record_provide', TS = 'hc_record_provide_setting';
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
  const LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const inp = 'padding:6px;border:1px solid #cbd5e1;border-radius:7px';
  const st = { seq: 0, company: null, ready: null, recs: [], manuals: [], provides: [], months: {}, setting: null, allMonths: {}, sel: null, onlyWarn: false, from: today().slice(0, 8) + '01', to: today() };

  $('#recProvRoot').innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">급여제공기록지 제공 (재가)</div><div class="muted">급여제공기록지는 수급자(보호자)에게 정기적으로 줘야 합니다. RFID(태그)로 기록한 것은 <b>월 1회 이상</b>, 수기로 작성한 날은 <b>작성일부터 7일 안(주 1회)</b>에 주고, 줄 때마다 제공대장에 일자·방법·수령자(수취인)를 적습니다. 누락하거나 시간을 틀리게 쓰면 환수 대상입니다.</div></div>
<div class="toolbar"><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="rpWarn" type="checkbox" style="width:auto;margin:0"> 경고 있는 분만</label><label class="muted">대장 기간 <input id="rpFrom" type="date" style="${inp}"> ~ <input id="rpTo" type="date" style="${inp}"></label><button id="rpLedger" class="btn secondary" type="button">제공대장 출력</button></div></div>
<div id="rpSum" class="muted" style="margin-top:6px"></div><div class="notice rpNotice" hidden style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>수기 작성 미제공</th><th>최근 제공</th><th>확인할 일</th><th></th></tr></thead><tbody id="rpRows"></tbody></table></div></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">RFID 전송분 한 달 치 한꺼번에 제공 기록</div><div class="muted" style="margin-top:4px">공단 시스템에서 RFID 전송내역(시작·종료 전송 시간)을 확인하고 급여제공기록지를 출력해 준 뒤, 그 달 서비스가 있었던 수급자 전체의 제공 기록을 한 번에 만듭니다. 전송 시간을 고쳐야 하는 날은 수기 급여제공기록지를 따로 기록하세요.</div>
<div class="form" style="margin-top:8px"><label>이용월<input id="rpBMonth" type="month"></label><label>제공일<input id="rpBDate" type="date"></label><label>방법<select id="rpBMethod"></select></label><label style="grid-column:1/-1">증빙(우편·문자 등일 때)<input id="rpBEvi" maxlength="200" placeholder="예: 문자 일괄발송 화면 캡처 보관"></label></div>
<div class="toolbar" style="margin-top:6px;justify-content:flex-start;flex-wrap:wrap"><button id="rpBGo" class="btn primary" type="button">대상 확인 후 만들기</button><span id="rpBMsg" class="muted"></span></div></div>
<div id="rpPanel" hidden style="margin-top:13px"><div class="card"><div class="sectionTitle" id="rvpTitle" style="font-size:16px"></div>
<div style="margin-top:10px"><b>① 수기로 작성한 날 기록</b> <span class="muted">RFID 미전송·미사용 등으로 요양보호사가 종이에 쓰고 서명해 낸 날</span>
<div class="form" style="margin-top:6px"><label>서비스 날짜<input id="rpMDate" type="date"></label><label>사유<select id="rpMReason"></select></label><label>작성 요양보호사<select id="rpMCg"></select></label><label>메모(시간·특이사항)<input id="rpMNote" maxlength="200"></label></div>
<button id="rpMAdd" class="btn secondary" type="button" style="margin-top:6px">수기 작성분 추가</button> <span id="rpMMsg" class="muted"></span>
<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>날짜</th><th>사유</th><th>요양보호사</th><th>제공</th><th></th></tr></thead><tbody id="rpMList"></tbody></table></div></div>
<div style="margin-top:14px"><b>② 기록지 제공 (제공대장)</b>
<div class="form" style="margin-top:6px"><label>제공일<input id="rpPDate" type="date"></label><label>기록지 기간 시작<input id="rpPFrom" type="date"></label><label>기록지 기간 끝<input id="rpPTo" type="date"></label><label>구분<select id="rpPKind"></select></label><label>방법<select id="rpPMethod"></select></label><label>수령자·수취인<input id="rpPRecv" maxlength="40" placeholder="예: 보호자(딸)"></label><label style="grid-column:1/-1">증빙자료 <span class="muted">(우편 영수증, 이메일·사진·문자 전송내역 등 — 보관 위치)</span><input id="rpPEvi" maxlength="200"></label></div>
<label style="display:flex;gap:6px;align-items:center;margin-top:6px"><input id="rpPSigned" type="checkbox" style="width:auto;margin:0"> 직접 전달하고 서명부에 서명 받음</label>
<button id="rpPAdd" class="btn primary" type="button" style="margin-top:6px">제공 기록 추가</button> <span id="rpPMsg" class="muted"></span>
<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>제공일</th><th>기록지 기간</th><th>방법</th><th>수령자</th><th>증빙·서명</th><th></th></tr></thead><tbody id="rpPList"></tbody></table></div></div>
<div class="muted" style="margin-top:10px">특이사항에 적을 것: 계획서와 다르게 바뀐 서비스 내용과 사유, 이용시간 변경 시 동의 내용·요청 사유, 2인 동시 급여제공 내용, 공휴일 제공 사유. 수기 기록지 원본은 기관이 보관하고 수급자에게는 사본을 줍니다.</div>
<label style="display:flex;gap:6px;align-items:center;margin-top:10px"><input id="rpApp" type="checkbox" style="width:auto;margin:0"> 스마트장기요양앱 통보대상자로 등록·설치함 (RFID 전송분 월 제공 생략, 수기 작성분은 그대로 제공)</label>
<button id="rpClose" class="btn secondary" type="button" style="margin-top:8px">닫기</button></div></div>`;
  $('#rpMReason').innerHTML = opts(R.REASONS, ''); $('#rpBMethod').innerHTML = opts(R.METHODS, ''); { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); $('#rpBMonth').value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; $('#rpBDate').value = today(); } $('#rpPMethod').innerHTML = opts(R.METHODS, ''); $('#rpPKind').innerHTML = opts(['수기 작성분', 'RFID 기록 월간', '수기·RFID 함께'], '');

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, from = R.addDays(today(), -100).slice(0, 7);
    if (st.company !== cid) st.sel = null;
    st.company = cid;
    const [r, x, s] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', [TM, TP, TS]).order('record_date', { ascending: false }).limit(20000),
      sb.from('care_schedules').select('recipient_id,service_date').eq('company_id', cid).gte('service_date', from + '-01').lte('service_date', today()).limit(50000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || x.error, n = document.querySelector('.rpNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(v => v.care_setting !== '시설' && v.status !== '종료');
    st.manuals = (x.data || []).filter(v => v.template_key === TM); st.provides = (x.data || []).filter(v => v.template_key === TP); st.setting = (x.data || []).find(v => v.template_key === TS) || null;
    st.allMonths = R.serviceMonths(s.error ? [] : (s.data || []), '0000-00');
    // 기록을 쓰기 시작한 달부터만 월간 제공을 점검(그 전 달은 기록이 없어서 경고하지 않음)
    const firstUse = [...st.provides, ...st.manuals].map(v => v.record_date).sort()[0];
    st.months = firstUse ? R.serviceMonths(s.error ? [] : (s.data || []), firstUse.slice(0, 7)) : {};
    st.ready = true; render();
  }
  window.renderRecordProvide = () => load(st.company !== companyId);

  const appIds = () => st.setting?.data?.app_ids || [];
  function render() {
    $('#rpWarn').checked = st.onlyWarn; $('#rpFrom').value = st.from; $('#rpTo').value = st.to;
    if (!st.ready) { $('#rpRows').innerHTML = ''; $('#rpSum').textContent = ''; $('#rpPanel').hidden = true; return; }
    const t = today();
    const rows = st.recs.map(r => ({ r, a: R.alerts(r, st.manuals, st.provides, st.months, t, appIds()), pend: st.manuals.filter(m => m.recipient_id === r.id && !R.manualStatus(m, st.provides, t).done).length, last: st.provides.find(p => p.recipient_id === r.id) })).filter(x => !st.onlyWarn || x.a.length);
    const warn = rows.filter(x => x.a.some(a => a.level === 'red')).length;
    $('#rpSum').innerHTML = `수급자 ${st.recs.length}명 · 수기 작성분 미제공 <b>${rows.reduce((s, x) => s + x.pend, 0)}건</b>${warn ? ` · <b style="color:var(--bad)">기한 지난 수급자 ${warn}명</b>` : ''}${st.provides.length || st.manuals.length ? '' : ' · 처음 쓰시면 이번 달 제공한 것부터 기록하세요(월간 점검은 기록을 시작한 달부터 합니다).'}`;
    $('#rpRows').innerHTML = rows.length ? rows.map(({ r, a, pend, last }) => `<tr><td><b>${esc(r.name)}</b><div class="muted">${esc(r.primary_service || '')}</div></td><td>${pend ? `<b style="color:var(--warn)">${pend}건</b>` : '-'}</td><td>${last ? `${esc(last.record_date)}<div class="muted">${esc(last.data?.method || '')}</div>` : '-'}</td><td>${a.length ? a.map(x => `<b style="color:var(--${LV[x.level]})">${esc(x.text)}</b>`).join('<br>') : '<span class="muted">이상 없음</span>'}</td><td><button type="button" class="btn ${a.length ? 'primary' : 'secondary'}" data-rid="${r.id}">열기</button></td></tr>`).join('') : '<tr><td colspan="5" class="muted">해당하는 수급자가 없습니다.</td></tr>';
    $('#rpRows').querySelectorAll('[data-rid]').forEach(b => b.onclick = () => open(b.dataset.rid));
    if (st.sel) renderPanel();
  }
  function renderPanel() {
    const r = st.recs.find(x => x.id === st.sel); if (!r) { $('#rpPanel').hidden = true; return; }
    const t = today(), ms = st.manuals.filter(m => m.recipient_id === r.id), ps = st.provides.filter(p => p.recipient_id === r.id);
    $('#rvpTitle').textContent = `${r.name} · 급여제공기록지 제공 관리`;
    $('#rpMList').innerHTML = ms.length ? ms.map(m => { const s = R.manualStatus(m, st.provides, t); return `<tr><td>${esc(m.record_date)}</td><td>${esc(m.data?.reason || '')}${m.data?.note ? `<div class="muted">${esc(m.data.note)}</div>` : ''}</td><td>${esc(empName(m.data?.caregiver_id))}</td><td>${s.done ? `${esc(s.on)}${s.late ? ' <b style="color:var(--warn)">(늦음)</b>' : ''}` : `<b style="color:var(--${s.left < 0 ? 'bad' : 'warn'})">기한 ${esc(s.due)}</b>`}</td><td><button type="button" class="btn secondary" data-del="${m.id}" style="padding:3px 8px">삭제</button></td></tr>`; }).join('') : '<tr><td colspan="5" class="muted">수기 작성분이 없습니다.</td></tr>';
    $('#rpPList').innerHTML = ps.length ? ps.map(p => { const d = p.data || {}; return `<tr><td>${esc(p.record_date)}</td><td>${esc(d.from)} ~ ${esc(d.to)}${d.kind ? `<div class="muted">${esc(d.kind)}</div>` : ''}</td><td>${esc(d.method)}</td><td>${esc(d.receiver)}</td><td>${R.isDirect(d.method) ? (d.signed ? '서명 받음' : '<b style="color:var(--warn)">서명 확인</b>') : esc(d.evidence || '')}</td><td><button type="button" class="btn secondary" data-del="${p.id}" style="padding:3px 8px">삭제</button></td></tr>`; }).join('') : '<tr><td colspan="6" class="muted">제공 기록이 없습니다.</td></tr>';
    $('#rpPanel').querySelectorAll('[data-del]').forEach(b => b.onclick = () => del(b.dataset.del));
  }
  function open(rid) {
    st.sel = rid; const r = st.recs.find(x => x.id === rid), t = today();
    const pend = st.manuals.filter(m => m.recipient_id === rid && !R.manualStatus(m, st.provides, t).done).map(m => m.record_date).sort();
    const pm = R.addDays(t.slice(0, 8) + '01', -1).slice(0, 7);
    $('#rpMDate').value = t; $('#rpMCg').innerHTML = empOpts(r.primary_caregiver_id || ''); $('#rpMReason').value = ''; $('#rpMNote').value = '';
    $('#rpPDate').value = t; $('#rpPFrom').value = pend[0] || pm + '-01'; $('#rpPTo').value = pend.length ? pend[pend.length - 1] : R.lastDay(pm);
    $('#rpPKind').value = pend.length ? '수기 작성분' : 'RFID 기록 월간'; $('#rpPMethod').value = ''; $('#rpPRecv').value = r.guardian_name ? `${r.guardian_name}${r.guardian_relation ? '(' + r.guardian_relation + ')' : ''}` : ''; $('#rpPEvi').value = ''; $('#rpPSigned').checked = false;
    $('#rpMMsg').textContent = ''; $('#rpPMsg').textContent = ''; $('#rpApp').checked = appIds().includes(rid);
    $('#rpPanel').hidden = false; renderPanel(); $('#rpPanel').scrollIntoView({ block: 'start' });
  }
  async function add(tk, date, data, msgEl) {
    const { data: out, error } = await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: st.sel, template_key: tk, record_date: date, writer_id: data.caregiver_id || null, data }).select('*');
    if (error || !out?.length) { $(msgEl).textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.'; return false; }
    (tk === TM ? st.manuals : st.provides).unshift(out[0]);
    (tk === TM ? st.manuals : st.provides).sort((a, b) => b.record_date.localeCompare(a.record_date));
    render(); $(msgEl).textContent = '저장했습니다.'; return true;
  }
  $('#rpMAdd').onclick = async () => {
    const m = { date: $('#rpMDate').value, reason: $('#rpMReason').value, caregiver_id: $('#rpMCg').value, note: $('#rpMNote').value.trim() }, bad = R.validateManual(m);
    if (bad) return ($('#rpMMsg').textContent = bad);
    const { date, ...data } = m;
    if (await add(TM, date, data, '#rpMMsg')) { $('#rpMMsg').textContent = `저장했습니다. ${R.monthlyOk(m.reason) ? '전산중단·시스템 오류는 그 달 안에' : `${R.addDays(date, 7)}까지`} 수급자에게 사본을 주세요.`; $('#rpMNote').value = ''; }
  };
  $('#rpPAdd').onclick = async () => {
    const p = { date: $('#rpPDate').value, from: $('#rpPFrom').value, to: $('#rpPTo').value, kind: $('#rpPKind').value, method: $('#rpPMethod').value, receiver: $('#rpPRecv').value.trim(), evidence: $('#rpPEvi').value.trim(), signed: $('#rpPSigned').checked }, bad = R.validateProvide(p);
    if (bad) return ($('#rpPMsg').textContent = bad);
    const { date, ...data } = p;
    if (await add(TP, date, data, '#rpPMsg') && R.isDirect(p.method) && !p.signed) $('#rpPMsg').textContent = '저장했습니다. 직접 전달했으면 서명부에 서명을 받아 두세요.';
  };
  async function del(id) {
    if (!confirm('이 기록을 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#rpPMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.manuals = st.manuals.filter(x => x.id !== id); st.provides = st.provides.filter(x => x.id !== id); render();
  }
  async function saveSetting(data) {
    const q = st.setting ? sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: '2026-01-01', data }).select('*');
    const { data: out, error } = await q;
    if (error || !out?.length) return error ? error.message : '저장 권한이 없습니다.';
    st.setting = out[0]; return null;
  }
  $('#rpApp').onchange = async () => {
    const ids = new Set(appIds()); if ($('#rpApp').checked) ids.add(st.sel); else ids.delete(st.sel);
    const err = await saveSetting({ ...(st.setting?.data || {}), app_ids: [...ids] });
    $('#rpPMsg').textContent = err ? '저장하지 못했습니다: ' + err : '저장했습니다.'; render();
  };
  $('#rpBGo').onclick = async () => {
    const m = $('#rpBMonth').value, method = $('#rpBMethod').value;
    if (!/^\d{4}-\d{2}$/.test(m)) return ($('#rpBMsg').textContent = '이용월을 고르세요.');
    const targets = R.bulkTargets(st.recs, st.provides, st.allMonths, m, appIds());
    if (!targets.length) return ($('#rpBMsg').textContent = `${m}에 새로 만들 대상이 없습니다(서비스가 없거나 이미 제공 기록이 있거나 앱 등록 수급자).`);
    const rows = targets.map(r => ({ date: $('#rpBDate').value, from: m + '-01', to: R.lastDay(m), kind: 'RFID 기록 월간', method, receiver: r.guardian_name ? `${r.guardian_name}${r.guardian_relation ? '(' + r.guardian_relation + ')' : ''}` : r.name, evidence: $('#rpBEvi').value.trim(), signed: false, rid: r.id }));
    const bad = R.validateProvide(rows[0]); if (bad) return ($('#rpBMsg').textContent = bad);
    if (!confirm(`${m} RFID 급여제공기록지 제공 기록을 ${targets.length}명(${targets.slice(0, 5).map(r => r.name).join(', ')}${targets.length > 5 ? ' 외' : ''}) 만들까요?`)) return;
    const { data, error } = await sb.from('resident_care_records').insert(rows.map(({ date, rid, ...d }) => ({ company_id: companyId, recipient_id: rid, template_key: TP, record_date: date, data: d }))).select('*');
    if (error) return ($('#rpBMsg').textContent = '만들지 못했습니다: ' + error.message);
    st.provides = [...(data || []), ...st.provides].sort((a, b) => b.record_date.localeCompare(a.record_date)); render();
    $('#rpBMsg').textContent = `${data.length}명 제공 기록을 만들었습니다.${R.isDirect(method) ? ' 직접 전달은 서명부에 서명을 받으세요.' : ''}`;
  };
  $('#rpClose').onclick = () => { st.sel = null; $('#rpPanel').hidden = true; };
  $('#rpWarn').onchange = () => { st.onlyWarn = $('#rpWarn').checked; render(); };
  $('#rpFrom').onchange = () => { st.from = $('#rpFrom').value; };
  $('#rpTo').onchange = () => { st.to = $('#rpTo').value; };
  $('#rpLedger').onclick = () => {
    const w = window.open('', '_blank'); if (!w) return ($('#rpSum').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(R.buildLedger(st.provides, Object.fromEntries(st.recs.map(r => [r.id, r])), st.from, st.to, companies.find(c => c.id === companyId) || {})); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
