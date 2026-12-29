// 서식자료실 (회원용: 찾기·내려받기)
(function () {
  'use strict';
  const F = window.DHForms; if (!F || !document.getElementById('fmRoot')) return;
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const st = { loaded: false, list: [], cat: '', q: '', err: '' };
  const root = document.getElementById('fmRoot');
  root.innerHTML = `<style>#fmRoot .fmTabs{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}#fmRoot .fmTabs button{border:1px solid #cbd5e1;background:#fff;border-radius:999px;padding:6px 12px;font-weight:800;font-size:13px;cursor:pointer}#fmRoot .fmTabs button.on{background:#0f172a;color:#fff;border-color:#0f172a}#fmRoot .fmRow{display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 4px;border-bottom:1px solid #f1f5f9}#fmRoot .fmExt{display:inline-block;min-width:44px;text-align:center;font-size:11px;font-weight:900;border-radius:6px;padding:3px 6px;background:#fee2e2;color:#991b1b}#fmRoot .fmExt.HWP,#fmRoot .fmExt.HWPX{background:#dbeafe;color:#1e40af}#fmRoot .fmExt.XLSX,#fmRoot .fmExt.XLS{background:#dcfce7;color:#166534}#fmRoot .fmExt.DOCX,#fmRoot .fmExt.DOC{background:#e0e7ff;color:#3730a3}</style>
  <div class="card"><div class="toolbar"><div><div class="sectionTitle">서식자료실</div><div class="muted">장기요양기관 운영에 쓰는 서식을 영역별로 모았습니다. 회원(로그인한 분)만 내려받을 수 있습니다. 사이트에서 바로 작성·출력할 수 있는 서식은 해당 화면을 쓰시면 더 편합니다.</div></div><input data-fm="q" placeholder="서식 이름·번호로 찾기" style="width:240px"></div><div class="fmTabs" data-fm="tabs"></div></div>
  <div class="card" style="margin-top:13px"><div data-fm="list"></div></div>`;
  const q = k => root.querySelector(`[data-fm="${k}"]`);
  q('q').addEventListener('input', e => { st.q = e.target.value; render(); });
  async function load(force) {
    if (typeof sb === 'undefined') return;
    if (st.loaded && !force) return render();
    q('list').innerHTML = '<div class="muted">불러오는 중…</div>';
    const { data, error } = await sb.from('platform_forms').select('id,form_no,category,title,description,source,file_name,file_size,pages,sort_order,created_at,download_count').eq('is_published', true).limit(2000);
    st.loaded = true; st.err = error ? (/platform_forms|schema cache|does not exist/.test(error.message) ? '서식자료실을 준비하고 있습니다. 잠시 후 다시 들러 주세요.' : '불러오지 못했습니다: ' + error.message) : '';
    st.list = data || []; render();
  }
  function render() {
    const cnt = F.counts(st.list);
    q('tabs').innerHTML = `<button type="button" data-c="" class="${st.cat ? '' : 'on'}">전체 ${st.list.length}</button>` + F.CATEGORIES.map(c => `<button type="button" data-c="${esc(c)}" class="${st.cat === c ? 'on' : ''}">${esc(c)} ${cnt[c]}</button>`).join('');
    q('tabs').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { st.cat = b.dataset.c; render(); });
    if (st.err) { q('list').innerHTML = `<div class="notice">${esc(st.err)}</div>`; return; }
    const list = F.filter(st.list, { category: st.cat, q: st.q }); let last = '';
    q('list').innerHTML = list.map(x => { const head = !st.cat && x.category !== last ? `<div class="sectionTitle" style="font-size:15px;margin:14px 0 4px">${esc(x.category)}</div>` : ''; last = x.category;
      return head + `<div class="fmRow"><div style="min-width:0"><span class="fmExt ${esc(F.extOf(x.file_name))}">${esc(F.extOf(x.file_name) || '파일')}</span> <b>${x.form_no ? x.form_no + '. ' : ''}${esc(x.title)}</b>${F.isNew(x, today()) ? ' <span style="color:#dc2626;font-weight:900;font-size:11px">NEW</span>' : ''}<div class="muted">${[x.pages ? x.pages + '쪽' : '', F.sizeText(x.file_size), x.source || '', x.description || ''].filter(Boolean).map(esc).join(' · ')}</div></div><button class="btn secondary" data-dl="${x.id}" style="flex:none">내려받기</button></div>`; }).join('') || '<div class="muted">조건에 맞는 서식이 없습니다.</div>';
    q('list').querySelectorAll('[data-dl]').forEach(b => b.onclick = () => download(st.list.find(x => x.id === b.dataset.dl), b));
  }
  async function download(x, btn) {
    if (!x) return; btn.disabled = true; btn.textContent = '준비 중…';
    const { data: row } = await sb.from('platform_forms').select('file_path,file_name').eq('id', x.id).single();
    // 한글 파일 이름이 %EC… 처럼 깨지지 않도록 파일을 받아 이름을 직접 붙여 저장
    const r = row ? await sb.storage.from('platform-forms').download(row.file_path) : { error: true };
    btn.disabled = false; btn.textContent = '내려받기';
    if (r.error || !r.data) return alert('파일을 받지 못했습니다. 로그인 상태를 확인하고 다시 시도해 주세요.');
    const url = URL.createObjectURL(r.data), a = document.createElement('a');
    a.href = url; a.download = row.file_name || (x.title + '.pdf'); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    sb.rpc('platform_form_downloaded', { p_id: x.id }).then(() => {}, () => {});
  }
  window.renderFormsLibrary = () => { if (document.getElementById('forms')?.classList.contains('active')) load(false); };
  document.querySelector('.nav[data-view="forms"]')?.addEventListener('click', () => load(false));
  setTimeout(() => { if (document.getElementById('forms')?.classList.contains('active')) load(false); }, 1200);
})();
