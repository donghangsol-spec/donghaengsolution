// 재가 급여제공계획서 — 영역·주기 목록, 경고 계산, 재작성, 인쇄
(function (root) {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const SERVICES = ['방문요양', '인지활동형 방문요양', '주야간보호', '방문목욕', '방문간호', '단기보호', '기타'];
  const AREAS = {
    '방문요양': ['신체활동지원', '인지활동지원', '정서지원', '가사 및 일상생활지원', '개인활동지원'],
    '인지활동형 방문요양': ['인지활동지원(인지자극활동)', '인지활동지원(일상생활 함께하기)', '신체활동지원', '정서지원', '가사 및 일상생활지원'],
    '주야간보호': ['신체활동지원', '인지관리지원', '정서지원', '기능회복훈련', '건강관리', '식사·간식', '이동지원(송영)'],
    '방문목욕': ['목욕'], '방문간호': ['간호'], '단기보호': ['신체활동지원', '인지관리지원', '정서지원', '기능회복훈련', '건강관리'], '기타': ['기타']
  };
  const CYCLES = ['일', '주', '월', '필요시'];
  const CONSENT = ['대면 확인서명', '비대면(우편)', '비대면(SNS·문자)', '전자서명'];
  const REWRITE = ['적용기간 종료(계속 이용)', '재계약(갱신·등급변경·급여중단 후 재계약)', '심신 기능상태·욕구 변화', '서비스 내용 변화', '공단 사례회의', '욕구조사 결과 반영', '개인별장기요양이용계획서 변경', '통보 후 오류 수정', '기타'];
  const valid = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const addMonths = (d, n) => { const [y, m, dd] = d.split('-').map(Number), t = y * 12 + m - 1 + n, ny = Math.floor(t / 12), nm = t % 12 + 1, last = new Date(Date.UTC(ny, nm, 0)).getUTCDate(); return `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`; };

  const latestOf = (plans, rid) => plans.filter(p => p.recipient_id === rid).sort((a, b) => String(b.written_on).localeCompare(String(a.written_on)) || String(b.created_at || '').localeCompare(String(a.created_at || '')))[0] || null;
  function fiscalYearOf(d, fyStartMonth) { const [y, m] = d.split('-').map(Number); return m >= fyStartMonth ? y : y - 1; }

  // 경고: level red(꼭 처리) / brown(검토) / amber(빠짐)
  function alerts(rec, plans, today, fyStartMonth = 1) {
    const out = [], mine = plans.filter(p => p.recipient_id === rec.id), last = latestOf(plans, rec.id);
    if (!last) return [{ level: 'red', text: '급여제공계획서 없음' }];
    const fy = fiscalYearOf(today, fyStartMonth);
    if (!mine.some(p => fiscalYearOf(String(p.written_on), fyStartMonth) === fy)) out.push({ level: 'red', text: `올해(${fy} 회계연도) 계획서 없음` });
    if (!last.nhis_notified_on) out.push(valid(last.start_on) && last.start_on <= today ? { level: 'red', text: '공단 통보 전에 급여 시작됨' } : { level: 'amber', text: '공단 미통보' });
    if (!last.consent_on) out.push({ level: 'amber', text: '수급자(보호자) 동의 없음' });
    if (valid(rec.lti_plan_issued_on) && last.nhis_notified_on && rec.lti_plan_issued_on > last.nhis_notified_on) out.push({ level: 'red', text: '통보 후 개인별장기요양이용계획서 재발급 → 재작성 필요' });
    if (valid(rec.recognition_end) && rec.recognition_end < today) out.push({ level: 'red', text: '장기요양 인정유효기간 지남' });
    if (valid(last.period_end) && last.period_end < today) out.push({ level: 'amber', text: '계획 적용기간 끝남' });
    if (addMonths(String(last.written_on), 11) <= today) out.push({ level: 'brown', text: '작성일로부터 11개월 지남(연 1회 재작성 확인)' });
    else if (addMonths(String(last.written_on), 5) <= today) out.push({ level: 'brown', text: '작성일로부터 5개월 지남(재평가·변경 검토)' });
    return out;
  }

  // 주기별 시간 합계(분)
  function totals(items) {
    const t = { 일: 0, 주: 0, 월: 0, 필요시: 0 };
    (items || []).forEach(i => { if (t[i.cycle] !== undefined) t[i.cycle] += (Number(i.count) || 0) * (Number(i.minutes) || 0); });
    return t;
  }

  const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/;
  function validate(p, forNotify) {
    if (RRN.test(JSON.stringify([p.items, p.opinion, p.consent_note]))) return '주민등록번호로 보이는 값이 있습니다. 지워 주세요.';
    if (!valid(p.written_on)) return '작성일을 넣어 주세요.';
    const items = (p.items || []).filter(i => i.area || i.detail || i.goal);
    if (!items.length) return '영역별 내용을 한 줄 이상 적어 주세요.';
    for (const [n, i] of items.entries()) {
      if (!i.area) return `${n + 1}번째 줄 영역을 골라 주세요.`;
      if (!String(i.detail || '').trim()) return `${n + 1}번째 줄 세부제공내용을 적어 주세요.`;
      if (!CYCLES.includes(i.cycle)) return `${n + 1}번째 줄 주기(일·주·월·필요시)를 골라 주세요.`;
      if (i.cycle !== '필요시' && !(Number(i.count) > 0 && Number(i.minutes) > 0)) return `${n + 1}번째 줄 횟수와 시간(분)을 넣어 주세요.`;
    }
    if (valid(p.period_start) && valid(p.period_end) && p.period_end < p.period_start) return '적용기간 끝이 시작보다 앞섭니다.';
    if (forNotify) {
      if (!p.consent_by || !p.consent_method || !valid(p.consent_on)) return '공단 통보 전에 동의자·동의 방법·동의일을 넣어 주세요.';
      if (!p.confirmer_id) return '공단 통보 전에 총괄확인자를 골라 주세요.';
      if (valid(p.start_on) && p.consent_on > p.start_on) return '동의일이 급여제공 시작일보다 늦습니다. 시작일까지 동의·통보해야 합니다.';
      if (/비대면/.test(p.consent_method) && !String(p.consent_note || '').trim()) return '비대면 동의는 계획서 전문을 보낸 날짜·방법과 유선 안내 기록을 동의 메모에 적어 주세요.';
      if (p.service_type === '인지활동형 방문요양') {
        if (!(p.items || []).some(i => /^인지활동지원/.test(i.area || ''))) return '인지활동형 방문요양은 인지활동지원(인지자극활동·일상생활 함께하기) 영역을 꼭 넣어야 합니다.';
        if (!/함께/.test(JSON.stringify(p.opinion || {}))) return "인지활동형 방문요양은 종합의견에 '수급자와 함께하는 활동'임을 적어 주세요.";
      }
    }
    return null;
  }

  // 재작성: 내용은 이어받고 날짜·동의·통보는 비움
  function rewrite(p, reason, today) {
    return { recipient_id: p.recipient_id, service_type: p.service_type, written_on: today, start_on: null, period_start: null, period_end: null,
      lti_plan_issued_on: p.lti_plan_issued_on || null, items: JSON.parse(JSON.stringify(p.items || [])), opinion: JSON.parse(JSON.stringify(p.opinion || {})),
      consent_by: null, consent_method: null, consent_on: null, consent_note: null, confirmer_id: p.confirmer_id || null, writer_id: p.writer_id || null,
      nhis_notified_on: null, rewrite_reason: reason, replaces_id: p.id };
  }

  // 최근 욕구사정·위험도(낙상·욕창·인지)평가·사례관리 결과가 계획서에 반영됐는지
  // refs: { needs:[날짜], basic:{낙상위험도:[날짜],...}, cases:[{meeting, reflect_on, how}] } — needs/basic이 null이면(기관이 그 기록을 아직 안 씀) 누락 경고 생략
  function assessAlerts(plan, refs) {
    const out = []; if (!plan || !valid(plan.written_on)) return out;
    const w = plan.written_on, R = refs || {}, before = (ds, months) => (ds || []).some(d => d <= w && d >= addMonths(w, -months));
    const after = ds => (ds || []).filter(d => d > w).sort().pop();
    if (R.needs && !before(R.needs, 12)) out.push({ level: 'amber', text: '계획서 작성 전 1년 안 욕구사정 기록 없음' });
    const miss = ['낙상위험도', '욕창위험도', '인지기능'].filter(k => !before(R.basic?.[k], 6));
    if (R.basic && miss.length) out.push({ level: 'amber', text: `계획서 작성 전 6개월 안 평가 없음: ${miss.join('·')}` });
    const late = [['욕구사정', after(R.needs)], ...['낙상위험도', '욕창위험도', '인지기능'].map(k => [k, after(R.basic?.[k])])].filter(x => x[1]);
    if (late.length) out.push({ level: 'brown', text: `계획서 작성 뒤 새 평가(${late.map(x => `${x[0]} ${x[1]}`).join(', ')}) — 결과 반영 확인, 바뀌었으면 재작성` });
    (R.cases || []).filter(c => c.how === '급여제공계획 변경' && c.meeting > w).forEach(c => out.push({ level: 'brown', text: `사례관리 회의(${c.meeting}) 결과 계획 변경으로 기록됨 — 변경된 계획서 작성·통보 필요` }));
    return out;
  }

  const OPINION = [['function', '욕구사정 결과로 본 기능상태'], ['direction', '장기요양서비스 제공 방향'], ['lti_diff', '개인별장기요양이용계획서와 다르게 제공하는 사유'], ['share', '서비스 제공자·가족이 함께 알아야 할 내용·유의사항'], ['request', '수급자(보호자) 요구 서비스']];

  const CSS = `@page{size:A4;margin:11mm}body{font-family:'Malgun Gothic','Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#111;font-size:9.5pt}h1{text-align:center;font-size:17pt;margin:4px 0 8px}
table{width:100%;border-collapse:collapse;table-layout:fixed;margin-bottom:7px}td,th{border:1px solid #333;padding:4px;vertical-align:top;word-break:keep-all;overflow-wrap:anywhere}th{background:#f3f4f6}.pre{white-space:pre-wrap}.c{text-align:center}`;
  function buildPrint(o) {
    const p = o.plan, r = o.recipient, t = totals(p.items), op = p.opinion || {};
    const items = (p.items || []).filter(i => i.area || i.detail).map(i => `<tr><td>${esc(i.area)}</td><td class="pre">${esc(i.goal)}</td><td class="pre">${esc(i.need)}</td><td class="pre">${esc(i.detail)}</td><td class="c">${esc(i.cycle)}</td><td class="c">${esc(i.count ?? '')}</td><td class="c">${esc(i.minutes ?? '')}</td></tr>`).join('');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>급여제공계획서 ${esc(r.name)}</title><style>${CSS}</style></head><body><h1>장기요양 급여제공계획서</h1>
<table><tr><th style="width:14%">수급자</th><td>${esc(r.name)}</td><th style="width:14%">장기요양등급</th><td>${esc(r.care_grade || '')}</td><th style="width:14%">인정번호</th><td>${esc(r.recognition_no || '')}</td></tr>
<tr><th>급여종류</th><td>${esc(p.service_type)}</td><th>작성일</th><td>${esc(p.written_on)}</td><th>작성자</th><td>${esc(o.nameOf(p.writer_id))}</td></tr>
<tr><th>급여제공 시작일</th><td>${esc(p.start_on || '')}</td><th>적용기간</th><td colspan="3">${esc(p.period_start || '')} ~ ${esc(p.period_end || '')}</td></tr>
<tr><th>기관명</th><td colspan="3">${esc(o.facilityName || '')}</td><th>이용계획서 발급일</th><td>${esc(p.lti_plan_issued_on || '')}</td></tr></table>
<table><colgroup><col style="width:13%"><col style="width:17%"><col style="width:17%"><col><col style="width:7%"><col style="width:6%"><col style="width:8%"></colgroup><tr><th>영역</th><th>세부목표</th><th>필요내용</th><th>세부제공내용</th><th>주기</th><th>횟수</th><th>시간(분)</th></tr>${items}
<tr><th colspan="4" style="text-align:right">주기별 시간 합계</th><td colspan="3" class="c">일 ${t.일}분 · 주 ${t.주}분 · 월 ${t.월}분</td></tr></table>
<table><tr><th colspan="2" style="text-align:left">종합의견</th></tr>${OPINION.map(([k, l]) => `<tr><th style="width:28%;text-align:left">${l}</th><td class="pre">${esc(op[k] || '')}</td></tr>`).join('')}</table>
<table><tr><th style="width:16%">동의자</th><td>${esc(p.consent_by || '')}</td><th style="width:16%">동의 방법</th><td>${esc(p.consent_method || '')}</td><th style="width:12%">동의일</th><td>${esc(p.consent_on || '')}</td></tr>
<tr><th>수급자(보호자) 확인</th><td colspan="3" style="height:34px">위 계획에 대해 설명을 듣고 동의합니다. &nbsp; 성명: ${esc(p.consent_by === '수급자' ? r.name : (r.guardian_name || ''))} &nbsp; (서명)</td><th>공단 통보일</th><td>${esc(p.nhis_notified_on || '미통보')}</td></tr>
<tr><th>총괄확인자</th><td>${esc(o.nameOf(p.confirmer_id))} (서명)</td><th>기관의 장</th><td colspan="3">(서명 또는 인)</td></tr></table>
${p.rewrite_reason ? `<div style="font-size:9pt">재작성 사유: ${esc(p.rewrite_reason)}</div>` : ''}</body></html>`;
  }

  // 수급자 신규 계약 → 급여청구 업무 흐름 (재가)
  const FLOW = [
    { stage: '1. 계약 당일 (수급자 댁 방문)', items: [
      ['docs', '서류 수령: 장기요양인정서, 개인별장기요양이용계획서, 복지용구급여확인서(스캔 보관)'],
      ['contract', '계약서·개인정보 이용동의서 작성 (수급자 보관용 계약서 1부 전달)'],
      ['guide', '수급자 안내문 제공·대면 설명 (욕창·낙상·탈수 예방, 감염·치매 예방, 노인인권, 급여제공 범위, 직원 인권보호)'],
      ['assess', '기초평가·욕구사정 (낙상, 욕창, 인지, 욕구)']] },
    { stage: '2. 계약 이후 (공단)', items: [
      ['nhis_contract', '공단 급여계약 등록'],
      ['plan', '급여제공계획서 작성 → 출력해 설명·확인서명 → 공단 통보'],
      ['schedule', '급여계약내용 등록(일정 등록)'],
      ['tag', '태그(비콘) 신청·수급자 댁 부착, 부착 위치 공단 등록'],
      ['medicaid', '의료수급권자는 관할 시군구에 "장기요양기관 입소·이용신청서" 제출']] },
    { stage: '3. 서비스 제공', items: [
      ['sched_give', '서비스 제공 일정표 제공(출력·문자)'], ['rfid', '급여제공(RFID 전송) 확인'],
      ['grade5', '5등급은 인지활동 계획 수립·실시'], ['manager', '관리자·사회복지사 업무수행일지 작성(월 1회 이상)']] },
    { stage: '4. 서비스 종료·청구 (월 단위)', items: [
      ['tagcheck', 'RFID 태그 점검(월간 내역) + 급여제공기록지 점검'], ['claim', '공단 급여비용 청구'],
      ['copay', '본인부담금 청구(청구서·급여비용명세서 발송)'], ['paid', '본인부담금 수납']] }
  ];
  const FLOW_KEYS = FLOW.flatMap(s => s.items.map(i => i[0]));
  // done: {key: 'YYYY-MM-DD'} / planNotified: 통보된 계획서가 있으면 plan 자동 완료
  function flowProgress(done, planNotified, contractOn) {
    const d = { ...(done || {}) };
    if (planNotified && !d.plan) d.plan = planNotified;
    if (contractOn && !d.contract) d.contract = contractOn;
    const left = FLOW_KEYS.filter(k => !d[k]);
    return { done: d, total: FLOW_KEYS.length, count: FLOW_KEYS.length - left.length, left };
  }

  // 일시적 변경(계획서를 다시 쓰지 않고 그날만 다르게 제공한 경우) 기록
  const TEMP_REASONS = ['수급자(보호자) 요청', '요양보호사 요청', '등록 일정과 태그 전송시간 다름', '외출(병원) 동행 종료시간 초과', '요양보호사 교체', '수급자 상태변화(일시적)', '기타'];
  function validateTemp(t) {
    if (!valid(t.date)) return '변경한 날짜를 입력하세요.';
    if (!TEMP_REASONS.includes(t.reason)) return '변경 사유를 고르세요.';
    if (!String(t.change || '').trim()) return '무엇이 어떻게 바뀌었는지(급여내용·시간·횟수) 적어 주세요.';
    if (t.reason === '요양보호사 요청' && !t.explained) return '요양보호사 요청으로 바꿀 때는 사유와 변경 시간을 수급자에게 미리 설명해야 합니다. 설명했으면 체크하세요.';
    return null;
  }
  // temps: 그 수급자의 일시적 변경 기록(data 포함). 계획서보다 나중에 "오래 지속"으로 표시됐거나 60일에 3번 이상이면 재작성 검토.
  function tempAlerts(rec, temps, plans, today) {
    const mine = temps.filter(t => t.recipient_id === rec.id), last = latestOf(plans, rec.id), out = [];
    const since = addMonths(today, -2), recent = mine.filter(t => t.record_date >= since && (!last || t.record_date >= last.written_on));
    const lasting = mine.filter(t => t.data?.lasting && (!last || t.record_date >= last.written_on));
    if (lasting.length) out.push({ level: 'red', text: '오래 이어지는 변경 → 급여제공계획서 재작성 필요' });
    else if (recent.length >= 3) out.push({ level: 'brown', text: `최근 2개월 일시적 변경 ${recent.length}회 → 계속되면 계획서 변경 검토` });
    return out;
  }
  root.DHHomecarePlans = { assessAlerts, TEMP_REASONS, validateTemp, tempAlerts, FLOW, FLOW_KEYS, flowProgress, SERVICES, AREAS, CYCLES, CONSENT, REWRITE, OPINION, latestOf, fiscalYearOf, alerts, totals, validate, rewrite, buildPrint, addMonths };
})(typeof globalThis !== 'undefined' ? globalThis : this);
