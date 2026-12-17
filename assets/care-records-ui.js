// 요양원 5단계 화면: 간호·재활·프로그램·상담 기록
// next.html 전역(sb, companyId, companies, employees, role, $, esc)을 사용합니다.
(function () {
  'use strict';
  const C = window.DHCareRecords, F = window.DHFacility;
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const can = rs => rs.includes(role);
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const st = { seq: 0, company: null, ready: null, ym: today().slice(0, 7), residents: [], records: [], cat: '간호', tpl: null, editing: null, who: '' };
  const resName = id => st.residents.find(r => r.id === id)?.name || '';
  const residentsOn = d => st.residents.filter(r => F.isResident({ ...r, status: r.discharge_date && r.discharge_date < d ? '종료' : '이용중' }, d));
  const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; };
  const refDate = () => (st.ym === today().slice(0, 7) ? today() : lastDay(st.ym));

  $('#crRoot').innerHTML = `<style>
#carerecords .crTabs{display:flex;gap:6px;flex-wrap:wrap}#carerecords .crTabs button.on{background:var(--accent);color:#fff;border-color:var(--accent)}
#carerecords .crGrid{display:grid;grid-template-columns:290px 1fr;gap:13px;align-items:start;margin-top:13px}#carerecords .crGrid>*{min-width:0}
#carerecords .crItem{display:flex;justify-content:space-between;gap:6px;align-items:center;width:100%;text-align:left;border:1px solid var(--line);background:#fff;border-radius:9px;padding:8px 9px;margin-top:6px;cursor:pointer;font:inherit}
#carerecords .crItem.on{border-color:var(--accent);background:#ecfdf5}#carerecords .crItem small{display:block;color:var(--muted);font-size:11px}
#carerecords .crChk{display:flex;justify-content:space-between;gap:8px;align-items:center;border-bottom:1px dashed var(--line);padding:6px 0}#carerecords .crChk .rd{display:flex;gap:4px}
#carerecords .crChk .rd label{display:inline-flex;gap:3px;align-items:center;border:1px solid var(--line);border-radius:7px;padding:3px 7px;font-size:12px;cursor:pointer}#carerecords .crChk input{width:auto;margin:0}
#carerecords textarea{display:block;width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical;margin-top:4px}
#carerecords .crPpl{display:flex;flex-wrap:wrap;gap:4px 12px;max-height:170px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px}#carerecords .crPpl label{display:inline-flex;gap:4px;align-items:center;font-size:13px}#carerecords .crPpl input{width:auto;margin:0}
@media(max-width:980px){#carerecords .crGrid{grid-template-columns:1fr}#crList{max-height:300px;overflow:auto}}
</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">간호·재활·프로그램 기록</div><div class="muted">간호일지, 투약 확인, 욕창·낙상, 입원·외래, 응급상황, 물리·작업치료, 프로그램 일지, 상담일지를 남깁니다. 진단명·약 이름·주민등록번호는 적지 마세요.</div></div><input id="crYm" type="month" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px"></div>
<div class="crTabs" id="crTabs" style="margin-top:8px"></div></div>
<div class="crGrid"><div class="card" id="crList"></div>
<div><div class="card" id="crEmpty"><div class="muted">왼쪽에서 양식을 고르세요.</div></div>
<div id="crPanel" hidden><div class="card"><div class="toolbar"><div><div class="sectionTitle" id="crTitle"></div><div class="muted" id="crSub"></div></div><div class="toolbar"><select id="crWho" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px;max-width:180px"></select><button id="crPrint" class="btn secondary" type="button">출력</button><button id="crNew" class="btn primary" type="button">새 기록</button></div></div>
<div id="crDue" style="margin-top:6px"></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>일자</th><th>대상</th><th>내용</th><th>작성자</th><th></th></tr></thead><tbody id="crRecs"></tbody></table></div></div>
<div class="card" id="crForm" hidden style="margin-top:13px"><div class="sectionTitle" id="crFormTitle" style="font-size:16px"></div>
<div class="form" style="margin-top:8px"><label>일자<input id="crDate" type="date"></label><label>시각 (선택)<input id="crTime" type="time"></label><label id="crResBox">입소자<select id="crRes"></select></label><label>작성자<select id="crWriter"></select></label></div>
<div id="crPplBox" style="margin-top:10px"><div class="toolbar" style="justify-content:space-between"><b>참여한 입소자</b><span><button id="crAll" class="btn secondary" type="button">전체 선택</button> <button id="crNone" class="btn secondary" type="button">전체 해제</button></span></div><div id="crPpl" class="crPpl" style="margin-top:6px"></div>
<label class="muted" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input id="crLink" type="checkbox" checked style="width:auto;margin:0"> 참여자 급여기록지(그날)의 프로그램·기능회복훈련 칸에도 반영</label></div>
<div id="crItems" style="margin-top:10px"></div><div id="crFields" class="form" style="margin-top:10px"></div>
<label style="display:block;margin-top:10px;font-weight:700">비고<textarea id="crMemo" maxlength="1000" rows="2"></textarea></label>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start"><button id="crSave" class="btn primary" type="button">저장</button><button id="crCancel" class="btn secondary" type="button">닫기</button><button id="crDel" class="btn secondary" type="button" style="color:var(--bad)" hidden>삭제</button><span id="crMsg" class="muted"></span></div></div></div></div></div>`;

  const notice = show => { const n = document.querySelector('.crNotice'); n.hidden = !show; if (show) n.innerHTML = '<b>데이터베이스 준비가 필요합니다.</b> 관리자가 Supabase SQL Editor(프로젝트 rcyqwyrzpqbqhyurwhpy)에서 <b>요양원_5단계_DB적용.sql</b>을 한 번 실행하면 쓸 수 있습니다.'; };

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, ym = st.ym;
    if (st.company !== cid) { st.tpl = null; st.editing = null; st.who = ''; }
    st.company = cid;
    const [r, c] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).eq('care_setting', '시설').order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).gte('record_date', `${ym}-01`).lte('record_date', lastDay(ym)).order('record_date', { ascending: false }).limit(5000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || c.error;
    if (err) { st.ready = false; notice(missing(err)); if (!missing(err)) alert('기록을 불러오지 못했습니다: ' + err.message); return render(); }
    st.residents = r.data || []; st.records = c.data || []; st.ready = true; notice(false);
    render();
  }
  window.renderCareRecords = () => load(st.company !== companyId);
  document.querySelector('.nav[data-view="carerecords"]')?.addEventListener('click', () => load(true));
  $('#crYm').onchange = e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.ym = e.target.value; st.editing = null; load(true); } };

  function render() { $('#crYm').value = st.ym; renderTabs(); renderList(); renderPanel(); }
  function renderTabs() {
    const due = c => st.ready === true ? C.TEMPLATES.filter(t => t.cat === c && C.dueStatus(t, st.records, refDate()).status === 'missing').length : 0;
    $('#crTabs').innerHTML = C.CATS.map(c => `<button class="btn secondary${c === st.cat ? ' on' : ''}" type="button" data-c="${esc(c)}">${esc(c)}${due(c) ? ` <span class="chip bad" style="margin-left:4px">${due(c)}</span>` : ''}</button>`).join('');
    $('#crTabs').querySelectorAll('button').forEach(b => b.onclick = () => { st.cat = b.dataset.c; render(); });
  }
  function renderList() {
    if (st.ready !== true) { $('#crList').innerHTML = `<div class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`; return; }
    $('#crList').innerHTML = C.TEMPLATES.filter(t => t.cat === st.cat).map(t => { const s = C.dueStatus(t, st.records, refDate()); const cl = s.status === 'done' ? 'ok' : s.status === 'missing' ? 'bad' : s.status === 'soon' ? 'warn' : ''; return `<button type="button" class="crItem${t.key === st.tpl ? ' on' : ''}" data-k="${t.key}"><span><b>${esc(t.name)}</b><small>${C.SCOPE[t.scope]} · ${C.FREQ[t.freq]}</small></span><span class="chip ${cl}" style="white-space:nowrap">${esc(s.label)}</span></button>`; }).join('');
    $('#crList').querySelectorAll('.crItem').forEach(b => b.onclick = () => { st.tpl = b.dataset.k; st.editing = null; st.who = ''; renderList(); renderPanel(); });
  }

  const tpl = () => C.byKey[st.tpl];
  function brief(t, r) {
    const d = r.data || {};
    if (t.items && Object.keys(d.items || {}).length) { const v = Object.values(d.items); const x = v.filter(a => a === 'X').length; return `${v.filter(a => a === 'O').length}개 ○${x ? ` · ${x}개 ✕` : ''}`; }
    const first = (t.fields || []).map(f => d.fields?.[f.key]).filter(v => v !== '' && v != null).slice(0, 2).join(' · ');
    return esc(String(first || d.memo || '').slice(0, 50));
  }
  function renderPanel() {
    const t = tpl();
    $('#crEmpty').hidden = !!t || st.ready !== true; $('#crPanel').hidden = !t || st.ready !== true;
    if (!t || st.ready !== true) return;
    const s = C.dueStatus(t, st.records, refDate());
    $('#crTitle').textContent = t.name;
    $('#crSub').textContent = `${t.cat} · ${C.SCOPE[t.scope]} · ${C.FREQ[t.freq]} · ${s.label}${s.missing?.length && s.missing.length <= 10 ? ' (' + s.missing.map(d => +d.slice(8)).join(', ') + '일)' : ''}`;
    $('#crWho').hidden = t.scope === 'facility';
    $('#crWho').innerHTML = '<option value="">입소자 전체</option>' + st.residents.map(r => `<option value="${r.id}"${r.id === st.who ? ' selected' : ''}>${esc(r.name)}${r.room ? ' · ' + esc(r.room) : ''}</option>`).join('');
    const dueList = C.residentsDue(t, st.records, residentsOn(refDate()), refDate());
    $('#crDue').innerHTML = dueList.length ? `<span class="chip bad">이번 달 미점검 ${dueList.length}명</span> <span class="muted">${esc(dueList.map(r => r.name).join(', '))}</span>` : '';
    const list = st.records.filter(r => r.template_key === t.key && (!st.who || r.recipient_id === st.who || (r.participants || []).includes(st.who)));
    $('#crRecs').innerHTML = list.length ? list.map(r => `<tr><td>${esc(r.record_date)}${r.record_time ? ' ' + esc(r.record_time) : ''}</td><td>${t.scope === 'resident' ? esc(resName(r.recipient_id)) : t.scope === 'group' ? `${(r.participants || []).length}명` : '-'}</td><td>${brief(t, r)}</td><td>${esc(empName(r.writer_id))}</td><td><button class="btn secondary" type="button" data-id="${r.id}">열기</button></td></tr>`).join('') : `<tr><td colspan="5" class="muted">${st.ym} 기록이 없습니다.</td></tr>`;
    $('#crRecs').querySelectorAll('button[data-id]').forEach(b => b.onclick = () => openForm(st.records.find(r => r.id === b.dataset.id)));
    if (st.editing === null) $('#crForm').hidden = true;
  }
  $('#crWho').onchange = e => { st.who = e.target.value; renderPanel(); };

  function fillPeople(date, chosen) {
    const set = new Set(chosen || []), list = residentsOn(date || today());
    st.residents.filter(r => set.has(r.id) && !list.includes(r)).forEach(r => list.push(r));
    $('#crPpl').innerHTML = list.map(r => `<label><input type="checkbox" value="${r.id}"${set.has(r.id) ? ' checked' : ''}> ${esc(r.name)}</label>`).join('') || '<span class="muted">이 날 입소 중인 분이 없습니다.</span>';
    $('#crRes').innerHTML = '<option value="">-</option>' + list.map(r => `<option value="${r.id}">${esc(r.name)}${r.room ? ' · ' + esc(r.room) : ''}</option>`).join('');
  }
  function openForm(rec) {
    const t = tpl(), d = rec?.data || {};
    st.editing = rec ? rec.id : 'new';
    $('#crForm').hidden = false;
    $('#crFormTitle').textContent = rec ? `${t.name} · ${rec.record_date} 수정` : `${t.name} · 새 기록`;
    $('#crDate').value = rec ? rec.record_date : (st.ym === today().slice(0, 7) ? today() : lastDay(st.ym));
    $('#crTime').value = rec?.record_time || '';
    fillPeople($('#crDate').value, rec?.participants);
    $('#crResBox').hidden = t.scope !== 'resident';
    $('#crRes').value = rec?.recipient_id || st.who || '';
    $('#crPplBox').hidden = t.scope !== 'group';
    $('#crLink').parentElement.hidden = !t.link; $('#crLink').checked = !rec;
    $('#crWriter').innerHTML = '<option value="">-</option>' + employees.filter(e => e.status !== '퇴사' || e.id === rec?.writer_id).map(e => `<option value="${e.id}"${e.id === rec?.writer_id ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
    $('#crItems').innerHTML = (t.items || []).map(([k, label]) => { const v = d.items?.[k] || ''; return `<div class="crChk" data-k="${k}"><span>${esc(label)}</span><span class="rd">${[['O', '○'], ['X', '✕'], ['NA', '-']].map(([val, sym]) => `<label><input type="radio" name="cr_${k}" value="${val}"${v === val ? ' checked' : ''}> ${sym}</label>`).join('')}</span></div>`; }).join('');
    $('#crFields').innerHTML = (t.fields || []).map(f => { const v = d.fields?.[f.key] ?? ''; const wide = f.type === 'textarea' ? ' style="grid-column:1/-1"' : '';
      const input = f.type === 'textarea' ? `<textarea data-f="${f.key}" maxlength="2000" rows="3"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>${esc(v)}</textarea>` : f.type === 'select' ? `<select data-f="${f.key}"><option value="">-</option>${f.options.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : `<input data-f="${f.key}" type="${f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}" maxlength="200" value="${esc(v)}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>`;
      return `<label${wide}>${esc(f.label)}${input}</label>`; }).join('');
    $('#crMemo').value = d.memo || '';
    $('#crDel').hidden = !rec || !can(['owner', 'admin', 'reviewer']);
    $('#crMsg').textContent = '';
    $('#crForm').scrollIntoView({ block: 'start' });
  }
  $('#crNew').onclick = () => openForm(null);
  $('#crCancel').onclick = () => { st.editing = null; $('#crForm').hidden = true; };
  $('#crDate').onchange = () => { const keep = [...$('#crPpl').querySelectorAll('input:checked')].map(i => i.value), res = $('#crRes').value; fillPeople($('#crDate').value, keep); $('#crRes').value = res; };
  $('#crAll').onclick = () => $('#crPpl').querySelectorAll('input').forEach(i => { i.checked = true; });
  $('#crNone').onclick = () => $('#crPpl').querySelectorAll('input').forEach(i => { i.checked = false; });

  function collect() {
    const t = tpl(), data = {};
    if (t.items) { data.items = {}; $('#crItems').querySelectorAll('.crChk').forEach(row => { const v = row.querySelector('input:checked')?.value; if (v) data.items[row.dataset.k] = v; }); }
    if (t.fields) { data.fields = {}; $('#crFields').querySelectorAll('[data-f]').forEach(el => { const v = el.value.trim(); if (v !== '') data.fields[el.dataset.f] = el.type === 'number' ? Number(v) : v; }); }
    const memo = $('#crMemo').value.trim(); if (memo) data.memo = memo;
    return { record_date: $('#crDate').value, record_time: $('#crTime').value || null, recipient_id: t.scope === 'resident' ? ($('#crRes').value || null) : null,
      participants: t.scope === 'group' ? [...$('#crPpl').querySelectorAll('input:checked')].map(i => i.value) : [], writer_id: $('#crWriter').value || null, data };
  }

  async function linkDaily(t, rec) {
    if (!t.link || !$('#crLink').checked || !rec.participants.length) return '';
    const ex = await sb.from('facility_daily_records').select('id,recipient_id,program_name,function_training,cognitive_training').eq('company_id', companyId).eq('record_date', rec.record_date).in('recipient_id', rec.participants);
    if (ex.error) return ' (급여기록지 반영 실패: ' + ex.error.message + ')';
    let ok = 0, fail = 0;
    for (const rid of rec.participants) {
      const cur = (ex.data || []).find(x => x.recipient_id === rid), patch = C.dailyPatch(t, rec, cur);
      if (!patch) continue;
      const q = cur ? sb.from('facility_daily_records').update(patch).eq('id', cur.id).eq('company_id', companyId).select('id') : sb.from('facility_daily_records').insert({ ...patch, company_id: companyId, recipient_id: rid, record_date: rec.record_date }).select('id');
      const { data, error } = await q;
      if (error || !data?.length) fail++; else ok++;
    }
    return ` 급여기록지 ${ok}명 반영${fail ? `, ${fail}명 실패` : ''}.`;
  }

  $('#crSave').onclick = async () => {
    const t = tpl(), rec = collect(), bad = C.validate(t, rec);
    if (bad) return ($('#crMsg').textContent = bad);
    if (rec.record_date > today()) return ($('#crMsg').textContent = '앞으로의 날짜로는 기록할 수 없습니다.');
    if (t.scope === 'facility' && t.freq === 'daily' && st.editing === 'new' && st.records.some(r => r.template_key === t.key && r.record_date === rec.record_date) && !confirm('이 날 기록이 이미 있습니다. 하나 더 추가할까요?')) return;
    $('#crSave').disabled = true; $('#crMsg').textContent = '저장 중…';
    const q = st.editing !== 'new' ? sb.from('resident_care_records').update(rec).eq('id', st.editing).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ ...rec, company_id: companyId, template_key: t.key }).select('*');
    const { data, error } = await q;
    if (error || !data?.length) { $('#crSave').disabled = false; return ($('#crMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.'); }
    const linkMsg = await linkDaily(t, rec);
    $('#crSave').disabled = false;
    st.records = st.records.filter(r => r.id !== data[0].id).concat(data[0].record_date.startsWith(st.ym) ? data : []).sort((a, b) => b.record_date.localeCompare(a.record_date));
    st.editing = null; $('#crForm').hidden = true;
    render();
    $('#crSub').textContent += ' · 저장했습니다.' + linkMsg;
  };
  $('#crDel').onclick = async () => {
    if (st.editing === 'new' || !confirm('이 기록을 삭제할까요? 되돌릴 수 없습니다. (급여기록지에 반영된 프로그램 칸은 그대로 남습니다)')) return;
    const { data, error } = await sb.from('resident_care_records').delete().eq('id', st.editing).eq('company_id', companyId).select('id');
    if (error) return ($('#crMsg').textContent = '삭제하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#crMsg').textContent = '삭제 권한이 없습니다.');
    st.records = st.records.filter(r => r.id !== st.editing); st.editing = null; render();
  };

  $('#crPrint').onclick = () => {
    const t = tpl(), list = st.records.filter(r => r.template_key === t.key && (!st.who || r.recipient_id === st.who || (r.participants || []).includes(st.who)));
    const co = companies.find(c => c.id === companyId) || {};
    const w = window.open('', '_blank');
    if (!w) return ($('#crSub').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(C.buildPrint({ template: t, records: list, nameOf: empName, residentName: resName, facilityName: co.name || '', period: st.ym, residentFilter: st.who ? resName(st.who) : '' })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };

  load();
})();
