// 대시보드 「오늘 챙길 일」 — 여러 화면의 기한·누락을 한곳에 모음 (화면 없이 테스트 가능)
(function (root) {
  'use strict';
  const half = d => Number(d.slice(5, 7)) <= 6 ? 1 : 2;
  const quarter = d => Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1;
  // src: { recs, profiles, records(resident_care_records rows), plans }, mods: { D, W, B, C, P }
  function build(src, today, mods) {
    const { D, W, B, C, P } = mods, items = [];
    const recs = (src.recs || []).filter(r => (r.care_setting || '재가') !== '시설');
    const live = recs.filter(r => r.status === '이용중');
    const by = k => (src.records || []).filter(x => x.template_key === k);
    const flat = k => by(k).map(x => ({ ...(x.data || {}), id: x.id, recipient_id: x.recipient_id, date: x.record_date }));
    const startOf = r => (src.profiles || {})[r.id]?.service_start_date || r.contract_start;
    const add = (level, title, detail, view, n) => { if (n) items.push({ level, title, detail, view, n }); };
    // 1. 인정기간
    if (D) {
      const ex = live.map(r => ({ r, e: D.expiry(r.recognition_end, today) }));
      const red = ex.filter(x => x.e.level === 'red'), amb = ex.filter(x => x.e.level === 'amber');
      add('red', '인정기간이 끝난 수급자', red.map(x => x.r.name).join(', '), 'recipients', red.length);
      add('amber', '인정기간 90일 안에 끝남 (갱신 신청 안내)', amb.map(x => `${x.r.name}(${x.e.text.split(' ')[0]})`).join(', '), 'recipients', amb.length);
      const miss = live.filter(r => D.submitStatus((src.records || []).find(x => x.template_key === 'rc_submit_docs' && x.recipient_id === r.id)?.data?.items || {}, r).some(d => d.level === 'red'));
      add('amber', '필수 서류(인정서·이용계획서)를 아직 안 받은 수급자', miss.map(r => r.name).join(', '), 'recipients', miss.length);
    }
    // 2. 대기자 연락
    if (W) { const fu = W.followUps(by('rc_waitlist'), today); add('amber', '오늘까지 연락할 대기자', fu.map(r => r.data?.name || r.data?.applicant).join(', '), 'waitlist', fu.length); }
    // 3. 이번 분기 상담 · 반영
    if (C) {
      const y = today.slice(0, 4), qn = quarter(today);
      const g = C.grid(live, flat('hc_consult').concat(C.fromVisits(flat('hc_visit_log'))), y, today, startOf);
      const notYet = g.rows.filter(r => r.qs[qn].missing);
      add(Number(today.slice(5, 7)) % 3 === 0 ? 'red' : 'amber', `${qn}분기 상담을 아직 안 한 수급자`, notYet.map(r => r.rec.name).join(', '), 'hcconsult', notYet.length);
      const pend = g.rows.flatMap(r => r.pending.filter(p => p.left <= 7).map(p => `${r.rec.name}(${p.left < 0 ? -p.left + '일 지남' : p.left + '일 남음'})`));
      add('red', '상담 결과 급여 반영일이 다가오거나 지남', pend.join(', '), 'hcconsult', pend.length);
      const ym = today.slice(0, 7), news = C.newsStatus(by('hc_monthly_news').map(x => ({ ym: x.data?.ym, items: x.data?.items })), ym).filter(n => !n.done);
      if (Number(today.slice(8, 10)) >= 15) add('amber', '이번 달 소식(계획표·식단표·기관 소식) 제공 기록 없음', news.map(n => n.name).join(', '), 'hcconsult', news.length);
    }
    // 4. 이번 반기 기초평가
    if (B) {
      const y = today.slice(0, 4), h = half(today), res = B.build(live, { assess: flat('hc_basic_assess'), needs: flat('hc_needs_assess'), plans: (src.plans || []).map(p => ({ ...p, date: p.written_on })), changes: [], evals: flat('hc_result_eval') }, y, today, startOf);
      const keys = h === 1 ? ['fall1', 'sore1', 'cog1', 'eval1'] : ['fall2', 'sore2', 'cog2', 'eval2'];
      const names = res.rows.filter(r => keys.some(k => r.cells[k].missing)).map(r => r.rec.name);
      const lastMonth = h === 1 ? '06' : '12';
      add(today.slice(5, 7) === lastMonth ? 'red' : 'amber', `${h === 1 ? '상' : '하'}반기 기초평가·결과평가가 빠진 수급자`, names.join(', '), 'assessboard', names.length);
    }
    // 5. 본인부담금 미납
    if (P) {
      const bills = by('hc_copay'), un = bills.map(b => ({ b, s: P.state(b, today) })).filter(x => x.s.unpaid > 0);
      const sum = un.reduce((t, x) => t + x.s.unpaid, 0), people = new Set(un.map(x => x.b.recipient_id)).size;
      add(un.some(x => x.s.overdue) ? 'red' : 'amber', '본인부담금 미납', `${people}명 · 합계 ${sum.toLocaleString('ko-KR')}원`, 'hccopay', people);
    }
    const order = { red: 0, amber: 1 };
    return items.sort((a, b) => order[a.level] - order[b.level] || b.n - a.n);
  }
  root.DHTodayBrief = { build, half, quarter };
})(globalThis);
