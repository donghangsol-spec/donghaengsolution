// 대시보드 「오늘 챙길 일」 카드
(function () {
  'use strict';
  const T = window.DHTodayBrief; if (!T) return;
  const dash = document.getElementById('noticeBoard'); if (!dash) return;
  const card = document.createElement('div'); card.id = 'todayBrief'; card.className = 'card'; card.style.marginBottom = '13px'; dash.before(card);
  const pad = x => String(x).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const KEYS = ['rc_profile', 'rc_waitlist', 'rc_submit_docs', 'hc_consult', 'hc_visit_log', 'hc_monthly_news', 'hc_basic_assess', 'hc_needs_assess', 'hc_result_eval', 'hc_copay'];
  const st = { company: null, seq: 0, open: false };
  async function load(force) {
    if (typeof sb === 'undefined' || typeof companyId === 'undefined' || !companyId) return;
    if (!force && st.company === companyId) return;
    st.company = companyId; const my = ++st.seq, from = `${Number(today().slice(0, 4)) - 1}-01-01`;
    card.innerHTML = '<div class="sectionTitle">오늘 챙길 일</div><div class="muted">모으는 중…</div>';
    const [r, x, p] = await Promise.all([sb.from('recipients').select('*').eq('company_id', companyId),
      sb.from('resident_care_records').select('id,recipient_id,template_key,record_date,data').eq('company_id', companyId).in('template_key', KEYS).gte('record_date', from).limit(20000),
      sb.from('homecare_plans').select('id,recipient_id,written_on,period_start,period_end').eq('company_id', companyId).gte('written_on', from).limit(5000)]);
    if (my !== st.seq) return;
    if (r.error) { card.hidden = true; return; }
    const profiles = {}; (x.data || []).filter(z => z.template_key === 'rc_profile').forEach(z => { profiles[z.recipient_id] = z.data || {}; });
    const items = T.build({ recs: r.data || [], profiles, records: x.data || [], plans: p.error ? [] : (p.data || []) }, today(), { D: window.DHRecipientDetail, W: window.DHWaitlist, B: window.DHAssessBoard, C: window.DHConsult, P: window.DHHomecareCopay });
    render(items, !!x.error);
  }
  function render(items, partial) {
    card.hidden = false;
    const red = items.filter(i => i.level === 'red').length, shown = st.open ? items : items.slice(0, 5);
    card.innerHTML = `<div class="toolbar"><div><div class="sectionTitle">오늘 챙길 일 <span class="muted" style="font-size:13px;font-weight:400">${today()} 기준 · 수급자·상담·평가·서류·본인부담금 화면을 한 번에 훑었습니다</span></div></div><button class="btn secondary" data-tb="refresh">다시 보기</button></div>
      ${items.length ? `<div style="display:grid;gap:8px;margin-top:8px">${shown.map(i => `<div style="display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:10px;border-left:5px solid ${i.level === 'red' ? '#dc2626' : '#f59e0b'};background:${i.level === 'red' ? '#fef2f2' : '#fffbeb'}"><div style="min-width:0"><b>${esc(i.title)}</b> <span class="badge">${i.n}${/수급자|대기자|미납/.test(i.title) ? '명' : '건'}</span><div class="muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(i.detail)}</div></div><button class="btn secondary" data-go="${i.view}" style="flex:none">바로가기</button></div>`).join('')}</div>${items.length > 5 ? `<button class="btn secondary" data-tb="more" style="margin-top:8px">${st.open ? '접기' : `나머지 ${items.length - 5}개 더 보기`}</button>` : ''}`
        : '<div style="margin-top:8px;padding:14px;border-radius:10px;background:#f0fdf4;color:#166534;font-weight:800">🎉 지금 급하게 챙길 일이 없습니다. 오늘도 수고 많으셨어요!</div>'}
      ${partial ? '<div class="muted" style="margin-top:6px">일부 기록은 데이터베이스 준비가 안 되어 빠졌습니다.</div>' : ''}${red ? '' : ''}`;
    card.querySelectorAll('[data-go]').forEach(b => b.onclick = () => document.querySelector(`.nav[data-view="${b.dataset.go}"]`)?.click());
    card.querySelector('[data-tb="refresh"]').onclick = () => load(true);
    const m = card.querySelector('[data-tb="more"]'); if (m) m.onclick = () => { st.open = !st.open; render(items, partial); };
  }
  window.loadTodayBrief = () => load(false);
  document.querySelector('.nav[data-view="dashboard"]')?.addEventListener('click', () => load(true));
  if (typeof companyId !== 'undefined' && companyId) load(false); else setTimeout(() => load(false), 1500);
})();
