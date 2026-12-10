// 사무자동화 1단계: 수급자 · 종사자 · 일정관리 계산 모듈
// 달력 만들기, 요일 일괄 배정, 시간 겹침 검사, 월 요약, 일정표 출력 문서를 담당합니다.
// 수가(급여비용) 계산은 2단계에서 추가합니다.
(function (root) {
  'use strict';

  const SERVICE_TYPES = ['방문요양', '인지활동형 방문요양', '방문목욕', '방문간호', '주야간보호', '단기보호', '기타'];
  const JOB_TYPES = ['시설장', '사회복지사', '요양보호사', '간호사', '간호조무사', '물리치료사', '작업치료사', '사무원', '조리원', '운전원', '기타'];
  const GRADES = ['1등급', '2등급', '3등급', '4등급', '5등급', '인지지원등급', '등급외'];
  const COPAY = [{ v: 15, t: '일반 15%' }, { v: 9, t: '감경 9%' }, { v: 6, t: '감경 6%' }, { v: 0, t: '기초수급 0%' }, { v: 20, t: '시설 20%' }];
  const RECIPIENT_STATUS = ['이용중', '대기', '중지', '종료'];
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  // 직종을 고르면 근로계약서 '업무의 내용'에 넣을 기본 문구
  const JOB_DUTIES = {
    시설장: '기관 운영 총괄, 종사자 관리 및 급여제공 관리·감독',
    사회복지사: '수급자 상담·욕구사정, 급여제공계획 수립 및 사례관리, 프로그램 운영',
    요양보호사: '수급자 신체활동·가사활동·일상생활 지원 및 정서지원',
    간호사: '수급자 건강관리, 간호 및 투약 관리',
    간호조무사: '수급자 건강관리 및 간호 보조',
    물리치료사: '수급자 기능회복 훈련 및 물리치료',
    작업치료사: '수급자 일상생활동작 훈련 및 작업치료',
    사무원: '기관 사무 및 회계 업무',
    조리원: '급식 조리 및 위생 관리',
    운전원: '수급자 이동 지원 차량 운행 및 관리'
  };

  const pad = n => String(n).padStart(2, '0');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function parseYm(ym) {
    const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
    return m && +m[2] >= 1 && +m[2] <= 12 ? { y: +m[1], m: +m[2] } : null;
  }
  const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weekday = ymd => new Date(ymd + 'T00:00:00Z').getUTCDay();
  function monthRange(ym) {
    const p = parseYm(ym);
    return { from: `${ym}-01`, to: `${ym}-${pad(daysIn(p.y, p.m))}` };
  }
  function shiftMonth(ym, n) {
    const p = parseYm(ym), t = p.y * 12 + p.m - 1 + n;
    return `${Math.floor(t / 12)}-${pad(t % 12 + 1)}`;
  }
  function monthDays(ym) {
    const p = parseYm(ym);
    return Array.from({ length: daysIn(p.y, p.m) }, (_, i) => {
      const date = `${ym}-${pad(i + 1)}`;
      return { date, day: i + 1, weekday: weekday(date) };
    });
  }
  // 일요일 시작 달력. 빈칸은 null
  function calendarWeeks(ym) {
    const days = monthDays(ym), cells = Array(days[0].weekday).fill(null).concat(days);
    while (cells.length % 7) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  // 'HH:MM' → 분. '24:00'은 1440
  function minutes(t) {
    const m = String(t || '').match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const v = +m[1] * 60 + +m[2];
    return +m[1] <= 24 && +m[2] < 60 && v <= 1440 ? v : null;
  }
  function duration(start, end) {
    const s = minutes(start), e = minutes(end);
    return s === null || e === null || e <= s ? null : e - s;
  }
  const hm = mins => `${Math.floor(mins / 60)}시간${mins % 60 ? ` ${mins % 60}분` : ''}`;
  const shortTime = t => String(t || '').slice(0, 5);

  function datesForWeekdays(ym, weekdays, opts = {}) {
    const set = new Set(weekdays.map(Number));
    return monthDays(ym).filter(d => set.has(d.weekday) && (!opts.from || d.date >= opts.from) && (!opts.to || d.date <= opts.to)).map(d => d.date);
  }

  const overlaps = (a, b) => a.service_date === b.service_date
    && minutes(a.start_time) < minutes(b.end_time) && minutes(b.start_time) < minutes(a.end_time);

  // 새로 배정하려는 일정(items)이 기존 일정(existing)이나 서로와 겹치는지 검사합니다.
  // 같은 급여제공자가 같은 시간에 두 곳, 같은 수급자에게 같은 시간 중복을 찾습니다.
  function findConflicts(items, existing) {
    const all = existing.map(x => ({ ...x, saved: true })).concat(items.map((x, i) => ({ ...x, idx: i })));
    return items.map((item, i) => {
      const hits = [];
      all.forEach(o => {
        if (o.idx === i || (item.id && o.id === item.id) || !overlaps(item, o)) return;
        if (item.caregiver_id && o.caregiver_id === item.caregiver_id) hits.push({ kind: 'caregiver', with: o });
        else if (o.recipient_id === item.recipient_id) hits.push({ kind: 'recipient', with: o });
      });
      return hits;
    });
  }

  function summarize(schedules) {
    const out = { count: 0, minutes: 0, byService: {}, byCaregiver: {}, days: new Set(), confirmed: 0 };
    schedules.forEach(s => {
      const d = duration(s.start_time, s.end_time) || 0;
      out.count++; out.minutes += d; out.days.add(s.service_date);
      if (s.status === '확정') out.confirmed++;
      const sv = out.byService[s.service_type] ||= { count: 0, minutes: 0 };
      sv.count++; sv.minutes += d;
      const key = s.caregiver_id || '';
      const cg = out.byCaregiver[key] ||= { count: 0, minutes: 0 };
      cg.count++; cg.minutes += d;
    });
    out.dayCount = out.days.size;
    delete out.days;
    out.allConfirmed = out.count > 0 && out.confirmed === out.count;
    return out;
  }

  function age(birth, today) {
    const b = String(birth || '').match(/^(\d{4})-(\d{2})-(\d{2})/), t = String(today).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!b || !t) return null;
    return +t[1] - +b[1] - ((+t[2] * 100 + +t[3]) < (+b[2] * 100 + +b[3]) ? 1 : 0);
  }
  // 인정유효기간 끝까지 남은 날 수 (지났으면 음수)
  function daysLeft(end, today) {
    if (!/^\d{4}-\d{2}-\d{2}/.test(end || '')) return null;
    return Math.round((Date.parse(end.slice(0, 10) + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
  }

  const STYLE = `@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{margin:0;font-family:"Noto Sans KR","Malgun Gothic",system-ui,sans-serif;color:#111;font-size:11px}
h1{font-size:19px;text-align:center;margin:0 0 6px}.meta{display:flex;flex-wrap:wrap;gap:4px 16px;margin:0 0 8px;font-size:11.5px}.meta b{margin-right:4px}
table{width:100%;border-collapse:collapse;table-layout:fixed}th,td{border:1px solid #444;vertical-align:top;padding:3px 4px}th{background:#f1f1f1;text-align:center}
.cal td{height:76px}.d{font-weight:700;margin-bottom:2px}.sun .d{color:#b91c1c}.sat .d{color:#1d4ed8}.it{border-top:1px dotted #999;padding-top:2px;margin-top:2px;line-height:1.35}
.list td{text-align:center}.list td.l{text-align:left}.sum{margin-top:8px;font-size:11.5px}.sign{margin-top:14px;display:flex;justify-content:flex-end;gap:36px;font-size:12px}`;

  function printDoc({ recipient, ym, schedules, company, caregiverName, layout = 'calendar', confirmed }) {
    const p = parseYm(ym), name = id => (caregiverName && caregiverName(id)) || '-';
    const sorted = [...schedules].sort((a, b) => (a.service_date + a.start_time).localeCompare(b.service_date + b.start_time));
    const byDate = {};
    sorted.forEach(s => (byDate[s.service_date] ||= []).push(s));
    const sum = summarize(sorted);
    const meta = `<div class="meta"><span><b>기관</b>${esc(company?.name)}</span><span><b>수급자</b>${esc(recipient.name)}</span><span><b>등급</b>${esc(recipient.care_grade || '-')}</span><span><b>인정번호</b>${esc(recipient.recognition_no || '-')}</span><span><b>본인부담</b>${recipient.copay_rate ?? '-'}%</span><span><b>상태</b>${confirmed ? '확정' : '미확정'}</span></div>`;
    let body;
    if (layout === 'calendar') {
      body = `<table class="cal"><thead><tr>${WEEK.map(w => `<th>${w}</th>`).join('')}</tr></thead><tbody>${calendarWeeks(ym).map(week => `<tr>${week.map(d => !d ? '<td></td>' : `<td class="${d.weekday === 0 ? 'sun' : d.weekday === 6 ? 'sat' : ''}"><div class="d">${d.day}</div>${(byDate[d.date] || []).map(s => `<div class="it">${shortTime(s.start_time)}~${shortTime(s.end_time)} ${esc(s.service_type)}<br>${esc(name(s.caregiver_id))}${s.note ? ` · ${esc(s.note)}` : ''}</div>`).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    } else {
      body = `<table class="list"><thead><tr><th style="width:5%">번호</th><th style="width:14%">일자</th><th style="width:15%">시간</th><th style="width:9%">시간(분)</th><th style="width:18%">서비스</th><th style="width:13%">급여제공자</th><th>메모</th></tr></thead><tbody>${sorted.map((s, i) => `<tr><td>${i + 1}</td><td>${s.service_date.slice(5).replace('-', '/')} (${WEEK[weekday(s.service_date)]})</td><td>${shortTime(s.start_time)} ~ ${shortTime(s.end_time)}</td><td>${duration(s.start_time, s.end_time) ?? '-'}</td><td>${esc(s.service_type)}</td><td>${esc(name(s.caregiver_id))}</td><td class="l">${esc(s.note || '')}</td></tr>`).join('') || '<tr><td colspan="7">배정된 일정이 없습니다.</td></tr>'}</tbody></table>`;
    }
    const services = Object.entries(sum.byService).map(([k, v]) => `${esc(k)} ${v.count}회(${hm(v.minutes)})`).join(', ');
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${p.y}년 ${p.m}월 일정표 - ${esc(recipient.name)}</title><style>${STYLE}${layout === 'list' ? '@page{size:A4 portrait}' : ''}</style></head><body>
<h1>${p.y}년 ${p.m}월 급여제공 일정표</h1>${meta}${body}
<div class="sum">합계: ${sum.count}회 · ${sum.dayCount}일 · ${hm(sum.minutes)}${services ? ` (${services})` : ''}</div>
<div class="sign"><span>수급자(보호자) 확인: ____________ (서명)</span><span>작성자: ____________ (서명)</span></div></body></html>`;
  }

  root.DHCare = { SERVICE_TYPES, JOB_TYPES, JOB_DUTIES, GRADES, COPAY, RECIPIENT_STATUS, WEEK, parseYm, monthRange, shiftMonth, monthDays, calendarWeeks, minutes, duration, hm, shortTime, datesForWeekdays, overlaps, findConflicts, summarize, age, daysLeft, printDoc, weekday };
})(typeof globalThis !== 'undefined' ? globalThis : this);
