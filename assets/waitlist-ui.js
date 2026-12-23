// 대기 수급자 화면
(function () {
  'use strict';
  const W = window.DHWaitlist, TK = 'rc_waitlist';
  if (!W || !document.getElementById('wlRoot')) return;
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const yearAgo = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const empName = id => (typeof employees !== 'undefined' ? employees : []).find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + (typeof employees !== 'undefined' ? employees : []).filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
  const st = { company: null, rows: [], ok: true, edit: null, seq: 0 };
  const root = document.getElementById('wlRoot');
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">대기 수급자</div><div class="muted">처음 문의·상담을 받은 분을 접수하고, 대기 순번과 다음 연락일을 관리합니다. 이용이 정해지면 [수급자로 옮기기]로 수급자 목록에 넣습니다.</div></div><div class="toolbar"><button class="btn secondary" data-w="print">목록 출력</button><button class="btn primary" data-w="new">대기자 등록</button></div></div>
  <div class="toolbar" style="justify-content:flex-start;margin-top:8px;flex-wrap:wrap"><label class="muted">접수일 <input type="date" data-w="from" style="width:auto"></label> ~ <input type="date" data-w="to" style="width:auto"><select data-w="status" style="width:auto">${opts(W.STATUS, '')}</select><input data-w="q" placeholder="신청자·수급자·연락처 검색" style="width:220px"></div>
  <div data-w="alert" style="margin-top:8px"></div></div>
  <div class="card" data-w="form" hidden style="margin-top:13px"></div>
  <div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>번호</th><th>상태</th><th>대기순번</th><th>접수일</th><th>접수자</th><th>신청자</th><th>연락처</th><th>수급자</th><th>성별</th><th>나이</th><th>희망 서비스</th><th>등급</th><th>주소</th><th>참고</th><th>다음 연락</th><th></th></tr></thead><tbody data-w="body"></tbody></table></div></div>`;
  const q = k => root.querySelector(`[data-w="${k}"]`);
  q('from').value = yearAgo(); q('to').value = today();
  ['from', 'to', 'status', 'q'].forEach(k => q(k).addEventListener('input', render));
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId) return render();
    st.company = companyId; const my = ++st.seq;
    const x = await sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).order('record_date', { ascending: false }).limit(2000);
    if (my !== st.seq) return;
    st.ok = !x.error; st.rows = x.error ? [] : (x.data || []);
    if (x.error) q('alert').innerHTML = `<div class="notice">${missing(x.error) ? '대기 수급자는 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 저장됩니다.' : '불러오지 못했습니다: ' + esc(x.error.message)}</div>`;
    render();
  }
  const view = () => W.withQueue(st.rows).map(r => ({ ...r, age: W.age(r.data || {}, today()), receiver: empName(r.data?.receiver_id) }));
  function render() {
    const all = view(), list = W.filter(all, { from: q('from').value, to: q('to').value, status: q('status').value, q: q('q').value });
    const fu = W.followUps(all, today()), live = all.filter(r => r.queue).length;
    if (st.ok) q('alert').innerHTML = `<span class="muted">대기·상담중 ${live}명</span>${fu.length ? ` <span class="chip warn">오늘까지 연락할 분 ${fu.length}명: ${fu.map(r => esc(r.data?.name || r.data?.applicant)).join(', ')}</span>` : ''}`;
    q('body').innerHTML = list.map((r, i) => { const d = r.data || {}; return `<tr><td>${i + 1}</td><td><span class="badge">${esc(d.status)}</span></td><td>${r.queue || ''}</td><td>${esc(r.record_date)}</td><td>${esc(r.receiver)}</td><td>${esc(d.applicant || '')}${d.relation ? ` (${esc(d.relation)})` : ''}</td><td>${esc(d.phone || '')}</td><td><b>${esc(d.name || '')}</b>${d.recipient_id ? ' <span class="chip ok">수급자 등록됨</span>' : ''}</td><td>${esc(d.gender || '')}</td><td>${r.age ?? ''}</td><td>${esc(d.service || '')}</td><td>${esc(d.grade || '')}</td><td>${esc(d.address || '')}</td><td>${esc(d.memo || '')}</td><td>${d.next_contact ? `<span class="${d.next_contact <= today() && r.queue ? 'chip warn' : ''}">${esc(d.next_contact)}</span>` : ''}</td><td style="white-space:nowrap"><button class="btn secondary" data-ed="${r.id}">수정</button>${!d.recipient_id && d.status !== '취소' ? ` <button class="btn secondary" data-mv="${r.id}">수급자로 옮기기</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="16" class="muted">조건에 맞는 대기자가 없습니다.</td></tr>';
    q('body').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => openForm(st.rows.find(r => r.id === b.dataset.ed)));
    q('body').querySelectorAll('[data-mv]').forEach(b => b.onclick = () => move(st.rows.find(r => r.id === b.dataset.mv)));
  }
  function openForm(row) {
    if (!st.ok) return alert('데이터베이스 준비가 안 되어 저장할 수 없습니다.');
    st.edit = row || null; const d = row?.data || {}, f = q('form'); f.hidden = false;
    const inp = (k, l, t = 'text', ex = '') => `<label>${l}<input data-f="${k}" type="${t}" value="${esc(d[k] ?? '')}" ${ex}></label>`;
    f.innerHTML = `<div class="sectionTitle" style="font-size:16px">${row ? '대기자 수정' : '대기자 등록'}</div><div class="form" style="margin-top:8px">
      <label>접수일<input data-f="received_on" type="date" value="${esc(row?.record_date || today())}"></label><label>상태<select data-f="status">${opts(W.STATUS, d.status || '대기')}</select></label><label>접수자<select data-f="receiver_id">${empOpts(d.receiver_id)}</select></label>
      ${inp('applicant', '신청자 이름', 'text', 'maxlength="50"')}${inp('relation', '수급자와 관계', 'text', 'maxlength="20" placeholder="예: 아들, 딸, 본인"')}${inp('phone', '신청자 연락처', 'text', 'maxlength="30"')}
      ${inp('name', '수급자 이름', 'text', 'maxlength="50"')}<label>성별<select data-f="gender">${opts(['남', '여'], d.gender)}</select></label>${inp('birth_date', '생년월일(아는 경우)', 'date')}${inp('age', '나이(생년월일 모를 때)', 'number', 'min="1" max="120"')}
      <label>희망 서비스<select data-f="service">${opts(W.SERVICES, d.service)}</select></label><label>장기요양등급<select data-f="grade">${opts(W.GRADES, d.grade)}</select></label>${inp('recipient_phone', '수급자 연락처', 'text', 'maxlength="30"')}
      <label style="grid-column:1/-1">주소<input data-f="address" maxlength="200" value="${esc(d.address || '')}"></label>
      <label style="grid-column:1/-1">참고 (돌봄 필요 정도·희망 요일 등 — 진단명·주민등록번호는 적지 마세요)<input data-f="memo" maxlength="300" value="${esc(d.memo || '')}"></label>
      <label style="grid-column:1/-1">상담 내용<textarea data-f="consult" rows="3" maxlength="1000" style="display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit">${esc(d.consult || '')}</textarea></label>
      ${inp('next_contact', '다음 연락일', 'date')}${inp('note', '비고', 'text', 'maxlength="200"')}</div>
      <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><button class="btn primary" data-f-save>저장</button><button class="btn secondary" data-f-cancel>닫기</button>${row ? '<button class="btn danger" data-f-del>삭제</button>' : ''}<span class="muted" data-f-msg></span></div>`;
    f.querySelector('[data-f-cancel]').onclick = () => { f.hidden = true; st.edit = null; };
    const del = f.querySelector('[data-f-del]'); if (del) del.onclick = async () => { if (!confirm('이 대기자 기록을 지울까요?')) return; const x = await sb.from('resident_care_records').delete().eq('id', row.id).eq('company_id', companyId).select('id'); if (x.error || !x.data?.length) return alert('삭제하지 못했습니다.'); f.hidden = true; load(true); };
    f.querySelector('[data-f-save]').onclick = async () => {
      const v = {}; f.querySelectorAll('[data-f]').forEach(i => { v[i.dataset.f] = i.value.trim(); });
      const m = f.querySelector('[data-f-msg]'), e = W.validate(v, today()); if (e.length) return (m.textContent = e.join(' '));
      const { received_on, ...data } = v; Object.keys(data).forEach(k => { if (data[k] === '') delete data[k]; }); if (d.recipient_id) data.recipient_id = d.recipient_id;
      m.textContent = '저장 중…';
      const x = row ? await sb.from('resident_care_records').update({ record_date: received_on, data }).eq('id', row.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TK, record_date: received_on, data }).select('id');
      if (x.error || !x.data?.length) return (m.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      f.hidden = true; st.edit = null; load(true);
    };
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function move(row) {
    const d = row?.data || {};
    if (!String(d.name || '').trim()) return alert('수급자 이름을 먼저 적어 주세요. [수정]에서 넣을 수 있습니다.');
    if (!confirm(`${d.name} 님을 수급자 목록에 '대기' 상태로 넣을까요?\n등급·인정번호·계약일은 [수급자] 화면에서 이어서 적어 주세요.`)) return;
    const x = await sb.from('recipients').insert({ ...W.toRecipient(d), company_id: companyId }).select('id');
    if (x.error || !x.data?.length) return alert('수급자로 옮기지 못했습니다: ' + (x.error?.message || '수정 권한(소유자·관리자·검토자)을 확인해 주세요.'));
    await sb.from('resident_care_records').update({ data: { ...d, status: '이용확정', recipient_id: x.data[0].id } }).eq('id', row.id).eq('company_id', companyId);
    await load(true); window.careReload?.();
    if (confirm('수급자 목록에 넣었습니다. 지금 [수급자] 화면으로 갈까요?')) document.querySelector(`.nav[data-view="${d.service === '시설(요양원)' ? 'residents' : 'recipients'}"]`)?.click();
  }
  q('new').onclick = () => openForm(null);
  q('print').onclick = () => { const list = W.filter(view(), { from: q('from').value, to: q('to').value, status: q('status').value, q: q('q').value }); const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); const org = (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || ''; w.document.write(W.printList(list, org, `${q('from').value} ~ ${q('to').value}`, today())); w.document.close(); };
  window.renderWaitlist = () => load(false);
  document.querySelector('.nav[data-view="waitlist"]')?.addEventListener('click', () => load(true));
  if (typeof companyId !== 'undefined' && companyId) load(false); else setTimeout(() => { if (typeof companyId !== 'undefined' && companyId && st.company !== companyId) load(false); }, 1500);
})();
