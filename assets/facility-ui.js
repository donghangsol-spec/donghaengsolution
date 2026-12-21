// 요양원(시설급여) 1단계 화면: 요양원 현황 / 입소자 관리카드
// next.html 전역(sb, companyId, employees, role, $, esc)을 사용합니다.
(function () {
  'use strict';
  const F = window.DHFacility;
  const st = { company: null, ready: null, recipients: [], grades: [], events: [], assessments: [], plans: [], selected: null, creating: false, tab: 'info', ym: null, editingPlan: null };
  const GRADES = ['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급', '등급외'];
  const COPAYS = [20, 12, 8, 0]; // 시설급여 본인부담률: 일반 20%, 감경 12%·8%, 기초수급 0%
  const copayList = cur => (cur === null || cur === undefined || cur === '' || COPAYS.includes(Number(cur)) ? COPAYS : [...COPAYS, Number(cur)]);
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const nowIso = () => new Date().toISOString();
  const opts = (list, cur, blank) => (blank !== undefined ? `<option value="">${blank}</option>` : '') + list.map(v => `<option value="${esc(String(v))}"${String(v) === String(cur ?? '') ? ' selected' : ''}>${esc(String(v))}</option>`).join('');
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || e.code === 'PGRST204' || /does not exist|schema cache/i.test(e.message || ''));
  const can = rs => rs.includes(role);
  const toLocalInput = iso => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const fromLocalInput = v => v ? new Date(v).toISOString() : null;
  const fmtDT = iso => { if (!iso) return ''; const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const chip = s => s === 'overdue' ? '<span class="chip bad">기한 지남</span>' : s === 'soon' ? '<span class="chip warn">14일 안</span>' : '<span class="chip ok">여유</span>';
  const residents = () => st.recipients.filter(r => r.care_setting === '시설');
  const nameOf = id => st.recipients.find(r => r.id === id)?.name || '';
  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  const hasRrn = row => RRN.test(Object.values(row).filter(v => typeof v === 'string').join(' '));
  const RRN_MSG = '주민등록번호로 보이는 값이 있습니다. 지워 주세요.';
  const sel = () => st.recipients.find(r => r.id === st.selected);

  function notice(show) {
    document.querySelectorAll('.fcNotice').forEach(n => {
      n.hidden = !show;
      if (show) n.innerHTML = '<b>데이터베이스 준비가 필요합니다.</b> 관리자가 Supabase SQL Editor(프로젝트 rcyqwyrzpqbqhyurwhpy)에서 <b>요양원_1단계_DB적용.sql</b>을 한 번 실행하면 이 화면을 쓸 수 있습니다.';
    });
  }

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    st.company = companyId;
    const cid = companyId;
    const res = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).eq('care_setting', '시설').order('name'),
      sb.from('recipient_grade_history').select('*').eq('company_id', cid).order('start_date', { ascending: false }),
      sb.from('resident_events').select('*').eq('company_id', cid).order('start_at', { ascending: false }).limit(1000),
      sb.from('care_assessments').select('*').eq('company_id', cid).order('assessed_on', { ascending: false }),
      sb.from('facility_care_plans').select('*').eq('company_id', cid).order('plan_date', { ascending: false })
    ]);
    if (cid !== companyId) return;
    const err = res.find(r => r.error)?.error;
    if (err && missing(err)) { st.ready = false; notice(true); return render(); }
    if (err) { st.ready = false; notice(false); alert('요양원 정보를 불러오지 못했습니다: ' + err.message); return render(); }
    notice(false);
    [st.recipients, st.grades, st.events, st.assessments, st.plans] = res.map(r => r.data || []);
    st.ready = true;
    render();
  }
  window.renderFacility = () => load(st.company !== companyId);
  ['facility', 'residents'].forEach(v => document.querySelector(`.nav[data-view="${v}"]`)?.addEventListener('click', () => load(true)));

  function render() { renderDash(); renderList(); renderCard(); }

  // ───────── 요양원 현황 ─────────
  function renderDash() {
    if (!$('#fcKpis')) return;
    if (st.ready !== true) { $('#fcKpis').innerHTML = `<div class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`; ['#fcAway', '#fcVisits', '#fcTodo', '#fcGrade', '#fcCal'].forEach(s => $(s).innerHTML = ''); return; }
    const t = today(), now = nowIso(), ins = residents().filter(r => F.isResident(r, t));
    const items = F.todo(st.recipients, st.assessments, st.plans, t);
    const away = F.currentAway(st.events, now), visits = F.upcomingVisits(st.events, now);
    const over = items.filter(i => i.status === 'overdue' && i.type !== 'grade').length, soon = items.filter(i => i.status === 'soon' && i.type !== 'grade').length;
    const grade = items.filter(i => i.type === 'grade');
    const k = (label, v, cls) => `<div class="fcKpi ${cls || ''}"><span class="muted">${label}</span><b>${v}</b></div>`;
    $('#fcKpis').innerHTML = k('입소 중', ins.length + '명') + k('외출·외박·입원 중', away.length + '명', away.length ? 'warn' : '') + k('평가·계획 기한 지남', over + '건', over ? 'bad' : '') + k('14일 안 예정', soon + '건', soon ? 'warn' : '') + k('등급 만료(90일 안)', grade.length + '명', grade.length ? 'warn' : '');
    $('#fcAway').innerHTML = away.length ? away.map(e => `<div class="fcRow"><div><b>${esc(nameOf(e.recipient_id))}</b> <span class="chip">${esc(e.kind)}</span><div class="muted">${fmtDT(e.start_at)} ~ ${e.end_at ? fmtDT(e.end_at) : '복귀일 미정'}${e.place ? ' · ' + esc(e.place) : ''}</div></div><button class="btn secondary" type="button" onclick="fcEventDone('${e.id}')">복귀</button></div>`).join('') : '<div class="muted">지금 밖에 계신 입소자가 없습니다.</div>';
    $('#fcVisits').innerHTML = visits.length ? visits.map(e => `<div class="fcRow"><div><b>${fmtDT(e.start_at)}</b> ${esc(nameOf(e.recipient_id))}<div class="muted">${esc(e.companion || '면회객 미입력')}${e.companion_phone ? ' · ' + esc(e.companion_phone) : ''}</div></div><span style="white-space:nowrap"><button class="btn secondary" type="button" onclick="fcEventDone('${e.id}')">완료</button> <button class="btn secondary" type="button" onclick="fcEventCancel('${e.id}')">취소</button></span></div>`).join('') : '<div class="muted">7일 안 면회 예약이 없습니다.</div>';
    $('#fcVisitWho').innerHTML = ins.map(r => `<option value="${r.id}">${esc(r.name)}${r.room ? ' · ' + esc(r.room) : ''}</option>`).join('');
    const filter = $('#fcTodoFilter').value;
    const list = items.filter(i => i.type !== 'grade' && (filter === 'all' || i.status !== 'ok'));
    $('#fcTodo').innerHTML = list.length ? list.slice(0, 300).map(i => `<div class="fcRow"><div><b>${esc(i.recipient.name)}</b> · ${esc(i.kind)} ${chip(i.status)}<div class="muted">${esc(i.due || '')} · ${esc(i.reason)}${i.lateInitial ? ' · <b style="color:var(--bad)">초기 평가가 입소일보다 늦음</b>' : ''}${i.missing?.length ? ' · 빠진 것: ' + esc(i.missing.join(', ')) : ''}</div></div><button class="btn secondary" type="button" onclick="fcOpen('${i.recipient.id}','${i.type === 'assessment' ? 'assess' : 'plan'}')">기록</button></div>`).join('') : '<div class="muted">기한이 지났거나 다가오는 평가·계획이 없습니다.</div>';
    $('#fcGrade').innerHTML = grade.length ? grade.map(i => `<div class="fcRow"><div><b>${esc(i.recipient.name)}</b> ${esc(i.recipient.care_grade || '')} ${i.status === 'overdue' ? '<span class="chip bad">만료됨</span>' : '<span class="chip warn">만료 예정</span>'}<div class="muted">인정유효기간 ~${esc(i.due)} (${esc(i.reason)}) · 갱신 신청을 챙겨 주세요</div></div><button class="btn secondary" type="button" onclick="fcOpen('${i.recipient.id}','grade')">이력</button></div>`).join('') : '<div class="muted">90일 안에 만료되는 등급이 없습니다.</div>';
    // 달력
    if (!st.ym) st.ym = t.slice(0, 7);
    $('#fcMonth').value = st.ym;
    const ag = F.monthAgenda(items, st.ym);
    const [y, m] = st.ym.split('-').map(Number), first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate();
    let html = '<tr>';
    for (let i = 0; i < first; i++) html += '<td></td>';
    for (let d = 1; d <= last; d++) {
      const key = `${st.ym}-${pad(d)}`, list2 = ag[key] || [];
      html += `<td${key === t ? ' style="outline:2px solid var(--accent)"' : ''}><div class="dn">${d}</div>${list2.slice(0, 4).map(i => `<div class="it ${i.status}" title="${esc(i.recipient.name + ' ' + i.kind)}">${esc(i.recipient.name)} ${esc(i.kind)}</div>`).join('')}${list2.length > 4 ? `<div class="muted">+${list2.length - 4}건</div>` : ''}</td>`;
      if ((first + d) % 7 === 0 && d < last) html += '</tr><tr>';
    }
    const tail = (7 - (first + last) % 7) % 7;
    for (let i = 0; i < tail; i++) html += '<td></td>';
    $('#fcCal').innerHTML = html + '</tr>';
  }

  $('#fcTodoFilter').onchange = renderDash;
  const shiftMonth = n => { const [y, m] = (st.ym || today().slice(0, 7)).split('-').map(Number), t = y * 12 + m - 1 + n; st.ym = `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`; renderDash(); };
  $('#fcPrev').onclick = () => shiftMonth(-1);
  $('#fcNext').onclick = () => shiftMonth(1);
  $('#fcMonth').onchange = e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.ym = e.target.value; renderDash(); } };
  $('#fcVisitNew').onclick = () => { $('#fcVisitForm').hidden = false; };
  $('#fcVisitCancel').onclick = () => { $('#fcVisitForm').hidden = true; };
  $('#fcVisitSave').onclick = async () => {
    const rid = $('#fcVisitWho').value, at = $('#fcVisitAt').value;
    if (!rid || !at) return alert('입소자와 면회 일시를 입력해 주세요.');
    const { error } = await sb.from('resident_events').insert({ company_id: companyId, recipient_id: rid, kind: '면회', status: '예정', start_at: fromLocalInput(at), companion: $('#fcVisitName').value.trim() || null, companion_phone: $('#fcVisitPhone').value.trim() || null });
    if (error) return alert('면회 예약을 저장하지 못했습니다: ' + error.message);
    ['#fcVisitAt', '#fcVisitName', '#fcVisitPhone'].forEach(s => $(s).value = '');
    $('#fcVisitForm').hidden = true;
    load(true);
  };
  async function setEvent(id, patch) {
    const { error } = await sb.from('resident_events').update(patch).eq('id', id).eq('company_id', companyId);
    if (error) return alert('저장하지 못했습니다: ' + error.message);
    load(true);
  }
  window.fcEventDone = id => { const e = st.events.find(x => x.id === id); setEvent(id, { status: '완료', ...(e && e.kind !== '면회' && (!e.end_at || Date.parse(e.end_at) > Date.now()) ? { end_at: nowIso() } : {}) }); };
  window.fcEventCancel = id => setEvent(id, { status: '취소' });
  window.fcOpen = (id, tab) => { st.selected = id; st.creating = false; st.tab = tab || 'info'; $('#rsShow').value = 'all'; document.querySelector('.nav[data-view="residents"]').click(); };

  // ───────── 입소자 관리카드 ─────────
  function renderList() {
    if (!$('#rsList')) return;
    if (st.ready !== true) { $('#rsList').innerHTML = `<div class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`; return; }
    const t = today(), show = $('#rsShow').value, q = $('#rsSearch').value.trim();
    const list = residents().filter(r => {
      const inNow = r.status !== '종료' && !(r.discharge_date && r.discharge_date < t);
      return (show === 'all' || (show === 'in') === inNow) && (!q || r.name.includes(q) || (r.room || '').includes(q));
    });
    $('#rsList').innerHTML = list.length ? list.map(r => `<button type="button" class="scItem${r.id === st.selected ? ' on' : ''}" onclick="fcSelect('${r.id}')"><b>${esc(r.name)}</b> <span class="muted" style="display:inline">${esc(r.care_grade || '')}</span><span class="muted">${esc(r.room || '호실 미입력')} · ${esc(r.admission_type || '일반')}${r.discharge_date ? ` · ${esc(r.discharge_reason || '퇴소')} ${esc(r.discharge_date)}` : ` · 입소 ${esc(r.admission_date || '-')}`}</span></button>`).join('') : '<div class="muted">해당하는 입소자가 없습니다.</div>';
  }
  $('#rsShow').onchange = renderList;
  $('#rsSearch').oninput = renderList;
  window.fcSelect = id => { st.selected = id; st.creating = false; st.editingPlan = null; renderList(); renderCard(); };
  $('#rsNew').onclick = () => { st.selected = null; st.creating = true; st.tab = 'info'; renderList(); renderCard(); $('#rsName').focus(); };
  document.querySelectorAll('#rsTabs button').forEach(b => b.onclick = () => { if (!st.selected) return; st.tab = b.dataset.tab; renderCard(); });

  const INFO = { rsName: 'name', rsBirth: 'birth_date', rsGender: 'gender', rsGrade: 'care_grade', rsRecNo: 'recognition_no', rsCopay: 'copay_rate', rsRecStart: 'recognition_start', rsRecEnd: 'recognition_end', rsAdmType: 'admission_type', rsRoom: 'room', rsAdm: 'admission_date', rsCg: 'primary_caregiver_id', rsGName: 'guardian_name', rsGRel: 'guardian_relation', rsGPhone: 'guardian_phone', rsNote: 'note' };

  function renderCard() {
    if (!$('#rsCard')) return;
    const r = sel(), open = st.ready === true && (r || st.creating);
    $('#rsEmpty').hidden = !!open; $('#rsCard').hidden = !open;
    if (!open) return;
    const t = today();
    if (!r) st.tab = 'info';
    document.querySelectorAll('#rsTabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === st.tab); b.disabled = !r && b.dataset.tab !== 'info'; });
    document.querySelectorAll('#rsCard .rcTab').forEach(c => c.hidden = c.dataset.tab !== st.tab);
    $('#rsTitle').textContent = r ? r.name : '새 입소자 등록';
    $('#rsSub').textContent = r ? `${r.care_grade || '등급 미입력'} · 본인부담 ${r.copay_rate ?? '-'}% · ${r.room || '호실 미입력'} · 입소 ${r.admission_date || '-'}${F.stayDays(r, t) ? ` (${F.stayDays(r, t)}일째)` : ''}` : '입소일과 이름은 꼭 입력해 주세요.';
    const g = r && !r.discharge_date && F.gradeStatus(r, t);
    $('#rsChips').innerHTML = r ? `${r.discharge_date ? `<span class="chip bad">${esc(r.discharge_reason || '퇴소')} ${esc(r.discharge_date)}</span>` : '<span class="chip ok">입소 중</span>'}${g ? ` <span class="chip ${g.status === 'overdue' ? 'bad' : 'warn'}">등급 ${g.left < 0 ? '만료' : g.left + '일 남음'}</span>` : ''}${F.currentAway(st.events.filter(e => e.recipient_id === r.id), nowIso()).map(e => ` <span class="chip warn">${esc(e.kind)} 중</span>`).join('')}` : '';
    if (st.tab === 'info') renderInfo(r);
    if (st.tab === 'grade') renderGrade(r);
    if (st.tab === 'assess') renderAssess(r, t);
    if (st.tab === 'plan') renderPlan(r, t);
    if (st.tab === 'event') renderEvents(r);
    if (st.tab === 'contract') window.DHLtcCard?.render('#rsLcHost', r, ['시설급여']);
  }

  function renderInfo(r) {
    const v = r || { care_setting: '시설', admission_type: '일반' };
    $('#rsGrade').innerHTML = opts(GRADES, v.care_grade, '-');
    $('#rsCopay').innerHTML = opts(copayList(v.copay_rate), v.copay_rate, '-');
    $('#rsAdmType').innerHTML = opts(F.ADMISSION_TYPES, v.admission_type || '일반');
    $('#rsCg').innerHTML = empOpts(v.primary_caregiver_id);
    Object.entries(INFO).forEach(([id, k]) => { const el = $('#' + id); if (el.tagName !== 'SELECT') el.value = v[k] ?? ''; else if (!['rsGrade', 'rsCopay', 'rsAdmType', 'rsCg'].includes(id)) el.value = v[k] ?? ''; });
    $('#rsMsg').textContent = '';
    $('#rsDischargeBox').hidden = !r;
    $('#rsDisReason').innerHTML = opts(F.DISCHARGE_REASONS, r?.discharge_reason || '퇴소');
    $('#rsDisDate').value = r?.discharge_date || '';
    $('#rsDischarge').hidden = !!r?.discharge_date;
    $('#rsReadmit').hidden = !r?.discharge_date;
  }

  $('#rsSave').onclick = async () => {
    const row = {};
    Object.entries(INFO).forEach(([id, k]) => { const val = $('#' + id).value.trim(); row[k] = val === '' ? null : val; });
    row.copay_rate = row.copay_rate === null ? null : Number(row.copay_rate);
    row.care_setting = '시설';
    if (hasRrn(row)) return ($('#rsMsg').textContent = RRN_MSG);
    if (!row.name) return ($('#rsMsg').textContent = '이름을 입력해 주세요.');
    if (!row.admission_date) return ($('#rsMsg').textContent = '입소일을 입력해 주세요.');
    if (row.recognition_start && row.recognition_end && row.recognition_end < row.recognition_start) return ($('#rsMsg').textContent = '인정유효기간 끝이 시작보다 앞섭니다.');
    const r = sel();
    if (!r) row.status = '이용중';
    $('#rsSave').disabled = true; $('#rsMsg').textContent = '저장 중…';
    const q = r ? sb.from('recipients').update(row).eq('id', r.id).eq('company_id', companyId).select('id') : sb.from('recipients').insert({ ...row, company_id: companyId }).select('id');
    const { data, error } = await q;
    $('#rsSave').disabled = false;
    if (error) return ($('#rsMsg').textContent = /recognition_uidx|duplicate/.test(error.message) ? '같은 장기요양인정번호가 이미 등록되어 있습니다.' : '저장하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#rsMsg').textContent = '저장 권한이 없습니다.');
    st.selected = data[0].id; st.creating = false;
    await load(true);
    $('#rsMsg').textContent = '저장했습니다.';
  };

  $('#rsDischarge').onclick = async () => {
    const r = sel(), date = $('#rsDisDate').value, reason = $('#rsDisReason').value;
    const bad = F.dischargeCheck(r, date, reason);
    if (bad) return alert(bad);
    if (!confirm(`${r.name}님을 ${date}자로 '${reason}' 처리할까요? 퇴소자 목록으로 옮겨지고, 기록은 그대로 남습니다.`)) return;
    const { error } = await sb.from('recipients').update({ discharge_date: date, discharge_reason: reason, status: '종료' }).eq('id', r.id).eq('company_id', companyId);
    if (error) return alert('퇴소 처리하지 못했습니다: ' + error.message);
    $('#rsShow').value = 'all';
    load(true);
  };
  $('#rsReadmit').onclick = async () => {
    const r = sel();
    if (!confirm(`${r.name}님의 퇴소 처리를 취소하고 다시 입소 중으로 바꿀까요?`)) return;
    const { error } = await sb.from('recipients').update({ discharge_date: null, discharge_reason: null, status: '이용중' }).eq('id', r.id).eq('company_id', companyId);
    if (error) return alert('바꾸지 못했습니다: ' + error.message);
    load(true);
  };

  // 등급·본인부담률 이력
  function renderGrade(r) {
    $('#ghGrade').innerHTML = opts(GRADES, r.care_grade);
    $('#ghCopay').innerHTML = opts(copayList(r.copay_rate), r.copay_rate);
    const rows = st.grades.filter(g => g.recipient_id === r.id);
    $('#ghBody').innerHTML = rows.length ? rows.map(g => `<tr><td>${esc(g.start_date)} ~ ${esc(g.end_date || '현재')}</td><td>${esc(g.care_grade)}</td><td>${g.copay_rate}%</td><td>${esc(g.note || '')}</td><td>${can(['owner', 'admin']) ? `<button class="btn secondary" type="button" onclick="fcDel('recipient_grade_history','${g.id}')">삭제</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="5" class="muted">등록된 이력이 없습니다. 등급 판정·변경 때마다 추가해 주세요.</td></tr>';
    $('#ghMsg').textContent = can(['owner', 'admin', 'reviewer']) ? '' : '이력 추가는 검토자 이상만 할 수 있습니다.';
  }
  $('#ghSave').onclick = async () => {
    const r = sel(), start = $('#ghStart').value, end = $('#ghEnd').value || null;
    if (hasRrn({ a: $('#ghNote').value })) return ($('#ghMsg').textContent = RRN_MSG);
    if (!start) return ($('#ghMsg').textContent = '적용 시작일을 입력해 주세요.');
    if (end && end < start) return ($('#ghMsg').textContent = '적용 끝이 시작보다 앞섭니다.');
    const row = { company_id: companyId, recipient_id: r.id, care_grade: $('#ghGrade').value, copay_rate: Number($('#ghCopay').value), start_date: start, end_date: end, note: $('#ghNote').value.trim() || null };
    const { error } = await sb.from('recipient_grade_history').insert(row);
    if (error) return ($('#ghMsg').textContent = '추가하지 못했습니다: ' + error.message);
    const t = today();
    if ($('#ghApply').checked && start <= t && (!end || end >= t)) {
      const { error: e2 } = await sb.from('recipients').update({ care_grade: row.care_grade, copay_rate: row.copay_rate }).eq('id', r.id).eq('company_id', companyId);
      if (e2) alert('이력은 추가했지만 기본정보를 바꾸지 못했습니다: ' + e2.message);
    }
    ['#ghStart', '#ghEnd', '#ghNote'].forEach(s => $(s).value = '');
    load(true);
  };

  // 욕구사정·평가
  function renderAssess(r, t) {
    if (!$('#asKind').options.length) $('#asKind').innerHTML = opts([...F.ASSESS_KINDS, '기타']);
    if (!$('#asDate').value) $('#asDate').value = t;
    $('#asWho').innerHTML = empOpts($('#asWho').value || null);
    const due = F.REQUIRED_KINDS.map(k => F.nextAssessment(r, k, st.assessments, t));
    $('#asDue').innerHTML = `<div class="fcList">${due.map(n => `<div class="fcRow"><div><b>${esc(n.kind)}</b> 다음 예정 ${esc(n.due || '-')} ${r.discharge_date ? '' : chip(n.status)}<div class="muted">${esc(n.reason)}${n.last ? ` · 최근 ${esc(n.last.assessed_on)}${n.last.score !== null && n.last.score !== undefined ? ' (' + n.last.score + '점)' : ''}` : ''}${n.lateInitial ? ' · <b style="color:var(--bad)">초기 평가가 입소일보다 늦음</b>' : ''}</div></div></div>`).join('')}</div><div class="muted" style="margin-top:6px">기준: 입소 당일까지 초기 평가, 이후 반기 1회 이상. 욕창위험도 18점 이하이면 분기 1회.</div>`;
    const rows = st.assessments.filter(a => a.recipient_id === r.id);
    $('#asBody').innerHTML = rows.length ? rows.map(a => `<tr><td>${esc(a.assessed_on)}</td><td>${esc(a.kind)}</td><td>${a.score ?? '-'}</td><td>${esc(a.result || '')}</td><td>${esc(empName(a.assessor_id) || '-')}</td><td>${esc(a.note || '')}</td><td>${can(['owner', 'admin', 'reviewer']) ? `<button class="btn secondary" type="button" onclick="fcDel('care_assessments','${a.id}')">삭제</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" class="muted">평가 기록이 없습니다.</td></tr>';
  }
  $('#asSave').onclick = async () => {
    const r = sel(), date = $('#asDate').value, score = $('#asScore').value;
    if (hasRrn({ a: $('#asResult').value, b: $('#asNote').value })) return ($('#asMsg').textContent = RRN_MSG);
    if (!date) return ($('#asMsg').textContent = '평가일을 입력해 주세요.');
    if (date > today()) return ($('#asMsg').textContent = '앞으로의 날짜로는 기록할 수 없습니다.');
    const { error } = await sb.from('care_assessments').insert({ company_id: companyId, recipient_id: r.id, kind: $('#asKind').value, assessed_on: date, score: score === '' ? null : Number(score), result: $('#asResult').value.trim() || null, assessor_id: $('#asWho').value || null, note: $('#asNote').value.trim() || null });
    if (error) return ($('#asMsg').textContent = '기록하지 못했습니다: ' + error.message);
    ['#asScore', '#asResult', '#asNote'].forEach(s => $(s).value = '');
    $('#asMsg').textContent = '기록했습니다.';
    load(true);
  };

  // 급여제공계획
  const PL = { plDate: 'plan_date', plStart: 'period_start', plEnd: 'period_end', plExplained: 'guardian_explained_on', plNotified: 'nhis_notified_on', plWriter: 'writer_id', plNote: 'note' };
  function renderPlan(r, t) {
    const p = F.planStatus(r, st.plans, t);
    $('#plDue').innerHTML = `<div class="fcRow"><div><b>다음 계획 수립</b> ${esc(p.due || '-')} ${r.discharge_date ? '' : chip(p.status)}<div class="muted">${esc(p.reason)}${p.missing.length ? ' · 최근 계획에서 빠진 것: <b style="color:var(--bad)">' + esc(p.missing.join(', ')) + '</b>' : ''}${p.evals.length ? ' · 평가 예정 ' + p.evals.map(e => `${e.days}일 ${esc(e.date)}`).join(', ') : ''}</div></div></div><div class="muted" style="margin-top:6px">순서: 계획 수립 → 보호자 설명·서명 → 공단 통보. 통보 완료된 계획서 파일은 공단 시스템에 올리고, 여기에는 날짜만 기록합니다.</div>`;
    const ed = st.plans.find(x => x.id === st.editingPlan);
    $('#plWriter').innerHTML = empOpts(ed?.writer_id || null);
    if (ed) { Object.entries(PL).forEach(([id, k]) => { if (id !== 'plWriter') $('#' + id).value = ed[k] ?? ''; }); $('#plSigned').checked = !!ed.guardian_signed; }
    $('#plSave').textContent = ed ? '수정 저장' : '계획 저장';
    $('#plCancelEdit').hidden = !ed;
    const rows = st.plans.filter(x => x.recipient_id === r.id);
    const canEdit = can(['owner', 'admin', 'reviewer']);
    $('#plBody').innerHTML = rows.length ? rows.map(x => `<tr><td>${esc(x.plan_date)}</td><td>${esc(x.period_start || '')} ~ ${esc(x.period_end || '')}</td><td>${esc(x.guardian_explained_on || '-')}</td><td>${x.guardian_signed ? '✓' : '<span class="chip warn">미서명</span>'}</td><td>${x.nhis_notified_on ? esc(x.nhis_notified_on) : '<span class="chip warn">미통보</span>'}</td><td>${esc(F.addDays(x.plan_date, 180))} / ${esc(F.addDays(x.plan_date, 360))}</td><td style="white-space:nowrap">${canEdit ? `<button class="btn secondary" type="button" onclick="fcEditPlan('${x.id}')">수정</button>` : ''} ${can(['owner', 'admin']) ? `<button class="btn secondary" type="button" onclick="fcDel('facility_care_plans','${x.id}')">삭제</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="7" class="muted">급여제공계획이 없습니다.</td></tr>';
  }
  const clearPlan = () => { Object.keys(PL).forEach(id => { if (id !== 'plWriter') $('#' + id).value = ''; }); $('#plSigned').checked = false; };
  window.fcEditPlan = id => { st.editingPlan = id; $('#plMsg').textContent = ''; renderCard(); };
  $('#plCancelEdit').onclick = () => { st.editingPlan = null; clearPlan(); renderCard(); };
  $('#plSave').onclick = async () => {
    const r = sel(), row = {};
    Object.entries(PL).forEach(([id, k]) => { const v = $('#' + id).value.trim(); row[k] = v === '' ? null : v; });
    row.guardian_signed = $('#plSigned').checked;
    if (hasRrn(row)) return ($('#plMsg').textContent = RRN_MSG);
    if (!row.plan_date) return ($('#plMsg').textContent = '수립일을 입력해 주세요.');
    if (row.period_start && row.period_end && row.period_end < row.period_start) return ($('#plMsg').textContent = '계획 기간 끝이 시작보다 앞섭니다.');
    if (row.nhis_notified_on && !row.guardian_signed) return ($('#plMsg').textContent = '공단 통보 전에 보호자 서명을 먼저 받아 주세요.');
    const q = st.editingPlan ? sb.from('facility_care_plans').update(row).eq('id', st.editingPlan).eq('company_id', companyId).select('id') : sb.from('facility_care_plans').insert({ ...row, company_id: companyId, recipient_id: r.id }).select('id');
    const { data, error } = await q;
    if (error) return ($('#plMsg').textContent = '저장하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#plMsg').textContent = '수정은 검토자 이상만 할 수 있습니다.');
    st.editingPlan = null; clearPlan();
    $('#plMsg').textContent = '저장했습니다.';
    load(true);
  };

  // 외출·외박·입원·면회
  function renderEvents(r) {
    if (!$('#evKind').options.length) $('#evKind').innerHTML = opts(F.EVENT_KINDS);
    const rows = st.events.filter(e => e.recipient_id === r.id);
    $('#evBody').innerHTML = rows.length ? rows.map(e => `<tr><td>${esc(e.kind)}</td><td>${fmtDT(e.start_at)} ~ ${e.end_at ? fmtDT(e.end_at) : ''}</td><td>${esc(e.place || '')}</td><td>${esc(e.companion || '')}${e.companion_phone ? '<br><span class="muted">' + esc(e.companion_phone) + '</span>' : ''}</td><td><span class="badge">${esc(e.status)}</span></td><td style="white-space:nowrap">${['예정', '진행중'].includes(e.status) ? `<button class="btn secondary" type="button" onclick="fcEventDone('${e.id}')">${e.kind === '면회' ? '완료' : '복귀'}</button> <button class="btn secondary" type="button" onclick="fcEventCancel('${e.id}')">취소</button>` : ''} ${can(['owner', 'admin', 'reviewer']) ? `<button class="btn secondary" type="button" onclick="fcDel('resident_events','${e.id}')">삭제</button>` : ''}</td></tr>`).join('') : '<tr><td colspan="6" class="muted">기록이 없습니다.</td></tr>';
  }
  $('#evSave').onclick = async () => {
    const r = sel(), start = $('#evStart').value, end = $('#evEnd').value;
    if (hasRrn({ a: $('#evPlace').value, b: $('#evWho').value, c: $('#evNote').value })) return ($('#evMsg').textContent = RRN_MSG);
    if (!start) return ($('#evMsg').textContent = '시작 일시를 입력해 주세요.');
    if (end && end < start) return ($('#evMsg').textContent = '복귀 시각이 시작보다 앞섭니다.');
    const s = fromLocalInput(start), started = Date.parse(s) <= Date.now(), kind = $('#evKind').value;
    const { error } = await sb.from('resident_events').insert({ company_id: companyId, recipient_id: r.id, kind, status: started && kind !== '면회' ? '진행중' : '예정', start_at: s, end_at: fromLocalInput(end), place: $('#evPlace').value.trim() || null, companion: $('#evWho').value.trim() || null, companion_phone: $('#evPhone').value.trim() || null, note: $('#evNote').value.trim() || null });
    if (error) return ($('#evMsg').textContent = '저장하지 못했습니다: ' + error.message);
    ['#evStart', '#evEnd', '#evPlace', '#evWho', '#evPhone', '#evNote'].forEach(x => $(x).value = '');
    $('#evMsg').textContent = '추가했습니다.';
    load(true);
  };

  window.fcDel = async (table, id) => {
    if (!confirm('이 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const { data, error } = await sb.from(table).delete().eq('id', id).eq('company_id', companyId).select('id');
    if (error) return alert('삭제하지 못했습니다: ' + error.message);
    if (!data?.length) return alert('삭제 권한이 없습니다.');
    load(true);
  };

  load();
})();
