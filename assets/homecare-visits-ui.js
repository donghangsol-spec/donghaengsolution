// 재가 업무수행일지(사회복지사·관리자 월 방문상담) 화면
(function () {
  'use strict';
  const V = window.DHHomecareVisits, TK = 'hc_visit_log';
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const isSw = e => /사회복지|관리|센터장|시설장|팀장|간호/.test(e.job_type || '');
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => (e.status !== '퇴사' && isSw(e)) || e.id === cur).concat(employees.filter(e => e.status !== '퇴사' && !isSw(e) && e.id !== cur)).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const LV = { red: 'bad', amber: 'warn', brown: 'warn' };
  const st = { seq: 0, company: null, ready: null, recs: [], visits: [], plans: [], month: today().slice(0, 7), sel: null, edit: null, onlyWarn: false };

  $('#hvRoot').innerHTML = `<style>#hcvisits textarea{display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical}#hcvisits .form label.w{grid-column:1/-1}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">업무수행일지 (재가 방문상담)</div><div class="muted">사회복지사·관리자가 매달 모든 수급자 가정을 급여제공 시간 중에 방문해 20분 이상 상담하고 기록합니다. 상담에서 나온 욕구는 30일 안에 급여제공계획에 반영하세요.</div></div>
<div class="toolbar"><label class="muted">월 <input id="hvMonth" type="month" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px"></label><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="hvWarn" type="checkbox" style="width:auto;margin:0"> 경고 있는 분만</label><button id="hvPrintAll" class="btn secondary" type="button">이 달 전체 출력</button></div></div>
<div id="hvSum" class="muted" style="margin-top:6px"></div><div class="notice hvNotice" hidden style="margin-top:8px"></div></div>
<div id="vpHost"></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>등급</th><th>이 달 방문상담</th><th>확인할 일</th><th></th></tr></thead><tbody id="hvRows"></tbody></table></div></div>
<div class="card" id="hvForm" hidden style="margin-top:13px"><div class="toolbar"><div class="sectionTitle" id="hvFormTitle" style="font-size:16px"></div><div class="toolbar"><button id="hvFromPlan" class="btn secondary" type="button">계획서에서 기초 내용 가져오기</button><button id="hvFromLast" class="btn secondary" type="button">지난 일지 불러오기</button></div></div>
<div class="form" style="margin-top:8px"><label>상담일<input id="hvDate" type="date"></label><label>시작<input id="hvStart" type="time"></label><label>끝<input id="hvEnd" type="time"></label><label>상담직원<select id="hvStaff"></select></label><label>상담대상자<select id="hvTarget"></select></label><label>관계(보호자일 때)<input id="hvRel" maxlength="20" placeholder="예: 딸"></label>
<label class="w">욕구사정 요약 <span class="muted">(욕구사정기록지를 바탕으로 요약)</span><textarea id="hvAssess" rows="2" maxlength="600"></textarea></label>
<label class="w">급여제공계획 요약 <span class="muted">(급여제공계획서를 바탕으로 요약)</span><textarea id="hvPlan" rows="2" maxlength="600"></textarea></label>
<label class="w">인지활동 프로그램 제공 계획 <span class="muted">(1~5등급 치매 수급자, 5등급은 필수 · 예: 인지자극 필요 – 기억력 향상 워크북)</span><textarea id="hvCog" rows="2" maxlength="600"></textarea></label>
<label class="w">수급자 상태<textarea id="hvState" rows="2" maxlength="600"></textarea></label>
<label class="w">상담 내용 (급여제공 확인)<textarea id="hvContent" rows="4" maxlength="2000"></textarea></label>
<label class="w">욕구·요구사항<textarea id="hvNeeds" rows="2" maxlength="600"></textarea></label>
<label class="w">시설장 보고·조치<textarea id="hvReport" rows="2" maxlength="600"></textarea></label></div>
<div style="margin-top:8px;display:grid;gap:4px"><label style="display:flex;gap:6px;align-items:center"><input id="hvReflect" type="checkbox" style="width:auto;margin:0"> 급여제공계획에 반영이 필요한 욕구가 있음 (상담일로부터 30일 이내 반영)</label>
<label class="muted" id="hvReflBox">계획 반영일 <input id="hvReflOn" type="date" style="padding:6px;border:1px solid #cbd5e1;border-radius:7px"></label>
<label style="display:flex;gap:6px;align-items:center"><input id="hvSigned" type="checkbox" style="width:auto;margin:0"> 상담 후 서명 받음</label>
<label style="display:flex;gap:6px;align-items:center"><input id="hvTag" type="checkbox" style="width:auto;margin:0"> 일지 시간과 사회복지사 태그 전송 시간이 맞는 것을 확인함</label></div>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start;flex-wrap:wrap"><button id="hvSave" class="btn primary" type="button">저장</button><button id="hvPrint" class="btn secondary" type="button">출력</button><button id="hvDel" class="btn secondary" type="button" style="color:var(--bad)">삭제</button><button id="hvClose" class="btn secondary" type="button">닫기</button><span id="hvMsg" class="muted"></span></div><div id="hvWarns" class="muted" style="margin-top:6px"></div></div>`;
  $('#hvTarget').innerHTML = opts(V.TARGETS, '');

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq;
    if (st.company !== cid) { st.sel = null; st.edit = null; }
    st.company = cid;
    const [r, v, p] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).eq('template_key', TK).order('record_date', { ascending: false }).limit(10000),
      sb.from('homecare_plans').select('id,recipient_id,written_on,items').eq('company_id', cid).order('written_on', { ascending: false }).limit(5000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || v.error, n = document.querySelector('.hvNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(x => x.care_setting !== '시설' && x.status !== '종료');
    st.visits = v.data || []; st.plans = p.error ? [] : (p.data || []); st.ready = true;
    render();
  }
  window.renderHomeVisits = () => load(st.company !== companyId);
  // 라운딩 일정에서 [업무수행일지 작성]을 누르면 날짜·시간·직원을 채워 새 일지를 엽니다
  window.hvOpenNew = (rid, pre) => { let n = 0; const go = () => { if (st.ready === true && st.recs.some(r => r.id === rid)) { if (pre?.date) { st.month = pre.date.slice(0, 7); const m = document.getElementById('hvMonth'); if (m) m.value = st.month; render(); } openForm(rid, null); const set = (id, v) => { const e = document.getElementById(id); if (e && v) e.value = v; }; set('hvDate', pre?.date); set('hvStart', pre?.start); set('hvEnd', pre?.end); set('hvStaff', pre?.staff_id); return; } if (++n < 40) setTimeout(go, 150); }; go(); };

  function render() {
    $('#hvMonth').value = st.month; $('#hvWarn').checked = st.onlyWarn;
    if (!st.ready) { $('#hvRows').innerHTML = ''; $('#hvSum').textContent = ''; $('#hvForm').hidden = true; return; }
    const s = V.summary(st.recs, st.visits, st.month), t = today();
    $('#hvSum').innerHTML = `${esc(st.month)} · 방문상담 <b>${s.visited}</b> / ${s.total} 가정 (기록 ${s.count}건)${s.visited < s.total ? ` · <b style="color:var(--warn)">${s.total - s.visited} 가정 남음</b>` : ''}`;
    const rows = st.recs.map(r => ({ r, a: V.alerts(r, st.visits, st.month, t), mine: st.visits.filter(v => v.recipient_id === r.id && v.record_date.startsWith(st.month)) })).filter(x => !st.onlyWarn || x.a.length);
    $('#hvRows').innerHTML = rows.length ? rows.map(({ r, a, mine }) => `<tr><td><b>${esc(r.name)}</b><div class="muted">${esc(r.primary_service || '')}</div></td><td>${esc(r.care_grade || '')}</td>
<td>${mine.length ? mine.map(v => `<button type="button" class="btn secondary" data-open="${v.id}" style="padding:3px 8px;margin:2px">${esc(v.record_date.slice(5))} ${esc(empName(v.data?.staff_id))}</button>`).join('') : '<span class="muted">없음</span>'}</td>
<td>${a.length ? a.map(x => `<b style="color:var(--${LV[x.level]})">${esc(x.text)}</b>`).join('<br>') : '<span class="muted">이상 없음</span>'}</td><td><button type="button" class="btn primary" data-new="${r.id}">기록 쓰기</button></td></tr>`).join('') : '<tr><td colspan="5" class="muted">해당하는 수급자가 없습니다. [수급자] 메뉴에서 재가 수급자를 등록해 주세요.</td></tr>';
    $('#hvRows').querySelectorAll('[data-new]').forEach(b => b.onclick = () => openForm(b.dataset.new, null));
    $('#hvRows').querySelectorAll('[data-open]').forEach(b => b.onclick = () => { const v = st.visits.find(x => x.id === b.dataset.open); openForm(v.recipient_id, v); });
    if (st.sel && !st.recs.some(r => r.id === st.sel)) { st.sel = null; $('#hvForm').hidden = true; }
  }

  const F = { date: 'hvDate', start: 'hvStart', end: 'hvEnd', staff_id: 'hvStaff', target: 'hvTarget', target_rel: 'hvRel', assess: 'hvAssess', plan: 'hvPlan', cog_plan: 'hvCog', state: 'hvState', content: 'hvContent', needs: 'hvNeeds', report: 'hvReport', reflected_on: 'hvReflOn' };
  function fill(d) {
    $('#hvStaff').innerHTML = empOpts(d.staff_id || '');
    Object.entries(F).forEach(([k, id]) => { if (k !== 'staff_id') $('#' + id).value = d[k] || ''; });
    $('#hvReflect').checked = !!d.reflect; $('#hvSigned').checked = !!d.signed; $('#hvTag').checked = !!d.tag_ok;
    $('#hvReflBox').hidden = !d.reflect;
  }
  function collect() {
    const d = {}; Object.entries(F).forEach(([k, id]) => { d[k] = $('#' + id).value.trim(); });
    d.reflect = $('#hvReflect').checked; d.signed = $('#hvSigned').checked; d.tag_ok = $('#hvTag').checked;
    if (!d.reflect) d.reflected_on = '';
    return d;
  }
  function openForm(rid, v) {
    const r = st.recs.find(x => x.id === rid); st.sel = rid; st.edit = v;
    $('#hvFormTitle').textContent = `${r.name} · ${v ? v.record_date + ' 업무수행일지' : '새 업무수행일지'}`;
    fill(v ? { ...v.data, date: v.record_date } : { date: st.month === today().slice(0, 7) ? today() : st.month + '-01', staff_id: st.visits.find(x => x.recipient_id === rid)?.data?.staff_id || '', target: '수급자 본인' });
    $('#hvDel').hidden = !v; $('#hvMsg').textContent = ''; $('#hvWarns').innerHTML = '';
    $('#hvForm').hidden = false; $('#hvForm').scrollIntoView({ block: 'start' });
  }

  $('#hvMonth').onchange = () => { if (/^\d{4}-\d{2}$/.test($('#hvMonth').value)) { st.month = $('#hvMonth').value; $('#hvForm').hidden = true; render(); } };
  $('#hvWarn').onchange = () => { st.onlyWarn = $('#hvWarn').checked; render(); };
  $('#hvReflect').onchange = () => { $('#hvReflBox').hidden = !$('#hvReflect').checked; };
  $('#hvClose').onclick = () => { $('#hvForm').hidden = true; st.edit = null; };
  $('#hvFromPlan').onclick = () => {
    const p = st.plans.find(x => x.recipient_id === st.sel);
    if (!p) return ($('#hvMsg').textContent = '이 수급자의 급여제공계획서가 없습니다. [급여제공계획(재가)]에서 먼저 작성하세요.');
    const f = V.fromPlan(p); if (f.assess) $('#hvAssess').value = f.assess; if (f.plan) $('#hvPlan').value = f.plan;
    $('#hvMsg').textContent = `${p.written_on} 계획서 내용을 넣었습니다. 필요하면 고쳐 쓰세요.`;
  };
  $('#hvFromLast').onclick = () => {
    const last = st.visits.find(x => x.recipient_id === st.sel && x.id !== st.edit?.id);
    if (!last) return ($('#hvMsg').textContent = '불러올 지난 일지가 없습니다.');
    ['assess', 'plan', 'cog_plan', 'state'].forEach(k => { $('#' + F[k]).value = last.data?.[k] || ''; });
    $('#hvMsg').textContent = `${last.record_date} 일지의 기초 내용(욕구사정·계획·인지활동·상태)을 불러왔습니다. 이번 상담 내용으로 고쳐 쓰세요.`;
  };
  $('#hvSave').onclick = async () => {
    const r = st.recs.find(x => x.id === st.sel), d = collect(), chk = V.validate(d, r);
    if (chk.error) return ($('#hvMsg').textContent = chk.error);
    const { date, ...data } = d, row = { record_date: date, record_time: d.start, writer_id: d.staff_id, data };
    const q = st.edit ? sb.from('resident_care_records').update(row).eq('id', st.edit.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...row, company_id: companyId, recipient_id: r.id, template_key: TK }).select('*');
    $('#hvSave').disabled = true;
    const { data: out, error } = await q; $('#hvSave').disabled = false;
    if (error || !out?.length) return ($('#hvMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.');
    st.visits = [out[0], ...st.visits.filter(x => x.id !== out[0].id)].sort((a, b) => b.record_date.localeCompare(a.record_date));
    st.edit = out[0]; $('#hvDel').hidden = false; $('#hvFormTitle').textContent = `${r.name} · ${out[0].record_date} 업무수행일지`;
    render(); $('#hvMsg').textContent = '저장했습니다.';
    $('#hvWarns').innerHTML = chk.warns.length ? '<b style="color:var(--warn)">확인해 주세요</b><br>' + chk.warns.map(esc).join('<br>') : '';
  };
  $('#hvDel').onclick = async () => {
    if (!st.edit || !confirm('이 업무수행일지를 삭제할까요?')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', st.edit.id).eq('company_id', companyId).select('id');
    if (error || !data?.length) return ($('#hvMsg').textContent = error ? '삭제하지 못했습니다: ' + error.message : '삭제는 검토자 이상만 할 수 있습니다.');
    st.visits = st.visits.filter(x => x.id !== st.edit.id); st.edit = null; $('#hvForm').hidden = true; render();
  };
  function printList(list, title) {
    const w = window.open('', '_blank');
    if (!w) return alertMsg('팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    const recById = Object.fromEntries(st.recs.map(r => [r.id, r])), company = companies.find(c => c.id === companyId) || {};
    w.document.open(); w.document.write(V.buildPrint(list, { recById, empName, company, title })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  }
  const alertMsg = t => { $('#hvSum').insertAdjacentHTML('beforeend', ` · <b style="color:var(--bad)">${esc(t)}</b>`); };
  $('#hvPrint').onclick = () => {
    const r = st.recs.find(x => x.id === st.sel), d = collect(), { date, ...data } = d;
    printList([{ recipient_id: r.id, record_date: date, data }], `업무수행일지 ${r.name}`);
  };
  $('#hvPrintAll').onclick = () => {
    const names = Object.fromEntries(st.recs.map(r => [r.id, r.name]));
    const list = st.visits.filter(v => v.record_date.startsWith(st.month) && names[v.recipient_id]).sort((a, b) => names[a.recipient_id].localeCompare(names[b.recipient_id], 'ko') || a.record_date.localeCompare(b.record_date));
    printList(list, `업무수행일지 ${st.month}`);
  };
  load();
})();
