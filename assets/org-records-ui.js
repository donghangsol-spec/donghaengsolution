// 요양원 4단계 화면: 기관운영 기록 (점검대장·직원교육·회의록·고충처리 등)
// next.html 전역(sb, companyId, companies, employees, role, $, esc)을 사용합니다.
(function () {
  'use strict';
  const O = window.DHOrgRecords;
  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const can = rs => rs.includes(role);
  const empName = id => employees.find(e => e.id === id)?.name || '';
  const activeEmps = keep => employees.filter(e => e.status !== '퇴사' || (keep || []).includes(e.id));
  const st = { seq: 0, company: null, ready: null, year: Number(today().slice(0, 4)), records: [], cat: '전체', onlyDue: false, tpl: null, editing: null, month: today().slice(0, 7) };

  $('#orRoot').innerHTML = `<style>
#orgrecords .orTabs{display:flex;gap:6px;flex-wrap:wrap}#orgrecords .orTabs button.on{background:var(--accent);color:#fff;border-color:var(--accent)}
#orgrecords .orGrid{display:grid;grid-template-columns:300px 1fr;gap:13px;align-items:start;margin-top:13px}#orgrecords .orGrid>*{min-width:0}
#orgrecords .orItem{display:flex;justify-content:space-between;gap:6px;align-items:center;width:100%;text-align:left;border:1px solid var(--line);background:#fff;border-radius:9px;padding:8px 9px;margin-top:6px;cursor:pointer;font:inherit}
#orgrecords .orItem.on{border-color:var(--accent);background:#ecfdf5}#orgrecords .orItem small{display:block;color:var(--muted);font-size:11px}
#orgrecords .orChk{display:grid;grid-template-columns:1fr auto;gap:6px 10px;align-items:center;border-bottom:1px dashed var(--line);padding:6px 0}
#orgrecords .orChk .rd{display:flex;gap:4px}#orgrecords .orChk .rd label{display:inline-flex;gap:3px;align-items:center;border:1px solid var(--line);border-radius:7px;padding:3px 7px;font-size:12px;cursor:pointer}
#orgrecords .orChk .rd input{width:auto;margin:0}#orgrecords .orChk .nt{grid-column:1/-1}#orgrecords .orChk .nt input{width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:7px}
#orgrecords textarea{display:block;width:100%;padding:8px;border:1px solid #cbd5e1;border-radius:7px;font:inherit;resize:vertical;margin-top:4px}
#orgrecords .orAtt{display:flex;flex-wrap:wrap;gap:4px 12px;max-height:150px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:8px}#orgrecords .orAtt label{display:inline-flex;gap:4px;align-items:center;font-size:13px}#orgrecords .orAtt input{width:auto;margin:0}
@media(max-width:980px){#orgrecords .orGrid{grid-template-columns:1fr}#orList{max-height:300px;overflow:auto}}
</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">기관운영 기록</div><div class="muted">점검대장·직원교육·회의록·고충처리를 양식대로 남기고, 작성 주기에 맞게 빠진 것을 알려 줍니다. 결재칸이 있는 A4로 출력됩니다.</div></div><div class="toolbar"><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="orOnlyDue" type="checkbox" style="width:auto;margin:0"> 미작성만 보기</label><select id="orYear" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px"></select></div></div>
<div class="orTabs" id="orTabs" style="margin-top:8px"></div><div id="orSum" class="muted" style="margin-top:8px"></div></div>
<div class="orGrid"><div class="card" id="orList"></div>
<div><div class="card" id="orEmpty"><div class="muted">왼쪽에서 양식을 고르세요. 빨간 표시는 이번 주기에 아직 작성하지 않은 양식입니다.</div></div>
<div id="orPanel" hidden><div class="card"><div class="toolbar"><div><div class="sectionTitle" id="orTitle"></div><div class="muted" id="orSub"></div></div><div class="toolbar"><input id="orMonth" type="month" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px"><button id="orPrint" class="btn secondary" type="button">출력</button><button id="orNew" class="btn primary" type="button">새 기록</button></div></div>
<div class="tablewrap" style="margin-top:8px"><table><thead><tr><th>일자</th><th>내용</th><th>작성자</th><th></th></tr></thead><tbody id="orRecs"></tbody></table></div></div>
<div class="card" id="orForm" hidden style="margin-top:13px"><div class="sectionTitle" id="orFormTitle" style="font-size:16px"></div>
<div class="form" style="margin-top:8px"><label>일자<input id="orDate" type="date"></label><label>작성자<select id="orWriter"></select></label><label style="grid-column:span 2">제목 (선택)<input id="orTitleIn" maxlength="100"></label></div>
<div id="orAttBox" style="margin-top:10px"><div class="toolbar" style="justify-content:space-between"><b>참석자</b><span><button id="orAttAll" class="btn secondary" type="button">전체 선택</button> <button id="orAttNone" class="btn secondary" type="button">전체 해제</button></span></div><div id="orAtt" class="orAtt" style="margin-top:6px"></div></div>
<div id="orItems" style="margin-top:10px"></div><div id="orFields" class="form" style="margin-top:10px"></div>
<label style="display:block;margin-top:10px;font-weight:700">비고 (주민등록번호·진단명은 적지 마세요)<textarea id="orMemo" maxlength="1000" rows="2"></textarea></label>
<div class="toolbar" style="margin-top:10px;justify-content:flex-start"><button id="orSave" class="btn primary" type="button">저장</button><button id="orCancel" class="btn secondary" type="button">닫기</button><button id="orDel" class="btn secondary" type="button" style="color:var(--bad)" hidden>삭제</button><span id="orMsg" class="muted"></span></div></div></div></div></div>`;

  const notice = show => { const n = document.querySelector('.orNotice'); n.hidden = !show; if (show) n.innerHTML = '<b>데이터베이스 준비가 필요합니다.</b> 관리자가 Supabase SQL Editor(프로젝트 rcyqwyrzpqbqhyurwhpy)에서 <b>요양원_4단계_DB적용.sql</b>을 한 번 실행하면 쓸 수 있습니다.'; };
  const thisYear = Number(today().slice(0, 4));
  $('#orYear').innerHTML = [thisYear, thisYear - 1, thisYear - 2].map(y => `<option value="${y}">${y}년</option>`).join('');
  $('#orYear').onchange = e => { st.year = Number(e.target.value); st.month = st.year === thisYear ? today().slice(0, 7) : `${st.year}-12`; load(true); };
  $('#orOnlyDue').onchange = e => { st.onlyDue = e.target.checked; renderList(); };

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq;
    if (st.company !== cid) { st.tpl = null; st.editing = null; }
    st.company = cid;
    const { data, error } = await sb.from('org_operation_records').select('*').eq('company_id', cid).gte('record_date', `${st.year}-01-01`).lte('record_date', `${st.year}-12-31`).order('record_date', { ascending: false }).limit(10000);
    if (my !== st.seq || cid !== companyId) return;
    if (error) { st.ready = false; notice(missing(error)); if (!missing(error)) alert('기관운영 기록을 불러오지 못했습니다: ' + error.message); return render(); }
    st.records = data || []; st.ready = true; notice(false);
    render();
  }
  window.renderOrgRecords = () => load(st.company !== companyId);
  document.querySelector('.nav[data-view="orgrecords"]')?.addEventListener('click', () => load(true));

  const refDate = () => (st.year === thisYear ? today() : `${st.year}-12-31`);
  function render() { renderTabs(); renderList(); renderPanel(); }
  function renderTabs() {
    const sum = st.ready === true ? O.summary(st.records, refDate()) : [];
    const due = c => sum.filter(x => (c === '전체' || x.template.cat === c) && x.status === 'missing').length;
    $('#orTabs').innerHTML = ['전체', ...O.CATS].map(c => `<button class="btn secondary${c === st.cat ? ' on' : ''}" type="button" data-c="${esc(c)}">${esc(c)}${due(c) ? ` <span class="chip bad" style="margin-left:4px">${due(c)}</span>` : ''}</button>`).join('');
    $('#orTabs').querySelectorAll('button').forEach(b => b.onclick = () => { st.cat = b.dataset.c; render(); });
    $('#orSum').textContent = st.ready === true ? `${st.year}년 기록 ${st.records.length}건 · 이번 주기 미작성 양식 ${due('전체')}개` : '';
  }
  function renderList() {
    if (st.ready !== true) { $('#orList').innerHTML = `<div class="muted">${st.ready === false ? '데이터베이스 준비 후 사용할 수 있습니다.' : '불러오는 중…'}</div>`; return; }
    const sum = O.summary(st.records, refDate()).filter(x => (st.cat === '전체' || x.template.cat === st.cat) && (!st.onlyDue || x.status === 'missing' || x.status === 'soon'));
    $('#orList').innerHTML = sum.length ? sum.map(x => { const c = x.status === 'done' ? 'ok' : x.status === 'missing' ? 'bad' : x.status === 'soon' ? 'warn' : ''; return `<button type="button" class="orItem${x.template.key === st.tpl ? ' on' : ''}" data-k="${x.template.key}"><span><b>${esc(x.template.name)}</b><small>${esc(x.template.cat)} · ${O.FREQ[x.template.freq]}${x.last ? ' · 최근 ' + esc(x.last.slice(5)) : ''}</small></span><span class="chip ${c}" style="white-space:nowrap">${esc(x.label)}</span></button>`; }).join('') : '<div class="muted">해당하는 양식이 없습니다.</div>';
    $('#orList').querySelectorAll('.orItem').forEach(b => b.onclick = () => { st.tpl = b.dataset.k; st.editing = null; renderList(); renderPanel(); });
  }

  // ───────── 양식 화면 ─────────
  const tpl = () => O.byKey[st.tpl];
  const usesMonth = t => ['daily', 'weekly', 'monthly'].includes(t.freq) || t.freq === 'event';
  function periodRecords(t) {
    const mine = st.records.filter(r => r.template_key === t.key);
    return usesMonth(t) ? mine.filter(r => String(r.record_date).startsWith(st.month)) : mine;
  }
  function brief(t, r) {
    const d = r.data || {};
    if (t.kind === 'check') { const v = Object.values(d.items || {}); const x = v.filter(a => a === 'X').length; return `${v.filter(a => a === 'O').length}개 적합${x ? ` · <b style="color:var(--bad)">부적합 ${x}</b>` : ''}`; }
    const first = (t.fields || []).map(f => d.fields?.[f.key]).find(v => v !== '' && v != null);
    return esc(r.title || String(first ?? d.memo ?? '').slice(0, 40)) + ((r.attendees || []).length ? ` · 참석 ${r.attendees.length}명` : '');
  }
  function renderPanel() {
    const t = tpl();
    $('#orEmpty').hidden = !!t || st.ready !== true; $('#orPanel').hidden = !t || st.ready !== true;
    if (!t || st.ready !== true) return;
    const s = O.dueStatus(t, st.records, refDate());
    $('#orTitle').textContent = t.name;
    $('#orSub').textContent = `${t.cat} · 작성 주기 ${O.FREQ[t.freq]} · ${s.label}${s.missing?.length && s.missing.length <= 10 ? ' (' + s.missing.map(d => +d.slice(8)).join(', ') + '일)' : ''}`;
    $('#orMonth').hidden = !usesMonth(t);
    if (!st.month.startsWith(String(st.year))) st.month = `${st.year}-${st.year === thisYear ? today().slice(5, 7) : '12'}`;
    $('#orMonth').value = st.month;
    const list = periodRecords(t);
    $('#orRecs').innerHTML = list.length ? list.map(r => `<tr><td>${esc(String(r.record_date))}</td><td>${brief(t, r)}</td><td>${esc(empName(r.writer_id))}</td><td><button class="btn secondary" type="button" data-id="${r.id}">열기</button></td></tr>`).join('') : `<tr><td colspan="4" class="muted">${usesMonth(t) ? '이 달' : `${st.year}년`} 기록이 없습니다.</td></tr>`;
    $('#orRecs').querySelectorAll('button[data-id]').forEach(b => b.onclick = () => openForm(st.records.find(r => r.id === b.dataset.id)));
    if (st.editing === null) $('#orForm').hidden = true;
  }
  $('#orMonth').onchange = e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.month = e.target.value; renderPanel(); } };

  function openForm(rec) {
    const t = tpl();
    st.editing = rec ? rec.id : 'new';
    const d = rec?.data || {};
    $('#orForm').hidden = false;
    $('#orFormTitle').textContent = rec ? `${t.name} · ${rec.record_date} 기록 수정` : `${t.name} · 새 기록`;
    $('#orDate').value = rec ? String(rec.record_date) : (st.year === thisYear ? today() : `${st.year}-12-31`);
    $('#orWriter').innerHTML = '<option value="">-</option>' + activeEmps([rec?.writer_id]).map(e => `<option value="${e.id}"${e.id === rec?.writer_id ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
    $('#orTitleIn').value = rec?.title || '';
    $('#orAttBox').hidden = !t.attendees;
    const att = new Set(rec?.attendees || []);
    $('#orAtt').innerHTML = activeEmps(rec?.attendees).map(e => `<label><input type="checkbox" value="${e.id}"${att.has(e.id) ? ' checked' : ''}> ${esc(e.name)}</label>`).join('') || '<span class="muted">등록된 직원이 없습니다.</span>';
    $('#orItems').innerHTML = t.kind === 'check' ? `<b>점검 항목</b><div class="muted" style="font-size:12px">○ 적합 · ✕ 부적합(조치 내용 적기) · - 해당 없음</div>` + t.items.map(([k, label], i) => { const v = d.items?.[k] || ''; return `<div class="orChk" data-k="${k}"><span>${i + 1}. ${esc(label)}</span><span class="rd">${[['O', '○'], ['X', '✕'], ['NA', '-']].map(([val, sym]) => `<label><input type="radio" name="or_${k}" value="${val}"${v === val ? ' checked' : ''}> ${sym}</label>`).join('')}</span><span class="nt"${v === 'X' ? '' : ' hidden'}><input maxlength="200" placeholder="부적합 조치 내용" value="${esc(d.notes?.[k] || '')}"></span></div>`; }).join('') + `<div class="toolbar" style="margin-top:6px;justify-content:flex-start"><button id="orAllO" class="btn secondary" type="button">모두 ○로</button></div>` : '';
    $('#orItems').querySelectorAll('.orChk').forEach(row => row.querySelectorAll('input[type=radio]').forEach(inp => inp.onchange = () => { row.querySelector('.nt').hidden = inp.value !== 'X'; }));
    $('#orAllO') && ($('#orAllO').onclick = () => $('#orItems').querySelectorAll('.orChk').forEach(row => { row.querySelector('input[value="O"]').checked = true; row.querySelector('.nt').hidden = true; }));
    $('#orFields').innerHTML = (t.fields || []).map(f => { const v = d.fields?.[f.key] ?? ''; const wide = f.type === 'textarea' ? ' style="grid-column:1/-1"' : '';
      const input = f.type === 'textarea' ? `<textarea data-f="${f.key}" maxlength="2000" rows="3">${esc(v)}</textarea>` : f.type === 'select' ? `<select data-f="${f.key}"><option value="">-</option>${f.options.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : `<input data-f="${f.key}" type="${f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'}" maxlength="200" value="${esc(v)}"${f.ph ? ` placeholder="${esc(f.ph)}"` : ''}>`;
      return `<label${wide}>${esc(f.label)}${input}</label>`; }).join('');
    $('#orMemo').value = d.memo || '';
    $('#orDel').hidden = !rec || !can(['owner', 'admin', 'reviewer']);
    $('#orMsg').textContent = '';
    $('#orForm').scrollIntoView({ block: 'start' });
  }
  $('#orNew').onclick = () => openForm(null);
  $('#orCancel').onclick = () => { st.editing = null; $('#orForm').hidden = true; };
  $('#orAttAll').onclick = () => $('#orAtt').querySelectorAll('input').forEach(i => { i.checked = true; });
  $('#orAttNone').onclick = () => $('#orAtt').querySelectorAll('input').forEach(i => { i.checked = false; });

  function collect() {
    const t = tpl(), data = {};
    if (t.kind === 'check') {
      data.items = {}; data.notes = {};
      $('#orItems').querySelectorAll('.orChk').forEach(row => { const k = row.dataset.k, v = row.querySelector('input[type=radio]:checked')?.value || ''; if (v) data.items[k] = v; const n = row.querySelector('.nt input').value.trim(); if (v === 'X' && n) data.notes[k] = n; });
    }
    if ((t.fields || []).length) { data.fields = {}; $('#orFields').querySelectorAll('[data-f]').forEach(el => { const v = el.value.trim(); if (v !== '') data.fields[el.dataset.f] = el.type === 'number' ? Number(v) : v; }); }
    const memo = $('#orMemo').value.trim(); if (memo) data.memo = memo;
    return { record_date: $('#orDate').value, title: $('#orTitleIn').value.trim() || null, writer_id: $('#orWriter').value || null, attendees: t.attendees ? [...$('#orAtt').querySelectorAll('input:checked')].map(i => i.value) : [], data };
  }
  $('#orSave').onclick = async () => {
    const t = tpl(), rec = collect(), bad = O.validate(t, rec);
    if (bad) return ($('#orMsg').textContent = bad);
    if (rec.record_date > today()) return ($('#orMsg').textContent = '앞으로의 날짜로는 기록할 수 없습니다.');
    if (t.kind === 'check' && Object.values(rec.data.items).includes('X') && !Object.keys(rec.data.notes).length && !rec.data.memo) return ($('#orMsg').textContent = '✕(부적합) 항목은 조치 내용을 적어 주세요.');
    if (t.freq === 'daily' && st.editing === 'new' && st.records.some(r => r.template_key === t.key && String(r.record_date) === rec.record_date) && !confirm('이 날 기록이 이미 있습니다. 하나 더 추가할까요?')) return;
    $('#orSave').disabled = true; $('#orMsg').textContent = '저장 중…';
    const q = st.editing !== 'new' ? sb.from('org_operation_records').update(rec).eq('id', st.editing).eq('company_id', companyId).select('*') : sb.from('org_operation_records').insert({ ...rec, company_id: companyId, template_key: t.key }).select('*');
    const { data, error } = await q;
    $('#orSave').disabled = false;
    if (error) return ($('#orMsg').textContent = '저장하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#orMsg').textContent = '저장 권한이 없습니다.');
    const keepYear = String(data[0].record_date).startsWith(String(st.year));
    st.records = st.records.filter(r => r.id !== data[0].id).concat(keepYear ? data : []).sort((a, b) => String(b.record_date).localeCompare(String(a.record_date)));
    st.editing = null; $('#orForm').hidden = true;
    if (usesMonth(t)) st.month = String(data[0].record_date).slice(0, 7);
    render();
    $('#orSub').textContent += ' · 저장했습니다.';
  };
  $('#orDel').onclick = async () => {
    if (st.editing === 'new' || !confirm('이 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
    const { data, error } = await sb.from('org_operation_records').delete().eq('id', st.editing).eq('company_id', companyId).select('id');
    if (error) return ($('#orMsg').textContent = '삭제하지 못했습니다: ' + error.message);
    if (!data?.length) return ($('#orMsg').textContent = '삭제 권한이 없습니다.');
    st.records = st.records.filter(r => r.id !== st.editing); st.editing = null; render();
  };

  $('#orPrint').onclick = () => {
    const t = tpl(), list = periodRecords(t), co = companies.find(c => c.id === companyId) || {};
    const w = window.open('', '_blank');
    if (!w) return ($('#orSub').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(O.buildPrint({ template: t, records: list, nameOf: empName, facilityName: co.name || '', period: usesMonth(t) ? st.month : `${st.year}년` })); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };

  load();
})();
