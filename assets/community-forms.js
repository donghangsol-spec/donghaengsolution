// 복지커뮤니티 서식자료실(/community/forms) — 목록은 누구나, 내려받기는 로그인한 회원만
(function () {
  'use strict';
  const L = window.DHForms;
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const loginHref = () => '/app?return=' + encodeURIComponent('/community/forms');
  const st = { sb: null, signed: false, list: [], cat: '전체', q: '', live: false };
  function client() { const c = window.__DONGHAENG_CONFIG__; return c && c.supabaseUrl && c.supabaseAnonKey && window.supabase ? window.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: false } }) : null; }
  function authArea() {
    const a = $('#cmAuth'); if (!a || !st.signed) return;
    a.innerHTML = '<span class="cm-auth-label">회원</span> <button type="button" class="cm-linkbtn">로그아웃</button>';
    a.querySelector('button').onclick = async () => { await st.sb.auth.signOut(); location.reload(); };
  }
  function note() {
    const n = $('#fmNote');
    n.innerHTML = st.signed ? `✅ 로그인되어 있습니다. 서식 이름 옆 <b>[내려받기]</b>를 누르세요. (총 ${st.list.length}종)`
      : `🔒 목록은 누구나 볼 수 있고, <b>내려받기는 회원만</b> 할 수 있습니다. <a href="${loginHref()}"><b>로그인</b></a> · <a href="/signup"><b>회원가입 신청</b></a> (총 ${st.list.length}종)`;
  }
  function draw() {
    const cats = L.CATEGORIES, cnt = L.counts(st.list);
    $('#fmCats').innerHTML = [['전체', st.list.length]].concat(cats.map(c => [c, cnt[c]])).filter(([, n]) => n).map(([c, n]) => `<button type="button" class="cm-tab" role="tab" aria-selected="${c === st.cat}" data-c="${esc(c)}">${esc(c)} ${n}</button>`).join('');
    $('#fmCats').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { st.cat = b.dataset.c; draw(); });
    const q = st.q.toLowerCase(), list = st.list.filter(x => (st.cat === '전체' || x.category === st.cat) && (!q || String(x.title).toLowerCase().includes(q) || String(x.form_no || '').includes(q) || String(x.description || '').toLowerCase().includes(q)));
    const groups = cats.map(c => [c, list.filter(x => x.category === c)]).filter(([, l]) => l.length);
    $('#fmList').innerHTML = groups.map(([c, l]) => `<div class="fm-group"><h3>${esc(c)} <small class="cm-muted">${l.length}종</small></h3><ul class="fm-list">${l.map(x => `<li class="fm-item"><span class="fm-no">${x.form_no ? String(x.form_no).padStart(3, '0') : ''}</span><span class="fm-title"><strong>${esc(x.title)}</strong>${x.description ? `<small>${esc(x.description)}</small>` : ''}${x.file_name ? `<small> ${esc(L.extOf(x.file_name))} ${esc(L.sizeText(x.file_size))}</small>` : ''}</span><button type="button" class="fm-dl${st.signed ? '' : ' locked'}" data-id="${esc(x.id || '')}" data-no="${esc(x.form_no || '')}">${st.signed ? '내려받기' : '🔒 회원 전용'}</button></li>`).join('')}</ul></div>`).join('') || '<p class="cm-muted">찾는 서식이 없습니다.</p>';
    $('#fmList').querySelectorAll('.fm-dl').forEach(b => b.onclick = () => download(b));
  }
  async function download(b) {
    if (!st.signed) { if (window.confirm('서식 내려받기는 회원 전용입니다. 로그인 화면으로 이동할까요?')) location.href = loginHref(); return; }
    const x = st.list.find(z => z.id && z.id === b.dataset.id);
    if (!x || !x.file_path) return alert('이 서식은 아직 파일이 올라오지 않았습니다.');
    b.disabled = true; const old = b.textContent; b.textContent = '받는 중…';
    const r = await st.sb.storage.from('platform-forms').download(x.file_path);
    b.disabled = false; b.textContent = old;
    if (r.error || !r.data) return alert('내려받지 못했습니다. 잠시 후 다시 시도해 주세요.');
    const url = URL.createObjectURL(r.data), a = document.createElement('a');
    a.href = url; a.download = x.file_name || (x.title + '.pdf'); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
    st.sb.rpc('platform_form_downloaded', { p_id: x.id }).then(() => {}, () => {});
  }
  async function boot() {
    if (!L) return;
    $('#fmSearch').oninput = e => { st.q = e.target.value.trim(); draw(); };
    st.sb = client();
    if (st.sb) {
      try { const s = await st.sb.auth.getSession(); st.signed = !!s.data?.session; } catch (e) { st.signed = false; }
      const r = await st.sb.from('platform_forms').select('id,form_no,category,title,description,file_path,file_name,file_size,sort_order,created_at').eq('is_published', true).limit(2000);
      if (!r.error && r.data?.length) { st.list = r.data; st.live = true; }
    }
    // 목록을 아직 받을 수 없으면(로그인 전·DB 설정 전) 기본 서식 목록을 보여 줍니다
    if (!st.live) st.list = L.CATALOG.map(c => ({ form_no: c.no, title: c.title, category: c.category }));
    st.list = L.filter(st.list, {});
    authArea(); note(); draw();
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
