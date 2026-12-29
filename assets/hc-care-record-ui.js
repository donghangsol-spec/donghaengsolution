// 급여제공기록(재가) 입력 화면
(function () {
  'use strict';
  const H = window.DHHcCareRecord, root = document.getElementById('hrRoot'); if (!H || !root) return;
  const TK = 'hc_care_record', pad = x => String(x).padStart(2, '0');
  const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const empName = id => (typeof employees !== 'undefined' ? employees : []).find(e => e.id === id)?.name || '';
  const st = { ym: thisMonth(), recs: [], sched: [], records: [], tags: [], sel: null, q: '' };
  root.innerHTML = `<style>#hrRoot .hrWrap{display:grid;grid-template-columns:260px 1fr;gap:13px}@media(max-width:900px){#hrRoot .hrWrap{grid-template-columns:1fr}}#hrRoot .hrList button{display:flex;justify-content:space-between;width:100%;border:0;background:none;padding:8px;border-bottom:1px solid #f1f5f9;cursor:pointer;font:inherit;text-align:left}#hrRoot .hrList button.on{background:#eff6ff;font-weight:800}#hrRoot td input{width:58px;padding:4px}#hrRoot td select{padding:4px}#hrRoot tr.red td{background:#fef2f2}#hrRoot tr.amber td{background:#fffbeb}#hrRoot th{font-size:12px;white-space:nowrap}</style>
    <div class="card"><div class="toolbar"><div><div class="sectionTitle">급여제공기록 (재가 방문요양)</div><div class="muted">일정 한 건마다 실제 제공 시간과 영역별 제공 시간(분), 기능 상태, 실수 횟수를 적습니다. [RFID 대조]에 저장한 공단 태그 시간이 있으면 제공 시간이 자동으로 채워집니다. <span style="background:#fef2f2;padding:1px 6px">빨강</span> 일정·합계가 안 맞음 · <span style="background:#fffbeb;padding:1px 6px">노랑</span> RFID 시간·영역 시간 없음</div></div><label class="muted">월 <input type="month" data-h="ym" style="width:auto"></label></div></div>
    <div class="hrWrap" style="margin-top:13px"><div class="card"><input data-h="q" placeholder="수급자 찾기" style="width:100%"><div class="hrList" data-h="list" style="margin-top:6px"></div></div><div class="card" data-h="main"><div class="muted">왼쪽에서 수급자를 고르세요.</div></div></div>`;
  const q = k => root.querySelector(`[data-h="${k}"]`);
  q('ym').value = st.ym;
  q('ym').onchange = e => { st.ym = e.target.value; load(); };
  q('q').oninput = e => { st.q = e.target.value.trim(); drawList(); };
  async function load() {
    if (typeof sb === 'undefined' || !companyId) return;
    const ym = st.ym, from = ym + '-01', last = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate(), to = `${ym}-${pad(last)}`;
    const [r, s, x, t] = await Promise.all([sb.from('recipients').select('*').eq('company_id', companyId).order('name'),
      sb.from('care_schedules').select('*').eq('company_id', companyId).gte('service_date', from).lte('service_date', to).limit(20000),
      sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TK).gte('record_date', from).lte('record_date', to).limit(20000),
      sb.from('resident_care_records').select('data').eq('company_id', companyId).eq('template_key', 'rfid_import').eq('record_date', from).limit(1)]);
    st.recs = (r.data || []).filter(z => (z.care_setting || '재가') !== '시설');
    st.sched = (s.data || []).filter(z => /방문요양/.test(z.service_type));
    st.records = x.data || []; st.tags = t.data?.[0]?.data?.tags || []; st.err = x.error;
    drawList(); if (st.sel) drawMain();
  }
  const rowsOf = rec => H.rows(st.sched.filter(s => s.recipient_id === rec.id), st.records.filter(z => z.recipient_id === rec.id), st.tags, rec);
  function drawList() {
    const list = st.recs.filter(r => st.sched.some(s => s.recipient_id === r.id) && (!st.q || r.name.includes(st.q)));
    q('list').innerHTML = list.map(r => { const rows = rowsOf(r), done = rows.filter(x => x.record).length, bad = rows.filter(x => H.check(x).some(w => w.level === 'red')).length; return `<button data-id="${r.id}" class="${st.sel === r.id ? 'on' : ''}"><span>${esc(r.name)} <span class="muted">${esc(r.care_grade || '')}</span></span><span class="muted">${done}/${rows.length}${bad ? ' <span style="color:#dc2626">●</span>' : ''}</span></button>`; }).join('') || '<div class="muted">이 달 방문요양 일정이 있는 수급자가 없습니다.</div>';
    q('list').querySelectorAll('[data-id]').forEach(b => b.onclick = () => { st.sel = b.dataset.id; drawList(); drawMain(); });
  }
  function drawMain() {
    const rec = st.recs.find(r => r.id === st.sel); if (!rec) return;
    const rows = rowsOf(rec), opt = (list, cur) => '<option value="">선택</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${v}</option>`).join('');
    q('main').innerHTML = `<div class="toolbar"><div><b>${esc(rec.name)}</b>님 ${st.ym} 급여제공기록(방문요양) <span class="muted">${rows.length}건</span></div><div class="toolbar"><button class="btn secondary" data-a="print">월 기록 출력</button><button class="btn secondary" data-a="reset">초기화</button><button class="btn primary" data-a="save">저장</button></div></div>${st.err ? '<div class="notice">기록 저장은 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.</div>' : ''}
      <div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>일자</th><th>일정</th><th>급여종류</th><th>제공시간</th><th>전송</th>${H.AREAS.map(([, l]) => `<th>${l}(분)</th>`).join('')}${H.FUNCS.map(([, l]) => `<th>${l}</th>`).join('')}<th>대변실수</th><th>소변실수</th><th>확인</th></tr></thead><tbody>${rows.map((r, i) => { const w = H.check(r), lv = w.some(x => x.level === 'red') ? 'red' : w.length ? 'amber' : ''; return `<tr class="${lv}" data-i="${i}"><td>${esc(r.date.slice(5))}</td><td>${esc(r.plan)}<div class="muted">${esc(empName(r.schedule.caregiver_id))}</div></td><td>${esc(r.type)}</td><td style="white-space:nowrap"><input type="time" data-k="start" value="${esc(r.start)}" style="width:92px"> ~ <input type="time" data-k="end" value="${esc(r.end)}" style="width:92px">${r.fromTag ? '<div class="muted">공단 태그</div>' : ''}</td><td><select data-k="send">${opt(H.SEND, r.send)}</select></td>${H.AREAS.map(([k]) => `<td><input type="number" min="0" max="600" data-m="${k}" value="${r.mins[k] ?? ''}"></td>`).join('')}${H.FUNCS.map(([k]) => `<td><select data-k="${k}">${opt(H.LEVELS, r[k])}</select></td>`).join('')}<td><input type="number" min="0" max="30" data-k="stool" value="${r.stool}"></td><td><input type="number" min="0" max="30" data-k="urine" value="${r.urine}"></td><td style="min-width:160px;font-size:12px">${w.map(x => `<div style="color:${x.level === 'red' ? '#b91c1c' : '#92400e'}">${esc(x.text)}</div>`).join('') || '<span class="chip ok">확인</span>'}</td></tr>`; }).join('') || '<tr><td colspan="17" class="muted">이 달 방문요양 일정이 없습니다.</td></tr>'}</tbody></table></div><div class="muted" data-a="msg" style="margin-top:6px"></div>`;
    const read = tr => { const v = { mins: {} }; tr.querySelectorAll('[data-k]').forEach(i => { v[i.dataset.k] = i.value; }); tr.querySelectorAll('[data-m]').forEach(i => { v.mins[i.dataset.m] = i.value; }); return v; };
    q('main').querySelector('[data-a="reset"]').onclick = drawMain;
    q('main').querySelector('[data-a="print"]').onclick = () => { const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); const org = (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || ''; w.document.write(H.monthSheet(rows, rec, st.ym, org, empName)); w.document.close(); };
    q('main').querySelector('[data-a="save"]').onclick = async () => {
      const m = q('main').querySelector('[data-a="msg"]'), errs = [], jobs = [];
      q('main').querySelectorAll('tr[data-i]').forEach(tr => { const r = rows[Number(tr.dataset.i)], v = read(tr), e = H.validate(v); if (e.length) return errs.push(`${r.date.slice(5)}: ${e.join(' ')}`);
        const d = H.data(r, v), empty = !d.start && !d.end && !Object.keys(d.mins).length && !d.f_body && !d.f_meal && !d.f_cog && d.stool == null && d.urine == null; if (empty && !r.record) return;
        if (r.record && JSON.stringify(r.record.data) === JSON.stringify(d)) return;
        jobs.push(r.record ? sb.from('resident_care_records').update({ data: d }).eq('id', r.record.id).eq('company_id', companyId).select('id') : sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: rec.id, template_key: TK, record_date: r.date, data: d }).select('id')); });
      if (errs.length) return (m.textContent = errs.join(' / '));
      if (!jobs.length) return (m.textContent = '바뀐 내용이 없습니다.');
      m.textContent = `${jobs.length}건 저장 중…`; const res = await Promise.all(jobs), fail = res.filter(x => x.error || !x.data?.length);
      m.textContent = fail.length ? `${fail.length}건을 저장하지 못했습니다: ${fail[0].error?.message || '권한을 확인해 주세요.'}` : `${jobs.length}건을 저장했습니다.`;
      await load();
    };
  }
  window.renderHcCareRecord = () => { if (document.getElementById('hcrecord')?.classList.contains('active')) load(); };
  document.querySelector('.nav[data-view="hcrecord"]')?.addEventListener('click', load);
  setTimeout(() => { if (document.getElementById('hcrecord')?.classList.contains('active')) load(); }, 1200);
})();
