// 요양원(시설급여) 1단계 계산 모듈
// 평가·급여제공계획 예정일, 등급 만료, 외출·외박·입원·면회 현황을 계산합니다.
// 기준(사용자 제공 업무 매뉴얼):
//  - 욕구사정·욕창·낙상·건강수준 평가: 급여개시 전(입소 당일)까지 초기 평가, 이후 반기(6개월)마다 1회 이상
//  - 욕창위험도 18점 이하: 분기(3개월)마다 1회
//  - 급여제공계획: 반기마다 1회 이상 수립, 보호자 설명·서명 후 공단 통보, 평가 예정일 180일/360일
(function (root) {
  'use strict';

  const ASSESS_KINDS = ['욕구사정', '욕창위험도', '낙상위험도', '건강수준', '인지기능'];
  const REQUIRED_KINDS = ['욕구사정', '욕창위험도', '낙상위험도', '건강수준'];
  const EVENT_KINDS = ['외출', '외박', '입원', '면회'];
  const ADMISSION_TYPES = ['일반', '치매전담실', '치매전담형', '단기', '기타'];
  const DISCHARGE_REASONS = ['퇴소', '사망', '전원', '장기입원', '기타'];
  const SOON_DAYS = 14, GRADE_SOON_DAYS = 90, BRADEN_HIGH_RISK = 18;

  const pad = n => String(n).padStart(2, '0');
  const valid = s => /^\d{4}-\d{2}-\d{2}/.test(String(s || ''));
  const dnum = s => Date.parse(String(s).slice(0, 10) + 'T00:00:00Z') / 86400000;
  const fromNum = n => { const t = new Date(n * 86400000); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
  const addDays = (s, n) => fromNum(dnum(s) + n);
  function addMonths(s, n) {
    const [y, m, d] = String(s).slice(0, 10).split('-').map(Number), t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12 + 1;
    const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${ny}-${pad(nm)}-${pad(Math.min(d, last))}`;
  }
  const daysBetween = (a, b) => dnum(b) - dnum(a);

  function status(due, today) {
    if (!due) return 'none';
    const left = daysBetween(today, due);
    return left < 0 ? 'overdue' : left <= SOON_DAYS ? 'soon' : 'ok';
  }

  // 지금 입소 중인 시설 수급자인가
  const isResident = (r, today) => r.care_setting === '시설' && valid(r.admission_date) && r.admission_date <= today
    && !(valid(r.discharge_date) && r.discharge_date < today) && r.status !== '종료';

  // 평가 종류 하나의 다음 예정일
  function nextAssessment(resident, kind, assessments, today) {
    const mine = assessments.filter(a => a.recipient_id === resident.id && a.kind === kind && valid(a.assessed_on))
      .sort((a, b) => b.assessed_on.localeCompare(a.assessed_on));
    const adm = resident.admission_date;
    if (!mine.length) return { kind, due: adm, last: null, months: 6, lateInitial: false, reason: '초기 평가(입소일까지)', status: status(adm, today) };
    const last = mine[0];
    // 입소일까지 한 평가가 하나도 없으면 초기 평가를 늦게 한 것
    const lateInitial = REQUIRED_KINDS.includes(kind) && valid(adm) && !mine.some(a => a.assessed_on <= adm);
    const highRisk = kind === '욕창위험도' && last.score !== null && last.score !== undefined && last.score !== '' && Number(last.score) <= BRADEN_HIGH_RISK;
    const months = highRisk ? 3 : 6, due = addMonths(last.assessed_on, months);
    return { kind, due, last, months, lateInitial, status: status(due, today),
      reason: highRisk ? `욕창위험도 ${Number(last.score)}점(18점 이하) → 분기 평가` : '반기 정기평가' };
  }

  // 급여제공계획: 첫 계획은 입소일까지, 이후 반기마다. 평가 예정 180/360일. 서명·통보 누락 확인
  function planStatus(resident, plans, today) {
    const mine = plans.filter(p => p.recipient_id === resident.id && valid(p.plan_date)).sort((a, b) => b.plan_date.localeCompare(a.plan_date));
    if (!mine.length) return { due: resident.admission_date, last: null, reason: '첫 급여제공계획(입소일까지)', status: status(resident.admission_date, today), missing: [], evals: [] };
    const last = mine[0], missing = [];
    if (!valid(last.guardian_explained_on)) missing.push('보호자 설명');
    if (!last.guardian_signed) missing.push('보호자 서명');
    if (!valid(last.nhis_notified_on)) missing.push('공단 통보');
    const due = addMonths(last.plan_date, 6);
    const evals = [180, 360].map(n => ({ days: n, date: addDays(last.plan_date, n) }));
    return { due, last, reason: '반기 계획 재수립', status: status(due, today), missing, evals };
  }

  function gradeStatus(resident, today) {
    if (!valid(resident.recognition_end)) return null;
    const left = daysBetween(today, resident.recognition_end);
    if (left > GRADE_SOON_DAYS) return null;
    return { end: resident.recognition_end, left, status: left < 0 ? 'overdue' : 'soon' };
  }

  // 지금 외출·외박·입원 중인지 (now: 'YYYY-MM-DDTHH:MM' 비교용 ISO 문자열)
  function currentAway(events, nowIso) {
    const now = Date.parse(nowIso);
    return events.filter(e => e.kind !== '면회' && e.status !== '취소' && e.status !== '완료' && (
      e.status === '진행중' || (Date.parse(e.start_at) <= now && (!e.end_at || Date.parse(e.end_at) >= now))));
  }
  function upcomingVisits(events, nowIso, days = 7) {
    const now = Date.parse(nowIso), until = now + days * 86400000;
    return events.filter(e => e.kind === '면회' && e.status === '예정' && Date.parse(e.start_at) >= now - 3600000 && Date.parse(e.start_at) <= until)
      .sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at));
  }

  // 현황 화면용 할 일 목록
  function todo(recipients, assessments, plans, today) {
    const items = [];
    recipients.filter(r => isResident(r, today)).forEach(r => {
      ASSESS_KINDS.filter(k => REQUIRED_KINDS.includes(k) || assessments.some(a => a.recipient_id === r.id && a.kind === k)).forEach(k => {
        const n = nextAssessment(r, k, assessments, today);
        items.push({ type: 'assessment', recipient: r, kind: k, due: n.due, status: n.status, reason: n.reason, lateInitial: n.lateInitial, last: n.last });
      });
      const p = planStatus(r, plans, today);
      items.push({ type: 'plan', recipient: r, kind: '급여제공계획', due: p.due, status: p.missing.length && p.status === 'ok' ? 'soon' : p.status, reason: p.reason, missing: p.missing, evals: p.evals, last: p.last });
      p.evals.forEach(ev => items.push({ type: 'plan-eval', recipient: r, kind: `계획 평가(${ev.days}일)`, due: ev.date, status: status(ev.date, today), reason: '급여제공계획 평가 예정일' }));
      const g = gradeStatus(r, today);
      if (g) items.push({ type: 'grade', recipient: r, kind: '장기요양등급 만료', due: g.end, status: g.status, reason: g.left < 0 ? `${-g.left}일 지남` : `${g.left}일 남음` });
    });
    const rank = { overdue: 0, soon: 1, ok: 2, none: 3 };
    return items.sort((a, b) => rank[a.status] - rank[b.status] || String(a.due).localeCompare(String(b.due)));
  }

  // 달력용: 해당 달의 예정일 묶음
  function monthAgenda(items, ym) {
    const out = {};
    items.filter(i => String(i.due).startsWith(ym)).forEach(i => (out[i.due] ||= []).push(i));
    return out;
  }

  function stayDays(resident, today) {
    if (!valid(resident.admission_date)) return null;
    const end = valid(resident.discharge_date) && resident.discharge_date < today ? resident.discharge_date : today;
    return daysBetween(resident.admission_date, end) + 1;
  }

  // 퇴소 처리 값 검사
  function dischargeCheck(resident, date, reason) {
    if (!valid(date)) return '퇴소(사망)일을 입력해 주세요.';
    if (valid(resident.admission_date) && date < resident.admission_date) return '퇴소일이 입소일보다 앞섭니다.';
    if (!DISCHARGE_REASONS.includes(reason)) return '퇴소 사유를 골라 주세요.';
    return null;
  }

  root.DHFacility = { ASSESS_KINDS, REQUIRED_KINDS, EVENT_KINDS, ADMISSION_TYPES, DISCHARGE_REASONS, BRADEN_HIGH_RISK, addDays, addMonths, daysBetween, status, isResident, nextAssessment, planStatus, gradeStatus, currentAway, upcomingVisits, todo, monthAgenda, stayDays, dischargeCheck };
})(typeof globalThis !== 'undefined' ? globalThis : this);
