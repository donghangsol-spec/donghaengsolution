// 전체 기초평가 현황 화면
(function () {
  'use strict';
  const B = window.DHAssessBoard, TE = 'hc_result_eval';
  if (!B || !document.getElementById('abRoot')) return;
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const opts = (list, cur) => '<option value="">-</option>' + list.map(v => `<option${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
  const empName = id => (typeof employees !== 'undefined' ? employees : []).find(e => e.id === id)?.name || '';
  const empOpts = cur => '<option value="">-</option>' + (typeof employees !== 'undefined' ? employees : []).filter(e => e.status !== '퇴사' || e.id === cur).map(e => `<option value="${e.id}"${e.id === cur ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
  const st = { company: null, year: today().slice(0, 4), recs: [], profiles: {}, src: {}, evalRows: [], seq: 0, ok: true };
  const root = document.getElementById('abRoot');
  root.innerHTML = `<style>#abRoot td.ab{min-width:96px;font-size:12px;vertical-align:top;cursor:pointer}#abRoot td.ab:hover{background:#f1f5f9}#abRoot td.ab.miss{background:#fef2f2;color:#b91c1c;font-weight:800;text-align:center;vertical-align:middle}#abRoot td.ab.na{color:#94a3b8;text-align:center;vertical-align:middle;cursor:default}#abRoot th{font-size:12px;text-align:center}#abRoot td:nth-child(-n+5){white-space:nowrap}#abRoot .cnt{color:#dc2626;font-size:11px;display:block}</style>
  <div class="card"><div class="toolbar"><div><div class="sectionTitle">전체 기초평가 현황 (재가)</div><div class="muted">수급자 전체의 낙상·욕창·인지(반기 1회), 욕구사정·급여제공계획서(연 1회), 급여 변경, 급여제공 결과평가(반기 1회)를 한 표로 봅니다. 빨간 칸은 해야 하는데 아직 안 한 것입니다. 칸을 누르면 입력 화면으로 갑니다.</div></div>
  <div class="toolbar"><button class="btn secondary" data-a="prev">◀</button><b data-a="year"></b><button class="btn secondary" data-a="next">▶</button></div></div>
  <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><select data-a="status" style="width:auto"><option value="이용중">이용중</option><option value="">전체 상태</option><option>대기</option><option>중지</option><option>종료</option></select><select data-a="group" style="width:auto"></select><input data-a="q" placeholder="이름 검색" style="width:160px"><span class="muted" data-a="sum"></span></div></div>
  <div class="card" data-a="evalform" hidden style="margin-top:13px"></div>
  <div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead data-a="head"></thead><tbody data-a="body"></tbody></table></div></div>`;
  const q = k => root.querySelector(`[data-a="${k}"]`);
  ['status', 'group', 'q'].forEach(k => q(k).addEventListener('input', render));
  q('prev').onclick = () => { st.year = String(Number(st.year) - 1); load(true); };
  q('next').onclick = () => { st.year = String(Number(st.year) + 1); load(true); };
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId) return render();
    st.company = companyId; const my = ++st.seq, y = st.year, from = `${Number(y) - 1}-01-01`, to = `${y}-12-31`;
    q('body').innerHTML = '<tr><td class="muted">불러오는 중…</td></tr>';
    const [r, x, p] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', companyId).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', companyId).in('template_key', ['hc_basic_assess', 'hc_needs_assess', 'rc_change_reason', TE, 'rc_profile']).limit(20000),
      sb.from('homecare_plans').select('id,recipient_id,written_on,period_start,period_end').eq('company_id', companyId).gte('written_on', from).lte('written_on', to).limit(5000)]);
    if (my !== st.seq) return;
    st.ok = !x.error;
    st.recs = (r.data || []).filter(z => (z.care_setting || '재가') !== '시설');
    const rows = (x.data || []).filter(z => z.template_key === 'rc_profile' || (z.record_date >= from && z.record_date <= to));
    st.profiles = {}; rows.filter(z => z.template_key === 'rc_profile').forEach(z => { st.profiles[z.recipient_id] = z.data || {}; });
    const pick = k => rows.filter(z => z.template_key === k).map(z => ({ ...(z.data || {}), id: z.id, recipient_id: z.recipient_id, date: z.record_date }));
    st.evalRows = rows.filter(z => z.template_key === TE);
    st.src = { assess: pick('hc_basic_assess'), needs: pick('hc_needs_assess'), changes: pick('rc_change_reason'), evals: pick(TE), plans: (p.data || []).map(z => ({ ...z, date: z.written_on })) };
    const groups = [...new Set(Object.values(st.profiles).map(z => z.care_group).filter(Boolean))].sort(), cur = q('group').value;
    q('group').innerHTML = '<option value="">전체 케어그룹</option>' + groups.map(g => `<option>${esc(g)}</option>`).join(''); q('group').value = groups.includes(cur) ? cur : '';
    render();
  }
  function render() {
    q('year').textContent = `${st.year}년`;
    const s = q('status').value, g = q('group').value, name = q('q').value.trim();
    const recs = st.recs.filter(r => (!s || r.status === s) && (!g || st.profiles[r.id]?.care_group === g) && (!name || r.name.includes(name)));
    const res = B.build(recs, st.src, st.year, today(), r => st.profiles[r.id]?.service_start_date || r.contract_start);
    const groups = []; B.COLS.forEach(c => { const l = groups[groups.length - 1]; if (l && l.g === c.group) l.n++; else groups.push({ g: c.group, n: 1, c }); });
    q('head').innerHTML = `<tr><th rowspan="2">번호</th><th rowspan="2">상태</th><th rowspan="2">이름</th><th rowspan="2">케어그룹</th><th rowspan="2">급여개시일</th>${groups.map(x => x.n === 1 ? `<th rowspan="2">${esc(x.g)}${res.counts[x.c.key] ? `<span class="cnt">미작성 ${res.counts[x.c.key]}명</span>` : ''}</th>` : `<th colspan="${x.n}">${esc(x.g)}</th>`).join('')}</tr><tr>${B.COLS.filter(c => groups.find(x => x.g === c.group).n > 1).map(c => `<th>${c.half === 1 ? '상반기' : '하반기'}${res.counts[c.key] ? `<span class="cnt">미작성 ${res.counts[c.key]}명</span>` : ''}</th>`).join('')}</tr>`;
    q('sum').textContent = `${recs.length}명 · 미작성 합계 ${Object.values(res.counts).reduce((a, b) => a + b, 0)}건`;
    q('body').innerHTML = res.rows.map((row, i) => `<tr><td>${i + 1}</td><td>${esc(row.rec.status)}</td><td><b>${esc(row.rec.name)}</b></td><td>${esc(st.profiles[row.rec.id]?.care_group || '')}</td><td>${esc(row.start || '')}</td>${B.COLS.map(c => { const x = row.cells[c.key]; if (x.hit) return `<td class="ab" data-c="${c.key}" data-r="${row.rec.id}"><div class="muted">${esc(x.hit.date)}${x.hit.assessor || x.hit.writer_id ? ' · ' + esc(empName(x.hit.assessor || x.hit.writer_id)) : ''}</div>${esc(B.cellText(c, x.hit))}${x.hit.level === '고위험' || x.hit.replan ? ' <span class="chip bad">확인</span>' : ''}</td>`; if (x.missing) return `<td class="ab miss" data-c="${c.key}" data-r="${row.rec.id}">입력하기</td>`; return `<td class="ab ${x.due || c.optional ? '' : 'na'}" ${x.due || c.optional ? `data-c="${c.key}" data-r="${row.rec.id}"` : ''}>${c.optional ? '<span class="muted">필요할 때</span>' : x.due ? '' : '-'}</td>`; }).join('')}</tr>`).join('') || '<tr><td colspan="16" class="muted">수급자가 없습니다.</td></tr>';
    q('body').querySelectorAll('[data-c]').forEach(td => td.onclick = () => {
      const c = B.COLS.find(z => z.key === td.dataset.c), rid = td.dataset.r;
      if (c.eval) return openEval(rid, c.half);
      if (c.key === 'change') { document.querySelector('.nav[data-view="recipients"]')?.click(); return setTimeout(() => window.rcOpenDetail?.(rid), 600); }
      document.querySelector(`.nav[data-view="${c.view}"]`)?.click();
    });
  }
  function openEval(rid, half) {
    const rec = st.recs.find(r => r.id === rid), [from, to] = B.range(st.year, half);
    const ex = st.evalRows.filter(z => z.recipient_id === rid && z.record_date >= from && z.record_date <= to).sort((a, b) => b.record_date.localeCompare(a.record_date))[0];
    const d = ex?.data || {}, f = q('evalform'); f.hidden = false;
    const def = ex?.record_date || (today() >= from && today() <= to ? today() : to);
    f.innerHTML = `<div class="sectionTitle" style="font-size:16px">${esc(rec?.name)} · ${st.year}년 ${half === 1 ? '상반기' : '하반기'} 급여제공 결과평가</div><div class="muted">급여제공계획에 따라 서비스를 준 결과, 목표를 얼마나 이뤘는지와 수급자·보호자 만족도를 평가합니다.</div>
      <div class="form" style="margin-top:8px"><label>평가일<input type="date" data-e="date" value="${esc(def)}"></label><label>평가자<select data-e="writer_id">${empOpts(d.writer_id)}</select></label><label>목표 달성<select data-e="goal">${opts(B.GOAL, d.goal)}</select></label><label>만족도<select data-e="sat">${opts(B.SAT, d.sat)}</select></label>
      <label style="grid-column:1/-1">평가 내용<textarea data-e="content" rows="3" maxlength="1000" style="display:block;width:100%;padding:7px;border:1px solid #cbd5e1;border-radius:7px;font:inherit" placeholder="계획한 서비스를 받으며 달라진 점 (진단명은 적지 마세요)">${esc(d.content || '')}</textarea></label>
      <label style="grid-column:1/-1">수급자·보호자 의견<input data-e="opinion" maxlength="300" value="${esc(d.opinion || '')}"></label><label style="grid-column:1/-1">향후 계획<input data-e="next" maxlength="300" value="${esc(d.next || '')}"></label>
      <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-e="replan" style="width:auto;margin:0" ${d.replan ? 'checked' : ''}> 급여제공계획서 다시 작성 필요</label></div>
      <div class="toolbar" style="justify-content:flex-start;margin-top:8px"><button class="btn primary" data-e-save>저장</button>${ex ? '<button class="btn secondary" data-e-print>출력</button><button class="btn danger" data-e-del>삭제</button>' : ''}<button class="btn secondary" data-e-close>닫기</button><span class="muted" data-e-msg></span></div>`;
    const g = k => f.querySelector(`[data-e="${k}"]`), msg = f.querySelector('[data-e-msg]');
    f.querySelector('[data-e-close]').onclick = () => { f.hidden = true; };
    const pr = f.querySelector('[data-e-print]'); if (pr) pr.onclick = () => { const w = window.open('', '_blank'); if (!w) return alert('팝업이 막혀 있습니다. 팝업을 허용해 주세요.'); const org = (typeof companies !== 'undefined' && companies.find?.(c => c.id === companyId)?.name) || ''; w.document.write(B.evalSheet({ ...d, date: ex.record_date }, rec, org, empName(d.writer_id))); w.document.close(); };
    const del = f.querySelector('[data-e-del]'); if (del) del.onclick = async () => { if (!confirm('이 결과평가를 지울까요?')) return; const x = await sb.from('resident_care_records').delete().eq('id', ex.id).eq('company_id', companyId).select('id'); if (x.error || !x.data?.length) return alert('삭제하지 못했습니다.'); f.hidden = true; load(true); };
    f.querySelector('[data-e-save]').onclick = async () => {
      const v = { date: g('date').value, writer_id: g('writer_id').value, goal: g('goal').value, sat: g('sat').value, content: g('content').value.trim(), opinion: g('opinion').value.trim(), next: g('next').value.trim(), replan: g('replan').checked };
      const e = B.validateEval(v); if (v.date && (v.date < from || v.date > to)) e.push(`평가일은 ${from} ~ ${to} 사이여야 합니다.`);
      if (e.length) return (msg.textContent = e.join(' '));
      const { date, ...data } = v; data.period = `${from} ~ ${to}`; if (!data.writer_id) delete data.writer_id; msg.textContent = '저장 중…';
      const x = ex ? await sb.from('resident_care_records').update({ record_date: date, data }).eq('id', ex.id).eq('company_id', companyId).select('id') : await sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: rid, template_key: TE, record_date: date, data }).select('id');
      if (x.error || !x.data?.length) return (msg.textContent = '저장하지 못했습니다: ' + (x.error?.message || '권한을 확인해 주세요.'));
      f.hidden = true; load(true);
    };
    f.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  window.renderAssessBoard = () => load(false);
  document.querySelector('.nav[data-view="assessboard"]')?.addEventListener('click', () => load(true));
  if (typeof companyId !== 'undefined' && companyId) load(false); else setTimeout(() => { if (typeof companyId !== 'undefined' && companyId && st.company !== companyId) load(false); }, 1500);
})();
