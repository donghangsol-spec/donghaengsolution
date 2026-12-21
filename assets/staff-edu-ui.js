// 직원교육 이수 현황 화면(운영규정·급여제공지침·직원 인권침해 대응지침·고충처리지침)
(function () {
  'use strict';
  const S = window.DHStaffEdu, TS = 'staff_edu_setting', LV = { red: 'bad', amber: 'warn', brown: 'warn', info: 'muted' };
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const missing = e => e && (/does not exist|schema cache/i.test(e.message || '') || ['42P01', 'PGRST205'].includes(e.code));
  const st = { key: '', recs: [], setting: null, ok: true };
  const root = $('#seRoot'), q = s => root.querySelector(`[data-se="${s}"]`);
  const ck = (attr, k, l) => `<label style="display:inline-flex;gap:4px;align-items:center;font-size:13px"><input type="checkbox" ${attr}="${k}" style="width:auto;margin:0">${esc(l)}</label>`;
  root.innerHTML = `<div class="card"><div class="toolbar"><div><div class="sectionTitle">직원교육 이수 현황</div><div class="muted">운영규정·급여제공지침(12개 항목)·직원 인권침해 대응지침·고충처리지침을 <b>모든 직원에게 1년에 1번 이상</b> 교육하고 교육일지를 남깁니다. 신규 직원은 <b>급여제공 시작일부터 7일 안</b>에 운영규정 교육을 받아야 합니다. 교육일지(참석자 체크)는 [기관운영 기록]에서 쓰고, 여기서는 직원별로 빠진 교육을 모아 보여줍니다.</div></div>
<div class="toolbar"><label class="muted">연도 <select data-se="year"></select></label><button class="btn primary" type="button" data-se="go">교육일지 쓰기</button><button class="btn secondary" type="button" data-se="print">이수 현황 출력</button></div></div>
<div class="notice" data-se="err" hidden style="margin-top:8px"></div><div class="muted" data-se="sum" style="margin-top:8px"></div></div>
<div class="card" style="margin-top:13px"><div class="tablewrap"><table><thead><tr><th>직원</th><th>입사일</th>${S.TOPICS.map(t => `<th>${esc(t[1])}</th>`).join('')}<th>확인할 일</th></tr></thead><tbody data-se="list"></tbody></table></div>
<div class="muted" style="margin-top:6px">기관운영 기록의 ‘운영규정 교육’·‘급여제공지침 교육’·‘직원인권 보호교육’·‘고충처리지침 교육’ 교육일지에서 참석자로 체크된 직원을 이수로 봅니다. 평가 당일 기록이 확인되지 않으면 불인정이니 교육일지를 꼭 남기세요. 화상회의로 했으면 참석자를 개별 확인할 수 있는 자료를 함께 보관합니다.</div></div>
<div class="card" style="margin-top:13px"><div class="sectionTitle" style="font-size:16px">올해 급여제공지침 교육에서 다룬 항목</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:6px;margin-top:6px">${S.GUIDE.map((g, i) => ck('data-gd', i, `${i + 1}. ${g}`)).join('')}</div>
<div class="sectionTitle" style="font-size:16px;margin-top:12px">비치 확인</div><div style="display:flex;flex-wrap:wrap;gap:14px;margin-top:6px">${S.POSTED.map(([k, l]) => ck('data-ps', k, l)).join('')}</div>
<details style="margin-top:12px"><summary><b>운영규정 교육 내용(11개)</b></summary><ol style="margin:6px 0 0 18px;font-size:13px;line-height:1.7">${S.RULES.map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>
<details style="margin-top:8px"><summary><b>평가 때 직원 면담 대비</b></summary><ul style="margin:6px 0 0 18px;font-size:13px;line-height:1.7"><li>직원 인권침해 대응: 수급자·가족의 폭언·폭행·상해, 성희롱·성폭력, 급여 외 행위 요구가 있을 때 대응 방법</li><li>고충처리: 고충 접수 방법, 처리 과정, 처리·응답 기한</li><li>급여제공지침 중 ‘감염예방 및 관리지침’, ‘욕창예방 및 관리지침’ 2개 항목</li></ul></details>
<span class="muted" data-se="msg"></span></div>`;
  const y0 = Number(today().slice(0, 4)); q('year').innerHTML = [y0, y0 - 1].map(y => `<option>${y}</option>`).join('');
  async function load(force) {
    if (typeof sb === 'undefined' || !companyId) return;
    const y = q('year').value, k = companyId + '|' + y; if (!force && st.key === k) return render(); st.key = k;
    const [r, x] = await Promise.all([
      sb.from('org_operation_records').select('template_key,record_date,attendees').eq('company_id', companyId).in('template_key', S.TOPICS.map(t => t[0])).gte('record_date', `${y}-01-01`).lte('record_date', `${y}-12-31`).limit(2000),
      sb.from('resident_care_records').select('*').eq('company_id', companyId).eq('template_key', TS).limit(50)]);
    if (st.key !== k) return;
    st.ok = !r.error; const n = q('err');
    if (r.error) { n.hidden = false; n.innerHTML = missing(r.error) ? '<b>데이터베이스 준비가 필요합니다.</b> 기관운영 기록 SQL이 적용되어 있어야 합니다.' : esc('불러오지 못했습니다: ' + r.error.message); return render(); }
    n.hidden = true; st.recs = r.data || []; st.setting = (x.data || []).find(v => v.data?.year === y) || null; render();
  }
  window.renderStaffEdu = () => load();
  const emps = () => employees.filter(e => e.status !== '퇴사' && e.status !== '입사예정');
  function render() {
    const y = q('year').value, t = today(), d = st.setting?.data || {};
    root.querySelectorAll('[data-gd]').forEach(el => { el.checked = !!d.guide?.[el.dataset.gd]; });
    root.querySelectorAll('[data-ps]').forEach(el => { el.checked = !!d.posted?.[el.dataset.ps]; });
    if (!st.ok) { q('list').innerHTML = ''; return; }
    const rows = S.matrix(emps(), st.recs, y, t), todo = rows.filter(r => r.issues.some(i => i.level !== 'info'));
    const g = S.GUIDE.filter((_, i) => d.guide?.[i]).length;
    q('sum').innerHTML = `직원 ${rows.length}명 · 4가지 모두 이수 <b>${rows.filter(r => !r.issues.length).length}명</b>${todo.length ? ` · <b style="color:var(--bad)">확인 필요 ${todo.length}명</b>` : ''} · 급여제공지침 항목 ${g}/12${g < 12 ? ' <span style="color:var(--warn)">(빠진 항목 있음)</span>' : ''}`;
    q('list').innerHTML = rows.map(r => `<tr><td><b>${esc(r.emp.name)}</b><div class="muted">${esc(r.emp.job_type || '')}</div></td><td>${esc(r.emp.hire_date || '')}</td>${S.TOPICS.map(([k]) => `<td>${r.cells[k] ? esc(r.cells[k].slice(5)) : '<b style="color:var(--warn)">-</b>'}</td>`).join('')}<td>${r.issues.filter(i => i.level !== 'info').map(i => `<div style="color:var(--${LV[i.level]});font-size:13px">${esc(i.text)}</div>`).join('') || (r.issues.length ? '<span class="muted">올해 교육 전</span>' : '<span style="color:var(--ok)">모두 이수</span>')}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">[직원]에 직원을 먼저 등록해 주세요.</td></tr>';
  }
  async function saveSetting() {
    const y = q('year').value, data = { year: y, guide: Object.fromEntries([...root.querySelectorAll('[data-gd]')].map(el => [el.dataset.gd, el.checked])), posted: Object.fromEntries([...root.querySelectorAll('[data-ps]')].map(el => [el.dataset.ps, el.checked])) };
    const x = st.setting ? await sb.from('resident_care_records').update({ data }).eq('id', st.setting.id).eq('company_id', companyId).select('*') : await sb.from('resident_care_records').insert({ company_id: companyId, template_key: TS, record_date: `${y}-01-01`, data }).select('*');
    if (x.error || !x.data?.length) return (q('msg').textContent = '저장하지 못했습니다: ' + (x.error ? x.error.message : '권한이 없습니다.'));
    st.setting = x.data[0]; q('msg').textContent = '저장했습니다.'; render();
  }
  root.querySelectorAll('[data-gd],[data-ps]').forEach(el => el.onchange = saveSetting);
  q('year').onchange = () => load(true);
  q('go').onclick = () => document.querySelector('.nav[data-view="orgrecords"]')?.click();
  q('print').onclick = () => {
    const y = q('year').value, rows = S.matrix(emps(), st.recs, y, today());
    const w = window.open('', '_blank'); if (!w) return (q('msg').textContent = '팝업이 막혀 있습니다. 주소창 오른쪽에서 팝업을 허용해 주세요.');
    w.document.open(); w.document.write(S.buildSheet(y, rows, companies.find(c => c.id === companyId) || {}, st.setting?.data)); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch { /* 직접 인쇄 */ } }, 400);
  };
  load();
})();
