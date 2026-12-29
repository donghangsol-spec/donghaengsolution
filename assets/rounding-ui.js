// 복지사 업무수행(라운딩) 일정 화면
(function () {
  'use strict';
  const R = window.DHRounding, root = document.getElementById('roRoot'); if (!R || !root) return;
  const TK = 'hc_round', TA = 'hc_sw_assign', pad = x => String(x).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const emps = () => (typeof employees !== 'undefined' ? employees : []);
  const empName = id => emps().find(e => e.id === id)?.name || '';
  const isSw = e => /사회복지|관리|센터장|팀장|간호/.test(e.job_type || '');
  const swList = cur => emps().filter(e => (e.status !== '퇴사' && isSw(e)) || e.id === cur);
  const swOpts = (cur, blank) => `<option value="">${blank || '-'}</option>` + swList(cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}${e.job_type ? ' (' + esc(e.job_type) + ')' : ''}</option>`).join('');
  const canWrite = () => ['owner', 'admin', 'reviewer', 'staff'].includes(typeof role !== 'undefined' ? role : '');
  const st = { ym: today().slice(0, 7), recs: [], sched: [], rounds: [], logs: [], assign: {}, assignRec: {}, sw: '', edit: null, sug: [] };
  root.innerHTML = `<style>#roRoot .roWrap{display:grid;grid-template-columns:minmax(300px,380px) 1fr;gap:13px}@media(max-width:1000px){#roRoot .roWrap{grid-template-columns:1fr}}#roRoot .roCal td{vertical-align:top;height:84px;width:14%;cursor:pointer;font-size:12px;padding:3px}#roRoot .roCal td.empty{background:#f8fafc;cursor:default}#roRoot .roEv{border-radius:5px;padding:2px 4px;margin-top:2px;color:#fff;cursor:pointer}#roRoot .dot{display:inline-block;width:9px;height:9px;border-radius:50%}#roRoot td.sun .dn{color:#dc2626}#roRoot td.sat .dn{color:#2563eb}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">복지사 업무수행(라운딩) 일정</div><div class="muted">수급자마다 담당 사회복지사를 정하고, 요양보호사가 급여를 제공하는 시간에 맞춰 방문 일정을 잡습니다. 방문 후 [업무수행일지 작성]을 누르면 날짜·시간이 채워진 일지가 열립니다.</div></div>
<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><input type="month" data-h="ym" style="width:auto"><select data-h="sw" style="width:auto"></select><button class="btn secondary" type="button" data-h="sug">이번 달 자동 추천</button><button class="btn secondary" type="button" data-h="print">출력</button></div></div>
<div data-h="legend" class="muted" style="margin-top:6px"></div></div>
<div class="card" data-h="sugBox" hidden style="margin-top:13px"></div>
<div class="card" data-h="form" hidden style="margin-top:13px"></div>
<div class="roWrap" style="margin-top:13px"><div class="card"><div class="tablewrap"><table><thead><tr><th>현황</th><th>수급자명</th><th>등급</th><th>담당 복지사</th><th>일정</th></tr></thead><tbody data-h="list"></tbody></table></div><div class="muted" data-h="sum" style="margin-top:6px"></div></div>
<div class="card"><div class="tablewrap"><table class="roCal"><thead><tr>${'일월화수목금토'.split('').map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody data-h="cal"></tbody></table></div></div></div>`;
  const q = k => root.querySelector(`[data-h="${k}"]`);
  q('ym').value = st.ym;
  q('ym').onchange = e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.ym = e.target.value; st.sug = []; q('sugBox').hidden = true; load(); } };
  q('sw').onchange = e => { st.sw = e.target.value; draw(); };
  q('legend').innerHTML = Object.values(R.STATE).map(([t, c]) => `<span style="margin-right:10px"><span class="dot" style="background:${c}"></span> ${t}</span>`).join('');
  async function load() {
    if (typeof sb === 'undefined' || !companyId) return;
    const ym = st.ym, from = ym + '-01', last = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate(), to = `${ym}-${pad(last)}`;
    const [r, s, x, a] = await Promise.all([sb.from('recipients').select('*').eq('company_id', companyId).order('name'),
      sb.from('care_schedules').select('*').eq('company_id', companyId).gte('service_date', from).lte('service_date', to).limit(20000),
      sb.from('resident_care_records').select('id,recipient_id,record_date,template_key,data').eq('company_id', companyId).in('template_key', [TK, 'hc_visit_log']).gte('record_date', from).lte('record_date', to).limit(20000),
      sb.from('resident_care_records').select('id,recipient_id,data,created_at').eq('company_id', companyId).eq('template_key', TA).limit(5000)]);
    if (r.error || s.error || x.error) { q('list').innerHTML = `<tr><td colspan="5" class="muted">불러오지 못했습니다: ${esc((r.error || s.error || x.error).message)}</td></tr>`; return; }
    st.recs = (r.data || []).filter(z => z.care_setting !== '시설' && ['이용중', '대기'].includes(z.status));
    st.sched = s.data || [];
    st.rounds = (x.data || []).filter(z => z.template_key === TK).map(z => ({ id: z.id, recipient_id: z.recipient_id, date: z.record_date, ...(z.data || {}) }));
    st.logs = (x.data || []).filter(z => z.template_key === 'hc_visit_log');
    st.assign = {}; st.assignRec = {};
    (a.data || []).sort((p, z) => String(p.created_at).localeCompare(String(z.created_at))).forEach(z => { st.assign[z.recipient_id] = z.data?.sw_id || ''; st.assignRec[z.recipient_id] = z; });
    st.recs.forEach(z => { if (!(z.id in st.assign) && z.social_worker_id) st.assign[z.id] = z.social_worker_id; });
    draw();
  }
  function draw() {
    q('sw').innerHTML = swOpts(st.sw, '전체 복지사');
    const t = today(), recs = st.recs.filter(r => !st.sw || st.assign[r.id] === st.sw);
    const cnt = {};
    q('list').innerHTML = recs.map(r => { const s = R.status(r, st.rounds, st.logs, st.ym, t), c = R.STATE[s.state]; cnt[s.state] = (cnt[s.state] || 0) + 1;
      return `<tr><td title="${c[0]}"><span class="dot" style="background:${c[1]}"></span></td><td><a href="#" data-new="${r.id}">${esc(r.name)}</a></td><td>${esc(r.care_grade || '')}</td><td>${canWrite() ? `<select data-as="${r.id}" style="width:auto;padding:3px">${swOpts(st.assign[r.id] || '')}</select>` : esc(empName(st.assign[r.id]))}</td><td>${s.rounds.map(x => `<a href="#" data-ed="${x.id}">${x.date.slice(8)}일</a>`).join(' ') || '-'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">재가 수급자(이용중)가 없습니다.</td></tr>';
    q('sum').innerHTML = `전체 ${recs.length}명 · ` + Object.entries(R.STATE).map(([k, [n, c]]) => `<span style="color:${c}">${n} ${cnt[k] || 0}</span>`).join(' · ');
    const p = st.ym.split('-').map(Number), first = new Date(p[0], p[1] - 1, 1).getDay(), last = new Date(p[0], p[1], 0).getDate(), cells = [];
    for (let i = 0; i < first; i++) cells.push(null); for (let d = 1; d <= last; d++) cells.push(d); while (cells.length % 7) cells.push(null);
    const shown = st.rounds.filter(x => !st.sw || x.sw_id === st.sw), rn = id => st.recs.find(r => r.id === id)?.name || '(종료·시설 수급자)';
    let html = ''; for (let w = 0; w < cells.length; w += 7) html += '<tr>' + cells.slice(w, w + 7).map((d, i) => { if (!d) return '<td class="empty"></td>'; const date = `${st.ym}-${pad(d)}`;
      const ev = shown.filter(x => x.date === date).sort((a, b) => a.start.localeCompare(b.start)).map(x => { const ok = R.written(x, st.logs), c = ok ? R.STATE.done[1] : date < t ? R.STATE.late[1] : R.STATE.plan[1];
        return `<div class="roEv" data-ed="${x.id}" style="background:${c}">${esc(x.start)} ${esc(rn(x.recipient_id))}<br>${esc(empName(x.sw_id))}${ok ? ' ✓' : ''}</div>`; }).join('');
      return `<td class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}" data-day="${date}"><div class="dn">${d}</div>${ev}</td>`; }).join('') + '</tr>';
    q('cal').innerHTML = html;
    root.querySelectorAll('[data-new]').forEach(a => a.onclick = e => { e.preventDefault(); openForm({ recipient_id: a.dataset.new, sw_id: st.assign[a.dataset.new] || st.sw || '', date: st.ym === t.slice(0, 7) ? t : st.ym + '-01' }); });
    root.querySelectorAll('[data-ed]').forEach(a => a.onclick = e => { e.preventDefault(); e.stopPropagation(); openForm(st.rounds.find(x => x.id === a.dataset.ed)); });
    root.querySelectorAll('[data-day]').forEach(td => td.onclick = () => openForm({ date: td.dataset.day, sw_id: st.sw || '' }));
    root.querySelectorAll('[data-as]').forEach(s => s.onchange = () => saveAssign(s.dataset.as, s.value));
  }
  async function saveAssign(rid, sw) {
    const old = st.assignRec[rid], data = { sw_id: sw || null };
    const x = old ? await sb.from('resident_care_records').update({ data }).eq('id', old.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: rid, template_key: TA, record_date: today(), data }).select('*');
    if (x.error || !x.data?.length) { alert('담당 복지사를 저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.')); return load(); }
    st.assignRec[rid] = x.data[0]; st.assign[rid] = sw; draw();
  }
  function openForm(v) {
    st.edit = v; const f = q('form'); f.hidden = false;
    const recOpts = '<option value="">-</option>' + st.recs.map(r => `<option value="${r.id}"${r.id === v.recipient_id ? ' selected' : ''}>${esc(r.name)} ${esc(r.care_grade || '')}</option>`).join('');
    f.innerHTML = `<div class="sectionTitle">복지사 업무수행(라운딩) 일정 ${v.id ? '수정' : '등록'}</div>
<div class="form" style="margin-top:8px"><label>사회복지사 *<select data-f="sw_id">${swOpts(v.sw_id || '')}</select></label><label>수급자 *<select data-f="recipient_id">${recOpts}</select></label><label>방문일 *<input type="date" data-f="date" value="${esc(v.date || '')}"></label><label>방문 시작 *<input type="time" data-f="start" value="${esc(v.start || '')}"></label><label>방문 끝 *<input type="time" data-f="end" value="${esc(v.end || '')}"></label></div>
<div style="margin-top:8px"><b>그날 급여시간:</b> <span data-h="win"></span></div><div style="margin-top:4px"><b>업무수행일지:</b> <span data-h="wr"></span></div>
<div data-h="warns" style="margin-top:6px;color:#b45309"></div>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${canWrite() ? '<button class="btn" type="button" data-b="save">저장</button>' : ''}${v.id && canWrite() ? '<button class="btn secondary" type="button" data-b="del">삭제</button>' : ''}<button class="btn secondary" type="button" data-b="log">업무수행일지 작성</button><button class="btn secondary" type="button" data-b="close">닫기</button><span class="muted" data-h="fmsg"></span></div>`;
    const val = () => { const o = { id: v.id }; f.querySelectorAll('[data-f]').forEach(e => { o[e.dataset.f] = e.value; }); return o; };
    const refresh = () => { const o = val(), win = o.recipient_id && o.date ? R.careWindows(st.sched, o.recipient_id, o.date) : [];
      f.querySelector('[data-h="win"]').innerHTML = !o.recipient_id || !o.date ? '<span class="muted">수급자와 방문일을 고르세요.</span>' : win.length ? win.map(w => `${esc(w.start)}~${esc(w.end)} ${esc(w.type)} (${esc(empName(w.caregiver_id) || '보호사 미지정')}) <button class="btn secondary" type="button" style="padding:2px 6px" data-fill="${w.start}|${w.end}">이 시간에 30분</button>`).join('<br>') : '<span style="color:#dc2626">당일 등록된 급여일정이 없습니다.</span>';
      const ok = o.recipient_id && o.date && R.written({ recipient_id: o.recipient_id, date: o.date }, st.logs);
      f.querySelector('[data-h="wr"]').innerHTML = ok ? '<b style="color:#16a34a">작성됨</b>' : '<span style="color:#dc2626">미작성</span>';
      const c = o.sw_id && o.recipient_id && o.date && o.start && o.end ? R.check(o, st.sched, st.rounds) : null;
      f.querySelector('[data-h="warns"]').innerHTML = c ? (c.error ? esc(c.error) : c.warns.map(w => '⚠ ' + esc(w)).join('<br>')) : '';
      f.querySelectorAll('[data-fill]').forEach(b => b.onclick = () => { const [s, e] = b.dataset.fill.split('|'), a = R.toMin(s) + 30, z = Math.min(a + 30, R.toMin(e)), h = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`; f.querySelector('[data-f="start"]').value = h(Math.min(a, z - 20 < R.toMin(s) ? R.toMin(s) : a)); f.querySelector('[data-f="end"]').value = h(z); refresh(); }); };
    f.querySelectorAll('[data-f]').forEach(e => e.onchange = () => { if (e.dataset.f === 'recipient_id' && !f.querySelector('[data-f="sw_id"]').value && st.assign[e.value]) f.querySelector('[data-f="sw_id"]').value = st.assign[e.value]; refresh(); });
    refresh();
    const msg = t => { f.querySelector('[data-h="fmsg"]').textContent = t; };
    f.querySelector('[data-b="close"]').onclick = () => { f.hidden = true; st.edit = null; };
    f.querySelector('[data-b="log"]').onclick = () => { const o = val(); if (!o.recipient_id) return msg('수급자를 먼저 고르세요.'); document.querySelector('.nav[data-view="hcvisits"]')?.click(); window.hvOpenNew?.(o.recipient_id, { date: o.date, start: o.start, end: o.end, staff_id: o.sw_id }); };
    const sv = f.querySelector('[data-b="save"]'); if (sv) sv.onclick = async () => {
      const o = val(), c = R.check(o, st.sched, st.rounds); if (c.error) return msg(c.error);
      if (c.warns.length && !confirm(c.warns.join('\n') + '\n\n그래도 저장할까요?')) return;
      const data = { sw_id: o.sw_id, start: o.start, end: o.end };
      const x = o.id ? await sb.from('resident_care_records').update({ recipient_id: o.recipient_id, record_date: o.date, data }).eq('id', o.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: o.recipient_id, template_key: TK, record_date: o.date, data }).select('id');
      if (x.error || !x.data?.length) return msg('저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      if (!st.assign[o.recipient_id]) await saveAssign(o.recipient_id, o.sw_id);
      f.hidden = true; await load();
    };
    const dl = f.querySelector('[data-b="del"]'); if (dl) dl.onclick = async () => { if (!confirm('이 라운딩 일정을 삭제할까요?')) return; const x = await sb.from('resident_care_records').delete().eq('id', v.id).eq('company_id', companyId).select('id'); if (x.error) return msg('삭제하지 못했습니다: ' + x.error.message); f.hidden = true; await load(); };
    f.scrollIntoView({ block: 'nearest' });
  }
  q('sug').onclick = () => {
    const recs = st.recs.filter(r => !st.sw || st.assign[r.id] === st.sw), t = today(), b = q('sugBox');
    st.sug = R.suggest(recs, st.assign, st.sched, st.rounds, st.ym, st.ym > t.slice(0, 7) ? st.ym + '-01' : t);
    const noSw = recs.filter(r => !st.assign[r.id]).length, rn = id => st.recs.find(r => r.id === id)?.name || '';
    b.hidden = false;
    b.innerHTML = `<div class="sectionTitle">자동 추천 (${st.sug.length}건)</div><div class="muted">이번 달 라운딩이 없는 수급자에게, 담당 복지사로 급여일정 중 가장 빠른 날의 급여시간 안 30분을 추천합니다. 같은 복지사 시간이 겹치지 않게 잡습니다.${noSw ? ` 담당 복지사가 없는 수급자 ${noSw}명은 빠졌습니다.` : ''}</div>
${st.sug.length ? `<div class="tablewrap" style="margin-top:6px"><table><thead><tr><th><input type="checkbox" data-h="all" checked style="width:auto"></th><th>수급자</th><th>복지사</th><th>방문일</th><th>방문시간</th></tr></thead><tbody>${st.sug.map((x, i) => `<tr><td><input type="checkbox" data-sg="${i}" checked style="width:auto"></td><td>${esc(rn(x.recipient_id))}</td><td>${esc(empName(x.sw_id))}</td><td>${x.date}</td><td>${x.start}~${x.end}</td></tr>`).join('')}</tbody></table></div>
<div style="display:flex;gap:6px;margin-top:8px">${canWrite() ? '<button class="btn" type="button" data-h="sgSave">선택한 일정 저장</button>' : ''}<button class="btn secondary" type="button" data-h="sgClose">닫기</button><span class="muted" data-h="sgMsg"></span></div>` : '<div style="margin-top:6px">추천할 일정이 없습니다. (이미 일정이 있거나, 남은 급여일정이 없거나, 담당 복지사가 없습니다.)</div><button class="btn secondary" type="button" data-h="sgClose" style="margin-top:6px">닫기</button>'}`;
    b.querySelector('[data-h="sgClose"]').onclick = () => { b.hidden = true; };
    const all = b.querySelector('[data-h="all"]'); if (all) all.onchange = () => b.querySelectorAll('[data-sg]').forEach(c => { c.checked = all.checked; });
    const s = b.querySelector('[data-h="sgSave"]'); if (s) s.onclick = async () => {
      const pick = [...b.querySelectorAll('[data-sg]:checked')].map(c => st.sug[+c.dataset.sg]); if (!pick.length) return;
      const x = await sb.from('resident_care_records').insert(pick.map(p => ({ company_id: companyId, recipient_id: p.recipient_id, template_key: TK, record_date: p.date, data: { sw_id: p.sw_id, start: p.start, end: p.end } }))).select('id');
      if (x.error) return (b.querySelector('[data-h="sgMsg"]').textContent = '저장하지 못했습니다: ' + x.error.message);
      b.hidden = true; await load();
    };
  };
  q('print').onclick = () => {
    const rn = id => st.recs.find(r => r.id === id)?.name || '', w = window.open('', '_blank'); if (!w) return alert('팝업이 막혔습니다. 팝업을 허용해 주세요.');
    const list = st.rounds.filter(x => !st.sw || x.sw_id === st.sw).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    w.document.write(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>라운딩 일정 ${st.ym}</title><style>body{font-family:'Malgun Gothic',sans-serif;margin:20px;font-size:12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:5px;text-align:center}th{background:#eee}@media print{button{display:none}}</style></head><body><button onclick="print()">인쇄</button><h2 style="text-align:center">복지사 업무수행(라운딩) 일정 · ${st.ym}${st.sw ? ' · ' + esc(empName(st.sw)) : ''}</h2><table><tr><th>방문일</th><th>방문시간</th><th>수급자</th><th>사회복지사</th><th>그날 급여시간</th><th>업무수행일지</th></tr>${list.map(x => `<tr><td>${x.date}</td><td>${esc(x.start)}~${esc(x.end)}</td><td>${esc(rn(x.recipient_id))}</td><td>${esc(empName(x.sw_id))}</td><td>${R.careWindows(st.sched, x.recipient_id, x.date).map(c => c.start + '~' + c.end).join(', ') || '-'}</td><td>${R.written(x, st.logs) ? '작성' : '미작성'}</td></tr>`).join('') || '<tr><td colspan="6">일정이 없습니다.</td></tr>'}</table></body></html>`);
    w.document.close();
  };
  window.renderRounding = () => { if (document.getElementById('rounding')?.classList.contains('active')) load(); };
  document.querySelector('.nav[data-view="rounding"]')?.addEventListener('click', load);
  setTimeout(() => { if (document.getElementById('rounding')?.classList.contains('active')) load(); }, 1200);
})();
