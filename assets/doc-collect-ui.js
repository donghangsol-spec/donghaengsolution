// 재가 수급자 서류 월별 취합·회수 현황 화면
(function () {
  'use strict';
  const C = window.DHDocCollect, TK = 'hc_doc_collect';
  const KEYS = ['hc_visit_log', 'hc_status_change', 'hc_manual_record', 'hc_record_provide', 'hc_daycare_contract', TK];
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === '42703' || /does not exist|schema cache/i.test(e.message || ''));
  const inp = 'padding:6px;border:1px solid #cbd5e1;border-radius:7px';
  const st = { seq: 0, company: null, ready: null, month: prevMonth(), recs: [], recsAll: [], rows: [], plans: [], sched: {}, onlyMiss: false, saving: {} };

  $('#dccRoot').innerHTML = `<style>#doccollect td.ck{text-align:center}#doccollect td.ck input{width:18px;height:18px;margin:0}#doccollect .reason{width:100%;min-width:110px;padding:5px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;font-size:13px}</style>
<div class="card"><div class="toolbar"><div><div class="sectionTitle">수급자 서류 취합·회수 (재가)</div><div class="muted">매달 업무수행일지·급여제공기록지·상태변화기록지를 회수하고, 빠진 서류가 없는지 회수현황표로 확인한 뒤 개인별 수급자 서류철에 보관합니다. 사이트에 기록한 것은 자동으로 ○가 되고, 종이 서류는 회수하면 체크하세요.</div></div>
<div class="toolbar"><label class="muted">월 <input id="dccMonth" type="month" style="${inp}"></label><label class="muted" style="display:inline-flex;gap:5px;align-items:center"><input id="dccMiss" type="checkbox" style="width:auto;margin:0"> 빠진 것 있는 분만</label><button id="dccPrint" class="btn secondary" type="button">회수현황표 출력</button></div></div>
<div id="dccSum" class="muted" style="margin-top:6px"></div><div class="notice dccNotice" hidden style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>수급자</th><th>업무수행일지</th><th>상태변화기록</th><th>수기 작성분</th><th>제공대장</th><th>계획서</th>${C.CHECKS.map(([, l]) => `<th style="font-size:12px">${esc(l.replace(/\(.*\)/, ''))}</th>`).join('')}<th>미방문 사유·메모</th><th>빠진 것</th></tr></thead><tbody id="dccRows"></tbody></table></div><div id="dccMsg" class="muted" style="margin-top:6px"></div></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">계약서류 보관 확인 (신규·갱신·재계약 때)</div><div class="muted" style="margin-top:4px">이용계약서·변경계약서·동의서·장기요양인정서·개인별장기요양이용계획서, 위험도평가지·욕구사정기록지·급여제공계획서·업무수행일지는 수급자 [급여제공계획(재가)] 화면의 ‘업무 흐름’ 체크리스트로 확인하고 개인별 서류철에 보관하세요.</div></div>`;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, m = st.month, from = m + '-01', to = C.lastDay(m);
    st.company = cid;
    const [r, x, p, s] = await Promise.all([
      sb.from('recipients').select('*').eq('company_id', cid).order('name'),
      sb.from('resident_care_records').select('*').eq('company_id', cid).in('template_key', KEYS).gte('record_date', '2000-01-01').lte('record_date', to).order('record_date', { ascending: false }).limit(50000),
      sb.from('homecare_plans').select('recipient_id,written_on').eq('company_id', cid).limit(5000),
      sb.from('care_schedules').select('recipient_id,service_date').eq('company_id', cid).gte('service_date', from).lte('service_date', to).limit(50000)
    ]);
    if (my !== st.seq || cid !== companyId || m !== st.month) return;
    const err = r.error || x.error, n = document.querySelector('.dccNotice');
    if (err) { st.ready = false; n.hidden = false; n.innerHTML = missing(err) ? '<b>데이터베이스 준비가 필요합니다.</b> 요양원 5단계(간호·재활·프로그램) SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + err.message); return render(); }
    n.hidden = true;
    st.recs = (r.data || []).filter(v => v.care_setting !== '시설' && (v.status !== '종료' || (s.data || []).some(q => q.recipient_id === v.id)));
    st.rows = x.data || []; st.plans = p.error ? [] : (p.data || []);
    st.sched = {}; (s.error ? [] : (s.data || [])).forEach(v => { (st.sched[v.recipient_id] = st.sched[v.recipient_id] || []).push(v.service_date); });
    st.ready = true; render();
  }
  window.renderDocCollect = () => load(st.company !== companyId);

  function srcOf(rid) {
    const mine = k => st.rows.filter(v => v.recipient_id === rid && v.template_key === k);
    return { visits: mine('hc_visit_log'), status: mine('hc_status_change'), manuals: mine('hc_manual_record'), provides: mine('hc_record_provide'), plans: st.plans.filter(p => p.recipient_id === rid), check: mine(TK).find(v => v.record_date === st.month + '-01') || null };
  }
  const computed = () => st.recs.map(rec => ({ rec, r: C.rowFor(rec, st.month, srcOf(rec.id), st.sched[rec.id] || []) }));
  function render() {
    $('#dccMonth').value = st.month; $('#dccMiss').checked = st.onlyMiss;
    if (!st.ready) { $('#dccRows').innerHTML = ''; $('#dccSum').textContent = ''; return; }
    const all = computed(), list = all.filter(x => !st.onlyMiss || x.r.miss.length), done = all.filter(x => !x.r.miss.length).length;
    $('#dccSum').innerHTML = `${esc(st.month)} · 수급자 ${all.length}명 중 <b style="color:var(--ok)">완료 ${done}명</b>${all.length - done ? ` · <b style="color:var(--warn)">빠진 서류 있음 ${all.length - done}명</b>` : ''}`;
    const ox = (b, t) => b ? `<span style="color:var(--ok)">○${t ? ' ' + t : ''}</span>` : '<b style="color:var(--bad)">×</b>';
    $('#dccRows').innerHTML = list.length ? list.map(({ rec, r }) => `<tr><td><b>${esc(rec.name)}</b><div class="muted">${esc(rec.primary_service || '')}</div></td>
<td>${r.visit ? ox(true, r.visit + '건') : r.noVisit ? '<span class="muted">사유 기재</span>' : ox(false)}</td><td>${r.statusWeeks ? (r.statusCovered === r.statusWeeks ? ox(true, `${r.statusCovered}/${r.statusWeeks}주`) : `<b style="color:var(--bad)">${r.statusCovered}/${r.statusWeeks}주</b>`) : '<span class="muted">-</span>'}</td>
<td>${r.manuals ? `${r.manuals}건` : '<span class="muted">-</span>'}</td><td>${(st.sched[rec.id] || []).length ? ox(r.provided) : '<span class="muted">-</span>'}</td><td>${ox(r.plan)}</td>
${C.CHECKS.map(([k]) => `<td class="ck">${k === 'manual' && !r.manuals ? '<span class="muted">-</span>' : `<input type="checkbox" data-r="${rec.id}" data-k="${k}"${r.check[k] ? ' checked' : ''}>`}</td>`).join('')}
<td><input class="reason" data-r="${rec.id}" data-k="no_visit_reason" maxlength="60" placeholder="미방문 사유(입원·사망 등)" value="${esc(r.check.no_visit_reason || '')}"><input class="reason" data-r="${rec.id}" data-k="memo" maxlength="100" placeholder="메모" value="${esc(r.check.memo || '')}" style="margin-top:3px"></td>
<td>${r.miss.length ? r.miss.map(m => `<div style="color:var(--warn);font-size:13px">${esc(m)}</div>`).join('') : '<b style="color:var(--ok)">완료</b>'}</td></tr>`).join('') : `<tr><td colspan="${7 + C.CHECKS.length}" class="muted">${st.onlyMiss ? '빠진 서류가 있는 수급자가 없습니다.' : '재가 수급자가 없습니다.'}</td></tr>`;
    $('#dccRows').querySelectorAll('[data-r]').forEach(el => { el.onchange = () => save(el.dataset.r, el.dataset.k, el.type === 'checkbox' ? el.checked : el.value.trim()); });
  }
  async function save(rid, key, val) {
    const cur = st.rows.find(v => v.recipient_id === rid && v.template_key === TK && v.record_date === st.month + '-01'), data = { ...(cur?.data || {}), [key]: val };
    const q = cur ? sb.from('resident_care_records').update({ data }).eq('id', cur.id).eq('company_id', companyId).select('*') : sb.from('resident_care_records').insert({ company_id: companyId, recipient_id: rid, template_key: TK, record_date: st.month + '-01', data }).select('*');
    const { data: out, error } = await q;
    if (error || !out?.length) { $('#dccMsg').textContent = error ? '저장하지 못했습니다: ' + error.message : '저장 권한이 없습니다.'; return render(); }
    st.rows = [out[0], ...st.rows.filter(v => v.id !== out[0].id)]; $('#dccMsg').textContent = '저장했습니다.'; render();
  }
  $('#dccMonth').onchange = () => { if (/^\d{4}-\d{2}$/.test($('#dccMonth').value)) { st.month = $('#dccMonth').value; st.ready = null; load(true); } };
  $('#dccMiss').onchange = () => { st.onlyMiss = $('#dccMiss').checked; render(); };
  $('#dccPrint').onclick = () => {
    const w = window.open('', '_blank'); if (!w) return ($('#dccMsg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(C.buildPrint(computed(), st.month, companies.find(c => c.id === companyId) || {})); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
