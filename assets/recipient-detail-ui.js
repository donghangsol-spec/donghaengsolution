// 수급자 상세정보 카드 · 보류/퇴소/재개 처리 · 엑셀 내려받기 · 추가 필터
(function () {
  'use strict';
  const D = window.DHRecipientDetail, U = window.DHUsePlan, TP = 'rc_profile', TH = 'rc_status_hist', TU = 'rc_use_plan', TV = 'rc_vehicle_setting', TD = 'rc_docs', TC = 'rc_change_reason', TI = 'rc_cert_issue', TS = 'rc_submit_docs';
  if (!D || !document.getElementById('rcFormCard')) return;
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const st = { key: '', profiles: {}, profileRows: {}, hist: [], plans: {}, planRows: {}, vehicles: null, docs: {}, changes: [], extra: {}, ok: true, sel: null, action: null };
  window.DHRcProfiles = st.profiles;
  const card = document.createElement('div'); card.className = 'card'; card.id = 'rcDetail'; card.hidden = true;
  document.getElementById('rcFormCard').after(card);
  const q = s => card.querySelector(`[data-rd="${s}"]`);
  // 목록 위 도구: 추가 필터 + 엑셀
  const tb = document.getElementById('rcGrade').parentElement, selStyle = 'padding:8px;border:1px solid #cbd5e1;border-radius:7px';
  const mk = (id, html) => { const s = document.createElement('select'); s.id = id; s.style.cssText = selStyle; s.innerHTML = html; tb.insertBefore(s, document.getElementById('rcNew')); s.addEventListener('input', () => window.careRenderRecipients?.()); return s; };
  const fGender = mk('rcGenderF', '<option value="">전체 성별</option><option>남</option><option>여</option>');
  const fCopay = mk('rcCopayF', '<option value="">전체 본인부담률</option>' + [0, 6, 9, 15, 20].map(v => `<option value="${v}">${v}%</option>`).join(''));
  const fGroup = mk('rcGroupF', '<option value="">전체 케어그룹</option>');
  const xb = document.createElement('button'); xb.type = 'button'; xb.className = 'btn secondary'; xb.textContent = '엑셀 내려받기'; tb.insertBefore(xb, document.getElementById('rcNew'));
  const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'btn secondary'; rb.textContent = '송영·식수 명단'; tb.insertBefore(rb, document.getElementById('rcNew'));
  rb.onclick = async () => {
    await loadProfiles(false);
    const date = prompt('어느 날짜의 송영·식수 명단을 볼까요? (예: 2026-12-24)', today());
    if (date === null) return; if (!/^\d{4}-\d{2}-\d{2}$/.test(date.trim())) return alert('날짜를 2026-12-24 처럼 입력해 주세요.');
    const r = U.roster(window.careRecipients?.() || [], st.plans, date.trim());
    if (!r.attend.length && !r.meals.some(m => m.names.length)) return alert(`${date} (${r.day})에 이용 계획이 있는 수급자가 없습니다.\n수급자 상세정보의 [서비스 이용 계획]을 먼저 적어 주세요.`);
    const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 브라우저 주소창 오른쪽에서 팝업을 허용해 주세요.');
    const org = (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || '';
    w.document.write(U.rosterHtml(r, org)); w.document.close();
  };
  window.rcExtraFilter = r => (!fGender.value || r.gender === fGender.value) && (fCopay.value === '' || Number(r.copay_rate) === Number(fCopay.value)) && (!fGroup.value || (st.profiles[r.id]?.care_group || '') === fGroup.value);
  xb.onclick = () => {
    const list = window.rcLastList || window.careRecipients?.() || [];
    if (!list.length) return alert('내려받을 수급자가 없습니다.');
    const blob = new Blob([D.buildCsv(list, st.profiles, today(), window.careEmpName)], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `수급자현황_${today()}.csv`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  async function loadProfiles(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const k = companyId; if (!force && st.key === k) return; st.key = k;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', [TP, TH, TU, TV, TD, TC, TI, TS]).limit(10000);
    if (st.key !== k) return;
    st.ok = !x.error; Object.keys(st.profiles).forEach(i => delete st.profiles[i]); st.profileRows = {};
    (x.data || []).forEach(r => { if (r.template_key === TP && r.recipient_id) { st.profiles[r.recipient_id] = r.data || {}; st.profileRows[r.recipient_id] = r; } });
    st.hist = (x.data || []).filter(r => r.template_key === TH);
    st.plans = {}; st.planRows = {}; st.vehicles = null; st.docs = {}; st.changes = (x.data || []).filter(r => r.template_key === TC); st.certs = (x.data || []).filter(r => r.template_key === TI); st.submits = {}; (x.data || []).forEach(r => { if (r.template_key === TS && r.recipient_id) st.submits[r.recipient_id] = r; });
    (x.data || []).forEach(r => { if (r.template_key === TD && r.recipient_id) st.docs[r.recipient_id] = r; });
    (x.data || []).forEach(r => { if (r.template_key === TU && r.recipient_id) { st.plans[r.recipient_id] = U.clean(r.data); st.planRows[r.recipient_id] = r; } if (r.template_key === TV) st.vehicles = r; });
    const groups = [...new Set(Object.values(st.profiles).map(p => p.care_group).filter(Boolean))].sort(), cur = fGroup.value;
    fGroup.innerHTML = '<option value="">전체 케어그룹</option>' + groups.map(g => `<option>${esc(g)}</option>`).join(''); fGroup.value = groups.includes(cur) ? cur : '';
    window.careRenderRecipients?.(); if (st.sel) render();
  }
  window.rcDetailRefresh = () => { loadProfiles(false); if (st.sel) render(); };
  const rec = () => (window.careRecipients?.() || []).find(r => r.id === st.sel);
  const LINKS = [['homeplans', '급여제공계획·표준약관'], ['hcassess', '기초평가'], ['hcneeds', '욕구사정'], ['hccopay', '본인부담금'], ['doccollect', '서류 회수'], ['recprovide', '기록지 제공'], ['schedule', '일정']];
  const yn = v => v ? '있음' : '없음';
  function render() {
    const r = rec(); if (!r) { card.hidden = true; st.sel = null; return; }
    const p = st.profiles[r.id] || {}, t = today(), ex = D.expiry(r.recognition_end, t), a = D.age(r.birth_date, t), canEdit = window.careCanEdit?.();
    const row = (k, v) => `<tr><th style="width:120px;background:#f8fafc">${k}</th><td>${v || '-'}</td></tr>`;
    const hist = D.history(r, p, st.hist.filter(h => h.recipient_id === r.id));
    card.hidden = false;
    card.innerHTML = `<div class="toolbar"><div><div class="sectionTitle">${esc(r.name)} <span class="badge">${esc(r.status)}</span></div><div class="muted">수급자 상세정보 · 보호자 · 급여개시/보류/퇴소 이력</div></div><div class="toolbar">
      ${canEdit ? (r.status === '종료' ? `<button class="btn secondary" data-act="재개">이용 재개</button>` : `<button class="btn secondary" style="color:#b91c1c;border:1px solid #fecaca" data-act="퇴소">퇴소 처리</button>${r.status === '중지' ? '<button class="btn secondary" data-act="재개">보류 풀기(재개)</button>' : '<button class="btn secondary" style="color:#b45309" data-act="보류">보류 처리</button>'}`) + `<button class="btn secondary" data-rd="edit">기본정보 수정</button>` : ''}<button class="btn secondary" data-rd="cert">확인서 발급</button><button class="btn secondary" data-rd="info">정보 출력</button><button class="btn secondary" data-rd="close">닫기</button></div></div>
      ${!st.ok ? '<div class="notice" style="margin-top:8px">추가 정보와 이력은 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 저장됩니다.</div>' : ''}
      <div data-rd="action" hidden style="margin-top:10px"></div><div data-rd="certform" hidden style="margin-top:10px"></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;margin-top:10px"><table>${row('성명·성별', esc(r.name) + (r.gender ? ` (${esc(r.gender)})` : ''))}${row('생년월일', r.birth_date ? `${esc(r.birth_date)} (만 ${a}세)` : '')}${row('실제 생년월일', p.actual_birth_date ? `${esc(p.actual_birth_date)} (${p.actual_birth_lunar ? '음력' : '양력'})` : '')}${row('인정번호', esc(r.recognition_no))}${row('등급·인정기간', `${esc(r.care_grade || '-')} · ${esc(r.recognition_start || '?')} ~ ${esc(r.recognition_end || '?')}${ex.text ? ` <span class="chip ${ex.level === 'red' ? 'bad' : ex.level === 'amber' ? 'warn' : ''}">${ex.text}</span>` : ''}`)}${row('본인부담률', D.copayLabel(r.copay_rate))}${row('생계급여 지원', yn(p.livelihood_support))}</table>
      <table>${row('연락처', esc(r.phone))}${row('주소', esc(r.address))}${row('주 서비스', esc(r.primary_service))}${row('방문가족요양', p.family_care ? '이용' : '미이용')}${row('급여개시일', esc(p.service_start_date || r.contract_start || ''))}${row('케어그룹', esc(p.care_group))}${row('담당 요양보호사', esc(window.careEmpName?.(r.primary_caregiver_id)))}${row('비고', esc(r.note))}</table></div>
      <div class="toolbar" style="margin-top:12px"><b>보호자 정보</b> <span class="muted">청구서 수신 방법: ${esc(p.bill_receive || '미정')}</span></div>
      <div class="tablewrap"><table><thead><tr><th>구분</th><th>성명</th><th>관계</th><th>생년월일</th><th>휴대폰</th><th>전화·이메일·주소</th></tr></thead><tbody>
      <tr><td>주보호자</td><td>${esc(r.guardian_name || '-')}</td><td>${esc(r.guardian_relation || '-')}</td><td>${esc(p.guardian_birth || '-')}</td><td>${esc(r.guardian_phone || '-')}</td><td>${[p.guardian_tel, p.guardian_email, p.guardian_address].filter(Boolean).map(esc).join(' · ') || '-'}</td></tr>
      <tr><td>보호자2</td><td>${esc(p.guardian2_name || '-')}</td><td>${esc(p.guardian2_relation || '-')}</td><td>${esc(p.guardian2_birth || '-')}</td><td>${esc(p.guardian2_phone || '-')}</td><td>-</td></tr></tbody></table></div>
      ${canEdit && st.ok ? '<button class="btn secondary" data-rd="pedit" style="margin-top:8px">추가 정보·보호자 수정</button>' : ''}<div data-rd="pform" hidden></div>
      <div data-rd="plan" style="margin-top:14px"></div>
      <div data-rd="grid" style="margin-top:14px"></div>
      <div data-rd="docs" style="margin-top:14px"></div>
      <div data-rd="submit" style="margin-top:14px"></div>
      <div data-rd="chg" style="margin-top:14px"></div>
      <div data-rd="copay" style="margin-top:14px"></div>
      <div style="margin-top:12px"><b>급여개시 · 보류 · 퇴소 이력</b><div class="tablewrap"><table><thead><tr><th>날짜</th><th>구분</th><th>사유</th><th>연계기록지</th><th>퇴소 정산</th><th>메모</th><th></th></tr></thead><tbody>${hist.map(h => `<tr><td>${esc(h.date)}</td><td><b>${esc(h.kind)}</b>${h.auto ? ' <span class="muted">(급여개시일·계약일 기준)</span>' : ''}</td><td>${esc(h.reason || '-')}</td><td>${h.kind === '퇴소' ? (h.linkage ? '제공함' : '-') : ''}</td><td>${h.kind === '퇴소' ? (h.settled ? '완료' : '<span class="chip warn">확인 필요</span>') : ''}</td><td>${esc(h.note || '')}</td><td>${h.id && canEdit ? `<button class="btn secondary" data-del="${h.id}">삭제</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7">이력이 없습니다. 급여개시일을 [추가 정보]에 적으면 첫 줄로 보입니다.</td></tr>'}</tbody></table></div></div>
      <div style="margin-top:12px"><b>이 수급자 관련 화면</b><div class="toolbar" style="justify-content:flex-start;margin-top:6px">${LINKS.map(([v, l]) => `<button class="btn secondary" data-go="${v}">${l}</button>`).join('')}</div><div class="muted" style="margin-top:4px">진단명·주민등록번호는 적지 않습니다.</div></div>`;
    renderPlan(r, canEdit); renderGrid(r); renderDocs(r, canEdit); renderChanges(r, canEdit); renderCopay(r); q('cert').onclick = () => openCert(r); renderSubmit(r, canEdit);
    q('info').onclick = () => { const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); const org = (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || ''; w.document.write(D.infoSheet(r, st.profiles[r.id] || {}, { org, today: today(), caregiver: window.careEmpName?.(r.primary_caregiver_id), planRows: st.plans[r.id]?.rows || [] })); w.document.close(); };
    q('close').onclick = () => { st.sel = null; card.hidden = true; };
    if (q('edit')) q('edit').onclick = () => window.careEditRecipient(r.id);
    if (q('pedit')) q('pedit').onclick = () => openProfile(r, p);
    card.querySelectorAll('[data-act]').forEach(b => b.onclick = () => openAction(r, b.dataset.act));
    card.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { if (b.dataset.go === 'schedule') return window.careOpenSchedule(r.id); document.querySelector(`.nav[data-view="${b.dataset.go}"]`)?.click(); });
    card.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('이 이력 한 줄을 지울까요? 수급자 상태는 바뀌지 않습니다.')) return; const x = await sb.from('resident_care_records').delete().eq('id', b.dataset.del).eq('company_id', companyId).select('id'); if (x.error || !x.data?.length) return alert('삭제하지 못했습니다.'); await loadProfiles(true); render(); });
  }

  const vehicles = () => (st.vehicles?.data?.list || []).filter(Boolean);
  const dayBtns = (days, on) => U.DAYS.map(d => `<span style="display:inline-block;width:24px;text-align:center;border-radius:5px;margin:1px;padding:2px 0;font-size:12px;font-weight:800;${(days || []).includes(d) ? 'background:#1d4ed8;color:#fff' : 'background:#f1f5f9;color:#94a3b8'}">${d}</span>`).join('');
  function renderPlan(r, canEdit) {
    const box = q('plan'), p = st.plans[r.id] || { rows: [], meals: {} }, wm = U.weeklyMinutes(p);
    box.innerHTML = `<div class="toolbar"><div><b>서비스 이용 계획</b> <span class="muted">주야간보호·단기보호 등 기관 이용 요일과 송영(차량) 계획${wm ? ` · 주 ${Math.floor(wm / 60)}시간${wm % 60 ? ' ' + (wm % 60) + '분' : ''}` : ''}</span></div>${canEdit && st.ok ? '<div class="toolbar"><button class="btn secondary" data-pl="veh">차량 목록 관리</button><button class="btn secondary" data-pl="edit">이용 계획 수정</button></div>' : ''}</div>
      <div class="tablewrap"><table><thead><tr><th rowspan="2">순번</th><th rowspan="2">요일</th><th colspan="3" style="text-align:center">시작</th><th colspan="3" style="text-align:center">종료</th></tr><tr><th>시간</th><th>차량</th><th>탑승장소</th><th>시간</th><th>차량</th><th>하차장소</th></tr></thead><tbody>${p.rows.map((x, i) => `<tr><td>${i + 1}</td><td style="white-space:nowrap">${dayBtns(x.days)}</td><td>${esc(x.start)}</td><td>${esc(x.start_vehicle)}</td><td>${esc(x.pickup || '-')}</td><td>${esc(x.end)}</td><td>${esc(x.end_vehicle)}</td><td>${esc(x.dropoff || '-')}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">아직 이용 계획이 없습니다.</td></tr>'}</tbody></table></div>
      <div style="margin-top:8px"><b>식사·간식 제공 계획</b></div><div class="tablewrap"><table><thead><tr><th colspan="2">구분</th>${U.DAYS.map(d => `<th style="text-align:center">${d}</th>`).join('')}</tr></thead><tbody>${U.MEALS.map(([k, g, l]) => `<tr><td>${g}</td><td>${l}</td>${U.DAYS.map(d => `<td style="text-align:center">${(p.meals[k] || []).includes(d) ? '○' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div data-pl="form" hidden></div>`;
    const b = box.querySelector('[data-pl="edit"]'); if (b) b.onclick = () => editPlan(r, p);
    const v = box.querySelector('[data-pl="veh"]'); if (v) v.onclick = editVehicles;
  }
  async function editVehicles() {
    const cur = vehicles().join(', ');
    const s = prompt('송영 차량 이름을 쉼표(,)로 나눠 적어 주세요.\n예: 1호차(승합차), 2호차, 3호차(주말)', cur);
    if (s === null) return;
    const list = [...new Set(s.split(',').map(x => x.trim().slice(0, 30)).filter(x => x && x !== U.NO_CAR))].slice(0, 20);
    const x = st.vehicles ? await sb.from('resident_care_records').update({ data: { list } }).eq('id', st.vehicles.id).eq('company_id', companyId).select('id')
      : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TV, record_date: '2026-01-01', data: { list } }).select('id');
    if (x.error || !x.data?.length) return alert('저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
    await loadProfiles(true); render();
  }
  function editPlan(r, p) {
    const f = q('plan').querySelector('[data-pl="form"]'); f.hidden = false;
    const vs = [U.NO_CAR].concat(vehicles());
    const vsel = (cls, val) => `<select data-${cls}>${(val && !vs.includes(val) ? [val] : []).concat(vs).map(v => `<option ${v === val ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
    const rowHtml = x => `<tr data-row><td style="white-space:nowrap">${U.DAYS.map(d => `<label style="display:inline-flex;align-items:center;gap:2px;margin-right:4px"><input type="checkbox" data-d="${d}" style="width:auto;margin:0" ${(x.days || []).includes(d) ? 'checked' : ''}>${d}</label>`).join('')}</td><td><input type="time" data-s value="${esc(x.start || '')}"></td><td>${vsel('sv', x.start_vehicle || U.NO_CAR)}</td><td><input data-pu maxlength="60" value="${esc(x.pickup || '')}" placeholder="예: 강서교회 앞"></td><td><input type="time" data-e value="${esc(x.end || '')}"></td><td>${vsel('ev', x.end_vehicle || U.NO_CAR)}</td><td><input data-do maxlength="60" value="${esc(x.dropoff || '')}"></td><td><button class="btn secondary" data-rm>빼기</button></td></tr>`;
    f.innerHTML = `<div class="notice" style="background:#f8fafc;border-color:#cbd5e1;color:#0f172a;margin-top:10px"><b>이용 계획 수정</b> <span class="muted">요일이 같은 시간·차량이면 한 줄에, 토요일처럼 다르면 줄을 나눠 적습니다. 차량 목록이 비어 있으면 [차량 목록 관리]에서 먼저 등록하세요.</span>
      <div class="tablewrap" style="margin-top:6px"><table><thead><tr><th>요일</th><th>시작</th><th>차량</th><th>탑승장소</th><th>종료</th><th>차량</th><th>하차장소</th><th></th></tr></thead><tbody data-rows>${(p.rows.length ? p.rows : [{}]).map(rowHtml).join('')}</tbody></table></div>
      <button class="btn secondary" data-add style="margin-top:6px">+ 줄 추가</button>
      <div style="margin-top:10px"><b>식사·간식 제공 요일</b></div><div class="tablewrap"><table><thead><tr><th>구분</th>${U.DAYS.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${U.MEALS.map(([k, g, l]) => `<tr><td>${g}(${l})</td>${U.DAYS.map(d => `<td><input type="checkbox" data-m="${k}" data-md="${d}" style="width:auto;margin:0" ${(p.meals[k] || []).includes(d) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <button class="btn secondary" data-sync style="margin-top:6px">이용 요일에 점심 맞추기</button>
      <div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" data-save>저장</button><button class="btn secondary" data-cancel>취소</button><span class="muted" data-msg></span></div></div>`;
    const tb = f.querySelector('[data-rows]');
    const bindRm = () => tb.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => b.closest('tr').remove());
    bindRm(); f.querySelector('[data-add]').onclick = () => { tb.insertAdjacentHTML('beforeend', rowHtml({})); bindRm(); };
    f.querySelector('[data-cancel]').onclick = () => { f.hidden = true; };
    const read = () => ({ rows: [...tb.querySelectorAll('[data-row]')].map(tr => ({ days: [...tr.querySelectorAll('[data-d]:checked')].map(c => c.dataset.d), start: tr.querySelector('[data-s]').value, start_vehicle: tr.querySelector('[data-sv]').value, pickup: tr.querySelector('[data-pu]').value, end: tr.querySelector('[data-e]').value, end_vehicle: tr.querySelector('[data-ev]').value, dropoff: tr.querySelector('[data-do]').value })), meals: Object.fromEntries(U.MEALS.map(([k]) => [k, [...f.querySelectorAll(`[data-m="${k}"]:checked`)].map(c => c.dataset.md)])) });
    f.querySelector('[data-sync]').onclick = () => { const days = new Set(read().rows.flatMap(x => x.days)); f.querySelectorAll('[data-m="lunch"]').forEach(c => { c.checked = days.has(c.dataset.md); }); };
    f.querySelector('[data-save]').onclick = async () => {
      const msg = f.querySelector('[data-msg]'), data = U.clean(read()), errs = U.validate(data);
      if (D.hasRrn({ a: JSON.stringify(data) })) errs.push('주민등록번호로 보이는 값이 있습니다.');
      if (errs.length) return (msg.textContent = errs.join(' '));
      msg.textContent = '저장 중…'; const ex = st.planRows[r.id];
      const x = ex ? await sb.from('resident_care_records').update({ data }).eq('id', ex.id).eq('company_id', companyId).select('id')
        : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TU, record_date: today(), data }).select('id');
      if (x.error || !x.data?.length) return (msg.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      await loadProfiles(true); render();
    };
  }

  const chip = lv => lv === 'red' ? 'bad' : lv === 'amber' ? 'warn' : 'ok';
  async function loadExtra(id) {
    if (typeof sb === 'undefined' || !companyId || st.loadingExtra === id) return; st.loadingExtra = id;
    const from = D.lastHalves(today(), 3).pop().start.slice(0, 4) + '-01-01';
    const [a, p, cp] = await Promise.all([sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('recipient_id', id).in('template_key', ['hc_basic_assess', 'hc_needs_assess']).gte('record_date', from).limit(500), sb.from('homecare_plans').select('id,written_on,period_start,period_end').eq('company_id', companyId).eq('recipient_id', id).gte('written_on', from).limit(100), sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('recipient_id', id).eq('template_key', 'hc_copay').gte('record_date', String(Number(today().slice(0, 4)) - 1) + '-01-01').limit(100)]);
    st.extra[id] = { assess: (a.data || []).filter(x => x.template_key === 'hc_basic_assess').map(x => ({ ...x.data, date: x.record_date })), needs: (a.data || []).filter(x => x.template_key === 'hc_needs_assess').map(x => ({ date: x.record_date })), plans: p.error ? [] : (p.data || []), copay: cp.error ? null : (cp.data || []) };
    st.loadingExtra = null; if (st.sel === id) render();
  }
  function renderGrid(r) {
    const box = q('grid'), ex = st.extra[r.id];
    if (!ex) { box.innerHTML = '<b>평가·계획 현황</b> <span class="muted">불러오는 중…</span>'; loadExtra(r.id); return; }
    const p = st.profiles[r.id] || {}, g = D.assessGrid(ex.assess, ex.needs, ex.plans, today(), p.service_start_date || r.contract_start);
    const go = { '낙상위험도': 'hcassess', '욕창위험도': 'hcassess', '인지기능': 'hcassess', '욕구사정': 'hcneeds', '급여제공계획': 'homeplans' };
    box.innerHTML = `<b>평가·계획 현황</b> <span class="muted">낙상·욕창·인지 반기 1회, 욕구사정 연 1회, 급여제공계획 연 1회</span><div class="tablewrap"><table><thead><tr><th>반기</th>${g[0].cols.map(c => `<th><a href="#" data-gg="${go[c]}">${c}</a></th>`).join('')}</tr></thead><tbody>${g.map(h => `<tr><td style="white-space:nowrap">${h.label}</td>${h.cols.map(c => { const x = h.cells[c]; return `<td>${x.date ? `${esc(x.date)}<div class="muted">${esc(x.text || '')}</div>${x.replan ? '<span class="chip warn">계획서 재작성 필요</span>' : ''}` : x.missing ? '<span class="chip bad">미실시</span>' : `<span class="muted">${esc(x.note || '-')}</span>`}${x.warn ? `<div><span class="chip bad">${esc(x.warn)}</span></div>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
    box.querySelectorAll('[data-gg]').forEach(a => a.onclick = e => { e.preventDefault(); document.querySelector(`.nav[data-view="${a.dataset.gg}"]`)?.click(); });
  }
  function renderDocs(r, canEdit) {
    const box = q('docs'), row = st.docs[r.id], docs = row?.data?.items || {}, plan = st.plans[r.id];
    const transport = !!plan?.rows?.some(x => x.start_vehicle !== U.NO_CAR || x.end_vehicle !== U.NO_CAR);
    const list = D.docStatus(docs, transport, today());
    box.innerHTML = `<b>이용 시 제공·안내 문서</b> <span class="muted">${transport ? '송영을 이용하므로 안전수칙·운행표도 확인합니다.' : '송영 이용 계획이 없으면 안전수칙·운행표는 빠집니다.'}</span><div class="tablewrap"><table><thead><tr><th>문서</th><th>제공일</th><th>방법</th><th>서명</th><th>확인</th>${canEdit && st.ok ? '<th></th>' : ''}</tr></thead><tbody>${list.map(d => `<tr data-doc="${d.key}"><td>${esc(d.name)}${d.yearly ? ' <span class="muted">(연 1회)</span>' : ''}</td><td>${canEdit && st.ok ? `<input type="date" data-dd value="${esc(d.date)}">` : esc(d.date || '-')}</td><td>${canEdit && st.ok ? `<select data-dm><option value="">-</option>${D.DOC_METHODS.map(m => `<option ${m === d.method ? 'selected' : ''}>${m}</option>`).join('')}</select>` : esc(d.method || '-')}</td><td>${canEdit && st.ok ? `<input type="checkbox" data-ds style="width:auto;margin:0" ${d.signed ? 'checked' : ''}>` : d.signed ? '받음' : '-'}</td><td>${d.text ? `<span class="chip ${chip(d.level)}">${esc(d.text)}</span>` : '<span class="chip ok">완료</span>'}</td>${canEdit && st.ok ? '<td><button class="btn secondary" data-dtoday>오늘 제공</button></td>' : ''}</tr>`).join('')}</tbody></table></div>${canEdit && st.ok ? '<button class="btn primary" data-dsave style="margin-top:6px">문서 제공 기록 저장</button> <span class="muted" data-dmsg></span>' : ''}`;
    box.querySelectorAll('[data-dtoday]').forEach(b => b.onclick = () => { const tr = b.closest('tr'); tr.querySelector('[data-dd]').value = today(); if (!tr.querySelector('[data-dm]').value) tr.querySelector('[data-dm]').value = '직접 전달'; });
    const sv = box.querySelector('[data-dsave]'); if (!sv) return;
    sv.onclick = async () => {
      const items = { ...docs }; box.querySelectorAll('[data-doc]').forEach(tr => { const d = tr.querySelector('[data-dd]').value; items[tr.dataset.doc] = d ? { date: d, method: tr.querySelector('[data-dm]').value, signed: tr.querySelector('[data-ds]').checked } : undefined; if (!d) delete items[tr.dataset.doc]; });
      const m = box.querySelector('[data-dmsg]'); m.textContent = '저장 중…';
      const x = row ? await sb.from('resident_care_records').update({ data: { items } }).eq('id', row.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TD, record_date: today(), data: { items } }).select('id');
      if (x.error || !x.data?.length) return (m.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      await loadProfiles(true); render();
    };
  }
  function renderChanges(r, canEdit) {
    const box = q('chg'), list = st.changes.filter(c => c.recipient_id === r.id).sort((a, b) => b.record_date.localeCompare(a.record_date));
    box.innerHTML = `<div class="toolbar"><div><b>급여 변경 사유서</b> <span class="muted">이용 요일·시간·서비스를 바꿀 때 사유를 남기고 수급자(보호자) 확인을 받습니다.</span></div>${canEdit && st.ok ? '<button class="btn secondary" data-cnew>사유서 작성</button>' : ''}</div><div class="tablewrap"><table><thead><tr><th>작성일</th><th>변경 내용</th><th>사유</th><th></th></tr></thead><tbody>${list.map(c => `<tr><td>${esc(c.record_date)}</td><td>${esc(c.data?.before || '')} → ${esc(c.data?.after || '')}</td><td>${esc(c.data?.reason || '')}</td><td style="white-space:nowrap"><button class="btn secondary" data-cpr="${c.id}">출력</button>${canEdit ? ` <button class="btn secondary" data-cdel="${c.id}">삭제</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">작성한 사유서가 없습니다.</td></tr>'}</tbody></table></div><div data-cform hidden></div>`;
    const org = () => (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || '';
    box.querySelectorAll('[data-cpr]').forEach(b => b.onclick = () => { const c = list.find(x => x.id === b.dataset.cpr); const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); w.document.write(D.changeSheet({ ...c.data, date: c.record_date }, r, org())); w.document.close(); });
    box.querySelectorAll('[data-cdel]').forEach(b => b.onclick = async () => { if (!confirm('이 사유서를 지울까요?')) return; const x = await sb.from('resident_care_records').delete().eq('id', b.dataset.cdel).eq('company_id', companyId).select('id'); if (x.error || !x.data?.length) return alert('삭제하지 못했습니다.'); await loadProfiles(true); render(); });
    const nb = box.querySelector('[data-cnew]'); if (!nb) return;
    nb.onclick = () => {
      const f = box.querySelector('[data-cform]'); f.hidden = false;
      f.innerHTML = `<div class="form" style="margin-top:8px"><label>작성일<input type="date" data-c="date" value="${today()}"></label><label>적용 시작일<input type="date" data-c="apply_on"></label><label>작성자<input data-c="writer" maxlength="20"></label><label style="grid-column:1/-1">변경 전<textarea data-c="before" rows="2" maxlength="300" placeholder="예: 월~금 08:00~18:30, 송영 1호차"></textarea></label><label style="grid-column:1/-1">변경 후<textarea data-c="after" rows="2" maxlength="300" placeholder="예: 월·수·금 08:00~18:30"></textarea></label><label style="grid-column:1/-1">변경 사유<textarea data-c="reason" rows="2" maxlength="400" placeholder="진단명은 적지 마세요"></textarea></label><label style="grid-column:1/-1">수급자·보호자 의견<input data-c="opinion" maxlength="200"></label><label>확인한 분(수급자·보호자)<input data-c="consent_name" maxlength="20"></label></div><div class="toolbar" style="justify-content:flex-start;margin-top:6px"><button class="btn primary" data-csave>저장</button><button class="btn secondary" data-ccancel>취소</button><span class="muted" data-cmsg></span></div>`;
      f.querySelector('[data-ccancel]').onclick = () => { f.hidden = true; };
      f.querySelector('[data-csave]').onclick = async () => {
        const v = {}; f.querySelectorAll('[data-c]').forEach(i => { v[i.dataset.c] = i.value.trim(); });
        const e = D.validateChange(v); if (D.hasRrn(v)) e.push('주민등록번호로 보이는 값이 있습니다.'); const m = f.querySelector('[data-cmsg]'); if (e.length) return (m.textContent = e.join(' '));
        const { date, ...data } = v; m.textContent = '저장 중…';
        const x = await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TC, record_date: date, data }).select('id');
        if (x.error || !x.data?.length) return (m.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
        await loadProfiles(true); render();
      };
    };
  }

  const won = n => Number(n || 0).toLocaleString('ko-KR');
  function renderCopay(r) {
    const box = q('copay'), ex = st.extra[r.id], C = window.DHHomecareCopay;
    if (!ex || !C) { box.innerHTML = ''; return; }
    if (!ex.copay) { box.innerHTML = '<b>본인부담금</b> <span class="muted">불러오지 못했습니다.</span>'; return; }
    const sm = D.copaySummary(ex.copay, C.state, today());
    box.innerHTML = `<div class="toolbar"><div><b>본인부담금 (작년·올해)</b> ${sm.unpaid ? `<span class="chip bad">미납 합계 ${won(sm.unpaid)}원</span>` : sm.rows.length ? '<span class="chip ok">미납 없음</span>' : ''}</div><button class="btn secondary" data-gocp>본인부담금 화면</button></div><div class="tablewrap"><table><thead><tr><th>청구월</th><th>청구액</th><th>납부액</th><th>미납액</th><th>상태</th></tr></thead><tbody>${sm.rows.map(x => `<tr><td>${esc(x.month)}</td><td style="text-align:right">${won(x.total)}</td><td style="text-align:right">${won(x.paid)}</td><td style="text-align:right;${x.unpaid ? 'color:var(--bad);font-weight:800' : ''}">${won(x.unpaid)}</td><td>${esc(x.status)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">청구 기록이 없습니다. [본인부담금(재가)] 화면에서 청구를 만들면 여기에 모입니다.</td></tr>'}${sm.rows.length ? `<tr style="font-weight:800"><td>합계</td><td style="text-align:right">${won(sm.total)}</td><td style="text-align:right">${won(sm.paid)}</td><td style="text-align:right">${won(sm.unpaid)}</td><td></td></tr>` : ''}</tbody></table></div><div class="muted">명세서·영수증 발급과 수납 입력은 [본인부담금(재가)] 화면에서 합니다.</div>`;
    box.querySelector('[data-gocp]').onclick = () => document.querySelector('.nav[data-view="hccopay"]')?.click();
  }
  const coStore = { get: () => { try { return JSON.parse(localStorage.getItem('cert-company-' + companyId) || '{}'); } catch (e) { return {}; } }, set: v => { try { localStorage.setItem('cert-company-' + companyId, JSON.stringify(v)); } catch (e) {} } };
  function openCert(r) {
    const box = q('certform'), p = st.profiles[r.id] || {}, period = D.certPeriod(r, p), kind = D.certKind(r), co = coStore.get(), mine = (st.certs || []).filter(c => c.recipient_id === r.id).sort((a, b) => b.record_date.localeCompare(a.record_date));
    box.hidden = false;
    box.innerHTML = `<div class="notice" style="background:#f8fafc;border-color:#cbd5e1;color:#0f172a"><b>${kind} 발급</b> <span class="muted">기간: ${esc(period.text || '시작일 없음')}</span>
      <div class="form" style="margin-top:8px"><label>발행일<input type="date" data-ci="date" value="${today()}"></label><label>사용 용도<input data-ci="purpose" list="certPurposeList" maxlength="40" placeholder="예: 연말정산 의료비 공제"><datalist id="certPurposeList"><option>연말정산 의료비 공제</option><option>보험사 제출</option><option>관공서 제출</option><option>회사 제출</option></datalist></label><label>제출처<input data-ci="submit_to" maxlength="40"></label>
      <label>대표자<input data-co="representative" value="${esc(co.representative || '')}"></label><label>기관 전화<input data-co="phone" value="${esc(co.phone || '')}"></label><label>장기요양기관기호<input data-co="ltcNo" value="${esc(co.ltcNo || '')}"></label><label style="grid-column:1/-1">기관 주소<input data-co="address" value="${esc(co.address || '')}"></label></div>
      <div class="muted">기관 정보는 [증명서 발급] 화면의 회사 정보와 같이 기억됩니다. 직인은 인쇄 후 찍어 주세요.</div>
      <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><button class="btn primary" data-ci-go>발급·인쇄</button><button class="btn secondary" data-ci-cancel>닫기</button><span class="muted" data-ci-msg></span></div>
      ${mine.length ? `<div style="margin-top:8px"><b>발급 대장</b><div class="tablewrap"><table><thead><tr><th>발급번호</th><th>발행일</th><th>용도</th><th>제출처</th><th></th></tr></thead><tbody>${mine.map(c => `<tr><td>${esc(c.data?.no)}</td><td>${esc(c.record_date)}</td><td>${esc(c.data?.purpose)}</td><td>${esc(c.data?.submit_to || '')}</td><td><button class="btn secondary" data-ci-re="${c.id}">다시 인쇄</button></td></tr>`).join('')}</tbody></table></div></div>` : ''}</div>`;
    const g = k => box.querySelector(`[data-ci="${k}"]`);
    const coVal = () => { const o = { ...coStore.get() }; box.querySelectorAll('[data-co]').forEach(i => { o[i.dataset.co] = i.value.trim(); }); return o; };
    const show = (f, c, w0) => { const w = w0 || window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); const org = (typeof companies !== 'undefined' && companies.find?.(x => x.id === companyId)?.name) || ''; w.document.write(D.certSheet(r, period, f, { ...c, name: org })); w.document.close(); };
    box.querySelector('[data-ci-cancel]').onclick = () => { box.hidden = true; };
    box.querySelectorAll('[data-ci-re]').forEach(b => b.onclick = () => { const c = mine.find(x => x.id === b.dataset.ciRe); show({ ...c.data, date: c.record_date }, coVal()); });
    box.querySelector('[data-ci-go]').onclick = async () => {
      const f = { date: g('date').value, purpose: g('purpose').value.trim(), submit_to: g('submit_to').value.trim() }, m = box.querySelector('[data-ci-msg]');
      const e = D.validateCert(f, period); if (e.length) return (m.textContent = e.join(' '));
      const c = coVal(); coStore.set(c);
      f.no = D.nextCertNo((st.certs || []).map(x => x.data), f.date.slice(0, 4));
      const w = window.open('', '_blank');
      const x = await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TI, record_date: f.date, data: { no: f.no, purpose: f.purpose, submit_to: f.submit_to, kind } }).select('id');
      if (x.error || !x.data?.length) { w?.close(); return (m.textContent = '발급 기록을 저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.')); }
      show(f, c, w); await loadProfiles(true); render(); openCert(r);
    };
  }

  function renderSubmit(r, canEdit) {
    const box = q('submit'), row = st.submits?.[r.id], items = row?.data?.items || {}, list = D.submitStatus(items, r), ed = canEdit && st.ok;
    const need = list.filter(d => d.level === 'red' || d.level === 'amber').length;
    box.innerHTML = `<b>제출 서류</b> ${need ? `<span class="chip warn">확인 필요 ${need}건</span>` : '<span class="chip ok">빠진 필수 서류 없음</span>'} <div class="muted">종이 원본은 개인 서류철에 보관하고, 여기에는 받은 날과 보관 위치만 적습니다. 주민등록번호·진단명이 담긴 서류라 파일은 올리지 않습니다.</div>
      <div class="tablewrap"><table><thead><tr><th>서류</th><th>받은 날</th><th>보관</th><th>해당 없음</th><th>메모</th><th>확인</th></tr></thead><tbody>${list.map(d => `<tr data-sd="${d.key}"><td>${esc(d.name)}${d.must ? ' <span class="muted">(필수)</span>' : ''}${d.note ? `<div class="muted">${esc(d.note)}</div>` : ''}</td><td>${ed ? `<input type="date" data-s-date value="${esc(d.date)}">` : esc(d.date || '-')}</td><td>${ed ? `<select data-s-keep><option value="">-</option>${D.KEEP.map(k => `<option ${k === d.keep ? 'selected' : ''}>${k}</option>`).join('')}</select>` : esc(d.keep || '-')}</td><td>${ed ? `<input type="checkbox" data-s-na style="width:auto;margin:0" ${d.na ? 'checked' : ''}>` : d.na ? '예' : ''}</td><td>${ed ? `<input data-s-memo maxlength="60" value="${esc(d.memo)}">` : esc(d.memo)}</td><td>${d.text ? `<span class="chip ${d.level ? chip(d.level) : ''}">${esc(d.text)}</span>` : '<span class="chip ok">받음</span>'}</td></tr>`).join('')}</tbody></table></div>${ed ? '<button class="btn primary" data-s-save style="margin-top:6px">제출 서류 저장</button> <span class="muted" data-s-msg></span>' : ''}`;
    const sv = box.querySelector('[data-s-save]'); if (!sv) return;
    sv.onclick = async () => {
      const it = {}; box.querySelectorAll('[data-sd]').forEach(tr => { const o = { date: tr.querySelector('[data-s-date]').value, keep: tr.querySelector('[data-s-keep]').value, na: tr.querySelector('[data-s-na]').checked, memo: tr.querySelector('[data-s-memo]').value.trim() }; Object.keys(o).forEach(k => { if (!o[k]) delete o[k]; }); if (Object.keys(o).length) it[tr.dataset.sd] = o; });
      const m = box.querySelector('[data-s-msg]'); if (D.hasRrn({ a: JSON.stringify(it) })) return (m.textContent = '주민등록번호로 보이는 값이 있습니다. 지워 주세요.');
      m.textContent = '저장 중…';
      const x = row ? await sb.from('resident_care_records').update({ data: { items: it } }).eq('id', row.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TS, record_date: today(), data: { items: it } }).select('id');
      if (x.error || !x.data?.length) return (m.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      await loadProfiles(true); render();
    };
  }
  function openProfile(r, p) {
    const f = q('pform'); f.hidden = false;
    const inp = (k, label, type = 'text', extra = '') => `<label>${label}<input data-pf="${k}" type="${type}" value="${esc(p[k] || '')}" ${extra}></label>`;
    const chk = (k, label) => `<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-pf="${k}" style="width:auto;margin:0" ${p[k] ? 'checked' : ''}> ${label}</label>`;
    f.innerHTML = `<div class="form" style="margin-top:10px">${inp('actual_birth_date', '실제 생년월일', 'date')}${chk('actual_birth_lunar', '실제 생년월일이 음력')}${inp('service_start_date', '급여개시일', 'date')}${inp('care_group', '케어그룹', 'text', 'maxlength="20" placeholder="예: A, 오전반"')}${chk('livelihood_support', '생계급여 지원 대상')}${chk('family_care', '방문가족요양 이용')}
      <label>청구서 수신 방법<select data-pf="bill_receive"><option value="">-</option>${D.BILL.map(b => `<option ${p.bill_receive === b ? 'selected' : ''}>${b}</option>`).join('')}</select></label>${inp('guardian_birth', '주보호자 생년월일', 'date')}${inp('guardian_tel', '주보호자 전화', 'text', 'maxlength="30"')}${inp('guardian_email', '주보호자 이메일', 'email', 'maxlength="80"')}<label style="grid-column:span 2">주보호자 주소<input data-pf="guardian_address" maxlength="200" value="${esc(p.guardian_address || '')}"></label>
      ${inp('guardian2_name', '보호자2 성명', 'text', 'maxlength="50"')}${inp('guardian2_relation', '보호자2 관계', 'text', 'maxlength="20"')}${inp('guardian2_birth', '보호자2 생년월일', 'date')}${inp('guardian2_phone', '보호자2 휴대폰', 'text', 'maxlength="30"')}</div>
      <div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" data-pf-save>저장</button><button class="btn secondary" data-pf-cancel>취소</button><span class="muted" data-pf-msg></span></div>`;
    f.querySelector('[data-pf-cancel]').onclick = () => { f.hidden = true; };
    f.querySelector('[data-pf-save]').onclick = async () => {
      const raw = {}; f.querySelectorAll('[data-pf]').forEach(i => { raw[i.dataset.pf] = i.type === 'checkbox' ? i.checked : i.value; });
      const msg = f.querySelector('[data-pf-msg]');
      if (D.hasRrn(raw)) return (msg.textContent = '주민등록번호로 보이는 값이 있습니다. 지워 주세요.');
      const data = D.cleanProfile(raw), ex = st.profileRows[r.id];
      msg.textContent = '저장 중…';
      const x = ex ? await sb.from('resident_care_records').update({ data }).eq('id', ex.id).eq('company_id', companyId).select('id')
        : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TP, record_date: today(), data }).select('id');
      if (x.error || !x.data?.length) return (msg.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      await loadProfiles(true); render();
    };
  }
  function openAction(r, kind) {
    const box = q('action'); box.hidden = false;
    const reasons = kind === '퇴소' ? D.DISCHARGE_REASONS : kind === '보류' ? D.HOLD_REASONS : [];
    box.innerHTML = `<div class="notice" style="background:#f8fafc;border-color:#cbd5e1;color:#0f172a"><b>${kind === '퇴소' ? '퇴소 처리' : kind === '보류' ? '보류 처리 (잠시 이용 중단)' : '이용 재개'}</b>
      <div class="form" style="margin-top:8px"><label>${kind === '퇴소' ? '퇴소일' : kind === '보류' ? '보류 시작일' : '재개일'}<input type="date" data-ac="date" value="${today()}"></label>${reasons.length ? `<label>사유<select data-ac="reason"><option value="">-</option>${reasons.map(x => `<option>${x}</option>`).join('')}</select></label>` : ''}<label style="grid-column:span 2">메모<input data-ac="note" maxlength="200" placeholder="진단명은 적지 마세요"></label>
      ${kind === '퇴소' ? '<label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-ac="linkage" style="width:auto;margin:0"> 옮겨가는 기관에 연계기록지 제공함</label><label style="display:flex;gap:5px;align-items:center"><input type="checkbox" data-ac="settled" style="width:auto;margin:0"> 본인부담금 퇴소 정산 끝냄</label>' : ''}</div>
      <div class="muted" style="margin-top:6px">${kind === '퇴소' ? '저장하면 상태가 ‘종료’로 바뀌고 퇴소일·사유가 함께 기록됩니다.' : kind === '보류' ? '저장하면 상태가 ‘중지’로 바뀝니다. 입원 등으로 잠시 쉬는 경우에 씁니다.' : '저장하면 상태가 ‘이용중’으로 바뀝니다.'}</div>
      <div class="toolbar" style="margin-top:8px;justify-content:flex-start"><button class="btn primary" data-ac="save">저장</button><button class="btn secondary" data-ac="cancel">취소</button><span class="muted" data-ac="msg"></span></div></div>`;
    const g = s => box.querySelector(`[data-ac="${s}"]`);
    g('cancel').onclick = () => { box.hidden = true; };
    g('save').onclick = async () => {
      const f = { date: g('date').value, reason: g('reason')?.value || '', note: g('note').value.trim(), linkage: !!g('linkage')?.checked, settled: !!g('settled')?.checked };
      const errs = D.validateAction(kind, f, r, today()); if (D.hasRrn(f)) errs.push('주민등록번호로 보이는 값이 있습니다.');
      if (errs.length) return (g('msg').textContent = errs.join(' '));
      g('save').disabled = true; g('msg').textContent = '저장 중…';
      const upd = { status: D.NEXT_STATUS[kind] };
      if (kind === '퇴소') { upd.discharge_date = f.date; upd.discharge_reason = f.reason; }
      if (kind === '재개') { upd.discharge_date = null; upd.discharge_reason = null; }
      let u = await sb.from('recipients').update(upd).eq('id', r.id).eq('company_id', companyId).select('id');
      if (u.error && /discharge_/.test(u.error.message || '')) u = await sb.from('recipients').update({ status: upd.status }).eq('id', r.id).eq('company_id', companyId).select('id');
      if (u.error || !u.data?.length) { g('save').disabled = false; return (g('msg').textContent = '상태를 바꾸지 못했습니다: ' + (u.error?.message || '수정 권한(소유자·관리자·검토자)을 확인해 주세요.')); }
      const h = await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: r.id, template_key: TH, record_date: f.date, data: { kind, reason: f.reason, note: f.note, linkage: f.linkage, settled: f.settled } }).select('id');
      if (h.error) alert('상태는 바뀌었지만 이력 저장에 실패했습니다: ' + h.error.message);
      if (kind === '퇴소') alert('퇴소 처리했습니다.\n\n남은 할 일\n- ' + D.dischargeTodo(f).join('\n- '));
      await loadProfiles(true); await window.careReload?.(); render();
    };
  }
  window.rcOpenDetail = async id => { st.sel = id; delete st.extra[id]; await loadProfiles(false); render(); card.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  document.querySelector('.nav[data-view="recipients"]')?.addEventListener('click', () => loadProfiles(true));
})();
