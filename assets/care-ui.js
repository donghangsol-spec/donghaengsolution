// 수급자 목록 · 종사자 목록 · 일정관리 화면 (next.html 전용)
// next.html의 전역 값(sb, companyId, companies, employees, role, $, esc)을 그대로 씁니다.
(function () {
  'use strict';
  const K = window.DHCare;
  const today = () => new Date(Date.now() + 324e5).toISOString().slice(0, 10);
  const state = { ready: null, company: null, ym: today().slice(0, 7), loadedYm: null, recipients: [], schedules: [], selected: null, pending: [], editingRecipient: null, editingWorker: null, busy: false, seq: 0 };
  const canEditRecipient = () => ['owner', 'admin', 'reviewer'].includes(role);
  const canDeleteRecipient = () => ['owner', 'admin'].includes(role);
  const canWrite = () => ['owner', 'admin', 'reviewer', 'staff'].includes(role);
  const canReopen = () => ['owner', 'admin', 'reviewer'].includes(role);
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const sel = (opts, cur, blank) => (blank !== undefined ? `<option value="">${blank}</option>` : '') + opts.map(o => { const v = typeof o === 'object' ? o.v : o, t = typeof o === 'object' ? o.t : o; return `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(t)}</option>`; }).join('');
  const caregiverOptions = cur => {
    const list = [...employees].filter(e => e.status !== '퇴사' || e.id === cur)
      .sort((a, b) => (a.job_type === '요양보호사' ? 0 : 1) - (b.job_type === '요양보호사' ? 0 : 1) || String(a.name).localeCompare(String(b.name), 'ko'));
    return `<option value="">(미지정)</option>` + list.map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' · ' + esc(e.job_type) : ''}</option>`).join('');
  };
  const friendly = err => {
    const m = String(err?.message || err || '');
    if (err?.code === '23505') return '같은 장기요양인정번호의 수급자가 이미 있습니다.';
    if (/row-level security|permission denied/i.test(m)) return '권한이 없습니다. 관리자에게 문의해 주세요.';
    return m;
  };

  function showNotice(text) {
    document.querySelectorAll('.careNotice').forEach(n => { n.hidden = !text; n.innerHTML = text || ''; });
  }
  const NOT_READY = '<b>데이터베이스 준비가 필요합니다.</b> 수급자·일정을 저장할 표가 아직 만들어지지 않았습니다. 관리자가 Supabase [SQL Editor]에서 <code>supabase/migrations/20261210110000_care_recipients_schedules.sql</code>을 한 번 실행하면 바로 쓸 수 있습니다.';

  async function load(force) {
    if (!companyId) { state.recipients = []; state.schedules = []; state.company = null; render(); return; }
    if (!force && state.company === companyId && state.loadedYm === state.ym && state.ready !== null) { render(); return; }
    const my = ++state.seq, cid = companyId, ym = state.ym, { from, to } = K.monthRange(ym);
    const [r, s] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('care_schedules').select('*').eq('company_id', cid).gte('service_date', from).lte('service_date', to).order('service_date').order('start_time')
    ]);
    if (my !== state.seq) return;
    const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
    if (missing(r.error) || missing(s.error)) { state.ready = false; showNotice(NOT_READY); state.recipients = []; state.schedules = []; render(); return; }
    if (r.error || s.error) { showNotice('불러오기 실패: ' + esc(friendly(r.error || s.error))); return; }
    showNotice('');
    if (state.company !== cid) { state.selected = null; state.pending = []; state.editingRecipient = null; hideRecipientForm(); }
    state.ready = true; state.company = cid; state.loadedYm = ym;
    state.recipients = (r.data || []).filter(x => x.care_setting !== '시설'); // 요양원 입소자는 [입소자 관리카드]에서 관리
    state.schedules = s.data || [];
    if (state.selected && !state.recipients.some(x => x.id === state.selected)) state.selected = null;
    render();
  }
  // 사업장 자료를 불러올 때마다 함께 불러옵니다(화면을 주소로 바로 열어도 동작하도록).
  window.renderCare = () => load(state.company !== companyId);
  ['recipients', 'workers', 'schedule'].forEach(v => document.querySelector(`.nav[data-view="${v}"]`)?.addEventListener('click', () => load(true)));

  function render() { renderRecipients(); renderWorkers(); renderSchedule(); window.rcDetailRefresh?.(); }
  window.careRecipients = () => state.recipients; window.careReload = () => load(true); window.careRenderRecipients = () => renderRecipients(); window.careEmpName = empName;
  window.careCanEdit = () => canEditRecipient();
  window.careSchedState = () => ({ selected: state.selected, ym: state.ym, recipient: selected(), schedules: state.selected ? mine() : [], canWrite: canWrite(), pending: state.pending.length });

  // ---------------- 수급자 ----------------
  $('#rcStatus').innerHTML = sel(K.RECIPIENT_STATUS, '', '전체 상태');
  $('#rcGrade').innerHTML = sel(K.GRADES, '', '전체 등급');
  $('#rcGradeIn').innerHTML = sel(K.GRADES, '', '-');
  $('#rcCopay').innerHTML = sel(K.COPAY, '', '-');
  $('#rcStatusIn').innerHTML = sel(K.RECIPIENT_STATUS, '이용중');
  ['rcSearch', 'rcStatus', 'rcGrade'].forEach(id => $('#' + id).addEventListener('input', renderRecipients));

  const RC_FIELDS = { rcName: 'name', rcBirth: 'birth_date', rcGender: 'gender', rcGradeIn: 'care_grade', rcRecNo: 'recognition_no', rcCopay: 'copay_rate', rcRecStart: 'recognition_start', rcRecEnd: 'recognition_end', rcService: 'primary_service', rcStatusIn: 'status', rcConStart: 'contract_start', rcConEnd: 'contract_end', rcPhone: 'phone', rcAddr: 'address', rcGName: 'guardian_name', rcGRel: 'guardian_relation', rcGPhone: 'guardian_phone', rcCg: 'primary_caregiver_id', rcNote: 'note' };
  function hideRecipientForm() { $('#rcFormCard').hidden = true; state.editingRecipient = null; $('#rcMsg').textContent = ''; }
  function openRecipientForm(rec) {
    if (state.ready !== true) return;
    state.editingRecipient = rec?.id || null;
    $('#rcFormTitle').textContent = rec ? `수급자 수정 · ${rec.name}` : '수급자 등록';
    $('#rcCg').innerHTML = caregiverOptions(rec?.primary_caregiver_id);
    Object.entries(RC_FIELDS).forEach(([id, k]) => { if (id !== 'rcCg') $('#' + id).value = rec?.[k] ?? (k === 'status' ? '이용중' : ''); });
    $('#rcMsg').textContent = '';
    $('#rcFormCard').hidden = false;
    $('#rcName').focus();
  }
  $('#rcNew').onclick = () => { if (!canWrite()) return alert('수급자 등록 권한이 없습니다.'); openRecipientForm(null); };
  $('#rcCancel').onclick = hideRecipientForm;
  $('#rcSave').onclick = async () => {
    if (state.busy || !companyId) return;
    const row = {};
    Object.entries(RC_FIELDS).forEach(([id, k]) => { const v = $('#' + id).value.trim(); row[k] = v === '' ? null : v; });
    row.copay_rate = row.copay_rate === null ? null : Number(row.copay_rate);
    if (!row.name) return ($('#rcMsg').textContent = '이름을 입력해 주세요.');
    if (/\d{6}\s*-?\s*[1-8]\d{6}/.test(Object.values(row).join(' '))) return ($('#rcMsg').textContent = '주민등록번호로 보이는 값이 있습니다. 지워 주세요.');
    if (row.recognition_start && row.recognition_end && row.recognition_end < row.recognition_start) return ($('#rcMsg').textContent = '인정유효기간 끝이 시작보다 앞섭니다.');
    if (row.contract_start && row.contract_end && row.contract_end < row.contract_start) return ($('#rcMsg').textContent = '계약 종료일이 시작일보다 앞섭니다.');
    state.busy = true; $('#rcMsg').textContent = '저장 중…';
    const q = state.editingRecipient
      ? sb.from('recipients').update(row).eq('id', state.editingRecipient).eq('company_id', companyId).select('id')
      : sb.from('recipients').insert({ ...row, company_id: companyId }).select('id');
    const { data, error } = await q;
    state.busy = false;
    if (error) return ($('#rcMsg').textContent = '저장 실패: ' + friendly(error));
    if (!data?.length) return ($('#rcMsg').textContent = '저장되지 않았습니다. 수정은 소유자·관리자·검토자만 할 수 있습니다.');
    hideRecipientForm();
    await load(true);
  };
  window.careEditRecipient = id => { if (!canEditRecipient()) return alert('수급자 수정은 소유자·관리자·검토자만 할 수 있습니다.'); openRecipientForm(state.recipients.find(r => r.id === id)); };
  window.careDeleteRecipient = async id => {
    const rec = state.recipients.find(r => r.id === id);
    if (!rec || !canDeleteRecipient()) return;
    const { count, error: ce } = await sb.from('care_schedules').select('id', { count: 'exact', head: true }).eq('recipient_id', id).eq('company_id', companyId);
    if (ce) return alert('삭제 전 확인 실패: ' + friendly(ce));
    if (!confirm(`${rec.name} 수급자를 삭제할까요?${count ? `\n\n이 수급자의 일정 ${count}건도 함께 삭제됩니다.` : ''}\n삭제하면 되돌릴 수 없습니다. 이용을 마친 수급자는 [수정]에서 상태를 '종료'로 바꾸는 방법도 있습니다.`)) return;
    const { data, error } = await sb.from('recipients').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (error) return alert('삭제 실패: ' + friendly(error));
    if (!data?.length) return alert('삭제되지 않았습니다. 권한을 확인해 주세요.');
    if (state.selected === id) state.selected = null;
    await load(true);
  };
  window.careOpenSchedule = id => { state.selected = id; state.pending = []; document.querySelector('.nav[data-view="schedule"]').click(); };

  function monthStats(recipientId) {
    return K.summarize(state.schedules.filter(s => s.recipient_id === recipientId));
  }
  function renderRecipients() {
    const body = $('#rcBody');
    if (state.ready !== true) { body.innerHTML = `<tr><td colspan="11">${state.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</td></tr>`; return; }
    const q = $('#rcSearch').value.trim(), st = $('#rcStatus').value, gr = $('#rcGrade').value, t = today();
    const list = state.recipients.filter(r => (!q || r.name.includes(q) || (r.recognition_no || '').includes(q)) && (!st || r.status === st) && (!gr || r.care_grade === gr) && (window.rcExtraFilter ? window.rcExtraFilter(r) : true));
    window.rcLastList = list;
    body.innerHTML = list.map(r => {
      const left = K.daysLeft(r.recognition_end, t), a = K.age(r.birth_date, t), m = monthStats(r.id);
      const period = r.recognition_start || r.recognition_end ? `${esc(r.recognition_start || '')} ~ ${esc(r.recognition_end || '')}` : '-';
      const alert = left === null ? '' : left < 0 ? ' <span class="chip bad">만료</span>' : left <= 60 ? ` <span class="chip warn">${left}일 남음</span>` : '';
      const acts = [`<button class="btn secondary" onclick="careOpenSchedule('${r.id}')">일정</button>`];
      if (canEditRecipient()) acts.push(`<button class="btn secondary" onclick="careEditRecipient('${r.id}')">수정</button>`);
      if (canDeleteRecipient()) acts.push(`<button class="btn secondary" style="color:#b91c1c" onclick="careDeleteRecipient('${r.id}')">삭제</button>`);
      return `<tr><td><a href="#" title="상세정보 보기" onclick="rcOpenDetail('${r.id}');return false"><b>${esc(r.name)}</b></a>${r.guardian_name ? `<br><span class="muted">보호자 ${esc(r.guardian_name)}${r.guardian_relation ? '(' + esc(r.guardian_relation) + ')' : ''}</span>` : ''}</td><td>${a !== null ? a + '세' : '-'}${r.gender ? ' · ' + esc(r.gender) : ''}</td><td>${esc(r.care_grade || '-')}</td><td>${esc(r.recognition_no || '-')}</td><td>${period}${alert}</td><td>${r.copay_rate ?? '-'}${r.copay_rate !== null && r.copay_rate !== undefined ? '%' : ''}</td><td>${esc(r.primary_service || '-')}</td><td>${esc(empName(r.primary_caregiver_id) || '-')}</td><td><span class="badge">${esc(r.status)}</span></td><td>${m.count ? `${m.count}회 · ${K.hm(m.minutes)}${m.allConfirmed ? ' <span class="chip ok">확정</span>' : ''}` : '-'}</td><td style="white-space:nowrap">${acts.join(' ')}</td></tr>`;
    }).join('') || `<tr><td colspan="11">${state.recipients.length ? '조건에 맞는 수급자가 없습니다.' : '등록된 수급자가 없습니다. [수급자 등록]을 눌러 시작하세요.'}</td></tr>`;
  }

  // ---------------- 종사자 ----------------
  $('#wkJob').innerHTML += K.JOB_TYPES.map(j => `<option>${esc(j)}</option>`).join('');
  ['wkJob', 'wkStatus'].forEach(id => $('#' + id).addEventListener('input', renderWorkers));
  function renderWorkers() {
    const job = $('#wkJob').value, st = $('#wkStatus').value;
    const list = employees.filter(e => (!st || e.status === st) && (!job || (job === '-' ? !e.job_type : e.job_type === job)))
      .sort((a, b) => K.JOB_TYPES.indexOf(a.job_type || '기타') - K.JOB_TYPES.indexOf(b.job_type || '기타') || String(a.name).localeCompare(String(b.name), 'ko'));
    const counts = {};
    employees.filter(e => e.status === '재직').forEach(e => { const k = e.job_type || '직종 미입력'; counts[k] = (counts[k] || 0) + 1; });
    $('#wkSummary').innerHTML = Object.entries(counts).map(([k, v]) => `<span class="chip${k === '직종 미입력' ? ' warn' : ''}">${esc(k)} ${v}명</span>`).join('') || '<span class="muted">재직 중인 직원이 없습니다.</span>';
    const ready = state.ready === true;
    $('#wkBody').innerHTML = list.map(e => {
      const assigned = state.recipients.filter(r => r.primary_caregiver_id === e.id && r.status !== '종료');
      const mins = state.schedules.filter(s => s.caregiver_id === e.id).reduce((t, s) => t + (K.duration(s.start_time, s.end_time) || 0), 0);
      const cnt = state.schedules.filter(s => s.caregiver_id === e.id).length;
      const editing = state.editingWorker === e.id;
      const jobCell = editing ? `<select id="wkJobIn">${sel(K.JOB_TYPES, e.job_type, '-')}</select>` : esc(e.job_type || '-');
      const phoneCell = editing ? `<input id="wkPhoneIn" maxlength="30" value="${esc(e.phone || '')}" style="width:130px">` : esc(e.phone || '-');
      const act = !ready ? '-' : editing
        ? `<button class="btn primary" onclick="careSaveWorker('${e.id}')">저장</button> <button class="btn secondary" onclick="careEditWorker(null)">취소</button>`
        : canEditRecipient() ? `<button class="btn secondary" onclick="careEditWorker('${e.id}')">직종·연락처 수정</button>` : '-';
      return `<tr><td><b>${esc(e.name)}</b>${e.employee_no ? `<br><span class="muted">${esc(e.employee_no)}</span>` : ''}</td><td>${jobCell}</td><td>${phoneCell}</td><td>${esc(e.hire_date || '-')}</td><td>${esc(e.employment_type || '-')}</td><td><span class="badge">${esc(e.status || '-')}</span></td><td>${assigned.length ? assigned.map(r => esc(r.name)).join(', ') : '-'}</td><td>${cnt ? `${cnt}회 · ${K.hm(mins)}` : '-'}</td><td style="white-space:nowrap">${act}</td></tr>`;
    }).join('') || '<tr><td colspan="9">조건에 맞는 직원이 없습니다.</td></tr>';
  }
  window.careEditWorker = id => { state.editingWorker = id; renderWorkers(); };
  window.careSaveWorker = async id => {
    const job_type = $('#wkJobIn').value || null, phone = $('#wkPhoneIn').value.trim() || null;
    const { data, error } = await sb.from('employees').update({ job_type, phone }).eq('id', id).eq('company_id', companyId).select('id,job_type,phone');
    if (error) return alert('저장 실패: ' + friendly(error));
    if (!data?.length) return alert('저장되지 않았습니다. 권한을 확인해 주세요.');
    const e = employees.find(x => x.id === id);
    if (e) Object.assign(e, data[0]);
    state.editingWorker = null;
    renderWorkers();
  };

  // ---------------- 일정관리 ----------------
  $('#scType').innerHTML = sel(K.SERVICE_TYPES, '방문요양');
  $('#scWd').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" value="${d}">${K.WEEK[d]}</label>`).join('');
  $('#scMonth').value = state.ym;
  const scMsg = (t, bad) => { const m = $('#scMsg'); m.className = bad ? 'notice' : 'muted'; m.style.padding = bad ? '8px' : ''; m.style.borderRadius = '8px'; m.innerHTML = t || ''; };
  function setMonth(ym) {
    if (!K.parseYm(ym)) return;
    if (state.pending.length && !confirm('저장하지 않은 배정이 있습니다. 달을 바꾸면 사라집니다. 계속할까요?')) { $('#scMonth').value = state.ym; return; }
    state.ym = ym; state.pending = []; $('#scMonth').value = ym; load(true);
  }
  $('#scPrev').onclick = () => setMonth(K.shiftMonth(state.ym, -1));
  $('#scNext').onclick = () => setMonth(K.shiftMonth(state.ym, 1));
  $('#scMonth').onchange = e => setMonth(e.target.value);
  $('#scSearch').oninput = renderScheduleList;
  $('#scAll').onchange = renderScheduleList;
  window.careSelect = id => {
    if (id === state.selected) return;
    if (state.pending.length && !confirm('저장하지 않은 배정이 있습니다. 다른 수급자로 바꾸면 사라집니다. 계속할까요?')) return;
    state.selected = id; state.pending = []; scMsg(''); renderSchedule();
  };

  const selected = () => state.recipients.find(r => r.id === state.selected);
  const mine = () => state.schedules.filter(s => s.recipient_id === state.selected);

  function renderScheduleList() {
    const q = $('#scSearch').value.trim(), all = $('#scAll').checked;
    const list = state.recipients.filter(r => (all || ['이용중', '대기'].includes(r.status)) && (!q || r.name.includes(q)));
    $('#scList').innerHTML = state.ready !== true ? `<div class="muted">${state.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`
      : list.map(r => {
        const m = monthStats(r.id);
        return `<button type="button" class="scItem${r.id === state.selected ? ' on' : ''}" onclick="careSelect('${r.id}')"><b>${esc(r.name)}</b> <span class="muted" style="display:inline">${esc(r.care_grade || '')}</span><span class="muted">${m.count ? `${m.count}회 · ${K.hm(m.minutes)}` : '일정 없음'}${m.allConfirmed ? ' · <b style="color:var(--ok)">확정</b>' : ''}${r.status !== '이용중' ? ' · ' + esc(r.status) : ''}</span></button>`;
      }).join('') || `<div class="muted">${state.recipients.length ? '조건에 맞는 수급자가 없습니다.' : '[수급자] 메뉴에서 수급자를 먼저 등록해 주세요.'}</div>`;
  }

  function renderSchedule() {
    renderScheduleList();
    const r = selected();
    $('#scTool').hidden = $('#scCalCard').hidden = !r;
    if (!r) { $('#scInfo').innerHTML = '<div class="muted">왼쪽에서 수급자를 고르세요.</div>'; return; }
    const sched = mine(), m = K.summarize(sched), p = K.parseYm(state.ym), t = today(), left = K.daysLeft(r.recognition_end, t);
    const svc = Object.entries(m.byService).map(([k, v]) => `<span class="chip">${esc(k)} ${v.count}회 · ${K.hm(v.minutes)}</span>`).join('');
    const cgs = Object.entries(m.byCaregiver).map(([k, v]) => `<span class="chip">${esc(empName(k) || '미지정')} ${v.count}회 · ${K.hm(v.minutes)}</span>`).join('');
    $('#scInfo').innerHTML = `<div class="toolbar"><div><div class="sectionTitle">${esc(r.name)} <span class="muted" style="font-size:13px">${esc(r.care_grade || '등급 미입력')} · 본인부담 ${r.copay_rate ?? '-'}%${r.primary_service ? ' · ' + esc(r.primary_service) : ''}</span></div>
<div class="muted">담당 ${esc(empName(r.primary_caregiver_id) || '미지정')}${r.recognition_end ? ` · 인정유효기간 ~${esc(r.recognition_end)}` : ''}${left !== null && left <= 60 ? ` <span class="chip ${left < 0 ? 'bad' : 'warn'}">${left < 0 ? '인정기간 만료' : left + '일 남음'}</span>` : ''}</div></div>
<div style="text-align:right"><div class="sectionTitle">${p.y}년 ${p.m}월 ${m.count}회 · ${K.hm(m.minutes)}</div><div class="muted">${m.count ? (m.allConfirmed ? '<b style="color:var(--ok)">일정 확정됨</b>' : `확정 ${m.confirmed} / ${m.count}`) : '배정된 일정 없음'}${state.pending.length ? ` · <b style="color:var(--accent)">저장 전 ${state.pending.length}건</b>` : ''}</div></div></div>
<div style="margin-top:6px">${svc}${cgs ? '<br>' + cgs : ''}</div>`;
    if (!$('#scCg').dataset.for || $('#scCg').dataset.for !== r.id) { $('#scCg').innerHTML = caregiverOptions(r.primary_caregiver_id); $('#scCg').dataset.for = r.id; }
    $('#scSave').textContent = state.pending.length ? `배정한 일정 저장 (${state.pending.length}건)` : '배정한 일정 저장';
    $('#scSave').disabled = $('#scCancel').disabled = !state.pending.length;
    $('#scConfirm').hidden = !canWrite(); $('#scUnconfirm').hidden = !canReopen(); $('#scReset').hidden = !canWrite();
    renderCalendar(sched);
    window.renderScheduleCost?.();
  }

  const whyText = (s, hits) => hits.map(h => h.kind === 'caregiver' ? `${empName(s.caregiver_id)}님이 같은 시간에 ${state.recipients.find(r => r.id === h.with.recipient_id)?.name || '다른 수급자'} 일정 있음` : '같은 수급자 시간 중복').join(', ');
  function renderCalendar(sched) {
    const conflicts = K.findConflicts(state.pending, state.schedules), savedHits = K.findConflicts(sched, state.schedules);
    const byDate = {};
    sched.forEach((s, i) => (byDate[s.service_date] ||= []).push({ s, saved: true, bad: savedHits[i].length > 0, why: savedHits[i] }));
    state.pending.forEach((s, i) => (byDate[s.service_date] ||= []).push({ s, i, bad: conflicts[i].length > 0, why: conflicts[i] }));
    $('#scCal').innerHTML = K.calendarWeeks(state.ym).map(week => `<tr>${week.map(d => {
      if (!d) return '<td class="empty"></td>';
      const items = (byDate[d.date] || []).sort((a, b) => a.s.start_time.localeCompare(b.s.start_time)).map(x => {
        const s = x.s, label = `${K.shortTime(s.start_time)}~${K.shortTime(s.end_time)} ${esc(s.service_type)}<br>${esc(empName(s.caregiver_id) || '미지정')}${s.note ? ' · ' + esc(s.note) : ''}`;
        if (x.saved) {
          const del = s.status === '확정' ? (canDeleteRecipient() ? `<button title="삭제" onclick="event.stopPropagation();careDeleteSchedule('${s.id}')">×</button>` : '') : (canWrite() ? `<button title="삭제" onclick="event.stopPropagation();careDeleteSchedule('${s.id}')">×</button>` : '');
          return `<div class="scEv${s.status === '확정' ? ' ok' : ''}${x.bad ? ' bad' : ''}" title="${s.status}${x.bad ? ' · ⚠ ' + whyText(s, x.why) : ''}">${del}${x.bad ? '⚠ ' : ''}${label}${window.scDayMark ? window.scDayMark(s) : ''}</div>`;
        }
        const why = x.why.map(h => h.kind === 'caregiver' ? `${esc(empName(s.caregiver_id))}님이 같은 시간에 ${esc(h.with.saved ? (state.recipients.find(r => r.id === h.with.recipient_id)?.name || '다른 수급자') : '이번 배정')} 일정이 있음` : '같은 수급자 시간 중복').join(', ');
        return `<div class="scEv new${x.bad ? ' bad' : ''}" title="${x.bad ? '⚠ ' + why : '저장 전'}"><button title="배정 빼기" onclick="event.stopPropagation();careUnpend(${x.i})">×</button>${x.bad ? '⚠ ' : ''}${label}</div>`;
      }).join('');
      return `<td class="${d.weekday === 0 ? 'sun' : d.weekday === 6 ? 'sat' : ''}" onclick="careAddDate('${d.date}')"><div class="dn">${d.day}</div>${items}</td>`;
    }).join('')}</tr>`).join('');
    const bad = conflicts.filter(c => c.length).length, savedBad = savedHits.filter(c => c.length).length;
    if (!bad && savedBad && !$('#scMsg').textContent) scMsg(`⚠ 저장된 일정 중 ${savedBad}건이 다른 일정과 시간이 겹칩니다(빨간 테두리).`, true);
    if (bad) scMsg(`⚠ 저장 전 배정 중 ${bad}건이 다른 일정과 시간이 겹칩니다. 빨간 칸에 마우스를 올리면 이유가 보입니다.`, true);
  }

  function toolValues() {
    const start = $('#scStart').value, end = $('#scEnd').value;
    if (K.duration(start, end) === null) { scMsg('종료 시각이 시작 시각보다 늦어야 합니다.', true); return null; }
    return { recipient_id: state.selected, company_id: companyId, caregiver_id: $('#scCg').value || null, service_type: $('#scType').value, start_time: start, end_time: end, note: $('#scNote').value.trim() || null };
  }
  function addPending(dates) {
    if (!canWrite()) return scMsg('일정 배정 권한이 없습니다.', true);
    const v = toolValues();
    if (!v) return;
    const r = selected(), skipped = [];
    dates.forEach(date => {
      if (r.recognition_end && date > r.recognition_end) { skipped.push(date); return; }
      const dup = state.pending.some(p => p.service_date === date && p.start_time === v.start_time && p.end_time === v.end_time && p.caregiver_id === v.caregiver_id);
      if (!dup) state.pending.push({ ...v, service_date: date });
    });
    scMsg(skipped.length ? `인정유효기간(${esc(r.recognition_end)})이 지난 ${skipped.length}일은 빼고 배정했습니다.` : '');
    renderSchedule();
  }
  window.careAddDate = date => addPending([date]);
  window.careUnpend = i => { state.pending.splice(i, 1); scMsg(''); renderSchedule(); };
  $('#scByWeek').onclick = () => {
    const days = [...document.querySelectorAll('#scWd input:checked')].map(x => +x.value);
    if (!days.length) return scMsg('배정할 요일을 골라 주세요.', true);
    addPending(K.datesForWeekdays(state.ym, days));
  };
  $('#scCancel').onclick = () => { state.pending = []; scMsg('저장하지 않은 배정을 지웠습니다.'); renderSchedule(); };
  $('#scSave').onclick = async () => {
    if (!state.pending.length || state.busy) return;
    const bad = K.findConflicts(state.pending, state.schedules).filter(c => c.length).length;
    if (bad && !confirm(`${bad}건이 다른 일정과 시간이 겹칩니다. 그래도 저장할까요?`)) return;
    state.busy = true; $('#scSave').disabled = true; scMsg('저장 중…');
    const rows = state.pending.map(p => ({ ...p, company_id: companyId }));
    const { data, error } = await sb.from('care_schedules').insert(rows).select('id');
    state.busy = false;
    if (error) { $('#scSave').disabled = false; return scMsg('저장 실패 (아무것도 저장되지 않았습니다): ' + esc(friendly(error)), true); }
    state.pending = [];
    scMsg(`${data?.length ?? rows.length}건을 저장했습니다.`);
    await load(true);
  };
  window.careDeleteSchedule = async id => {
    const s = state.schedules.find(x => x.id === id);
    if (!s || !confirm(`${s.service_date} ${K.shortTime(s.start_time)}~${K.shortTime(s.end_time)} 일정을 삭제할까요?`)) return;
    const { data, error } = await sb.from('care_schedules').delete().eq('id', id).eq('company_id', companyId).select('id');
    if (error) return scMsg('삭제 실패: ' + esc(friendly(error)), true);
    if (!data?.length) return scMsg('삭제되지 않았습니다. 확정된 일정은 관리자만 삭제할 수 있습니다.', true);
    await load(true);
  };
  async function bulkStatus(from, to, okText) {
    const { from: d1, to: d2 } = K.monthRange(state.ym);
    const { data, error } = await sb.from('care_schedules').update({ status: to }).eq('company_id', companyId).eq('recipient_id', state.selected).eq('status', from).gte('service_date', d1).lte('service_date', d2).select('id');
    if (error) return scMsg('실패: ' + esc(friendly(error)), true);
    scMsg(data?.length ? `${data.length}건을 ${okText}.` : `바꿀 일정이 없습니다.`);
    await load(true);
  }
  $('#scConfirm').onclick = () => {
    if (state.pending.length) return scMsg('저장하지 않은 배정이 있습니다. 먼저 저장하거나 배정 취소를 눌러 주세요.', true);
    const n = mine().filter(s => s.status === '예정').length;
    if (!n) return scMsg('확정할 일정이 없습니다.');
    if (confirm(`이번 달 일정 ${n}건을 확정할까요?\n확정 후에는 검토자 이상만 확정을 취소할 수 있습니다.`)) bulkStatus('예정', '확정', '확정했습니다');
  };
  $('#scUnconfirm').onclick = () => { if (confirm('이번 달 확정된 일정을 다시 수정할 수 있게 확정 취소할까요?')) bulkStatus('확정', '예정', '확정 취소했습니다'); };
  $('#scReset').onclick = async () => {
    const n = mine().filter(s => s.status === '예정').length;
    if (!n) return scMsg('지울 일정이 없습니다. 확정된 일정은 확정 취소 후 지울 수 있습니다.');
    if (!confirm(`이번 달 확정되지 않은 일정 ${n}건을 모두 삭제할까요?\n삭제하면 되돌릴 수 없습니다.`)) return;
    const { from, to } = K.monthRange(state.ym);
    const { data, error } = await sb.from('care_schedules').delete().eq('company_id', companyId).eq('recipient_id', state.selected).eq('status', '예정').gte('service_date', from).lte('service_date', to).select('id');
    if (error) return scMsg('삭제 실패: ' + esc(friendly(error)), true);
    scMsg(`${data?.length || 0}건을 삭제했습니다.`);
    await load(true);
  };
  function printSchedule(layout) {
    const r = selected();
    if (!r) return;
    if (state.pending.length) scMsg('저장하지 않은 배정은 일정표에 나오지 않습니다.', true);
    const sched = mine(), doc = K.printDoc({ recipient: r, ym: state.ym, schedules: sched, company: companies.find(c => c.id === companyId), caregiverName: empName, layout, confirmed: K.summarize(sched).allConfirmed });
    const f = $('#scPrintFrame');
    f.onload = () => { if (f.srcdoc) { f.contentWindow.focus(); f.contentWindow.print(); } };
    f.srcdoc = doc;
  }
  $('#scPrintCal').onclick = () => printSchedule('calendar');
  $('#scPrintList').onclick = () => printSchedule('list');
  window.addEventListener('beforeunload', e => { if (state.pending.length) { e.preventDefault(); e.returnValue = ''; } });

  // 사업장 자료가 이 스크립트보다 먼저 불러와졌으면 바로 불러옵니다.
  if (companyId) load(true); else render();
})();
