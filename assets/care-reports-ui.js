// 요양원 6단계 화면: 보고서·현황 (급여기록지 월별 집계)
(function () {
  'use strict';
  const R = window.DHCareReports;
  const pad = n => String(n).padStart(2, '0');
  const thisYm = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
  const lastDay = ym => { const [y, m] = ym.split('-').map(Number); return `${ym}-${pad(new Date(y, m, 0).getDate())}`; };
  const missing = e => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
  const st = { seq: 0, company: null, ready: null, ym: thisYm(), key: 'targets', residents: [], records: [] };
  const LIST = [{ key: 'targets', name: '관찰 대상자 명단' }, ...R.REPORTS.map(r => ({ key: r.key, name: r.name }))];
  $('#rpRoot').innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">보고서·현황</div><div class="muted">급여기록지에 입력한 내용을 한 달 단위로 모아 봅니다. 색칠된 줄은 확인이 필요한 분입니다.</div></div>
<div class="toolbar"><input id="rpYm" type="month" style="padding:8px;border:1px solid #cbd5e1;border-radius:7px"><button id="rpPrint" class="btn secondary" type="button">출력 (A4 가로)</button></div></div>
<div class="toolbar" id="rpTabs" style="margin-top:8px;justify-content:flex-start;flex-wrap:wrap"></div></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" id="rpTitle" style="font-size:16px"></div><div class="tablewrap" style="margin-top:8px" id="rpBody"></div><div class="muted" id="rpNote" style="margin-top:8px"></div></div>`;

  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    if (!force && st.company === companyId && st.ready !== null) return render();
    const cid = companyId, my = ++st.seq, ym = st.ym; st.company = cid;
    const [r, d] = await Promise.all([
      sb.from('recipients').select('id,name,room,care_setting,admission_date,discharge_date').eq('company_id', cid).eq('care_setting', '시설').order('name'),
      sb.from('facility_daily_records').select('*').eq('company_id', cid).gte('record_date', `${ym}-01`).lte('record_date', lastDay(ym)).limit(20000)
    ]);
    if (my !== st.seq || cid !== companyId) return;
    const err = r.error || d.error;
    if (err) { st.ready = false; $('#rpBody').innerHTML = `<div class="muted">${missing(err) ? '급여기록지(2단계) DB 적용 후 사용할 수 있습니다.' : '불러오지 못했습니다: ' + esc(err.message)}</div>`; return; }
    st.residents = r.data || []; st.records = d.data || []; st.ready = true; render();
  }
  window.renderCareReports = () => load(st.company !== companyId);
  document.querySelector('.nav[data-view="carereports"]')?.addEventListener('click', () => load(true));
  $('#rpYm').onchange = e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.ym = e.target.value; load(true); } };

  function render() {
    $('#rpYm').value = st.ym;
    $('#rpTabs').innerHTML = LIST.map(x => `<button class="btn secondary" type="button" data-k="${x.key}" style="${x.key === st.key ? 'background:var(--accent);color:#fff;border-color:var(--accent)' : ''}">${esc(x.name)}</button>`).join('');
    $('#rpTabs').querySelectorAll('button').forEach(b => b.onclick = () => { st.key = b.dataset.k; render(); });
    if (st.ready !== true) return;
    const rep = R.build(st.key, st.residents, st.records, st.ym);
    $('#rpTitle').textContent = `${rep.name} · ${st.ym}`;
    if (rep.groups) $('#rpBody').innerHTML = `<table><tbody>${Object.entries(rep.groups).map(([g, list]) => `<tr><th style="width:30%;text-align:left">${esc(g)}</th><td>${list.length ? esc(list.join(', ')) : '<span class="muted">없음</span>'}</td></tr>`).join('')}</tbody></table>`;
    else $('#rpBody').innerHTML = `<table><thead><tr>${rep.cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rep.rows.map(r => `<tr${r.warn ? ' style="background:#fff7ed"' : ''}>${r.cells.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${rep.cols.length}" class="muted">이 달 급여기록지 기록이 없습니다.</td></tr>`}</tbody></table>`;
    $('#rpNote').textContent = `${st.ym} 급여기록지 ${st.records.length}건을 집계했습니다.`;
  }
  $('#rpPrint').onclick = () => {
    if (st.ready !== true) return;
    const co = companies.find(c => c.id === companyId) || {}, w = window.open('', '_blank');
    if (!w) return ($('#rpNote').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(R.printHtml(R.build(st.key, st.residents, st.records, st.ym), co.name, st.ym)); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
